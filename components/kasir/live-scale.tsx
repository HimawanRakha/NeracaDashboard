"use client";

import { useEffect, useMemo, useState } from "react";
import { Scale, WifiOff } from "lucide-react";
import { api } from "@/lib/api-client";
import { kg, relative } from "@/lib/format";
import { cn } from "@/lib/cn";

type Station = { id: string; isSimulator: boolean; capacityG: number; lastSeenAt: string | null };
type Latest = {
  station: { id: string; lastSeenAt: string | null; capacityG: number; isSimulator: boolean };
  reading: { id: string; seq: number; weightG: number; ageSec: number } | null;
};
export type ScaleReading = { id: string; seq: number; weightG: number; stationId: string; ageSec: number };

/**
 * Berat stabil terbaru dari timbangan toko, diperbarui tiap 1,5 detik. Bacaan yang sudah dipakai
 * di layar ini disembunyikan sampai timbangan mengirim bacaan baru.
 */
export function useLiveScale(used: Set<string>) {
  const [stations, setStations] = useState<Station[] | null>(null);
  const [stationId, setStationId] = useState<string | null>(null);
  const [latest, setLatest] = useState<Latest | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ stations: Station[] }>("/stations")
      .then((r) => {
        setStations(r.stations);
        const first = r.stations.find((s) => !s.isSimulator) ?? r.stations[0];
        if (first) setStationId(first.id);
      })
      .catch((e) => setError((e as Error).message));
  }, []);

  useEffect(() => {
    if (!stationId) return;
    let alive = true;
    const tick = async () => {
      try {
        const r = await api<Latest>(`/stations/${encodeURIComponent(stationId)}/latest-reading`);
        if (alive) {
          setLatest(r);
          setError(null);
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    };
    tick();
    const t = setInterval(tick, 1500);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [stationId]);

  const reading: ScaleReading | null = useMemo(() => {
    const r = latest?.reading;
    if (!r || used.has(r.id) || !stationId) return null;
    return { id: r.id, seq: r.seq, weightG: r.weightG, ageSec: r.ageSec, stationId };
  }, [latest, used, stationId]);

  const lastSeen = latest?.station.lastSeenAt ?? null;
  const offline = latest !== null && (!lastSeen || Date.now() - new Date(lastSeen).getTime() > 5 * 60_000);
  return { stations, stationId, setStationId, reading, lastSeen, offline, error, loading: stations === null };
}

/** Layar timbangan bergaya mesin kasir: angka besar, status stabil, sumber bacaan. */
export function ScaleScreen({ scale, hint, compact = false }: { scale: ReturnType<typeof useLiveScale>; hint: string; compact?: boolean }) {
  const { stations, stationId, setStationId, reading, lastSeen, offline, error, loading } = scale;
  if (!loading && stations && stations.length === 0) {
    return (
      <div className="rounded-3xl bg-ink p-5 text-paper">
        <p className="font-medium">Toko ini belum punya timbangan</p>
        <p className="text-[14px] text-[#cfcfca]">Minta admin mendaftarkan timbangan. Berat tidak bisa diketik tangan.</p>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-ink p-5 text-paper" aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-[13px] text-[#cfcfca]">
        <span className="flex items-center gap-2">
          <Scale aria-hidden="true" className="h-4 w-4" />
          {stations && stations.length > 1 ? (
            <label className="flex items-center gap-1">
              <span className="sr-only">Pilih timbangan</span>
              <select value={stationId ?? ""} onChange={(e) => setStationId(e.target.value)} className="cursor-pointer rounded-md bg-transparent text-paper outline-none focus:ring-2 focus:ring-paper">
                {stations.map((s) => (
                  <option key={s.id} value={s.id} className="text-ink">
                    {s.id}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span>Timbangan {stationId ?? "…"}</span>
          )}
        </span>
        <span className="flex items-center gap-1.5">
          {offline ? (
            <>
              <WifiOff aria-hidden="true" className="h-3.5 w-3.5 text-[#f5b4ab]" /> Terputus, terakhir {relative(lastSeen)}
            </>
          ) : (
            <>
              <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", reading ? "bg-[#5fd38d]" : "bg-[#8a8a86]")} />
              {reading ? "Stabil" : "Menunggu"}
            </>
          )}
        </span>
      </div>
      <p className={cn("num text-right leading-none font-semibold tracking-tight", compact ? "text-[52px]" : "text-[64px] md:text-[76px]", !reading && "text-[#5c5c59]")}>
        {reading ? kg(reading.weightG, 2) : "0,00"}
        <span className="ml-2 text-[24px] font-normal">kg</span>
      </p>
      <p className="min-h-5 text-[13px] text-[#cfcfca]">{reading ? `Bacaan #${reading.seq}, ${reading.ageSec} detik lalu. Angka ini dikirim timbangan, tidak bisa diubah.` : hint}</p>
      {error ? <p className="text-[13px] text-[#f5b4ab]">{error}</p> : null}
    </div>
  );
}
