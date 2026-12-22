import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sellerStock } from "@/lib/market/queries";
import { TimbangPos, type ReceiptLine } from "./timbang-pos";

export const metadata: Metadata = { title: "Kasir" };
export const dynamic = "force-dynamic";

/** Awal hari ini dalam WIB. */
function startOfTodayWib(): Date {
  const now = new Date(Date.now() + 7 * 3_600_000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 7 * 3_600_000);
}

export default async function KasirPage() {
  const user = await getSessionUser();
  if (!user || user.role !== "OPERATOR" || !user.unitId) redirect("/");
  const unit = await prisma.unit.findUnique({ where: { id: user.unitId }, select: { name: true } });
  const since = startOfTodayWib();
  const today: ReceiptLine[] = (await sellerStock(user.unitId))
    .filter((l) => new Date(l.listedAt) >= since)
    .map((l) => ({ qr: l.qr, category: l.category, grade: l.grade, weightG: l.weightG, pricePerKg: l.pricePerKg, total: l.total, listedAt: l.listedAt }));
  return <TimbangPos storeName={unit?.name ?? "Toko"} initial={today} />;
}
