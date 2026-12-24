/** Periode dihitung dalam WIB (UTC+7) tetapi batasnya disimpan sebagai UTC. */
const OFFSET_MS = 7 * 60 * 60 * 1000; // WIB tidak memakai musim panas

export function monthKey(d: Date): string {
  const local = new Date(d.getTime() + OFFSET_MS);
  return `${local.getUTCFullYear()}-${String(local.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Awal hari WIB, dinyatakan dalam UTC. */
export function dayStart(d = new Date()): Date {
  return new Date(Math.floor((d.getTime() + OFFSET_MS) / 86_400_000) * 86_400_000 - OFFSET_MS);
}
/** Tanggal WIB, contoh "2026-12-24". */
export function dayKey(d: Date): string {
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Batas awal–akhir (UTC) sebuah bulan WIB, contoh "2026-12". */
export function monthRange(key: string): { start: Date; end: Date } {
  const [y, m] = key.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1) - OFFSET_MS);
  const end = new Date(Date.UTC(y, m, 1) - OFFSET_MS);
  return { start, end };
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
