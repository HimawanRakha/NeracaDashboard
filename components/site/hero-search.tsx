"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { DISTRICTS } from "@/lib/geo";
import { MATERIALS, material } from "@/lib/materials";
import { MaterialImage } from "@/components/ui/bits";
import { Button } from "@/components/ui/button";

/** Pencarian stok di hero: jenis dan lokasi, langsung ke pasar tanpa akun. */
export function HeroSearch() {
  const router = useRouter();
  const [code, setCode] = useState("PET_BENING");
  const [area, setArea] = useState("");
  const m = material(code);
  return (
    <form
      role="search"
      aria-label="Cari stok"
      onSubmit={(e) => { e.preventDefault(); router.push(`/pasar?jenis=${m.slug}${area ? `&dekat=${encodeURIComponent(area)}` : ""}`); }}
      className="flex w-full max-w-[560px] items-center gap-1 rounded-full bg-white p-1.5 pl-2 shadow-lift ring-1 ring-line"
    >
      <span className="size-11 shrink-0"><MaterialImage code={code} sizes="44px" priority /></span>
      <label className="relative min-w-0 flex-[1.2] text-left">
        <span className="block pl-1 text-[12px] leading-none font-medium text-slate">Jenis</span>
        <select value={code} onChange={(e) => setCode(e.target.value)} className="h-7 w-full appearance-none truncate rounded-lg bg-transparent pr-6 pl-1 text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-leaf">
          {MATERIALS.map((x) => <option key={x.code} value={x.code}>{x.short}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1 bottom-1.5 size-4 text-slate" aria-hidden />
      </label>
      <span className="mx-1 hidden h-8 w-px bg-line sm:block" aria-hidden />
      <label className="relative hidden min-w-0 flex-1 text-left sm:block">
        <span className="block pl-1 text-[12px] leading-none font-medium text-slate">Dekat</span>
        <select value={area} onChange={(e) => setArea(e.target.value)} className="h-7 w-full appearance-none truncate rounded-lg bg-transparent pr-6 pl-1 text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-leaf">
          <option value="">Surabaya</option>
          {DISTRICTS.map((d) => <option key={d.name}>{d.name}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1 bottom-1.5 size-4 text-slate" aria-hidden />
      </label>
      <Button type="submit" arrow className="max-sm:px-4">Cari stok</Button>
    </form>
  );
}
