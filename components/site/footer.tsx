import Link from "next/link";
import { Mail } from "lucide-react";
import { Logo } from "./logo";

const COLS: { title: string; links: [string, string][] }[] = [
  { title: "Jelajahi", links: [["/pasar", "Pasar stok"], ["/rekomendasi", "Rekomendasi"], ["/lacak", "Lacak resi"], ["/data-daerah", "Data daerah"]] },
  { title: "Untuk siapa", links: [["/untuk-pemasok", "Bank sampah & TPS3R"], ["/untuk-pembeli", "Pengepul & recycler"], ["/untuk-pemerintah", "Pemerintah daerah"]] },
  { title: "Akun", links: [["/masuk", "Masuk"], ["/daftar", "Daftar"], ["/cara-kerja", "Cara kerja"]] },
];

export function SiteFooter({ sample }: { sample: boolean }) {
  const contact = process.env.CONTACT_EMAIL?.trim();
  return (
    <footer className="tanpa-cetak mt-24 border-t border-line">
      <div className="wadah grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="flex flex-col gap-4">
          <Logo />
          <p className="max-w-[34ch] text-[15px] text-slate">Jejak sampah terpilah dari meja timbang sampai pabrik daur ulang.</p>
          {contact ? <a href={`mailto:${contact}`} className="inline-flex min-h-9 items-center gap-2 self-start font-medium hover:text-leaf"><Mail className="size-4.5" aria-hidden />{contact}</a> : null}
        </div>
        {COLS.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <p className="pb-3 text-[14px] font-semibold text-slate">{c.title}</p>
            <ul className="flex flex-col gap-0.5">{c.links.map(([href, label]) => <li key={href}><Link href={href} className="inline-flex min-h-9 items-center text-[15.5px] font-medium hover:text-leaf">{label}</Link></li>)}</ul>
          </nav>
        ))}
      </div>
      <div className="wadah flex flex-wrap items-center justify-between gap-3 pb-10 text-[13.5px] text-slate">
        <p>CycleSale, Sustainable Industry Hack 2026, Track 3 Digital Circular Economy</p>
        {sample ? <p>Lembaga, orang, dan angka di situs ini adalah data contoh.</p> : null}
      </div>
    </footer>
  );
}
