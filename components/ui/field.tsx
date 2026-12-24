import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

const BOX = "h-13 w-full rounded-2xl bg-mist px-4 text-[16px] text-ink ring-1 ring-inset ring-transparent transition-shadow outline-none placeholder:text-slate/70 hover:ring-line-strong focus:bg-white focus:ring-2 focus:ring-leaf aria-invalid:ring-2 aria-invalid:ring-red disabled:opacity-60";

export function Field({ label, hint, error, children, className, optional }: { label: string; hint?: React.ReactNode; error?: string | null; children: (p: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode; className?: string; optional?: boolean }) {
  const id = useId();
  const sub = error || hint ? `${id}-k` : undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[14.5px] font-semibold">{label}{optional ? <span className="font-normal text-slate"> (boleh kosong)</span> : null}</label>
      {children({ id, "aria-describedby": sub, "aria-invalid": error ? true : undefined })}
      {error ? <p id={sub} role="alert" className="text-[14px] text-red">{error}</p> : hint ? <p id={sub} className="text-[14px] text-slate">{hint}</p> : null}
    </div>
  );
}
export function Input({ className, unit, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { unit?: string }) {
  if (!unit) return <input className={cn(BOX, className)} {...p} />;
  return <span className="relative block"><input className={cn(BOX, "pr-14", className)} {...p} /><span aria-hidden className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-[15px] font-semibold text-slate">{unit}</span></span>;
}
export function Textarea({ className, ...p }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(BOX, "h-auto min-h-24 py-3", className)} {...p} />;
}
export function Select({ className, children, ...p }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="relative block"><select className={cn(BOX, "appearance-none pr-10", className)} {...p}>{children}</select><ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4.5 -translate-y-1/2 text-slate" aria-hidden /></span>;
}

/** Pilihan sebaris berbentuk pil. */
export function Segments<T extends string>({ value, onChange, options, label, className, name }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string; className?: string; name?: string }) {
  const auto = useId();
  return (
    <fieldset className={cn("min-w-0", className)}>
      <legend className="sr-only">{label}</legend>
      <div className="tanpa-bilah inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-mist p-1">
        {options.map((o) => (
          <label key={o.value} className={cn("flex h-10 shrink-0 items-center rounded-full px-4 text-[14.5px] font-semibold transition-colors has-focus-visible:outline-3 has-focus-visible:outline-brand/50", value === o.value ? "bg-white text-ink shadow-soft" : "text-slate hover:text-ink")}>
            <input type="radio" name={name ?? auto} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
