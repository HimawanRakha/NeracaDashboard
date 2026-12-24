import type { Metadata } from "next";
import { MarketBrowser } from "@/components/market/market-browser";
import { ClosingCta } from "@/components/site/heads";
import { ButtonLink } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { publicOffers } from "@/lib/showcase";
import { viewerOf } from "@/lib/viewer";

export const metadata: Metadata = { title: "Pasar stok", description: "Stok sampah terpilah per jenis dari bank sampah, TPS3R, dan pengepul. Harga, mutu, dan jaraknya terbuka tanpa akun." };

export default async function PasarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [q, user, offers] = await Promise.all([searchParams, getSessionUser(), publicOffers()]);
  const viewer = await viewerOf(user);
  return (
    <>
      <div className="wadah pt-8 sm:pt-12">
        <h1 className="judul-2 pb-6">Pasar stok</h1>
        <MarketBrowser offers={offers} viewer={viewer} initial={{ jenis: q.jenis, dekat: q.dekat, urut: q.urut }} recommendHref={viewer.role === "beli" ? "/beli/rekomendasi" : "/rekomendasi"} />
      </div>
      {viewer.role ? null : <ClosingCta image="langkah/rute" title="Siap memesan?" action={<><ButtonLink href="/daftar/pengepul" size="l" arrow>Daftar sebagai pengepul</ButtonLink><ButtonLink href="/daftar/recycler" size="l" variant="putih">Daftar sebagai recycler</ButtonLink></>}>Akun baru diminta saat memesan. Pembeli bisa langsung bertransaksi setelah mendaftar.</ClosingCta>}
    </>
  );
}
