import { prisma } from "@/lib/db";
import { route } from "@/lib/http";
import type { CvTop } from "@/lib/capture-votes";
import { parseLabel } from "@/lib/capture-votes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * GET /api/v1/capture-sessions/export — data latih kamera: satu baris per foto dari sesi yang sudah diputuskan petugas.
 * Label akhir = keputusan petugas (bukan tebakan kamera). Kolom path relatif terhadap PHOTO_DIR.
 */
export const GET = route(["ADMIN", "TESTER"], async () => {
  const sessions = await prisma.captureSession.findMany({
    where: { state: "SELESAI", finalCategory: { not: null } },
    include: { photos: { orderBy: { shotIndex: "asc" } }, unit: { select: { code: true } } },
    orderBy: { createdAt: "asc" },
  });
  const head = ["session_id", "unit", "shot", "photo_id", "path", "sha256", "weight_g", "label", "category", "grade", "cv_label", "cv_p", "corrected", "reasons", "taken_at"];
  const rows = [head.join(",")];
  for (const s of sessions) {
    for (const p of s.photos) {
      const top = (p.cvTop as CvTop)?.[0];
      rows.push(
        [
          s.id,
          s.unit.code,
          p.shotIndex,
          p.id,
          p.path,
          p.sha256,
          p.weightG,
          `${s.finalCategory}:${s.finalGrade}`,
          s.finalCategory,
          s.finalGrade,
          top ? parseLabel(top.label).category : "",
          top?.p ?? "",
          s.corrected ?? "",
          s.reasons.join("|"),
          p.createdAt.toISOString(),
        ]
          .map(esc)
          .join(","),
      );
    }
  }
  return new Response(rows.join("\n") + "\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="neraca-data-latih-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
});
