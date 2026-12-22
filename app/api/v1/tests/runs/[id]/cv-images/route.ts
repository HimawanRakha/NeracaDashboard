import { prisma } from "@/lib/db";
import { route } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { AppError, Errors } from "@/lib/errors";
import { getRunningRun } from "@/lib/testing/runs";
import { evalCvImage } from "@/lib/testing/scenarios";

export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * Unggah foto uji berlabel untuk CV_EVAL (multipart).
 * Kolom: "label" (kode kategori) dan satu atau lebih "file". Label juga dapat diambil dari nama folder
 * bila nama berkas berbentuk "<LABEL>/<nama>.jpg" atau "<LABEL>__<nama>.jpg".
 */
export const POST = route<{ id: string }>(["TESTER", "ADMIN"], async (req, { params, user }) => {
  const run = await getRunningRun(params.id);
  if (run.kind !== "CV_EVAL") throw new AppError(422, "WRONG_KIND", "Unggahan foto berlabel hanya untuk uji computer vision");
  const form = await req.formData().catch(() => null);
  if (!form) throw Errors.invalid("Kirim sebagai multipart/form-data");
  const defaultLabel = String(form.get("label") ?? "").trim().toUpperCase();
  const files = form.getAll("file").filter((f): f is File => typeof f !== "string");
  if (files.length === 0) throw Errors.invalid("Lampirkan minimal satu foto pada kolom \"file\"");
  const known = new Set((await prisma.materialCategory.findMany({ select: { code: true } })).map((c) => c.code));
  // Kode terpanjang dicek dulu agar awalan yang mirip tidak salah tangkap.
  const byLength = [...known].sort((a, b) => b.length - a.length);
  const results = [];
  for (const f of files) {
    const upper = f.name.toUpperCase();
    const fromName = byLength.find((c) => upper.startsWith(`${c}__`) || upper.startsWith(`${c}/`));
    const label = fromName ?? defaultLabel;
    if (!known.has(label)) {
      results.push({ file: f.name, error: `Label ${label || "(kosong)"} bukan kode kategori yang dikenal` });
      continue;
    }
    const rec = await evalCvImage({ run, userId: user.id, actor: userActor(user) }, Buffer.from(await f.arrayBuffer()), label, f.name);
    results.push({ file: f.name, seq: rec.seq, label, observed: rec.observed, pass: rec.pass });
  }
  return Response.json({ results }, { status: 201 });
});
