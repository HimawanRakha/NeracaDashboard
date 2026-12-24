import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { AppError, Errors } from "./errors";
import { frameQuality } from "./frame-quality";

export const photoDir = () => path.resolve(process.env.PHOTO_DIR || "./data/photos");
export const maxPhotoMb = () => Number(process.env.MAX_PHOTO_MB || 8) || 8;

const fileOf = (rel: string) => {
  const root = photoDir(), abs = path.resolve(root, rel);
  if (abs !== root && !abs.startsWith(root + path.sep)) throw Errors.notFound("Foto");
  return abs;
};

/**
 * Tempat simpan foto. Bila BLOB_READ_WRITE_TOKEN terisi (Vercel), foto masuk Vercel Blob, karena disk Vercel tidak permanen.
 * Selain itu foto ditulis ke PHOTO_DIR di disk, seperti di laptop dan Docker.
 * Foto di Blob dicatat dengan awalan "blob:" sehingga foto lama di disk tetap terbaca.
 */
const BLOB = "blob:";
const useBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
/** Store Blob dibuat "private" supaya foto hanya bisa dibuka lewat aplikasi. Isi BLOB_ACCESS=public bila store-nya publik. */
const blobAccess = (): "public" | "private" => (process.env.BLOB_ACCESS?.trim().toLowerCase() === "public" ? "public" : "private");

async function saveFile(rel: string, data: Buffer): Promise<string> {
  if (useBlob()) {
    const { put } = await import("@vercel/blob");
    const name = `foto/${rel}`;
    await put(name, data, { access: blobAccess(), contentType: "image/jpeg", addRandomSuffix: false });
    return BLOB + name;
  }
  const abs = fileOf(rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, data);
  return rel;
}

/** Menyimpan foto sebagai JPEG paling panjang 1600 piksel. Metadata, termasuk lokasi GPS, dibuang. */
export async function storePhoto(input: Buffer) {
  if (input.length > maxPhotoMb() * 1024 * 1024) throw new AppError(413, "FOTO_BESAR", `Ukuran foto lebih dari ${maxPhotoMb()} MB`);
  const bad = () => new AppError(400, "FOTO_RUSAK", "Berkas ini bukan foto yang bisa dibaca. Pakai JPG, PNG, atau WebP.");
  const open = () => sharp(input, { limitInputPixels: 80_000_000 });
  const meta = await open().metadata().catch(() => { throw bad(); });
  if (!["jpeg", "png", "webp", "avif", "heif"].includes(meta.format ?? "")) throw bad();
  const { data: jpeg, info } = await open().rotate().flatten({ background: "#ffffff" }).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer({ resolveWithObject: true }).catch(() => { throw bad(); });
  const small = await sharp(jpeg).resize(160, 120, { fit: "fill" }).greyscale().raw().toBuffer();
  const id = randomUUID(), now = new Date();
  const rel = [now.getUTCFullYear(), String(now.getUTCMonth() + 1).padStart(2, "0"), `${id}.jpg`].join("/");
  const stored = await saveFile(rel, jpeg);
  return { id, path: stored, mime: "image/jpeg", width: info.width, height: info.height, sha256: createHash("sha256").update(jpeg).digest("hex"), sharpness: frameQuality(small, 160, 120).sharpness };
}

export async function readPhoto(rel: string): Promise<Buffer> {
  if (rel.startsWith(BLOB)) {
    const { get } = await import("@vercel/blob");
    const r = await get(rel.slice(BLOB.length), { access: blobAccess() }).catch(() => null);
    if (!r || r.statusCode !== 200 || !r.stream) throw Errors.notFound("Foto");
    return Buffer.from(await new Response(r.stream).arrayBuffer());
  }
  return readFile(fileOf(rel)).catch(() => { throw Errors.notFound("Foto"); });
}

export async function dropPhoto(rel: string): Promise<void> {
  if (rel.startsWith(BLOB)) {
    const { del } = await import("@vercel/blob");
    await del(rel.slice(BLOB.length)).catch(() => undefined);
    return;
  }
  await unlink(fileOf(rel)).catch(() => undefined);
}

/** Isi foto dari permintaan: formulir dengan isian "foto", atau badan berkas langsung. */
export async function photoFromRequest(req: Request): Promise<Buffer> {
  const limit = maxPhotoMb() * 1024 * 1024;
  if (Number(req.headers.get("content-length") ?? 0) > limit + 100_000) throw new AppError(413, "FOTO_BESAR", `Ukuran foto lebih dari ${maxPhotoMb()} MB`);
  if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const f = (await req.formData()).get("foto");
    if (!(f instanceof Blob) || !f.size) throw Errors.invalid("Foto belum dipilih");
    return Buffer.from(await f.arrayBuffer());
  }
  const b = Buffer.from(await req.arrayBuffer());
  if (!b.length) throw Errors.invalid("Foto belum dipilih");
  return b;
}
