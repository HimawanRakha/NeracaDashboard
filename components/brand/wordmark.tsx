import { cn } from "@/lib/cn";

/**
 * Wordmark NERACA, berkerabat dengan logo ROBRIES (huruf kapital berjarak lebar, satu huruf bulat
 * diganti tanda). Huruf C menjadi cincin terbuka dengan titik tumpu — neraca yang seimbang.
 */
export function Wordmark({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  const color = inverted ? "#ffffff" : "#181818";
  return (
    <span className={cn("inline-flex items-center text-[22px] font-normal tracking-[0.28em]", className)} style={{ color }} aria-label="NERACA">
      <span aria-hidden="true">NERA</span>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="mx-[0.06em] h-[0.92em] w-[0.92em]" fill="none">
        <path d="M19.4 6.6A9 9 0 1 0 19.4 17.4" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
        <path d="M7 12h10" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="12" cy="12" r="2.1" fill={color} />
      </svg>
      <span aria-hidden="true" className="-mr-[0.28em]">A</span>
    </span>
  );
}
