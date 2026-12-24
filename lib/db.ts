import { PrismaClient, Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    // Galat dicetak oleh pemanggilnya. Prisma tidak ikut mencetak, karena uji neraca sengaja mencoba data yang harus ditolak.
    log: process.env.NODE_ENV === "test" ? [] : ["warn"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export type Tx = Prisma.TransactionClient;
export { Prisma };
