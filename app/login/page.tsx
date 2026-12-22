import type { Metadata } from "next";
import Link from "next/link";
import { Camera, Landmark, MapPin, Scale } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { LoginForm } from "./login-form";
import { QuickLogin, type QuickAccountView } from "./quick-login";
import { prisma } from "@/lib/db";
import { QUICK_ACCOUNTS, quickLoginEnabled } from "@/lib/quick-login";

export const metadata: Metadata = { title: "Masuk" };
export const dynamic = "force-dynamic";

/** Akun masuk cepat beserta unitnya. Bila basis data belum siap, bagian ini tidak ditampilkan. */
async function quickAccounts(): Promise<QuickAccountView[] | null> {
  if (!quickLoginEnabled()) return null;
  try {
    const users = await prisma.user.findMany({
      where: { email: { in: QUICK_ACCOUNTS.map((a) => a.email) } },
      select: { email: true, name: true, unit: { select: { name: true } } },
    });
    const byEmail = new Map(users.map((u) => [u.email, u]));
    return QUICK_ACCOUNTS.map((a) => {
      const u = byEmail.get(a.email);
      return { ...a, subtitle: u ? (u.unit?.name ?? u.name.replace(/\s*\(.*\)$/, "")) : "Belum ada, jalankan seed", available: Boolean(u) };
    });
  } catch {
    return null;
  }
}

const FEATURES = [
  { icon: Scale, title: "Ditimbang timbangan pintar", text: "Berat dikirim alat, tidak diketik ulang." },
  { icon: Camera, title: "Dicek kamera", text: "Jenis material disarankan otomatis." },
  { icon: Landmark, title: "Tercatat untuk daerah", text: "Rekap siap untuk DLH dan SIPSN." },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  const { callbackUrl } = await searchParams;
  const quick = await quickAccounts();
  return (
    <main className="grid min-h-dvh bg-concrete lg:grid-cols-[1.05fr_1fr]">
      <div className="flex flex-col px-5 py-7 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between gap-4">
          <Wordmark className="text-[19px]" />
          <Link href="/pasar" className="flex items-center gap-1.5 rounded-pill px-3 py-2 text-[14px] font-medium text-leaf hover:bg-mint">
            <MapPin aria-hidden="true" className="h-4 w-4" /> Lihat pasar tanpa masuk
          </Link>
        </div>
        <div className="flex flex-1 flex-col justify-center gap-8 py-10">
          <div className="flex max-w-xl flex-col gap-4">
            <span className="eyebrow self-start">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-leaf" /> Pasar sampah terpilah
            </span>
            <h1 className="h-brand">
              Sampah terpilah, <span className="text-leaf">tercatat sampai tujuan.</span>
            </h1>
            <p className="lede">TPS dan bank sampah menjual material terpilah, pembeli memesan dari pasar, dan pemerintah daerah melihat tonase yang benar-benar tersalurkan.</p>
          </div>
          {quick ? <QuickLogin accounts={quick} callbackUrl={callbackUrl} /> : null}
          <details className="card group w-full max-w-xl p-4 sm:p-5" open={!quick}>
            <summary className="cursor-pointer list-none text-[15px] font-medium text-ink marker:hidden">
              <span className="flex items-center justify-between gap-3">
                Masuk dengan email dan kata sandi
                <span aria-hidden="true" className="text-leaf transition-transform group-open:rotate-45">+</span>
              </span>
            </summary>
            <div className="pt-4">
              <LoginForm callbackUrl={callbackUrl} />
            </div>
          </details>
        </div>
        <p className="text-[13px] text-graphite">Lingkungan laboratorium TKT 3–4. Data uji dan data pilot dipisahkan.</p>
      </div>

      <aside className="panel-forest relative hidden overflow-hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:p-12">
        <LeafPattern />
        <div className="relative flex max-w-md flex-col gap-3">
          <p className="text-[14px] font-medium tracking-wide text-lime uppercase">Setiap kilogram, ditimbang dua kali</p>
          <p className="text-[30px] leading-tight font-semibold">Dari karung di TPS sampai pabrik daur ulang, beratnya tetap bisa dibuktikan.</p>
        </div>

        <figure className="relative mx-auto my-8 w-full max-w-md">
          <div className="overflow-hidden rounded-[28px] ring-1 ring-white/15">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/foto/barang/pet-bening-2.webp" alt="Karung botol plastik bening di atas timbangan" className="aspect-[4/3] w-full object-cover" />
          </div>
          <figcaption className="absolute -bottom-6 left-6 right-6 flex flex-col gap-1 rounded-2xl bg-paper p-5 text-ink shadow-[0_20px_40px_-20px_rgba(0,0,0,0.5)]">
            <span className="flex items-center gap-2 text-[13px] text-graphite">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#2c64cf]" /> Botol plastik bening, Bank Sampah Sekar Melati
            </span>
            <span className="flex items-baseline justify-between gap-3">
              <span className="num text-[28px] font-semibold">9,47 kg</span>
              <span className="rounded-pill bg-mint px-2.5 py-0.5 text-[13px] font-medium text-leaf">Ditimbang ulang 9,42 kg · sesuai</span>
            </span>
          </figcaption>
        </figure>

        <ul className="relative mt-6 grid grid-cols-3 gap-3">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex flex-col gap-2 rounded-2xl bg-white/8 p-4 ring-1 ring-white/10">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime text-forest">
                <f.icon aria-hidden="true" className="h-[18px] w-[18px]" />
              </span>
              <span className="text-[14px] leading-snug font-medium">{f.title}</span>
              <span className="text-[12px] leading-snug text-[#b9d3c6]">{f.text}</span>
            </li>
          ))}
        </ul>
      </aside>
    </main>
  );
}

/** Daun-daun samar sebagai hiasan latar panel hijau. */
function LeafPattern() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute -top-10 -right-16 h-[420px] w-[420px] opacity-[0.12]" viewBox="0 0 200 200" fill="none">
      <path d="M30 170C30 90 80 40 170 30c-4 88-56 142-140 140Z" fill="#e3ef26" />
      <path d="M40 160c26-36 58-66 100-90" stroke="#0c342c" strokeWidth="4" strokeLinecap="round" />
      <path d="M78 122c-2-16 0-30 6-44M104 98c10-6 22-10 36-12" stroke="#0c342c" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
