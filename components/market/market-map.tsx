"use client";

import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Map as LMap, Marker } from "leaflet";
import { ArrowLeft, Clock, ExternalLink, MapPin, Navigation, ShoppingBag } from "lucide-react";
import { MATERIALS, km, distanceKm, material, type MaterialCode } from "@/lib/market/catalog";

const MATERIAL_ORDER: string[] = MATERIALS.map((m) => m.code);
import type { StorePin } from "@/lib/market/queries";
import { kg, rupiah, UNIT_TYPE_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

type Origin = { lat: number; lng: number; name: string } | null;
type View = StorePin & { shownG: number; shownCount: number; shown: StorePin["stock"]; dist: number | null };

const SIDOARJO: [number, number] = [-7.44, 112.69];

function pinHtml(v: View, selected: boolean) {
  const label = v.shownG > 0 ? `${kg(v.shownG, v.shownG >= 100_000 ? 0 : 1)} kg` : "Kosong";
  // Urutan warna tetap mengikuti daftar material (bukan berat), sama dengan grafik di dasbor.
  const mix = [...v.shown].sort((a, b) => MATERIAL_ORDER.indexOf(a.code) - MATERIAL_ORDER.indexOf(b.code)).map((s) => `<i style="flex:${s.weightG};background:${material(s.code).color}"></i>`).join("");
  return `<span class="nrc-pin" data-selected="${selected}" data-empty="${v.shownG === 0}">${label}${v.shownG > 0 ? `<span class="nrc-pin-mix">${mix}</span>` : ""}</span>`;
}

/** Peta OSM interaktif: tiap TPS punya penanda berisi kg siap jual; klik untuk melihat isinya. */
export function MarketMap({ stores, origin, initialMaterial }: { stores: StorePin[]; origin: Origin; initialMaterial: MaterialCode | null }) {
  const [mat, setMat] = useState<MaterialCode | null>(initialMaterial);
  const [selected, setSelected] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const ready = useRef(false);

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
        .sort((a, b) => (origin ? (a.dist ?? 0) - (b.dist ?? 0) : b.shownG - a.shownG)),
    [stores, mat, origin],
  );
  const totals = useMemo(() => {
    const per = new Map<string, number>();
    for (const s of stores) for (const x of s.stock) per.set(x.code, (per.get(x.code) ?? 0) + x.weightG);
    return per;
  }, [stores]);
  const totalG = views.reduce((a, v) => a + v.shownG, 0);
  const withStock = views.filter((v) => v.shownG > 0).length;
  const current = views.find((v) => v.code === selected) ?? null;

  // Peta dibuat sekali di peramban (Leaflet butuh window).
  useEffect(() => {
    let disposed = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (disposed || !mapEl.current) return;
      leaflet.current = L;
      const map = L.map(mapEl.current, { zoomControl: false, scrollWheelZoom: true }).setView(SIDOARJO, 12);
      L.control.zoom({ position: "bottomright", zoomInTitle: "Perbesar", zoomOutTitle: "Perkecil" }).addTo(map);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">Kontributor OpenStreetMap</a>',
      }).addTo(map);
      const pts = stores.map((s) => [s.lat, s.lng] as [number, number]);
      if (origin) pts.push([origin.lat, origin.lng]);
      const fit = () => pts.length && map.fitBounds(L.latLngBounds(pts).pad(0.08));
      fit();
      // Ukuran wadah bisa berubah (panel, putar layar); sesuaikan peta dan bingkai ulang selama pengguna belum menggeser.
      let touched = false;
      map.on("dragstart zoomstart", () => {
        if (ready.current) touched = true;
      });
      const ro = new ResizeObserver(() => {
        map.invalidateSize();
        if (!touched) fit();
      });
      ro.observe(mapEl.current);
      map.once("unload", () => ro.disconnect());
      window.setTimeout(() => (ready.current = true), 800);
      if (origin) {
        L.marker([origin.lat, origin.lng], {
          icon: L.divIcon({ html: '<span class="nrc-origin"></span>', className: "nrc-pin-wrap", iconSize: [0, 0] }),
          title: `Lokasi Anda: ${origin.name}`,
          keyboard: false,
          zIndexOffset: -100,
        }).addTo(map);
      }
      map.on("click", () => setSelected(null));
      mapRef.current = map;
      setLoaded(true);
    })();
    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markers.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Penanda diperbarui saat filter material atau pilihan berubah.
  useEffect(() => {
    const L = leaflet.current;
    const map = mapRef.current;
    if (!loaded || !L || !map) return;
    for (const v of views) {
      const icon = L.divIcon({ html: pinHtml(v, v.code === selected), className: "nrc-pin-wrap", iconSize: [0, 0] });
      const existing = markers.current.get(v.code);
      if (existing) {
        existing.setIcon(icon);
        existing.setZIndexOffset(v.code === selected ? 1000 : v.shownG > 0 ? 0 : -50);
      } else {
        const m = L.marker([v.lat, v.lng], { icon, title: `${v.name}: ${kg(v.shownG, 1)} kg siap jual`, alt: v.name, riseOnHover: true })
          .on("click", (e) => {
            L.DomEvent.stopPropagation(e);
            setSelected(v.code);
          })
          .addTo(map);
        markers.current.set(v.code, m);
      }
    }
  }, [loaded, views, selected]);

  useEffect(() => {
    const map = mapRef.current;
    if (!current || !map) return;
    map.flyTo([current.lat, current.lng], Math.max(map.getZoom(), 14), { duration: 0.6 });
    panelRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [current]);

  return (
    <div className="nrc-map flex flex-1 flex-col md:h-[calc(100dvh-73px)] md:min-h-0 md:flex-none md:flex-row-reverse md:overflow-hidden">
      <div className="relative h-[52svh] shrink-0 md:h-auto md:flex-1">
        <div ref={mapEl} className="absolute inset-0 z-0 bg-concrete" role="region" aria-label="Peta lokasi TPS dan bank sampah" />
        {!loaded ? <p className="absolute inset-0 flex items-center justify-center text-graphite">Memuat peta…</p> : null}
      </div>

      <aside ref={panelRef} className="flex w-full flex-col gap-5 overflow-y-auto border-line bg-paper px-4 py-5 md:w-[420px] md:border-r md:px-6 [&>*]:shrink-0">
        {current ? (
          <StoreDetail store={current} mat={mat} onBack={() => setSelected(null)} />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <h1 className="text-[26px] leading-tight font-semibold">Sampah terpilah siap dijual di sekitar Anda</h1>
              <p className="text-[15px] text-graphite">
                <span className="num font-semibold text-ink">{kg(totalG, 0)} kg</span> {mat ? material(mat).label.toLowerCase() : "material"} di {withStock} lokasi. Berat dari timbangan pintar, jenis dicek kamera.
              </p>
            </div>
            <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0" role="group" aria-label="Saring jenis material">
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
                <span aria-hidden="true" className="h-3 w-3 rounded-full bg-flake-blue ring-2 ring-[#2c64cf40]" /> Diurutkan dari yang terdekat ke {origin.name}
              </p>
            ) : null}
            <ul className="flex flex-col gap-2">
              {views.map((v) => (
                <li key={v.code}>
                  <button type="button" onClick={() => setSelected(v.code)} className={cn("flex w-full cursor-pointer items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-concrete", v.shownG === 0 && "opacity-60")}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={v.photoUrl ?? "/foto/toko/toko-1.webp"} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" loading="lazy" />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate text-[15px] font-medium">{v.name}</span>
                      <span className="truncate text-[13px] text-graphite">
                        {v.region.replace(", Sidoarjo", "")}
                        {v.dist !== null ? `, ${km(v.dist)}` : ""}
                      </span>
                      <MixBar stock={v.shown} />
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <span className="num text-[17px] font-semibold">{kg(v.shownG, 0)}</span>
                      <span className="text-[12px] text-graphite">kg siap</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </div>
  );
}

function Chip({ active, onClick, children, color }: { active: boolean; onClick: () => void; children: React.ReactNode; color?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn("flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-pill px-4 text-[14px] whitespace-nowrap transition-colors", active ? "bg-ink text-paper" : "bg-concrete text-ink hover:bg-concrete-2")}
    >
      {color ? <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full ring-1 ring-paper/60" style={{ background: color }} /> : null}
      {children}
    </button>
  );
}

function MixBar({ stock }: { stock: StorePin["stock"] }) {
  if (!stock.length) return <span className="text-[12px] text-graphite">Belum ada barang</span>;
  return (
    <span className="flex h-1.5 w-full max-w-[180px] gap-px overflow-hidden rounded-pill" aria-hidden="true">
      {stock.map((s) => (
        <i key={s.code} style={{ flex: s.weightG, background: material(s.code).color }} />
      ))}
    </span>
  );
}

function StoreDetail({ store, mat, onBack }: { store: View; mat: MaterialCode | null; onBack: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="flex cursor-pointer items-center gap-2 self-start rounded-pill py-2 pr-3 text-[15px] text-graphite hover:text-ink">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Semua lokasi
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={store.photoUrl ?? "/foto/toko/toko-1.webp"} alt={`Foto ${store.name}`} className="aspect-[2/1] w-full rounded-2xl object-cover" />
      <div className="flex flex-col gap-1">
        <p className="text-[13px] text-graphite">{UNIT_TYPE_LABEL[store.type]}</p>
        <h2 className="text-[24px] leading-tight font-semibold">{store.name}</h2>
        <p className="flex items-start gap-2 text-[14px] text-graphite">
          <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /> {store.address ?? store.region}
          {store.dist !== null ? `, ${km(store.dist)} dari Anda` : ""}
        </p>
        {store.openHours ? (
          <p className="flex items-center gap-2 text-[14px] text-graphite">
            <Clock aria-hidden="true" className="h-4 w-4 shrink-0" /> {store.openHours}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <h3 className="text-[15px] font-semibold">Siap dijual sekarang</h3>
        {store.stock.length === 0 ? (
          <p className="rounded-2xl bg-concrete p-4 text-[15px] text-graphite">Belum ada barang. Lokasi ini akan muncul lagi setelah operator menimbang barang baru.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-2xl ring-1 ring-line">
            {store.stock.map((s) => (
              <li key={s.code} className={cn("flex items-center gap-3 px-4 py-3", mat && mat !== s.code && "opacity-50")}>
                <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ background: material(s.code).color }} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-medium">{material(s.code).label}</span>
                  <span className="num text-[13px] text-graphite">
                    {s.count} karung, {s.minPrice === s.maxPrice ? rupiah(s.minPrice) : `${rupiah(s.minPrice)}–${rupiah(s.maxPrice).replace("Rp", "")}`} per kg
                  </span>
                </span>
                <span className="num text-[17px] font-semibold">{kg(s.weightG, 1)} kg</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Link href={`/toko/${store.code}${mat ? `?m=${mat}` : ""}`} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-pill bg-ink px-6 text-[15px] font-medium text-paper hover:bg-[#333]">
          <ShoppingBag aria-hidden="true" className="h-4 w-4" /> Lihat {store.totalCount} barang
        </Link>
        <a
          href={`https://www.openstreetmap.org/directions?route=%3B${store.lat}%2C${store.lng}#map=16/${store.lat}/${store.lng}`}
          target="_blank"
          rel="noreferrer"
          className="flex h-12 items-center justify-center gap-2 rounded-pill px-5 text-[15px] ring-1 ring-ink hover:bg-concrete"
        >
          <Navigation aria-hidden="true" className="h-4 w-4" /> Rute
          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          <span className="sr-only">(membuka OpenStreetMap di tab baru)</span>
        </a>
      </div>
      {store.soldG30 > 0 ? <p className="text-[13px] text-graphite">Terjual {kg(store.soldG30, 1)} kg lewat NERACA dalam 30 hari terakhir.</p> : null}
    </div>
  );
}
