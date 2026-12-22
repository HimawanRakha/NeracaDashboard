import type { CheckStatus } from "@prisma/client";

/**
 * V1 — |berat kirim − berat terima| ÷ berat kirim > toleransi susut kategori → Perlu Dicek.
 * Semua angka dalam gram dan basis poin (1 bp = 0,01%) agar tidak ada galat pembulatan.
 */
export function evaluateV1(sendG: number, receiveG: number, toleranceBp: number) {
  const deltaG = receiveG - sendG;
  const deltaBp = sendG > 0 ? Math.round((Math.abs(deltaG) * 10_000) / sendG) : 10_000;
  const status: CheckStatus = deltaBp > toleranceBp ? "NEEDS_REVIEW" : "PASS";
  return { status, detail: { sendG, receiveG, deltaG, deltaBp, toleranceBp } };
}
