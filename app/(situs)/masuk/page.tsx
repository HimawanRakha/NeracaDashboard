import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { GAMBAR } from "@/lib/gambar";
import { QUICK_ACCOUNTS, quickLoginEnabled } from "@/lib/quick-login";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default async function MasukPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const g = GAMBAR["langkah/timbang"];
  return (
    <div className="wadah grid gap-14 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,480px)_1fr] lg:items-center">
      <div>
        <h1 className="judul-2 pb-2">Masuk</h1>
        <p className="pb-7 text-slate">Belum punya akun? <Link href="/daftar" className="font-semibold text-leaf underline underline-offset-4">Daftarkan lembagamu</Link></p>
        <LoginForm to={q.ke ?? q.callbackUrl ?? ""} quick={quickLoginEnabled() ? QUICK_ACCOUNTS : []} />
      </div>
      <div className="hidden justify-center rounded-[40px] rounded-tr-[160px] bg-lime-soft py-14 lg:flex"><Image src={g.src} width={g.width} height={g.height} alt="" priority sizes="480px" className="h-auto w-[min(76%,460px)]" /></div>
    </div>
  );
}
