import { route } from "@/lib/http";
import { recommendForLot } from "@/lib/matching";

export const runtime = "nodejs";

/** Tiga rekomendasi pembeli beserta alasannya. */
export const GET = route<{ qr: string }>(["OPERATOR", "ADMIN", "TESTER"], async (_req, { params }) => {
  return recommendForLot(decodeURIComponent(params.qr));
});
