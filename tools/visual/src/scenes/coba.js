import * as THREE from "three/webgpu";
import { makeEnv } from "../lib/env.js";
import { bottle, can, jerrycan, detergent, shampoo } from "../lib/items.js";

export function studio({ fov = 26, pos = [0, 2.6, 9], look = [0, 1, 0], env = {} } = {}) {
  const scene = new THREE.Scene();
  scene.environment = makeEnv({
    zenith: [1.05, 1.07, 1.1], horizon: [0.62, 0.64, 0.66], ground: [0.75, 0.75, 0.75],
    boxes: [
      { az: 150, el: 48, w: 70, h: 46, power: 6.5, color: [1, 0.98, 0.95] },
      { az: 20, el: 30, w: 26, h: 60, power: 4.2, color: [0.95, 0.98, 1] },
      { az: 265, el: 34, w: 80, h: 40, power: 2.2 },
      { az: 178, el: 5, w: 22, h: 60, power: 0.03, replace: 0.92 },
      { az: 2, el: 0, w: 22, h: 60, power: 0.03, replace: 0.92 },
    ],
    ...env,
  });
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 200);
  camera.position.set(...pos);
  camera.lookAt(...look);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }));
  scene.add(floor);
  return { scene, camera, floor };
}

export async function coba() {
  const s = studio({ pos: [0, 2.4, 9.4], look: [0, 1.15, 0], fov: 27 });
  const b1 = bottle({ kind: "air", label: {}, cap: "#1f6fd1" });
  b1.position.x = -2.1;
  const b2 = bottle({ kind: "soda", tint: "#5fbf8a", density: 0.16, cap: "#d93636", crush: 0.5, seed: 4 });
  b2.position.x = -1.05;
  const c1 = can({}); c1.position.x = -0.1;
  const c2 = can({ crush: 0.8, color: "#1d8f5b", seed: 3 }); c2.position.x = 0.7;
  const j = jerrycan({}); j.position.set(1.9, 0, -0.4); j.rotation.y = -0.5;
  s.scene.add(b1, b2, c1, c2, j);
  return { ...s, w: 1200, h: 700, bounces: 24 };
}
