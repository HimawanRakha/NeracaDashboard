import { PrismaClient, Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // Galat dicetak oleh pemanggilnya. Prisma tidak ikut mencetak, karena uji neraca sengaja mencoba data yang harus ditolak.
    log: process.env.NODE_ENV === "test" ? [] : ["warn"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/**
 * Batas waktu satu transaksi. Di server dekat basis data, nilai bawaan pemanggil sudah cukup.
 * Dari laptop ke basis data jauh (misalnya Neon di Singapura), setiap kueri butuh waktu bolak-balik,
 * jadi seed menaikkannya lewat TX_TIMEOUT_MS.
 */
export const txTimeout = (fallback: number) => Math.max(fallback, Number(process.env.TX_TIMEOUT_MS) || 0);

export type Tx = Prisma.TransactionClient;
export { Prisma };
