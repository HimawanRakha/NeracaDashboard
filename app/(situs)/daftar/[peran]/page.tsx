import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { GAMBAR, type NamaGambar } from "@/lib/gambar";
import { REGISTER_ROLES, type RegisterRole } from "@/lib/registration";
import { publicPrices } from "@/lib/showcase";
import { RegisterForm } from "./register-form";

const INFO: Record<RegisterRole, { title: string; img: NamaGambar; points: string[] }> = {
  pemasok: { title: "Daftarkan bank sampah", img: "langkah/stok", points: ["Setoran dan tabungan nasabah tercatat rapi", "Stok langsung tampil di pasar", "Timbangan boleh menyusul"] },
  pengepul: { title: "Daftar sebagai pengepul", img: "truk", points: ["Rute jemput termurah disusun otomatis", "Bisa menjual lagi dengan asal yang jelas"] },
  recycler: { title: "Daftar sebagai recycler", img: "langkah/resi", points: ["Bahan baku dengan mutu tertulis", "Asalnya terlacak sampai bank sampah"] },
  pemerintah: { title: "Minta akses dasbor", img: "kota", points: ["Aliran per jenis tanpa input ulang", "Ekspor untuk SIPSN"] },
};

type P = { params: Promise<{ peran: string }> };
const roleOf = (x: string): RegisterRole | null => (REGISTER_ROLES as readonly string[]).includes(x) ? (x as RegisterRole) : null;
export async function generateMetadata({ params }: P): Promise<Metadata> { const r = roleOf((await params).peran); return { title: r ? INFO[r].title : "Daftar" }; }

export default async function DaftarPeranPage({ params }: P) {
  const role = roleOf((await params).peran);
  if (!role) notFound();
  const i = INFO[role];
  const g = GAMBAR[i.img];
  return (
    <div className="wadah grid gap-12 pt-8 sm:pt-12 lg:grid-cols-[minmax(0,540px)_1fr] lg:gap-20">
      <div><h1 className="judul-2 pb-7">{i.title}</h1><RegisterForm role={role} prices={role === "pemasok" ? await publicPrices() : []} /></div>
      <aside className="hidden lg:block">
        <div className="sticky top-[104px] flex flex-col items-center gap-8 rounded-[40px] rounded-tr-[160px] bg-lime-soft px-10 py-12">
          <Image src={g.src} width={g.width} height={g.height} alt="" priority sizes="460px" className="h-auto max-h-[340px] w-auto max-w-full object-contain" />
          <ul className="flex w-full max-w-[380px] flex-col gap-3">{i.points.map((p) => <li key={p} className="flex items-start gap-3 text-[16.5px] font-medium"><span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-leaf text-white"><Check className="size-3.5" aria-hidden /></span>{p}</li>)}</ul>
        </div>
      </aside>
    </div>
  );
}
