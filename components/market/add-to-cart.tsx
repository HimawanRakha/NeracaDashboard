"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { api } from "@/lib/api-client";
import { kg, rupiah, tonOrKg } from "@/lib/format";
import { material } from "@/lib/materials";
import { MaterialImage, TierTag } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";
import type { Offer } from "@/lib/market";

export type Viewer = { role: "beli" | "lain" | null; unitId: string | null; lat: number | null; lng: number | null; district: string | null };

/** Lembar menambah stok ke keranjang. Pengunjung tanpa akun diarahkan mendaftar baru saat memesan. */
export function AddToCart({ offer: o, viewer, onClose }: { offer: Offer | null; viewer: Viewer; onClose: () => void }) {
  const router = useRouter();
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (o) setV(String(Math.min(o.freeG, Math.max(o.minOrderG, 50_000)) / 1000)); }, [o]);
  if (!o) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>;
  const m = material(o.materialCode);
  const g = Math.round(Number(v.replace(",", ".")) * 1000) || 0;
  const err = g > o.freeG ? `Stok yang bebas hanya ${kg(o.freeG, 1)} kg.` : g > 0 && g < o.minOrderG ? `Pesanan paling sedikit ${kg(o.minOrderG, 0)} kg.` : null;
  const picks = [...new Set([o.minOrderG, 50_000, 100_000, 250_000].filter((x) => x >= o.minOrderG && x < o.freeG))].slice(0, 3);
  const save = async () => {
    setBusy(true);
    try {
      await api("/keranjang", { method: "PUT", json: { sellerId: o.sellerId, materialCode: o.materialCode, weightG: g } });
      toast(`${kg(g, 0)} kg ${m.short} masuk keranjang`, { href: "/beli/pesanan?tab=keranjang", link: "Buka" });
      router.refresh();
      onClose();
    } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  const back = `/pasar?jenis=${m.slug}`;
  return (
    <Sheet
      open onClose={onClose} title={m.name}
      footer={viewer.role === "beli" ? <Button size="l" className="flex-1" icon={ShoppingBag} busy={busy} disabled={!g || Boolean(err)} onClick={save}>Masukkan keranjang</Button> : viewer.role === "lain" ? <p className="flex-1 text-[15px] text-slate">Akun ini tidak bisa membeli. Masuk sebagai pengepul atau recycler untuk memesan.</p> : <><ButtonLink href={`/masuk?ke=${encodeURIComponent(back)}`} variant="garis" size="l" className="flex-1">Masuk</ButtonLink><ButtonLink href="/daftar" size="l" className="flex-1">Daftar untuk memesan</ButtonLink></>}
    >
      <div className="flex items-center gap-4 pb-5">
        <span className="h-20 w-24 shrink-0"><MaterialImage code={o.materialCode} sizes="96px" /></span>
        <div className="min-w-0"><p className="font-semibold">{o.sellerName}</p><p className="text-[15px] text-slate">{o.district}, stok {tonOrKg(o.freeG)}</p><TierTag tier={o.tier} cleanPct={o.cleanPct} className="mt-1.5" /></div>
      </div>
      <Field label="Berapa kilogram?" error={err}>{(p) => <Input {...p} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} unit="kg" className="num h-16 text-[26px] font-bold" />}</Field>
      <div className="flex flex-wrap gap-2 pt-3">
        {picks.map((x) => <button key={x} type="button" onClick={() => setV(String(x / 1000))} className="num h-10 rounded-full bg-mist px-4 text-[14.5px] font-semibold hover:bg-ghost">{kg(x, 0)} kg</button>)}
        <button type="button" onClick={() => setV(String(o.freeG / 1000))} className="h-10 rounded-full bg-mist px-4 text-[14.5px] font-semibold hover:bg-ghost">Semua stok</button>
      </div>
      <p className="num flex items-baseline justify-between pt-6"><span className="text-slate">{rupiah(o.priceRp)}/kg</span><b className="text-[24px] tracking-[-0.03em]">{rupiah(Math.round((g * o.priceRp) / 1000))}</b></p>
      <p className="pt-1 text-[14px] text-slate">Dibayar sesuai berat yang diterima, saat barang diambil.</p>
    </Sheet>
  );
}
