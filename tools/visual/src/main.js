import * as THREE from "three/webgpu";
import { WebGPUPathTracer, OIDNDenoiser, TRANSMISSIVE_BACKGROUND_TRANSPARENT } from "three-gpu-pathtracer/webgpu";
import { initUNetFromURL } from "oidn-webgpu";
import { SCENES } from "./scenes/index.js";
import { frameTo } from "./lib/studio.js";

const canvas = document.getElementById("c");
let renderer = null;

async function getRenderer(w, h) {
  if (!renderer) {
    // Adegan padat butuh buffer di atas batas bawaan 128 MB; minta batas yang memang didukung GPU ini.
    const lim = (await navigator.gpu.requestAdapter({ powerPreference: "high-performance" })).limits;
    const requiredLimits = { maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize, maxBufferSize: lim.maxBufferSize };
    renderer = new THREE.WebGPURenderer({ canvas, antialias: false, alpha: true, powerPreference: "high-performance", requiredLimits });
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(1);
    await renderer.init();
    const a = renderer.backend.device?.adapterInfo ?? {};
    console.log(`[r] gpu ${a.vendor ?? "?"} ${a.architecture ?? ""} ${a.description ?? ""} webgpu=${Boolean(renderer.backend.isWebGPUBackend)}`);
  }
  renderer.setSize(w, h, false);
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

const frame = () => new Promise((r) => requestAnimationFrame(r));

async function readTarget(r, target, w, h) {
  // WebGPU memberi baris yang dirapatkan ke 256 bita; buang kelebihannya.
  const px = await r.readRenderTargetPixelsAsync(target, 0, 0, w, h);
  const row = w * 4;
  const stride = px.length === row * h ? row : Math.ceil((row * 2) / 256) * 128;
  if (stride === row) return px;
  const out = new Uint16Array(row * h);
  for (let y = 0; y < h; y++) out.set(px.subarray(y * stride, y * stride + row), y * row);
  return out;
}

const save = (k, arr) => fetch(`/save?k=${k}`, { method: "POST", body: arr });

async function trace(r, scene, camera, { w, h, spp, denoise, label, log, bounces }) {
  const pt = new WebGPUPathTracer(r);
  pt.maxBounces = bounces ?? 10;
  pt.maxTransparentBounces = 24;
  pt.maxSamples = spp;
  pt.targetFrameTime = 120;
  pt.frameBudget = 1_500_000;
  pt.dynamicLowRes = false;
  pt.renderDelay = 0;
  pt.fadeDuration = 0;
  pt.filterGlossyFactor = 1;
  pt.clampIndirect = 6;
  pt.transmissiveBackground = TRANSMISSIVE_BACKGROUND_TRANSPARENT;
  let den = null;
  if (denoise) {
    den = new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: "/w/rt_hdr_alb_nrm.tza", colorWeightsUrl: "/w/rt_hdr.tza" });
    den.addEventListener("error", (e) => console.log("[r] denoise error " + e.error?.message));
    pt.setDenoiser(den);
  }
  const t0 = performance.now();
  await pt.setScene(scene, camera);
  let tCompile = 0;
  for (let i = 0; i < 200000; i++) {
    pt.renderSample();
    if (!pt.compiling && !tCompile) tCompile = performance.now() - t0;
    if (pt.complete) break;
    await frame();
  }
  const make = () => new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, colorSpace: THREE.LinearSRGBColorSpace });
  const beauty = make();
  pt.renderTo(beauty, { output: "beauty", resize: false });
  const acc = make();
  pt.renderTo(acc, { output: "accumulated", resize: false });
  const out = { beauty: await readTarget(r, beauty, w, h), acc: await readTarget(r, acc, w, h) };
  log.push(`${label}: siap ${(tCompile / 1000).toFixed(1)}s total ${((performance.now() - t0) / 1000).toFixed(1)}s`);
  beauty.dispose();
  acc.dispose();
  den?.dispose();
  pt.dispose();
  return out;
}

window.runScene = async (cfg) => {
  const build = SCENES[cfg.name];
  if (!build) throw new Error("adegan tidak dikenal: " + cfg.name);
  const s = await build();
  const w = Math.round((cfg.w ?? s.w ?? 1000) * (cfg.scale ?? 1));
  const h = Math.round((cfg.h ?? s.h ?? 1000) * (cfg.scale ?? 1));
  const r = await getRenderer(w, h);
  s.camera.aspect = w / h;
  s.camera.updateProjectionMatrix();
  if (s.fit) frameTo(s.camera, s.scene.children.filter((o) => o !== s.floor), s.fit);
  let tris = 0;
  s.scene.traverse((o) => {
    if (o.isMesh) {
      const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
      tris += n * (o.isInstancedMesh ? o.count : 1);
    }
  });
  const log = [];
  const info = { w, h, spp: cfg.spp, tris: Math.round(tris), log, ...(s.post ?? {}) };

  if (s.opaque) {
    const o = await trace(r, s.scene, s.camera, { w, h, spp: cfg.spp, denoise: cfg.denoise, label: "penuh", log, bounces: s.bounces });
    await save("obj", o.beauty);
    info.opaque = true;
    return info;
  }

  // Lintasan 1: benda dengan lantai "matte" (tak terlihat kamera, tapi tetap memantulkan cahaya).
  const floor = s.floor;
  if (floor) floor.material.matte = true;
  const a = await trace(r, s.scene, s.camera, { w, h, spp: cfg.spp, denoise: cfg.denoise, label: "benda", log, bounces: s.bounces });
  await save("obj", a.beauty);
  await save("alpha", a.acc);
  // Lintasan 2: lantai terlihat, untuk mengambil bayangannya.
  if (floor && !cfg.flat) {
    floor.material.matte = false;
    floor.material.needsUpdate = true;
    const b = await trace(r, s.scene, s.camera, { w, h, spp: Math.max(32, Math.round(cfg.spp / 2)), denoise: cfg.denoise, label: "bayangan", log, bounces: 4 });
    await save("floor", b.beauty);
    await save("falpha", b.acc);
    // Kecerahan lantai tanpa bayangan: persentil atas dari tepi gambar yang tertutup lantai.
    const f = b.beauty;
    const vals = [];
    const dec = (x) => THREE.DataUtils.fromHalfFloat(x);
    const add = (x, y) => { const j = (y * w + x) * 4; if (dec(b.acc[j + 3]) > 0.98 && dec(a.acc[j + 3]) < 0.01) vals.push((dec(f[j]) + dec(f[j + 1]) + dec(f[j + 2])) / 3); };
    for (let i = 0; i < w; i += 3) for (const y of [2, 8, 16, h - 3, h - 9, h - 17]) add(i, y);
    for (let y = 0; y < h; y += 3) for (const x of [2, 8, w - 3, w - 9]) add(x, y);
    vals.sort((x, y) => x - y);
    info.floorRef = s.floorRef ?? vals[Math.floor(vals.length * 0.6)] ?? 1;
  }
  return info;
};
window.ready = true;
