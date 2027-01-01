// What the suit runs into: ground, water, roofs, walls.
import { Vector3 } from 'three';
import { cfg, DT } from './config';
import type { State } from './state';

export const WATER_FLOOR = 1; // m: lowest the feet go over water

/** Ground that is not flat (the canyon): its height, m, anywhere. */
export interface Land { at(x: number, z: number): number }
export const CLIFF = 1.35; // rise per m: steeper is a wall, not a floor
const HEAD = 0.45; // m from the centre of mass to the top of the head
/** Height of the bare ground at a place. */
export const groundAt = (suit: State, x = suit.pos.x, z = suit.pos.z) => (suit.land ? suit.land.at(x, z) : 0);
/** How the ground rises to the east and south, over 2 m either way. */
function rise(land: Land, x: number, z: number) { return [(land.at(x + 2, z) - land.at(x - 2, z)) / 4, (land.at(x, z + 2) - land.at(x, z - 2)) / 4]; }
/** How fast the ground comes up (m/s) along the way of the next half second. */
export function groundRise(suit: State) {
  if (!suit.land) return 0; const T = 0.5, h = suit.land.at(suit.pos.x, suit.pos.z); let up = -Infinity;
  for (const t of [T / 2, T]) up = Math.max(up, (suit.land.at(suit.pos.x + suit.vel.x * t, suit.pos.z + suit.vel.z * t) - h) / t); return up;
}

/** Height of what is under the feet: the ground, or a roof it is above. */
export function floorBelow(suit: State) {
  let f = groundAt(suit); for (const b of suit.obstacles) if (Math.abs(suit.pos.x - b.x) < b.hx && Math.abs(suit.pos.z - b.z) < b.hz && b.h <= suit.pos.y - cfg.comHeight + 0.5) f = Math.max(f, b.h);
  return f;
}

/** First building wall the horizontal velocity runs into within wallLook s: time and outward normal. */
export function wallAhead(suit: State): { t: number; n: Vector3 } | null {
  const R = 0.4, drop = cfg.comHeight * Math.max(suit.up().y, 0), vx = suit.vel.x, vz = suit.vel.z;
  let best: { t: number; n: Vector3 } | null = null;
  const slab = (p: number, c: number, e: number, v: number) => {
    if (Math.abs(v) < 1e-6) return Math.abs(p - c) < e ? [-Infinity, Infinity] : [Infinity, -Infinity];
    const a = (c - e - p) / v, b = (c + e - p) / v;
    return a < b ? [a, b] : [b, a];
  };
  for (const b of suit.obstacles) {
    if (suit.pos.y - drop >= b.h || (b.y0 !== undefined && suit.pos.y + HEAD < b.y0)) continue; // above the roof, or under a bridge
    const [x0, x1] = slab(suit.pos.x, b.x, b.hx + R, vx), [z0, z1] = slab(suit.pos.z, b.z, b.hz + R, vz);
    const t = Math.max(x0, z0);
    if (t < 0 || t > Math.min(x1, z1) || t > cfg.wallLook || (best && t >= best.t)) continue;
    best = { t, n: x0 > z0 ? new Vector3(-Math.sign(vx), 0, 0) : new Vector3(0, 0, -Math.sign(vz)) };
  }
  if (suit.land) { // a cliff: along the path until it goes into the ground, if that is steep there
    const V = suit.vel.length(), end = Math.min(cfg.wallLook, best?.t ?? Infinity), dt = Math.max(2.5 / Math.max(V, 1), end / 40);
    for (let t = dt; t < end + dt; t += dt) {
      const x = suit.pos.x + vx * t, z = suit.pos.z + vz * t; if (suit.land.at(x, z) <= suit.pos.y - drop + suit.vel.y * t) continue;
      const [gx, gz] = rise(suit.land, x, z), g = Math.hypot(gx, gz); if (g > CLIFF && vx * gx + vz * gz > 0) best = { t: Math.max(t - dt / 2, 0.01), n: new Vector3(-gx / g, 0, -gz / g) }; break;
    }
  }
  return best;
}

/** A number gone wrong never throws him back to the start: he goes on hovering where he last was. */
function sane(suit: State) {
  if ([suit.pos.x, suit.pos.y, suit.pos.z, suit.vel.x, suit.vel.y, suit.vel.z, suit.q.w].every(Number.isFinite)) return;
  const at = suit.free.clone(), h = Number.isFinite(suit.heading) ? suit.heading : 0; suit.reset(); suit.pos.copy(at); suit.free.copy(at); suit.heading = suit.look = suit.lastLook = h; suit.q.setFromAxisAngle(new Vector3(0, 1, 0), h);
}

/** After every move: roofs, walls, water, the ground. */
export function contact(suit: State, prevY: number) {
  // Buildings: a roof the suit came down onto is the floor; a wall pushes it out (scrape or crash).
  const R = 0.4, drop = cfg.comHeight * Math.max(suit.up().y, 0); // body radius; CoM to feet height
  const base = groundAt(suit); let floor = suit.water ? base + WATER_FLOOR : base;
  const crash = (n: Vector3, vn: number) => {
    suit.vel.addScaledVector(n, -vn).multiplyScalar(0.3); // stops at the wall (no bounce), slides on a little
    suit.crashed = true; suit.stun = cfg.hardLandTime; suit.mode = 'hover';
    suit.gcas = suit.gcasFail = suit.vClimb = false;
  };
  // Deepest a single step can carry it into a wall; further in = it was put or turned there, and is not to be thrown out the far side.
  const step = suit.vel.length() * DT + 0.6, was = suit.free; 
  for (const b of suit.obstacles) {
    const dx = suit.pos.x - b.x, dz = suit.pos.z - b.z, ex = b.hx + R - Math.abs(dx), ez = b.hz + R - Math.abs(dz);
    if (ex <= 0 || ez <= 0 || suit.pos.y - drop >= b.h + 0.02 || (b.y0 !== undefined && suit.pos.y + HEAD < b.y0)) continue; // standing on the roof still counts
    if (prevY - drop >= b.h - 0.5 || suit.pos.y >= b.h) { // (standing up on a roof brings the feet under it)
      floor = Math.max(floor, b.h); continue; } // came from above: roof
    if (b.y0 !== undefined && prevY + HEAD <= b.y0 + 0.5) { suit.pos.y = b.y0 - HEAD - 0.01; suit.vel.y = Math.min(suit.vel.y, 0); continue; } // up against a bridge from below
    if (Math.min(ex, ez) > step) continue;
    const n = ex < ez ? new Vector3(Math.sign(dx), 0, 0) : new Vector3(0, 0, Math.sign(dz));
    suit.pos.addScaledVector(n, Math.min(ex, ez)); // push out of the wall
    const vn = suit.vel.dot(n);
    if (vn >= 0) continue;
    if (-vn > cfg.crashSpeed) crash(n, vn); // (the wall brake could not stop it): stop, stunned, falls as hover
    else suit.vel.addScaledVector(n, -vn).multiplyScalar(0.97); // scrape: slide along, a little friction
  }
  // Still in a wall (a corner of two buildings, or put there): back to where it was free a step ago; if that is no way out, up through the roof.
  const stuck = (p: Vector3) => suit.obstacles.some((b) => Math.abs(p.x - b.x) < b.hx + R - 0.01 && Math.abs(p.z - b.z) < b.hz + R - 0.01 && p.y - drop < b.h - 0.5 && p.y < b.h && !(b.y0 !== undefined && p.y + HEAD < b.y0));
  if (stuck(suit.pos)) {
    if (!stuck(was) && was.distanceTo(suit.pos) < step + 2) { suit.pos.x = was.x; suit.pos.z = was.z; if (stuck(suit.pos)) suit.pos.y = was.y; suit.vel.x *= 0.2; suit.vel.z *= 0.2; suit.vel.y = Math.min(suit.vel.y, 0) * 0.5; }
    else { suit.pos.y += 0.3; suit.vel.multiplyScalar(0.8); suit.vel.y = Math.max(suit.vel.y, 0); }
  } else was.copy(suit.pos);
  // Ground (or roof): feet may not go below the floor. Landing zeroes velocity.
  let feetY = suit.pos.y - floor - cfg.comHeight * suit.up().y;
  if (suit.land && !suit.water && floor === base && feetY < 0) {
    const [gx, gz] = rise(suit.land, suit.pos.x, suit.pos.z), g = Math.hypot(gx, gz);
    if (g > CLIFF) { // against a cliff: out of it sideways, along it if it was a graze
      const n = new Vector3(gx / -g, 0, gz / -g), vn = suit.vel.dot(n); suit.pos.addScaledVector(n, Math.min(-feetY / g, 1.2) + 0.02);
      if (-vn > cfg.crashSpeed) crash(n, vn); else if (vn < 0) suit.vel.addScaledVector(n, -vn).multiplyScalar(0.97);
      floor = groundAt(suit); feetY = Math.max(suit.pos.y - floor - cfg.comHeight * suit.up().y, suit.mode === 'ground' ? -Infinity : -0.5);
      if (feetY < 0 && suit.mode !== 'ground') { suit.pos.y -= feetY; suit.vel.y = Math.max(suit.vel.y, 0); feetY = 0.02; } // still in it: up and out, no landing on a wall
    } else if (suit.mode === 'cruise') { // flown into a slope
      const n = new Vector3(-gx, 1, -gz).normalize(), vn = suit.vel.dot(n); if (-vn > cfg.crashSpeed * 1.6) crash(n, vn);
    }
  } else if (suit.land && suit.mode === 'ground' && suit.onGround && !suit.jumping && feetY > 0 && feetY < 0.5) { suit.pos.y -= feetY; feetY = 0; } // walking downhill: the feet stay down
  if (suit.water && floor === base + WATER_FLOOR) { // water: a floor the suit skims over (no landing, no walking, no hard landing)
    suit.onGround = false;
    if (feetY < 0) {
      suit.pos.y -= feetY; suit.slam = false;
      if (suit.vel.y < 0) suit.vel.y = 0;
      if (suit.mode === 'flip' || suit.mode === 'fall') suit.mode = 'hover';
    }
    sane(suit);
    return;
  }
  const wasGround = suit.onGround;
  suit.onGround = feetY < 0.01;
  if (suit.onGround && !wasGround && suit.vel.y < -0.3 && (suit.autoLand || suit.vel.y >= -cfg.hardLandSpeed)) suit.softLanded = true;
  if (feetY < 0) {
    suit.pos.y -= feetY;
    suit.slam = false;
    if ((suit.vel.y < -cfg.hardLandSpeed && !suit.jumping && !suit.autoLand) || suit.mode === 'fall') { suit.stun = cfg.hardLandTime; suit.hardLanded = true; } // a free fall always lands hard
    if (suit.vel.y < 0) suit.vel.y = 0;
    if (suit.hardLanded || suit.mode === 'flip' || suit.mode === 'fall') { suit.vel.set(0, 0, 0); suit.mode = 'hover'; }
    else if (suit.mode === 'cruise') { // grazing touch: skid on, slow down in hover
      suit.vel.multiplyScalar(cfg.groundSkid);
      suit.heading = Math.atan2(suit.vel.x, suit.vel.z);
      suit.mode = 'hover';
    }
  }

  suit.hollow?.hold(suit);
  sane(suit);
}
