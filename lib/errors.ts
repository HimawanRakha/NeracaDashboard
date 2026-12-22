/**
 * Galat domain dengan kode stabil dan pesan berbahasa Indonesia.
 * Route Handler mengubahnya menjadi {"error": {"code", "message"}} dengan kode HTTP yang sesuai.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const Errors = {
  unauthorized: () => new AppError(401, "UNAUTHORIZED", "Masuk terlebih dahulu untuk melanjutkan"),
  forbidden: () => new AppError(403, "FORBIDDEN", "Peran Anda tidak memiliki akses ke data ini"),
  notFound: (what: string) => new AppError(404, "NOT_FOUND", `${what} tidak ditemukan`),
  invalid: (message: string, details?: unknown) => new AppError(400, "INVALID_INPUT", message, details),
  readingUsed: () =>
    new AppError(409, "READING_ALREADY_USED", "Berat ini sudah dipakai untuk transaksi lain"),
  readingStale: () =>
    new AppError(
      409,
      "READING_STALE",
      "Pembacaan timbangan sudah terlalu lama. Timbang ulang lalu tekan “Gunakan berat ini”.",
    ),
  qrUnknown: (qr: string) => new AppError(404, "QR_UNKNOWN", `Kode QR ${qr} tidak dikenal sistem`),
  conflict: (code: string, message: string, details?: unknown) =>
    new AppError(409, code, message, details),
  unprocessable: (code: string, message: string, details?: unknown) =>
    new AppError(422, code, message, details),
};
