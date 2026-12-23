import Link from "next/link";
import { Menu, ShoppingBag } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { homeFor, type RoleName } from "@/lib/access";
import { HeaderShell } from "./header-shell";

const LINKS = [
  { href: "#fitur", label: "Fitur" },
  { href: "#timbangan", label: "Timbangan pintar" },
  { href: "#kamera", label: "Kamera" },
  { href: "/peta", label: "Semua toko" },
];

/** Header beranda: tautan ke bagian halaman, lalu satu ajakan utama ke pasar. */
export function LandingHeader({ role }: { role: RoleName | null }) {
  const home = role ? homeFor(role) : "/pasar";
  const homeLabel = role === "OPERATOR" ? "Buka kasir" : role && home.startsWith("/dasbor") ? "Buka dasbor" : "Buka pasar";
  return (
    <HeaderShell>
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-6 px-5 md:h-[76px] md:px-8">
        <Link href="/" aria-label="Beranda CycleSale" className="shrink-0">
          <span className="group-data-[solid=true]:hidden">
            <Wordmark inverted className="text-[17px] md:text-[19px]" />
          </span>
          <span className="hidden group-data-[solid=true]:inline">
            <Wordmark className="text-[17px] md:text-[19px]" />
          </span>
        </Link>
        <nav aria-label="Bagian halaman" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="rounded-pill px-3.5 py-2 text-[15px] text-paper/85 transition-colors hover:text-lime group-data-[solid=true]:text-graphite group-data-[solid=true]:hover:bg-mint-2 group-data-[solid=true]:hover:text-forest">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          {!role ? (
            <Link href="/login" className="hidden rounded-pill px-4 py-2.5 text-[15px] font-medium text-paper hover:text-lime sm:block group-data-[solid=true]:text-forest group-data-[solid=true]:hover:bg-mint-2">
              Masuk
            </Link>
          ) : null}
          <Link href={home} className="flex h-11 items-center gap-2 rounded-pill bg-lime px-4 text-[15px] font-semibold whitespace-nowrap text-forest sm:px-5 transition-colors hover:bg-paper group-data-[solid=true]:bg-forest group-data-[solid=true]:text-paper group-data-[solid=true]:hover:bg-leaf">
            <ShoppingBag aria-hidden="true" className="h-4 w-4" /> {homeLabel}
          </Link>
          <details className="relative lg:hidden">
            <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-pill text-paper ring-1 ring-paper/40 group-data-[solid=true]:text-forest group-data-[solid=true]:ring-line [&::-webkit-details-marker]:hidden">
              <Menu aria-hidden="true" className="h-5 w-5" />
              <span className="sr-only">Buka menu</span>
            </summary>
            <div className="card absolute top-14 right-0 flex w-60 flex-col p-2">
              {LINKS.map((l) => (
                <a key={l.href} href={l.href} className="rounded-xl px-3 py-2.5 text-[15px] hover:bg-mint-2">
                  {l.label}
                </a>
              ))}
              {!role ? (
                <Link href="/login" className="rounded-xl px-3 py-2.5 text-[15px] font-medium text-leaf hover:bg-mint-2">
                  Masuk
                </Link>
              ) : null}
            </div>
          </details>
        </div>
      </div>
    </HeaderShell>
  );
}

export function LandingFooter() {
  const cols = [
    {
      title: "Pasar",
      links: [
        { href: "/pasar", label: "Beranda pasar" },
        { href: "/cari", label: "Belanja" },
        { href: "/peta", label: "Semua toko" },
      ],
    },
    {
      title: "Akun",
      links: [
        { href: "/login", label: "Masuk" },
        { href: "/keranjang", label: "Keranjang" },
        { href: "/pesanan", label: "Pesanan saya" },
      ],
    },
    {
      title: "Tentang",
      links: [
        { href: "#fitur", label: "Fitur" },
        { href: "#timbangan", label: "Timbangan pintar" },
        { href: "#kamera", label: "Kamera pengenal jenis" },
      ],
    },
  ];
  return (
    <footer className="panel-forest">
      <div className="mx-auto grid max-w-[1320px] gap-10 px-5 pt-14 pb-10 md:grid-cols-[1.3fr_2fr] md:px-8">
        <div className="flex max-w-sm flex-col gap-4">
          <Wordmark inverted className="text-[19px]" />
          <p className="text-[15px] leading-relaxed text-[#b9d3c6]">Pasar sampah terpilah dari TPS3R dan bank sampah untuk pengepul dan recycler. Ditimbang timbangan pintar, dicek kamera, dan tercatat sampai diambil.</p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {cols.map((c) => (
            <div key={c.title} className="flex flex-col gap-3">
              <p className="text-[14px] font-medium text-lime">{c.title}</p>
              <ul className="flex flex-col gap-2">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <a href={l.href} className="text-[15px] text-[#dce9e2] hover:text-paper hover:underline hover:underline-offset-4">
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="mx-auto flex max-w-[1320px] flex-wrap justify-between gap-3 border-t border-white/10 px-5 py-6 text-[13px] text-[#9fbcae] md:px-8">
        <span>© 2026 CycleSale, Jawa Timur.</span>
      </div>
    </footer>
  );
}
