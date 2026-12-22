import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { orderForSeller, tolerances } from "@/lib/market/queries";
import { Counter } from "./counter";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  return { title: `Kasir ${(await params).code}` };
}

export default async function CounterPage({ params }: { params: Promise<{ code: string }> }) {
  const user = await getSessionUser();
  if (!user || user.role !== "OPERATOR" || !user.unitId) redirect("/");
  const { code } = await params;
  const o = await orderForSeller(code, user.unitId);
  if (!o) notFound();
  const [tol, unit] = await Promise.all([tolerances(), prisma.unit.findUnique({ where: { id: user.unitId }, select: { name: true, address: true } })]);
  return <Counter order={o} tolerance={tol} store={{ name: unit?.name ?? o.seller.name, address: unit?.address ?? null }} cashier={user.name} />;
}
