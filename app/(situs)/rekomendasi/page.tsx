import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RecommendPlanner } from "@/components/market/recommend-planner";
import { PageHead } from "@/components/site/heads";
import { getSessionUser } from "@/lib/auth";
import { district } from "@/lib/geo";
import { materialBySlug } from "@/lib/materials";
import { recommendFor } from "@/lib/plans";
import { viewerOf } from "@/lib/viewer";

export const metadata: Metadata = { title: "Rekomendasi pemasok", description: "Tulis jenis dan beratnya. CycleSale memilih gabungan pemasok dan rute dengan biaya total terendah." };

export default async function RekomendasiPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [q, user] = await Promise.all([searchParams, getSessionUser()]);
  const viewer = await viewerOf(user);
  if (viewer.role === "beli") redirect(`/beli/rekomendasi${q.jenis ? `?jenis=${encodeURIComponent(q.jenis)}` : ""}`);
  const code = materialBySlug(q.jenis)?.code ?? "PET_BENING";
  const kg = Math.min(20000, Math.max(10, Number(q.kg) || 500));
  const at = district("Pakal")!;
  const initial = await recommendFor({ materialCode: code, needG: kg * 1000, lat: at.lat, lng: at.lng, minTier: null, preorder: false });
  return (
    <>
      <PageHead title="Cari gabungan pemasok termurah">Harga barang dan ongkos jemput dihitung bersama, termasuk urutan jalannya.</PageHead>
      <div className="wadah"><RecommendPlanner viewer={viewer} start={{ code, kg, district: at.name }} initial={initial} /></div>
    </>
  );
}
