import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { SessionUser } from "./auth";
import { prisma } from "./db";
import { AppError } from "./errors";
import { REGION } from "./geo";
import { materialBySlug } from "./materials";
import { memo } from "./memo";
import { pageUser } from "./page-user";
import { monthKey, recentMonths } from "./period";
import type { RegionFilter } from "./region";
import { readRegionQuery, REGION_COOKIE, type RegionQuery } from "./region-query";

/** Data daerah baru terbuka setelah instansinya diverifikasi admin. */
async function verified(user: SessionUser): Promise<boolean> {
  if (user.role === "ADMIN") return true;
  const u = user.unitId ? await prisma.unit.findUnique({ where: { id: user.unitId }, select: { status: true } }) : null;
  return u?.status === "AKTIF";
}

const firstMonth = memo(600_000, async () => {
  const d = await prisma.deposit.findFirst({ orderBy: { at: "asc" }, select: { at: true } });
  return monthKey(d?.at ?? new Date());
});
/** Kecamatan yang punya lembaga terdaftar, untuk pilihan saringan. */
const districts = memo(60_000, async () => (await prisma.unit.findMany({ where: { type: { in: ["BANK_SAMPAH", "TPS3R", "PENGEPUL"] } }, distinct: ["district"], select: { district: true }, orderBy: { district: "asc" } })).map((d) => d.district));

/** Bulan sebelum catatan pertama tidak ikut, supaya grafik tidak berisi baris kosong. */
export async function filterFrom(q: RegionQuery): Promise<RegionFilter> {
  const first = await firstMonth();
  const all = recentMonths(Number(q.bulan));
  const months = all.filter((m) => m >= first);
  return { months: months.length ? months : all.slice(-1), district: q.kecamatan || null, materialCode: materialBySlug(q.jenis)?.code ?? null };
}

export async function regionPage(searchParams: Promise<Record<string, string | undefined>>) {
  const user = await pageUser("PEMERINTAH", "ADMIN");
  if (!(await verified(user))) redirect("/akun");
  const [raw, jar, options] = await Promise.all([searchParams, cookies(), districts()]);
  const q = readRegionQuery(raw, jar.get(REGION_COOKIE)?.value ? decodeURIComponent(jar.get(REGION_COOKIE)!.value) : undefined);
  return { user, raw, q, filter: await filterFrom(q), options, region: REGION };
}

export async function requireRegion(user: SessionUser) {
  if (!(await verified(user))) throw new AppError(403, "BELUM_DIVERIFIKASI", "Data daerah terbuka setelah admin memverifikasi instansi Anda");
}
