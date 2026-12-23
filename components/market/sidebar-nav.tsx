"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BadgeCheck,
  CircleHelp,
  ClipboardList,
  House,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  LogIn,
  Navigation,
  Package,
  ReceiptText,
  Scale,
  ShoppingCart,
  Store,
} from "lucide-react";
import { MATERIALS } from "@/lib/market/catalog";
import { MaterialIcon, materialTint } from "./material-icon";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string; "aria-hidden"?: "true" }>; active: boolean; badge?: { n: number; text?: string; hot?: boolean } };

/** Ikon "new" ala toko daring: tulisan NEW di dalam bingkai membulat, mengikuti warna teks. */
function NewIcon({ className, ...rest }: { className?: string; "aria-hidden"?: "true" }) {
  return (
    <svg viewBox="0 0 26 18" fill="none" className={cn(className, "w-[24px]")} {...rest}>
      <rect x="1" y="2" width="24" height="14" rx="4.5" stroke="currentColor" strokeWidth="1.7" />
      <text x="13" y="12.3" textAnchor="middle" fontSize="7.6" fontWeight="800" letterSpacing=".3" fill="currentColor">
        NEW
      </text>
    </svg>
  );
}

function Row({ it }: { it: Item }) {
  return (
    <Link
      href={it.href}
      aria-current={it.active ? "page" : undefined}
      className={cn("flex h-10 items-center gap-3 rounded-[14px] px-3 text-[14.5px] transition-colors", it.active ? "bg-forest font-medium text-paper" : "text-ink hover:bg-mint-2")}
    >
      <it.icon aria-hidden="true" className={cn("h-[18px] w-[18px] shrink-0", it.active ? "text-lime" : "text-graphite")} />
      <span className="truncate">{it.label}</span>
      {it.badge && it.badge.n > 0 ? (
        <span className={cn("num ml-auto rounded-pill px-2 py-0.5 text-[11px] font-semibold", it.badge.hot ? "bg-flake-red text-paper" : it.active ? "bg-lime text-forest" : "bg-forest text-lime")}>
          {it.badge.text ?? it.badge.n}
        </span>
      ) : null}
    </Link>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <p className="px-3 pb-1.5 text-[12.5px] font-medium text-mute">{title}</p>
      {children}
    </div>
  );
}

export function SidebarNav({ role, hasOrigin, cartCount, fresh, counts }: { role: string | null; hasOrigin: boolean; cartCount: number; fresh: number; counts: Record<string, number> }) {
  const path = usePathname();
  const sp = useSearchParams();
  const onCari = path === "/cari";
  const m = sp.get("m");
  const k = sp.get("k");
  const urut = sp.get("urut");
  const plain = onCari && !m && !k;

  const shop: Item[] = [
    { href: "/pasar", label: "Beranda pasar", icon: House, active: path === "/pasar" },
    { href: "/cari", label: "Semua barang", icon: LayoutGrid, active: (plain && urut !== "baru" && urut !== "dekat") || path.startsWith("/barang/") },
    { href: "/cari?urut=baru", label: "Baru masuk", icon: NewIcon, active: plain && urut === "baru", badge: { n: fresh, text: `${fresh} baru`, hot: true } },
    ...(hasOrigin ? [{ href: "/cari?urut=dekat", label: "Terdekat", icon: Navigation, active: plain && urut === "dekat" }] : []),
    { href: "/cari?k=A", label: "Kualitas bersih", icon: BadgeCheck, active: onCari && !m && k === "A" },
    { href: "/peta", label: "Semua toko", icon: Store, active: path === "/peta" || path.startsWith("/toko/") },
  ];

  const account: Item[] =
    role === "BUYER"
      ? [
          { href: "/keranjang", label: "Keranjang", icon: ShoppingCart, active: path.startsWith("/keranjang"), badge: { n: cartCount } },
          { href: "/pesanan", label: "Pesanan saya", icon: ReceiptText, active: path.startsWith("/pesanan") },
        ]
      : role === "OPERATOR"
        ? [
            { href: "/kasir", label: "Kasir timbang", icon: Scale, active: false },
            { href: "/kasir/pesanan", label: "Pesanan masuk", icon: ClipboardList, active: false },
            { href: "/kasir/stok", label: "Stok toko", icon: Package, active: false },
          ]
        : role === "GOVERNMENT"
          ? [{ href: "/dasbor/daerah", label: "Capaian daerah", icon: Landmark, active: false }]
          : role
            ? [{ href: "/dasbor", label: "Dasbor admin", icon: LayoutDashboard, active: false }]
            : [];

  return (
    <div className="no-scrollbar flex h-full flex-col gap-6 overflow-y-auto px-3 py-5">
      <Group title="Belanja">
        {shop.map((it) => (
          <Row key={it.href} it={it} />
        ))}
      </Group>

      <Group title="Jenis material">
        {MATERIALS.map((x) => {
          const active = onCari && m === x.code;
          return (
            <Link
              key={x.code}
              href={`/cari?m=${x.code}`}
              aria-current={active ? "page" : undefined}
              className={cn("flex h-11 items-center gap-3 rounded-[14px] px-2 text-[14.5px] transition-colors", active ? "bg-mint font-medium text-forest" : "text-ink hover:bg-mint-2")}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: materialTint(x.code) }}>
                <MaterialIcon code={x.code} className="h-6 w-6" />
              </span>
              <span className="truncate">{x.short}</span>
              <span className="num ml-auto text-[12.5px] text-graphite">{counts[x.code] ?? 0}</span>
            </Link>
          );
        })}
      </Group>

      {account.length ? (
        <Group title="Akun saya">
          {account.map((it) => (
            <Row key={it.href} it={it} />
          ))}
        </Group>
      ) : null}

      <div className="mt-auto flex flex-col gap-3 pt-2">
        {role ? (
          <Link href="/#timbangan" className="panel-forest relative mt-3 flex flex-col gap-1.5 rounded-[22px] p-4 pr-6">
            <span aria-hidden="true" className="absolute -top-3 -right-2 flex h-12 w-12 rotate-[10deg] flex-col items-center justify-center rounded-full bg-lime text-forest shadow-[0_8px_18px_-8px_rgba(0,0,0,0.5)] ring-[3px] ring-paper">
              <Scale className="h-3.5 w-3.5" />
              <span className="text-[10px] leading-none font-bold">kg</span>
            </span>
            <span className="text-[15px] leading-snug font-semibold">Bayar sesuai berat akhir</span>
            <span className="text-[13px] leading-snug text-[#b9d3c6]">Karung ditimbang lagi di kasir saat Anda mengambilnya.</span>
            <span className="pt-1 text-[13px] font-medium text-lime underline underline-offset-4">Cara kerjanya</span>
          </Link>
        ) : (
          <div className="relative mt-3 flex flex-col gap-2 rounded-[22px] bg-lime p-4 text-forest">
            <span className="text-[15px] leading-snug font-semibold">Mau memesan?</span>
            <span className="text-[13px] leading-snug text-forest/80">Masuk dengan akun pengepul atau recycler untuk memakai keranjang.</span>
            <Link href={`/login?callbackUrl=${encodeURIComponent(path)}`} className="mt-1 flex h-10 w-fit items-center gap-2 rounded-pill bg-forest px-4 text-[14px] font-medium text-paper hover:bg-leaf">
              <LogIn aria-hidden="true" className="h-4 w-4 text-lime" /> Masuk
            </Link>
          </div>
        )}
        <Link href="/#fitur" className="flex h-10 items-center gap-3 rounded-[14px] px-3 text-[14px] text-graphite hover:bg-mint-2 hover:text-forest">
          <CircleHelp aria-hidden="true" className="h-[18px] w-[18px]" /> Cara kerja CycleSale
        </Link>
      </div>
    </div>
  );
}
