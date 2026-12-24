// Studio render CycleSale: node render.mjs <adegan> [--w 1200] [--h 1200] [--spp 256] [--out nama] [--flat]
// Menjalankan path tracer WebGPU di Microsoft Edge (GPU laptop), lalu menyusun gambar transparan + bayangan.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../package.json"));
const esbuild = require("esbuild");
const { chromium } = require("playwright-core");
const { compose } = await import("./compose.mjs");

const args = process.argv.slice(2);
const names = args.filter((a, i) => !a.startsWith("--") && !(args[i - 1] ?? "").startsWith("--"));
const opt = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i < 0 ? d : args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true;
};
const outDir = path.resolve(here, String(opt("dir", "out")));
await mkdir(outDir, { recursive: true });

const bundle = await esbuild.build({
  entryPoints: [path.join(here, "src/main.js")],
  bundle: true,
  format: "esm",
  write: false,
  target: "es2022",
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "error",
});
const js = bundle.outputFiles[0].contents;
const saved = new Map();

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  if (url.pathname === "/") return res.setHeader("content-type", "text/html").end(`<!doctype html><body style="margin:0;background:#fff"><canvas id="c"></canvas><script type="module" src="/main.js"></script>`);
  if (url.pathname === "/main.js") return res.setHeader("content-type", "text/javascript").end(js);
  if (url.pathname.startsWith("/w/")) {
    const f = path.join(here, "node_modules/oidn-weights", path.basename(url.pathname));
    return res.setHeader("content-type", "application/octet-stream").end(await readFile(f));
  }
  if (url.pathname.startsWith("/brand/")) return res.setHeader("content-type", "image/png").end(await readFile(path.join(here, "../../public/brand", path.basename(url.pathname))));
  if (url.pathname === "/save") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    saved.set(url.searchParams.get("k"), Buffer.concat(chunks));
    return res.end("ok");
  }
  res.statusCode = 404;
  res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist", "--enable-features=Vulkan", "--disable-gpu-watchdog"],
});
const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
let gpuErrors = 0;
page.on("console", (m) => {
  const t = m.text();
  // Galat GPU berulang di setiap bingkai; cukup tampilkan sekali lalu hentikan.
  if (t.includes("GPUValidationError") || t.startsWith("[Invalid") || t.includes("[Invalid ")) {
    if (gpuErrors++ === 0) console.log(t.slice(0, 600));
    if (gpuErrors === 40) { console.log("Berhenti: GPU menolak perintah render."); process.exit(1); }
    return;
  }
  if (m.type() === "error" || t.startsWith("[r]") || opt("verbose", false)) console.log(t.slice(0, 600));
});
page.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 800)));

try {
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 30_000 });
  for (const name of names) {
    const t0 = Date.now();
    const cfg = {
      name,
      w: Number(opt("w", 0)) || undefined,
      h: Number(opt("h", 0)) || undefined,
      spp: Number(opt("spp", 128)),
      scale: Number(opt("scale", 1)),
      flat: opt("flat", false) === true,
      denoise: opt("raw", false) !== true,
    };
    const info = await page.evaluate((c) => window.runScene(c), cfg);
    const base = path.join(outDir, String(opt("out", name)));
    const png = await compose(info, saved, { half: opt("half", false) === true });
    await writeFile(`${base}.png`, png);
    saved.clear();
    console.log(`${name}: ${info.w}x${info.h} spp ${info.spp} tri ${info.tris} → ${((Date.now() - t0) / 1000).toFixed(1)} dtk (${info.log.join(", ")})`);
  }
} finally {
  await browser.close();
  server.close();
}
