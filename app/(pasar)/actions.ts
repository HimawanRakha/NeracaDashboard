"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSessionUser, userActor } from "@/lib/auth";
import { withTx } from "@/lib/audit";
import { AppError } from "@/lib/errors";
import { addToCart, cancelOrder, checkout, removeFromCart } from "@/lib/market/orders";

export type ActionState = { ok: boolean; message: string | null; error: string | null };

async function buyer() {
  const user = await getSessionUser();
  if (!user) return { error: "Masuk sebagai pembeli untuk memakai keranjang." } as const;
  if (user.role !== "BUYER" || !user.unitId) return { error: "Keranjang hanya untuk akun pembeli (pengepul atau recycler)." } as const;
  return { user, unitId: user.unitId } as const;
}

function message(e: unknown): string {
  if (e instanceof AppError) return e.message;
  console.error(e);
  return "Terjadi kesalahan di server. Coba lagi sebentar lagi.";
}

/** Tambah satu atau beberapa barang (kolom "qr", boleh berulang) ke keranjang. */
export async function addToCartAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const b = await buyer();
  if ("error" in b) return { ok: false, message: null, error: b.error ?? null };
  const qrs = form.getAll("qr").map(String).filter(Boolean);
  try {
    const n = await addToCart(b.user.id, qrs);
    revalidatePath("/", "layout");
    return { ok: true, message: n > 1 ? `${n} barang masuk keranjang` : "Masuk keranjang", error: null };
  } catch (e) {
    return { ok: false, message: null, error: message(e) };
  }
}

export async function removeFromCartAction(form: FormData) {
  const b = await buyer();
  if ("error" in b) return;
  await removeFromCart(b.user.id, String(form.get("qr") ?? ""));
  revalidatePath("/keranjang");
}

/** Membuat pesanan dari barang terpilih; satu pesanan per toko. */
export async function checkoutAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const b = await buyer();
  if ("error" in b) return { ok: false, message: null, error: b.error ?? null };
  const qrs = form.getAll("qr").map(String).filter(Boolean);
  const plans: Record<string, { pickupDate: Date | null; note: string | null }> = {};
  for (const [k, v] of form.entries()) {
    const m = k.match(/^(pickup|note)_(.+)$/);
    if (!m) continue;
    plans[m[2]] ??= { pickupDate: null, note: null };
    if (m[1] === "pickup" && v) plans[m[2]].pickupDate = new Date(`${v}T09:00:00+07:00`);
    if (m[1] === "note") plans[m[2]].note = String(v).slice(0, 300);
  }
  let codes: string[];
  try {
    const orders = await withTx((tx, audit) => checkout(tx, audit, { actor: userActor(b.user), userId: b.user.id, buyerUnitId: b.unitId, qrs, plans }));
    codes = orders.map((o) => o.code);
  } catch (e) {
    return { ok: false, message: null, error: message(e) };
  }
  revalidatePath("/", "layout");
  redirect(codes.length === 1 ? `/pesanan/${codes[0]}?baru=1` : `/pesanan?baru=${codes.length}`);
}

export async function cancelOrderByBuyerAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const b = await buyer();
  if ("error" in b) return { ok: false, message: null, error: b.error ?? null };
  const code = String(form.get("code") ?? "");
  try {
    await withTx((tx, audit) => cancelOrder(tx, audit, { actor: userActor(b.user), code, by: { buyerUnitId: b.unitId }, reason: String(form.get("reason") ?? "Dibatalkan pembeli") }));
  } catch (e) {
    return { ok: false, message: null, error: message(e) };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Pesanan dibatalkan. Barang kembali dijual di toko.", error: null };
}
