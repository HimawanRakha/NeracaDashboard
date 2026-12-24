import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three/webgpu";
import { rng } from "./geo.js";

let ready = null;

/**
 * Menjatuhkan benda sampai diam supaya tumpukannya wajar.
 * items: [{ shape: "cyl"|"box"|"hull"|"capsule", dims, points, pos:[x,y,z], rot?:Euler, density? }]
 */
export async function settle(items, { seed = 1, steps = 900, radius = 0, box = null, gravity = -18, friction = 0.7, bounce = 0.05, fixed = [], every = 0, release = 0 } = {}) {
  ready ??= RAPIER.init();
  await ready;
  const world = new RAPIER.World({ x: 0, y: gravity, z: 0 });
  world.timestep = 1 / 90;
  world.createCollider(RAPIER.ColliderDesc.cuboid(60, 0.5, 60).setTranslation(0, -0.5, 0).setFriction(0.9));
  const walls = [];
  if (radius) {
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0));
      walls.push(world.createCollider(RAPIER.ColliderDesc.cuboid(0.2, 12, (Math.PI * radius) / n + 0.2).setTranslation(Math.cos(a) * (radius + 0.2), 12, Math.sin(a) * (radius + 0.2)).setRotation(q).setFriction(0.1)));
    }
  }
  if (box) {
    const [hx, hz, cx = 0, cz = 0, floorY = 0] = box;
    for (const [x, z, w, d] of [[hx + 0.2, 0, 0.2, hz + 0.4], [-hx - 0.2, 0, 0.2, hz + 0.4], [0, hz + 0.2, hx + 0.4, 0.2], [0, -hz - 0.2, hx + 0.4, 0.2]])
      world.createCollider(RAPIER.ColliderDesc.cuboid(w, 12, d).setTranslation(cx + x, 12, cz + z).setFriction(0.2));
    if (floorY) world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 0.05, hz).setTranslation(cx, floorY - 0.05, cz).setFriction(0.8));
  }
  for (const f of fixed) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(f.rot ?? [0, 0, 0])));
    world.createCollider(RAPIER.ColliderDesc.cuboid(...f.half).setTranslation(...f.pos).setRotation(q).setFriction(0.8));
  }
  const r = rng(seed);
  const make = (it) => {
    const q = new THREE.Quaternion().setFromEuler(it.rot ? new THREE.Euler(...it.rot) : new THREE.Euler(r() * 6.28, r() * 6.28, r() * 6.28));
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(...it.pos).setRotation(q).setLinearDamping(0.35).setAngularDamping(1.8).setCcdEnabled(true));
    let c;
    if (it.shape === "cyl") c = RAPIER.ColliderDesc.roundCylinder(it.dims[1] - 0.03, it.dims[0] - 0.03, 0.03);
    else if (it.shape === "capsule") c = RAPIER.ColliderDesc.capsule(it.dims[1], it.dims[0]);
    else if (it.shape === "box") c = RAPIER.ColliderDesc.roundCuboid(it.dims[0] - 0.02, it.dims[1] - 0.02, it.dims[2] - 0.02, 0.02);
    else c = RAPIER.ColliderDesc.convexHull(new Float32Array(it.points));
    if (it.offset) c.setTranslation(...it.offset);
    c.setFriction(it.friction ?? friction).setRestitution(bounce).setDensity(it.density ?? 1);
    world.createCollider(c, body);
    return body;
  };
  const bodies = [];
  if (every) {
    for (const it of items) {
      bodies.push(make(it));
      for (let i = 0; i < every; i++) world.step();
    }
  } else for (const it of items) bodies.push(make(it));
  for (let i = 0; i < steps; i++) world.step();
  if (release) {
    for (const c of walls) world.removeCollider(c, true);
    for (let i = 0; i < release; i++) world.step();
  }
  const out = bodies.map((b) => {
    const t = b.translation(), q = b.rotation();
    return { pos: new THREE.Vector3(t.x, t.y, t.z), quat: new THREE.Quaternion(q.x, q.y, q.z, q.w) };
  });
  world.free();
  return out;
}

/** Titik cembung sederhana dari geometri (maks `n` titik) untuk tabrakan. */
export function hullPoints(g, n = 160) {
  const p = g.attributes.position;
  const step = Math.max(1, Math.floor(p.count / n));
  const out = [];
  for (let i = 0; i < p.count; i += step) out.push(p.getX(i), p.getY(i), p.getZ(i));
  return out;
}
