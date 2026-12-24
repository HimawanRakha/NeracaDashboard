/**
 * Paling banyak 8 kata sandi salah per email dalam 10 menit.
 * Dihitung di tempat kata sandi diperiksa, jadi berlaku untuk formulir masuk maupun alamat bawaan Auth.js.
 */
export const LOGIN_TRIES = 8;
const WINDOW_MS = 600_000;
const KEEP = 5_000;

type Try = { n: number; reset: number };
// Halaman dan API dirakit terpisah, jadi hitungannya disimpan di satu tempat bersama.
const shared = globalThis as unknown as { cyclesaleLogin?: Map<string, Try> };
const tries = (shared.cyclesaleLogin ??= new Map<string, Try>());

export function loginBlocked(email: string, now = Date.now()): boolean {
  const t = tries.get(email);
  return Boolean(t && t.reset > now && t.n >= LOGIN_TRIES);
}

export function loginFailed(email: string, now = Date.now()): void {
  const t = tries.get(email);
  if (t && t.reset > now) { t.n++; return; }
  tries.delete(email);
  if (tries.size >= KEEP) for (const [k, v] of tries) if (v.reset <= now || tries.size >= KEEP) tries.delete(k);
  tries.set(email, { n: 1, reset: now + WINDOW_MS });
}

export function loginPassed(email: string): void {
  tries.delete(email);
}
