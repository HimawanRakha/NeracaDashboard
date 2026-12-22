import { route } from "@/lib/http";
import { verifyAuditChain } from "@/lib/audit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Periksa rantai hash log audit dari awal hingga akhir. */
export const GET = route(["ADMIN"], async () => {
  const t0 = Date.now();
  const r = await verifyAuditChain();
  return { ...r, checkedAt: new Date().toISOString(), durationMs: Date.now() - t0 };
});
