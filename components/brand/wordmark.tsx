import { cn } from "@/lib/cn";

/**
 * Wordmark NERACA: huruf kapital berjarak lebar, huruf C diganti tanda neraca yang seimbang.
 * Di depannya ada lencana daun hijau dengan panah daur ulang. `inverted` untuk latar hijau tua.
 */
export function Wordmark({ className, inverted = false, mark = true }: { className?: string; inverted?: boolean; mark?: boolean }) {
  const color = inverted ? "#ffffff" : "#0c342c";
  return (
    <span className={cn("inline-flex items-center gap-[0.5em] text-[22px] font-normal", className)} aria-label="NERACA">
      {mark ? <LeafMark className="h-[1.45em] w-[1.45em]" inverted={inverted} /> : null}
      <span className="inline-flex items-center tracking-[0.28em]" style={{ color }}>
        <span aria-hidden="true">NERA</span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="mx-[0.06em] h-[0.92em] w-[0.92em]" fill="none">
          <path d="M19.4 6.6A9 9 0 1 0 19.4 17.4" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
          <path d="M7 12h10" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="12" cy="12" r="2.1" fill={inverted ? "#e3ef26" : "#076653"} />
        </svg>
        <span aria-hidden="true" className="-mr-[0.28em]">A</span>
      </span>
    </span>
  );
}

/** Lencana daun: lingkaran hijau dengan daun lumut dan urat berbentuk panah melingkar. */
export function LeafMark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={className} fill="none">
      <rect width="32" height="32" rx="10" fill={inverted ? "#e3ef26" : "#076653"} />
      <path d="M9 22.5c0-8 5.5-13 14-13.5-.3 8.6-5.4 14-13.2 14Z" fill={inverted ? "#0c342c" : "#e3ef26"} />
      <path d="M10 22c2.6-3.6 5.6-6.4 9.6-8.6" stroke={inverted ? "#e3ef26" : "#076653"} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
