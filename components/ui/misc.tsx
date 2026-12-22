import { AlertTriangle, Info, XCircle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/cn";

/** Kepala halaman bergaya ROBRIES: judul kapital di kiri, aksi pil di kanan. */
export function PageHeader({ title, lede, actions, className }: { title: string; lede?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("flex flex-col gap-6 pt-10 pb-8 md:flex-row md:items-end md:justify-between md:pt-14", className)}>
      <div className="flex flex-col gap-3">
        <h1 className="h-brand">{title}</h1>
        {lede ? <p className="lede">{lede}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-3 no-print">{actions}</div> : null}
    </header>
  );
}

type Tone = "info" | "warn" | "bad" | "ok";
const TONE: Record<Tone, { cls: string; Icon: typeof Info }> = {
  info: { cls: "bg-concrete text-ink", Icon: Info },
  warn: { cls: "bg-warn-bg text-warn", Icon: AlertTriangle },
  bad: { cls: "bg-bad-bg text-bad", Icon: XCircle },
  ok: { cls: "bg-ok-bg text-ok", Icon: CheckCircle2 },
};

/** Pesan sebaris: apa yang terjadi dan langkah perbaikannya. */
export function Notice({ tone = "info", title, children, className, action }: { tone?: Tone; title?: string; children?: React.ReactNode; className?: string; action?: React.ReactNode }) {
  const t = TONE[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={cn("flex gap-3 rounded-2xl px-4 py-3.5 text-[15px]", t.cls, className)}>
      <t.Icon aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="leading-relaxed">{children}</div> : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-concrete px-6 py-8">
      <p className="text-lg font-semibold">{title}</p>
      {children ? <div className="max-w-prose text-graphite">{children}</div> : null}
      {action}
    </div>
  );
}

/** Pasangan angka + keterangan untuk lembar paspor (bukan kartu statistik). */
export function Fact({ label, value, sub, className }: { label: string; value: React.ReactNode; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <dt className="text-[13px] text-graphite">{label}</dt>
      <dd className="num text-[17px] font-medium">{value}</dd>
      {sub ? <dd className="text-[13px] text-graphite">{sub}</dd> : null}
    </div>
  );
}

export function Section({ title, description, actions, children, className, id }: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cn("flex flex-col gap-4 border-t border-line pt-6 pb-10", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="h-section">{title}</h2>
          {description ? <p className="max-w-[70ch] text-[15px] text-graphite">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2 no-print">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
