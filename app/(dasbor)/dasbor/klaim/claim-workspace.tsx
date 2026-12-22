"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice, Section } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/status";
import { Terrazzo } from "@/components/brand/terrazzo";
import { kg, dateOnly, PURPOSE_LABEL } from "@/lib/format";
import { cn } from "@/lib/cn";

type Purpose = "EPR_PRODUSEN" | "CAPAIAN_DAERAH";
export type AvailBatch = { id: string; qrCode: string; categoryCode: string; categoryName: string; originUnit: string; period: string; verifiedG: number; available: Record<Purpose, number> };
export type ClaimRow = { id: string; amountG: number; purpose: Purpose; period: string; status: string; createdAt: string; lotId: string | null; batch: { qrCode: string; categoryCode: string; originUnit: { name: string } }; claimant: { name: string } };

const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** "14,588" atau "14.588" (desimal) menjadi 14.588; "1.250,5" menjadi 1250.5. */
const parseKg = (s: string) => {
  const t = s.trim().replace(/\s/g, "");
  return Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
};

export function ClaimWorkspace({ batches, claims, quarter, isAdmin, defaultPurpose = "EPR_PRODUSEN" }: { batches: AvailBatch[]; claims: ClaimRow[]; quarter: string; isAdmin: boolean; defaultPurpose?: Purpose }) {
  const router = useRouter();
  const formRef = useRef<HTMLDivElement>(null);
  const [qr, setQr] = useState("");
  const [purpose, setPurpose] = useState<Purpose>(defaultPurpose);
  const [period, setPeriod] = useState(quarter);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; body?: string } | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [cat, setCat] = useState<string>("");
  const [cancelling, setCancelling] = useState<string | null>(null);

  const cats = useMemo(() => [...new Map(batches.map((b) => [b.categoryCode, b.categoryName])).entries()], [batches]);
  const shown = batches.filter((b) => (!cat || b.categoryCode === cat) && b.available[purpose] > 0);
  const selected = batches.find((b) => b.qrCode === qr.trim().toUpperCase());

  const pick = (b: AvailBatch) => {
    setQr(b.qrCode);
    setAmount((b.available[purpose] / 1000).toLocaleString("id-ID", { maximumFractionDigits: 3, useGrouping: false }));
    setError(null);
    setOk(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOk(null);
    const amountG = Math.round(parseKg(amount) * 1000);
    if (!qr.trim()) return setError({ title: "Isi kode batch atau lot yang akan diklaim." });
    if (!Number.isFinite(amountG) || amountG <= 0) return setError({ title: "Isi jumlah klaim dalam kilogram, lebih dari 0." });
    setBusy(true);
    try {
      const r = await api<{ claims: { id: string; amountG: number }[] }>("/claims", { method: "POST", json: { qr: qr.trim(), amountG, purpose, period } });
      setOk(r.claims.length > 1 ? `Klaim ${kg(amountG)} kg tercatat dan dipecah ke ${r.claims.length} batch anggota lot secara proporsional.` : `Klaim ${kg(amountG)} kg tercatat dengan nomor ${r.claims[0].id}.`);
      setQr("");
      setAmount("");
      router.refresh();
    } catch (err) {
      const ae = err as ApiError;
      if (ae.status === 409) setError({ title: "Klaim ditolak: tonase tidak tersedia", body: `${ae.message}. Tonase yang sudah diklaim untuk tujuan ini tidak dapat diklaim lagi; pilih batch lain atau kurangi jumlah.` });
      else setError({ title: ae.message });
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (id: string) => {
    setCancelling(id);
    try {
      await api(`/claims/${id}/cancel`, { method: "POST", json: {} });
      router.refresh();
    } catch (err) {
      setError({ title: (err as Error).message });
    } finally {
      setCancelling(null);
    }
  };

  return (
    <>
      <div ref={formRef} className="scroll-mt-24">
        <Section title="Ajukan klaim" description="Klaim atas lot dipecah otomatis ke batch anggotanya sesuai porsi berat terverifikasi.">
          <form onSubmit={submit} className="grid gap-4 md:grid-cols-[1.2fr_1.4fr_0.7fr_0.7fr_auto] md:items-end">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Kode batch atau lot
              <Input value={qr} onChange={(e) => setQr(e.target.value)} placeholder="NRC-B-… atau NRC-L-…" autoComplete="off" spellCheck={false} />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Tujuan pelaporan
              <Select value={purpose} onChange={(e) => setPurpose(e.target.value as Purpose)}>
                <option value="EPR_PRODUSEN">{PURPOSE_LABEL.EPR_PRODUSEN}</option>
                <option value="CAPAIAN_DAERAH">{PURPOSE_LABEL.CAPAIAN_DAERAH}</option>
              </Select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Periode
              <Input value={period} onChange={(e) => setPeriod(e.target.value.toUpperCase())} pattern="\d{4}-Q[1-4]" placeholder="2027-Q1" />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Jumlah (kg)
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" />
            </label>
            <Button type="submit" size="md" loading={busy} className="h-12">
              Ajukan klaim
            </Button>
          </form>
          {selected ? (
            <p className="num text-[14px] text-graphite">
              {selected.qrCode}: terverifikasi {kg(selected.verifiedG)} kg, tersedia untuk {lcFirst(PURPOSE_LABEL[purpose])} {kg(selected.available[purpose])} kg.
            </p>
          ) : null}
          {error ? <Notice tone="bad" title={error.title}>{error.body}</Notice> : null}
          {ok ? <Notice tone="ok" title="Klaim tercatat">{ok}</Notice> : null}
        </Section>
      </div>

      <Section
        title="Batch dengan tonase tersedia"
        description={`Hanya batch Terverifikasi yang masih punya sisa untuk ${lcFirst(PURPOSE_LABEL[purpose])}.`}
        actions={
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="h-10 w-56 text-sm" aria-label="Saring jenis material">
            <option value="">Semua jenis</option>
            {cats.map(([code, name]) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </Select>
        }
      >
        {shown.length === 0 ? (
          <p className="text-graphite">Tidak ada batch dengan sisa tonase untuk tujuan dan jenis ini.</p>
        ) : (
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full min-w-[680px] text-[14px]">
              <thead className="sticky top-0 bg-paper">
                <tr className="border-b border-line text-left text-graphite">
                  <th className="py-2.5 pr-4 font-normal">Batch</th>
                  <th className="py-2.5 pr-4 font-normal">Asal</th>
                  <th className="py-2.5 pr-4 font-normal">Periode</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Terverifikasi (kg)</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Tersedia (kg)</th>
                  <th className="py-2.5 font-normal">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => (
                  <tr key={b.id} className={cn("border-b border-line", selected?.id === b.id && "bg-concrete")}>
                    <td className="py-2 pr-4">
                      <Link href={`/dasbor/paspor/${b.qrCode}`} className="flex items-center gap-2.5 font-medium hover:underline">
                        <Terrazzo seed={b.qrCode} category={b.categoryCode} className="h-7 w-7" />
                        {b.qrCode}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{b.originUnit}</td>
                    <td className="py-2 pr-4">{b.period}</td>
                    <td className="num py-2 pr-4 text-right">{kg(b.verifiedG)}</td>
                    <td className="num py-2 pr-4 text-right font-medium">{kg(b.available[purpose])}</td>
                    <td className="py-2 text-right">
                      <Button variant="secondary" size="sm" type="button" onClick={() => pick(b)}>
                        Klaim batch ini
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section
        title={isAdmin ? "Semua klaim" : "Klaim saya"}
        description="Klaim tidak pernah dihapus. Pembatalan mengembalikan tonase ke status tersedia dan tetap tercatat."
        actions={
          <a href="/api/v1/reports/claims/me?format=csv" download className="inline-flex h-9 items-center rounded-pill px-4 text-sm ring-1 ring-ink ring-inset hover:bg-concrete">
            Unduh laporan ketertelusuran (CSV)
          </a>
        }
      >
        {claims.length === 0 ? (
          <p className="text-graphite">Belum ada klaim.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-[14px]">
              <thead>
                <tr className="border-b border-line text-left text-graphite">
                  <th className="py-2.5 pr-4 font-normal">Nomor klaim</th>
                  <th className="py-2.5 pr-4 font-normal">Batch</th>
                  <th className="py-2.5 pr-4 font-normal">Tujuan</th>
                  <th className="py-2.5 pr-4 font-normal">Periode</th>
                  <th className="py-2.5 pr-4 text-right font-normal">Tonase (kg)</th>
                  <th className="py-2.5 pr-4 font-normal">Status</th>
                  <th className="py-2.5 font-normal">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {claims.map((c) => (
                  <tr key={c.id} className="border-b border-line">
                    <td className="py-2 pr-4">
                      <span className="num text-[13px]">{c.id}</span>
                      <span className="block text-[12px] text-graphite">
                        {dateOnly(c.createdAt)}
                        {isAdmin ? `, ${c.claimant.name}` : ""}
                        {c.lotId ? ", dari klaim lot" : ""}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      <Link href={`/dasbor/paspor/${c.batch.qrCode}`} className="hover:underline">
                        {c.batch.qrCode}
                      </Link>
                    </td>
                    <td className="py-2 pr-4">{PURPOSE_LABEL[c.purpose]}</td>
                    <td className="py-2 pr-4">{c.period}</td>
                    <td className="num py-2 pr-4 text-right">{kg(c.amountG)}</td>
                    <td className="py-2 pr-4">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="py-2 text-right">
                      {c.status === "ACTIVE" ? (
                        <Button variant="ghost" size="sm" type="button" loading={cancelling === c.id} onClick={() => cancel(c.id)}>
                          Batalkan
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
