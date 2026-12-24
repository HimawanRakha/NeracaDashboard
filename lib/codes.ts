import { randomInt } from "node:crypto";
import QRCode from "qrcode";
import { CODE_ALPHABET } from "./resi";
export { CODE_ALPHABET, normalizeResi } from "./resi";

// Tanpa huruf dan angka yang mudah tertukar (0/O, 1/I/L, U/V) agar mudah dibaca dan diketik.
export type CodeKind = "STR" | "PSN" | "CS" | "RCN" | "UJI" | "IMP";
const LENGTH: Record<CodeKind, number> = { STR: 6, PSN: 6, CS: 8, RCN: 6, UJI: 5, IMP: 6 };

export function randomCode(kind: CodeKind, rand: (n: number) => number = randomInt): string {
  let s = "";
  for (let i = 0; i < LENGTH[kind]; i++) s += CODE_ALPHABET[rand(CODE_ALPHABET.length)];
  return `${kind}-${s}`;
}


export function qrSvg(text: string, color = "#0d2b29"): Promise<string> {
  return QRCode.toString(text, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: color, light: "#00000000" } });
}
