import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

/**
 * Inferensi computer vision di dalam Next.js dengan onnxruntime-node.
 * Sesi dimuat sekali saat pertama dipakai dan dipakai ulang untuk setiap permintaan.
 * Bila berkas model belum ada, fungsi mengembalikan suggest=false dan operator memilih sendiri.
 */

type OrtModule = typeof import("onnxruntime-node");
type Session = import("onnxruntime-node").InferenceSession;

type Loaded = { session: Session; labels: string[]; version: string; ort: OrtModule };

let loading: Promise<Loaded | null> | null = null;
let loadError: string | null = null;

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const SIZE = 224;

export function cvPaths() {
  const modelPath = path.resolve(process.env.CV_MODEL_PATH || "./models/cv-v1.onnx");
  const labelsPath = path.resolve(process.env.CV_LABELS_PATH || "./models/labels.json");
  return { modelPath, labelsPath, version: path.basename(modelPath).replace(/\.onnx$/i, "") };
}

export function confidenceMin() {
  const v = Number(process.env.CV_CONFIDENCE_MIN ?? "0.6");
  return Number.isFinite(v) ? v : 0.6;
}

async function load(): Promise<Loaded | null> {
  const { modelPath, labelsPath, version } = cvPaths();
  if (!existsSync(modelPath) || !existsSync(labelsPath)) {
    loadError = `Model belum tersedia di ${path.relative(process.cwd(), modelPath)}`;
    return null;
  }
  try {
    const ort = (await import("onnxruntime-node")) as OrtModule;
    const session = await ort.InferenceSession.create(modelPath);
    const raw = JSON.parse(readFileSync(labelsPath, "utf8"));
    const labels: string[] = Array.isArray(raw) ? raw : raw.labels;
    loadError = null;
    return { session, labels, version, ort };
  } catch (e) {
    loadError = `Gagal memuat model: ${(e as Error).message}`;
    console.error("[cv]", loadError);
    return null;
  }
}

export async function getModel() {
  if (!loading) loading = load();
  const m = await loading;
  if (!m) loading = null; // coba lagi pada permintaan berikutnya (mis. model baru disalin)
  return m;
}

export async function cvStatus() {
  const m = await getModel();
  return m
    ? { loaded: true as const, version: m.version, labels: m.labels, threshold: confidenceMin() }
    : { loaded: false as const, reason: loadError, threshold: confidenceMin() };
}

async function preprocess(input: Buffer): Promise<Float32Array> {
  const { data } = await sharp(input)
    .rotate()
    .removeAlpha()
    .resize(SIZE, SIZE, { fit: "cover", position: "centre" })
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const plane = SIZE * SIZE;
  const out = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) {
      out[c * plane + i] = (data[i * 3 + c] / 255 - MEAN[c]) / STD[c];
    }
  }
  return out;
}

function softmax(logits: Float32Array | number[]): number[] {
  const arr = Array.from(logits);
  const max = Math.max(...arr);
  const exps = arr.map((v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / sum);
}

export type CvPrediction = {
  top: { label: string; p: number }[];
  suggest: boolean;
  modelVersion: string | null;
  latencyMs: number | null;
  reason?: string;
};

export async function classify(input: Buffer): Promise<CvPrediction> {
  const m = await getModel();
  if (!m) return { top: [], suggest: false, modelVersion: null, latencyMs: null, reason: loadError ?? "Model belum dimuat" };
  const t0 = performance.now();
  const tensorData = await preprocess(input);
  const tensor = new m.ort.Tensor("float32", tensorData, [1, 3, SIZE, SIZE]);
  const feeds: Record<string, import("onnxruntime-node").Tensor> = { [m.session.inputNames[0]]: tensor };
  const result = await m.session.run(feeds);
  const output = result[m.session.outputNames[0]];
  const values = output.data as Float32Array;
  // Model diekspor mengeluarkan logit; bila sudah probabilitas (jumlah ≈ 1) softmax tetap aman setelah dinormalkan.
  const sum = Array.from(values).reduce((a, b) => a + b, 0);
  const allPositive = Array.from(values).every((v) => v >= 0);
  const probs = allPositive && Math.abs(sum - 1) < 1e-3 ? Array.from(values) : softmax(values);
  const ranked = probs
    .map((p, i) => ({ label: m.labels[i] ?? `kelas_${i}`, p: Math.round(p * 10_000) / 10_000 }))
    .sort((a, b) => b.p - a.p)
    .slice(0, 3);
  const latencyMs = Math.round(performance.now() - t0);
  return { top: ranked, suggest: (ranked[0]?.p ?? 0) >= confidenceMin(), modelVersion: m.version, latencyMs };
}
