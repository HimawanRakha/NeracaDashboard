"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X, LogOut, UserRound, ChevronDown } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string };

/** Navigasi atas seperti situs ROBRIES: wordmark kiri, tautan teks, akun di kanan. */
export function TopNav({ items, userName, roleLabel, unitName, logout, extra }: { items: Item[]; userName: string; roleLabel: string; unitName?: string | null; logout: () => Promise<void>; extra?: Item | null }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/dasbor" ? pathname === href : pathname === href || pathname.startsWith(href + "/"));
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur-md no-print">
      <div className="mx-auto flex h-[72px] max-w-[1320px] items-center gap-8 px-5 md:px-8">
        <Link href="/" className="shrink-0" aria-label="Beranda CycleSale">
          <Wordmark className="text-[19px]" />
        </Link>
        <nav aria-label="Navigasi utama" className="hidden min-w-0 flex-1 xl:block">
          <ul className="flex items-center gap-x-6">
            {items.map((it) => (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={isActive(it.href) ? "page" : undefined}
                  className={cn("relative py-2 text-[15px] whitespace-nowrap transition-colors hover:text-ink", isActive(it.href) ? "font-medium text-ink after:absolute after:inset-x-0 after:-bottom-[23px] after:h-[3px] after:rounded-t-full after:bg-leaf" : "text-graphite")}
                >
                  {it.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto hidden shrink-0 items-center gap-3 xl:flex">
          {extra && items.length <= 6 ? (
            <Link href={extra.href} className="rounded-pill bg-leaf px-4 py-2 text-sm font-medium whitespace-nowrap text-paper hover:bg-forest">
              {extra.label}
            </Link>
          ) : null}
          <AccountMenu userName={userName} roleLabel={roleLabel} unitName={unitName} logout={logout} extra={extra} />
        </div>
        <button type="button" className="ml-auto flex h-11 w-11 cursor-pointer items-center justify-center rounded-pill hover:bg-concrete xl:hidden" aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? "Tutup menu" : "Buka menu"} onClick={() => setOpen((v) => !v)}>
          {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
      {open ? (
        <nav id="mobile-nav" aria-label="Navigasi utama" className="border-t border-line bg-paper px-5 pb-6 xl:hidden">
          <ul className="flex flex-col py-2">
            {extra ? (
              <li>
                <Link href={extra.href} onClick={() => setOpen(false)} className="block py-3 text-lg font-medium">
                  {extra.label}
                </Link>
              </li>
            ) : null}
            {items.map((it) => (
              <li key={it.href}>
                <Link href={it.href} onClick={() => setOpen(false)} aria-current={isActive(it.href) ? "page" : undefined} className={cn("block py-3 text-lg", isActive(it.href) ? "font-semibold" : "text-graphite")}>
                  {it.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-line pt-4">
            <div className="text-sm">
              <p className="font-medium">{userName}</p>
              <p className="text-graphite">
                {roleLabel}
                {unitName ? `, ${unitName}` : ""}
              </p>
            </div>
            <form action={logout}>
              <button type="submit" className="flex cursor-pointer items-center gap-2 rounded-pill px-4 py-2 ring-1 ring-ink">
                <LogOut aria-hidden="true" className="h-4 w-4" /> Keluar
              </button>
            </form>
          </div>
        </nav>
      ) : null}
    </header>
  );
}

function AccountMenu({ userName, roleLabel, unitName, logout, extra }: { userName: string; roleLabel: string; unitName?: string | null; logout: () => Promise<void>; extra?: Item | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="true" className="flex h-10 cursor-pointer items-center gap-1.5 rounded-pill pr-2.5 pl-2 hover:bg-concrete">
        <UserRound aria-hidden="true" className="h-5 w-5" />
        <span className="sr-only">Akun {userName}</span>
        <ChevronDown aria-hidden="true" className="h-4 w-4 text-graphite" />
      </button>
      {open ? (
        <div className="absolute top-12 right-0 flex w-72 flex-col gap-3 rounded-2xl bg-paper p-4 shadow-[0_8px_30px_rgba(12,52,44,0.14)] ring-1 ring-line">
          <div className="text-sm">
            <p className="font-medium">{userName}</p>
            <p className="text-graphite">
              {roleLabel}
              {unitName ? `, ${unitName}` : ""}
            </p>
          </div>
          {extra ? (
            <Link href={extra.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-2 text-sm hover:bg-concrete">
              {extra.label}
            </Link>
          ) : null}
          <form action={logout} className="border-t border-line pt-3">
            <button type="submit" className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-concrete">
              <LogOut aria-hidden="true" className="h-4 w-4" /> Keluar
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
