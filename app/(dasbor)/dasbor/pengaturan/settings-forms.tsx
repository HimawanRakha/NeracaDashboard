"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, ShieldAlert } from "lucide-react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/misc";

/** Ubah toleransi susut per kategori; setiap perubahan menjadi versi aturan baru. */
export function ToleranceEditor({ code, toleranceBp }: { code: string; toleranceBp: number }) {
  const router = useRouter();
  const [val, setVal] = useState(String(toleranceBp / 100));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = Math.round(Number(val.replace(",", ".")) * 100) !== toleranceBp;
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/categories", { method: "PATCH", json: { code, toleranceBp: Math.round(Number(val.replace(",", ".")) * 100) } });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center justify-end gap-2">
      <label className="sr-only" htmlFor={`tol-${code}`}>
        Toleransi {code} dalam persen
      </label>
      <Input id={`tol-${code}`} value={val} onChange={(e) => setVal(e.target.value)} inputMode="decimal" className="h-9 w-20 text-right" />
      <span className="text-graphite">%</span>
      <Button size="sm" variant={changed ? "primary" : "ghost"} disabled={!changed} loading={busy} onClick={save}>
        Simpan
      </Button>
      {error ? <span className="text-[12px] text-bad">{error}</span> : null}
    </div>
  );
}

type Params = { phashMaxDistance: number; readingFreshSec: number; readingMaxUseSec: number; matchWeights: { volume: number; distance: number; price: number }; matchTopN: number };

export function RuleConfigForm({ params }: { params: Params }) {
  const router = useRouter();
  const [p, setP] = useState({
    phashMaxDistance: String(params.phashMaxDistance),
    readingFreshSec: String(params.readingFreshSec),
    readingMaxUseSec: String(params.readingMaxUseSec),
    volume: String(params.matchWeights.volume),
    distance: String(params.matchWeights.distance),
    price: String(params.matchWeights.price),
    matchTopN: String(params.matchTopN),
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const set = (k: keyof typeof p) => (e: React.ChangeEvent<HTMLInputElement>) => setP((x) => ({ ...x, [k]: e.target.value }));
  const num = (s: string) => Number(s.replace(",", "."));
  const sum = num(p.volume) + num(p.distance) + num(p.price);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ ruleConfig: { version: number } }>("/rule-configs", {
        method: "POST",
        json: {
          phashMaxDistance: num(p.phashMaxDistance),
          readingFreshSec: num(p.readingFreshSec),
          readingMaxUseSec: num(p.readingMaxUseSec),
          matchWeights: { volume: num(p.volume), distance: num(p.distance), price: num(p.price) },
          matchTopN: num(p.matchTopN),
        },
      });
      setMsg({ tone: "ok", text: `Tersimpan sebagai versi aturan ${r.ruleConfig.version}. Hasil aturan sebelumnya tetap merujuk versi lamanya.` });
      router.refresh();
    } catch (err) {
      setMsg({ tone: "bad", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const fields: [keyof typeof p, string, string][] = [
    ["phashMaxDistance", "Batas jarak pHash V3", "bit"],
    ["readingFreshSec", "Umur bacaan tampil di layar", "detik"],
    ["readingMaxUseSec", "Umur bacaan maksimum saat disimpan", "detik"],
    ["matchTopN", "Jumlah rekomendasi", "pembeli"],
  ];
  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {fields.map(([k, label, unit]) => (
          <label key={k} className="flex flex-col gap-1.5 text-sm font-medium">
            {label}
            <span className="flex items-center gap-2">
              <Input value={p[k]} onChange={set(k)} inputMode="numeric" />
              <span className="shrink-0 font-normal text-graphite">{unit}</span>
            </span>
          </label>
        ))}
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="pb-1.5 text-sm font-medium">Bobot skor pencocokan (jumlah harus 1)</legend>
        <div className="grid grid-cols-3 gap-4 sm:max-w-xl">
          {(
            [
              ["volume", "Volume"],
              ["distance", "Jarak"],
              ["price", "Harga"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex flex-col gap-1.5 text-sm">
              {label}
              <Input value={p[k]} onChange={set(k)} inputMode="decimal" />
            </label>
          ))}
        </div>
        <p className={Math.abs(sum - 1) > 0.001 ? "text-[13px] text-bad" : "text-[13px] text-graphite"}>Jumlah sekarang {sum.toFixed(2)}</p>
      </fieldset>
      <div>
        <Button type="submit" loading={busy}>
          Simpan sebagai versi baru
        </Button>
      </div>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </form>
  );
}

export function AddUnitForm() {
  const router = useRouter();
  const [f, setF] = useState({ code: "", type: "BANK_SAMPAH", name: "", region: "Kab. Sidoarjo", lat: "", lng: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/units", { method: "POST", json: { code: f.code.trim().toUpperCase(), type: f.type, name: f.name, region: f.region, lat: f.lat ? Number(f.lat) : null, lng: f.lng ? Number(f.lng) : null } });
      setF((x) => ({ ...x, code: "", name: "", lat: "", lng: "" }));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="flex flex-col gap-3 rounded-2xl bg-concrete p-4">
      <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-[0.9fr_1fr_1.4fr_1fr_0.7fr_0.7fr_auto] xl:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Kode
          <Input value={f.code} onChange={set("code")} placeholder="BS-SDA-03" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Jenis
          <Select value={f.type} onChange={set("type")}>
            <option value="BANK_SAMPAH">Bank sampah</option>
            <option value="TPS3R">TPS3R</option>
            <option value="PENGEPUL">Pengepul</option>
            <option value="RECYCLER">Recycler</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Nama
          <Input value={f.name} onChange={set("name")} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Wilayah
          <Input value={f.region} onChange={set("region")} required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Lintang
          <Input value={f.lat} onChange={set("lat")} inputMode="decimal" placeholder="-7.45" />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Bujur
          <Input value={f.lng} onChange={set("lng")} inputMode="decimal" placeholder="112.71" />
        </label>
        <Button type="submit" loading={busy} className="h-12">
          Tambah unit
        </Button>
      </div>
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </form>
  );
}

type Verify = { ok: boolean; count: number; brokenAtId: string | null; reason: string | null; lastHash: string | null; durationMs: number; checkedAt: string };

export function AuditVerify() {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<Verify | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setR(await api<Verify>("/audit/verify"));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button onClick={run} loading={busy} variant="secondary">
          Periksa rantai hash sekarang
        </Button>
      </div>
      {r ? (
        r.ok ? (
          <div className="flex items-start gap-3 rounded-2xl bg-ok-bg p-4 text-ok" role="status">
            <ShieldCheck aria-hidden="true" className="h-6 w-6 shrink-0" />
            <div className="flex flex-col gap-1 text-[15px]">
              <p className="font-semibold">Rantai utuh: {r.count.toLocaleString("id-ID")} baris diperiksa dalam {r.durationMs} ms.</p>
              <p className="num text-[13px] break-all text-ink">Hash terakhir {r.lastHash}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-2xl bg-bad-bg p-4 text-bad" role="alert">
            <ShieldAlert aria-hidden="true" className="h-6 w-6 shrink-0" />
            <p className="text-[15px] font-semibold">
              Rantai putus di baris {r.brokenAtId}: {r.reason}. {r.count} baris sebelumnya utuh.
            </p>
          </div>
        )
      ) : null}
      {error ? <Notice tone="bad">{error}</Notice> : null}
    </div>
  );
}
