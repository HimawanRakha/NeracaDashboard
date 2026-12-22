import { route } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { getRunningRun } from "@/lib/testing/runs";
import { executeRun } from "@/lib/testing/scenarios";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Jalankan skenario otomatis (CHAIN_TRACE, ANOMALY_DETECTION, DOUBLE_CLAIM, MATCHING, CV_EVAL, RECORDING_TIME, OFFLINE_QUEUE). */
export const POST = route<{ id: string }>(["TESTER", "ADMIN"], async (_req, { params, user }) => {
  const run = await getRunningRun(params.id);
  return executeRun(run, user.id, userActor(user));
});
