"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Save } from "lucide-react";
import { MaterialImage } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { toast, toastError } from "@/components/ui/toast";
import { api, ApiError } from "@/lib/api-client";
import { MATERIALS } from "@/lib/materials";
import type { Rules } from "@/lib/rules";

const num = (s: string) => Number(s.replace(",", "."));
const txt = (n: number) => String(Math.round(n * 1000) / 1000).replace(".", ",");
const digits = (s: string) => s.replace(/[^0-9.,]/g, "").slice(0, 8);

type Row = { key: string; label: string; unit: string; hint?: string; get: (r: Rules) => number; set: (n: number) => Partial<Rules> };
const GROUPS: { title: string; rows: Row[] }[] = [
  { title: "Rekomendasi", rows: [
    { key: "stopRp", label: "Ongkos tiap singgah", unit: "Rp", hint: "Untuk muat dan parkir", get: (r) => r.stopRp, set: (n) => ({ stopRp: n }) },
    { key: "roadFactor", label: "Pengali jarak jalan", unit: "×", hint: "Dari jarak garis lurus", get: (r) => r.roadFactor, set: (n) => ({ roadFactor: n }) },
    { key: "maxStops", label: "Pemasok per rute", unit: "maks", get: (r) => r.maxStops, set: (n) => ({ maxStops: n }) },
    { key: "forecastDays", label: "Riwayat untuk perkiraan", unit: "hari", get: (r) => r.forecastDays, set: (n) => ({ forecastDays: n }) },
  ] },
  { title: "Mutu stok", rows: [
    { key: "tierBersihPct", label: "Disebut bersih mulai", unit: "%", get: (r) => r.tierBersihPct, set: (n) => ({ tierBersihPct: n }) },
    { key: "tierCukupPct", label: "Disebut cukup bersih mulai", unit: "%", get: (r) => r.tierCukupPct, set: (n) => ({ tierCukupPct: n }) },
    { key: "moistureMaxPct", label: "Kadar air kertas paling tinggi", unit: "%", get: (r) => r.moistureMaxPct, set: (n) => ({ moistureMaxPct: n }) },
  ] },
  { title: "Koreksi stok dan layanan", rows: [
    { key: "opnameFlagBp", label: "Koreksi ditandai di atas", unit: "%", get: (r) => r.opnameFlagBp / 100, set: (n) => ({ opnameFlagBp: Math.round(n * 100) }) },
    { key: "opnameFlagMinG", label: "dan minimal", unit: "kg", get: (r) => r.opnameFlagMinG / 1000, set: (n) => ({ opnameFlagMinG: Math.round(n * 1000) }) },
    { key: "serviceFeeBp", label: "Biaya layanan", unit: "%", hint: "Dari nilai barang", get: (r) => r.serviceFeeBp / 100, set: (n) => ({ serviceFeeBp: Math.round(n * 100) }) },
  ] },
  { title: "Timbangan", rows: [
    { key: "readingFreshSec", label: "Angka berlaku selama", unit: "detik", get: (r) => r.readingFreshSec, set: (n) => ({ readingFreshSec: n }) },
    { key: "readingHoldSec", label: "Angka ditahan sampai disimpan", unit: "menit", get: (r) => r.readingHoldSec / 60, set: (n) => ({ readingHoldSec: Math.round(n * 60) }) },
  ] },
];

/** Aturan yang disepakati bersama dinas. Setiap simpanan menjadi versi baru dengan alasannya. */
export function RulesForm({ rules, tolerance }: { rules: Rules; tolerance: Record<string, number> }) {
  const router = useRouter();
  const start = () => ({ ...Object.fromEntries(GROUPS.flatMap((g) => g.rows).map((r) => [r.key, txt(r.get(rules))])), ...Object.fromEntries(MATERIALS.map((m) => [`tol.${m.code}`, txt((tolerance[m.code] ?? m.toleranceBp) / 100)])), ...Object.fromEntries(rules.transport.flatMap((t, i) => [[`max.${i}`, txt(t.maxG / 1e6)], [`km.${i}`, txt(t.rpPerKm)]])) }) as Record<string, string>;
  const [base, setBase] = useState(start);
  const [v, setV] = useState(base);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = Object.keys(v).filter((k) => v[k] !== base[k]).length;
  const bad = Object.values(v).some((x) => !x.trim() || !Number.isFinite(num(x)));
  const input = (key: string, unit: string, p?: object) => <Input {...p} unit={unit} inputMode="decimal" value={v[key]} onChange={(e) => setV({ ...v, [key]: digits(e.target.value) })} className="num" />;
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const next: Rules = GROUPS.flatMap((g) => g.rows).reduce((a, r) => ({ ...a, ...r.set(num(v[r.key])) }), { ...rules, transport: rules.transport.map((t, i) => ({ ...t, maxG: Math.round(num(v[`max.${i}`]) * 1e6), rpPerKm: Math.round(num(v[`km.${i}`])) })) } as Rules);
      await api("/aturan", { method: "POST", json: { rules: next, tolerance: Object.fromEntries(MATERIALS.map((m) => [m.code, Math.round(num(v[`tol.${m.code}`]) * 100)])), note: note.trim() } });
      toast("Aturan baru sudah berlaku"); setBase(v); setNote(""); router.refresh();
    } catch (e) { if (e instanceof ApiError) setError(e.message); else toastError(e); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="flex flex-col gap-14">
      <section>
        <h2 className="judul-3 pb-1">Batas selisih berat</h2><p className="pb-6 text-slate">Lebih dari ini, resi ditandai untuk dicek dinas.</p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 xl:grid-cols-6">{MATERIALS.map((m) => <div key={m.code} className="flex flex-col gap-3"><span className="h-20"><MaterialImage code={m.code} sizes="140px" /></span><Field label={m.short}>{(p) => input(`tol.${m.code}`, "%", p)}</Field></div>)}</div>
      </section>
      <section>
        <h2 className="judul-3 pb-5">Tarif angkut</h2>
        <div className="grid gap-3 md:grid-cols-3">{rules.transport.map((t, i) => <fieldset key={t.label} className="rounded-[26px] bg-mist p-5"><legend className="float-left w-full pb-4 text-[17px] font-semibold">{t.label}</legend><div className="clear-both grid grid-cols-2 gap-3 [&_input]:bg-white"><Field label="Muatan">{(p) => input(`max.${i}`, "ton", p)}</Field><Field label="Per km">{(p) => input(`km.${i}`, "Rp", p)}</Field></div></fieldset>)}</div>
      </section>
      <div className="grid gap-x-12 gap-y-12 lg:grid-cols-2">{GROUPS.map((g) => <section key={g.title}><h2 className="judul-3 pb-4">{g.title}</h2><ul className="border-t border-line">{g.rows.map((r) => <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_150px] items-center gap-4 border-b border-line py-3"><label htmlFor={`a-${r.key}`} className="font-medium">{r.label}{r.hint ? <span className="block text-[14px] font-normal text-slate">{r.hint}</span> : null}</label>{input(r.key, r.unit, { id: `a-${r.key}` })}</li>)}</ul></section>)}</div>
      {dirty ? (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-end gap-3 rounded-[28px] bg-white p-4 shadow-lift ring-1 ring-line max-lg:bottom-24">
          <Field className="min-w-60 flex-1" label={`Alasan mengubah ${dirty} aturan`} error={error}>{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Contoh: hasil rapat dengan DLH" />}</Field>
          <Button variant="halus" size="l" onClick={() => { setV(base); setError(null); }}>Batal</Button><Button type="submit" size="l" icon={Save} busy={busy} disabled={bad || note.trim().length < 5}>Simpan</Button>
        </div>
      ) : null}
    </form>
  );
}
