import { CheckCircle2, AlertTriangle, XCircle, Clock3, CircleDot } from "lucide-react";
import { cn } from "@/lib/cn";
import { STATUS_LABEL } from "@/lib/format";

const STYLE: Record<string, { cls: string; Icon: typeof CheckCircle2 }> = {
  VERIFIED: { cls: "bg-ok-bg text-ok", Icon: CheckCircle2 },
  PASS: { cls: "bg-ok-bg text-ok", Icon: CheckCircle2 },
  ACCEPTED: { cls: "bg-ok-bg text-ok", Icon: CheckCircle2 },
  FINISHED: { cls: "bg-ok-bg text-ok", Icon: CheckCircle2 },
  ACTIVE: { cls: "bg-ok-bg text-ok", Icon: CircleDot },
  NEEDS_REVIEW: { cls: "bg-warn-bg text-warn", Icon: AlertTriangle },
  RUNNING: { cls: "bg-warn-bg text-warn", Icon: CircleDot },
  REJECTED: { cls: "bg-bad-bg text-bad", Icon: XCircle },
  ABORTED: { cls: "bg-bad-bg text-bad", Icon: XCircle },
  CANCELLED: { cls: "bg-idle-bg text-idle", Icon: XCircle },
  PENDING: { cls: "bg-idle-bg text-idle", Icon: Clock3 },
};

/** Status selalu tampil dengan ikon dan label, tidak hanya warna. */
export function StatusBadge({ status, label, className, size = "md" }: { status: string; label?: string; className?: string; size?: "md" | "lg" }) {
  const s = STYLE[status] ?? STYLE.PENDING;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill font-medium whitespace-nowrap",
        size === "lg" ? "px-4 py-1.5 text-base" : "px-2.5 py-0.5 text-[13px]",
        s.cls,
        className,
      )}
    >
      <s.Icon aria-hidden="true" className={size === "lg" ? "h-5 w-5" : "h-3.5 w-3.5"} />
      {label ?? STATUS_LABEL[status] ?? status}
    </span>
  );
}
