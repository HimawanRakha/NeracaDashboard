/**
 * Cek cepat mutu satu bingkai kamera di HP sebelum diunggah: terlalu gelap, terlalu terang, atau buram.
 * Dihitung dari gambar kecil abu-abu (mis. 160×120) supaya ringan. Ambang awal ini kasar dan perlu
 * disetel ulang dengan foto asli dari TPS.
 */

export const DARK_MAX = 40; // rata-rata kecerahan 0–255
export const BRIGHT_MIN = 235;
export const BLUR_MAX = 60; // varians Laplacian; makin kecil makin buram

export type FrameQuality = { brightness: number; sharpness: number; problem: "gelap" | "silau" | "buram" | null };

/** `gray` berisi kecerahan 0–255 per piksel, baris demi baris. */
export function frameQuality(gray: ArrayLike<number>, width: number, height: number): FrameQuality {
  let sum = 0;
  for (let i = 0; i < gray.length; i++) sum += gray[i];
  const brightness = gray.length ? sum / gray.length : 0;

  // Varians Laplacian 4-tetangga: tepi tajam memberi nilai besar, gambar buram kecil.
  let n = 0;
  let mean = 0;
  let m2 = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const lap = gray[i - width] + gray[i + width] + gray[i - 1] + gray[i + 1] - 4 * gray[i];
      n++;
      const d = lap - mean;
      mean += d / n;
      m2 += d * (lap - mean);
    }
  }
  const sharpness = n > 1 ? m2 / (n - 1) : 0;

  const problem = brightness < DARK_MAX ? "gelap" : brightness > BRIGHT_MIN ? "silau" : sharpness < BLUR_MAX ? "buram" : null;
  return { brightness: Math.round(brightness), sharpness: Math.round(sharpness), problem };
}

/** RGBA (dari canvas) → kecerahan abu-abu. */
export function toGray(rgba: ArrayLike<number>): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba.length / 4);
  for (let i = 0, j = 0; i < rgba.length; i += 4, j++) out[j] = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
  return out;
}
