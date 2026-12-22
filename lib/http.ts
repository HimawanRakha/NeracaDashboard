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

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, ...(err.details ? { details: toJsonSafe(err.details) } : {}) } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first?.path.join(".");
    return NextResponse.json(
      {
        error: {
          code: "INVALID_INPUT",
          message: field ? `Isian ${field} tidak valid: ${first.message}` : "Isi permintaan tidak valid",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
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
  return schema.parse(raw);
}

export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
}
