"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { LayerGroup, Map as LMap, Marker } from "leaflet";
import { cn } from "@/lib/cn";
import { CITY_CENTER, type Point } from "@/lib/geo";

export type Pin = Point & { id: string; label: string; /** Teks pil di peta. Tanpa ini tampil titik. */ pill?: string; tone?: "utama" | "gelap" | "redup" };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const TONE = { utama: "background:#08804c;color:#fff", gelap: "background:#0d2b29;color:#fff", redup: "background:#fff;color:#0d2b29" };

/** Peta jalan OpenStreetMap dengan penanda berbentuk pil. Bisa juga dipakai untuk memilih satu titik. */
export function PinMap({ pins, onPick, activeId, className, draggable, onMove, zoom = 12, center }: { pins: Pin[]; onPick?: (id: string) => void; activeId?: string | null; className?: string; draggable?: boolean; onMove?: (p: Point) => void; zoom?: number; center?: Point }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LMap | null>(null);
  const layer = useRef<LayerGroup | null>(null);
  const lib = useRef<typeof import("leaflet") | null>(null);
  const cb = useRef({ onPick, onMove });
  cb.current = { onPick, onMove };
  const key = JSON.stringify([pins, activeId]);

  const draw = () => {
    const L = lib.current;
    if (!L || !layer.current || !map.current) return;
    layer.current.clearLayers();
    for (const p of pins) {
      const on = p.id === activeId;
      const html = p.pill
        ? `<span style="${TONE[on ? "gelap" : (p.tone ?? "redup")]};display:inline-block;transform:translate(-50%,-50%);padding:7px 12px;border-radius:999px;font-weight:700;font-size:13px;white-space:nowrap;box-shadow:0 4px 14px -4px rgb(13 43 41/.4)">${esc(p.pill)}</span>`
        : `<span style="display:block;width:22px;height:22px;transform:translate(-11px,-11px);border-radius:999px;border:4px solid #fff;box-shadow:0 3px 10px rgb(13 43 41/.4);${TONE[p.tone ?? "utama"]}"></span>`;
      const m: Marker = L.marker([p.lat, p.lng], { icon: L.divIcon({ html, className: "", iconSize: [0, 0] }), title: p.label, alt: p.label, draggable, keyboard: true, zIndexOffset: on ? 1000 : 0 }).addTo(layer.current);
      m.on("click", () => cb.current.onPick?.(p.id));
      m.on("keypress", (e) => (e as unknown as { originalEvent: KeyboardEvent }).originalEvent.key === "Enter" && cb.current.onPick?.(p.id));
      if (draggable) m.on("dragend", () => { const ll = m.getLatLng(); cb.current.onMove?.({ lat: ll.lat, lng: ll.lng }); });
    }
  };

  useEffect(() => {
    let dead = false;
    import("leaflet").then((mod) => {
      const L = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;
      if (dead || !el.current || map.current) return;
      lib.current = L;
      const c = center ?? (pins.length === 1 ? pins[0] : CITY_CENTER);
      map.current = L.map(el.current, { center: [c.lat, c.lng], zoom, scrollWheelZoom: false, zoomControl: true });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
      if (draggable) map.current.on("click", (e) => cb.current.onMove?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      if (pins.length > 1) map.current.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [46, 46], maxZoom: 14 });
      draw();
    });
    return () => { dead = true; map.current?.remove(); map.current = null; layer.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(draw, [key]);
  useEffect(() => { if (center && map.current) map.current.setView([center.lat, center.lng], Math.max(zoom, map.current.getZoom())); }, [center?.lat, center?.lng, zoom]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} role="application" aria-label="Peta" className={cn("isolate h-[420px] w-full overflow-hidden rounded-[28px]", className)} />;
}
