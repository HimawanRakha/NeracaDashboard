import type { Metadata } from "next";
import { Wordmark } from "@/components/brand/wordmark";
import Link from "next/link";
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

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  const { callbackUrl } = await searchParams;
  const quick = await quickAccounts();
  return (
    <main className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-6 py-8 md:px-12">
        <Wordmark />
        <div className="flex flex-1 flex-col justify-center gap-8 py-12">
          <div className="flex max-w-md flex-col gap-4">
            <h1 className="h-brand">Setiap kilogram, ditimbang dua kali</h1>
            <p className="lede">
              Pasar sampah terpilah dari TPS dan bank sampah. Berat dari timbangan pintar, jenis dicek kamera, dan ditimbang ulang saat Anda ambil.
            </p>
            <Link href="/" className="self-start text-[15px] underline underline-offset-4">
              Lihat peta tanpa masuk
            </Link>
          </div>
          {quick ? (
            <>
              <QuickLogin accounts={quick} callbackUrl={callbackUrl} />
              <div className="flex max-w-xl items-center gap-3 text-[14px] text-graphite">
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
                atau dengan email dan kata sandi
                <span className="h-px flex-1 bg-line" aria-hidden="true" />
              </div>
            </>
          ) : null}
          <LoginForm callbackUrl={callbackUrl} />
        </div>
        <p className="text-[13px] text-graphite">Lingkungan laboratorium TKT 3–4. Data uji dan data pilot dipisahkan.</p>
      </div>
      <div className="relative hidden overflow-hidden bg-concrete lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/foto/barang/pet-bening-2.webp" alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-x-10 bottom-10 flex max-w-sm flex-col gap-2 rounded-3xl bg-paper/95 p-6">
          <p className="flex items-center gap-2 text-sm text-graphite">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[#2c64cf]" /> Botol plastik bening
          </p>
          <p className="num text-3xl font-semibold">9,47 kg</p>
          <p className="text-[15px] text-graphite">Ditimbang di Bank Sampah Sekar Melati. Saat diambil pengepul, kasir menimbang ulang: 9,42 kg, selisih 0,5%, sesuai.</p>
        </div>
      </div>
    </main>
  );
}
