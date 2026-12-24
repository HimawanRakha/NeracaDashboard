/**
 * Data contoh CycleSale: 4 bulan riwayat setoran, stok, pesanan, dan resi di Surabaya.
 *
 *   npm run db:seed             mengisi basis data kosong atau mengulang data contoh
 *   npm run db:seed -- --kosong hanya material, aturan, dan akun admin (untuk pemakaian sungguhan)
 *
 * Semua lembaga, orang, dan angka di sini fiktif dan ditandai "Data contoh" di layar.
 * Seed berhenti bila menemukan lembaga sungguhan yang mendaftar lewat situs, kecuali diberi --hapus-semua.
 */
import { randomUUID } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvFile } from "node:process";
import bcrypt from "bcryptjs";
import type { Prisma } from "@prisma/client";
if (existsSync(".env")) loadEnvFile(".env");
// Seed sering dijalankan dari laptop ke basis data jauh (Neon). Transaksinya diberi waktu lebih longgar.
process.env.TX_TIMEOUT_MS ||= "300000";
// Uji otomatis sengaja memancing penolakan basis data; galat yang diharapkan itu tidak perlu dicetak.
if (!process.env.NODE_ENV) Object.assign(process.env, { NODE_ENV: "test" });
import { prisma } from "../lib/db";
import { AUDIT_GENESIS, hashRow, rowContent } from "../lib/audit";
import { CODE_ALPHABET, type CodeKind } from "../lib/codes";
import { district, REGION, roadKm } from "../lib/geo";
import { MATERIALS, material, type MaterialCode } from "../lib/materials";
import { QUICK_ACCOUNTS } from "../lib/quick-login";
import { generateApiKey } from "../lib/readings";
import { DEFAULT_RULES, tierFor } from "../lib/rules";
import { gapBasisPoints, overTolerance } from "../lib/shipments";
import { balanceIssues } from "../lib/stock";
import { gapText, kg } from "../lib/format";
import { FIRST, LAST, MIX, UNITS, type UnitSeed } from "./contoh/lembaga";
import { finishDemo } from "./contoh/akhir";

const DAY = 86_400_000;
const WIB = 7 * 3_600_000;
const DAYS = Number(process.env.SEED_DAYS || 118);
const args = new Set(process.argv.slice(2));

// ---------- acak yang selalu sama ----------
let seedState = 20261224;
const rnd = () => {
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a: number, b: number) => a + rnd() * (b - a);
const int = (n: number) => Math.floor(rnd() * n);
const normal = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
const chance = (p: number) => rnd() < p;
const pickBy = <T,>(items: T[], weight: (x: T) => number): T => {
  let r = rnd() * items.reduce((a, x) => a + weight(x), 0);
  for (const x of items) if ((r -= weight(x)) <= 0) return x;
  return items[items.length - 1];
};
const used = new Set<string>();
const code = (kind: CodeKind, len: number) => {
  for (;;) {
    let s = `${kind}-`;
    for (let i = 0; i < len; i++) s += CODE_ALPHABET[int(CODE_ALPHABET.length)];
    if (!used.has(s)) return used.add(s), s;
  }
};
const id = () => randomUUID();

async function wipe() {
  const real = await prisma.unit.count({ where: { isSample: false } });
  if (real > 0 && !args.has("--hapus-semua")) {
    throw new Error(`Ada ${real} lembaga yang mendaftar lewat situs. Seed akan menghapus semuanya, jadi dihentikan. Jalankan "npm run db:seed -- --hapus-semua" bila memang ingin mengulang dari awal.`);
  }
  const tables = await prisma.$queryRaw<{ t: string }[]>`SELECT tablename AS t FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((x) => `"${x.t}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

async function many<T>(label: string, rows: T[], write: (chunk: T[]) => Promise<unknown>, size = 2000) {
  for (let i = 0; i < rows.length; i += size) await write(rows.slice(i, i + size));
  if (rows.length) console.log(`  ${label}: ${rows.length.toLocaleString("id-ID")}`);
}

async function main() {
  const t0 = Date.now();
  const password = process.env.SEED_PASSWORD ?? "";
  if (password.length < 8) throw new Error("SEED_PASSWORD di .env belum diisi (minimal 8 karakter). Kata sandi ini dipakai semua akun contoh.");
  await wipe();
  const passwordHash = await bcrypt.hash(password, 10);

  await prisma.material.createMany({ data: MATERIALS.map((m, i) => ({ code: m.code, name: m.name, group: m.group, sort: i + 1, refPriceRp: m.refPriceRp, toleranceBp: m.toleranceBp, needsMoisture: m.needsMoisture, sipsnCode: m.sipsnCode })) });
  const admin = { id: id(), name: "Admin CycleSale", email: "admin@cyclesale.lab", role: "ADMIN" as const, passwordHash, unitId: null };
  await prisma.ruleConfig.create({ data: { params: DEFAULT_RULES as unknown as Prisma.InputJsonValue, note: "Nilai awal rancangan, akan disepakati bersama DLH", active: true, actorId: admin.id } });
  if (args.has("--kosong")) {
    await prisma.user.create({ data: admin });
    console.log("Basis data siap dipakai: material, aturan, dan akun admin.");
    return;
  }

  // ---------- lembaga, akun, timbangan ----------
  type U = UnitSeed & { id: string; lat: number; lng: number; actor: string };
  const units: U[] = UNITS.map((u) => {
    const d = district(u.district)!;
    return { ...u, id: id(), lat: d.lat + u.dLat, lng: d.lng + u.dLng, actor: id() };
  });
  const now = Date.now();
  const today0 = Math.floor((now + WIB) / DAY) * DAY - WIB;
  const start = today0 - DAYS * DAY;
  await prisma.unit.createMany({ data: units.map((u) => ({ id: u.id, code: u.code, type: u.type, name: u.name, region: REGION, district: u.district, address: u.address, lat: u.lat, lng: u.lng, phone: u.phone, openHours: u.openHours, about: u.about ?? null, status: "AKTIF" as const, verifiedAt: new Date(start - 5 * DAY), verifiedById: admin.id, isSample: true, createdAt: new Date(start - 9 * DAY) })) });
  const by = (c: string) => units.find((u) => u.code === c)!;
  const MAIN: Record<string, string> = { "pemasok@cyclesale.lab": "BS-RUNGKUT-01", "tps3r@cyclesale.lab": "TPS-JAMBANGAN-01", "pengepul@cyclesale.lab": "PGL-ASEMROWO-01", "recycler@cyclesale.lab": "RCY-PAKAL-01", "dlh@cyclesale.lab": "DLH-GENTENG-01" };
  const roleOf = (u: U) => (u.type === "BANK_SAMPAH" || u.type === "TPS3R" ? "PEMASOK" : u.type) as Prisma.UserCreateManyInput["role"];
  await prisma.user.createMany({
    data: [admin, ...units.map((u) => {
      const quick = QUICK_ACCOUNTS.find((a) => MAIN[a.email] === u.code);
      return { id: u.actor, name: `Petugas ${u.name}`, email: quick?.email ?? `${u.code.toLowerCase()}@cyclesale.lab`, role: roleOf(u), passwordHash, unitId: u.id, createdAt: new Date(start - 9 * DAY) };
    })],
  });
  const keys: Record<string, string> = {};
  for (const u of units.filter((x) => x.scale)) {
    keys[u.scale!.id] = generateApiKey();
    await prisma.station.create({ data: { id: u.scale!.id, unitId: u.id, name: u.type === "BANK_SAMPAH" || u.type === "TPS3R" ? "Meja setoran" : "Pintu gudang", capacityG: u.type === "BANK_SAMPAH" ? 150_000 : 1_000_000, hasMoisture: u.scale!.moisture, apiKeyHash: await bcrypt.hash(keys[u.scale!.id], 8), firmware: "0.4.0", createdAt: new Date(start - 4 * DAY), lastSeenAt: new Date(now - int(40) * 60_000 - 5 * 60_000) } });
  }
  writeFileSync(path.resolve(process.env.STATION_KEYS_FILE || "tools/.station-keys.json"), JSON.stringify(keys, null, 2));

  // ---------- keadaan simulasi ----------
  type Lot = { id: string; g: number };
  type S = { u: U; code: MaterialCode; stock: number; reserved: number; lots: Lot[]; sell: number; buy: number; clean: number; moisture: number | null };
  const state = new Map<string, S>();
  const suppliers = units.filter((u) => u.type === "BANK_SAMPAH" || u.type === "TPS3R");
  const collectors = units.filter((u) => u.type === "PENGEPUL");
  const factories = units.filter((u) => u.type === "RECYCLER");
  const wants: Record<string, MaterialCode[]> = { "RCY-PAKAL-01": ["PET_BENING", "PET_WARNA", "HDPE", "PLASTIK_CAMPUR"], "RCY-LAKARSANTR-01": ["KARDUS"], "RCY-GUNUNGANYA-01": ["LOGAM"] };
  const round50 = (x: number) => Math.round(x / 50) * 50;
  for (const u of [...suppliers, ...collectors, ...factories]) {
    const taste = between(0.97, 1.04);
    for (const m of MATERIALS) {
      const clean = Math.min(0.97, Math.max(0.45, (u.clean ?? 0.8) + between(-0.05, 0.05) - (m.code === "PLASTIK_CAMPUR" ? 0.14 : 0)));
      const tier = tierFor(clean * 100, DEFAULT_RULES);
      const base = m.refPriceRp * taste * (tier === "BERSIH" ? 1.02 : tier === "CUKUP" ? 0.9 : 0.74) * (u.type === "PENGEPUL" ? 1.13 : 1);
      state.set(`${u.id}|${m.code}`, { u, code: m.code, stock: 0, reserved: 0, lots: [], sell: round50(base), buy: round50(base * between(0.6, 0.7)), clean, moisture: m.needsMoisture ? between(7, 15) : null });
    }
  }
  const st = (u: U, m: MaterialCode) => state.get(`${u.id}|${m}`)!;
  /** Harga bergerak pelan mengikuti waktu. */
  const drift = (m: MaterialCode, t: number) => 1 + 0.05 * Math.sin((t - start) / (DAY * 23) + MATERIALS.findIndex((x) => x.code === m) * 1.7) + 0.03 * ((t - start) / (now - start) - 0.5);

  // ---------- baris yang akan ditulis ----------
  const R = {
    customers: [] as Prisma.CustomerCreateManyInput[], deposits: [] as Prisma.DepositCreateManyInput[], lines: [] as Prisma.DepositLineCreateManyInput[], readings: [] as Prisma.ReadingCreateManyInput[], moves: [] as Prisma.StockMoveCreateManyInput[],
    lots: new Map<string, Prisma.StockLotCreateManyInput>(), uses: [] as Prisma.LotUseCreateManyInput[], savings: [] as Prisma.SavingsMoveCreateManyInput[], orders: [] as Prisma.OrderCreateManyInput[], orderItems: [] as Prisma.OrderItemCreateManyInput[],
    shipments: [] as Prisma.ShipmentCreateManyInput[], shipItems: [] as Prisma.ShipmentItemCreateManyInput[], flags: [] as Prisma.FlagCreateManyInput[], opnames: [] as Prisma.OpnameCreateManyInput[], checks: [] as Prisma.QualityCheckCreateManyInput[],
  };
  const audit: { at: Date; actorId: string; action: string; objectType: string; objectId: string; after: Prisma.InputJsonValue }[] = [];
  let readingId = 0n;
  const seq = new Map<string, number>();
  const read = (u: U, value: number, kind: "BERAT" | "KADAR_AIR", usedBy: Prisma.ReadingCreateManyInput["usedBy"], t: number) => {
    const s = (seq.get(u.scale!.id) ?? 0) + 1;
    seq.set(u.scale!.id, s);
    R.readings.push({ id: ++readingId, stationId: u.scale!.id, seq: s, kind, value, measuredAt: new Date(t - 4000), receivedAt: new Date(t - 3000), usedBy, usedAt: new Date(t) });
    return readingId;
  };
  const weigh = (u: U, g: number, usedBy: Prisma.ReadingCreateManyInput["usedBy"], t: number) => {
    const cap = u.type === "BANK_SAMPAH" ? 150_000 : 1_000_000;
    if (u.scale && g <= cap && chance(u.scale.use)) return { weightSource: "TIMBANGAN" as const, readingId: read(u, g, "BERAT", usedBy, t) };
    return { weightSource: "DIKETIK" as const, readingId: null };
  };
  type Src = "TIMBANGAN" | "DIKETIK";
  const move = (s: S, kind: Prisma.StockMoveCreateManyInput["kind"], delta: number, src: Src, t: number, ref: { type: string; id: string; code?: string | null }) => {
    s.stock += delta;
    if (s.stock < 0) throw new Error("stok simulasi negatif");
    R.moves.push({ unitId: s.u.id, materialCode: s.code, kind, deltaG: delta, balanceG: s.stock, weightSource: src, refType: ref.type, refId: ref.id, refCode: ref.code ?? null, actorId: s.u.actor, at: new Date(t) });
  };
  const inflow = (s: S, g: number, src: Src, t: number, link: { depositLineId?: string; parentItemId?: string }) => {
    const lot = { id: id(), g };
    s.lots.push(lot);
    R.lots.set(lot.id, { id: lot.id, unitId: s.u.id, materialCode: s.code, initialG: g, remainingG: g, weightSource: src, at: new Date(t), ...link });
  };
  const outflow = (s: S, g: number, t: number, link: { shipmentItemId?: string; opnameId?: string }) => {
    let left = g;
    while (left > 0) {
      const l = s.lots[0];
      const take = Math.min(left, l.g);
      l.g -= take;
      left -= take;
      R.lots.get(l.id)!.remainingG = l.g;
      R.uses.push({ id: id(), lotId: l.id, grams: take, at: new Date(t), ...link });
      if (l.g === 0) s.lots.shift();
    }
  };

  // ---------- nasabah ----------
  type C = { id: string; unit: U; savings: number; joined: number; weight: number };
  const people = new Map<string, C[]>();
  for (const u of suppliers.filter((x) => x.customers)) {
    const list: C[] = [];
    for (let n = 1; n <= u.customers!; n++) {
      const c = { id: id(), unit: u, savings: 0, joined: n < u.customers! * 0.7 ? start - 3 * DAY : start + rnd() * (DAYS - 10) * DAY, weight: between(0.3, 2.2) };
      R.customers.push({ id: c.id, unitId: u.id, number: n, name: `${FIRST[int(FIRST.length)]} ${LAST[int(LAST.length)]}`, phone: chance(0.7) ? `0800-2${String(100 + int(900))}-${String(100 + int(900))}` : null, joinedAt: new Date(c.joined) });
      list.push(c);
    }
    people.set(u.id, list);
  }
  const save = (c: C, kind: "SETOR" | "TARIK", rp: number, t: number, depositId?: string) => {
    c.savings += rp;
    R.savings.push({ customerId: c.id, kind, deltaRp: rp, balanceRp: c.savings, depositId: depositId ?? null, actorId: c.unit.actor, at: new Date(t) });
  };

  // ---------- kejadian ----------
  type Ev = { t: number; run: () => void };
  const heap: Ev[] = [];
  const at = (t: number, run: () => void) => {
    let i = heap.push({ t, run }) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p].t <= heap[i].t) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        let m = i;
        if (l < heap.length && heap[l].t < heap[m].t) m = l;
        if (l + 1 < heap.length && heap[l + 1].t < heap[m].t) m = l + 1;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  const deposit = (u: U, t: number, source: "NASABAH" | "HASIL_PILAH" | "BELI_LUAR", lines: { m: MaterialCode; g: number }[], c?: C, label?: string) => {
    const depId = id(), depCode = code("STR", 6);
    const pay = source === "NASABAH" ? (c ? (chance(0.86) ? "TABUNGAN" : chance(0.7) ? "TUNAI" : "TANPA") : "TUNAI") : source === "BELI_LUAR" ? "TUNAI" : "TANPA";
    const rows = lines.map((l) => {
      const s = st(u, l.m);
      const w = weigh(u, l.g, "SETORAN", t);
      const price = pay === "TANPA" ? 0 : round50(s.buy * drift(l.m, t));
      return { id: id(), depositId: depId, materialCode: l.m, weightG: l.g, ...w, priceRp: price, valueRp: Math.round((l.g * price) / 1000) };
    });
    const totalRp = rows.reduce((a, r) => a + r.valueRp, 0);
    R.deposits.push({ id: depId, code: depCode, unitId: u.id, source, sourceLabel: label ?? null, customerId: c?.id ?? null, payMode: pay, totalG: rows.reduce((a, r) => a + r.weightG, 0), totalRp, actorId: u.actor, at: new Date(t) });
    for (const r of rows) {
      R.lines.push(r);
      const s = st(u, r.materialCode);
      move(s, "SETORAN", r.weightG, r.weightSource, t, { type: "DEPOSIT", id: depId, code: depCode });
      inflow(s, r.weightG, r.weightSource, t, { depositLineId: r.id });
    }
    if (pay === "TABUNGAN" && c) save(c, "SETOR", totalRp, t, depId);
  };

  const mixOf = (u: U) => {
    const m = { ...MIX[u.type as "BANK_SAMPAH" | "TPS3R"], ...(u.mix ?? {}) };
    return MATERIALS.map((x) => x.code).map((c) => [c, m[c]] as const);
  };
  const scheduleDeposits = (u: U, day: number) => {
    const wd = new Date(day + WIB).getUTCDay();
    if (!chance((u.days ?? [0, 0, 0, 0, 0, 0, 0])[wd])) return;
    const trend = 0.86 + 0.28 * ((day - start) / (now - start));
    const target = u.size! * trend * between(0.72, 1.3) * 1000;
    const mix = mixOf(u);
    if (u.type === "TPS3R") {
      // Hasil pilah ditimbang dua kali sehari, sekarung demi sekarung.
      for (const h of [10.5, 14.2]) {
        const t = day + h * 3_600_000 + between(-20, 20) * 60_000;
        at(t, () => deposit(u, t, "HASIL_PILAH", mix.filter(() => chance(0.86)).map(([m, w]) => ({ m, g: Math.max(1500, Math.round((target / 2) * w * between(0.6, 1.4) / 10) * 10) }))));
      }
      return;
    }
    const people_ = people.get(u.id)!.filter((c) => c.joined <= day);
    let g = 0;
    while (g < target) {
      const t = day + between(8, 13.4) * 3_600_000;
      const n = pickBy([1, 2, 3, 4], (x) => [0, 0.32, 0.38, 0.22, 0.08][x]);
      const kinds = new Set<MaterialCode>();
      while (kinds.size < n) kinds.add(pickBy(mix, ([, w]) => w)[0]);
      const lines = [...kinds].map((m) => ({ m, g: Math.round((m === "KARDUS" ? between(2, 14) : m === "LOGAM" ? between(0.4, 4) : between(0.6, 7)) * 100) * 10 }));
      g += lines.reduce((a, l) => a + l.g, 0);
      const c = chance(0.95) ? pickBy(people_, (x) => x.weight) : undefined;
      at(t, () => deposit(u, t, "NASABAH", lines, c));
    }
  };

  const factoryFor = (m: MaterialCode) => factories.find((f) => wants[f.code].includes(m))!;
  const doneOrders: { code: string; seller: U; buyer: U }[] = [];
  const order = (seller: U, buyer: U, m: MaterialCode, g: number, t: number) => {
    const s = st(seller, m);
    s.reserved += g;
    const o: Prisma.OrderCreateManyInput = { id: id(), code: code("PSN", 6), buyerId: buyer.id, sellerId: seller.id, status: "MENUNGGU", goodsRp: 0, feeRp: 0, createdById: buyer.actor, createdAt: new Date(t) };
    const price = round50(s.sell * drift(m, t));
    o.goodsRp = Math.round((g * price) / 1000);
    o.feeRp = Math.round((o.goodsRp * DEFAULT_RULES.serviceFeeBp) / 10_000);
    const oi: Prisma.OrderItemCreateManyInput = { id: id(), orderId: o.id!, materialCode: m, weightG: g, reservedG: g, priceRp: price };
    R.orders.push(o);
    R.orderItems.push(oi);
    const tDecide = t + between(0.6, seller.care! > 0.9 ? 7 : 22) * 3_600_000;
    at(tDecide, () => {
      o.decidedAt = new Date(tDecide);
      o.decidedById = seller.actor;
      if (chance(seller.care! > 0.9 ? 0.02 : 0.09)) {
        s.reserved -= g;
        Object.assign(o, { status: "DITOLAK", closedAt: new Date(tDecide), closeReason: ["Stok sudah dijanjikan ke pembeli lain", "Material masih basah, tunggu kering", "Gudang tutup minggu ini"][int(3)] });
        oi.reservedG = 0;
        return;
      }
      const sh: Prisma.ShipmentCreateManyInput = { id: id(), code: code("CS", 8), orderId: o.id!, status: "SIAP", createdAt: new Date(tDecide) };
      const it: Prisma.ShipmentItemCreateManyInput = { id: id(), shipmentId: sh.id!, materialCode: m, orderedG: g };
      o.status = "DISETUJUI";
      R.shipments.push(sh);
      R.shipItems.push(it);
      const dayAfter = Math.floor((tDecide + WIB) / DAY) * DAY - WIB + DAY * (chance(0.8) ? 1 : 2);
      const tSend = dayAfter + between(8.5, 13) * 3_600_000;
      at(tSend, () => {
        const sent = Math.min(s.stock - (s.reserved - g), Math.round((g * between(0.985, 1.02)) / 100) * 100);
        const w = weigh(seller, sent, "KIRIM", tSend);
        s.reserved -= g;
        oi.reservedG = 0;
        move(s, "KIRIM", -sent, w.weightSource, tSend, { type: "SHIPMENT", id: sh.id!, code: sh.code });
        outflow(s, sent, tSend, { shipmentItemId: it.id });
        Object.assign(it, { sentG: sent, sentSource: w.weightSource, sentReadingId: w.readingId });
        Object.assign(sh, { status: "DIKIRIM", sentAt: new Date(tSend), sentById: seller.actor, vehicle: `L ${1000 + int(8999)} ${"ABCDEFGHJKLMNP"[int(14)]}${"ABCDEFGHJKLMNP"[int(14)]}` });
        o.status = "DIKIRIM";
        const tRecv = tSend + between(1.2, 4.5) * 3_600_000;
        at(tRecv, () => {
          // Kardus menguap di jalan; pengirim yang mengetik berat lebih sering meleset.
          const sloppy = w.weightSource === "DIKETIK" ? 0.013 : 0.0035;
          let rel = (m === "KARDUS" ? -0.013 : -0.003) + normal() * sloppy;
          if (chance(seller.care! > 0.9 ? 0.012 : 0.09)) rel -= between(0.035, 0.09);
          const recv = Math.max(100, Math.round((sent * (1 + rel)) / 10) * 10);
          const wr = weigh(buyer, recv, "TERIMA", tRecv);
          const gapBp = gapBasisPoints(sent, recv), limit = material(m).toleranceBp, flagged = overTolerance(gapBp, limit);
          const sad = chance((1 - s.clean) * 0.22) ? ["Banyak botol masih berisi cairan", "Tercampur plastik lain", "Kardus lembap di bagian bawah", "Label dan tutup belum dilepas"][m === "KARDUS" ? 2 : int(2) * (m === "PET_BENING" ? 3 : 1)] : null;
          Object.assign(it, { receivedG: recv, receivedSource: wr.weightSource, receivedReadingId: wr.readingId, gapBp, flagged, complaint: sad });
          const b = st(buyer, m);
          move(b, "TERIMA", recv, wr.weightSource, tRecv, { type: "SHIPMENT", id: sh.id!, code: sh.code });
          inflow(b, recv, wr.weightSource, tRecv, { parentItemId: it.id });
          b.clean = b.clean * 0.8 + s.clean * 0.2;
          Object.assign(sh, { status: "DITERIMA", receivedAt: new Date(tRecv), receivedById: buyer.actor });
          Object.assign(o, { status: "SELESAI", finalRp: Math.round((recv * price) / 1000), closedAt: new Date(tRecv) });
          const age = now - tRecv;
          const state_ = age > 21 * DAY ? "SELESAI" : age > 9 * DAY ? "DITINJAU" : "BARU";
          const handled = state_ === "BARU" ? {} : { handledById: seller.actor, handledAt: new Date(tRecv + 2 * DAY), note: state_ === "SELESAI" ? ["Timbang ulang bersama, selisih dari kadar air", "Pemasok mengganti kekurangannya", "Timbangan pemasok dikalibrasi ulang"][int(3)] : "Menunggu jawaban pemasok" };
          if (flagged) R.flags.push({ kind: "SELISIH_BERAT", status: state_, unitId: seller.id, materialCode: m, shipmentItemId: it.id, valueBp: gapBp, limitBp: limit, message: `Resi ${sh.code}: ${material(m).short} dikirim ${kg(sent, 1)} kg, diterima ${kg(recv, 1)} kg (${gapText(gapBp)})`, createdAt: new Date(tRecv), ...handled });
          if (sad) R.flags.push({ kind: "KELUHAN_MUTU", status: state_, unitId: seller.id, materialCode: m, shipmentItemId: it.id, message: `Resi ${sh.code}: ${sad}`, createdAt: new Date(tRecv), ...handled });
          doneOrders.push({ code: sh.code, seller, buyer });
          for (const [t2, a, action] of [[tDecide, seller, "pesanan.disetujui"], [tSend, seller, "resi.dikirim"], [tRecv, buyer, "resi.diterima"]] as const) if (now - t2 < 40 * DAY) audit.push({ at: new Date(t2), actorId: a.actor, action, objectType: action.startsWith("resi") ? "SHIPMENT" : "ORDER", objectId: action.startsWith("resi") ? sh.id! : o.id!, after: { resi: sh.code } });
        });
      });
    });
  };

  const trade = (day: number) => {
    // Pesanan berhenti dua hari sebelum hari ini supaya tidak ada kiriman menggantung.
    if (day > today0 - 3 * DAY || new Date(day + WIB).getUTCDay() === 0) return;
    for (const u of suppliers) {
      for (const m of MATERIALS) {
        const s = st(u, m.code);
        const t = day + between(9, 16) * 3_600_000;
        const min = { PET_BENING: 90, PET_WARNA: 50, HDPE: 60, KARDUS: 140, LOGAM: 30, PLASTIK_CAMPUR: 90 }[m.code] * 1000 * (u.type === "TPS3R" ? 2.1 : 1);
        at(t, () => {
          const free = s.stock - s.reserved;
          if (free < min || !chance(0.2 + Math.min(0.5, (free / min - 1) * 0.12))) return;
          const g = Math.round((free * between(0.45, 0.88)) / 5000) * 5000;
          if (g < 10_000) return;
          const direct = g >= 160_000 && chance(0.55);
          const buyer = direct ? factoryFor(m.code) : pickBy(collectors, (c) => 1 / (3 + roadKm(u, c)));
          order(u, buyer, m.code, g, t);
        });
      }
    }
    for (const c of collectors) {
      if (chance(0.17)) {
        const t = day + between(8, 15) * 3_600_000;
        const m = MATERIALS[int(MATERIALS.length)].code;
        at(t, () => deposit(c, t, "BELI_LUAR", [{ m, g: Math.round(between(15, 75)) * 1000 }], undefined, ["Pengumpul keliling", "Toko grosir", "Pasar tradisional", "Percetakan"][int(4)]));
      }
      for (const m of MATERIALS) {
        const s = st(c, m.code);
        const t = day + between(9, 15) * 3_600_000;
        at(t, () => {
          const free = s.stock - s.reserved;
          if (free < (m.code === "LOGAM" ? 90_000 : 380_000) || !chance(0.24)) return;
          order(c, factoryFor(m.code), m.code, Math.round((free * between(0.6, 0.92)) / 10_000) * 10_000, t);
        });
      }
    }
  };

  const BRANDS = ["Merek A", "Merek B", "Merek C", "Merek D", "Merek E"];
  const shares = (names: string[]) => {
    const w = names.map((_, i) => between(0.6, 1.4) / (i + 1.2));
    const sum = w.reduce((a, b) => a + b, 0);
    let left = 100;
    return names.map((name, i) => {
      const share = i === names.length - 1 ? left : Math.round((w[i] / sum) * 100);
      left -= share;
      return { name, share };
    }).sort((a, b) => b.share - a.share);
  };
  const COLORS: Partial<Record<MaterialCode, string[]>> = { PET_BENING: ["bening", "kebiruan"], PET_WARNA: ["hijau", "biru", "cokelat"], HDPE: ["putih", "biru", "merah"], PLASTIK_CAMPUR: ["campur", "bening"] };
  const profile = new Map<string, Partial<Prisma.StockCreateManyInput>>();
  const check = (s: S, t: number) => {
    if (s.stock < 15_000) return;
    const clean = Math.round(Math.min(98, Math.max(40, s.clean * 100 + normal() * 3)));
    const engine = chance(0.62) ? "GEMINI" : chance(0.7) ? "LOKAL" : "MANUAL";
    const tier = tierFor(clean, DEFAULT_RULES);
    const moist = s.moisture !== null ? Math.round(Math.max(5, s.moisture + normal() * 1.3) * 10) / 10 : null;
    const viaSensor = moist !== null && Boolean(s.u.scale?.moisture);
    const brands = engine === "GEMINI" && s.code !== "KARDUS" ? shares(BRANDS.slice(0, 3 + int(3))) : [];
    const colors = COLORS[s.code] ? shares(COLORS[s.code]!) : [];
    const mrid = viaSensor ? read(s.u, Math.round(moist! * 100), "KADAR_AIR", "KUALITAS", t) : null;
    const row: Prisma.QualityCheckCreateManyInput = { id: id(), unitId: s.u.id, materialCode: s.code, status: "SELESAI", engine, model: engine === "MANUAL" ? null : "contoh", tier, cleanPct: clean, moisturePct: moist, moistureSource: moist === null ? null : viaSensor ? "TIMBANGAN" : "DIKETIK", moistureReadingId: mrid, brands, colors, itemCount: 14 + int(40), stockG: s.stock, actorId: s.u.actor, startedAt: new Date(t - 90_000), finishedAt: new Date(t), latencyMs: engine === "MANUAL" ? null : 900 + int(2600), corrected: chance(0.14) };
    R.checks.push(row);
    profile.set(`${s.u.id}|${s.code}`, { tier, cleanPct: clean, moisturePct: moist, brands, colors, qualityAt: new Date(t) });
  };
  const opname = (s: S, t: number) => {
    if (s.stock < 20_000 || s.reserved > 0) return;
    const big = chance(s.u.care! > 0.9 ? 0.02 : 0.1);
    const rel = big ? -between(0.06, 0.12) : s.code === "KARDUS" ? -between(0.004, 0.02) : -between(0, 0.007);
    const counted = Math.max(1000, Math.round((s.stock * (1 + rel)) / 100) * 100);
    const delta = counted - s.stock;
    if (delta >= 0) return;
    const before = s.stock;
    const w = weigh(s.u, counted, "OPNAME", t);
    const op: Prisma.OpnameCreateManyInput = { id: id(), unitId: s.u.id, materialCode: s.code, beforeG: before, countedG: counted, deltaG: delta, ...w, reason: s.code === "KARDUS" ? "MENGERING" : big ? "SALAH_CATAT" : "SUSUT", actorId: s.u.actor, at: new Date(t) };
    R.opnames.push(op);
    move(s, "OPNAME", delta, w.weightSource, t, { type: "OPNAME", id: op.id! });
    outflow(s, -delta, t, { opnameId: op.id });
    const bp = Math.round((delta / before) * 10_000);
    if (Math.abs(bp) > DEFAULT_RULES.opnameFlagBp && -delta >= DEFAULT_RULES.opnameFlagMinG) R.flags.push({ kind: "OPNAME_BESAR", status: now - t > 20 * DAY ? "SELESAI" : "BARU", unitId: s.u.id, materialCode: s.code, opnameId: op.id, valueBp: bp, limitBp: DEFAULT_RULES.opnameFlagBp, message: `Opname ${material(s.code).short}: tercatat ${kg(before)} kg, ditimbang ${kg(counted)} kg`, createdAt: new Date(t), ...(now - t > 20 * DAY ? { handledAt: new Date(t + 3 * DAY), handledById: s.u.actor, note: "Dua setoran tercatat ganda, sudah dikoreksi" } : {}) });
    if (now - t < 40 * DAY) audit.push({ at: new Date(t), actorId: s.u.actor, action: "stok.opname", objectType: "OPNAME", objectId: op.id!, after: { deltaG: delta } });
  };

  for (let d = 0; d <= DAYS; d++) {
    const day = start + d * DAY;
    for (const u of suppliers) scheduleDeposits(u, day);
    trade(day);
    for (const u of [...suppliers, ...collectors]) for (const m of MATERIALS) {
      if ((d + m.code.length * 3 + u.code.length) % 13 === 0) { const t = day + 14.6 * 3_600_000 + int(1800) * 1000; at(t, () => check(st(u, m.code), t)); }
      if (u.type !== "PENGEPUL" && d > 12 && (d + m.code.length * 5 + u.name.length) % 31 === 0) { const t = day + 15.5 * 3_600_000 + int(1800) * 1000; at(t, () => opname(st(u, m.code), t)); }
    }
    if (d % 7 === 5) for (const list of people.values()) for (const c of list) if (chance(0.09)) { const t = day + between(9, 12) * 3_600_000; at(t, () => { if (c.savings >= 40_000) save(c, "TARIK", -Math.round((c.savings * between(0.3, 0.9)) / 5000) * 5000, t); }); }
  }
  let last = 0;
  while (heap.length && heap[0].t <= now - 60_000) {
    const e = pop();
    if (e.t < last) throw new Error("urutan kejadian kacau");
    last = e.t;
    e.run();
  }

  // ---------- tulis ----------
  console.log("Menulis data contoh…");
  await many("nasabah", R.customers, (c) => prisma.customer.createMany({ data: c }));
  await many("setoran", R.deposits, (c) => prisma.deposit.createMany({ data: c }));
  await many("pembacaan perangkat", R.readings, (c) => prisma.reading.createMany({ data: c }));
  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Reading"', 'id'), ${readingId + 1n}, false)`);
  await many("baris setoran", R.lines, (c) => prisma.depositLine.createMany({ data: c }));
  await many("pesanan", R.orders, (c) => prisma.order.createMany({ data: c }));
  await many("isi pesanan", R.orderItems, (c) => prisma.orderItem.createMany({ data: c }));
  await many("resi", R.shipments, (c) => prisma.shipment.createMany({ data: c }));
  await many("isi resi", R.shipItems, (c) => prisma.shipmentItem.createMany({ data: c }));
  await many("opname", R.opnames, (c) => prisma.opname.createMany({ data: c }));
  await many("bagian stok", [...R.lots.values()], (c) => prisma.stockLot.createMany({ data: c }));
  await many("pemakaian stok", R.uses, (c) => prisma.lotUse.createMany({ data: c }));
  await many("buku stok", R.moves, (c) => prisma.stockMove.createMany({ data: c }));
  await many("buku tabungan", R.savings, (c) => prisma.savingsMove.createMany({ data: c }));
  await many("peringatan", R.flags, (c) => prisma.flag.createMany({ data: c }));
  await many("penilaian kualitas", R.checks, (c) => prisma.qualityCheck.createMany({ data: c }));
  const balances = [...people.values()].flat().filter((c) => c.savings > 0);
  if (balances.length) await prisma.$executeRawUnsafe(`UPDATE "Customer" c SET "savingsRp" = v.rp FROM (VALUES ${balances.map((c) => `('${c.id}', ${c.savings})`).join(",")}) AS v(id, rp) WHERE c.id = v.id`);
  await prisma.stock.createMany({
    data: [...state.values()].map((s) => {
      const seller = s.u.type !== "RECYCLER";
      const p = round50(s.sell * drift(s.code, now));
      return { unitId: s.u.id, materialCode: s.code, stockG: s.stock, reservedG: s.reserved, sellPriceRp: seller ? p : null, buyPriceRp: s.u.type === "BANK_SAMPAH" || s.u.type === "PENGEPUL" ? round50(s.buy * drift(s.code, now)) : null, listed: seller, minOrderG: s.u.type === "BANK_SAMPAH" ? 10_000 : s.u.type === "TPS3R" ? 25_000 : 100_000, ...(profile.get(`${s.u.id}|${s.code}`) ?? {}) };
    }),
  });

  // ---------- jejak perubahan berantai ----------
  audit.sort((a, b) => +a.at - +b.at);
  let prev = AUDIT_GENESIS;
  const chain = audit.map((a) => {
    const row = { actorType: "USER" as const, actorId: a.actorId, action: a.action, objectType: a.objectType, objectId: a.objectId, before: null, after: a.after, at: a.at };
    const hash = hashRow(prev, rowContent(row));
    const out = { ...row, before: undefined, prevHash: prev, hash };
    prev = hash;
    return out;
  });
  await many("jejak perubahan", chain, (c) => prisma.auditLog.createMany({ data: c as Prisma.AuditLogCreateManyInput[] }));

  const bad = await prisma.$transaction((tx) => balanceIssues(tx));
  if (bad.length) throw new Error(`Neraca tidak seimbang di ${bad.length} baris stok: ${JSON.stringify(bad[0])}`);
  console.log("  Neraca stok seimbang.");
  await finishDemo({ adminId: admin.id, passwordHash, unit: (c) => { const u = by(c); return { id: u.id, actor: u.actor, name: u.name }; } });
  console.log(`Selesai dalam ${((Date.now() - t0) / 1000).toFixed(1)} detik. Masuk cepat tersedia di /masuk; kata sandi semua akun contoh ada di SEED_PASSWORD.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
