// What a hit drone does until it is gone: rotor craft drop and spin as the rotors run down, winged ones roll over into a spiral,
// ground ones skid to a stop. No scene here; the caller shows it and adds the smoke.
import * as THREE from 'three';
import { G, SPEC, type Drone, type World } from './fly';

export interface Wreck { on: boolean; model: Drone['model']; pos: THREE.Vector3; vel: THREE.Vector3; quat: THREE.Quaternion; yaw: number; pitch: number; bank: number; clock: number; spin: number; roll: number; steer: number; char: number; age: number; max: number; /** rad/s */ wy: number; wz: number; wx: number; side: number; smoke: number; hard: boolean; paint: number }
export const makeWreck = (): Wreck => ({ on: false, model: 'quad', pos: new THREE.Vector3(), vel: new THREE.Vector3(), quat: new THREE.Quaternion(), yaw: 0, pitch: 0, bank: 0, clock: 0, spin: 1, roll: 0, steer: 0, char: 0, age: 0, max: 3, wy: 0, wz: 0, wx: 0, side: 1, smoke: 0, hard: false, paint: 0 });
const e = new THREE.Euler(0, 0, 0, 'YXZ'), clamp = THREE.MathUtils.clamp;

/** Drone d is hit. push = direction the shot came along; hard = missile or rocket: thrown further, over sooner. */
export function breakUp(w: Wreck, d: Drone, push: THREE.Vector3, hard: boolean, rnd: () => number) {
  const st = SPEC[d.model].style, big = d.model === 'lifter' ? 0.5 : 1; w.on = true; w.model = d.model; w.pos.copy(d.pos); w.vel.copy(d.vel).addScaledVector(push, (st === 'road' ? 2 : hard ? 9 : 4) * big); w.yaw = d.yaw; w.pitch = d.pitch; w.bank = d.bank; w.quat.copy(d.quat);
  w.clock = d.clock; w.spin = 1; w.roll = d.roll; w.steer = d.steer; w.age = w.char = w.smoke = 0; w.hard = hard; w.side = rnd() < 0.5 ? -1 : 1; w.max = st === 'road' ? 2.6 : st === 'wing' ? 5 : 4.5; if (hard) w.max *= 0.7;
  w.wy = w.side * (st === 'road' ? 1.6 + rnd() : (3.5 + rnd() * 3) * big); w.wz = w.side * (st === 'wing' ? 1.1 + rnd() * 0.8 : (0.6 + rnd()) * big); w.wx = (0.3 + rnd() * 0.7) * big;
}
/** One step. Returns true once it is over: it touched a wall or the ground, or its time is up (then it blows up where it is). */
export function fall(w: Wreck, world: World, dt: number) {
  const st = SPEC[w.model].style; w.age += dt; w.char = Math.min(1, w.age * (w.hard ? 2.2 : 0.9) + 0.25); w.smoke += dt;
  if (st === 'road') { // brakes locked, tail comes round
    const v = Math.hypot(w.vel.x, w.vel.z), f = Math.max(0, v - 7 * dt) / (v || 1); w.vel.x *= f; w.vel.z *= f; w.vel.y = 0; w.yaw += w.wy * Math.min(1, v / 7) * dt; w.bank = w.side * 0.05 * Math.min(1, v / 5); w.spin = 0; w.pos.addScaledVector(w.vel, dt); w.pos.y = 0;
  } else if (st === 'wing') { // one wing drops, the nose follows: a tightening spiral
    const v = Math.max(14, Math.hypot(w.vel.x, w.vel.y, w.vel.z)); w.bank += w.wz * (w.bank * w.side > 1.75 ? 0.15 : 1) * dt; w.pitch = Math.max(-1.15, w.pitch - (0.12 + w.age * 0.28) * dt);
    w.yaw -= ((G * clamp(Math.tan(clamp(w.bank, -1.15, 1.15)), -2.2, 2.2)) / v) * dt; const nv = clamp(v + (-Math.sin(w.pitch) * 11 - 2) * dt, 14, 48), c = Math.cos(w.pitch); w.vel.set(Math.sin(w.yaw) * c * nv, Math.sin(w.pitch) * nv - w.age * 2.2, Math.cos(w.yaw) * c * nv); w.spin = Math.max(0.2, 1 - w.age * 0.3); w.clock += dt * w.spin; w.pos.addScaledVector(w.vel, dt);
  } else { // lift goes with the rotors
    w.spin = Math.max(0, 1 - w.age / (w.model === 'lifter' ? 2.6 : 1.6)); w.clock += dt * w.spin; const lift = 0.55 * w.spin; w.vel.y -= G * (1 - lift) * dt; const k = Math.exp(-0.35 * dt); w.vel.x *= k; w.vel.z *= k;
    const s = Math.min(1, w.age * 1.4); w.yaw += w.wy * s * dt; w.bank = clamp(w.bank + w.wz * s * dt, -2.2, 2.2); w.pitch = clamp(w.pitch - w.wx * s * dt, -1.2, 1.2); w.pos.addScaledVector(w.vel, dt);
  }
  w.quat.setFromEuler(e.set(-w.pitch, w.yaw, w.bank));
  return w.age >= w.max || (st !== 'road' && world.hit(w.pos.x, w.pos.y, w.pos.z, w.model === 'lifter' ? 1.8 : 1.2)) || (st === 'road' && world.hit(w.pos.x, 1.3, w.pos.z, 1));
}
