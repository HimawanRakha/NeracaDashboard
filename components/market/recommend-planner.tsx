"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, ExternalLink, LocateFixed, MapPin, Route, ShieldCheck, Truck, Wallet } from "lucide-react";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { kmText, rupiah, tonOrKg } from "@/lib/format";
import { district as findDistrict, DISTRICTS, type Point } from "@/lib/geo";
import { material, type MaterialCode } from "@/lib/materials";
import { STRATEGY_LABEL } from "@/lib/labels";
import type { RecommendResult } from "@/lib/plans";
import type { Strategy } from "@/lib/recommend";
import { RouteMap } from "@/components/map/route-map";
import { MaterialPicker } from "@/components/site/material-picker";
import { Empty, Note, ScoreRing, TierTag } from "@/components/ui/bits";
import { Button, ButtonLink } from "@/components/ui/button";
import { Segments, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";
import type { Viewer } from "./add-to-cart";

const ICON: Record<Strategy, typeof Wallet> = { TERMURAH: Wallet, TERDEKAT: MapPin, TERPERCAYA: ShieldCheck };
const KGS = [100, 300, 500, 1000, 3000];

export type PlannerStart = { code?: MaterialCode; kg?: number; district?: string; tier?: string };

/** Rekomendasi pemasok: tulis kebutuhan, dapat gabungan pemasok, rute, dan total biayanya. */
export function RecommendPlanner({ viewer, start, initial }: { viewer: Viewer; start?: PlannerStart; initial?: RecommendResult | null }) {
  const router = useRouter();
  const [code, setCode] = useState<MaterialCode>(start?.code ?? "PET_BENING");
  const [kgs, setKgs] = useState(start?.kg ?? 500);
  const [area, setArea] = useState(start?.district ?? (viewer.lat != null ? "saya" : "Pakal"));
  const [gps, setGps] = useState<Point | null>(null);
  const [tier, setTier] = useState<"" | "CUKUP" | "BERSIH">(start?.tier === "BERSIH" || start?.tier === "CUKUP" ? start.tier : "");
  const [pre, setPre] = useState(false);
  const [res, setRes] = useState<RecommendResult | null>(initial ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(!initial);
  const [pick, setPick] = useState<Strategy>("TERMURAH");
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const first = useRef(Boolean(initial));

  const origin: Point = useMemo(() => (area === "gps" && gps ? gps : area === "saya" && viewer.lat != null ? { lat: viewer.lat, lng: viewer.lng! } : (findDistrict(area) ?? findDistrict("Pakal")!)), [area, gps, viewer.lat, viewer.lng]);
  const place = area === "saya" ? "Gudang Anda" : area === "gps" ? "Lokasi Anda" : `Gudang di ${area}`;
  const query = `materialCode=${code}&needG=${kgs * 1000}&lat=${origin.lat.toFixed(5)}&lng=${origin.lng.toFixed(5)}${tier ? `&minTier=${tier}` : ""}${pre ? "&preorder=1" : ""}`;

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (kgs < 10 || kgs > 20000) return;
    let alive = true;
    setLoading(true);
    const t = setTimeout(() => {
      api<RecommendResult>(`/rekomendasi?${query}`).then((r) => { if (alive) { setRes(r); setErr(null); } }).catch((e: ApiError) => alive && setErr(e.message)).finally(() => alive && setLoading(false));
    }, 260);
    return () => { alive = false; clearTimeout(t); };
  }, [query, kgs]);

  const plan = res?.plans.find((p) => p.strategy === pick) ?? res?.plans[0] ?? null;
  const sup = res?.suppliers ?? {};
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => { setGps({ lat: p.coords.latitude, lng: p.coords.longitude }); setArea("gps"); }, () => toast("Lokasi tidak bisa dibaca. Pilih kecamatan saja.", { kind: "galat" }), { enableHighAccuracy: true, timeout: 8000 });
  const maps = plan ? `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${origin.lat},${origin.lng}&destination=${origin.lat},${origin.lng}&waypoints=${plan.stops.map((s) => `${sup[s.id].lat},${sup[s.id].lng}`).join("%7C")}` : "";
  const back = `/beli/rekomendasi?jenis=${material(code).slug}&kg=${kgs}${tier ? `&mutu=${tier}` : ""}`;

  const order = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const r = await api<{ code: string; orders: unknown[] }>("/rekomendasi/pesan", { method: "POST", json: { materialCode: code, needG: kgs * 1000, lat: origin.lat, lng: origin.lng, minTier: tier || null, preorder: pre, strategy: plan.strategy, totalRp: plan.totalRp } });
      toast(`${r.orders.length} pesanan terkirim ke pemasok`);
      router.push("/beli/pesanan?tab=jalan");
      router.refresh();
    } catch (e) {
      toastError(e);
      if ((e as ApiError).code === "STOK_BERUBAH") api<RecommendResult>(`/rekomendasi?${query}`).then(setRes).catch(() => {});
      setAsk(false);
    } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-12">
      <div className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-[96px] lg:self-start">
        <MaterialPicker value={code} onChange={setCode} name="rek-jenis" className="[&_div]:sm:grid-cols-3" />
        <div>
          <label htmlFor="rek-kg" className="text-[14.5px] font-semibold">Butuh berapa kilo?</label>
          <div className="relative pt-1.5">
            <input id="rek-kg" inputMode="numeric" value={kgs || ""} onChange={(e) => setKgs(Math.min(20000, Number(e.target.value.replace(/\D/g, "")) || 0))} aria-describedby="rek-kg-k" className="num h-16 w-full rounded-2xl bg-mist px-4 pr-14 text-[28px] font-bold tracking-[-0.03em] outline-none focus:bg-white focus:ring-2 focus:ring-leaf" />
            <span className="absolute right-4 bottom-5 font-semibold text-slate">kg</span>
          </div>
          <div id="rek-kg-k" className="flex flex-wrap gap-1.5 pt-2">{KGS.map((k) => <button key={k} type="button" aria-pressed={kgs === k} onClick={() => setKgs(k)} className="num h-9 rounded-full bg-mist px-3 text-[14px] font-semibold hover:bg-ghost aria-pressed:bg-ink aria-pressed:text-white">{k >= 1000 ? `${k / 1000} ton` : `${k} kg`}</button>)}</div>
        </div>
        <div>
          <label htmlFor="rek-area" className="text-[14.5px] font-semibold">Dikirim ke mana?</label>
          <div className="flex gap-2 pt-1.5">
            <span className="min-w-0 flex-1"><Select id="rek-area" value={area} onChange={(e) => setArea(e.target.value)}>{viewer.lat != null ? <option value="saya">Gudang saya</option> : null}{gps ? <option value="gps">Lokasi saya sekarang</option> : null}{DISTRICTS.map((d) => <option key={d.name}>{d.name}</option>)}</Select></span>
            <button type="button" onClick={locate} aria-label="Pakai lokasi saya" title="Pakai lokasi saya" className="grid size-13 shrink-0 place-items-center rounded-2xl bg-mist hover:bg-ghost"><LocateFixed className="size-5" aria-hidden /></button>
          </div>
        </div>
        <Segments label="Mutu paling rendah" value={tier} onChange={setTier} options={[{ value: "", label: "Semua mutu" }, { value: "CUKUP", label: "Cukup bersih" }, { value: "BERSIH", label: "Bersih" }]} />
      </div>

      <div className={cn("min-w-0 transition-opacity duration-300", loading && "opacity-50")} aria-busy={loading}>
        {err ? <Note kind="galat">{err}</Note> : !plan ? (loading ? <div className="h-[480px] animate-pulse rounded-[28px] bg-mist" /> : <Empty icon={Route} title="Belum ada pemasok yang cocok">Coba turunkan mutunya atau ganti jenisnya.</Empty>) : (
          <>
            <fieldset>
              <legend className="sr-only">Pilih cara menyusun rute</legend>
              <div className="grid grid-cols-3 gap-2">
                {res!.plans.map((p) => {
                  const Icon = ICON[p.strategy];
                  return (
                    <label key={p.strategy} className={cn("flex min-w-0 flex-col gap-1 rounded-[22px] p-3 transition-colors sm:p-4 has-focus-visible:outline-3 has-focus-visible:outline-brand/50", plan.strategy === p.strategy ? "bg-ink text-white" : "bg-mist hover:bg-ghost")}>
                      <input type="radio" name="strategi" className="sr-only" checked={plan.strategy === p.strategy} onChange={() => setPick(p.strategy)} />
                      <span className="flex items-center gap-1.5 text-[13.5px] font-medium opacity-80 sm:text-[14.5px]"><Icon className="size-4 shrink-0 max-sm:hidden" aria-hidden /><span className="truncate">{STRATEGY_LABEL[p.strategy].replace("Paling t", "T")}</span></span>
                      <span className="num text-[15px] font-bold tracking-[-0.03em] sm:text-[21px]">{rupiah(p.totalRp)}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <RouteMap className="py-4" animateKey={`${plan.strategy}|${plan.stops.map((s) => s.id).join()}`} origin={{ id: "asal", label: place, ...origin }} stops={plan.stops.map((s) => ({ id: s.id, label: sup[s.id].name, lat: sup[s.id].lat, lng: sup[s.id].lng }))} others={res!.others.map((o) => ({ id: o.id, label: o.name, lat: o.lat, lng: o.lng }))} />

            {!plan.complete ? <Note kind="awas" className="mb-4" action={res!.canPreorder ? <Button size="s" variant="gelap" icon={CalendarClock} onClick={() => setPre(true)}>Pesan di muka</Button> : null}>Stok yang cocok baru {tonOrKg(plan.coveredG)} dari {tonOrKg(kgs * 1000)}.{res!.canPreorder ? " Sisanya diperkirakan masuk dalam 14 hari." : ""}</Note> : null}
            {pre ? <Note className="mb-4" action={<Button size="s" variant="putih" onClick={() => setPre(false)}>Hanya stok yang ada</Button>}>Memakai perkiraan stok masuk 14 hari ke depan.</Note> : null}

            <ol className="flex flex-col">
              {plan.stops.map((s) => (
                <li key={s.id} className="flex items-center gap-3 border-b border-line py-3 sm:gap-4">
                  <span className="num grid size-9 shrink-0 place-items-center rounded-full bg-leaf font-bold text-white">{s.seq}</span>
                  <div className="min-w-0 flex-1">
                    <a href={`/pemasok/${sup[s.id].code}`} className="block truncate font-semibold hover:text-leaf">{sup[s.id].name}</a>
                    <p className="truncate text-[14px] text-slate">{sup[s.id].district}, {kmText(s.legKm)}<span className="max-sm:hidden"> dari titik sebelumnya</span>{s.waitDays ? `, siap ±${s.waitDays} hari lagi` : ""}</p>
                  </div>
                  <TierTag tier={sup[s.id].tier} cleanPct={sup[s.id].cleanPct} className="hidden md:inline-flex" />
                  <ScoreRing score={sup[s.id].reliability} size={38} className="hidden sm:inline-grid" />
                  <p className="num w-[92px] shrink-0 text-right"><b className="block text-[17px]">{tonOrKg(s.weightG)}</b><span className="text-[13.5px] text-slate">{rupiah(sup[s.id].priceRp)}/kg</span></p>
                </li>
              ))}
            </ol>

            <dl className="num grid gap-x-10 pt-5 sm:grid-cols-2">
              {([["Harga barang", rupiah(plan.goodsRp)], [`${plan.vehicle} ${kmText(plan.distanceKm)}, ${plan.stops.length} singgah`, rupiah(plan.transportRp)], ["Biaya layanan 1%", rupiah(plan.feeRp)], ["Rata-rata sampai gudang", `${rupiah(plan.perKgRp)}/kg`]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-1.5 text-[15.5px]"><dt className="text-slate">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
            </dl>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-5 rounded-[28px] bg-lime-soft p-5 sm:p-6">
              <div>
                <p className="text-[14.5px] text-slate">Total {tonOrKg(plan.coveredG)} sampai gudang</p>
                <p className="num text-[32px] leading-tight font-bold tracking-[-0.045em] text-pine">{rupiah(plan.totalRp)}</p>
                {pick === "TERMURAH" && res!.manualRp && res!.manualRp > plan.totalRp ? <p className="num text-[14.5px] font-semibold text-leaf-deep">Hemat {rupiah(res!.manualRp - plan.totalRp)} dibanding mendatangi yang terdekat dulu</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <ButtonLink href={maps} target="_blank" rel="noreferrer" variant="putih" size="l" icon={ExternalLink}>Petunjuk jalan</ButtonLink>
                {viewer.role === "beli" ? <Button size="l" icon={Truck} onClick={() => setAsk(true)}>Pesan rute ini</Button> : viewer.role === null ? <ButtonLink href={`/masuk?ke=${encodeURIComponent(back)}`} size="l" arrow>Masuk untuk memesan</ButtonLink> : null}
              </div>
            </div>
          </>
        )}
      </div>

      <Sheet open={ask && Boolean(plan)} onClose={() => setAsk(false)} title={`Pesan ke ${plan?.stops.length ?? 0} pemasok?`} footer={<><Button variant="garis" size="l" className="flex-1" onClick={() => setAsk(false)}>Belum</Button><Button size="l" className="flex-1" busy={busy} onClick={order}>Pesan</Button></>}>
        <ul className="flex flex-col">{plan?.stops.map((s) => <li key={s.id} className="flex justify-between gap-4 border-b border-line py-2.5"><span className="truncate">{sup[s.id]?.name}</span><b className="num shrink-0">{tonOrKg(s.weightG)}</b></li>)}</ul>
        <p className="num flex justify-between pt-4 text-[18px]"><span>Perkiraan total</span><b>{rupiah(plan?.totalRp ?? 0)}</b></p>
        <p className="pt-2 text-[14.5px] text-slate">Tiap pemasok menyetujui pesanannya sendiri. Barang dibayar sesuai berat yang diterima.</p>
      </Sheet>
    </div>
  );
}
