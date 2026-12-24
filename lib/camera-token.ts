import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Tautan kamera untuk HP. Tidak perlu masuk akun: isinya hanya izin mengirim foto ke satu pemeriksaan,
 * berlaku 15 menit, dan ditandatangani supaya tidak bisa dibuat orang lain.
 */
export const CAMERA_TTL_SEC = 15 * 60;

const sign = (body: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`kamera|${body}`).digest("base64url").slice(0, 27);

export function cameraToken(checkId: string, now = Date.now()) {
  if (!process.env.AUTH_SECRET) throw new Error("AUTH_SECRET belum diisi");
  const until = Math.floor(now / 1000) + CAMERA_TTL_SEC;
  const body = `${checkId}.${until.toString(36)}`;
  return { token: `${body}.${sign(body)}`, until: new Date(until * 1000) };
}

export function readCameraToken(token: string, now = Date.now()): { checkId: string; until: Date } | null {
  const p = token.split(".");
  if (p.length !== 3 || !process.env.AUTH_SECRET) return null;
  const body = `${p[0]}.${p[1]}`;
  const a = Buffer.from(sign(body)), b = Buffer.from(p[2]);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const until = parseInt(p[1], 36) * 1000;
  return Number.isFinite(until) && until > now ? { checkId: p[0], until: new Date(until) } : null;
}
