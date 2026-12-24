import { headers } from "next/headers";

/** Alamat dasar untuk QR dan tautan. Mengikuti host yang dipakai pengunjung; AUTH_URL dipakai bila dibuka lewat localhost. */
export async function baseUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const env = process.env.AUTH_URL?.replace(/\/+$/, "");
  if (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) && env && !/localhost|127\.0\.0\.1/.test(env)) return env;
  return `${h.get("x-forwarded-proto") ?? "http"}://${host}`;
}
