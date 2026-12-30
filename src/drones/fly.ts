// How each drone moves: rotor craft hover, strafe and lean into their acceleration; winged ones never stop and turn only by
// banking; ground ones drive and steer along the road graph; film drones come to the player and circle him. No scene here,
// and nothing is allocated per frame.
import * as THREE from 'three';
import type { ModelName } from './models';

export interface Box { x: number; z: number; hx: number; hz: number; h: number }
export interface Roads { x: number[]; z: number[]; adj: number[][] }
export type Style = 'multi' | 'wing' | 'road' | 'film';
/** r: m of body kept clear of walls. v: m/s. a: m/s². hit: m around the middle that count as a hit for the chest beam. */
export interface Spec { style: Style; r: number; v: number; a: number; hit: number; low: number; high: number }
export const SPEC: Record<Exclude<ModelName, 'filmHead'>, Spec> = {
  quad: { style: 'multi', r: 4, v: 24, a: 5, hit: 2.5, low: 22, high: 130 },
  lifter: { style: 'multi', r: 6, v: 13, a: 1.8, hit: 4, low: 45, high: 150 },
  taxi: { style: 'wing', r: 5, v: 34, a: 3, hit: 3, low: 90, high: 240 },
  courier: { style: 'wing', r: 5, v: 28, a: 3, hit: 3, low: 75, high: 200 },
  film: { style: 'film', r: 3, v: 46, a: 14, hit: 2, low: 6, high: 400 },
  pod: { style: 'road', r: 1.2, v: 11, a: 2.5, hit: 1.5, low: 0, high: 0 },
  hauler: { style: 'road', r: 1.2, v: 11, a: 2.5, hit: 1.5, low: 0, high: 0 },
};
export const BANK = 0.87, ROLL = 1.05, G = 9.81, LANE = 2.4, BASE = 3.2; // rad, rad/s, m/s², m right of the middle, wheelbase m
const TAU = Math.PI * 2, THINK = 0.15;
export const wrap = (a: number) => a - TAU * Math.round(a / TAU);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** The boxes on their 100 m grid, asked with a margin. */
export class World {
  constructor(private grid: Map<number, Box[]>, readonly roads: Roads = { x: [], z: [], adj: [] }, private cell = 100, private key = (i: number, j: number) => i * 65536 + j) {}
  /** Would a body of radius m at this point touch a building (or the ground)? */
  hit(x: number, y: number, z: number, m: number) { return y < m || this.roof(x, z, m) + m > y; }
  /** The bare ground, m. */
  ground(_x: number, _z: number) { return 0; }
  /** Highest roof within m of (x, z); 0 = open ground. */
  roof(x: number, z: number, m: number) {
    const c = this.cell, i1 = Math.floor((x + m) / c), j0 = Math.floor((z - m) / c), j1 = Math.floor((z + m) / c); let top = 0;
    for (let i = Math.floor((x - m) / c); i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const l = this.grid.get(this.key(i, j)); if (!l) continue;
      for (let k = 0; k < l.length; k++) { const b = l[k]; if (b.h > top && Math.abs(x - b.x) < b.hx + m && Math.abs(z - b.z) < b.hz + m) top = b.h; }
    }
    return top;
  }
  /** m free along a line from (x, y, z) in direction (dx, dy, dz) (length 1), up to len. */
  free(x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, m: number) {
    const s = Math.max(m, 3); for (let t = s; t < len + s; t += s) { const u = Math.min(t, len); if (this.hit(x + dx * u, y + dy * u, z + dz * u, m)) return t - s; } return len;
  }
}

/** Hills and cliffs (the canyon) instead of buildings. */
export class LandWorld extends World {
  constructor(private land: { raw(x: number, z: number): number }) { super(new Map()); }
  hit(x: number, y: number, z: number, m: number) { return this.roof(x, z, m) + m > y; }
  roof(x: number, z: number, m: number) { const L = this.land, a = m * 0.8 + 2; return Math.max(L.raw(x, z), L.raw(x + a, z), L.raw(x - a, z), L.raw(x, z + a), L.raw(x, z - a)); }
}

/** Houses on hills (the ruined city): roofs count from the river, as the land does. */
export class HillWorld extends World {
  constructor(grid: Map<number, Box[]>, roads: Roads, private land: { raw(x: number, z: number): number }) { super(grid, roads); }
  hit(x: number, y: number, z: number, m: number) { return this.roof(x, z, m) + m > y; }
  ground(x: number, z: number) { return Math.max(this.land.raw(x, z), 0); }
  roof(x: number, z: number, m: number) { return Math.max(super.roof(x, z, m), this.land.raw(x, z), 0); }
}

export interface Drone {
  model: Exclude<ModelName, 'filmHead'>; pos: THREE.Vector3; vel: THREE.Vector3; quat: THREE.Quaternion;
  yaw: number; pitch: number; bank: number; goal: THREE.Vector3; want: THREE.Vector3; think: number; wait: number; hold: boolean; /** strafes: nose kept instead of turned into the path */
  face: number; lean: THREE.Vector2; bankTo: number; climb: number; roll: number; steer: number; clock: number; spin: number; t: number;
  from: number; to: number; along: number; next: number; v: number; side: number; orbit: number; range: number; height: number; /** share of the speed (practice targets) */ easy: number; head: THREE.Quaternion;
}
export const makeDrone = (model: Drone['model'], seed = 0): Drone => ({ model, pos: new THREE.Vector3(), vel: new THREE.Vector3(), quat: new THREE.Quaternion(), yaw: 0, pitch: 0, bank: 0, goal: new THREE.Vector3(), want: new THREE.Vector3(), think: (seed % 7) * 0.02, wait: 0, hold: false, face: 0, lean: new THREE.Vector2(), bankTo: 0, climb: 0, roll: 0, steer: 0, clock: seed * 1.7, spin: 1, t: seed * 3.1, from: 0, to: 0, along: 0, next: -1, v: 0, side: seed % 2 ? 1 : -1, orbit: 0.9, range: 36, height: 6, easy: 1, head: new THREE.Quaternion() });

const TRY = [0, 0.26, -0.26, 0.55, -0.55, 0.9, -0.9, 1.35, -1.35, 1.9, -1.9, 2.6, -2.6], BANKS = [0, 0.35, -0.35, BANK, -BANK];
const e = new THREE.Euler(0, 0, 0, 'YXZ'), v1 = new THREE.Vector3(), acc = new THREE.Vector3();
/** pitch + = nose up; bank + = right side down (the nose is +z, so left is +x). */
const pose = (d: Drone) => d.quat.setFromEuler(e.set(-d.pitch, d.yaw, d.bank));

/** Puts d at p, heading yaw, at the speed its kind flies with. */
export function start(d: Drone, p: THREE.Vector3, yaw: number, rnd: () => number) {
  const s = SPEC[d.model], wing = s.style === 'wing'; d.pos.copy(p); d.yaw = d.face = yaw; d.pitch = d.bank = d.bankTo = d.climb = d.steer = 0; d.lean.set(0, 0); d.wait = 0; d.hold = false; d.spin = 1; d.v = wing ? s.v : 0; d.think = 0; d.easy = 1;
  d.vel.set(wing ? Math.sin(yaw) * s.v : 0, 0, wing ? Math.cos(yaw) * s.v : 0); d.goal.copy(p); d.want.set(0, 0, 0); d.side = rnd() < 0.5 ? -1 : 1; d.orbit = 0.7 + rnd() * 0.7; d.range = 30 + rnd() * 14; d.height = 3 + rnd() * 8; pose(d);
}

/** Next delivery point: 150-500 m on, over open ground or a roof it clears; back toward the player once 2.5 km away. */
export function pickGoal(d: Drone, w: World, player: THREE.Vector3, rnd: () => number) {
  const s = SPEC[d.model], wing = s.style === 'wing', far = Math.hypot(d.pos.x - player.x, d.pos.z - player.z) > 2500, home = Math.atan2(player.x - d.pos.x, player.z - d.pos.z);
  for (let k = 0; k < 12; k++) {
    const a = far ? home + (rnd() - 0.5) * 1.2 : wing ? d.yaw + (rnd() - 0.5) * 3.4 : rnd() * TAU, r = (wing ? 400 : 150) + rnd() * (wing ? 500 : 350), x = d.pos.x + Math.sin(a) * r, z = d.pos.z + Math.cos(a) * r, top = w.roof(x, z, s.r + 4);
    const y = Math.max(s.low + rnd() ** 1.5 * (s.high - s.low), top + s.r + 8 + rnd() * 15); if (top > s.high && k < 11) continue;
    d.goal.set(x, y, z); return;
  }
}

/** Free flight for a rotor craft: steers `want` round buildings. Looks along its headings and takes the one closest to the goal. */
function steerMulti(d: Drone, w: World, vx: number, vy: number, vz: number, m: number) {
  const sp = Math.hypot(vx, vz); if (sp < 0.5) { d.want.set(0, vy, 0); if (vy < 0 && w.hit(d.pos.x, d.pos.y - 3, d.pos.z, m)) d.want.y = 0; return; }
  const a0 = Math.atan2(vx, vz), a = SPEC[d.model].a, look = clamp((sp * sp) / (2 * a) + 12, 16, 90), slope = clamp(vy / sp, -0.6, 0.6); let best = -1, bestS = -1e9;
  for (let k = 0; k < TRY.length; k++) { const h = a0 + TRY[k], f = w.free(d.pos.x, d.pos.y, d.pos.z, Math.sin(h), slope, Math.cos(h), look, m), now = d.vel.x * Math.sin(h) + d.vel.z * Math.cos(h), q = (f / look) * 3 - Math.abs(TRY[k]) * 0.8 + (now / (sp + 1)) * 0.5; if (q > bestS) { bestS = q; best = k; } if (k === 0 && f >= look) break; }
  const h = a0 + TRY[best], f = w.free(d.pos.x, d.pos.y, d.pos.z, Math.sin(h), slope, Math.cos(h), look, m), go = Math.min(sp, Math.sqrt(2 * a * Math.max(0, f - 3)));
  d.want.set(Math.sin(h) * go, f < look * 0.9 ? Math.max(vy, 4 + (1 - f / look) * 5) : vy, Math.cos(h) * go); // over it as well as round it
}
/** Velocity follows `want` with limited acceleration; never through a wall. Leans into the acceleration and against the wind. */
function flyMulti(d: Drone, w: World, dt: number, a: number, m: number, yawRate: number) {
  acc.copy(d.want).sub(d.vel); const l = acc.length(), lim = a * Math.min(1, l / 1.5 + 0.02); if (l > 1e-4) acc.multiplyScalar(Math.min(lim, l / dt) / l); d.vel.addScaledVector(acc, dt);
  const nx = d.pos.x + d.vel.x * dt, ny = d.pos.y + d.vel.y * dt, nz = d.pos.z + d.vel.z * dt;
  if (!w.hit(nx, ny, nz, m)) d.pos.set(nx, ny, nz);
  else { // at a wall: slide along it, or straight up
    if (!w.hit(nx, d.pos.y, d.pos.z, m)) { d.pos.x = nx; d.vel.z *= 0.8; } else if (!w.hit(d.pos.x, d.pos.y, nz, m)) { d.pos.z = nz; d.vel.x *= 0.8; } else { d.vel.x *= 0.8; d.vel.z *= 0.8; }
    d.vel.y = Math.max(d.vel.y, 3); d.pos.y += 3 * dt; d.think = 0;
  }
  const turn = wrap(d.face - d.yaw), r = clamp(turn * 2, -yawRate, yawRate); d.yaw += r * dt;
  const k = 1 - Math.exp(-dt * 4), ax = (acc.x + d.vel.x * 0.09) / G, az = (acc.z + d.vel.z * 0.09) / G, s = Math.sin(d.yaw), c = Math.cos(d.yaw);
  d.lean.x += (clamp(ax * s + az * c, -0.5, 0.5) - d.lean.x) * k; d.lean.y += (clamp(ax * c - az * s, -0.5, 0.5) - d.lean.y) * k; // nose down going forward, left (+x) side down going left
  d.pitch = -Math.atan(d.lean.x); d.bank = -Math.atan(d.lean.y); pose(d); d.clock += dt;
}

function multi(d: Drone, w: World, player: THREE.Vector3, dt: number, rnd: () => number) {
  const s = SPEC[d.model];
  if ((d.think -= dt) <= 0) {
    d.think += THINK; if (d.think < 0) d.think = THINK;
    const dx = d.goal.x - d.pos.x, dy = d.goal.y - d.pos.y, dz = d.goal.z - d.pos.z, r = Math.hypot(dx, dz);
    if (d.wait > 0 || r < 8) {
      if (d.wait <= 0) { d.wait = 2 + rnd() * 3; d.face = d.yaw + (rnd() - 0.5) * 4; } // stops, looks round
      d.wait -= THINK; d.want.set(0, clamp(dy * 0.4, -3, 3), 0);
      if (d.wait <= 0) { pickGoal(d, w, player, rnd); d.hold = rnd() < 0.3; } else if (w.hit(d.pos.x, d.pos.y - 4, d.pos.z, s.r)) d.want.y = Math.max(0, d.want.y);
    } else {
      const v = Math.min(s.v, Math.sqrt(2 * s.a * 0.7 * r)); steerMulti(d, w, (dx / r) * v, clamp(dy * 0.3, -5, 6), (dz / r) * v, s.r + 1.5);
      if (!d.hold && Math.hypot(d.vel.x, d.vel.z) > 2) d.face = Math.atan2(d.vel.x, d.vel.z);
    }
  }
  flyMulti(d, w, dt, s.a, s.r, d.model === 'lifter' ? 0.35 : 1.1);
}

/** A practice target: hangs where it was put, or drifts slowly sideways (easy = share of the usual speed). */
function drift(d: Drone, w: World, dt: number) {
  const v = 28 * d.easy; if (v > 0 && w.free(d.pos.x, d.pos.y, d.pos.z, Math.sin(d.face), 0, Math.cos(d.face), 14, SPEC[d.model].r) < 14) d.face += Math.PI * 0.75;
  d.want.set(Math.sin(d.face) * v, 0, Math.cos(d.face) * v); flyMulti(d, w, dt, 3, SPEC[d.model].r * 0.5, 0.9);
}

/** m free ahead of a winged drone that holds bank b and slope sl from now on (roll-in included). */
function arc(d: Drone, w: World, b: number, sl: number, len: number, m: number) {
  let x = d.pos.x, y = d.pos.y, z = d.pos.z, a = d.yaw, k = d.bank, p = d.pitch; const st = 9, t = st / d.v;
  for (let u = st; u <= len; u += st) { k += clamp(b - k, -ROLL * t, ROLL * t); p += clamp(sl - p, -0.3 * t, 0.3 * t); a -= ((G * Math.tan(k)) / d.v) * t; x += Math.sin(a) * st * Math.cos(p); z += Math.cos(a) * st * Math.cos(p); y += Math.sin(p) * st; if (w.hit(x, y, z, m)) return u - st; }
  return len;
}
function wing(d: Drone, w: World, player: THREE.Vector3, dt: number, rnd: () => number) {
  const s = SPEC[d.model];
  if ((d.think -= dt) <= 0) {
    d.think += THINK; if (d.think < 0) d.think = THINK;
    let dx = d.goal.x - d.pos.x, dz = d.goal.z - d.pos.z; if (Math.hypot(dx, dz) < 90 || d.goal.distanceToSquared(d.pos) < 1 || (d.wait += THINK) > 45) { d.wait = 0; pickGoal(d, w, player, rnd); dx = d.goal.x - d.pos.x; dz = d.goal.z - d.pos.z; }
    const err = wrap(Math.atan2(dx, dz) - d.yaw), b0 = clamp(-err * 1.6, -BANK, BANK), sl0 = clamp((d.goal.y - d.pos.y) / 120, -0.16, 0.2), L = 190, m = s.r + 3;
    let best = b0, slope = sl0, f = arc(d, w, b0, sl0, L, m);
    if (f < L) { let q = f - 20; for (let c = 0; c < 2 && q < L; c++) for (const b of BANKS) { const g = arc(d, w, b, c ? 0.42 : 0.2, L, m), v = g - Math.abs(b - b0) * 12 - Math.abs(b - d.bankTo) * 10 - c * 15; if (v > q) { q = v; best = b; slope = c ? 0.42 : 0.2; f = g; } } }
    d.bankTo = best; d.climb = slope; if (f < 40) d.think = 0.05;
  }
  // bank: + = right side down = turns right (-yaw)
  d.bank += clamp((d.bankTo - d.bank) * 2.2, -ROLL, ROLL) * dt; d.pitch += clamp((d.climb - d.pitch) * 1.4, -0.3, 0.3) * dt;
  d.v += clamp(s.v * (1 - 0.35 * d.pitch) - d.v, -s.a * dt, s.a * dt); d.yaw -= ((G * Math.tan(d.bank)) / d.v) * dt;
  const c = Math.cos(d.pitch); d.vel.set(Math.sin(d.yaw) * c * d.v, Math.sin(d.pitch) * d.v, Math.cos(d.yaw) * c * d.v);
  const ny = d.pos.y + d.vel.y * dt; if (w.hit(d.pos.x + d.vel.x * dt, ny, d.pos.z + d.vel.z * dt, s.r * 0.6)) { d.climb = 0.5; d.pitch = Math.min(0.6, d.pitch + dt * 1.5); d.pos.y += 18 * dt; } // last resort: pulls up hard
  d.pos.x += d.vel.x * dt; d.pos.z += d.vel.z * dt; d.pos.y += d.vel.y * dt; pose(d); d.clock += dt;
}

/** Puts a ground drone on the way from node a to b, in its lane. */
export function onRoad(d: Drone, w: World, a: number, b: number, rnd: () => number) {
  const R = w.roads; d.from = a; d.to = b; d.along = 0; d.next = nextNode(d, w, d.pos, rnd); const dx = R.x[b] - R.x[a], dz = R.z[b] - R.z[a], l = Math.hypot(dx, dz) || 1;
  d.yaw = Math.atan2(dx, dz); d.v = 6; d.steer = 0; d.pos.set(R.x[a] - (dz / l) * LANE, 0, R.z[a] + (dx / l) * LANE); d.pos.y = w.ground(d.pos.x, d.pos.z); pose(d);
}
/** Not back unless it is a dead end; far from the player, the way closest to him. */
function nextNode(d: Drone, w: World, player: THREE.Vector3, rnd: () => number) {
  const R = w.roads, l = R.adj[d.to]; let n = 0; for (let k = 0; k < l.length; k++) if (l[k] !== d.from) n++; if (!n) return d.from;
  const far = Math.hypot(R.x[d.to] - player.x, R.z[d.to] - player.z) > 4000; let i = Math.floor(rnd() * n), best = l[0], bd = Infinity;
  for (let k = 0; k < l.length; k++) { if (l[k] === d.from) continue; if (far) { const q = Math.hypot(R.x[l[k]] - player.x, R.z[l[k]] - player.z); if (q < bd) { bd = q; best = l[k]; } } else if (i-- === 0) return l[k]; }
  return best;
}
function road(d: Drone, w: World, player: THREE.Vector3, dt: number, rnd: () => number) {
  const R = w.roads, s = SPEC[d.model]; if (!R.x.length) return;
  let ax = R.x[d.from], az = R.z[d.from], ex = R.x[d.to] - ax, ez = R.z[d.to] - az, l = Math.hypot(ex, ez) || 1;
  d.along = ((d.pos.x - ax) * ex + (d.pos.z - az) * ez) / l; const look = 5 + d.v * 0.45;
  for (let k = 0; k < 4 && d.along + look * 0.5 > l; k++) { d.from = d.to; d.to = d.next; d.next = nextNode(d, w, player, rnd); d.along += -l; ax = R.x[d.from]; az = R.z[d.from]; ex = R.x[d.to] - ax; ez = R.z[d.to] - az; l = Math.hypot(ex, ez) || 1; }
  // the point to drive to: `look` m on, in the lane; round the corner early
  const u = Math.max(0, d.along + look), tx = ax + (ex / l) * u - (ez / l) * LANE, tz = az + (ez / l) * u + (ex / l) * LANE, off = wrap(Math.atan2(tx - d.pos.x, tz - d.pos.z) - d.yaw), far = Math.hypot(tx - d.pos.x, tz - d.pos.z);
  if (far > 60) { onRoad(d, w, d.from, d.to, rnd); return; }
  const st = clamp(Math.atan2(2 * BASE * Math.sin(clamp(off, -1.5, 1.5)), Math.max(far, 3)), -0.6, 0.6), nx = R.x[d.next] - R.x[d.to], nz = R.z[d.next] - R.z[d.to], bend = Math.abs(wrap(Math.atan2(nx, nz) - Math.atan2(ex, ez))), slow = Math.min(bend > 0.35 ? Math.sqrt(25 + 2 * s.a * Math.max(0, l - d.along - 8)) : 99, s.v / (1 + Math.abs(off) * 1.6));
  d.steer += clamp(st - d.steer, -1.6 * dt, 1.6 * dt); d.v += clamp(Math.min(s.v, slow) - d.v, -5 * dt, s.a * dt); d.yaw += ((d.v * Math.tan(d.steer)) / BASE) * dt;
  d.vel.set(Math.sin(d.yaw) * d.v, 0, Math.cos(d.yaw) * d.v); d.pos.addScaledVector(d.vel, dt); d.roll += d.v * dt;
  d.lean.y += ((d.v * d.v * Math.tan(d.steer)) / BASE / G * 0.12 - d.lean.y) * Math.min(1, dt * 5); d.bank = d.lean.y; d.pos.y = w.ground(d.pos.x, d.pos.z); const sx = Math.sin(d.yaw) * 1.5, sz = Math.cos(d.yaw) * 1.5; d.pitch = Math.atan2(w.ground(d.pos.x + sx, d.pos.z + sz) - w.ground(d.pos.x - sx, d.pos.z - sz), 3); pose(d); d.clock += dt;
}

/** What a film drone needs to know of the player. eye: the chase camera; look: its direction, level (x, z); rise: slope of the line of aim. */
export interface Star { pos: THREE.Vector3; vel: THREE.Vector3; eye: THREE.Vector3; look: number; rise: number }
/** Which way from the player film drone d stands (d.orbit, a world direction): circles slowly; stays put when he turns to it, so that
 *  he can aim at it, and moves off after a while; comes round when it is behind him; keeps off his path when he flies. */
export function swing(d: Drone, p: Star, dt: number) {
  const rel = wrap(d.orbit - p.look), v = Math.hypot(p.vel.x, p.vel.z), path = v > 8 ? wrap(d.orbit - Math.atan2(p.vel.x, p.vel.z)) : 9; let w = 0.05 * d.side; d.wait = Math.abs(rel) < 0.3 ? d.wait + dt : 0;
  if (Math.abs(rel) > 1.5) w = -Math.sign(rel) * 0.7; else if (Math.abs(path) < 0.45) w = Math.sign(path || 1) * 0.6; else if (Math.abs(rel) < 0.3) w = d.wait > 5 ? Math.sign(rel || d.side) * 0.3 : 0;
  d.orbit = wrap(d.orbit + w * dt);
}
/** Where film drone d wants to stand now: 25-50 m off, as high as the line of aim, clear of walls and in sight of him. */
export function station(d: Drone, w: World, p: Star, out: THREE.Vector3) {
  const base = d.orbit, rise = clamp(p.rise, -0.3, 0.3);
  for (let k = 0; k < 12; k++) { // there; nearer; further round, both ways; the same higher up
    const j = k % 6, a = base + (j < 2 ? 0 : (j % 2 ? 1 : -1) * (0.35 + 0.4 * ((j - 2) >> 1))), r = j === 0 ? d.range : 26, y = Math.max(7, p.eye.y + rise * (r + 6) + (d.height - 7) * 0.12 + (k > 5 ? 12 : 0));
    out.set(p.pos.x + Math.sin(a) * r + p.vel.x * 0.35, y + clamp(p.vel.y * 0.3, -6, 10), p.pos.z + Math.cos(a) * r + p.vel.z * 0.35);
    v1.copy(p.pos).sub(out); const l = v1.length(); v1.divideScalar(l || 1);
    if (!w.hit(out.x, out.y, out.z, 4.5) && w.free(out.x, out.y, out.z, v1.x, v1.y, v1.z, l - 3, 0.6) >= l - 6) return true;
  }
  out.set(p.pos.x + Math.sin(base) * 20, w.roof(p.pos.x, p.pos.z, 40) + 14, p.pos.z + Math.cos(base) * 20); return false;
}
function film(d: Drone, w: World, p: Star, dt: number) {
  const s = SPEC.film; d.t += dt; swing(d, p, dt);
  if ((d.think -= dt) <= 0) {
    d.think += THINK * 0.6; if (d.think < 0) d.think = 0.1; station(d, w, p, d.goal);
    const dx = d.goal.x - d.pos.x, dy = d.goal.y - d.pos.y, dz = d.goal.z - d.pos.z, r = Math.hypot(dx, dz) || 1, k = Math.min(r * 0.9, Math.sqrt(2 * 7 * r)) / r, near = Math.max(0, 1 - r / 150);
    let vx = dx * k + p.vel.x * near, vz = dz * k + p.vel.z * near; const vy = clamp(dy * 0.9 + p.vel.y * near, -14, 18);
    // never through the player, his path or the view behind him
    for (let j = 0; j < 2; j++) { const o = j ? p.eye : p.pos, ox = d.pos.x - o.x, oy = d.pos.y - o.y, oz = d.pos.z - o.z, q = Math.hypot(ox, oy, oz), R = j ? 14 : 17; if (q < R) { const u = ((R - q) / R) * 45 / Math.max(q, 1); vx += ox * u; vz += oz * u; } }
    const l = Math.hypot(vx, vz), g = l > s.v ? s.v / l : 1; steerMulti(d, w, vx * g, vy, vz * g, s.r + 1);
    d.face = Math.atan2(p.pos.x - d.pos.x, p.pos.z - d.pos.z); if (r > 90) d.face = Math.atan2(d.vel.x, d.vel.z);
  }
  flyMulti(d, w, dt, s.a, s.r, 2.4); aimHead(d, p.pos);
}
/** Turns the camera (its own part under the body) to the player, whatever the body does. */
export function aimHead(d: Drone, at: THREE.Vector3) { const dx = at.x - d.pos.x, dy = at.y - d.pos.y + 0.8, dz = at.z - d.pos.z; d.head.setFromEuler(e.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0)); }

/** One step of whatever d is. practice = a target of the flight school: hangs or drifts instead of travelling. */
export function fly(d: Drone, w: World, star: Star, dt: number, rnd: () => number, practice = false) {
  if (dt <= 0) return; const s = SPEC[d.model].style; dt = Math.min(dt, 0.1);
  if (s === 'road') road(d, w, star.pos, dt, rnd); else if (practice) drift(d, w, dt); else if (s === 'wing') wing(d, w, star.pos, dt, rnd); else if (s === 'film') film(d, w, star, dt); else multi(d, w, star.pos, dt, rnd);
}

/** Where a film drone appears: 260-420 m away, ahead and to a side, above the roofs, so that it is seen coming. */
export function filmStart(d: Drone, w: World, p: Star, rnd: () => number) {
  for (let k = 0; k < 14; k++) { const a = p.look + (rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.8 + k * 0.06), r = 260 + rnd() * 160; v1.set(p.pos.x + Math.sin(a) * r, 0, p.pos.z + Math.cos(a) * r); const top = w.roof(v1.x, v1.z, 8); v1.y = Math.max(top + 12, p.pos.y + 15 + rnd() * 35); if (top < p.pos.y + 70 || k > 11) break; }
  start(d, v1, Math.atan2(p.pos.x - v1.x, p.pos.z - v1.z), rnd); d.orbit = Math.atan2(v1.x - p.pos.x, v1.z - p.pos.z);
}
