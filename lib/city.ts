/** Peta skematik Surabaya: garis kota disederhanakan, cukup untuk membaca letak dan arah. */
import type { Point } from "./geo";

const OUTLINE: [number, number][] = [
  [112.592, -7.252], [112.6, -7.226], [112.622, -7.212], [112.65, -7.206], [112.676, -7.212], [112.698, -7.204], [112.718, -7.196], [112.738, -7.194], [112.757, -7.2], [112.774, -7.203], [112.786, -7.212], [112.796, -7.228],
  [112.808, -7.242], [112.824, -7.254], [112.836, -7.274], [112.842, -7.298], [112.846, -7.322], [112.838, -7.34], [112.812, -7.348], [112.786, -7.35], [112.762, -7.346], [112.742, -7.353], [112.72, -7.352], [112.7, -7.35], [112.682, -7.346],
  [112.664, -7.34], [112.646, -7.334], [112.63, -7.326], [112.618, -7.31], [112.604, -7.3], [112.596, -7.28],
];
const RIVER: [number, number][] = [[112.682, -7.346], [112.7, -7.332], [112.716, -7.318], [112.73, -7.303], [112.737, -7.288], [112.744, -7.272], [112.742, -7.256], [112.738, -7.24], [112.739, -7.222], [112.736, -7.204]];

export const CITY_VIEW = { w: 1000, h: 640 };
const LNG0 = 112.578, LNG1 = 112.862, LAT0 = -7.18, LAT1 = -7.366;
const K = Math.cos((7.27 * Math.PI) / 180);
const S = Math.min(CITY_VIEW.w / ((LNG1 - LNG0) * K), CITY_VIEW.h / (LAT0 - LAT1));
const OX = (CITY_VIEW.w - (LNG1 - LNG0) * K * S) / 2, OY = (CITY_VIEW.h - (LAT0 - LAT1) * S) / 2;

export const project = (p: Point): [number, number] => [OX + (p.lng - LNG0) * K * S, OY + (LAT0 - p.lat) * S];

/** Garis mulus melewati titik-titik (Catmull-Rom menjadi Bezier). */
function smooth(pts: [number, number][], closed: boolean): string {
  const n = pts.length;
  const at = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${pts[0].map((v) => v.toFixed(1)).join(" ")}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${[...c1, ...c2, ...p2].map((v) => v.toFixed(1)).join(" ")}`;
  }
  return closed ? `${d}Z` : d;
}
export const CITY_PATH = smooth(OUTLINE.map(([lng, lat]) => project({ lat, lng })), true);
export const RIVER_PATH = smooth(RIVER.map(([lng, lat]) => project({ lat, lng })), false);
