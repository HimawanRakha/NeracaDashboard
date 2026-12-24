import { requireUnit } from "@/lib/auth";
import { route } from "@/lib/http";
import { unitScale } from "@/lib/readings";
import { activeRules } from "@/lib/rules";

/** Angka terbaru timbangan milik lembaga ini. Layar meja setoran menanyakannya tiap detik. */
export const GET = route(["PEMASOK", "PENGEPUL", "RECYCLER"], async (_req, { user }) => ({ scale: await unitScale(requireUnit(user), (await activeRules()).readingFreshSec) }));
