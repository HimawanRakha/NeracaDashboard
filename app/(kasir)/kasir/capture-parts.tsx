"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Smartphone, TriangleAlert } from "lucide-react";
import type { CaptureShot } from "@/lib/capture";
import { parseLabel, type Aggregate } from "@/lib/capture-votes";
import { material } from "@/lib/market/catalog";
import { cn } from "@/lib/cn";

export type Step = "timbang" | "foto" | "periksa" | "selesai";

const STEPS: { key: Exclude<Step, "selesai">; label: string }[] = [
  { key: "timbang", label: "Timbang" },
  { key: "foto", label: "Foto & aduk" },
  { key: "periksa", label: "Periksa & simpan" },
];

export function StepRail({ step }: { step: Step }) {
  const at = step === "selesai" ? 3 : STEPS.findIndex((s) => s.key === step);
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Langkah timbang">
      {STEPS.map((s, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <li
            key={s.key}
            aria-current={now ? "step" : undefined}
            className={cn("flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-[14px]", now ? "bg-forest font-medium text-paper" : done ? "bg-mint text-ink" : "bg-concrete text-graphite")}
          >
            <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold", now ? "bg-lime text-forest" : done ? "bg-leaf text-paper" : "bg-concrete-2")}>
              {done ? <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className="truncate">{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** Status HP kamera dan QR untuk menyambungkannya. */
export function CameraCard({ stationId, online }: { stationId: string | null; online: boolean }) {
  const [qr, setQr] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [localhost, setLocalhost] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!stationId) return;
    const u = `${window.location.origin}/kamera?station=${encodeURIComponent(stationId)}`;
    setUrl(u);
    setLocalhost(["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname));
    QRCode.toDataURL(u, { margin: 1, width: 360, color: { dark: "#0c342c", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null));
  }, [stationId]);

  if (online && !open) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-3xl bg-mint px-4 py-3 text-[14px]">
        <span className="flex items-center gap-2.5">
          <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-leaf" />
          <span>
            <span className="font-medium">Kamera HP terhubung</span> · {stationId}
          </span>
        </span>
        <button type="button" onClick={() => setOpen(true)} className="cursor-pointer text-[13px] underline underline-offset-2">
          Ganti HP
        </button>
      </div>
    );
  }
  return (
    <div className="flex gap-4 rounded-3xl bg-concrete p-4">
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt="QR untuk membuka kamera di HP" className="h-32 w-32 shrink-0 rounded-xl bg-paper p-1" />
      ) : (
        <span className="h-32 w-32 shrink-0 rounded-xl bg-paper" />
      )}
      <div className="flex min-w-0 flex-col gap-1.5 text-[14px]">
        <p className="flex items-center gap-2 font-medium">
          <Smartphone aria-hidden="true" className="h-4 w-4" /> {online ? "Pindai dengan HP pengganti" : "Sambungkan HP sebagai kamera"}
        </p>
        <p className="text-[13px] text-graphite">Pindai QR ini dengan HP yang akan dipasang di dudukan, lalu tekan &quot;Kamera siap&quot;.</p>
        {localhost ? (
          <p className="flex items-start gap-1.5 text-[12px] text-warn">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Kasir dibuka lewat localhost, jadi HP tidak bisa membuka alamat ini. Buka kasir lewat alamat IP komputer (https).
          </p>
        ) : (
          <p className="truncate text-[12px] text-graphite">{url}</p>
        )}
        {online ? (
          <button type="button" onClick={() => setOpen(false)} className="mt-auto cursor-pointer self-start text-[13px] underline underline-offset-2">
            Tutup
          </button>
        ) : (
          <p className="mt-auto text-[12px] text-graphite">Tanpa HP? Foto bisa diunggah dari perangkat ini.</p>
        )}
      </div>
    </div>
  );
}

export function shotVote(s: CaptureShot) {
  const top = s.cvTop?.[0];
  if (!top) return null;
  const { category, grade } = parseLabel(top.label);
  return { category, grade, p: top.p };
}

/** Deretan slot foto: terisi, sedang ditunggu, kosong. */
export function ShotStrip({
  shots,
  target,
  waiting,
  selected,
  onSelect,
  agreeWith,
}: {
  shots: CaptureShot[];
  target: number;
  waiting?: boolean;
  selected?: number;
  onSelect?: (i: number) => void;
  agreeWith?: string | null;
}) {
  const slots = Math.max(target, shots.length);
  return (
    <div className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${Math.min(slots, 7)}, minmax(0, 1fr))` }}>
      {Array.from({ length: slots }, (_, i) => {
        const s = shots[i];
        if (!s) {
          const current = i === shots.length && waiting;
          return (
            <div key={i} className="flex flex-col gap-1.5">
              <div className={cn("flex aspect-[4/3] items-center justify-center rounded-xl border-2 border-dashed text-[15px]", current ? "border-[#d97706] bg-warn-bg text-warn" : "border-line text-graphite")}>{i + 1}</div>
              <span className={cn("text-[12px]", current ? "text-warn" : "text-graphite")}>{current ? "Menunggu" : "—"}</span>
            </div>
          );
        }
        const v = shotVote(s);
        const off = Boolean(agreeWith && v && v.category !== agreeWith);
        const Tag = onSelect ? "button" : "div";
        return (
          <div key={s.id} className="flex min-w-0 flex-col gap-1.5">
            <Tag
              {...(onSelect ? { type: "button" as const, onClick: () => onSelect(i), "aria-pressed": selected === i, "aria-label": `Lihat foto ${i + 1}` } : {})}
              className={cn("relative block aspect-[4/3] overflow-hidden rounded-xl", onSelect && "cursor-pointer", selected === i && "outline-3 outline-offset-2 outline-leaf")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.url} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
              <span className="absolute top-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-leaf">
                <Check aria-hidden="true" className="h-3 w-3 text-paper" strokeWidth={3.5} />
              </span>
            </Tag>
            <span className={cn("truncate text-[12px] leading-tight", off ? "text-warn" : "")}>
              {v ? (
                <>
                  <span className="font-medium">{material(v.category).short}</span>
                  {v.grade ? ` · ${v.grade}` : ""} <span className={off ? "" : "text-graphite"}>{Math.round(v.p * 100)}%</span>
                </>
              ) : (
                <span className="text-graphite">Foto {i + 1}</span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Ringkasan suara kamera untuk layar periksa. */
export function VoteSummary({ agg }: { agg: Aggregate }) {
  if (agg.verdict === "TANPA_MODEL") {
    return (
      <div className="rounded-3xl bg-mint p-4 text-[14px]">
        <p className="font-medium">Kamera belum menebak jenis</p>
        <p className="mt-1 text-graphite">Model kamera belum terpasang. Pilih jenis dan grade sendiri; {agg.n} foto ini tetap disimpan sebagai data latih.</p>
      </div>
    );
  }
  const others = agg.categories
    .map((c) => `${c.votes} foto bilang ${material(c.code).short.toLowerCase()}`)
    .join(", ");
  if (agg.verdict === "RAGU") {
    return (
      <div className="rounded-3xl bg-warn-bg p-4 text-[14px] text-warn">
        <p className="flex items-center gap-2 font-medium">
          <TriangleAlert aria-hidden="true" className="h-4 w-4" /> Kamera ragu, pilih jenis yang benar
        </p>
        <p className="mt-1">{others}. Pilihanmu disimpan sebagai koreksi.</p>
      </div>
    );
  }
  const c = agg.category!;
  return (
    <div className="flex flex-col gap-3 rounded-3xl bg-paper p-4 ring-1 ring-line">
      <Bar label={`Jenis: ${c.votes} dari ${agg.withCv} foto sepakat`} value={c.share} />
      {agg.grade ? <Bar label={`Grade: ${agg.grade.votes} dari ${agg.grades.reduce((s, g) => s + g.votes, 0)} foto bilang ${agg.grade.code}`} value={agg.grade.share} /> : null}
      <p className="text-[12px] text-graphite">Rata-rata keyakinan {Math.round(c.meanP * 100)}%.{agg.grade ? "" : " Kamera belum menilai grade; pilih sendiri."}</p>
    </div>
  );
}

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between text-[14px]">
        <span>{label}</span>
        <span className="num font-semibold">{Math.round(value * 100)}%</span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-concrete-2">
        <div className="h-full rounded-full bg-leaf" style={{ width: `${Math.round(value * 100)}%` }} />
      </div>
    </div>
  );
}
