import Link from "next/link";
import { cn } from "@/lib/cn";

export type TabItem = { key: string; href: string; label: string; count?: number; /** Angka limau: ada yang menunggu dikerjakan. */ urgent?: boolean };

/** Tab berbentuk pil. Di HP bisa digeser ke samping. */
export function TabNav({ label, items, current, className }: { label: string; items: TabItem[]; current: string; className?: string }) {
  return (
    <nav aria-label={label} className={cn("tanpa-bilah tanpa-cetak -mx-5 overflow-x-auto px-5 md:mx-0 md:px-0", className)}>
      <ul className="inline-flex gap-1 rounded-full bg-mist p-1">
        {items.map((t) => (
          <li key={t.key}>
            <Link href={t.href} aria-current={current === t.key ? "page" : undefined} className={cn("flex h-11 items-center gap-2 rounded-full px-4.5 text-[15px] font-semibold whitespace-nowrap transition-colors", current === t.key ? "bg-white shadow-soft" : "text-slate hover:text-ink")}>
              {t.label}
              {t.count ? <span className={cn("num grid h-5.5 min-w-5.5 place-items-center rounded-full px-1.5 text-[12.5px] font-bold text-ink", t.urgent ? "bg-lime" : "bg-ghost")}>{t.count}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
