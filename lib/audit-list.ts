import { prisma, type Prisma } from "./db";

/** Kelompok jejak yang mudah dipilih, dari awalan nama tindakannya. */
export const AUDIT_GROUPS = [["", "Semua"], ["setoran", "Setoran"], ["stok", "Stok"], ["pesanan", "Pesanan"], ["resi", "Resi"], ["akun", "Akun"], ["lain", "Lainnya"]] as const;
const MAIN = ["setoran", "stok", "pesanan", "resi", "akun"];

export const ACTION_LABEL: Record<string, string> = {
  "setoran.dicatat": "Mencatat setoran", "setoran.dibatalkan": "Membatalkan setoran", "setoran.diimpor": "Mengimpor setoran", "setoran.impor_batal": "Membatalkan impor", "stok.harga": "Mengubah harga", "stok.opname": "Mengoreksi stok", "stok.mutu": "Menilai mutu stok",
  "pesanan.dibuat": "Membuat pesanan", "pesanan.disetujui": "Menyetujui pesanan", "pesanan.ditolak": "Menolak pesanan", "pesanan.dibatalkan": "Membatalkan pesanan", "resi.dikirim": "Mengirim barang", "resi.diterima": "Menerima barang",
  "akun.daftar": "Mendaftarkan lembaga", "akun.sandi": "Mengganti kata sandi", "akun.diverifikasi": "Memverifikasi lembaga", "akun.ditolak": "Menolak pendaftaran", "lembaga.profil": "Mengubah profil lembaga",
  "nasabah.ditambah": "Menambah nasabah", "nasabah.diubah": "Mengubah data nasabah", "tabungan.ditarik": "Mencairkan tabungan", "pembacaan.dipakai": "Memakai angka timbangan", "pembacaan.ditolak": "Menolak angka timbangan",
  "timbangan.didaftarkan": "Mendaftarkan timbangan", "timbangan.kunci": "Mengganti kunci timbangan", "timbangan.diaktifkan": "Mengaktifkan timbangan", "timbangan.dimatikan": "Mematikan timbangan",
  "aturan.diubah": "Mengubah aturan", "uji.selesai": "Menyelesaikan uji", "peringatan.ditinjau": "Meninjau peringatan", "peringatan.selesai": "Menyelesaikan peringatan",
};

export async function auditList(opts: { group?: string; before?: bigint | null; take?: number }) {
  const take = opts.take ?? 40;
  const where: Prisma.AuditLogWhereInput = opts.group === "lain" ? { AND: MAIN.map((g) => ({ NOT: { action: { startsWith: `${g}.` } } })) } : opts.group ? { action: { startsWith: `${opts.group}.` } } : {};
  const rows = await prisma.auditLog.findMany({ where: { ...where, ...(opts.before ? { id: { lt: opts.before } } : {}) }, orderBy: { id: "desc" }, take: take + 1 });
  const ids = [...new Set(rows.filter((r) => r.actorType === "USER").map((r) => r.actorId))];
  const users = new Map((await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, unit: { select: { name: true } } } })).map((u) => [u.id, u]));
  return {
    more: rows.length > take,
    rows: rows.slice(0, take).map((r) => {
      const u = users.get(r.actorId);
      return { id: r.id.toString(), at: r.at, action: r.action, label: ACTION_LABEL[r.action] ?? r.action, by: r.actorType === "STATION" ? `Timbangan ${r.actorId}` : u?.name ?? "Sistem", unit: u?.unit?.name ?? null, objectType: r.objectType, objectId: r.objectId, before: r.before as Record<string, unknown> | null, after: r.after as Record<string, unknown> | null, hash: r.hash.slice(0, 10) };
    }),
  };
}
export type AuditRow = Awaited<ReturnType<typeof auditList>>["rows"][number];
