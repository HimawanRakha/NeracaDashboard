"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Grade } from "@prisma/client";
import { getSessionUser, userActor, type SessionUser } from "@/lib/auth";
import { withTx } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { acceptOrder, cancelOrder, completeOrder, createListing, updateListingPrice, weighOrderItem, withdrawListing, type WeighResult } from "@/lib/market/orders";
import { lineTotal } from "@/lib/market/catalog";
import { decisionRecord, sessionForListing } from "@/lib/capture";
import { bestShot, REASON_CODES } from "@/lib/capture-votes";

export type Result<T = null> = { ok: true; data: T } | { ok: false; error: string; code?: string };

async function cashier(): Promise<SessionUser & { unitId: string }> {
  const user = await getSessionUser();
  if (!user || user.role !== "OPERATOR" || !user.unitId) throw new AppError(403, "FORBIDDEN", "Halaman kasir hanya untuk operator TPS");
  return user as SessionUser & { unitId: string };
}

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.message, code: e.code };
    console.error(e);
    return { ok: false, error: "Terjadi kesalahan di server. Coba lagi." };
  }
}

export type NewListing = { qr: string; category: string; grade: string; weightG: number; pricePerKg: number; total: number; listedAt: string; station: string; seq: number };

/** Timbang barang: berat dari timbangan + foto + jenis + harga, lalu barang tampil di toko. */
export async function createListingAction(input: { readingId: string; photoId: string | null; category: string; grade: string; price: number; flowStartedAt: string }): Promise<Result<NewListing>> {
  return run(async () => {
    const user = await cashier();
    if (!input.photoId) throw new AppError(400, "PHOTO_REQUIRED", "Ambil foto barang dahulu agar pembeli bisa melihatnya");
    if (!["A", "B", "C"].includes(input.grade)) throw new AppError(400, "INVALID", "Pilih kualitas barang");
    const b = await withTx((tx, audit) =>
      createListing(tx, audit, {
        actor: userActor(user),
        userId: user.id,
        unitId: user.unitId,
        readingId: BigInt(input.readingId),
        photoId: input.photoId,
        categoryCode: input.category,
        grade: input.grade as Grade,
        priceRpPerKg: Math.round(input.price),
        flowStartedAt: new Date(input.flowStartedAt),
      }),
    );
    const r = await prisma.reading.findUnique({ where: { id: b.initialReadingId }, select: { stationId: true, seq: true } });
    revalidatePath("/", "layout");
    return {
      qr: b.qrCode,
      category: b.categoryCode,
      grade: b.grade,
      weightG: b.initialWeightG,
      pricePerKg: b.priceRpPerKg ?? 0,
      total: lineTotal(b.initialWeightG, b.priceRpPerKg ?? 0),
      listedAt: (b.listedAt ?? new Date()).toISOString(),
      station: r?.stationId ?? "",
      seq: r?.seq ?? 0,
    };
  });
}

/**
 * Simpan karung dari sesi foto & aduk: foto terbaik tampil di toko, semua foto + keputusan petugas
 * tersimpan sebagai data latih, dan berat diambil dari bacaan stabil terakhir.
 */
export async function createCaptureListingAction(input: {
  captureSessionId: string;
  readingId: string | null;
  category: string;
  grade: string;
  reasons: string[];
  depositorId: string | null;
  price: number;
  flowStartedAt: string;
}): Promise<Result<NewListing>> {
  return run(async () => {
    const user = await cashier();
    if (!["A", "B", "C"].includes(input.grade)) throw new AppError(400, "INVALID", "Pilih grade barang");
    const { session, shots, agg } = await sessionForListing(user, input.captureSessionId);
    const lastWithReading = [...shots].reverse().find((s) => s.readingId !== null);
    const readingId = input.readingId ?? lastWithReading?.readingId?.toString() ?? null;
    if (!readingId) throw new AppError(400, "READING_REQUIRED", "Belum ada berat stabil dari timbangan untuk karung ini");
    const photo = bestShot(shots, input.category);
    const reasons = input.reasons.filter((r) => REASON_CODES.includes(r));
    const grade = input.grade as Grade;
    const b = await withTx(async (tx, audit) => {
      const listed = await createListing(tx, audit, {
        actor: userActor(user),
        userId: user.id,
        unitId: user.unitId,
        readingId: BigInt(readingId),
        photoId: photo?.id ?? null,
        categoryCode: input.category,
        grade,
        priceRpPerKg: Math.round(input.price),
        flowStartedAt: new Date(input.flowStartedAt),
        depositorId: input.depositorId,
        cvSuggested: agg.category?.code ?? null,
      });
      const record = decisionRecord(agg, { category: input.category, grade, reasons });
      await tx.captureSession.update({ where: { id: session.id }, data: { ...record, state: "SELESAI", finishedAt: new Date(), batchId: listed.id } });
      audit.push({ actor: userActor(user), action: "capture.decide", objectType: "BATCH", objectId: listed.id, after: { captureSessionId: session.id, photos: shots.length, ...record } });
      return listed;
    });
    const r = await prisma.reading.findUnique({ where: { id: b.initialReadingId }, select: { stationId: true, seq: true } });
    revalidatePath("/", "layout");
    return {
      qr: b.qrCode,
      category: b.categoryCode,
      grade: b.grade,
      weightG: b.initialWeightG,
      pricePerKg: b.priceRpPerKg ?? 0,
      total: lineTotal(b.initialWeightG, b.priceRpPerKg ?? 0),
      listedAt: (b.listedAt ?? new Date()).toISOString(),
      station: r?.stationId ?? "",
      seq: r?.seq ?? 0,
    };
  });
}

export async function acceptOrderAction(code: string): Promise<Result> {
  return run(async () => {
    const user = await cashier();
    await withTx((tx, audit) => acceptOrder(tx, audit, { actor: userActor(user), unitId: user.unitId, code }));
    revalidatePath("/kasir", "layout");
    return null;
  });
}

export async function rejectOrderAction(code: string, reason: string): Promise<Result> {
  return run(async () => {
    const user = await cashier();
    await withTx((tx, audit) => cancelOrder(tx, audit, { actor: userActor(user), code, by: { sellerUnitId: user.unitId }, reason: reason.trim() || "Ditolak TPS" }));
    revalidatePath("/", "layout");
    return null;
  });
}

/** Kode ambil 6 angka dari pembeli → buka meja kasir pesanan itu. */
export async function openByPickupCodeAction(_prev: { error: string | null }, form: FormData): Promise<{ error: string | null }> {
  const user = await cashier().catch(() => null);
  if (!user) return { error: "Masuk sebagai operator TPS." };
  const pin = String(form.get("pin") ?? "").replace(/\D/g, "");
  if (pin.length !== 6) return { error: "Kode ambil terdiri dari 6 angka." };
  const o = await prisma.order.findFirst({ where: { sellerUnitId: user.unitId, pickupCode: pin, status: { in: ["DISIAPKAN", "MENUNGGU"] } }, select: { code: true, status: true } });
  if (!o) return { error: "Kode tidak cocok dengan pesanan yang siap diambil di toko ini." };
  redirect(`/kasir/pesanan/${o.code}`);
}

export async function weighItemAction(input: { code: string; qr: string; readingId: string }): Promise<Result<WeighResult>> {
  return run(async () => {
    const user = await cashier();
    const r = await withTx((tx, audit) => weighOrderItem(tx, audit, { actor: userActor(user), userId: user.id, unitId: user.unitId, code: input.code, qr: input.qr, readingId: BigInt(input.readingId) }));
    revalidatePath(`/kasir/pesanan/${input.code}`);
    return r;
  });
}

export async function completeOrderAction(code: string): Promise<Result<{ total: number }>> {
  return run(async () => {
    const user = await cashier();
    const r = await withTx((tx, audit) => completeOrder(tx, audit, { actor: userActor(user), unitId: user.unitId, code }));
    revalidatePath("/", "layout");
    return r;
  });
}

export async function updatePriceAction(qr: string, price: number): Promise<Result> {
  return run(async () => {
    const user = await cashier();
    await withTx((tx, audit) => updateListingPrice(tx, audit, { actor: userActor(user), unitId: user.unitId, qr, priceRpPerKg: Math.round(price) }));
    revalidatePath("/", "layout");
    return null;
  });
}

export async function withdrawAction(qr: string): Promise<Result> {
  return run(async () => {
    const user = await cashier();
    await withTx((tx, audit) => withdrawListing(tx, audit, { actor: userActor(user), unitId: user.unitId, qr }));
    revalidatePath("/", "layout");
    return null;
  });
}
