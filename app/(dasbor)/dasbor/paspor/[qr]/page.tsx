import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Printer, Scale, ArrowRight, Boxes, PackagePlus, PackageCheck, Truck } from "lucide-react";
import { passport } from "@/lib/passport";
import { getSessionUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { RULES } from "@/lib/rules";
import { normalizeQr } from "@/lib/qr";
import { Terrazzo } from "@/components/brand/terrazzo";
import { StatusBadge } from "@/components/ui/status";
import { Fact, Notice, Section } from "@/components/ui/misc";
import { buttonClass } from "@/components/ui/button";
import { kg, dateTime, dateOnly, PURPOSE_LABEL, STATUS_LABEL } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ qr: string }> }): Promise<Metadata> {
  const { qr } = await params;
  return { title: `Paspor ${normalizeQr(decodeURIComponent(qr))}` };
}

const KIND_ICON = { batch: PackagePlus, lot: Boxes, send: Truck, receive: PackageCheck, join: Boxes } as const;

type CvTop = { label: string; p: number }[];

export default async function PasporDetail({ params }: { params: Promise<{ qr: string }> }) {
  const { qr } = await params;
  const user = await getSessionUser();
  let p: Awaited<ReturnType<typeof passport>>;
  try {
    p = await passport(decodeURIComponent(qr));
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  if (user?.role === "OPERATOR" && !p.involvedUnitIds.includes(user.unitId ?? "-")) {
    return (
      <div className="pt-12">
        <Notice tone="warn" title="Paspor ini di luar unit Anda">Operator hanya dapat membuka paspor batch dan lot yang pernah melewati unitnya.</Notice>
      </div>
    );
  }

  const lot = p.kind === "LOT" ? p : null;
  const batch = p.kind === "BATCH" ? p : null;
  const isLot = lot !== null;
  const openChecks = p.checks.filter((c) => c.status !== "PASS");
  const photo = batch?.photo ?? null;
  const cvTop = (photo?.cvTop as CvTop | null) ?? null;

  return (
    <>
      <section className="grid gap-8 pt-10 pb-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:pt-14">
        <div className="relative min-h-[260px] overflow-hidden rounded-3xl">
          <Terrazzo seed={p.qrCode} category={p.category.code} width={180} height={140} density={1.3} rounded={false} assemble className="absolute inset-0 h-full w-full" />
          <div className="absolute right-4 bottom-4 flex items-center gap-3 rounded-2xl bg-paper p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/v1/qr/${p.qrCode}`} alt={`QR ${p.qrCode}`} className="h-24 w-24" />
          </div>
        </div>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <p className="text-[15px] text-graphite">
              {lot ? `Paspor lot, ${lot.members.length} batch` : "Paspor batch"}
              {p.isTest ? ", data uji" : ""}
            </p>
            <h1 className="h-brand break-all">{p.qrCode}</h1>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <StatusBadge status={p.status} size="lg" />
              {p.openHandoff ? <span className="text-[15px] text-graphite">Dalam perjalanan ke {p.openHandoff.to}</span> : null}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-3">
            <Fact label="Jenis" value={p.category.localTerm ?? p.category.name} sub={`Grade ${p.grade}`} />
            {lot ? (
              <>
                <Fact label="Berat lot" value={`${kg(lot.weightG)} kg`} sub="ditimbang saat lot dibuat" />
                <Fact label="Jumlah berat anggota" value={`${kg(lot.membersWeightG)} kg`} sub="berat terverifikasi batch" />
                <Fact label="Dibuat di" value={lot.unit.name} sub={dateTime(lot.createdAt)} />
              </>
            ) : batch ? (
              <>
                <Fact label="Berat awal" value={`${kg(batch.initialWeightG)} kg`} sub="saat setoran" />
                <Fact label="Berat terverifikasi" value={`${kg(batch.verifiedWeightG)} kg`} sub="terima terakhir yang lolos V1" />
                <Fact label="Asal" value={batch.originUnit.name} sub={batch.originUnit.region} />
                {batch.depositor ? <Fact label="Nasabah" value={batch.depositor} sub="kode, tanpa nama" /> : null}
              </>
            ) : null}
            <Fact label="Lokasi sekarang" value={p.currentUnit.name} />
            {batch?.lot ? (
              <Fact
                label="Tergabung di lot"
                value={
                  <Link href={`/dasbor/paspor/${batch.lot.qrCode}`} className="underline underline-offset-4">
                    {batch.lot.qrCode}
                  </Link>
                }
                sub={STATUS_LABEL[batch.lot.status]}
              />
            ) : null}
          </dl>
          <div className="flex flex-wrap gap-2 no-print">
            <Link href={`/operator/label?codes=${p.qrCode}`} className={buttonClass("secondary", "sm")}>
              <Printer aria-hidden="true" className="h-4 w-4" /> Cetak label
            </Link>
            {isLot && (user?.role === "ADMIN" || user?.role === "OPERATOR") ? (
              <Link href={`/dasbor/pencocokan?lot=${p.qrCode}`} className={buttonClass("secondary", "sm")}>
                Cari pembeli
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {openChecks.length > 0 ? (
        <div className="flex flex-col gap-2 pb-8">
          {openChecks.map((c) => (
            <Notice key={c.id} tone={c.effective === "REJECTED" ? "bad" : c.resolvedAt ? "ok" : "warn"} title={`${c.ruleCode}: ${RULES[c.ruleCode]?.name ?? c.ruleCode}`}>
              {c.resolvedAt ? `Ditutup peninjau (${c.resolution === "REJECTED" ? "ditolak" : "diterima sebagai wajar"}): ${c.resolutionNote}` : "Menunggu keputusan peninjau."}
            </Notice>
          ))}
        </div>
      ) : null}

      <Section title="Lini waktu" description="Setiap titik ditimbang oleh stasiun; nomor bacaan menghubungkan berat ke data mentah alat.">
        <ol className="relative flex flex-col">
          {p.timeline.map((t, i) => {
            const Icon = KIND_ICON[t.kind];
            const last = i === p.timeline.length - 1;
            return (
              <li key={`${t.kind}-${i}`} className="relative grid grid-cols-[40px_minmax(0,1fr)] gap-4 pb-6">
                {!last ? <span className="absolute top-10 bottom-0 left-[19px] w-0.5 bg-line" aria-hidden="true" /> : null}
                <span className="z-[1] flex h-10 w-10 items-center justify-center rounded-pill bg-ink text-paper">
                  <Icon aria-hidden="true" className="h-[18px] w-[18px]" />
                </span>
                <div className="flex flex-col gap-1 pt-1.5 md:flex-row md:items-baseline md:justify-between md:gap-6">
                  <div className="flex flex-col gap-0.5">
                    <p className="text-[16px] font-medium">{t.title}</p>
                    <p className="text-[14px] text-graphite">
                      {t.unit}, {dateTime(t.at)}
                      {t.detail ? `. ${t.detail}` : ""}
                    </p>
                  </div>
                  {t.weightG !== null ? (
                    <p className="num flex shrink-0 items-center gap-2 text-[15px]">
                      <Scale aria-hidden="true" className="h-4 w-4 text-graphite" />
                      <span className="font-semibold">{kg(t.weightG)} kg</span>
                      {t.readingSeq !== null ? (
                        <span className="text-[13px] text-graphite" title={`ID pembacaan ${t.readingId}`}>
                          {t.stationId ? `${t.stationId} ` : ""}#{t.readingSeq}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </Section>

      {lot ? (
        <Section title={`Batch anggota (${lot.members.length})`} description="Silsilah lot: setiap batch tetap dapat dibuka paspornya.">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-graphite">
                  <th className="py-2.5 pr-4 font-normal">Kode</th>
                  <th className="py-2.5 pr-4 font-normal">Asal</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Berat awal (kg)</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Terverifikasi (kg)</th>
                  <th className="py-2.5 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {lot.members.map((m) => (
                  <tr key={m.qrCode} className="border-b border-line">
                    <td className="py-2.5 pr-4">
                      <Link href={`/dasbor/paspor/${m.qrCode}`} className="flex items-center gap-2.5 font-medium hover:underline">
                        <Terrazzo seed={m.qrCode} category={p.category.code} className="h-7 w-7" />
                        {m.qrCode}
                      </Link>
                    </td>
                    <td className="py-2.5 pr-4">{m.origin}</td>
                    <td className="num py-2.5 pr-4 text-right">{kg(m.initialWeightG)}</td>
                    <td className="num py-2.5 pr-4 text-right">{kg(m.verifiedWeightG)}</td>
                    <td className="py-2.5">
                      <StatusBadge status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      <div className={batch ? "grid gap-x-12 lg:grid-cols-2" : "grid"}>
        <Section title="Hasil aturan" description="Aturan V1–V7 yang berlaku pada objek ini dan serah terimanya.">
          {p.checks.length === 0 ? (
            <p className="text-graphite">Belum ada aturan yang dijalankan.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {p.checks.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <span className="num w-8 shrink-0 text-[13px] font-semibold">{c.ruleCode}</span>
                  <span className="min-w-0 flex-1 text-[14px]">{RULES[c.ruleCode]?.name ?? c.ruleCode}</span>
                  <StatusBadge status={c.effective} label={c.resolvedAt ? (c.resolution === "REJECTED" ? "Ditolak peninjau" : "Diterima peninjau") : undefined} />
                </li>
              ))}
            </ul>
          )}
        </Section>

        {!isLot ? (
          <Section title="Foto tumpukan" description={photo ? "Foto saat setoran. Saran jenis dari model hanya membantu; operator yang memilih." : undefined}>
            {photo ? (
              <div className="flex flex-col gap-4 sm:flex-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/api/v1/photos/${photo.id}`} alt={`Foto tumpukan batch ${p.qrCode}`} className="aspect-[4/3] w-full rounded-2xl bg-concrete object-cover sm:w-1/2" />
                <div className="flex flex-1 flex-col gap-2 text-[14px]">
                  {cvTop && cvTop.length ? (
                    <>
                      <p className="font-medium">Saran model {photo.modelVersion ? `(${photo.modelVersion})` : ""}</p>
                      <ul className="flex flex-col gap-1.5">
                        {cvTop.map((s) => (
                          <li key={s.label} className="flex items-center gap-2">
                            <span className="w-32 truncate">{s.label}</span>
                            <span className="h-1.5 flex-1 overflow-hidden rounded-pill bg-concrete-2" aria-hidden="true">
                              <span className="block h-full rounded-pill bg-ink" style={{ width: `${Math.round(s.p * 100)}%` }} />
                            </span>
                            <span className="num w-10 text-right">{Math.round(s.p * 100)}%</span>
                          </li>
                        ))}
                      </ul>
                      <p className="text-graphite">{batch?.cvSuggested ? "Saran ditampilkan ke operator." : "Keyakinan di bawah ambang, saran tidak ditampilkan."}</p>
                    </>
                  ) : (
                    <p className="text-graphite">Model klasifikasi belum terpasang saat foto ini diunggah; jenis dipilih manual oleh operator.</p>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-graphite">Batch ini tidak memiliki foto.</p>
            )}
          </Section>
        ) : null}
      </div>

      {batch ? (
        <Section title="Klaim" description="Satu tonase hanya dapat diklaim sekali untuk setiap tujuan pelaporan.">
          {batch.claims.length === 0 ? (
            <p className="text-graphite">Belum ada klaim atas batch ini.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {batch.claims.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-[14px]">
                  <span className="num w-24 font-semibold">{kg(c.amountG)} kg</span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4 text-graphite" />
                  <span className="flex-1">
                    {PURPOSE_LABEL[c.purpose]}, {c.period}, oleh {c.claimant}
                  </span>
                  <StatusBadge status={c.status} />
                  <span className="text-graphite">{dateOnly(c.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : null}
    </>
  );
}
