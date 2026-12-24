import { Building2, CircleCheck, FileSpreadsheet, FileUp, FlaskConical, Hourglass, Scale, Table2, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { Reveal } from "@/components/ui/reveal";
import { Logo } from "./logo";

/** Keadaan ditulis apa adanya: jalur timbangan baru dicoba dengan simulator, sambungan DLH belum dibuat. */
const STATE = { jalan: [CircleCheck, "Jalan", "text-leaf"], uji: [FlaskConical, "Siap diuji", "text-leaf"], rencana: [Hourglass, "Rencana", "text-slate"] } as const satisfies Record<string, readonly [LucideIcon, string, string]>;
type Item = { icon: LucideIcon; title: string; text: string; state: keyof typeof STATE };
const IN: Item[] = [
  { icon: FileUp, title: "Aplikasi bank sampah", text: "Berkas Excel atau CSV", state: "jalan" },
  { icon: Scale, title: "Timbangan terhubung", text: "Berat dan kadar air", state: "uji" },
];
const OUT: Item[] = [
  { icon: FileSpreadsheet, title: "SIPSN", text: "Berkas isian per fasilitas", state: "jalan" },
  { icon: Table2, title: "Data terbuka", text: "CSV per kecamatan", state: "jalan" },
  { icon: Building2, title: "Sistem DLH", text: "Sambungan langsung", state: "rencana" },
];

function Node({ x }: { x: Item }) {
  const plan = x.state === "rencana";
  const [Icon, label, tone] = STATE[x.state];
  return (
    <li className={cn("flex items-center gap-4 self-center rounded-[24px] bg-white p-4 shadow-soft", plan && "border-2 border-dashed border-line-strong bg-transparent shadow-none")}>
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", plan ? "bg-white text-slate" : "bg-lime-soft text-leaf")}><x.icon className="size-5.5" aria-hidden /></span>
      <span className="min-w-0 flex-1"><span className="block font-semibold">{x.title}</span><span className="block text-[14.5px] text-slate">{x.text}</span></span>
      <span className={cn("flex shrink-0 items-center gap-1.5 text-[14px] font-semibold", tone)}><Icon className="size-4" aria-hidden />{label}</span>
    </li>
  );
}
/** Garis dari tengah tiap kotak menuju logo. Tinggi kedua kolom sama, jadi titiknya cukup dihitung dari jumlah kotak. */
function Wires({ n, out, plan }: { n: number; out?: boolean; plan?: number }) {
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="h-full w-full overflow-visible">
      {Array.from({ length: n }, (_, i) => {
        const y = ((i + 0.5) / n) * 100;
        return <path key={i} d={out ? `M0 50 C 55 50, 45 ${y}, 100 ${y}` : `M0 ${y} C 55 ${y}, 45 50, 100 50`} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeDasharray={i === plan ? "5 6" : undefined} opacity={i === plan ? 0.6 : 1} vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
  );
}

/** Peta sambungan: apa yang masuk ke CycleSale, dan ke mana datanya keluar. */
export function IntegrationMap({ className }: { className?: string }) {
  return (
    <Reveal className={cn("grid items-stretch gap-5 lg:grid-cols-[minmax(0,1fr)_70px_auto_70px_minmax(0,1fr)] lg:gap-0", className)}>
      <ul aria-label="Data masuk" className="grid auto-rows-fr gap-4">{IN.map((x) => <Node key={x.title} x={x} />)}</ul>
      <div className="max-lg:hidden"><Wires n={IN.length} /></div>
      <div className="grid place-items-center"><span className="grid place-items-center rounded-full bg-lime px-7 py-6 lg:size-44 lg:px-0 lg:py-0"><Logo className="text-[23px]" /></span></div>
      <div className="max-lg:hidden"><Wires n={OUT.length} out plan={OUT.findIndex((x) => x.state === "rencana")} /></div>
      <ul aria-label="Data keluar" className="grid auto-rows-fr gap-4">{OUT.map((x) => <Node key={x.title} x={x} />)}</ul>
    </Reveal>
  );
}
