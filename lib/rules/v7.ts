import type { CheckStatus } from "@prisma/client";

/**
 * V7 — waktu terima lebih awal dari waktu kirim → Perlu Dicek.
 * Waktu diambil dari pembacaan timbangan (jam stasiun bila tersinkron NTP).
 */
export function evaluateV7(
  send: { at: Date; clockSynced: boolean },
  receive: { at: Date; clockSynced: boolean },
) {
  const gapSec = Math.round((receive.at.getTime() - send.at.getTime()) / 1000);
  const status: CheckStatus = gapSec < 0 ? "NEEDS_REVIEW" : "PASS";
  return {
    status,
    detail: {
      sendAt: send.at.toISOString(),
      receiveAt: receive.at.toISOString(),
      gapSec,
      sendClockSynced: send.clockSynced,
      receiveClockSynced: receive.clockSynced,
    },
  };
}
