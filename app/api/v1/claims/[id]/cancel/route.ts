import { route } from "@/lib/http";
import { userActor } from "@/lib/auth";
import { cancelClaim } from "@/lib/claims";

export const runtime = "nodejs";

/** Batalkan klaim tanpa menghapus riwayat. */
export const POST = route<{ id: string }>(["CLAIMANT", "ADMIN", "GOVERNMENT"], async (_req, { params, user }) => {
  const claim = await cancelClaim(params.id, userActor(user), { id: user.id, role: user.role });
  return { claim };
});
