"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";

/** Membuka uji baru untuk satu jenis; stasiun wajib untuk uji timbangan dan alat asli. */
export function OpenRun({ kind, needsStation, stations, busyStations }: { kind: string; needsStation: boolean; stations: { id: string; isSimulator: boolean; unit: string }[]; busyStations: string[] }) {
  const router = useRouter();
  const free = stations.filter((s) => !busyStations.includes(s.id));
  const [stationId, setStationId] = useState(free.find((s) => !s.isSimulator)?.id ?? free[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ run: { id: string } }>("/tests/runs", { method: "POST", json: { kind, ...(needsStation ? { stationId } : {}) } });
      router.push(`/dasbor/uji/${r.run.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {needsStation ? (
          <Select value={stationId} onChange={(e) => setStationId(e.target.value)} className="h-9 w-auto min-w-44 text-sm" aria-label="Stasiun timbang untuk uji">
            {stations.map((s) => (
              <option key={s.id} value={s.id} disabled={busyStations.includes(s.id)}>
                {s.id}
                {s.isSimulator ? " (simulator)" : ""}
                {busyStations.includes(s.id) ? ", sedang dipakai" : ""}
              </option>
            ))}
          </Select>
        ) : null}
        <Button size="sm" onClick={open} loading={busy} disabled={needsStation && !stationId}>
          Buka uji
        </Button>
      </div>
      {error ? <p className="text-[13px] text-bad">{error}</p> : null}
    </div>
  );
}
