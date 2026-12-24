"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck, Boxes, ChartColumn, CircleAlert, ClipboardList, Cpu, FileSpreadsheet, FlaskConical, Footprints, History, House, LogOut, Menu, Repeat2, Route, Scale, ScanLine, Search, ShoppingCart, SlidersHorizontal, Store, Users, Waypoints, type LucideIcon } from "lucide-react";
import type { NavIcon, NavItem } from "@/lib/access";
import type { Badges } from "@/lib/badges";
import { cn } from "@/lib/cn";
import { logoutAction } from "@/app/(situs)/masuk/actions";
import { Logo } from "@/components/site/logo";
import { Sheet } from "@/components/ui/sheet";

const ICON: Record<NavIcon, LucideIcon> = {
  ringkasan: House, setoran: Scale, stok: Boxes, pesanan: ClipboardList, pindai: ScanLine, nasabah: Users, laporan: ChartColumn,
  cari: Search, rekomendasi: Route, keranjang: ShoppingCart, asal: Footprints, jual: Repeat2,
  aliran: Waypoints, pemasok: Store, selisih: CircleAlert, ekspor: FileSpreadsheet,
  verifikasi: BadgeCheck, perangkat: Cpu, uji: FlaskConical, aturan: SlidersHorizontal, audit: History,
};

function Count({ n, className }: { n?: number; className?: string }) {
  if (!n) return null;
  return <span className={cn("num grid h-5.5 min-w-5.5 place-items-center rounded-full bg-lime px-1.5 text-[12.5px] font-bold text-ink", className)}>{n > 99 ? "99+" : n}<span className="sr-only"> menunggu</span></span>;
}

/** Kerangka aplikasi: menu samping di layar lebar, menu bawah di HP. Setiap peran hanya melihat menunya sendiri. */
export function AppShell({ nav, badges, account, children }: { nav: NavItem[]; badges: Badges; account: { name: string; unit: string; role: string }; children: React.ReactNode }) {
  const path = usePathname();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const on = (n: NavItem) => (n.exact ? path === n.href : path === n.href || path.startsWith(`${n.href}/`));
  const split = nav.length > 5;
  const bottom = split ? nav.slice(0, 4) : nav;
  const rest = split ? nav.slice(4) : [];
  const restOn = rest.some(on);
  const restCount = rest.reduce((a, n) => a + ((n.badge && badges[n.badge]) || 0), 0);
  const initials = account.unit.split(/\s+/).filter((w) => !/^(bank|sampah|cv|ud|pt|tps3r)$/i.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "CS";

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[272px_1fr] md:max-lg:grid md:max-lg:grid-cols-[92px_1fr] print:block">
      <a href="#isi" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[80] focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-white">Lewati menu</a>

      <aside className="tanpa-cetak hidden md:block">
        <div className="sticky top-0 flex h-dvh flex-col gap-6 p-3 lg:p-4">
          <div className="flex min-h-0 flex-1 flex-col rounded-[28px] bg-mist p-2.5 lg:p-3">
            <Link href="/" className="flex h-14 items-center rounded-2xl px-3 max-lg:justify-center" aria-label="CycleSale, ke halaman depan"><Logo className="max-lg:hidden" /><Logo compact className="lg:hidden" /></Link>
            <nav aria-label="Menu utama" className="tanpa-bilah mt-3 flex-1 overflow-y-auto">
              <ul className="flex flex-col gap-1">
                {nav.map((n) => {
                  const Icon = ICON[n.icon], active = on(n), count = n.badge && badges[n.badge];
                  return (
                    <li key={n.href}>
                      <Link href={n.href} title={n.label} aria-current={active ? "page" : undefined} className={cn("relative flex h-12 items-center gap-3 rounded-full px-4 text-[15px] font-semibold transition-colors max-lg:justify-center max-lg:px-0", active ? "bg-ink text-white" : "text-slate hover:bg-ghost hover:text-ink")}>
                        <Icon className="size-5 shrink-0" aria-hidden />
                        <span className="min-w-0 flex-1 truncate max-lg:sr-only">{n.label}</span>
                        <Count n={count} className="max-lg:absolute max-lg:top-0.5 max-lg:right-2.5" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
            <div className="flex items-center gap-1 pt-3 max-lg:flex-col">
              <Link href="/akun" aria-current={path === "/akun" ? "page" : undefined} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-full pr-3 pl-1.5 transition-colors hover:bg-ghost aria-[current=page]:bg-ghost max-lg:min-h-12 max-lg:px-1.5" title={`Akun ${account.unit}`}>
                <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-lime text-[14px] font-bold">{initials}</span>
                <span className="min-w-0 max-lg:sr-only"><span className="line-clamp-2 text-[14.5px] leading-tight font-semibold" title={account.unit}>{account.unit}</span><span className="block truncate text-[13px] text-slate">{account.role}</span></span>
              </Link>
              <form action={logoutAction}><button type="submit" aria-label="Keluar" title="Keluar" className="grid size-11 place-items-center rounded-full text-slate transition-colors hover:bg-ghost hover:text-ink"><LogOut className="size-5" aria-hidden /></button></form>
            </div>
          </div>
        </div>
      </aside>

      <header className="tanpa-cetak sticky top-0 z-30 flex h-16 items-center justify-between bg-white/90 px-5 backdrop-blur-md md:hidden">
        <Link href="/" aria-label="CycleSale, ke halaman depan" className="flex h-11 items-center"><Logo /></Link>
        <Link href="/akun" aria-label={`Akun ${account.unit}`} className="grid size-11 place-items-center rounded-full bg-lime text-[14px] font-bold">{initials}</Link>
      </header>

      <main id="isi" className="min-w-0 px-5 pt-3 pb-32 md:px-8 md:pt-9 md:pb-16 lg:px-12 print:p-0"><div className="mx-auto w-full max-w-[1120px]">{children}</div></main>

      <nav aria-label="Menu bawah" className="tanpa-cetak fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden">
        <ul className="flex">
          {bottom.map((n) => {
            const Icon = ICON[n.icon], active = on(n);
            return (
              <li key={n.href} className="flex-1">
                <Link href={n.href} aria-current={active ? "page" : undefined} className={cn("relative flex h-14 flex-col items-center justify-center gap-1 text-[12px] font-semibold", active ? "text-ink" : "text-slate")}>
                  <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors", active && "bg-lime")}><Icon className="size-5" aria-hidden /></span>{n.short}
                  <Count n={n.badge && badges[n.badge]} className="absolute top-0 left-[calc(50%+10px)] ring-2 ring-white" />
                </Link>
              </li>
            );
          })}
          {split ? (
            <li className="flex-1">
              <button type="button" onClick={() => setMore(true)} aria-haspopup="dialog" className={cn("relative flex h-14 w-full flex-col items-center justify-center gap-1 text-[12px] font-semibold", restOn ? "text-ink" : "text-slate")}>
                <span className={cn("grid h-8 w-14 place-items-center rounded-full", restOn && "bg-lime")}><Menu className="size-5" aria-hidden /></span>Lainnya
                <Count n={restCount} className="absolute top-0 left-[calc(50%+10px)] ring-2 ring-white" />
              </button>
            </li>
          ) : null}
        </ul>
      </nav>
      <Sheet open={more} onClose={() => setMore(false)} title="Menu lainnya">
        <ul className="grid grid-cols-2 gap-2.5">
          {rest.map((n) => { const Icon = ICON[n.icon]; return <li key={n.href}><Link href={n.href} className={cn("relative flex h-full min-h-28 flex-col justify-between gap-4 rounded-[24px] p-4 font-semibold", on(n) ? "bg-lime" : "bg-mist")}><Icon className="size-6" aria-hidden />{n.label}<Count n={n.badge && badges[n.badge]} className="absolute top-3.5 right-3.5" /></Link></li>; })}
        </ul>
        <form action={logoutAction} className="pt-4"><button type="submit" className="flex h-13 w-full items-center justify-center gap-2.5 rounded-full bg-mist font-semibold"><LogOut className="size-5" aria-hidden />Keluar</button></form>
      </Sheet>
    </div>
  );
}
