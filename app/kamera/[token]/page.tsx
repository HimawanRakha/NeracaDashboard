import type { Metadata } from "next";
import { TimerOff } from "lucide-react";
import { PhoneCamera } from "@/components/quality/phone-camera";
import { Logo } from "@/components/site/logo";
import { readCameraToken } from "@/lib/camera-token";
import { checkView } from "@/lib/checks";

export const metadata: Metadata = { title: "Kamera", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Dibuka HP dari QR. Tidak perlu masuk akun: tautannya hanya mengizinkan kirim foto ke satu pemeriksaan. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = readCameraToken(token);
  const c = t ? await checkView(t.checkId).catch(() => null) : null;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col px-5 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <Logo />
      {c ? <PhoneCamera token={token} code={c.code} unit={c.unit} initial={{ status: c.status, left: c.left, photos: c.photos.map((p) => ({ id: p.id, state: p.result.state, reason: p.result.state === "GAGAL" ? p.result.reason : null })) }} />
        : <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center"><span className="grid size-20 place-items-center rounded-full bg-amber-soft"><TimerOff className="size-9 text-amber" aria-hidden /></span><h1 className="judul-2">Tautan sudah habis</h1><p className="text-[17px] text-slate">Buka QR baru dari komputer.</p></div>}
    </main>
  );
}
