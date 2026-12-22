"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Pilihan urutan; mengganti URL agar hasil bisa dibagikan dan tombol kembali tetap jalan. */
export function SortSelect({ options, value }: { options: { value: string; label: string }[]; value: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (
    <label className="flex items-center gap-2 text-[14px] text-graphite">
      Urutkan
      <select
        value={value}
        onChange={(e) => {
          const p = new URLSearchParams(params.toString());
          if (e.target.value) p.set("urut", e.target.value);
          else p.delete("urut");
          router.push(`${pathname}?${p.toString()}`);
        }}
        className="h-10 cursor-pointer rounded-pill bg-concrete px-4 text-[14px] text-ink outline-none focus:ring-2 focus:ring-ink"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
