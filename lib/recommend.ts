/**
 * Rekomendasi pemasok: memilih gabungan pemasok dan urutan jemput dengan biaya total terendah
 * (harga barang + ongkos angkut per km). Murni dan tanpa basis data, sehingga bisa diuji dan dijelaskan.
 */
import { roadKm, type Point } from "./geo";

export type Tier = "BERSIH" | "CUKUP" | "CAMPUR";
export type Strategy = "TERMURAH" | "TERDEKAT" | "TERPERCAYA";
export const STRATEGIES: Strategy[] = ["TERMURAH", "TERDEKAT", "TERPERCAYA"];
export const TIER_RANK: Record<Tier, number> = { BERSIH: 3, CUKUP: 2, CAMPUR: 1 };

export type Candidate = Point & {
  id: string;
  code: string;
  name: string;
  type: string;
  district: string;
  priceRp: number;
  freeG: number;
  minOrderG: number;
  tier: Tier | null;
  cleanPct: number | null;
  moisturePct: number | null;
  reliability: number;
  scaleShare: number;
  /** Perkiraan stok masuk per minggu, untuk pesan di muka. */
  weeklyG: number;
};

export type Need = {
  needG: number;
  origin: Point;
  minTier?: Tier | null;
  maxMoisture?: number | null;
  /** Boleh memakai stok yang diperkirakan masuk dalam sekian hari (0 = hanya stok yang ada). */
  preorderDays?: number;
};

export type RouteRules = { roadFactor: number; maxStops: number; stopRp: number; serviceFeeBp: number; transport: { label: string; maxG: number; rpPerKm: number }[] };

export type Stop = { id: string; seq: number; weightG: number; goodsRp: number; legKm: number; waitDays: number };
export type Plan = {
  strategy: Strategy;
  stops: Stop[];
  coveredG: number;
  complete: boolean;
  goodsRp: number;
  transportRp: number;
  feeRp: number;
  totalRp: number;
  perKgRp: number;
  distanceKm: number;
  /** Jarak pulang dari pemasok terakhir ke gudang. */
  backKm: number;
  vehicle: string;
  reliability: number;
  waitDays: number;
};

/** Paling banyak kandidat yang dihitung gabungannya; sisanya disaring lebih dulu dari yang paling hemat. */
const POOL = 14;
/** Pilihan "paling terpercaya" boleh lebih mahal paling banyak 15%. */
export const TRUST_BUDGET = 1.15;
/** Satu singgah mengambil paling sedikit bagian ini dari kebutuhan, selama stoknya ada. */
const MIN_SHARE = 0.05;

export function eligible(c: Candidate, need: Need): boolean {
  if (need.minTier && (!c.tier || TIER_RANK[c.tier] < TIER_RANK[need.minTier])) return false;
  if (need.maxMoisture != null && c.moisturePct != null && c.moisturePct > need.maxMoisture) return false;
  return capacity(c, need) > 0;
}
export function capacity(c: Candidate, need: Need): number {
  return c.freeG + (need.preorderDays ? Math.floor((c.weeklyG * need.preorderDays) / 7) : 0);
}

/** Rute terpendek gudang → semua pemasok → gudang, dihitung pasti (bukan perkiraan) karena berhentinya sedikit. */
export function bestRoute(origin: Point, stops: Point[], factor: number): { order: number[]; km: number } {
  const n = stops.length;
  const d0 = stops.map((s) => roadKm(origin, s, factor));
  if (n === 1) return { order: [0], km: d0[0] * 2 };
  const d = stops.map((a) => stops.map((b) => roadKm(a, b, factor)));
  const size = 1 << n;
  const cost = Array.from({ length: size }, () => new Float64Array(n).fill(Infinity));
  const from = Array.from({ length: size }, () => new Int8Array(n).fill(-1));
  for (let i = 0; i < n; i++) cost[1 << i][i] = d0[i];
  for (let m = 1; m < size; m++) {
    for (let i = 0; i < n; i++) {
      const c = cost[m][i];
      if (!(m & (1 << i)) || c === Infinity) continue;
      for (let j = 0; j < n; j++) {
        if (m & (1 << j)) continue;
        const k = m | (1 << j);
        if (c + d[i][j] < cost[k][j]) {
          cost[k][j] = c + d[i][j];
          from[k][j] = i;
        }
      }
    }
  }
  let end = 0;
  for (let i = 1; i < n; i++) if (cost[size - 1][i] + d0[i] < cost[size - 1][end] + d0[end]) end = i;
  const km = cost[size - 1][end] + d0[end];
  const order: number[] = [];
  for (let m = size - 1, i = end; i >= 0; ) {
    order.unshift(i);
    const p = from[m][i];
    m &= ~(1 << i);
    i = p;
  }
  return { order, km };
}

/** Rute untuk isi keranjang: pasti untuk sampai 9 tempat, selebihnya selalu ke tempat terdekat berikutnya. */
export function pickupRoute(origin: Point, stops: Point[], factor: number): { order: number[]; km: number } {
  if (!stops.length) return { order: [], km: 0 };
  if (stops.length <= 9) return bestRoute(origin, stops, factor);
  const left = new Set(stops.map((_, i) => i));
  const order: number[] = [];
  let at = origin, km = 0;
  while (left.size) {
    let best = -1, d = Infinity;
    for (const i of left) { const x = roadKm(at, stops[i], factor); if (x < d) { d = x; best = i; } }
    order.push(best); left.delete(best); km += d; at = stops[best];
  }
  return { order, km: km + roadKm(at, origin, factor) };
}

/** Membagi kebutuhan: tiap pemasok dapat jatah minimumnya dulu, sisanya diisi dari harga termurah. */
export function allocate(set: Candidate[], need: Need): number[] | null {
  const cap = set.map((c) => capacity(c, need));
  const min = set.map((c, i) => Math.min(Math.max(c.minOrderG, need.needG * MIN_SHARE), cap[i]));
  const target = Math.min(need.needG, cap.reduce((a, b) => a + b, 0));
  let left = target - min.reduce((a, b) => a + b, 0);
  if (left < 0) return null;
  const take = [...min];
  for (const i of set.map((_, k) => k).sort((a, b) => set[a].priceRp - set[b].priceRp || set[b].reliability - set[a].reliability)) {
    const add = Math.min(left, cap[i] - take[i]);
    take[i] += add;
    left -= add;
  }
  return take;
}

export function transportRate(rules: RouteRules, grams: number) {
  const sorted = [...rules.transport].sort((a, b) => a.maxG - b.maxG);
  return sorted.find((t) => grams <= t.maxG) ?? sorted[sorted.length - 1];
}

/** Menghitung biaya satu gabungan pemasok. */
export function buildPlan(set: Candidate[], need: Need, rules: RouteRules, strategy: Strategy): Plan | null {
  const take = allocate(set, need);
  if (!take) return null;
  const { order, km } = bestRoute(need.origin, set, rules.roadFactor);
  const coveredG = take.reduce((a, b) => a + b, 0);
  const rate = transportRate(rules, coveredG);
  let prev: Point = need.origin;
  const stops: Stop[] = order.map((i, seq) => {
    const c = set[i];
    const legKm = roadKm(prev, c, rules.roadFactor);
    prev = c;
    const lack = take[i] - c.freeG;
    return { id: c.id, seq: seq + 1, weightG: take[i], goodsRp: Math.round((take[i] * c.priceRp) / 1000), legKm, waitDays: lack > 0 ? Math.max(1, Math.ceil((lack / c.weeklyG) * 7)) : 0 };
  });
  const goodsRp = stops.reduce((a, s) => a + s.goodsRp, 0);
  const transportRp = Math.round(km * rate.rpPerKm) + set.length * rules.stopRp;
  const feeRp = Math.round((goodsRp * rules.serviceFeeBp) / 10_000);
  const totalRp = goodsRp + transportRp + feeRp;
  return {
    strategy, stops, coveredG, complete: coveredG >= need.needG, goodsRp, transportRp, feeRp, totalRp, perKgRp: Math.round((totalRp / coveredG) * 1000), distanceKm: km,
    backKm: roadKm(prev, need.origin, rules.roadFactor), vehicle: rate.label, reliability: Math.round(set.reduce((a, c, i) => a + c.reliability * take[i], 0) / coveredG), waitDays: Math.max(0, ...stops.map((s) => s.waitDays)),
  };
}

function* subsets<T>(items: T[], max: number): Generator<T[]> {
  const pick: T[] = [];
  function* go(start: number): Generator<T[]> {
    if (pick.length) yield pick;
    if (pick.length === max) return;
    for (let i = start; i < items.length; i++) {
      pick.push(items[i]);
      yield* go(i + 1);
      pick.pop();
    }
  }
  yield* go(0);
}

/** Menyaring kandidat supaya jumlah gabungan tetap kecil: yang hemat, yang dekat, dan yang stoknya besar tetap ikut. */
export function shortlist(all: Candidate[], need: Need, rules: RouteRules): Candidate[] {
  const ok = all.filter((c) => eligible(c, need));
  if (ok.length <= POOL) return ok;
  const solo = (c: Candidate) => {
    const g = Math.min(need.needG, capacity(c, need));
    return c.priceRp + ((roadKm(need.origin, c, rules.roadFactor) * 2 * transportRate(rules, need.needG).rpPerKm + rules.stopRp) / g) * 1000;
  };
  const lists = [
    [...ok].sort((a, b) => solo(a) - solo(b)),
    [...ok].sort((a, b) => roadKm(need.origin, a) - roadKm(need.origin, b)),
    [...ok].sort((a, b) => capacity(b, need) - capacity(a, need)),
    [...ok].sort((a, b) => b.reliability - a.reliability),
  ];
  const out = new Set<Candidate>();
  for (let i = 0; out.size < POOL; i++) for (const l of lists) if (out.size < POOL && l[i]) out.add(l[i]);
  return [...out];
}

export type Recommendation = { plans: Plan[]; candidates: number; /** Stok yang memenuhi syarat dari semua pemasok. */ availableG: number };

export function recommend(all: Candidate[], need: Need, rules: RouteRules): Recommendation {
  const pool = shortlist(all, need, rules);
  const availableG = all.filter((c) => eligible(c, need)).reduce((a, c) => a + capacity(c, need), 0);
  if (!pool.length) return { plans: [], candidates: 0, availableG: 0 };
  // Bila stok tidak cukup untuk seluruh kebutuhan, tetap tawarkan yang paling banyak terpenuhi.
  const caps = pool.map((c) => capacity(c, need)).sort((a, b) => b - a);
  const reach = Math.min(need.needG, caps.slice(0, rules.maxStops).reduce((a, b) => a + b, 0));
  const all_: Plan[] = [];
  for (const s of subsets(pool, rules.maxStops)) {
    if (s.reduce((a, c) => a + capacity(c, need), 0) < reach) continue;
    const p = buildPlan([...s], need, rules, "TERMURAH");
    if (p && p.coveredG >= reach) all_.push(p);
  }
  if (!all_.length) return { plans: [], candidates: pool.length, availableG };
  const best = (cmp: (a: Plan, b: Plan) => number, from = all_) => from.reduce((a, b) => (cmp(b, a) < 0 ? b : a));
  const cheap = best((a, b) => a.totalRp - b.totalRp || a.distanceKm - b.distanceKm);
  const near = best((a, b) => a.distanceKm - b.distanceKm || a.totalRp - b.totalRp);
  const trusted = best((a, b) => b.reliability - a.reliability || a.totalRp - b.totalRp, [cheap, ...all_.filter((p) => p.totalRp <= cheap.totalRp * TRUST_BUDGET)]);
  return { plans: [cheap, { ...near, strategy: "TERDEKAT" }, { ...trusted, strategy: "TERPERCAYA" }], candidates: pool.length, availableG };
}

/** Cara manual yang umum: datangi pemasok terdekat satu per satu sampai kebutuhan terpenuhi. */
export function nearestFirst(all: Candidate[], need: Need, rules: RouteRules): Plan | null {
  const ok = all.filter((c) => eligible(c, need)).sort((a, b) => roadKm(need.origin, a) - roadKm(need.origin, b));
  const set: Candidate[] = [];
  let g = 0;
  for (const c of ok) {
    if (g >= need.needG) break;
    set.push(c);
    g += capacity(c, need);
  }
  if (!set.length || set.length > 12) return null;
  // Pembeli manual mengambil habis dari yang terdekat, bukan dari yang termurah.
  let left = need.needG;
  const byNear = set.map((c) => {
    const t = Math.min(left, capacity(c, need));
    left -= t;
    return t;
  });
  const { order, km } = bestRoute(need.origin, set, rules.roadFactor);
  const coveredG = byNear.reduce((a, b) => a + b, 0);
  const rate = transportRate(rules, coveredG);
  const stops = order.map((i, seq) => ({ id: set[i].id, seq: seq + 1, weightG: byNear[i], goodsRp: Math.round((byNear[i] * set[i].priceRp) / 1000), legKm: 0, waitDays: 0 }));
  const goodsRp = stops.reduce((a, s) => a + s.goodsRp, 0);
  const transportRp = Math.round(km * rate.rpPerKm) + set.length * rules.stopRp;
  const feeRp = Math.round((goodsRp * rules.serviceFeeBp) / 10_000);
  const totalRp = goodsRp + transportRp + feeRp;
  return { strategy: "TERDEKAT", stops, coveredG, complete: coveredG >= need.needG, goodsRp, transportRp, feeRp, totalRp, perKgRp: Math.round((totalRp / coveredG) * 1000), distanceKm: km, backKm: 0, vehicle: rate.label, reliability: 0, waitDays: 0 };
}
