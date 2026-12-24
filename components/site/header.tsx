"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Menu, Search, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { ButtonLink, IconButton } from "@/components/ui/button";
import { Logo } from "./logo";
import { SearchDialog } from "./search-dialog";

const NAV = [
  { href: "/cara-kerja", label: "Cara kerja" },
  { href: "/pasar", label: "Pasar stok" },
  { href: "/untuk-pemasok", label: "Untuk pemasok" },
  { href: "/untuk-pembeli", label: "Untuk pembeli" },
  { href: "/untuk-pemerintah", label: "Untuk pemerintah" },
];

export function SiteHeader({ appHref }: { appHref: string | null }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(false);
  const [solid, setSolid] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const on = () => setSolid(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", esc);
    };
  }, [open]);

  const active = (h: string) => path === h || path.startsWith(`${h}/`);
  return (
    <>
      <header className={cn("tanpa-cetak sticky top-0 z-40 transition-[background-color,box-shadow] duration-300", solid ? "bg-white/88 shadow-[0_1px_0_var(--color-line)] backdrop-blur-xl" : "bg-transparent")}>
        <a href="#isi" className="sr-only focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Langsung ke isi</a>
        <div className="wadah flex h-[72px] items-center justify-between gap-4 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <Link href="/" aria-label="Beranda CycleSale" className="justify-self-start rounded-full"><Logo /></Link>
          <nav aria-label="Menu utama" className="hidden lg:block">
            <ul className="flex items-center gap-0.5">
              {NAV.map((n) => (
                <li key={n.href}><Link href={n.href} aria-current={active(n.href) ? "page" : undefined} className={cn("flex h-10 items-center rounded-full px-4 text-[14.5px] font-medium transition-colors", active(n.href) ? "bg-ghost" : "hover:bg-mist")}>{n.label}</Link></li>
              ))}
            </ul>
          </nav>
          <div className="flex items-center gap-2 justify-self-end">
            <IconButton icon={Search} label="Cari" variant="putih" className="shadow-none hover:bg-mist hover:shadow-none" onClick={() => setSearch(true)} />
            {appHref ? (
              <ButtonLink href={appHref} variant="gelap" size="s" arrow className="hidden sm:inline-flex">Buka aplikasi</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/masuk" variant="putih" size="s" className="hidden sm:inline-flex">Masuk</ButtonLink>
                <ButtonLink href="/daftar" variant="gelap" size="s" className="hidden sm:inline-flex">Daftar</ButtonLink>
              </>
            )}
            <IconButton icon={Menu} label="Buka menu" variant="gelap" className="lg:hidden" aria-expanded={open} onClick={() => setOpen(true)} />
          </div>
        </div>
      </header>
      {open ? (
        <div role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-0 z-50 flex animate-muncul flex-col bg-white lg:hidden">
          <div className="wadah flex h-[72px] items-center justify-between">
            <Logo />
            <button ref={closeRef} type="button" aria-label="Tutup menu" onClick={() => setOpen(false)} className="grid size-11 place-items-center rounded-full bg-mist"><X className="size-5" aria-hidden /></button>
          </div>
          <nav aria-label="Menu" className="wadah flex-1 overflow-y-auto pt-4">
            <ul className="flex flex-col">
              {[...NAV, { href: "/lacak", label: "Lacak resi" }, { href: "/data-daerah", label: "Data daerah" }].map((n) => (
                <li key={n.href}><Link href={n.href} aria-current={active(n.href) ? "page" : undefined} className="flex items-center justify-between border-b border-line py-4 text-[22px] font-semibold tracking-[-0.03em]">{n.label}<ArrowUpRight className="size-5 text-slate" aria-hidden /></Link></li>
              ))}
            </ul>
          </nav>
          <div className="wadah flex gap-3 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {appHref ? <ButtonLink href={appHref} size="l" arrow className="flex-1">Buka aplikasi</ButtonLink> : <><ButtonLink href="/masuk" variant="garis" size="l" className="flex-1">Masuk</ButtonLink><ButtonLink href="/daftar" size="l" className="flex-1">Daftar</ButtonLink></>}
          </div>
        </div>
      ) : null}
      <SearchDialog open={search} onClose={() => setSearch(false)} />
    </>
  );
}
