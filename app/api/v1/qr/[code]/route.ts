import { route } from "@/lib/http";
import { normalizeQr, qrSvg } from "@/lib/qr";

export const runtime = "nodejs";

/** Gambar QR (SVG) untuk label stiker. Isi QR = kode NRC saja agar dapat dipindai luring. */
export const GET = route<{ code: string }>("any", async (_req, { params }) => {
  const code = normalizeQr(decodeURIComponent(params.code));
  const svg = await qrSvg(code);
  return new Response(svg, { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "private, max-age=86400" } });
});
