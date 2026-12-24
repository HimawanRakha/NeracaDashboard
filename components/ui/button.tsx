import Link from "next/link";
import { ArrowRight, LoaderCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "utama" | "putih" | "gelap" | "garis" | "halus" | "bahaya";
type Size = "s" | "m" | "l";

const BASE = "group/btn inline-flex shrink-0 items-center justify-center gap-2.5 rounded-full font-semibold whitespace-nowrap transition-[background-color,color,box-shadow,transform] duration-200 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45";
const VARIANT: Record<Variant, string> = {
  utama: "bg-leaf text-white hover:bg-leaf-deep",
  putih: "bg-white text-ink shadow-soft hover:shadow-lift",
  gelap: "bg-ink text-white hover:bg-pine-deep",
  garis: "bg-white text-ink ring-1 ring-inset ring-line-strong hover:ring-ink",
  halus: "bg-mist text-ink hover:bg-ghost",
  bahaya: "bg-red-soft text-red hover:bg-red hover:text-white",
};
const SIZE: Record<Size, string> = { s: "h-10 px-4 text-[14px]", m: "h-12 px-5 text-[15px]", l: "h-14 px-7 text-[16px]" };
const DOT: Record<Variant, string> = { utama: "bg-white/20 text-white", putih: "bg-ink text-white", gelap: "bg-white/15 text-white", garis: "bg-ink text-white", halus: "bg-white text-ink", bahaya: "bg-white text-red" };
const DOT_SIZE: Record<Size, string> = { s: "-mr-2 size-6", m: "-mr-2.5 size-7.5", l: "-mr-4 size-9" };

type Common = { variant?: Variant; size?: Size; icon?: LucideIcon; /** Ikon panah bundar di ujung, ciri tombol ajakan. */ arrow?: boolean; busy?: boolean; className?: string; children?: React.ReactNode };

function Inner({ variant = "utama", size = "m", icon: Icon, arrow, busy, children }: Common) {
  return (
    <>
      {busy ? <LoaderCircle className="size-[1.15em] animate-spin" aria-hidden /> : Icon ? <Icon className="size-[1.2em]" aria-hidden /> : null}
      {children}
      {arrow ? (
        <span className={cn("grid place-items-center rounded-full transition-transform duration-300 group-hover/btn:translate-x-0.5", DOT[variant], DOT_SIZE[size])}>
          <ArrowRight className="size-[1.05em]" aria-hidden />
        </span>
      ) : null}
    </>
  );
}

export function Button({ variant = "utama", size = "m", icon, arrow, busy, className, children, type = "button", disabled, ...rest }: Common & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} disabled={disabled || busy} aria-busy={busy || undefined} className={cn(BASE, VARIANT[variant], SIZE[size], className)} {...rest}>
      <Inner {...{ variant, size, icon, arrow, busy }}>{children}</Inner>
    </button>
  );
}

export function ButtonLink({ variant = "utama", size = "m", icon, arrow, className, children, href, download, ...rest }: Common & { href: string } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  const cls = cn(BASE, VARIANT[variant], SIZE[size], className);
  const inner = <Inner {...{ variant, size, icon, arrow }}>{children}</Inner>;
  // Unduhan dan alamat luar tidak lewat navigasi klien.
  if (href.startsWith("/api/") || href.startsWith("http") || href.startsWith("tel:")) return <a href={href} download={download} className={cls} {...rest}>{inner}</a>;
  return <Link href={href} className={cls} {...rest}>{inner}</Link>;
}

export function IconButton({ icon: Icon, label, className, variant = "halus", ...rest }: { icon: LucideIcon; label: string; variant?: Variant } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={cn("grid size-11 shrink-0 place-items-center rounded-full transition-colors duration-200 disabled:opacity-40", VARIANT[variant], className)} {...rest}>
      <Icon className="size-5" aria-hidden />
    </button>
  );
}
