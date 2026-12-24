import * as THREE from "three/webgpu";
import { makeEnv } from "./env.js";

/** Studio produk: dome lembut, dua softbox, dan bendera gelap di kiri-kanan untuk menegaskan tepi plastik bening. */
export function studio({ fov = 24, pos = [0, 3.6, 10], look = [0, 1, 0], env = {}, dark = 1 } = {}) {
  const scene = new THREE.Scene();
  scene.environment = makeEnv({
    zenith: [0.95, 0.97, 1.0], horizon: [0.5, 0.52, 0.54], ground: [0.55, 0.55, 0.55],
    boxes: [
      { az: 142, el: 52, w: 64, h: 40, power: 7.2, color: [1, 0.98, 0.95] },
      { az: 28, el: 34, w: 24, h: 56, power: 3.6, color: [0.94, 0.98, 1] },
      { az: 262, el: 40, w: 90, h: 34, power: 1.7 },
      { az: 180, el: 0, w: 30, h: 56, power: 0.02, replace: 0.95 * dark, feather: 0.4 },
      { az: 0, el: -2, w: 26, h: 50, power: 0.02, replace: 0.95 * dark, feather: 0.4 },
    ],
    ...env,
  });
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 300);
  camera.position.set(...pos);
  camera.lookAt(...look);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(160, 160).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 1 }));
  floor.position.y = -0.004;
  scene.add(floor);
  return { scene, camera, floor, post: { exposure: 0.62, contrast: 1.06, saturation: 1.08 } };
}

/** Bingkai otomatis: geser dan jauhkan kamera sampai isi memenuhi porsi `fill` dari gambar. */
export function frameTo(camera, objects, { fill = 0.86, dx = 0, dy = 0 } = {}) {
  const pts = [];
  const v = new THREE.Vector3();
  for (const o of objects) {
    o.updateMatrixWorld(true);
    o.traverse((m) => {
      if (!m.isMesh) return;
      const p = m.geometry.attributes.position;
      const step = Math.max(1, Math.floor(p.count / 400));
      for (let i = 0; i < p.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld));
    });
  }
  const right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
  const center = new THREE.Vector3();
  pts.forEach((p) => center.add(p));
  center.divideScalar(pts.length);
  camera.updateMatrixWorld(true);
  camera.matrixWorld.extractBasis(right, up, fwd);
  for (let it = 0; it < 8; it++) {
    camera.updateMatrixWorld(true);
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (const p of pts) { v.copy(p).project(camera); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    const dist = camera.position.distanceTo(center);
    const k = Math.max((x1 - x0) / 2, (y1 - y0) / 2) / fill;
    const half = Math.tan((camera.fov * Math.PI) / 360) * dist;
    camera.position.addScaledVector(right, ((x0 + x1) / 2 - dx) * half * camera.aspect).addScaledVector(up, ((y0 + y1) / 2 - dy) * half);
    camera.position.addScaledVector(fwd, dist * (k - 1));
  }
  camera.updateMatrixWorld(true);
}
