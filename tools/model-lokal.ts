/**
 * Model lokal untuk menilai foto sampel saat tidak ada internet.
 *
 *   npm run model:unduh   mengunduh CLIP ViT-B/32 (lisensi MIT, 89 MB) ke models/clip-vision.onnx lalu memeriksa sidiknya
 *   npm run model:teks    menghitung ulang models/clip-teks.json setelah kalimat pembandingnya diubah
 */
import { createHash } from "node:crypto";
import { createReadStream, existsSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import * as ort from "onnxruntime-node";
import { CLIP_TEXT } from "@/lib/quality/clip-prompts";

const REV = "6b7c523703ae26e39be4b03774966f8571c7f523";
const BASE = `https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/${REV}`;
const VISION = { url: `${BASE}/onnx/vision_model_quantized.onnx`, sha: "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299" };
const TEXT = { url: `${BASE}/onnx/text_model_quantized.onnx`, sha: "73baab855d406190da9faa498cfedf65f15cf309f4cc7385b7b032e6d08e5c3a" };

const hashOf = (file: string) => new Promise<string>((ok, no) => { const h = createHash("sha256"); createReadStream(file).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", no); });

async function download(file: string, src: { url: string; sha: string }) {
  if (existsSync(file) && (await hashOf(file)) === src.sha) return console.log(`Sudah ada: ${file}`);
  await mkdir(path.dirname(file), { recursive: true });
  console.log(`Mengunduh ${src.url}`);
  const res = await fetch(src.url);
  if (!res.ok) throw new Error(`Unduhan gagal: ${res.status}`);
  await writeFile(`${file}.tmp`, Buffer.from(await res.arrayBuffer()));
  if ((await hashOf(`${file}.tmp`)) !== src.sha) throw new Error("Sidik berkas tidak cocok, unduhan tidak dipakai");
  await rename(`${file}.tmp`, file);
  console.log(`Tersimpan: ${file}`);
}

/** Pemecah kata CLIP (BPE) secukupnya untuk kalimat Inggris huruf kecil. */
function tokenizer(json: { model: { vocab: Record<string, number>; merges: string[] } }) {
  const rank = new Map(json.model.merges.map((m, i) => [m, i]));
  const vocab = json.model.vocab;
  const bpe = (word: string) => {
    let parts = [...word.slice(0, -1), `${word.at(-1)}</w>`];
    for (;;) {
      let best = -1, low = Infinity;
      for (let i = 0; i < parts.length - 1; i++) { const r = rank.get(`${parts[i]} ${parts[i + 1]}`); if (r !== undefined && r < low) { low = r; best = i; } }
      if (best < 0) return parts;
      parts = [...parts.slice(0, best), parts[best] + parts[best + 1], ...parts.slice(best + 2)];
    }
  };
  return (text: string) => {
    const words = text.toLowerCase().match(/[a-z]+|[0-9]|[^\sa-z0-9]+/g) ?? [];
    const ids = words.flatMap(bpe).map((t) => { const id = vocab[t]; if (id === undefined) throw new Error(`Potongan kata tidak dikenal: ${t}`); return id; });
    return [vocab["<|startoftext|>"], ...ids, vocab["<|endoftext|>"]];
  };
}

async function buildText(folder: string) {
  const modelFile = path.join(folder, "text.onnx"), tokenFile = path.join(folder, "tokenizer.json");
  await download(modelFile, TEXT);
  if (!existsSync(tokenFile)) await writeFile(tokenFile, Buffer.from(await (await fetch(`${BASE}/tokenizer.json`)).arrayBuffer()));
  const encode = tokenizer(JSON.parse(await readFile(tokenFile, "utf8")));
  const session = await ort.InferenceSession.create(modelFile);
  const vectors: Record<string, string> = {};
  for (const [key, sentences] of Object.entries(CLIP_TEXT)) {
    const sum = new Float32Array(512);
    for (const s of sentences) {
      const ids = encode(s);
      const feeds: Record<string, ort.Tensor> = { input_ids: new ort.Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, ids.length]) };
      if (session.inputNames.includes("attention_mask")) feeds.attention_mask = new ort.Tensor("int64", BigInt64Array.from(ids.map(() => 1n)), [1, ids.length]);
      const out = (await session.run(feeds)).text_embeds.data as Float32Array;
      const len = Math.hypot(...out);
      for (let i = 0; i < 512; i++) sum[i] += out[i] / len;
    }
    const len = Math.hypot(...sum);
    vectors[key] = Buffer.from(sum.map((x) => x / len).buffer).toString("base64");
  }
  const file = path.resolve("models/clip-teks.json");
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ model: "openai/clip-vit-base-patch32", revision: REV, vectors }, null, 1) + "\n");
  console.log(`Tersimpan: ${file} (${Object.keys(vectors).length} pembanding)`);
}

async function main() {
  const [cmd, folder] = process.argv.slice(2);
  if (cmd === "unduh") return download(path.resolve(process.env.CLIP_MODEL_PATH || "models/clip-vision.onnx"), VISION);
  if (cmd === "teks") return buildText(folder ? path.resolve(folder) : path.join(tmpdir(), "cyclesale-clip"));
  console.log("Perintah: unduh | teks [folder]");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
