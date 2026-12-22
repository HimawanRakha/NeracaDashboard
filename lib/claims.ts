import type { ClaimPurpose } from "@prisma/client";
import { prisma, type Tx } from "./db";
import { AppError, Errors } from "./errors";
import { withTx, type Actor, type AuditBuffer } from "./audit";
import { verifiedWeightG, verifiedWeightsG } from "./weights";
import { normalizeQr, qrKind } from "./qr";
import { quarterKey } from "./period";

export const PURPOSE_LABEL: Record<ClaimPurpose, string> = {
  EPR_PRODUSEN: "Pelaporan produsen (EPR)",
  CAPAIAN_DAERAH: "Capaian daerah",
};

export type ClaimInput = {
  actor: Actor;
  claimantId: string;
  qr: string;
  amountG: number;
  purpose: ClaimPurpose;
  period: string;
  testRunId?: string | null;
};

async function lockAndCheck(tx: Tx, batchId: string, purpose: ClaimPurpose, amountG: number) {
  // Penguncian baris: dua klaim serentak atas batch yang sama tidak dapat lolos bersamaan.
  await tx.$queryRaw`SELECT id FROM "Batch" WHERE id = ${batchId} FOR UPDATE`;
  const batch = await tx.batch.findUniqueOrThrow({ where: { id: batchId }, select: { id: true, qrCode: true, status: true } });
  if (batch.status !== "VERIFIED") {
    throw new AppError(409, "BATCH_NOT_VERIFIED", `Batch ${batch.qrCode} belum berstatus Terverifikasi sehingga tonasenya belum dapat diklaim`);
  }
  const verified = await verifiedWeightG(tx, batchId);
  const agg = await tx.claim.aggregate({ where: { batchId, purpose, status: "ACTIVE" }, _sum: { amountG: true } });
  const claimed = agg._sum.amountG ?? 0;
  const available = verified - claimed;
  if (amountG > available) {
    throw new AppError(
      409,
      "CLAIM_EXCEEDS_AVAILABLE",
      `Klaim ${formatKg(amountG)} melebihi tonase tersedia ${formatKg(Math.max(0, available))} untuk batch ${batch.qrCode} dan tujuan ini`,
      { batchQr: batch.qrCode, verifiedG: verified, claimedG: claimed, availableG: Math.max(0, available) },
    );
  }
  return { batch, verified, claimed };
}

function formatKg(g: number) {
  return `${(g / 1000).toLocaleString("id-ID", { maximumFractionDigits: 3 })} kg`;
}

/** Membagi jumlah secara proporsional terhadap bobot, dengan pembulatan sisa terbesar agar totalnya tepat. */
export function splitProportional(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const floors = raw.map(Math.floor);
  let rest = total - floors.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac);
  for (const o of order) {
    if (rest <= 0) break;
    floors[o.i]++;
    rest--;
  }
  return floors;
}

/** Diekspor untuk tes integrasi yang berjalan di dalam transaksi yang di-rollback. */
export async function createClaimTx(tx: Tx, audit: AuditBuffer, input: ClaimInput) {
  const qr = normalizeQr(input.qr);
  const kind = qrKind(qr);
  if (!Number.isInteger(input.amountG) || input.amountG <= 0) throw Errors.invalid("Tonase klaim harus lebih dari 0 gram");

  if (kind === "BATCH") {
    const batch = await tx.batch.findUnique({ where: { qrCode: qr }, select: { id: true } });
    if (!batch) throw Errors.qrUnknown(qr);
    await lockAndCheck(tx, batch.id, input.purpose, input.amountG);
    const claim = await tx.claim.create({
      data: { batchId: batch.id, amountG: input.amountG, claimantId: input.claimantId, purpose: input.purpose, period: input.period, testRunId: input.testRunId ?? null },
    });
    audit.push({ actor: input.actor, action: "claim.create", objectType: "CLAIM", objectId: claim.id, after: { batchQr: qr, amountG: input.amountG, purpose: input.purpose, period: input.period } });
    return [claim];
  }

  if (kind === "LOT") {
    const lot = await tx.lot.findUnique({ where: { qrCode: qr }, include: { members: { orderBy: { batchId: "asc" } } } });
    if (!lot) throw Errors.qrUnknown(qr);
    const ids = lot.members.map((m) => m.batchId);
    // Kunci semua batch anggota dengan urutan tetap untuk menghindari deadlock.
    const weights: number[] = [];
    for (const id of ids) weights.push(await verifiedWeightG(tx, id));
    const shares = splitProportional(input.amountG, weights);
    const claims = [];
    for (let i = 0; i < ids.length; i++) {
      if (shares[i] <= 0) continue;
      await lockAndCheck(tx, ids[i], input.purpose, shares[i]);
      const claim = await tx.claim.create({
        data: { batchId: ids[i], lotId: lot.id, amountG: shares[i], claimantId: input.claimantId, purpose: input.purpose, period: input.period, testRunId: input.testRunId ?? null },
      });
      claims.push(claim);
      audit.push({ actor: input.actor, action: "claim.create", objectType: "CLAIM", objectId: claim.id, after: { lotQr: qr, batchId: ids[i], amountG: shares[i], purpose: input.purpose, period: input.period } });
    }
    return claims;
  }
  throw Errors.qrUnknown(qr);
}

/** Satu tonase terverifikasi hanya dapat diklaim sekali untuk satu tujuan pelaporan; selebihnya 409. */
export async function createClaim(input: ClaimInput) {
  return withTx((tx, audit) => createClaimTx(tx, audit, input));
}

/** Pembatalan tidak menghapus klaim: status berubah menjadi dibatalkan dan riwayatnya tetap utuh. */
export async function cancelClaim(claimId: string, actor: Actor, by: { id: string; role: string }) {
  return withTx(async (tx, audit) => {
    const claim = await tx.claim.findUnique({ where: { id: claimId } });
    if (!claim) throw Errors.notFound("Klaim");
    if (by.role !== "ADMIN" && claim.claimantId !== by.id) throw Errors.forbidden();
    if (claim.status === "CANCELLED") throw new AppError(409, "ALREADY_CANCELLED", "Klaim ini sudah dibatalkan");
    const updated = await tx.claim.update({ where: { id: claimId }, data: { status: "CANCELLED", cancelledAt: new Date() } });
    audit.push({ actor, action: "claim.cancel", objectType: "CLAIM", objectId: claimId, before: { status: "ACTIVE" }, after: { status: "CANCELLED" } });
    return updated;
  });
}

/** Batch terverifikasi beserta tonase tersedia per tujuan. */
export async function availableBatches(opts: { includeTest?: boolean; categoryCode?: string } = {}) {
  const batches = await prisma.batch.findMany({
    where: {
      status: "VERIFIED",
      ...(opts.includeTest ? {} : { testRunId: null, originUnit: { isTest: false } }),
      ...(opts.categoryCode ? { categoryCode: opts.categoryCode } : {}),
    },
    include: { originUnit: true, category: true, claims: { where: { status: "ACTIVE" } } },
    orderBy: { createdAt: "desc" },
  });
  const weights = await verifiedWeightsG(batches.map((b) => b.id));
  return batches.map((b) => {
    const verifiedG = weights.get(b.id) ?? b.initialWeightG;
    const claimed = (p: ClaimPurpose) => b.claims.filter((c) => c.purpose === p).reduce((s, c) => s + c.amountG, 0);
    return {
      id: b.id,
      qrCode: b.qrCode,
      categoryCode: b.categoryCode,
      categoryName: b.category.name,
      originUnit: b.originUnit.name,
      period: quarterKey(b.createdAt),
      verifiedG,
      available: {
        EPR_PRODUSEN: verifiedG - claimed("EPR_PRODUSEN"),
        CAPAIAN_DAERAH: verifiedG - claimed("CAPAIAN_DAERAH"),
      },
    };
  });
}

/** Rekap tonase tersedia per kategori, periode, dan tujuan. */
export async function availableSummary(opts: { includeTest?: boolean } = {}) {
  const rows = await availableBatches(opts);
  const map = new Map<string, { categoryCode: string; categoryName: string; period: string; verifiedG: number; EPR_PRODUSEN: number; CAPAIAN_DAERAH: number }>();
  for (const r of rows) {
    const k = `${r.categoryCode}|${r.period}`;
    const cur = map.get(k) ?? { categoryCode: r.categoryCode, categoryName: r.categoryName, period: r.period, verifiedG: 0, EPR_PRODUSEN: 0, CAPAIAN_DAERAH: 0 };
    cur.verifiedG += r.verifiedG;
    cur.EPR_PRODUSEN += r.available.EPR_PRODUSEN;
    cur.CAPAIAN_DAERAH += r.available.CAPAIAN_DAERAH;
    map.set(k, cur);
  }
  return [...map.values()].sort((a, b) => b.period.localeCompare(a.period) || a.categoryCode.localeCompare(b.categoryCode));
}

/** Laporan ketertelusuran klaim per pengklaim: batch, asal, riwayat serah terima, nomor klaim. */
export async function claimReport(claimantId: string) {
  const claims = await prisma.claim.findMany({
    where: { claimantId },
    orderBy: { createdAt: "desc" },
    include: {
      claimant: { select: { name: true, email: true } },
      batch: {
        include: {
          originUnit: true,
          category: true,
          handoffs: {
            orderBy: { sentAt: "asc" },
            include: { fromUnit: true, toUnit: true, sendReading: true, receiveReading: true },
          },
          lotMember: {
            include: {
              lot: {
                include: {
                  handoffs: { orderBy: { sentAt: "asc" }, include: { fromUnit: true, toUnit: true, sendReading: true, receiveReading: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  return claims.map((c) => {
    const chain = [
      ...c.batch.handoffs,
      ...(c.batch.lotMember?.lot.handoffs ?? []),
    ].map((h) => ({
      from: h.fromUnit.name,
      to: h.toUnit.name,
      via: h.lotId ? `lot ${c.batch.lotMember?.lot.qrCode}` : "batch",
      sendG: h.sendReading.weightG,
      receiveG: h.receiveReading?.weightG ?? null,
      sentAt: h.sentAt,
      receivedAt: h.receivedAt,
    }));
    return {
      claimNo: c.id,
      status: c.status,
      purpose: c.purpose,
      period: c.period,
      amountG: c.amountG,
      createdAt: c.createdAt,
      cancelledAt: c.cancelledAt,
      batchQr: c.batch.qrCode,
      category: c.batch.category.name,
      origin: c.batch.originUnit.name,
      originRegion: c.batch.originUnit.region,
      chain,
    };
  });
}
