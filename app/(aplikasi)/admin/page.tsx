import type { Metadata } from "next";
import { ReviewQueue, UnitTable } from "@/components/admin/review-list";
import { AppHead, Section } from "@/components/app/app-head";
import { unitsForReview } from "@/lib/registration";

export const metadata: Metadata = { title: "Verifikasi lembaga" };

export default async function Page() {
  const units = await unitsForReview();
  return (
    <>
      <AppHead title="Verifikasi lembaga">Pastikan alamat dan nomornya benar sebelum stoknya tampil di pasar</AppHead>
      <ReviewQueue units={units.filter((u) => u.status === "MENUNGGU").reverse()} />
      <Section title="Lembaga terdaftar" className="pt-16"><UnitTable units={units.filter((u) => u.status !== "MENUNGGU")} /></Section>
    </>
  );
}
