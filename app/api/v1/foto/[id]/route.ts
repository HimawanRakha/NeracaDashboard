import { photoFor } from "@/lib/checks";
import { route } from "@/lib/http";

export const GET = route<{ id: string }>("any", async (_req, { user, params }) => {
  const f = await photoFor(user, params.id);
  return new Response(new Uint8Array(f.body), { headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=86400, immutable", "X-Content-Type-Options": "nosniff" } });
});
