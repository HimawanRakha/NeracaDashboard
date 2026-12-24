import type { Metadata } from "next";
import { SearchX } from "lucide-react";
import { Logo } from "@/components/site/logo";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function NotFound() {
  return (
    <main className="wadah flex min-h-[80dvh] flex-col items-center justify-center gap-6 text-center">
      <Logo />
      <span className="grid size-16 place-items-center rounded-full bg-lime-soft text-leaf"><SearchX className="size-7" aria-hidden /></span>
      <h1 className="judul-2">Halaman ini tidak ada</h1>
      <p className="text-slate">Alamatnya mungkin salah ketik atau sudah dipindah.</p>
      <div className="flex flex-wrap justify-center gap-3"><ButtonLink href="/" arrow>Ke beranda</ButtonLink><ButtonLink href="/pasar" variant="putih">Buka pasar stok</ButtonLink></div>
    </main>
  );
}
