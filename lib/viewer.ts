import type { Viewer } from "@/components/market/add-to-cart";
import { BUYER_ROLES } from "./access";
import type { SessionUser } from "./auth";
import { prisma } from "./db";

/** Siapa yang sedang melihat pasar: menentukan tombol beli dan titik hitung jarak. */
export async function viewerOf(user: SessionUser | null): Promise<Viewer> {
  if (!user) return { role: null, unitId: null, lat: null, lng: null, district: null };
  const unit = user.unitId ? await prisma.unit.findUnique({ where: { id: user.unitId }, select: { lat: true, lng: true, district: true } }) : null;
  return { role: BUYER_ROLES.includes(user.role) ? "beli" : "lain", unitId: user.unitId, lat: unit?.lat ?? null, lng: unit?.lng ?? null, district: unit?.district ?? null };
}
