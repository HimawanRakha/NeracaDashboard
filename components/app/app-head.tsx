import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/cn";

/** Kepala halaman aplikasi: judul, satu baris keterangan, dan tindakan di kanan. */
export function AppHead({ title, children, action, back, className }: { title: string; children?: React.ReactNode; action?: React.ReactNode; back?: { href: string; label: string }; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-7", className)}>
      <div className="min-w-0">
        {back ? <Link href={back.href} className="-ml-1.5 inline-flex min-h-10 items-center gap-1 text-[15px] font-medium text-slate hover:text-ink"><ChevronLeft className="size-4.5" aria-hidden />{back.label}</Link> : null}
        <h1 className="text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.12] font-semibold tracking-[-0.04em] text-pine">{title}</h1>
        {children ? <div className="pt-1.5 text-[16px] text-slate">{children}</div> : null}
      </div>
      {action ? <div className="tanpa-cetak flex flex-wrap gap-2.5">{action}</div> : null}
    </div>
  );
}

/** Angka utama dengan label di bawahnya. */
export function Figure({ value, label, sub, className }: { value: React.ReactNode; label: string; sub?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col-reverse justify-end", className)}>
      {sub ? <dd className="pt-1 text-[14px] text-slate">{sub}</dd> : null}
      <dt className="text-[14.5px] text-slate">{label}</dt>
      <dd className="num text-[clamp(1.55rem,2.5vw,2.1rem)] leading-tight font-bold tracking-[-0.045em]">{value}</dd>
    </div>
  );
}

export function Section({ title, action, children, className, id }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section className={cn("pt-12 first:pt-0", className)} aria-labelledby={id}>
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4"><h2 id={id} className="judul-3">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
