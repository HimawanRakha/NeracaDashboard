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
  const abs = fileOf(rel);
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, jpeg);
  return { id, path: rel, mime: "image/jpeg", width: info.width, height: info.height, sha256: createHash("sha256").update(jpeg).digest("hex"), sharpness: frameQuality(small, 160, 120).sharpness };
}

export const readPhoto = (rel: string) => readFile(fileOf(rel)).catch(() => { throw Errors.notFound("Foto"); });
export const dropPhoto = (rel: string) => unlink(fileOf(rel)).catch(() => undefined);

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
