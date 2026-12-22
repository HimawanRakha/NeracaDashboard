import sharp from "sharp";

/**
 * pHash 64 bit: foto → abu-abu 32×32 → DCT dua dimensi → 8×8 koefisien frekuensi rendah
 * → dibandingkan dengan mediannya. Hasil berupa 16 digit heksadesimal.
 */
const N = 32;
const K = 8;

// Tabel kosinus DCT-II dihitung sekali.
const COS: number[][] = Array.from({ length: K }, (_, u) =>
  Array.from({ length: N }, (_, x) => Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N))),
);

export async function phashFromBuffer(input: Buffer): Promise<string> {
  const { data } = await sharp(input)
    .rotate()
    .greyscale()
    .resize(N, N, { fit: "fill" })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return phashFromGrey(data);
}

export function phashFromGrey(pixels: Uint8Array | Buffer): string {
  // DCT terpisah: baris lalu kolom, hanya untuk K koefisien pertama.
  const rows: number[][] = Array.from({ length: N }, () => new Array(K).fill(0));
  for (let y = 0; y < N; y++) {
    for (let u = 0; u < K; u++) {
      let s = 0;
      for (let x = 0; x < N; x++) s += pixels[y * N + x] * COS[u][x];
      rows[y][u] = s;
    }
  }
  const coeffs: number[] = [];
  for (let v = 0; v < K; v++) {
    for (let u = 0; u < K; u++) {
      let s = 0;
      for (let y = 0; y < N; y++) s += rows[y][u] * COS[v][y];
      coeffs.push(s);
    }
  }
  // Median tanpa koefisien DC agar kecerahan rata-rata tidak mendominasi.
  const sorted = coeffs.slice(1).sort((a, b) => a - b);
  const median = (sorted[31] + sorted[32]) / 2;
  let bits = 0n;
  for (let i = 0; i < 64; i++) {
    bits = (bits << 1n) | (coeffs[i] > median ? 1n : 0n);
  }
  return bits.toString(16).padStart(16, "0");
}

export function hammingDistance(a: string, b: string): number {
  let x = BigInt("0x" + a) ^ BigInt("0x" + b);
  let count = 0;
  while (x > 0n) {
    x &= x - 1n;
    count++;
  }
  return count;
}
