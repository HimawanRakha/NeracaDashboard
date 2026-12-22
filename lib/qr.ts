import { randomInt } from "node:crypto";
import QRCode from "qrcode";
import type { Tx } from "./db";

// Alfabet tanpa huruf/angka yang mudah tertukar (0/O, 1/I/L, U/V) agar mudah dibaca di stiker.
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTWXYZ";

function randomCode(len = 6) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export async function newQrCode(tx: Tx, kind: "B" | "L"): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = `NRC-${kind}-${randomCode()}`;
    const exists =
      kind === "B"
        ? await tx.batch.findUnique({ where: { qrCode: code }, select: { id: true } })
        : await tx.lot.findUnique({ where: { qrCode: code }, select: { id: true } });
    if (!exists) return code;
  }
  throw new Error("Gagal membuat kode QR unik");
}

export function normalizeQr(raw: string): string {
  const s = raw.trim().toUpperCase();
  // QR dapat berisi URL paspor, mis. https://host/p/NRC-B-XXXXXX
  const m = s.match(/NRC-[BL]-[0-9A-Z]{6}/);
  return m ? m[0] : s;
}

export function qrKind(code: string): "BATCH" | "LOT" | null {
  if (/^NRC-B-/.test(code)) return "BATCH";
  if (/^NRC-L-/.test(code)) return "LOT";
  return null;
}

export async function qrSvg(text: string): Promise<string> {
  return QRCode.toString(text, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#181818", light: "#ffffff" } });
}
