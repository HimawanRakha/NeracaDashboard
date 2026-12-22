import { prisma } from "./db";
import { Errors } from "./errors";
import { deltaWeight } from "./format";
import { normalizeQr, qrKind } from "./qr";
import { effectiveCheckStatus } from "./rules";
import { verifiedWeightG } from "./weights";

const readingSel = { select: { id: true, stationId: true, seq: true, weightG: true, measuredAt: true, receivedAt: true, station: { select: { isSimulator: true } } } } as const;
const handoffInclude = {
  fromUnit: { select: { id: true, code: true, name: true, type: true } },
  toUnit: { select: { id: true, code: true, name: true, type: true } },
  sendReading: readingSel,
  receiveReading: readingSel,
  sentBy: { select: { name: true } },
  receivedBy: { select: { name: true } },
} as const;

async function checksFor(keys: { objectType: string; objectId: string }[]) {
  if (keys.length === 0) return [];
  const rows = await prisma.checkResult.findMany({ where: { OR: keys }, orderBy: [{ ruleCode: "asc" }] });
  return rows.map((c) => ({ ...c, effective: effectiveCheckStatus(c) }));
}

export type TimelineEvent = {
  at: Date;
  kind: "batch" | "lot" | "send" | "receive" | "join";
  title: string;
  unit: string;
  weightG: number | null;
  readingId: string | null;
  /** Nomor urut bacaan dari stasiun — sama dengan yang tampil di aplikasi operator dan di log perangkat. */
  readingSeq: number | null;
  stationId: string | null;
  detail?: string;
};

/** Paspor batch: lini waktu serah terima, foto, berat di setiap titik, status, hasil aturan. */
export async function batchPassport(rawQr: string) {
  const qr = normalizeQr(rawQr);
  const b = await prisma.batch.findUnique({
    where: { qrCode: qr },
    include: {
      originUnit: true,
      currentUnit: true,
      category: true,
      depositor: { select: { code: true } },
      initialReading: readingSel,
      photo: { select: { id: true, phash: true, cvTop: true, modelVersion: true } },
      createdBy: { select: { name: true } },
      handoffs: { orderBy: { sentAt: "asc" }, include: handoffInclude },
      lotMember: { include: { lot: { include: { handoffs: { orderBy: { sentAt: "asc" }, include: handoffInclude }, unit: true } } } },
      claims: { orderBy: { createdAt: "desc" }, include: { claimant: { select: { name: true } } } },
    },
  });
  if (!b) throw Errors.qrUnknown(qr);
  const lot = b.lotMember?.lot ?? null;
  const allHandoffs = [...b.handoffs, ...(lot?.handoffs ?? [])];
  const timeline: TimelineEvent[] = [
    { at: b.createdAt, kind: "batch", title: "Setoran dicatat, QR terbit", unit: b.originUnit.name, weightG: b.initialWeightG, readingId: b.initialReading.id.toString(), readingSeq: b.initialReading.seq, stationId: b.initialReading.stationId },
  ];
  const pushHandoff = (h: (typeof allHandoffs)[number], via: string) => {
    timeline.push({ at: h.sentAt, kind: "send", title: `Dikirim ke ${h.toUnit.name}${via}`, unit: h.fromUnit.name, weightG: h.sendReading.weightG, readingId: h.sendReading.id.toString(), readingSeq: h.sendReading.seq, stationId: h.sendReading.stationId });
    if (h.receivedAt && h.receiveReading) {
      timeline.push({ at: h.receivedAt, kind: "receive", title: `Diterima${via}`, unit: h.toUnit.name, weightG: h.receiveReading.weightG, readingId: h.receiveReading.id.toString(), readingSeq: h.receiveReading.seq, stationId: h.receiveReading.stationId, detail: `Selisih ${deltaWeight(h.receiveReading.weightG - h.sendReading.weightG)}` });
    }
  };
  b.handoffs.forEach((h) => pushHandoff(h, ""));
  if (lot) {
    timeline.push({ at: lot.createdAt, kind: "join", title: `Digabung ke lot ${lot.qrCode}`, unit: lot.unit.name, weightG: lot.weightG, readingId: lot.readingId.toString(), readingSeq: null, stationId: null, detail: "Berat seluruh lot" });
    lot.handoffs.forEach((h) => pushHandoff(h, ` (lewat lot ${lot.qrCode})`));
  }
  timeline.sort((a, c) => a.at.getTime() - c.at.getTime());

  const checks = await checksFor([
    { objectType: "BATCH", objectId: b.id },
    ...(b.photoId ? [{ objectType: "PHOTO", objectId: b.photoId }] : []),
    ...allHandoffs.map((h) => ({ objectType: "HANDOFF", objectId: h.id })),
    ...(lot ? [{ objectType: "LOT", objectId: lot.id }] : []),
  ]);
  const verified = await verifiedWeightG(prisma, b.id);
  return {
    kind: "BATCH" as const,
    involvedUnitIds: [...new Set([b.originUnitId, b.currentUnitId, ...allHandoffs.flatMap((h) => [h.fromUnit.id, h.toUnit.id])])],
    qrCode: b.qrCode,
    id: b.id,
    status: b.status,
    category: { code: b.category.code, name: b.category.name, localTerm: b.category.localTerm },
    grade: b.grade,
    originUnit: { id: b.originUnit.id, name: b.originUnit.name, code: b.originUnit.code, region: b.originUnit.region },
    currentUnit: { id: b.currentUnit.id, name: b.currentUnit.name, code: b.currentUnit.code },
    depositor: b.depositor?.code ?? null,
    initialWeightG: b.initialWeightG,
    verifiedWeightG: verified,
    photo: b.photo ? { id: b.photo.id, cvTop: b.photo.cvTop, modelVersion: b.photo.modelVersion } : null,
    cvSuggested: b.cvSuggested,
    createdAt: b.createdAt,
    flowStartedAt: b.flowStartedAt,
    createdBy: b.createdBy.name,
    isTest: b.testRunId !== null,
    lot: lot ? { qrCode: lot.qrCode, status: lot.status } : null,
    openHandoff: allHandoffs.find((h) => !h.receivedAt) ? { id: allHandoffs.find((h) => !h.receivedAt)!.id, to: allHandoffs.find((h) => !h.receivedAt)!.toUnit.name } : null,
    timeline,
    checks,
    claims: b.claims.map((c) => ({ id: c.id, amountG: c.amountG, purpose: c.purpose, period: c.period, status: c.status, claimant: c.claimant.name, createdAt: c.createdAt })),
  };
}

/** Paspor lot beserta silsilah batch anggotanya. */
export async function lotPassport(rawQr: string) {
  const qr = normalizeQr(rawQr);
  const l = await prisma.lot.findUnique({
    where: { qrCode: qr },
    include: {
      unit: true,
      currentUnit: true,
      category: true,
      reading: readingSel,
      createdBy: { select: { name: true } },
      handoffs: { orderBy: { sentAt: "asc" }, include: handoffInclude },
      members: { include: { batch: { include: { originUnit: true, handoffs: { include: { receiveReading: { select: { weightG: true } } } } } } } },
    },
  });
  if (!l) throw Errors.qrUnknown(qr);
  const members = await Promise.all(
    l.members.map(async (m) => ({
      qrCode: m.batch.qrCode,
      status: m.batch.status,
      grade: m.batch.grade,
      origin: m.batch.originUnit.name,
      initialWeightG: m.batch.initialWeightG,
      verifiedWeightG: await verifiedWeightG(prisma, m.batch.id),
      createdAt: m.batch.createdAt,
    })),
  );
  const timeline: TimelineEvent[] = [
    { at: l.createdAt, kind: "lot", title: `Lot dibuat dari ${members.length} batch`, unit: l.unit.name, weightG: l.weightG, readingId: l.reading.id.toString(), readingSeq: l.reading.seq, stationId: l.reading.stationId },
  ];
  for (const h of l.handoffs) {
    timeline.push({ at: h.sentAt, kind: "send", title: `Dikirim ke ${h.toUnit.name}`, unit: h.fromUnit.name, weightG: h.sendReading.weightG, readingId: h.sendReading.id.toString(), readingSeq: h.sendReading.seq, stationId: h.sendReading.stationId });
    if (h.receivedAt && h.receiveReading) {
      timeline.push({ at: h.receivedAt, kind: "receive", title: "Diterima", unit: h.toUnit.name, weightG: h.receiveReading.weightG, readingId: h.receiveReading.id.toString(), readingSeq: h.receiveReading.seq, stationId: h.receiveReading.stationId, detail: `Selisih ${deltaWeight(h.receiveReading.weightG - h.sendReading.weightG)}` });
    }
  }
  const checks = await checksFor([{ objectType: "LOT", objectId: l.id }, ...l.handoffs.map((h) => ({ objectType: "HANDOFF", objectId: h.id }))]);
  const grades = members.map((m) => m.grade);
  const order = { A: 3, B: 2, C: 1 } as const;
  return {
    kind: "LOT" as const,
    involvedUnitIds: [...new Set([l.unitId, l.currentUnitId, ...l.handoffs.flatMap((h) => [h.fromUnit.id, h.toUnit.id])])],
    qrCode: l.qrCode,
    id: l.id,
    status: l.status,
    category: { code: l.category.code, name: l.category.name, localTerm: l.category.localTerm },
    grade: grades.reduce((w, g) => (order[g] < order[w] ? g : w), "A" as "A" | "B" | "C"),
    unit: { id: l.unit.id, name: l.unit.name, code: l.unit.code },
    currentUnit: { id: l.currentUnit.id, name: l.currentUnit.name, code: l.currentUnit.code },
    weightG: l.weightG,
    membersWeightG: members.reduce((s, m) => s + m.verifiedWeightG, 0),
    createdAt: l.createdAt,
    createdBy: l.createdBy.name,
    isTest: l.testRunId !== null,
    members,
    openHandoff: l.handoffs.find((h) => !h.receivedAt) ? { id: l.handoffs.find((h) => !h.receivedAt)!.id, to: l.handoffs.find((h) => !h.receivedAt)!.toUnit.name } : null,
    timeline,
    checks,
  };
}

export async function passport(rawQr: string) {
  const qr = normalizeQr(rawQr);
  return qrKind(qr) === "LOT" ? lotPassport(qr) : batchPassport(qr);
}
