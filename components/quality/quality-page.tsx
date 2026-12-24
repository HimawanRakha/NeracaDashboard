import { notFound } from "next/navigation";
import { AppHead } from "@/components/app/app-head";
import { checkView, openCheckId } from "@/lib/checks";
import { materialBySlug } from "@/lib/materials";
import { engines } from "@/lib/quality";
import { activeRules } from "@/lib/rules";
import { QualityDesk } from "./quality-desk";

/** Halaman foto sampel; dipakai pemasok dan pengepul yang menjual lagi. Pemeriksaan yang belum disimpan dilanjutkan. */
export async function QualityPage({ unitId, slug, base }: { unitId: string; slug: string; base: string }) {
  const m = materialBySlug(slug);
  if (!m) notFound();
  const [open, rules] = await Promise.all([openCheckId(unitId, m.code), activeRules()]);
  const back = `${base}/stok/${m.slug}`;
  return (
    <>
      <AppHead back={{ href: back, label: m.short }} title="Foto sampel" />
      <QualityDesk code={m.code} back={back} initial={open ? await checkView(open, unitId) : null} tiers={{ tierBersihPct: rules.tierBersihPct, tierCukupPct: rules.tierCukupPct }} moistureMax={rules.moistureMaxPct} gemini={engines().gemini} />
    </>
  );
}
