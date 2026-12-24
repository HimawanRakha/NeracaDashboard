import { beforeEach, describe, expect, it } from "vitest";
import { auditNow, verifyAuditChain } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { offers } from "@/lib/market";
import { createOrders } from "@/lib/orders";
import { register, registerSchema, verifyUnit } from "@/lib/registration";
import { requireRegion } from "@/lib/region-access";
import { rulesView, saveRules } from "@/lib/rules-admin";
import { activeRules } from "@/lib/rules";
import { admin, makeUnit, rejects, resetDb, stockUp } from "../bantu";

beforeEach(resetDb);
const form = (x: object) => registerSchema.parse({ role: "pemasok", unitType: "BANK_SAMPAH", unitName: "Bank Sampah Baru", district: "Wiyung", address: "Jl. Baru 5", lat: -7.31, lng: 112.69, phone: "081200000000", name: "Rina", email: "rina@tes.lab", password: "rahasia-123", ...x });

describe("Pendaftaran", () => {
  it("stok pemasok baru tampil di pasar setelah admin memeriksa lembaganya", async () => {
    const r = await register(form({}));
    expect(r.status).toBe("MENUNGGU");
    const unit = await prisma.unit.findUniqueOrThrow({ where: { code: r.unitCode }, include: { users: true } });
    const u = unit.users[0];
    const who = { unitId: unit.id, code: unit.code, name: unit.name, user: { id: u.id, name: u.name, email: u.email, role: u.role, unitId: unit.id } };
    await stockUp(who, "LOGAM", 20, 12_000);
    const pabrik = await makeUnit("RECYCLER", "Pabrik Daftar");
    const pesan = () => createOrders(pabrik.user, pabrik.unitId, [{ sellerId: unit.id, materialCode: "LOGAM", weightG: 5_000 }]);
    expect(await offers({ sellerId: unit.id })).toHaveLength(0);
    await rejects(pesan(), "PEMASOK_TUTUP");
    await verifyUnit(admin, unit.id, "terima");
    expect(await offers({ sellerId: unit.id })).toHaveLength(1);
    expect(await pesan()).toHaveLength(1);
  });

  it("satu email untuk satu akun, dan kata sandi pendek ditolak", async () => {
    await register(form({}));
    await rejects(register(form({ unitName: "Bank Sampah Kedua" })), "EMAIL_TERPAKAI");
    expect(registerSchema.safeParse({ ...form({}), password: "pendek" }).success).toBe(false);
  });

  it("instansi pemerintah belum melihat data daerah sebelum diverifikasi", async () => {
    const dlh = await makeUnit("PEMERINTAH", "Dinas Uji", { status: "MENUNGGU" });
    await rejects(requireRegion(dlh.user), "BELUM_DIVERIFIKASI");
    await verifyUnit(admin, dlh.unitId, "terima");
    await expect(requireRegion(dlh.user)).resolves.toBeUndefined();
  });
});

describe("Aturan dan jejak", () => {
  it("aturan yang tidak berubah tidak disimpan, dan yang berubah menjadi versi baru", async () => {
    const { rules, tolerance } = await rulesView();
    await rejects(saveRules(admin, { rules, tolerance, note: "Tidak ada perubahan" }), "TIDAK_BERUBAH");
    await saveRules(admin, { rules: { ...rules, tierBersihPct: 90 }, tolerance: { ...tolerance, HDPE: 250 }, note: "Kesepakatan tes" });
    expect((await activeRules()).tierBersihPct).toBe(90);
    expect(await prisma.ruleConfig.count()).toBe(2);
    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: "aturan.diubah" } });
    expect(Object.keys(log.before as object).sort()).toEqual(["batasSelisihBp", "tierBersihPct"]);
  });

  it("jejak yang diubah diam-diam langsung ketahuan", async () => {
    await Promise.all(Array.from({ length: 12 }, (_, i) => auditNow({ actor: { type: "SYSTEM", id: "tes" }, action: "uji", objectType: "TES", objectId: String(i) })));
    expect(await verifyAuditChain()).toMatchObject({ ok: true, count: 12 });
    // Meniru orang yang punya akses penuh ke basis data dan mematikan pengamannya.
    await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" DISABLE TRIGGER kunci_audit');
    try { await prisma.$executeRaw`UPDATE "AuditLog" SET "objectId" = 'palsu' WHERE id = 5`; } finally { await prisma.$executeRawUnsafe('ALTER TABLE "AuditLog" ENABLE TRIGGER kunci_audit'); }
    expect(await verifyAuditChain()).toMatchObject({ ok: false, brokenAtId: "5" });
  });
});
