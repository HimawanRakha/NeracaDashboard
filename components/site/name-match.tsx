import { ArrowDown } from "lucide-react";
import { guessMaterial } from "@/lib/import/match";
import { material } from "@/lib/materials";
import { MaterialImage } from "@/components/ui/bits";
import { Reveal } from "@/components/ui/reveal";

/** Nama jenis dari aplikasi lain di atas, jenis di CycleSale di bawah. Pasangannya dihitung oleh pencocok yang sama dengan halaman impor. */
const NAMES = ["Botol mineral", "Duplex", "Kaleng alumunium", "Jerigen"];

export function NameMatch() {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
      {NAMES.map((name, i) => {
        const m = material(guessMaterial(name)!);
        return (
          <Reveal as="li" key={name} delay={i * 80} className="flex flex-col items-center text-center">
            <span className="w-full max-w-[210px] truncate rounded-xl border border-line-strong bg-white px-3 py-2.5 text-[15px] text-slate shadow-soft">{name}</span>
            <ArrowDown className="my-3 size-6 text-leaf" aria-label="menjadi" />
            <span className="h-28 w-full max-w-[190px] sm:h-34"><MaterialImage code={m.code} sizes="200px" /></span>
            <span className="pt-3 text-[18px] font-semibold tracking-[-0.02em]">{m.short}</span>
          </Reveal>
        );
      })}
    </ul>
  );
}
