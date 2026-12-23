"use client";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: unknown) {
    super(message);
  }
}

/** Pemanggil API dari peramban; galat diubah menjadi pesan berbahasa Indonesia dari server. */
export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      ...rest,
      headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Tidak tersambung ke server CycleSale. Periksa Wi-Fi atau data seluler, lalu coba lagi.");
  }
  const text = await res.text();
  const data = text ? (() => { try { return JSON.parse(text); } catch { return null; } })() : null;
  if (!res.ok) {
    const e = data?.error;
    if (res.status === 401) throw new ApiError(401, "UNAUTHORIZED", "Sesi Anda berakhir. Muat ulang halaman lalu masuk kembali.");
    throw new ApiError(res.status, e?.code ?? "ERROR", e?.message ?? `Permintaan gagal (${res.status})`, e?.details);
  }
  return data as T;
}
