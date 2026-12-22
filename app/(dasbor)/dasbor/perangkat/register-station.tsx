"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, Check, RefreshCw } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";

export function RegisterStation({ units }: { units: { id: string; name: string; isTest: boolean }[] }) {
  const router = useRouter();
  const [id, setId] = useState("");
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [capKg, setCapKg] = useState("20");
  const [sim, setSim] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ id: string; apiKey: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const r = await api<{ station: { id: string }; apiKey: string }>("/stations", { method: "POST", json: { id: id.trim().toUpperCase(), unitId, capacityG: Math.round(Number(capKg) * 1000), isSimulator: sim } });
      setCreated({ id: r.station.id, apiKey: r.apiKey });
      setId("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!created) return;
    await navigator.clipboard.writeText(created.apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[0.8fr_1.4fr_0.7fr_auto_auto] lg:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          ID stasiun
          <Input value={id} onChange={(e) => setId(e.target.value)} placeholder="BS-03" required pattern="[A-Za-z0-9-]{2,32}" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Unit
          <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
                {u.isTest ? " (uji)" : ""}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Kapasitas (kg)
          <Input value={capKg} onChange={(e) => setCapKg(e.target.value)} inputMode="decimal" required />
        </label>
        <label className="flex h-12 items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={sim} onChange={(e) => setSim(e.target.checked)} className="h-5 w-5 accent-ink" /> Simulator
        </label>
        <Button type="submit" loading={busy} className="h-12">
          Daftarkan stasiun
        </Button>
      </form>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      {created ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-ink p-5 text-paper" role="status">
          <p className="font-semibold">Kunci API untuk {created.id}. Salin sekarang: kunci ini tidak akan ditampilkan lagi.</p>
          <div className="flex flex-wrap items-center gap-3">
            <code className="num rounded-xl bg-paper/10 px-4 py-3 text-[15px] break-all select-all">{created.apiKey}</code>
            <Button variant="light" size="sm" onClick={copy}>
              {copied ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
              {copied ? "Tersalin" : "Salin"}
            </Button>
          </div>
          <p className="text-[14px] text-[#cfcfca]">Tulis ke firmware sebagai API_KEY, atau ke tools/.station-keys.json untuk simulator.</p>
        </div>
      ) : null}
    </div>
  );
}

/** Memuat ulang data server secara berkala selama diaktifkan. */
export function AutoRefresh({ seconds = 5 }: { seconds?: number }) {
  const router = useRouter();
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [on, seconds, router]);
  return (
    <button type="button" onClick={() => setOn((v) => !v)} aria-pressed={on} className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-pill px-4 text-sm ring-1 ring-ink ring-inset hover:bg-concrete aria-pressed:bg-ink aria-pressed:text-paper">
      <RefreshCw aria-hidden="true" className={on ? "h-4 w-4 animate-spin motion-reduce:animate-none [animation-duration:3s]" : "h-4 w-4"} />
      {on ? `Memperbarui tiap ${seconds} detik` : "Perbarui otomatis"}
    </button>
  );
}
