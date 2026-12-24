import { z } from "zod";
import { json, parseBody, route } from "@/lib/http";
import { runTest, startManualTest } from "@/lib/testing";

export const maxDuration = 60;
const schema = z.union([z.object({ kind: z.enum(["NERACA_STOK", "SELISIH_RESI", "REKOMENDASI"]) }), z.object({ kind: z.enum(["KALIBRASI_TIMBANGAN", "AKURASI_AI"]), stationId: z.string().max(40).nullish() })]);

/** Uji otomatis selesai dalam satu panggilan; kalibrasi dan akurasi AI dibuka dulu lalu diisi bertahap. */
export const POST = route(["ADMIN"], async (req, { user }) => {
  const b = await parseBody(req, schema);
  const run = b.kind === "KALIBRASI_TIMBANGAN" || b.kind === "AKURASI_AI" ? await startManualTest(user, b.kind, b.stationId) : await runTest(user, b.kind);
  return json({ id: run.id, code: run.code, state: run.state, passed: run.passed, summary: run.summary }, 201);
});
