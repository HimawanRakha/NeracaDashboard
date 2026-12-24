/** Kode resi yang aman dipakai di peramban dan server. */
export const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTWXYZ";

/** Mengambil kode resi dari teks bebas atau isi QR (boleh berupa alamat web). */
export function normalizeResi(raw: string): string | null {
  let text = raw;
  // Tanda persen yang bukan bagian dari alamat web membuat decodeURIComponent melempar galat.
  try { text = decodeURIComponent(raw); } catch { /* pakai teks aslinya */ }
  const s = text.trim().toUpperCase().replace(/\s+/g, "");
  const m = s.match(/CS-?([0-9A-Z]{8})(?![0-9A-Z])/);
  if (m) return `CS-${m[1]}`;
  return /^[0-9A-Z]{8}$/.test(s) ? `CS-${s}` : null;
}
