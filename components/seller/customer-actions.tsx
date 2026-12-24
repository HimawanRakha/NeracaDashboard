"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HandCoins, PencilLine } from "lucide-react";
import { api } from "@/lib/api-client";
import { rupiah } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";

type C = { id: string; name: string; phone: string | null; savingsRp: number };

export function CustomerActions({ c }: { c: C }) {
  const router = useRouter();
  const [sheet, setSheet] = useState<"tarik" | "ubah" | null>(null);
  const [amount, setAmount] = useState(""), [name, setName] = useState(c.name), [phone, setPhone] = useState(c.phone ?? ""), [busy, setBusy] = useState(false);
  useEffect(() => { if (sheet) { setAmount(""); setName(c.name); setPhone(c.phone ?? ""); } }, [sheet, c]);
  const n = Number(amount) || 0;
  const run = async (fn: () => Promise<string>) => { setBusy(true); try { toast(await fn()); setSheet(null); router.refresh(); } catch (e) { toastError(e); } finally { setBusy(false); } };
  const picks = [20_000, 50_000, 100_000].filter((x) => x < c.savingsRp);
  return (
    <>
      <Button size="l" icon={HandCoins} disabled={!c.savingsRp} onClick={() => setSheet("tarik")}>Tarik tabungan</Button>
      <Button size="l" variant="garis" icon={PencilLine} onClick={() => setSheet("ubah")}>Ubah data</Button>
      <Sheet open={sheet === "tarik"} onClose={() => setSheet(null)} title="Tarik tabungan" footer={<Button size="l" className="flex-1" busy={busy} disabled={!n || n > c.savingsRp} onClick={() => run(async () => { const r = await api<{ savingsRp: number }>(`/nasabah/${c.id}/tarik`, { method: "POST", json: { amountRp: n } }); return `${rupiah(n)} ditarik, sisa ${rupiah(r.savingsRp)}`; })}>{n ? `Serahkan ${rupiah(n)}` : "Isi jumlahnya"}</Button>}>
        <p className="num flex items-baseline justify-between rounded-2xl bg-mist px-5 py-4"><span className="text-slate">Saldo {c.name}</span><b className="text-[22px] tracking-[-0.03em]">{rupiah(c.savingsRp)}</b></p>
        <Field label="Jumlah" className="pt-5" error={n > c.savingsRp ? "Lebih besar dari saldonya" : null}>{(p) => <Input {...p} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))} inputMode="numeric" unit="Rp" autoFocus className="num h-16 text-[26px] font-bold" />}</Field>
        <div className="flex flex-wrap gap-2 pt-3">{picks.map((x) => <button key={x} type="button" onClick={() => setAmount(String(x))} className="num h-11 rounded-full bg-mist px-4.5 text-[15px] font-semibold hover:bg-ghost">{rupiah(x)}</button>)}<button type="button" onClick={() => setAmount(String(c.savingsRp))} className="h-11 rounded-full bg-mist px-4.5 text-[15px] font-semibold hover:bg-ghost">Semua</button></div>
      </Sheet>
      <Sheet open={sheet === "ubah"} onClose={() => setSheet(null)} title="Ubah data nasabah" footer={<Button size="l" className="flex-1" busy={busy} disabled={name.trim().length < 2} onClick={() => run(async () => { await api(`/nasabah/${c.id}`, { method: "PATCH", json: { name: name.trim(), phone } }); return "Data nasabah disimpan"; })}>Simpan</Button>}>
        <div className="flex flex-col gap-5">
          <Field label="Nama">{(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />}</Field>
          <Field label="Nomor HP" optional hint="Hanya dilihat lembaga Anda.">{(p) => <Input {...p} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} />}</Field>
        </div>
      </Sheet>
    </>
  );
}
