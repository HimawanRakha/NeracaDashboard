/** Perkiraan stok masuk dari riwayat setoran: penghalusan eksponensial per minggu. Murni, tanpa basis data. */
export type Forecast = {
  weeklyG: number;
  /** Rata-rata meleset per minggu saat rumus ini diuji ke data yang sudah lewat. */
  errorG: number;
  weeks: number;
};

const ALPHA = 0.4;

/** `weekly` berisi total gram per minggu, dari yang paling lama ke yang terbaru. */
export function forecastWeekly(weekly: number[]): Forecast {
  const first = weekly.findIndex((g) => g > 0);
  const data = first < 0 ? [] : weekly.slice(first);
  if (!data.length) return { weeklyG: 0, errorG: 0, weeks: 0 };
  let level = data[0];
  let err = 0;
  for (let i = 1; i < data.length; i++) {
    err += Math.abs(data[i] - level);
    level = ALPHA * data[i] + (1 - ALPHA) * level;
  }
  return { weeklyG: Math.round(level), errorG: data.length > 1 ? Math.round(err / (data.length - 1)) : 0, weeks: data.length };
}

/** Berapa hari sampai stok cukup; null bila tidak tercapai dalam batas hari. */
export function daysUntil(freeG: number, needG: number, weeklyG: number, maxDays = 28): number | null {
  if (freeG >= needG) return 0;
  if (weeklyG <= 0) return null;
  const d = Math.ceil(((needG - freeG) / weeklyG) * 7);
  return d <= maxDays ? d : null;
}
