"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Clock, ExternalLink, MapPin, Navigation, ShoppingBag, TrendingUp } from "lucide-react";
import { MATERIALS, distanceKm, km, material, type MaterialCode } from "@/lib/market/catalog";
import type { StorePin } from "@/lib/market/queries";
import { kg, rupiah, UNIT_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

/*
 * Daftar toko (TPS dan bank sampah) dalam bentuk kartu, tanpa peta. Keterangannya bergerak saat
 * kartu terlihat: angka kg menghitung naik, batang stok per jenis tumbuh, dan titik status
 * berdenyut bila toko sedang buka. Semua diam bila pengguna memilih gerak dikurangi.
 */

type Origin = { lat: number; lng: number; name: string } | null;
type View = StorePin & { shownG: number; shownCount: number; shown: StorePin["stock"]; dist: number | null };

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** "Senin–Sabtu, 08.00–15.00" → buka atau tidak pada waktu WIB sekarang. */
function openNow(hours: string | null, now: Date): { open: boolean; until: string } | null {
  if (!hours) return null;
  const [dayPart, timePart] = hours.split(",").map((x) => x.trim());
  const t = timePart?.match(/(\d{1,2})\.(\d{2})\s*[–-]\s*(\d{1,2})\.(\d{2})/);
  if (!t) return null;
  const wib = new Date(now.getTime() + 7 * 3600 * 1000);
  const day = wib.getUTCDay();
  let dayOk = /setiap hari/i.test(dayPart);
  const range = dayPart.match(/(\p{L}+)\s*[–-]\s*(\p{L}+)/u);
  if (!dayOk && range) {
    const a = DAYS.indexOf(range[1]);
    const b = DAYS.indexOf(range[2]);
    if (a >= 0 && b >= 0) dayOk = a <= b ? day >= a && day <= b : day >= a || day <= b;
  }
  const mins = wib.getUTCHours() * 60 + wib.getUTCMinutes();
  const from = +t[1] * 60 + +t[2];
  const to = +t[3] * 60 + +t[4];
  return { open: dayOk && mins >= from && mins < to, until: `${t[3].padStart(2, "0")}.${t[4]}` };
}

function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => setR(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return r;
}

/** Sekali terlihat di layar, tetap dianggap terlihat. */
function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** Angka yang menghitung dari nilai sebelumnya ke nilai baru. */
function CountUp({ value, run, format }: { value: number; run: boolean; format: (n: number) => string }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (!run) return;
    if (reduced) {
      setShown(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 900);
      const e = 1 - Math.pow(1 - p, 3);
      setShown(a + (value - a) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = value;
    };
  }, [value, run, reduced]);
  return <>{format(run ? shown : 0)}</>;
}

export function StoreDirectory({ stores, origin, initialMaterial }: { stores: StorePin[]; origin: Origin; initialMaterial: MaterialCode | null }) {
  const [mat, setMat] = useState<MaterialCode | null>(initialMaterial);
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const views: View[] = useMemo(
    () =>
      stores
        .map((s) => {
          const shown = mat ? s.stock.filter((x) => x.code === mat) : s.stock;
          return {
            ...s,
            shown,
            shownG: shown.reduce((a, x) => a + x.weightG, 0),
            shownCount: shown.reduce((a, x) => a + x.count, 0),
            dist: origin ? distanceKm(origin, s) : null,
          };
        })
        .sort((a, b) => {
          if (!!a.shownG !== !!b.shownG) return a.shownG ? -1 : 1;
          return origin ? (a.dist ?? 0) - (b.dist ?? 0) : b.shownG - a.shownG;
        }),
    [stores, mat, origin],
  );
  const totals = useMemo(() => {
    const per = new Map<string, number>();
    for (const s of stores) for (const x of s.stock) per.set(x.code, (per.get(x.code) ?? 0) + x.weightG);
    return per;
  }, [stores]);
  const totalG = views.reduce((a, v) => a + v.shownG, 0);
  const withStock = views.filter((v) => v.shownG > 0).length;

  return (
    <main className="mx-auto flex w-full max-w-[1400px] flex-col gap-6 px-3 pt-3 pb-10 md:px-5 md:pt-5">
      <section className="wash-spring flex flex-col gap-4 rounded-[28px] px-5 py-6 md:rounded-[34px] md:px-8 md:py-8">
        <div className="flex flex-col gap-2">
          <h1 className="max-w-[22ch] text-[28px] leading-tight font-semibold tracking-[-0.02em] text-forest md:text-[36px]">Sampah terpilah siap dijual di sekitar Anda</h1>
          <p className="text-[15px] text-graphite md:text-[16px]">
            <span className="num font-semibold text-ink">
              <CountUp value={totalG / 1000} run format={(n) => `${Math.round(n).toLocaleString("id-ID")} kg`} />
            </span>{" "}
            {mat ? material(mat).label.toLowerCase() : "material"} di <span className="num font-semibold text-ink">{withStock}</span> lokasi. Berat dari timbangan pintar, jenis dicek kamera.
          </p>
        </div>
        <div className="-mx-5 overflow-x-auto px-5 md:mx-0 md:px-0" role="group" aria-label="Saring jenis material">
          <div className="flex gap-2 pb-1 md:flex-wrap">
            <Chip active={mat === null} onClick={() => setMat(null)}>
              Semua
            </Chip>
            {MATERIALS.map((m) => (
              <Chip key={m.code} active={mat === m.code} onClick={() => setMat(mat === m.code ? null : m.code)} color={m.color}>
                {m.short}
                <span className="num text-[12px] opacity-70">{kg(totals.get(m.code) ?? 0, 0)} kg</span>
              </Chip>
            ))}
          </div>
        </div>
        {origin ? (
          <p className="flex items-center gap-2 text-[13px] text-graphite">
            <Navigation aria-hidden="true" className="h-4 w-4 text-leaf" /> Diurutkan dari yang terdekat ke {origin.name}
          </p>
        ) : null}
      </section>

      <ul className="grid gap-x-5 gap-y-7 pt-3 sm:grid-cols-2 xl:grid-cols-3">
        {views.map((v) => (
          <StoreCard key={v.code} v={v} mat={mat} now={now} />
        ))}
      </ul>
    </main>
  );
}

function StoreCard({ v, mat, now }: { v: View; mat: MaterialCode | null; now: Date | null }) {
  const [ref, seen] = useSeen<HTMLLIElement>();
  const status = now ? openNow(v.openHours, now) : null;
  const rows = [...v.stock].sort((a, b) => (mat ? +(b.code === mat) - +(a.code === mat) : 0) || b.weightG - a.weightG);
  const maxG = Math.max(1, ...rows.map((r) => r.weightG));
  const empty = v.shownG === 0;
  return (
    <li ref={ref} className={cn("relative transition-opacity", empty && "opacity-60")}>
      {v.dist !== null ? (
        <span className="pointer-events-none absolute -top-3 -right-2.5 z-10 flex h-[58px] w-[58px] rotate-[8deg] flex-col items-center justify-center rounded-full bg-paper text-center text-forest shadow-[0_10px_22px_-10px_rgba(12,52,44,0.7)] ring-2 ring-line">
          <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-leaf" />
          <span className="num text-[12px] leading-tight font-bold">{km(v.dist)}</span>
        </span>
      ) : null}
      <article className="flex h-full flex-col overflow-hidden rounded-[26px] bg-paper ring-1 ring-line transition-shadow hover:shadow-[0_18px_36px_-20px_rgba(12,52,44,0.5)]">
        <div className="relative h-40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={v.photoUrl ?? "/foto/toko/toko-1.webp"} alt="" loading="lazy" className="h-full w-full object-cover" />
          <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,transparent_45%,rgba(6,35,29,0.55)_100%)]" />
          <span className="glass absolute top-3 left-3 rounded-pill px-3 py-1 text-[12px] font-medium text-forest">{UNIT_TYPE_LABEL[v.type]}</span>
          {status ? (
            <span className="glass absolute bottom-3 left-3 flex items-center gap-2 rounded-pill py-1 pr-3 pl-2.5 text-[12.5px] font-medium text-forest">
              <span className="relative flex h-2.5 w-2.5">
                {status.open ? <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-[#2f9e74] opacity-70 motion-reduce:animate-none" /> : null}
                <span aria-hidden="true" className={cn("relative h-2.5 w-2.5 rounded-full", status.open ? "bg-[#2f9e74]" : "bg-mute")} />
              </span>
              {status.open ? `Buka sampai ${status.until}` : "Sedang tutup"}
            </span>
          ) : null}
        </div>

        <div className="flex flex-1 flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-[18px] leading-snug font-semibold text-forest">{v.name}</h2>
              <p className="flex items-center gap-1.5 text-[13px] text-graphite">
                <MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{v.address ?? v.region}</span>
              </p>
              {v.openHours ? (
                <p className="flex items-center gap-1.5 text-[13px] text-graphite">
                  <Clock aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> {v.openHours}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <span className="num text-[26px] leading-none font-bold text-forest">
                <CountUp value={v.shownG / 1000} run={seen} format={(n) => Math.round(n).toLocaleString("id-ID")} />
              </span>
              <span className="pt-1 text-[12px] text-graphite">kg siap</span>
            </div>
          </div>

          {rows.length ? (
            <ul className="flex flex-col gap-2.5" aria-label={`Stok ${v.name}`}>
              {rows.map((r, i) => {
                const m = material(r.code);
                const dim = mat !== null && mat !== r.code;
                return (
                  <li key={r.code} className={cn("flex flex-col gap-1 transition-opacity duration-300", dim && "opacity-35")}>
                    <span className="flex items-baseline justify-between gap-2 text-[13px]">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium text-forest">
                        <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: m.color }} />
                        <span className="truncate">{m.label}</span>
                      </span>
                      <span className="num shrink-0 font-semibold text-forest">{kg(r.weightG, 1)} kg</span>
                    </span>
                    <span className="h-2 w-full overflow-hidden rounded-pill bg-concrete" aria-hidden="true">
                      <span
                        className="block h-full rounded-pill transition-[width] duration-[900ms] ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
                        style={{ width: seen ? `${Math.max(4, (r.weightG / maxG) * 100)}%` : "0%", background: m.color, transitionDelay: `${i * 90}ms` }}
                      />
                    </span>
                    <span className="num text-[12px] text-graphite">
                      {r.count} karung, {r.minPrice === r.maxPrice ? rupiah(r.minPrice) : `${rupiah(r.minPrice)}–${r.maxPrice.toLocaleString("id-ID")}`} per kg
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-[18px] bg-concrete p-4 text-[14px] text-graphite">Belum ada barang. Toko ini muncul lagi setelah operator menimbang barang baru.</p>
          )}

          {v.soldG30 > 0 ? (
            <p className="flex items-center gap-1.5 text-[13px] text-graphite">
              <TrendingUp aria-hidden="true" className="h-4 w-4 text-leaf" />
              Terjual <span className="num font-medium text-ink">{kg(v.soldG30, 1)} kg</span> dalam 30 hari terakhir
            </p>
          ) : null}

          <div className="mt-auto flex gap-2 pt-1">
            <Link href={`/toko/${v.code}${mat ? `?m=${mat}` : ""}`} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-pill bg-forest px-4 text-[14.5px] font-medium text-paper hover:bg-leaf">
              <ShoppingBag aria-hidden="true" className="h-4 w-4 text-lime" /> Lihat {v.totalCount} barang
            </Link>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${v.lat},${v.lng}`}
              target="_blank"
              rel="noreferrer"
              className="flex h-11 items-center justify-center gap-1.5 rounded-pill px-4 text-[14.5px] text-forest ring-1 ring-line hover:bg-mint-2"
            >
              <Navigation aria-hidden="true" className="h-4 w-4" /> Rute
              <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="sr-only">(membuka Google Maps di tab baru)</span>
            </a>
          </div>
        </div>
      </article>
    </li>
  );
}

function Chip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-pill px-4 text-[14px] whitespace-nowrap transition-colors", active ? "bg-forest text-paper" : "bg-paper/80 text-ink ring-1 ring-line hover:bg-paper")}
    >
      {color ? <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-paper/60" style={{ background: color }} /> : null}
      {children}
    </button>
  );
}
