/**
 * V6 — satu pembacaan dipakai untuk dua transaksi → Ditolak.
 * Ditegakkan atomik oleh consumeReading():
 *   UPDATE "Reading" SET "usedBy" = $1, "usedAt" = now() WHERE id = $2 AND "usedBy" IS NULL RETURNING id;
 * Nol baris berarti pembacaan sudah dipakai dan transaksi dibatalkan dengan READING_ALREADY_USED.
 * Kolom unik Batch.initialReadingId, Lot.readingId, Handoff.sendReadingId dan receiveReadingId
 * menjadi pengaman kedua di tingkat basis data.
 */
export { consumeReading as enforceV6 } from "../readings";
export const V6_ERROR_CODE = "READING_ALREADY_USED";
