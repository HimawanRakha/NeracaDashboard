import Image from "next/image";
import { BadgeCheck, Camera, CircleAlert, CircleCheck, Droplets, Info, PencilLine, Scale, ShieldCheck, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { relative } from "@/lib/format";
import { GAMBAR } from "@/lib/gambar";
import { SOURCE_LABEL, TIER_LABEL } from "@/lib/labels";
import { material } from "@/lib/materials";

/** Gambar 3D material, tanpa bingkai. */
export function MaterialImage({ code, className, sizes = "200px", priority }: { code: string; className?: string; sizes?: string; priority?: boolean }) {
  const m = material(code);
  const g = GAMBAR[`material/${m.slug}` as keyof typeof GAMBAR];
  return <Image src={g.src} width={g.width} height={g.height} alt="" sizes={sizes} priority={priority} className={cn("h-full w-full object-contain", className)} />;
}

type Tone = "hijau" | "limau" | "abu" | "kuning" | "merah" | "biru" | "gelap";
const TONE: Record<Tone, string> = {
  hijau: "bg-mint text-leaf-deep", limau: "bg-lime-soft text-[#4d6400]", abu: "bg-mist text-slate", kuning: "bg-amber-soft text-amber", merah: "bg-red-soft text-red", biru: "bg-blue-soft text-blue", gelap: "bg-ink text-white",
};
export function Tag({ tone = "abu", icon: Icon, children, className, title }: { tone?: Tone; icon?: LucideIcon; children: React.ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold whitespace-nowrap", TONE[tone], className)}>
      {Icon ? <Icon className="size-3.5 shrink-0" aria-hidden /> : null}
      {children}
    </span>
  );
}

const TIER_TONE: Record<string, Tone> = { BERSIH: "hijau", CUKUP: "limau", CAMPUR: "kuning" };
export function TierTag({ tier, cleanPct, className }: { tier: string | null; cleanPct?: number | null; className?: string }) {
  if (!tier) return <Tag className={className}>Belum dinilai</Tag>;
  return <Tag tone={TIER_TONE[tier]} icon={Sparkles} className={className}>{TIER_LABEL[tier]}{cleanPct != null ? <span className="num font-bold">{cleanPct}%</span> : null}</Tag>;
}

/** Label asal berat: timbangan terhubung atau diketik. Selalu tampil di samping angka kilogram. */
export function SourceTag({ source, compact, className }: { source: string | null; compact?: boolean; className?: string }) {
  if (!source) return null;
  const scale = source === "TIMBANGAN";
  const Icon = scale ? Scale : PencilLine;
  if (compact) return <span title={SOURCE_LABEL[source]} className={cn("inline-grid size-6 place-items-center rounded-full", scale ? "bg-mint text-leaf" : "bg-mist text-slate", className)}><Icon className="size-3.5" aria-hidden /><span className="sr-only">{SOURCE_LABEL[source]}</span></span>;
  return <Tag tone={scale ? "hijau" : "abu"} icon={Icon} className={className}>{SOURCE_LABEL[source]}</Tag>;
}

export function MoistureTag({ pct, className }: { pct: number | null; className?: string }) {
  if (pct == null) return null;
  return <Tag tone="biru" icon={Droplets} className={className} title="Kadar air">{pct.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%</Tag>;
}

export function VerifiedMark({ verified, className }: { verified: boolean; className?: string }) {
  return verified ? <BadgeCheck className={cn("inline size-[1.1em] shrink-0 text-leaf", className)} aria-label="Terverifikasi" /> : null;
}

/** Cincin nilai keandalan 0–100. */
export function ScoreRing({ score, size = 44, className }: { score: number; size?: number; className?: string }) {
  const r = 15.5, len = 2 * Math.PI * r;
  const color = score >= 80 ? "var(--color-brand)" : score >= 60 ? "var(--color-lime-deep)" : "#d98a1f";
  return (
    <span role="img" aria-label={`Keandalan ${score} dari 100`} title={`Keandalan ${score} dari 100`} className={cn("relative inline-grid shrink-0 place-items-center", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden><circle cx="18" cy="18" r={r} fill="none" stroke="var(--color-ghost)" strokeWidth="3.2" /><circle cx="18" cy="18" r={r} fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeDasharray={`${(score / 100) * len} ${len}`} /></svg>
      <span className="num font-bold" style={{ fontSize: Math.max(12, size * 0.31) }}>{score}</span>
    </span>
  );
}

const NOTE: Record<"info" | "ok" | "awas" | "galat", [LucideIcon, string]> = { info: [Info, "bg-mist text-slate"], ok: [CircleCheck, "bg-mint text-leaf-deep"], awas: [TriangleAlert, "bg-amber-soft text-amber"], galat: [CircleAlert, "bg-red-soft text-red"] };
export function Note({ kind = "info", children, className, action }: { kind?: keyof typeof NOTE; children: React.ReactNode; className?: string; action?: React.ReactNode }) {
  const [Icon, cls] = NOTE[kind];
  return (
    <div role={kind === "galat" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-2xl px-4 py-3 text-[15px] leading-snug", cls, className)}>
      <Icon className="mt-0.5 size-4.5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}

export function Empty({ icon: Icon = Camera, title, as: H = "p", children, action, className }: { icon?: LucideIcon; title: string; as?: "p" | "h1" | "h2"; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-[28px] bg-mist px-6 py-12 text-center", className)}>
      <span className="grid size-14 place-items-center rounded-full bg-white text-leaf shadow-soft"><Icon className="size-6" aria-hidden /></span>
      <H className="judul-3">{title}</H>
      {children ? <p className="max-w-[44ch] text-slate">{children}</p> : null}
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}

export function SampleBadge({ className }: { className?: string }) {
  return <Tag icon={ShieldCheck} className={className} title="Lembaga, orang, dan angka di layar ini adalah contoh untuk demo">Data contoh</Tag>;
}

/** Batang porsi sederhana, contoh warna botol atau merek. */
export function Shares({ items, colors, className }: { items: { name: string; share: number }[]; colors?: string[]; className?: string }) {
  const palette = colors ?? ["#0f4d4c", "#04b46c", "#b5dc2f", "#8fb8ad", "#d5ded9"];
  if (!items.length) return null;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>{items.map((b, i) => <span key={b.name} style={{ width: `${b.share}%`, background: palette[i % palette.length] }} />)}</div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[14px] text-slate">{items.map((b, i) => <li key={b.name} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: palette[i % palette.length] }} aria-hidden />{b.name}<b className="num text-ink">{b.share}%</b></li>)}</ul>
    </div>
  );
}

/** "5 menit lalu". Teksnya boleh beda sedetik antara server dan peramban, jadi bedanya diabaikan saat halaman dihidupkan. */
export function Ago({ at, before = "" }: { at: Date | string | null | undefined; before?: string }) {
  return <time dateTime={at ? new Date(at).toISOString() : undefined} suppressHydrationWarning>{`${before}${relative(at)}`}</time>;
}
