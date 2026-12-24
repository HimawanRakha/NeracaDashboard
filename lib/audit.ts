import { createHash } from "node:crypto";
import { prisma, txTimeout, type Tx } from "./db";
import { canonicalJson, toJsonSafe } from "./json";
import type { ActorType } from "@prisma/client";

export const AUDIT_GENESIS = "0".repeat(64);
const AUDIT_LOCK_KEY = 7243001;

export type Actor = { type: ActorType; id: string };
export const SYSTEM_ACTOR: Actor = { type: "SYSTEM", id: "system" };

export type AuditEntry = {
  actor: Actor;
  action: string;
  objectType: string;
  objectId: string;
  before?: unknown;
  after?: unknown;
};

/**
 * Entri audit dikumpulkan selama transaksi dan ditulis di akhir transaksi yang sama.
 * Kunci advisory diambil hanya saat penulisan, sehingga tidak ada siklus kunci
 * dengan penguncian baris (mis. registri klaim) dan rantai hash tetap berurutan.
 */
export class AuditBuffer {
  readonly entries: AuditEntry[] = [];
  push(entry: AuditEntry) {
    this.entries.push(entry);
  }
}

export function rowContent(row: {
  actorType: string;
  actorId: string;
  action: string;
  objectType: string;
  objectId: string;
  before: unknown;
  after: unknown;
  at: Date;
}) {
  return canonicalJson({
    actorType: row.actorType,
    actorId: row.actorId,
    action: row.action,
    objectType: row.objectType,
    objectId: row.objectId,
    before: row.before ?? null,
    after: row.after ?? null,
    at: row.at.toISOString(),
  });
}

export function hashRow(prevHash: string, content: string) {
  return createHash("sha256").update(prevHash + content).digest("hex");
}

export async function flushAudit(tx: Tx, entries: AuditEntry[]) {
  if (entries.length === 0) return;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK_KEY})`;
  const last = await tx.auditLog.findFirst({ orderBy: { id: "desc" }, select: { hash: true } });
  let prevHash = last?.hash ?? AUDIT_GENESIS;
  for (const e of entries) {
    const at = new Date();
    const before = e.before === undefined ? null : toJsonSafe(e.before);
    const after = e.after === undefined ? null : toJsonSafe(e.after);
    const content = rowContent({
      actorType: e.actor.type,
      actorId: e.actor.id,
      action: e.action,
      objectType: e.objectType,
      objectId: e.objectId,
      before,
      after,
      at,
    });
    const hash = hashRow(prevHash, content);
    await tx.auditLog.create({
      data: {
        actorType: e.actor.type,
        actorId: e.actor.id,
        action: e.action,
        objectType: e.objectType,
        objectId: e.objectId,
        before: before ?? undefined,
        after: after ?? undefined,
        at,
        prevHash,
        hash,
      },
    });
    prevHash = hash;
  }
}

/** Menjalankan fungsi dalam satu transaksi; entri audit ditulis di akhir transaksi yang sama. */
export async function withTx<T>(fn: (tx: Tx, audit: AuditBuffer) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      const audit = new AuditBuffer();
      const result = await fn(tx, audit);
      await flushAudit(tx, audit.entries);
      return result;
    },
    { maxWait: txTimeout(15_000), timeout: txTimeout(30_000) },
  );
}

/** Menulis satu entri audit dalam transaksi sendiri (untuk kejadian tanpa perubahan data lain). */
export async function auditNow(entry: AuditEntry) {
  await prisma.$transaction((tx) => flushAudit(tx, [entry]));
}

export type AuditVerifyResult = {
  ok: boolean;
  count: number;
  brokenAtId: string | null;
  reason: string | null;
  lastHash: string | null;
};

/** Memeriksa rantai hash log audit dari awal hingga akhir. */
export async function verifyAuditChain(): Promise<AuditVerifyResult> {
  let prevHash = AUDIT_GENESIS;
  let cursor: bigint | undefined;
  let count = 0;
  for (;;) {
    const rows = await prisma.auditLog.findMany({
      take: 1000,
      ...(cursor !== undefined ? { skip: 1, cursor: { id: cursor } } : {}),
      orderBy: { id: "asc" },
    });
    if (rows.length === 0) break;
    for (const r of rows) {
      if (r.prevHash !== prevHash) {
        return { ok: false, count, brokenAtId: r.id.toString(), reason: "prevHash tidak cocok dengan baris sebelumnya", lastHash: prevHash };
      }
      const expected = hashRow(prevHash, rowContent(r));
      if (expected !== r.hash) {
        return { ok: false, count, brokenAtId: r.id.toString(), reason: "Isi baris berubah setelah ditulis", lastHash: prevHash };
      }
      prevHash = r.hash;
      count++;
    }
    cursor = rows[rows.length - 1].id;
  }
  return { ok: true, count, brokenAtId: null, reason: null, lastHash: count ? prevHash : null };
}
