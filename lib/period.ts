/** Periode dihitung dalam zona waktu tampilan (WIB, UTC+7) tetapi batasnya disimpan sebagai UTC. */
export const DISPLAY_TZ = process.env.DISPLAY_TZ || "Asia/Jakarta";
const OFFSET_MS = 7 * 60 * 60 * 1000; // WIB tidak memakai musim panas

export function monthKey(d: Date): string {
  const local = new Date(d.getTime() + OFFSET_MS);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function quarterKey(d: Date): string {
  const local = new Date(d.getTime() + OFFSET_MS);
  return `${local.getUTCFullYear()}-Q${Math.floor(local.getUTCMonth() / 3) + 1}`;
}

/** Batas awal–akhir (UTC) sebuah bulan WIB, contoh "2026-12". */
export function monthRange(key: string): { start: Date; end: Date } {
  const [y, m] = key.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1) - OFFSET_MS);
  const end = new Date(Date.UTC(y, m, 1) - OFFSET_MS);
  return { start, end };
}

export function quarterRange(key: string): { start: Date; end: Date } {
  const [y, q] = key.split("-Q").map(Number);
  const start = new Date(Date.UTC(y, (q - 1) * 3, 1) - OFFSET_MS);
  const end = new Date(Date.UTC(y, q * 3, 1) - OFFSET_MS);
  return { start, end };
}

export function isQuarterKey(s: string) {
  return /^\d{4}-Q[1-4]$/.test(s);
}

export function recentMonths(n: number, from = new Date()): string[] {
  const out: string[] = [];
  const local = new Date(from.getTime() + OFFSET_MS);
  let y = local.getUTCFullYear();
  let m = local.getUTCMonth() + 1;
  for (let i = 0; i < n; i++) {
    out.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m--;
    if (m === 0) {
      m = 12;
      y--;
    }
  }
  return out;
}
