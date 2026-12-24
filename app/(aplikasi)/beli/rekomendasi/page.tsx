import type { Metadata } from "next";
import { AppHead } from "@/components/app/app-head";
import { RecommendPlanner } from "@/components/market/recommend-planner";
import { materialBySlug } from "@/lib/materials";
import { pageUnit } from "@/lib/page-user";
import { recommendFor } from "@/lib/plans";
import { viewerOf } from "@/lib/viewer";

export const metadata: Metadata = { title: "Rekomendasi pemasok" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { user, unit } = await pageUnit("PENGEPUL", "RECYCLER");
  const q = await searchParams;
  const code = materialBySlug(q.jenis)?.code ?? "PET_BENING";
  const kg = Math.min(20_000, Math.max(10, Number(q.kg) || 500));
  const tier = q.mutu === "BERSIH" || q.mutu === "CUKUP" ? q.mutu : null;
  const [viewer, initial] = await Promise.all([viewerOf(user), recommendFor({ materialCode: code, needG: kg * 1000, lat: Number(unit.lat.toFixed(5)), lng: Number(unit.lng.toFixed(5)), minTier: tier, preorder: false }, unit.id)]);
  return <><AppHead title="Rekomendasi pemasok">Gabungan pemasok dan rute dengan biaya paling rendah</AppHead><RecommendPlanner viewer={viewer} start={{ code, kg, tier: tier ?? undefined }} initial={initial} /></>;
}
