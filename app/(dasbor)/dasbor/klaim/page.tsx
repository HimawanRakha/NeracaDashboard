import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { availableBatches, availableSummary } from "@/lib/claims";
import { toJsonSafe } from "@/lib/json";
import { PageHeader, Section } from "@/components/ui/misc";
import { Terrazzo } from "@/components/brand/terrazzo";
import { kg, currentQuarter, PURPOSE_LABEL } from "@/lib/format";
import { ClaimWorkspace, type AvailBatch, type ClaimRow } from "./claim-workspace";

export const metadata: Metadata = { title: "Registri klaim" };
export const dynamic = "force-dynamic";

export default async function Klaim() {
  const user = await getSessionUser();
  const isAdmin = user?.role === "ADMIN";
  const [summary, batches, claims] = await Promise.all([
    availableSummary(),
    availableBatches(),
    prisma.claim.findMany({
      where: { ...(isAdmin ? {} : { claimantId: user?.id ?? "-" }), testRunId: null },
      include: { batch: { select: { qrCode: true, categoryCode: true, originUnit: { select: { name: true } } } }, claimant: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
  ]);
  const activeG = claims.filter((c) => c.status === "ACTIVE").reduce((s, c) => s + c.amountG, 0);

  return (
    <>
      <PageHeader
        title="Registri klaim"
        lede={`Satu tonase terverifikasi hanya dapat diklaim sekali untuk setiap tujuan pelaporan. ${isAdmin ? "Klaim aktif seluruh pengklaim" : "Klaim aktif Anda"}: ${kg(activeG)} kg.`}
      />
      <Section title="Tonase tersedia" description="Rekap batch Terverifikasi per jenis dan triwulan, dikurangi klaim aktif untuk tiap tujuan.">
        {summary.length === 0 ? (
          <p className="text-graphite">Belum ada batch Terverifikasi.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-graphite">
                  <th className="py-2.5 pr-4 font-normal">Jenis</th>
                  <th className="py-2.5 pr-4 font-normal">Periode</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Terverifikasi (kg)</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Tersedia: {PURPOSE_LABEL.EPR_PRODUSEN}</th>
                  <th className="py-2.5 text-right font-normal">Tersedia: {PURPOSE_LABEL.CAPAIAN_DAERAH}</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((s) => (
                  <tr key={`${s.categoryCode}-${s.period}`} className="border-b border-line">
                    <td className="py-2.5 pr-4">
                      <span className="flex items-center gap-2.5">
                        <Terrazzo seed={s.categoryCode} category={s.categoryCode} className="h-6 w-6" />
                        {s.categoryName}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">{s.period}</td>
                    <td className="num py-2.5 pr-4 text-right">{kg(s.verifiedG)}</td>
                    <td className="num py-2.5 pr-4 text-right">{kg(s.EPR_PRODUSEN)}</td>
                    <td className="num py-2.5 text-right">{kg(s.CAPAIAN_DAERAH)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <ClaimWorkspace batches={toJsonSafe<AvailBatch[]>(batches)} claims={toJsonSafe<ClaimRow[]>(claims)} quarter={currentQuarter()} isAdmin={isAdmin} defaultPurpose={user?.role === "GOVERNMENT" ? "CAPAIAN_DAERAH" : "EPR_PRODUSEN"} />
    </>
  );
}
