import { z } from "zod";
import { json, parseBody, route } from "@/lib/http";
import { addAccuracy, addCalibration, finishManualTest } from "@/lib/testing";

const pile = z.number().int().min(0).max(5000);
const schema = z.union([
  z.object({ aksi: z.literal("beban"), loadG: z.number().int().min(100).max(5_000_000) }),
  z.object({ aksi: z.literal("sampel"), checkId: z.string().min(1), counts: z.object({ bersih: pile, sedang: pile, kotor: pile, salah: pile }) }),
  z.object({ aksi: z.literal("selesai") }),
]);

export const POST = route<{ id: string }>(["ADMIN"], async (req, { user, params }) => {
  const b = await parseBody(req, schema);
  if (b.aksi === "selesai") { const r = await finishManualTest(user, params.id); return { passed: r.passed, summary: r.summary }; }
  const r = b.aksi === "beban" ? await addCalibration(params.id, b.loadG) : await addAccuracy(params.id, b.checkId, b.counts);
  return json({ seq: r.seq, label: r.label, expected: r.expected, actual: r.actual, pass: r.pass }, 201);
});
