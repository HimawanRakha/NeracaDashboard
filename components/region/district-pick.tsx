"use client";

import { DistrictBubbles, type DistrictRow } from "@/components/charts/district-bubbles";
import type { RegionQuery } from "@/lib/region-query";
import { useRegionNav } from "./filter-bar";

/** Peta kecamatan yang sekaligus menjadi saringan: klik lingkarannya untuk melihat satu kecamatan. */
export function DistrictPick({ rows, q }: { rows: DistrictRow[]; q: RegionQuery }) {
  const { go } = useRegionNav(q);
  return <DistrictBubbles rows={rows} active={q.kecamatan || null} onPick={(d) => go({ kecamatan: d ?? "" })} />;
}
