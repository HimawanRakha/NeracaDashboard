"use client";

import { RotateCcw } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="wadah flex min-h-[80dvh] flex-col items-center justify-center gap-5 text-center">
      <h1 className="judul-2">Halaman ini gagal dimuat</h1>
      <p className="max-w-[46ch] text-slate">Datamu tidak berubah. Coba muat ulang. Kalau masih gagal, beri tahu admin{error.digest ? ` dan sebutkan kode ${error.digest}` : ""}.</p>
      <div className="flex gap-3"><Button icon={RotateCcw} onClick={reset}>Muat ulang</Button><ButtonLink href="/" variant="putih">Ke beranda</ButtonLink></div>
    </main>
  );
}
