"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { ClipboardList, Landmark, LayoutDashboard, LogIn, LogOut, Map, Package, ReceiptText, Scale, Search, ShoppingBag, ShoppingCart, type LucideIcon } from "lucide-react";
import { Wordmark } from "@/components/brand/wordmark";
import { cn } from "@/lib/cn";

export type NavUser = { name: string; roleLabel: string; unitName: string | null; role: string } | null;

type Tab = { href: string; label: string; icon: LucideIcon; badge?: number; match?: (p: string) => boolean };

/** Menu per peran, sama di desktop (atas) dan ponsel (bawah). Maksimal lima tab. */
export function tabsFor(user: NavUser, cartCount: number, incoming: number): Tab[] {
  const map: Tab = { href: "/", label: "Peta", icon: Map, match: (p) => p === "/" || p.startsWith("/toko/") };
  const shop: Tab = { href: "/cari", label: "Belanja", icon: ShoppingBag, match: (p) => p === "/cari" || p.startsWith("/barang/") };
  if (user?.role === "BUYER") {
    return [map, shop, { href: "/keranjang", label: "Keranjang", icon: ShoppingCart, badge: cartCount }, { href: "/pesanan", label: "Pesanan", icon: ReceiptText }];
  }
  if (user?.role === "OPERATOR") {
    return [
      { href: "/kasir", label: "Timbang", icon: Scale, match: (p) => p === "/kasir" },
      { href: "/kasir/pesanan", label: "Pesanan", icon: ClipboardList, badge: incoming },
      { href: "/kasir/stok", label: "Stok", icon: Package },
      map,
    ];
  }
  if (user?.role === "GOVERNMENT") {
    return [map, { href: "/dasbor/daerah", label: "Capaian daerah", icon: Landmark, match: (p) => p.startsWith("/dasbor") }];
  }
  if (user) return [map, shop, { href: "/dasbor", label: "Admin", icon: LayoutDashboard, match: (p) => p.startsWith("/dasbor") }];
  return [map, shop];
}

export function SiteNav({ user, cartCount, incoming, logout }: { user: NavUser; cartCount: number; incoming: number; logout: () => Promise<void> }) {
  const pathname = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  const tabs = tabsFor(user, cartCount, incoming);
  const active = (t: Tab) => (t.match ? t.match(pathname) : pathname === t.href || pathname.startsWith(t.href + "/"));
  const showSearch = user?.role !== "OPERATOR";

  return (
    <>
      <header className="sticky top-0 z-[1100] border-b border-line bg-paper/90 backdrop-blur-md no-print">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-4 md:h-[72px] md:gap-6 md:px-6">
          <Link href={user?.role === "OPERATOR" ? "/kasir" : "/"} className="shrink-0" aria-label="Beranda NERACA">
            <Wordmark className="text-[17px] md:text-[19px]" />
          </Link>
          {showSearch ? (
            <form
              role="search"
              className="hidden max-w-md flex-1 md:block"
              onSubmit={(e) => {
                e.preventDefault();
                router.push(q.trim() ? `/cari?q=${encodeURIComponent(q.trim())}` : "/cari");
              }}
            >
              <label className="relative block">
                <span className="sr-only">Cari barang atau lokasi</span>
                <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-graphite" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  type="search"
                  placeholder="Cari botol bening, kardus, nama TPS…"
                  className="h-11 w-full rounded-pill bg-concrete pr-4 pl-11 text-[15px] outline-none placeholder:text-mute focus:bg-paper focus:ring-2 focus:ring-leaf"
                />
              </label>
            </form>
          ) : null}
          <nav aria-label="Menu utama" className="ml-auto hidden items-center gap-1 md:flex">
            {tabs.map((t) => (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active(t) ? "page" : undefined}
                className={cn("relative flex h-11 items-center gap-2 rounded-pill px-4 text-[15px] transition-colors", active(t) ? "bg-forest text-paper" : "text-ink hover:bg-mint-2")}
              >
                <t.icon aria-hidden="true" className={cn("h-[18px] w-[18px]", active(t) && "text-lime")} />
                {t.label}
                {t.badge ? <Badge n={t.badge} inverted={active(t)} /> : null}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-2">
            {user ? (
              <div className="flex items-center gap-2">
                <div className="hidden min-w-0 flex-col items-end leading-tight lg:flex">
                  <span className="max-w-48 truncate text-sm font-medium">{user.unitName ?? user.name}</span>
                  <span className="text-[12px] text-graphite">{user.roleLabel}</span>
                </div>
                <form action={logout}>
                  <button type="submit" className="flex h-11 cursor-pointer items-center gap-2 rounded-pill px-3 text-sm ring-1 ring-line hover:bg-concrete" aria-label="Keluar">
                    <LogOut aria-hidden="true" className="h-4 w-4" />
                    <span className="hidden sm:inline">Keluar</span>
                  </button>
                </form>
              </div>
            ) : (
              <Link href={`/login?callbackUrl=${encodeURIComponent(pathname)}`} className="flex h-11 items-center gap-2 rounded-pill bg-leaf px-5 text-[15px] font-medium text-paper hover:bg-forest">
                <LogIn aria-hidden="true" className="h-4 w-4" /> Masuk
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Tab bawah di ponsel: jempol menjangkau semua menu. */}
      <nav aria-label="Menu utama" className="fixed inset-x-0 bottom-0 z-[1100] border-t border-line bg-paper pb-[env(safe-area-inset-bottom)] md:hidden no-print">
        <ul className="mx-auto flex max-w-md">
          {tabs.map((t) => (
            <li key={t.href} className="flex-1">
              <Link href={t.href} aria-current={active(t) ? "page" : undefined} className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[12px]", active(t) ? "font-semibold text-forest" : "text-graphite")}>
                <span className={cn("flex h-8 w-14 items-center justify-center rounded-pill transition-colors", active(t) && "bg-lime text-forest")}>
                  <t.icon aria-hidden="true" className="h-5 w-5" />
                </span>
                {t.label}
                {t.badge ? (
                  <span className="absolute top-1.5 left-1/2 ml-3">
                    <Badge n={t.badge} />
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

function Badge({ n, inverted = false }: { n: number; inverted?: boolean }) {
  return (
    <span className={cn("num inline-flex h-5 min-w-5 items-center justify-center rounded-pill px-1.5 text-[11px] font-semibold", inverted ? "bg-lime text-forest" : "bg-flake-red text-paper")} aria-label={`${n} item`}>
      {n}
    </span>
  );
}
