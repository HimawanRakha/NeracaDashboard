import * as THREE from "three/webgpu";

const M = (p) => new THREE.MeshPhysicalMaterial(p);
const lin = (hex) => new THREE.Color(hex);

/** Plastik bening berdinding nyata (cangkang): tepi menggelap karena pembiasan dan serapan. */
export const pet = (tint = "#dff1f2", density = 0.55, rough = 0.03) =>
  M({ color: 0xffffff, transmission: 1, ior: 1.5, roughness: rough, thickness: 0.02, attenuationColor: lin(tint), attenuationDistance: density, side: THREE.DoubleSide });

/** Plastik bening setipis film (tanpa pembiasan), untuk kresek dan plastik bungkus. */
export const film = (tint = "#ffffff", rough = 0.12) => M({ color: lin(tint), transmission: 0.92, ior: 1.45, roughness: rough, thickness: 0, side: THREE.DoubleSide });

export const plastic = (color, rough = 0.32, o = {}) => M({ color: lin(color), roughness: rough, ior: 1.5, clearcoat: o.coat ?? 0, clearcoatRoughness: 0.15, ...o.extra });
export const metal = (color = "#d7dbdf", rough = 0.24) => M({ color: lin(color), metalness: 1, roughness: rough });
export const paint = (color, rough = 0.42) => M({ color: lin(color), roughness: rough, clearcoat: 0.5, clearcoatRoughness: 0.12 });
export const matte = (color, rough = 0.85) => M({ color: lin(color), roughness: rough });
export const tex = (map, rough = 0.85, o = {}) => M({ map, color: 0xffffff, roughness: rough, ...o });
export const glow = (color, k = 1) => M({ color: 0x000000, emissive: lin(color), emissiveIntensity: k, roughness: 0.5 });
