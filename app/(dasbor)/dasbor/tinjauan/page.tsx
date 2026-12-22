import type { Metadata } from "next";
import Link from "next/link";
import { reviewQueue } from "@/lib/reviews";
import { getSessionUser } from "@/lib/auth";
import { toJsonSafe } from "@/lib/json";
import { PageHeader, EmptyState } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { ReviewItem, type ReviewRow } from "./review-item";

export const metadata: Metadata = { title: "Antrean tinjauan" };
export const dynamic = "force-dynamic";

const RULE_FILTERS = ["V1", "V2", "V3", "V7"];

export default async function Tinjauan({ searchParams }: { searchParams: Promise<{ tab?: string; rule?: string }> }) {
  const sp = await searchParams;
  const tab = sp.tab === "selesai" ? "selesai" : "terbuka";
  const user = await getSessionUser();
  const [open, closed] = await Promise.all([reviewQueue({ resolved: false }), reviewQueue({ resolved: true, limit: 50 })]);
  const base = tab === "terbuka" ? open : closed;
  const rows = (toJsonSafe(sp.rule ? base.filter((r) => r.ruleCode === sp.rule) : base) as ReviewRow[]);
  const counts = Object.fromEntries(RULE_FILTERS.map((c) => [c, (tab === "terbuka" ? open : closed).filter((r) => r.ruleCode === c).length]));
  const href = (p: { tab?: string; rule?: string }) => {
    const q = new URLSearchParams();
    if ((p.tab ?? tab) === "selesai") q.set("tab", "selesai");
    if (p.rule) q.set("rule", p.rule);
    const s = q.toString();
    return `/dasbor/tinjauan${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader title="Antrean tinjauan" lede="Temuan aturan yang menunggu keputusan. Periksa angka pembanding, lalu terima sebagai wajar atau tolak dengan catatan." />
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <nav aria-label="Status temuan" className="flex rounded-pill bg-concrete p-1">
          {[
            ["terbuka", `Terbuka (${open.length})`],
            ["selesai", `Sudah ditutup (${closed.length})`],
          ].map(([k, label]) => (
            <Link key={k} href={href({ tab: k })} aria-current={tab === k ? "page" : undefined} className={cn("rounded-pill px-4 py-2 text-sm", tab === k ? "bg-ink text-paper" : "text-graphite hover:text-ink")}>
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Saring aturan" className="flex flex-wrap gap-2 text-sm">
          <Link href={href({})} className={cn("rounded-pill px-3.5 py-1.5 ring-1 ring-inset", !sp.rule ? "bg-ink text-paper ring-ink" : "ring-line hover:ring-ink")}>
            Semua aturan
          </Link>
          {RULE_FILTERS.map((c) => (
            <Link key={c} href={href({ rule: c })} className={cn("num rounded-pill px-3.5 py-1.5 ring-1 ring-inset", sp.rule === c ? "bg-ink text-paper ring-ink" : "ring-line hover:ring-ink")}>
              {c} ({counts[c]})
            </Link>
          ))}
        </nav>
      </div>
      {rows.length === 0 ? (
        <div className="pt-8">
          <EmptyState title={tab === "terbuka" ? "Tidak ada temuan terbuka" : "Belum ada temuan yang ditutup"}>
            {tab === "terbuka" ? "Semua serah terima, foto, dan neraca unit lolos aturan atau sudah ditinjau." : "Keputusan peninjau akan muncul di sini beserta catatannya."}
          </EmptyState>
        </div>
      ) : (
        <ul className="flex flex-col">
          {rows.map((r) => (
            <ReviewItem key={r.id} r={r} canResolve={user?.role === "REVIEWER" || user?.role === "ADMIN"} />
          ))}
        </ul>
      )}
    </>
  );
}
