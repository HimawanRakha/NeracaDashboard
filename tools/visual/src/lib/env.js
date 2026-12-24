import * as THREE from "three/webgpu";

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Lingkungan cahaya buatan (equirect HDR): langit lembut, matahari berukuran, dan softbox studio. */
export function makeEnv({ zenith = [1, 1, 1], horizon = [1, 1, 1], ground = [0.8, 0.8, 0.8], sun = null, boxes = [], w = 1024, h = 512 } = {}) {
  const data = new Float32Array(w * h * 4);
  const dir = (az, el) => [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)]; // az 0 = +x, 90 = +z (ke arah kamera)
  const rad = Math.PI / 180;
  const s = sun ? { d: dir(sun.az * rad, sun.el * rad), c0: Math.cos(sun.size * rad), c1: Math.cos(sun.size * (sun.soft ?? 1.5) * rad), k: sun.power, col: sun.color ?? [1, 0.95, 0.86] } : null;
  for (let y = 0; y < h; y++) {
    const el = ((y + 0.5) / h - 0.5) * Math.PI; // baris 0 = bawah
    for (let x = 0; x < w; x++) {
      const az = ((x + 0.5) / w) * Math.PI * 2 - Math.PI;
      const d = dir(az, el);
      const t = d[1] >= 0 ? Math.pow(d[1], 0.6) : 0;
      const g = smooth(0.02, -0.12, d[1]);
      const c = [0, 1, 2].map((i) => (horizon[i] * (1 - t) + zenith[i] * t) * (1 - g) + ground[i] * g);
      if (s) {
        const m = smooth(s.c1, s.c0, d[0] * s.d[0] + d[1] * s.d[1] + d[2] * s.d[2]);
        for (let i = 0; i < 3; i++) c[i] += s.k * s.col[i] * m;
      }
      for (const b of boxes) {
        let da = az - b.az * rad;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const de = el - b.el * rad;
        const f = b.feather ?? 0.25;
        const mx = smooth(1, 1 - f, Math.abs(da) / ((b.w / 2) * rad));
        const my = smooth(1, 1 - f, Math.abs(de) / ((b.h / 2) * rad));
        const m = mx * my;
        const col = b.color ?? [1, 1, 1];
        for (let i = 0; i < 3; i++) c[i] = c[i] * (1 - m * (b.replace ?? 0)) + b.power * col[i] * m;
      }
      const j = (y * w + x) * 4;
      data[j] = c[0]; data[j + 1] = c[1]; data[j + 2] = c[2]; data[j + 3] = 1;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}
