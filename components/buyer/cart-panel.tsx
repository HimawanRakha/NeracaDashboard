"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, Route, Search, Send, ShoppingCart, Trash2 } from "lucide-react";
import { RouteMap } from "@/components/map/route-map";
import { Empty, MaterialImage, TierTag } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { kg, kmText, rupiah, tonOrKg } from "@/lib/format";
import { roadKm, type Point } from "@/lib/geo";
import { material } from "@/lib/materials";
import type { CartLine } from "@/lib/orders";
import { pickupRoute, transportRate, type RouteRules } from "@/lib/recommend";

const STEP = 10_000;
const problem = (l: CartLine, g: number) => (!l.freeG || !l.priceRp ? "Stok ini sudah habis" : g > l.freeG ? `Tersisa ${kg(l.freeG, 0)} kg` : g < Math.min(l.minOrderG, l.freeG) ? `Paling sedikit ${kg(l.minOrderG, 0)} kg` : null);

/** Isi keranjang per pemasok, dengan rute jemput dan perkiraan biaya yang ikut berubah. */
export function CartPanel({ lines, origin, rules }: { lines: CartLine[]; origin: Point; rules: RouteRules }) {
  const router = useRouter();
  const [edit, setEdit] = useState<Record<string, number>>({});
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  useEffect(() => { const t = timers.current; return () => Object.values(t).forEach(clearTimeout); }, []);

  const rows = useMemo(() => lines.filter((l) => !gone.has(l.id)).map((l) => ({ ...l, g: edit[l.id] ?? l.weightG })), [lines, edit, gone]);
  const groups = useMemo(() => {
    const m = new Map<string, typeof rows>();
    for (const r of rows) (m.get(r.sellerId) ?? m.set(r.sellerId, []).get(r.sellerId)!).push(r);
    return [...m.values()];
  }, [rows]);
  const sum = useMemo(() => {
    const route = pickupRoute(origin, groups.map((x) => x[0]), rules.roadFactor);
    const grams = rows.reduce((a, r) => a + r.g, 0), goods = rows.reduce((a, r) => a + Math.round((r.g * r.priceRp) / 1000), 0);
    const rate = transportRate(rules, grams), transport = Math.round(route.km * rate.rpPerKm) + groups.length * rules.stopRp, fee = Math.round((goods * rules.serviceFeeBp) / 10_000);
    return { route, grams, goods, rate, transport, fee, total: goods + transport + fee };
  }, [rows, groups, origin, rules]);

  const put = (l: CartLine, g: number) => api("/keranjang", { method: "PUT", json: { sellerId: l.sellerId, materialCode: l.materialCode, weightG: g } });
  const change = (l: CartLine, g: number) => {
    const next = Math.max(0, Math.min(50_000_000, g));
    setEdit((e) => ({ ...e, [l.id]: next }));
    clearTimeout(timers.current[l.id]);
    if (next > 0 && !problem(l, next)) timers.current[l.id] = setTimeout(() => { put(l, next).then(() => router.refresh()).catch(toastError); }, 600);
  };
  const remove = async (l: CartLine) => {
    clearTimeout(timers.current[l.id]);
    setGone((s) => new Set(s).add(l.id));
    try { await put(l, 0); router.refresh(); } catch (e) { toastError(e); setGone((s) => { const n = new Set(s); n.delete(l.id); return n; }); }
  };
  const order = async () => {
    setBusy(true);
    Object.values(timers.current).forEach(clearTimeout);
    try {
      const r = await api<unknown[]>("/pesanan", { method: "POST", json: { lines: rows.map((l) => ({ sellerId: l.sellerId, materialCode: l.materialCode, weightG: l.g })), note: note.trim() || null } });
      toast(`${r.length} pesanan terkirim ke pemasok`);
      router.push("/beli/pesanan?tab=jalan");
      router.refresh();
    } catch (e) { toastError(e); router.refresh(); } finally { setBusy(false); }
  };

  if (!rows.length) return <Empty icon={ShoppingCart} title="Keranjang masih kosong" action={<div className="flex flex-wrap justify-center gap-2.5"><ButtonLink href="/beli" icon={Search}>Cari stok</ButtonLink><ButtonLink href="/beli/rekomendasi" variant="putih" icon={Route}>Minta rekomendasi</ButtonLink></div>} />;
  const bad = rows.some((l) => problem(l, l.g));
  const stops = sum.route.order.map((i) => groups[i][0]);
  return (
    <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <ul>
        {groups.map((g) => (
          <li key={g[0].sellerId} className="border-b border-line py-6 first:pt-1 last:border-0">
            <p className="flex items-baseline justify-between gap-4"><Link href={`/pemasok/${g[0].sellerCode}`} className="truncate text-[18px] font-semibold tracking-[-0.02em] hover:text-leaf">{g[0].sellerName}</Link><span className="num shrink-0 text-[14.5px] text-slate">{g[0].district}, {kmText(roadKm(origin, g[0], rules.roadFactor))}</span></p>
            <ul>
              {g.map((l) => {
                const m = material(l.materialCode), err = problem(l, l.g);
                return (
                  <li key={l.id} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 pt-4 sm:grid-cols-[84px_minmax(0,1fr)_auto_110px_44px]">
                    <span className="h-16"><MaterialImage code={l.materialCode} sizes="96px" /></span>
                    <span className="min-w-0"><span className="block font-semibold">{m.short}</span><span className="num block text-[14.5px] text-slate">{rupiah(l.priceRp)}/kg</span><TierTag tier={l.tier} className="mt-1 max-sm:hidden" /></span>
                    <span className="max-sm:col-span-2 max-sm:row-start-2">
                      <span className={cn("inline-flex items-center rounded-full bg-mist p-1 ring-2 ring-inset", err ? "ring-red" : "ring-transparent focus-within:ring-leaf")}>
                        <button type="button" onClick={() => change(l, Math.max(STEP, l.g - STEP))} disabled={l.g <= STEP} aria-label={`Kurangi ${m.short}`} className="grid size-10 place-items-center rounded-full bg-white shadow-soft disabled:opacity-40"><Minus className="size-4" aria-hidden /></button>
                        <input inputMode="numeric" aria-label={`Berat ${m.short} dari ${l.sellerName} dalam kilogram`} aria-invalid={err ? true : undefined} value={l.g ? Math.round(l.g / 1000) : ""} onChange={(e) => change(l, (Number(e.target.value.replace(/\D/g, "")) || 0) * 1000)} className="num h-10 w-15 bg-transparent text-right text-[17px] font-bold outline-none" />
                        <span className="pr-2 pl-1 text-[14.5px] text-slate">kg</span>
                        <button type="button" onClick={() => change(l, Math.min(l.freeG, l.g + STEP))} disabled={l.g >= l.freeG} aria-label={`Tambah ${m.short}`} className="grid size-10 place-items-center rounded-full bg-white shadow-soft disabled:opacity-40"><Plus className="size-4" aria-hidden /></button>
                      </span>
                      {err ? <span role="alert" className="num block pt-1.5 text-[14px] font-medium text-red">{err}</span> : null}
                    </span>
                    <b className="num text-right text-[17px] max-sm:col-start-3 max-sm:row-start-1">{rupiah(Math.round((l.g * l.priceRp) / 1000))}</b>
                    <button type="button" onClick={() => remove(l)} aria-label={`Hapus ${m.short} dari ${l.sellerName}`} className="grid size-11 place-items-center rounded-full text-slate hover:bg-red-soft hover:text-red max-sm:col-start-3 max-sm:row-start-2 max-sm:justify-self-end"><Trash2 className="size-4.5" aria-hidden /></button>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>

      <div className="rounded-[28px] bg-white p-5 shadow-lift sm:p-6 lg:sticky lg:top-8">
        <RouteMap origin={{ id: "asal", label: "Gudang Anda", ...origin }} stops={stops.map((s) => ({ id: s.sellerId, label: s.sellerName, lat: s.lat, lng: s.lng }))} />
        <dl className="num flex flex-col gap-2 pt-4 text-[15.5px]">
          {([[`Barang ${tonOrKg(sum.grams)}`, sum.goods], [`${sum.rate.label} ${kmText(sum.route.km)}, ${groups.length} singgah`, sum.transport], ["Biaya layanan", sum.fee]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="text-slate">{k}</dt><dd className="font-semibold">{rupiah(v)}</dd></div>)}
          <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-line pt-4"><dt className="font-semibold">Perkiraan total</dt><dd className="text-[28px] leading-none font-bold tracking-[-0.045em]">{rupiah(sum.total)}</dd></div>
        </dl>
        <Field label="Pesan untuk pemasok" optional className="pt-5">{(p) => <Input {...p} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Bisa diambil besok pagi?" />}</Field>
        <Button size="l" className="mt-4 w-full" icon={Send} busy={busy} disabled={bad} onClick={order}>{groups.length > 1 ? `Kirim ${groups.length} pesanan` : "Kirim pesanan"}</Button>
        <p className="pt-3 text-center text-[14px] text-slate">Dibayar sesuai berat yang diterima</p>
      </div>
    </div>
  );
}
