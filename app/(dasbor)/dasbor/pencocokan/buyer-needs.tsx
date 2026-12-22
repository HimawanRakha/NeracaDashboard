"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Notice, Section } from "@/components/ui/misc";
import { StatusBadge } from "@/components/ui/status";
import { kg, rupiah } from "@/lib/format";

export type NeedRow = { id: string; buyerUnitId: string; categoryCode: string; minGrade: string; minVolumeG: number; radiusKm: number; pricePerKg: number; active: boolean; buyerUnit: { name: string; isTest: boolean }; category: { name: string } };

export function BuyerNeeds({ needs, recyclers, categories }: { needs: NeedRow[]; recyclers: { id: string; name: string; isTest: boolean }[]; categories: { code: string; name: string }[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ buyerUnitId: recyclers.find((r) => !r.isTest)?.id ?? "", categoryCode: categories[0]?.code ?? "", minGrade: "B", minVolumeKg: "1000", radiusKm: "60", pricePerKg: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api("/buyer-needs", {
        method: "POST",
        json: { buyerUnitId: form.buyerUnitId, categoryCode: form.categoryCode, minGrade: form.minGrade, minVolumeG: Math.round(Number(form.minVolumeKg) * 1000), radiusKm: Number(form.radiusKm), pricePerKg: Number(form.pricePerKg) },
      });
      setForm((f) => ({ ...f, pricePerKg: "" }));
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (n: NeedRow) => {
    setToggling(n.id);
    try {
      await api("/buyer-needs", { method: "PATCH", json: { id: n.id, active: !n.active } });
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setToggling(null);
    }
  };

  return (
    <Section title="Kebutuhan pembeli" description="Dimasukkan admin dari hasil wawancara recycler. Harga per pembeli hanya terlihat di sini; halaman rekomendasi menampilkan rentang agregat.">
      <form onSubmit={add} className="grid gap-3 rounded-2xl bg-concrete p-4 sm:grid-cols-3 xl:grid-cols-[1.4fr_1fr_0.6fr_0.8fr_0.7fr_0.8fr_auto] xl:items-end">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Pembeli
          <Select value={form.buyerUnitId} onChange={set("buyerUnitId")}>
            {recyclers.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
                {r.isTest ? " (uji)" : ""}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Jenis
          <Select value={form.categoryCode} onChange={set("categoryCode")}>
            {categories.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Grade min.
          <Select value={form.minGrade} onChange={set("minGrade")}>
            {["A", "B", "C"].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Volume min. (kg)
          <Input value={form.minVolumeKg} onChange={set("minVolumeKg")} inputMode="numeric" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Radius (km)
          <Input value={form.radiusKm} onChange={set("radiusKm")} inputMode="numeric" required />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Harga (Rp/kg)
          <Input value={form.pricePerKg} onChange={set("pricePerKg")} inputMode="numeric" required />
        </label>
        <Button type="submit" loading={busy} className="h-12">
          Tambah
        </Button>
      </form>
      {error ? <Notice tone="bad">{error}</Notice> : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-[14px]">
          <thead>
            <tr className="border-b border-line text-left text-graphite">
              <th className="py-2.5 pr-4 font-normal">Pembeli</th>
              <th className="py-2.5 pr-4 font-normal">Jenis</th>
              <th className="py-2.5 pr-4 font-normal">Grade min.</th>
              <th className="py-2.5 pr-4 text-right font-normal">Volume min. (kg)</th>
              <th className="py-2.5 pr-4 text-right font-normal">Radius</th>
              <th className="py-2.5 pr-4 text-right font-normal">Harga</th>
              <th className="py-2.5 pr-4 font-normal">Status</th>
              <th className="py-2.5 font-normal">
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {needs.map((n) => (
              <tr key={n.id} className="border-b border-line">
                <td className="py-2 pr-4">
                  {n.buyerUnit.name}
                  {n.buyerUnit.isTest ? <span className="text-graphite"> (uji)</span> : null}
                </td>
                <td className="py-2 pr-4">{n.category.name}</td>
                <td className="py-2 pr-4">{n.minGrade}</td>
                <td className="num py-2 pr-4 text-right">{kg(n.minVolumeG, 0)}</td>
                <td className="num py-2 pr-4 text-right">{n.radiusKm} km</td>
                <td className="num py-2 pr-4 text-right">{rupiah(n.pricePerKg)}</td>
                <td className="py-2 pr-4">
                  <StatusBadge status={n.active ? "ACTIVE" : "CANCELLED"} label={n.active ? "Aktif" : "Nonaktif"} />
                </td>
                <td className="py-2 text-right">
                  <Button variant="ghost" size="sm" loading={toggling === n.id} onClick={() => toggle(n)}>
                    {n.active ? "Nonaktifkan" : "Aktifkan"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
