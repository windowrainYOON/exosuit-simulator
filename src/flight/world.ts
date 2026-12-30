// What the suit runs into: ground, water, roofs, walls.
import { Vector3 } from 'three';
import { cfg } from './config';
import type { State } from './state';

export const WATER_FLOOR = 1; // m: lowest the feet go over water

/** Height of what is under the feet: the ground, or a roof it is above. */
export function floorBelow(suit: State) {
  let f = 0; for (const b of suit.obstacles) if (Math.abs(suit.pos.x - b.x) < b.hx && Math.abs(suit.pos.z - b.z) < b.hz && b.h <= suit.pos.y - cfg.comHeight + 0.5) f = Math.max(f, b.h);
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
    if (suit.pos.y - drop >= b.h) continue; // above the roof
    const [x0, x1] = slab(suit.pos.x, b.x, b.hx + R, vx), [z0, z1] = slab(suit.pos.z, b.z, b.hz + R, vz);
    const t = Math.max(x0, z0);
    if (t < 0 || t > Math.min(x1, z1) || t > cfg.wallLook || (best && t >= best.t)) continue;
    best = { t, n: x0 > z0 ? new Vector3(-Math.sign(vx), 0, 0) : new Vector3(0, 0, -Math.sign(vz)) };
  }
  return best;
}

/** After every move: roofs, walls, water, the ground. */
export function contact(suit: State, prevY: number) {
  // Buildings: a roof the suit came down onto is the floor; a wall pushes it out (scrape or crash).
  const R = 0.4, drop = cfg.comHeight * Math.max(suit.up().y, 0); // body radius; CoM to feet height
  let floor = suit.water ? WATER_FLOOR : 0;
  for (const b of suit.obstacles) {
    const dx = suit.pos.x - b.x, dz = suit.pos.z - b.z, ex = b.hx + R - Math.abs(dx), ez = b.hz + R - Math.abs(dz);
    if (ex <= 0 || ez <= 0 || suit.pos.y - drop >= b.h + 0.02) continue; // standing on the roof still counts
    if (prevY - drop >= b.h - 0.5) { floor = Math.max(floor, b.h); continue; } // came from above: roof
    const n = ex < ez ? new Vector3(Math.sign(dx), 0, 0) : new Vector3(0, 0, Math.sign(dz));
    suit.pos.addScaledVector(n, Math.min(ex, ez)); // push out of the wall
    const vn = suit.vel.dot(n);
    if (vn >= 0) continue;
    if (-vn > cfg.crashSpeed) { // crash (the wall brake could not stop it): stop, stunned, falls as hover
      suit.vel.addScaledVector(n, -vn).multiplyScalar(0.3); // stops at the wall (no bounce), slides on a little
      suit.crashed = true; suit.stun = cfg.hardLandTime; suit.mode = 'hover';
      suit.gcas = suit.gcasFail = suit.vClimb = false;
    } else suit.vel.addScaledVector(n, -vn).multiplyScalar(0.97); // scrape: slide along, a little friction
  }
  // Ground (or roof): feet may not go below the floor. Landing zeroes velocity.
  const feetY = suit.pos.y - floor - cfg.comHeight * suit.up().y;
  if (suit.water && floor === WATER_FLOOR) { // water: a floor the suit skims over (no landing, no walking, no hard landing)
    suit.onGround = false;
    if (feetY < 0) {
      suit.pos.y -= feetY; suit.slam = false;
      if (suit.vel.y < 0) suit.vel.y = 0;
      if (suit.mode === 'flip' || suit.mode === 'fall') suit.mode = 'hover';
    }
    if (![suit.pos.x, suit.pos.y, suit.pos.z, suit.q.w].every(Number.isFinite)) suit.reset();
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

  if (![suit.pos.x, suit.pos.y, suit.pos.z, suit.q.w].every(Number.isFinite)) suit.reset();
}
