"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, ChevronRight, Copy, Droplets, KeyRound, Plus, Power, Scale, Target } from "lucide-react";
import { Ago, Note, Tag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { dateOnly, relative } from "@/lib/format";
import type { StationRow } from "@/lib/stations";

type Key = { id: string; key: string };

/** Timbangan terdaftar, keadaannya, dan kuncinya. Kunci hanya tampil sekali. */
export function StationBoard({ rows, units }: { rows: StationRow[]; units: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<StationRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [key, setKey] = useState<Key | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [f, setF] = useState({ unitId: "", name: "", capacityKg: "150", hasMoisture: false });
  const run = async (what: string, fn: () => Promise<void>) => { setBusy(what); try { await fn(); router.refresh(); } catch (e) { toastError(e); } finally { setBusy(null); } };
  const show = (k: Key) => { setCopied(false); setKey(k); };
  return (
    <>
      <div className="flex justify-end pb-5"><Button icon={Plus} onClick={() => setAdding(true)}>Daftarkan timbangan</Button></div>
      <ul className="border-t border-line">
        {rows.map((s) => (
          <li key={s.id} className="border-b border-line">
            <button type="button" onClick={() => setOpen(s)} className="group -mx-3 grid w-[calc(100%+1.5rem)] grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-4 rounded-[24px] px-3 py-3.5 text-left transition-colors hover:bg-mist lg:grid-cols-[44px_minmax(0,1.3fr)_minmax(0,1fr)_110px_150px_20px]">
              <span className={cn("grid size-11 place-items-center rounded-full", s.active ? "bg-mint text-leaf" : "bg-mist text-slate")}><Scale className="size-5" aria-hidden /></span>
              <span className="min-w-0"><span className="block truncate font-semibold"><span className="num">{s.id}</span> {s.unit.name}</span><span className="block truncate text-[14.5px] text-slate">{s.name}</span></span>
              <span className="hidden items-center gap-3 text-[14.5px] text-slate lg:flex"><span className="num">maks. {s.capacityKg} kg</span>{s.hasMoisture ? <span className="flex items-center gap-1" title="Punya sensor kadar air"><Droplets className="size-4" aria-hidden /><span className="sr-only">Punya sensor </span>kadar air</span> : null}</span>
              <span className="num hidden text-right text-[14.5px] text-slate lg:block">{s.readings24h ? `${s.readings24h} angka` : ""}</span>
              <span className="text-right">{!s.active ? <Tag icon={Power}>Mati</Tag> : s.online ? <Tag tone="hijau"><span className="size-2 rounded-full bg-brand" aria-hidden />Tersambung</Tag> : <span className="text-[14.5px] text-slate">{s.lastSeenAt ? <Ago at={s.lastSeenAt} /> : "Belum pernah"}</span>}</span>
              <ChevronRight className="hidden size-5 text-slate transition-transform group-hover:translate-x-0.5 lg:block" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} title={open ? `Timbangan ${open.id}` : ""}>
        {open ? (
          <div className="flex flex-col gap-6">
            <p className="-mt-1 text-slate">{open.name}, {open.unit.name}, {open.unit.district}</p>
            <dl className="grid grid-cols-2 gap-x-5 gap-y-4 border-y border-line py-5 text-[15px]">{([["Kapasitas", `${open.capacityKg} kg`], ["Sensor kadar air", open.hasMoisture ? "Ada" : "Tidak ada"], ["Terakhir tersambung", open.lastSeenAt ? relative(open.lastSeenAt) : "Belum pernah"], ["Kalibrasi", open.calibratedAt ? dateOnly(open.calibratedAt) : "Belum"], ["Perangkat lunak", open.firmware ?? "–"], ["Angka 24 jam", String(open.readings24h)]] as const).map(([l, v]) => <div key={l}><dt className="text-[14px] text-slate">{l}</dt><dd className="num font-semibold">{v}</dd></div>)}</dl>
            <div className="flex flex-col gap-2.5">
              <Button size="l" icon={Target} busy={busy === "uji"} disabled={!open.active} onClick={() => run("uji", async () => { const r = await api<{ id: string }>("/uji", { method: "POST", json: { kind: "KALIBRASI_TIMBANGAN", stationId: open.id } }); router.push(`/admin/uji/${r.id}`); })}>Mulai kalibrasi</Button>
              <Button size="l" variant="garis" icon={KeyRound} busy={busy === "kunci"} onClick={() => run("kunci", async () => { const r = await api<Key>(`/perangkat/${open.id}`, { method: "POST", json: { aksi: "kunci" } }); setOpen(null); show(r); })}>Buat kunci baru</Button>
              <Button size="l" variant="halus" icon={Power} busy={busy === "aktif"} onClick={() => run("aktif", async () => { await api(`/perangkat/${open.id}`, { method: "POST", json: { aksi: "aktif", aktif: !open.active } }); toast(open.active ? `${open.id} dimatikan` : `${open.id} diaktifkan`); setOpen(null); })}>{open.active ? "Matikan" : "Aktifkan"}</Button>
            </div>
            <p className="text-[14.5px] text-slate">Kunci lama langsung tidak berlaku setelah kunci baru dibuat.</p>
          </div>
        ) : null}
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="Daftarkan timbangan" footer={<Button size="l" className="flex-1" icon={Check} busy={busy === "tambah"} disabled={!f.unitId || f.name.trim().length < 3 || !(Number(f.capacityKg) >= 5)} onClick={() => run("tambah", async () => { const r = await api<Key>("/perangkat", { method: "POST", json: { unitId: f.unitId, name: f.name.trim(), capacityKg: Math.round(Number(f.capacityKg)), hasMoisture: f.hasMoisture } }); setAdding(false); setF({ unitId: "", name: "", capacityKg: "150", hasMoisture: false }); show(r); })}>Daftarkan</Button>}>
        <div className="flex flex-col gap-5">
          <Field label="Lembaga">{(p) => <Select {...p} value={f.unitId} onChange={(e) => setF({ ...f, unitId: e.target.value })}><option value="">Pilih lembaga</option>{units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>}</Field>
          <Field label="Nama timbangan" hint="Contoh: Meja depan">{(p) => <Input {...p} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} />}</Field>
          <Field label="Kapasitas">{(p) => <Input {...p} unit="kg" inputMode="numeric" value={f.capacityKg} onChange={(e) => setF({ ...f, capacityKg: e.target.value.replace(/\D/g, "").slice(0, 4) })} />}</Field>
          <label className="flex min-h-13 cursor-pointer items-center gap-3.5 rounded-2xl bg-mist px-4 font-semibold"><input type="checkbox" checked={f.hasMoisture} onChange={(e) => setF({ ...f, hasMoisture: e.target.checked })} className="size-5 accent-leaf" /><Droplets className="size-5 text-leaf" aria-hidden />Punya sensor kadar air</label>
        </div>
      </Sheet>

      <Sheet open={Boolean(key)} onClose={() => setKey(null)} title={`Kunci ${key?.id ?? ""}`} footer={<Button size="l" className="flex-1" onClick={() => setKey(null)}>Sudah kusimpan</Button>}>
        {key ? (
          <div className="flex flex-col gap-4">
            <Note kind="awas">Kunci ini hanya tampil sekali. Masukkan ke perangkat timbangan sekarang.</Note>
            <div className="flex items-center gap-2 rounded-2xl bg-mist p-2 pl-4"><code className="min-w-0 flex-1 text-[15px] break-all">{key.key}</code><Button variant="putih" icon={copied ? Check : Copy} onClick={() => navigator.clipboard.writeText(key.key).then(() => setCopied(true), () => toastError(new Error("Tidak bisa menyalin. Blok teksnya lalu salin manual.")))}>{copied ? "Tersalin" : "Salin"}</Button></div>
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
