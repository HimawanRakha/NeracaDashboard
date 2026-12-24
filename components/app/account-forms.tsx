"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { toast, toastError } from "@/components/ui/toast";

type U = { about: string | null; openHours: string | null; phone: string | null; address: string };

export function UnitForm({ unit, seller }: { unit: U; seller: boolean }) {
  const router = useRouter();
  const [v, setV] = useState({ about: unit.about ?? "", openHours: unit.openHours ?? "", phone: unit.phone ?? "", address: unit.address });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api("/lembaga", { method: "PUT", json: v }); toast("Profil disimpan"); router.refresh(); } catch (err) { toastError(err); } finally { setBusy(false); } }} className="grid gap-5 sm:grid-cols-2">
      <Field label="Alamat" className="sm:col-span-2">{(p) => <Input {...p} value={v.address} onChange={set("address")} maxLength={160} required />}</Field>
      <Field label="Jam buka" optional>{(p) => <Input {...p} value={v.openHours} onChange={set("openHours")} maxLength={60} />}</Field>
      <Field label="Nomor HP lembaga" optional>{(p) => <Input {...p} value={v.phone} onChange={set("phone")} inputMode="tel" maxLength={20} />}</Field>
      {seller ? <Field label="Tentang lembaga" optional className="sm:col-span-2" hint="Tampil di halaman pemasok.">{(p) => <Textarea {...p} value={v.about} onChange={set("about")} maxLength={240} rows={3} />}</Field> : null}
      <Button type="submit" size="l" busy={busy} className="justify-self-start">Simpan profil</Button>
    </form>
  );
}

export function PasswordForm({ locked }: { locked: boolean }) {
  const [a, setA] = useState(""), [b, setB] = useState(""), [busy, setBusy] = useState(false);
  if (locked) return <p className="text-slate">Akun contoh dipakai bersama saat demo, jadi kata sandinya tidak bisa diganti.</p>;
  return (
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await api("/akun/sandi", { method: "PUT", json: { current: a, next: b } }); toast("Kata sandi diganti"); setA(""); setB(""); } catch (err) { toastError(err); } finally { setBusy(false); } }} className="grid gap-5 sm:grid-cols-2">
      <Field label="Kata sandi sekarang">{(p) => <Input {...p} type="password" autoComplete="current-password" value={a} onChange={(e) => setA(e.target.value)} required />}</Field>
      <Field label="Kata sandi baru" hint="Paling sedikit 8 karakter.">{(p) => <Input {...p} type="password" autoComplete="new-password" minLength={8} value={b} onChange={(e) => setB(e.target.value)} required />}</Field>
      <Button type="submit" size="l" variant="garis" busy={busy} className="justify-self-start">Ganti kata sandi</Button>
    </form>
  );
}
