"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Boxes, Camera, ChevronRight, CircleCheck, CircleX, Hourglass, Play, Route, Scale, ScanLine, type LucideIcon } from "lucide-react";
import { Ago, Tag } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast, toastError } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import { TEST_LABEL } from "@/lib/labels";
import { testScore } from "@/lib/test-score";
import type { TestOverview } from "@/lib/testing";


const TESTS: Record<string, { icon: LucideIcon; text: string; auto: boolean }> = {
  NERACA_STOK: { icon: Boxes, text: "Stok selalu sama dengan masuk dikurangi keluar, dan tidak pernah minus", auto: true },
  SELISIH_RESI: { icon: ScanLine, text: "Selisih di luar batas wajar selalu ditandai", auto: true },
  REKOMENDASI: { icon: Route, text: "Rute rekomendasi tidak lebih mahal dari cara pilih terdekat", auto: true },
  KALIBRASI_TIMBANGAN: { icon: Scale, text: "Angka timbangan dibandingkan dengan beban acuan", auto: false },
  AKURASI_AI: { icon: Camera, text: "Penilaian AI dibandingkan dengan hasil pilah manual", auto: false },
};
export function TestState({ t }: { t: { state: string; passed: boolean | null } }) {
  return t.state === "BERJALAN" ? <Tag tone="kuning" icon={Hourglass}>Berjalan</Tag> : t.passed ? <Tag tone="hijau" icon={CircleCheck}>Lolos</Tag> : <Tag tone="merah" icon={CircleX}>Belum lolos</Tag>;
}

export function TestCenter({ runs, stations }: { runs: TestOverview[]; stations: { id: string; name: string; unit: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const [station, setStation] = useState("");
  const start = async (kind: string, stationId?: string) => {
    setBusy(kind);
    try {
      const r = await api<{ id: string; passed?: boolean | null }>("/uji", { method: "POST", json: { kind, stationId } });
      if (TESTS[kind].auto) { toast(r.passed ? `${TEST_LABEL[kind]}: lolos` : `${TEST_LABEL[kind]}: ada yang tidak lolos`, { href: `/admin/uji/${r.id}`, link: "Lihat hasil", ...(r.passed ? {} : { kind: "galat" as const }) }); router.refresh(); } else router.push(`/admin/uji/${r.id}`);
    } catch (e) { toastError(e); } finally { setBusy(null); }
  };
  return (
    <>
      <ul className="border-t border-line">
        {Object.entries(TESTS).map(([kind, t]) => {
          const last = runs.find((r) => r.kind === kind);
          return (
            <li key={kind} className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 border-b border-line py-5 md:grid-cols-[52px_minmax(0,1fr)_110px_150px]">
              <span className="grid size-13 place-items-center rounded-full bg-mint text-leaf"><t.icon className="size-6" aria-hidden /></span>
              <div className="min-w-0"><h2 className="text-[18px] font-semibold tracking-[-0.02em]">{TEST_LABEL[kind]}</h2><p className="text-[15px] leading-snug text-slate">{t.text}</p></div>
              <Link href={last ? `/admin/uji/${last.id}` : "#"} aria-disabled={!last} className={cn("flex min-h-11 flex-col justify-center max-md:col-start-2 md:items-end", !last && "pointer-events-none")}>
                {last ? <><b className={cn("num text-[22px] leading-none tracking-[-0.03em]", last.state === "SELESAI" && !last.passed && "text-red")}>{testScore(last)}</b><span className="pt-1 text-[14px] text-slate">{last.state === "BERJALAN" ? "berjalan" : <Ago at={last.endedAt ?? last.startedAt} />}</span></> : <span className="text-[14.5px] text-slate">Belum diuji</span>}
              </Link>
              <Button variant={last && t.auto ? "halus" : "utama"} icon={Play} className="max-md:col-start-2 max-md:justify-self-start" busy={busy === kind} disabled={Boolean(busy) && busy !== kind} onClick={() => (kind === "KALIBRASI_TIMBANGAN" ? setPick(true) : start(kind))}>{t.auto ? "Jalankan" : last?.state === "BERJALAN" ? "Lanjutkan" : "Mulai"}</Button>
            </li>
          );
        })}
      </ul>
      <Sheet open={pick} onClose={() => setPick(false)} title="Timbangan mana?" footer={<Button size="l" className="flex-1" busy={busy === "KALIBRASI_TIMBANGAN"} disabled={!station} onClick={() => start("KALIBRASI_TIMBANGAN", station)}>Mulai</Button>}>
        <p className="pb-5 text-slate">Siapkan minimal tiga beban yang beratnya sudah pasti, dari ringan sampai mendekati kapasitas.</p>
        <Field label="Timbangan">{(p) => <Select {...p} value={station} onChange={(e) => setStation(e.target.value)}><option value="">Pilih timbangan</option>{stations.map((s) => <option key={s.id} value={s.id}>{s.id} {s.name}, {s.unit}</option>)}</Select>}</Field>
      </Sheet>
    </>
  );
}


export function TestHistory({ runs }: { runs: TestOverview[] }) {
  const [n, setN] = useState(8);
  return (
    <>
      <ul className="border-t border-line">
        {runs.slice(0, n).map((r) => (
          <li key={r.id} className="border-b border-line"><Link href={`/admin/uji/${r.id}`} className="group -mx-3 grid grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-4 rounded-[20px] px-3 py-3 transition-colors hover:bg-mist md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_70px_130px_20px]"><span className="min-w-0"><span className="block truncate font-semibold">{TEST_LABEL[r.kind]}{r.station ? `, ${r.station}` : ""}</span><span className="block text-[14.5px] text-slate md:hidden"><Ago at={r.startedAt} /></span></span><span className="hidden text-[14.5px] text-slate md:block"><Ago at={r.startedAt} /></span><b className="num hidden text-right md:block">{testScore(r)}</b><span className="text-right"><TestState t={r} /></span><ChevronRight className="size-5 text-slate" aria-hidden /></Link></li>
        ))}
      </ul>
      {runs.length > n ? <Button variant="halus" className="mt-5" onClick={() => setN(n + 20)}>Tampilkan lagi ({runs.length - n})</Button> : null}
    </>
  );
}
