import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Prisma } from "@prisma/client";
import type { Role } from "@prisma/client";
import { AppError, Errors } from "./errors";
import { requireUser, type SessionUser } from "./auth";
import { toJsonSafe } from "./json";

export function json(data: unknown, status = 200) {
  return NextResponse.json(toJsonSafe(data), { status });
}

/** Penanda untuk galat isian yang tidak punya kalimat sendiri di skemanya. */
const PLAIN = "belum benar";
type Issue = ZodError["issues"][number];
/** Pada pilihan bentuk (union), ambil galat dari bentuk yang paling mirip dengan yang dikirim. */
const flatIssues = (issues: Issue[]): Issue[] => issues.flatMap((i) => {
  const branches = (i as { errors?: Issue[][] }).errors;
  if (i.code !== "invalid_union" || !branches?.length) return [i];
  const near = branches.find((b) => b.some((x) => x.path.length || x.message !== PLAIN)) ?? branches[0];
  return flatIssues(near).map((x) => ({ ...x, path: [...i.path, ...x.path] }) as Issue);
});
/** Nama isian dengan bahasa sehari-hari. */
const FIELD: Record<string, string> = {
  name: "nama", unitName: "nama lembaga", email: "email", password: "kata sandi", phone: "nomor HP", address: "alamat", district: "kecamatan", lat: "lokasi di peta", lng: "lokasi di peta",
  weightG: "berat", weight: "berat", grams: "berat", loadG: "berat beban", minOrderG: "minimal pesanan", priceRp: "harga", sellPriceRp: "harga", buyPriceRp: "harga beli", amountRp: "jumlah uang",
  reason: "alasan", note: "catatan", about: "keterangan lembaga", openHours: "jam buka", moisture: "kadar air", pct: "kadar air", counts: "jumlah barang", items: "daftar barang", pickupAt: "waktu ambil",
  weight_g: "weight_g", moisture_pct: "moisture_pct", station_id: "station_id", seq: "seq", measured_at: "measured_at", stable: "stable",
};

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, ...(err.details ? { details: toJsonSafe(err.details) } : {}) } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    const issues = flatIssues(err.issues);
    const own = issues.find((i) => i.message !== PLAIN);
    const field = [...(issues[0]?.path ?? [])].reverse().map((p) => FIELD[String(p)]).find(Boolean);
    return NextResponse.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: own?.message ?? (field ? `Periksa lagi isian ${field}` : "Ada isian yang belum benar. Periksa lagi, lalu kirim ulang."),
          details: issues.map((i) => { const { path, message, code, ...rest } = i as typeof i & Record<string, unknown>; return { path: path.join("."), code, ...(message === PLAIN ? {} : { message }), ...("minimum" in rest ? { minimum: rest.minimum } : {}), ...("maximum" in rest ? { maximum: rest.maximum } : {}) }; }),
        },
      },
      { status: 400 },
    );
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    return NextResponse.json(
      { error: { code: "DUPLICATE", message: "Data dengan kunci yang sama sudah ada" } },
      { status: 409 },
    );
  }
  console.error("[api] galat tak terduga", err);
  return NextResponse.json(
    { error: { code: "INTERNAL", message: "Terjadi galat di server. Coba lagi; bila berulang, hubungi admin CycleSale." } },
    { status: 500 },
  );
}

type HandlerCtx<P> = { params: P; user: SessionUser };

/** Pembungkus Route Handler: cek sesi dan peran, ubah galat menjadi format seragam. */
export function route<P = Record<string, string>>(
  roles: Role[] | "any",
  fn: (req: NextRequest, ctx: HandlerCtx<P>) => Promise<unknown>,
) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      const user = await requireUser(roles === "any" ? undefined : roles);
      const params = (await ctx?.params) ?? ({} as P);
      const out = await fn(req, { params, user });
      if (out instanceof Response) return out;
      return json(out);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw Errors.invalid("Isi permintaan harus berupa JSON yang valid");
  }
  return schema.parse(raw, { error: () => PLAIN });
}

export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()), { error: () => PLAIN });
}

// Pembatas sederhana per alamat untuk halaman publik. Cukup untuk satu server; di belakang beberapa server pakai pembatas bersama.
const hits = new Map<string, { n: number; reset: number }>();
export function rateLimit(req: NextRequest, name: string, limit: number, windowSec: number) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "lokal";
  const key = `${name}|${ip}`;
  const now = Date.now();
  const h = hits.get(key);
  if (!h || h.reset < now) {
    hits.set(key, { n: 1, reset: now + windowSec * 1000 });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    return;
  }
  if (++h.n > limit) throw new AppError(429, "TERLALU_SERING", "Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.");
}

/** Pembungkus Route Handler untuk data yang boleh dilihat siapa saja. */
export function publicRoute<P = Record<string, string>>(name: string, fn: (req: NextRequest, ctx: { params: P }) => Promise<unknown>, limit = 60, windowSec = 60) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      rateLimit(req, name, limit, windowSec);
      const out = await fn(req, { params: (await ctx?.params) ?? ({} as P) });
      return out instanceof Response ? out : json(out);
    } catch (err) {
      return errorResponse(err);
    }
  };
}
