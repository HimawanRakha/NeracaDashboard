/** Format tampilan: berat dari gram, waktu dalam WIB. */

export function kg(g: number | null | undefined, digits = 2): string {
  if (g === null || g === undefined || Number.isNaN(g)) return "–";
  return (g / 1000).toLocaleString("id-ID", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function tonOrKg(g: number): string {
  if (Math.abs(g) >= 1_000_000) return `${(g / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 2 })} ton`;
  return `${kg(g, Math.abs(g) >= 100_000 ? 0 : 1)} kg`;
}

/** Selisih bertanda: gram bila di bawah 1 kg, kg bila lebih besar. */
export function deltaWeight(g: number): string {
  const sign = g > 0 ? "+" : g < 0 ? "−" : "";
  const abs = Math.abs(g);
  return abs >= 1000 ? `${sign}${kg(abs)} kg` : `${sign}${abs.toLocaleString("id-ID")} g`;
}

export function pct(bp: number): string {
  return `${(bp / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
}

const TZ = "Asia/Jakarta";

export function dateTime(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return new Date(d).toLocaleString("id-ID", { timeZone: TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " WIB";
}

export function dateOnly(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return new Date(d).toLocaleDateString("id-ID", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });
}

export function timeOnly(d: Date | string | null | undefined): string {
  if (!d) return "–";
  return new Date(d).toLocaleTimeString("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function relative(d: Date | string | null | undefined): string {
  if (!d) return "belum pernah";
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 5) return "baru saja";
  if (s < 60) return `${s} detik lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

export function rupiah(n: number): string {
  return `Rp${n.toLocaleString("id-ID")}`;
}

/** Rupiah ringkas untuk sumbu dan ubin: Rp283 rb, Rp3,1 jt, Rp1,2 M. */
export function rpShort(n: number): string {
  const abs = Math.abs(n);
  const f = (v: number, d: number) => v.toLocaleString("id-ID", { maximumFractionDigits: d });
  if (abs >= 1e9) return `Rp${f(n / 1e9, 1)} M`;
  if (abs >= 1e6) return `Rp${f(n / 1e6, 1)} jt`;
  if (abs >= 1e3) return `Rp${f(n / 1e3, 0)} rb`;
  return `Rp${f(n, 0)}`;
}
/** Lama dalam jam, atau menit bila kurang dari satu jam. */
export function hours(h: number | null): string {
  if (h === null) return "–";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} menit`;
  return `${h.toLocaleString("id-ID", { maximumFractionDigits: h < 10 ? 1 : 0 })} jam`;
}

/** Selisih bertanda dari basis poin, contoh −1,2%. */
export function gapText(bp: number): string {
  const v = Math.abs(bp / 100).toLocaleString("id-ID", { maximumFractionDigits: 1 });
  return v === "0" ? "0%" : `${bp > 0 ? "+" : "−"}${v}%`;
}
/** Jarak ringkas: 850 m, 3,4 km, 21 km. */
export function kmText(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m`;
  return `${km.toLocaleString("id-ID", { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}
/** Persen bulat dari pecahan 0–1. */
export function share(x: number): string {
  return `${Math.round(x * 100)}%`;
}
/** Nama bulan dari kunci "2026-12". */
export function monthName(key: string, style: "short" | "long" = "long"): string {
  const [y, m] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("id-ID", { month: style, ...(style === "long" ? { year: "numeric" } : {}), timeZone: "UTC" });
}
