"use client";

import Link from "next/link";
import { useState } from "react";
import { CircleCheck, Clock3 } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { DISTRICTS, district as findDistrict, type Point } from "@/lib/geo";
import type { PriceRange } from "@/lib/market";
import { MATERIALS, type MaterialCode } from "@/lib/materials";
import type { RegisterRole } from "@/lib/registration";
import { rupiah } from "@/lib/format";
import { PinMapLazy } from "@/components/map/pin-map-lazy";
import { MaterialImage, Note } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Segments, Select } from "@/components/ui/field";

const STEP: Record<RegisterRole, string[]> = { pemasok: ["Lembaga", "Jenis dan harga", "Akun"], pengepul: ["Lembaga", "Akun"], recycler: ["Lembaga", "Akun"], pemerintah: ["Instansi", "Akun"] };
type Err = Record<string, string>;

/** Pendaftaran bertahap: satu hal per layar, dengan titik lokasi di peta. */
export function RegisterForm({ role, prices }: { role: RegisterRole; prices: PriceRange[] }) {
  const steps = STEP[role];
  const [at, setAt] = useState(0);
  const [f, setF] = useState({ unitType: "BANK_SAMPAH" as "BANK_SAMPAH" | "TPS3R", unitName: "", district: "", address: "", phone: "", name: "", email: "", password: "" });
  const [pos, setPos] = useState<Point | null>(null);
  const [mats, setMats] = useState<Partial<Record<MaterialCode, { buy: string; sell: string }>>>({});
  const [err, setErr] = useState<Err>({});
  const [fail, setFail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ status: string } | null>(null);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setF((s) => ({ ...s, [k]: e.target.value })); setErr((x) => ({ ...x, [k]: "" })); };
  const chooseDistrict = (e: { target: { value: string } }) => { set("district")(e); const d = findDistrict(e.target.value); if (d) setPos({ lat: d.lat, lng: d.lng }); };

  const check = (i: number): boolean => {
    const x: Err = {};
    if (i === 0) {
      if (f.unitName.trim().length < 3) x.unitName = "Tulis nama lembaganya.";
      if (!f.district) x.district = "Pilih kecamatannya.";
      if (f.address.trim().length < 5) x.address = "Tulis alamatnya, contoh Jl. Rungkut Asri 12.";
    }
    if (i === steps.length - 1) {
      if (f.name.trim().length < 2) x.name = "Tulis nama penanggung jawab.";
      if (!/^[0-9+\-\s]{8,20}$/.test(f.phone.trim())) x.phone = "Nomor HP berisi 8 angka atau lebih.";
      if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) x.email = "Alamat email belum benar.";
      if (f.password.length < 8) x.password = "Paling sedikit 8 karakter.";
    }
    setErr(x);
    return !Object.values(x).some(Boolean);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!check(at)) return;
    if (at < steps.length - 1) { setAt(at + 1); window.scrollTo({ top: 0 }); return; }
    setBusy(true);
    setFail(null);
    try {
      const num = (s: string) => (s ? Number(s.replace(/\D/g, "")) : null);
      const p = pos ?? findDistrict(f.district)!;
      setDone(await api<{ status: string }>("/daftar", { method: "POST", json: { ...f, role, unitType: role === "pemasok" ? f.unitType : null, lat: p.lat, lng: p.lng, materials: role === "pemasok" ? Object.entries(mats).map(([code, v]) => ({ code, buyPriceRp: num(v.buy), sellPriceRp: num(v.sell) })) : [] } }));
      window.scrollTo({ top: 0 });
    } catch (x) {
      const a = x as ApiError;
      if (a.code === "EMAIL_TERPAKAI") setErr({ email: a.message });
      else setFail(a.message);
    } finally { setBusy(false); }
  };

  if (done) {
    const wait = done.status === "MENUNGGU";
    const Icon = wait ? Clock3 : CircleCheck;
    return (
      <div className="flex animate-naik flex-col items-start gap-5 rounded-[32px] bg-lime-soft p-8 sm:p-10">
        <span className="grid size-16 place-items-center rounded-full bg-white text-leaf"><Icon className="size-8" aria-hidden /></span>
        <h2 className="judul-2">{wait ? "Pendaftaran diterima" : "Akun siap dipakai"}</h2>
        <p className="text-[17px] text-slate">{role === "pemasok" ? "Kamu sudah bisa masuk dan mencatat setoran. Stok tampil di pasar setelah admin memverifikasi lembagamu." : role === "pemerintah" ? "Dasbor terbuka setelah admin memverifikasi instansi dan wilayah kerjanya." : "Masuk untuk mulai memesan stok."}</p>
        <ButtonLink href="/masuk" size="l" arrow>Masuk</ButtonLink>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-7">
      <ol className="flex gap-2">{steps.map((s, i) => <li key={s} aria-current={i === at ? "step" : undefined} className="flex-1"><span className={cn("block h-1.5 rounded-full transition-colors", i <= at ? "bg-leaf" : "bg-ghost")} /><span className={cn("block pt-2 text-[14px] font-medium", i === at ? "text-ink" : "text-slate")}>{s}</span></li>)}</ol>
      {fail ? <Note kind="galat">{fail}</Note> : null}

      {at === 0 ? (
        <>
          {role === "pemasok" ? <Segments label="Jenis lembaga" value={f.unitType} onChange={(v) => setF((s) => ({ ...s, unitType: v }))} options={[{ value: "BANK_SAMPAH", label: "Bank sampah" }, { value: "TPS3R", label: "TPS3R" }]} /> : null}
          <Field label={role === "pemerintah" ? "Nama instansi" : "Nama lembaga"} error={err.unitName}>{(p) => <Input {...p} value={f.unitName} onChange={set("unitName")} autoComplete="organization" placeholder={role === "pemerintah" ? "Dinas Lingkungan Hidup Kota …" : role === "pemasok" ? "Bank Sampah …" : "CV …"} />}</Field>
          <Field label="Kecamatan" error={err.district}>{(p) => <Select {...p} value={f.district} onChange={chooseDistrict}><option value="">Pilih kecamatan</option>{DISTRICTS.map((d) => <option key={d.name}>{d.name}</option>)}</Select>}</Field>
          <Field label="Alamat" error={err.address}>{(p) => <Input {...p} value={f.address} onChange={set("address")} autoComplete="street-address" />}</Field>
          {pos ? <div><p className="pb-2 text-[14.5px] font-semibold">Geser penanda ke lokasi tepatnya</p><PinMapLazy key={f.district} pins={[{ id: "a", ...pos, label: "Lokasi lembaga" }]} center={pos} zoom={14} draggable onMove={setPos} className="h-[260px]" /></div> : null}
        </>
      ) : null}

      {role === "pemasok" && at === 1 ? (
        <div>
          <p className="pb-4 text-slate">Pilih jenis yang diterima. Harganya bisa diubah kapan saja.</p>
          <ul className="flex flex-col gap-2">
            {MATERIALS.map((m) => {
              const on = mats[m.code];
              const r = prices.find((x) => x.code === m.code);
              return (
                <li key={m.code} className={cn("rounded-[24px] p-3 transition-colors", on ? "bg-lime-soft" : "bg-mist")}>
                  <label className="flex items-center gap-4">
                    <span className="h-14 w-16 shrink-0"><MaterialImage code={m.code} sizes="70px" /></span>
                    <span className="min-w-0 flex-1"><b className="block font-semibold">{m.name}</b><span className="text-[14px] text-slate">{m.examples}</span></span>
                    <input type="checkbox" checked={Boolean(on)} onChange={(e) => setMats((s) => { const n = { ...s }; if (e.target.checked) n[m.code] = { buy: "", sell: r ? String(r.midRp) : "" }; else delete n[m.code]; return n; })} className="mr-2 size-6 accent-leaf" />
                  </label>
                  {on ? (
                    <div className="grid grid-cols-2 gap-3 pt-3">
                      <Field label="Beli dari nasabah">{(p) => <Input {...p} inputMode="numeric" unit="/kg" className="bg-white" placeholder="0" value={on.buy} onChange={(e) => setMats((s) => ({ ...s, [m.code]: { ...on, buy: e.target.value.replace(/\D/g, "") } }))} />}</Field>
                      <Field label="Harga jual" hint={r ? `Umumnya ${rupiah(r.lowRp)}–${r.highRp.toLocaleString("id-ID")}` : null}>{(p) => <Input {...p} inputMode="numeric" unit="/kg" className="bg-white" value={on.sell} onChange={(e) => setMats((s) => ({ ...s, [m.code]: { ...on, sell: e.target.value.replace(/\D/g, "") } }))} />}</Field>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {at === steps.length - 1 ? (
        <>
          <Field label="Nama penanggung jawab" error={err.name}>{(p) => <Input {...p} value={f.name} onChange={set("name")} autoComplete="name" />}</Field>
          <Field label="Nomor HP" error={err.phone}>{(p) => <Input {...p} value={f.phone} onChange={set("phone")} type="tel" inputMode="tel" autoComplete="tel" />}</Field>
          <Field label="Email" error={err.email}>{(p) => <Input {...p} value={f.email} onChange={set("email")} type="email" inputMode="email" autoComplete="email" />}</Field>
          <Field label="Kata sandi" error={err.password} hint="Paling sedikit 8 karakter">{(p) => <Input {...p} value={f.password} onChange={set("password")} type="password" autoComplete="new-password" />}</Field>
        </>
      ) : null}

      <div className="flex gap-3">
        {at ? <Button variant="garis" size="l" onClick={() => setAt(at - 1)}>Kembali</Button> : null}
        <Button type="submit" size="l" arrow={at < steps.length - 1} busy={busy} className="flex-1">{at < steps.length - 1 ? "Lanjut" : role === "pemerintah" ? "Kirim permintaan" : "Daftar"}</Button>
      </div>
      <p className="text-center text-[15px] text-slate">Sudah punya akun? <Link href="/masuk" className="font-semibold text-leaf underline underline-offset-4">Masuk</Link></p>
    </form>
  );
}
