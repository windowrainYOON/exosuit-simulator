// The sky map: he flies beside an airliner that stands still in the simulation, in air that comes from ahead (`suit.wind`). Only cruise there, no hovering
// (user, 2027-01-01): hands off, he is 20 km/h slower than it. Instead of landing he holds on to its back or its wings and is carried along.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { cfg } from './config';
import { armThrottle, type Input } from './sticks';
import type { State } from './state';

/** m/s: what cruise settles at with the hands off, and how much slower than the airliner that is to be. */
export const IDLE = Math.sqrt(cfg.cruiseIdleAccel / cfg.dragCruise), BEHIND = 20 / 3.6, HEAD = IDLE + BEHIND;
/** gap: m over the skin from which he can grab it; rel: m/s against it at most; high: m of the shoulders over it when he hangs on; low: no slower through the air (m/s); off: s after letting go, aft: m/s he drifts back then (hands off: a hop of some 20 m to the next place). */
export const HOLD = { gap: 4.2, rel: 17, high: 0.07, low: 15, off: 2.7, aft: 7 };
/** Hands off (user, 2027-01-02: too hard on a phone): he turns back to the front by himself (1/s); low over the skin for a moment he sinks onto it. */
export const AID = { turn: 1.5, high: 9, wait: 0.45, sink: 4, rel: 13 };
export const over = (s: State, out = new Vector3()) => out.copy(s.vel).add(s.wind ?? ZERO); // his speed against the airliner
const ZERO = new Vector3(), UP = new Vector3(0, 1, 0), FLAT = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, -1, 0))), v = new Vector3();

/** The skin under him that he can hold on to: its height, or null. */
export function under(s: State, gap = HOLD.gap): number | null {
  let h = -Infinity; for (const b of s.obstacles) if (Math.abs(s.pos.x - b.x) < b.hx + 0.3 && Math.abs(s.pos.z - b.z) < b.hz + 0.3 && b.h < s.pos.y + 0.4 && b.h > h) h = b.h;
  if (h === -Infinity || s.pos.y - h >= gap) return null; const q = s.skin?.(s.pos.x, s.pos.z) ?? h; return q < s.pos.y + 0.4 && q > h - 1.6 ? q : h; // (the boxes stand a little over its round back)
}
/** Flying there: never slower than flying allows, never upright. */
export function keepFlying(s: State) {
  s.braked = false; s.stopV0 = s.stopA = 0; s.autoLand = s.stopLatch = s.standUp = false;
  if (s.mode === 'hover' || s.mode === 'ground' || s.mode === 'flip') {
    s.mode = 'cruise'; s.pitchLatch = true; s.slam = s.vClimb = s.looping = s.onGround = false; s.rollAcc = s.inv = s.wheelBank = 0; s.ref.set(0, 1, 0);
    if (over(s, v).length() < 9 || s.vel.length() < HOLD.low) s.vel.copy(s.wind!).negate(); // held up by something: along with the airliner
  }
  const V = s.vel.length(); if (s.mode === 'cruise' && V < HOLD.low) { if (V < 1) s.vel.copy(s.wind!).negate(); s.vel.setLength(HOLD.low); }
}
/** What helps him with the hands off; mouse and keys steer by the view instead. */
export function ease(s: State, inp: Input, dt: number) {
  if (s.armLatch && armThrottle(inp.lx, inp.rx) < 0.15) s.armLatch = false; // the arms spread to let go are not yet the throttle
  if (s.mode !== 'cruise' || s.desk || Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry)) > 0.05) { s.calmT = 0; return; } s.calmT += dt;
  const e = Math.atan2(s.vel.x, s.vel.z); if (!s.vClimb && !s.looping) s.vel.applyAxisAngle(UP, -e * (1 - Math.exp(-AID.turn * dt)));
  if (s.station) { s.station = false; s.vel.z += (HEAD - s.vel.z) * (1 - Math.exp(-dt)); } // a mission that wants him beside it: no falling back
  if (s.calmT < AID.wait || s.t < s.freeAt || over(s, v).length() > AID.rel) return; const h = under(s, AID.high); if (h !== null) s.pos.y -= Math.min(AID.sink, Math.max(0, s.pos.y - h - HOLD.high)) * dt;
}
/** Close over the skin, about as fast as it: he takes hold. */
export function grab(s: State) {
  if (s.mode !== 'cruise' || s.t < s.freeAt || s.throttle > 0.45 || s.vClimb || s.looping) return; const h = under(s); if (h === null || over(s, v).length() > HOLD.rel || v.y > 5) return;
  s.cling = true; s.gripped = true; s.gripLatch = true; s.gripT = 0; s.stun = 0; s.rollAcc = s.inv = s.wheelBank = s.bank = s.throttle = s.path = 0; s.w.set(0, 0, 0);
}
/** Holding on: drawn down to the skin, slides to a stop, head to the front. Arms spread, both hands down or the take-off button: off again. */
export function clingStep(s: State, inp: Input, dt: number) {
  s.gripT += dt; const h = under(s), k = 1 - Math.exp(-dt * 9), r = over(s, v); r.multiplyScalar(Math.exp(-dt * 7)); s.pos.x += r.x * dt; s.pos.z += r.z * dt; if (h !== null) s.pos.y += (h + HOLD.high - s.pos.y) * k;
  s.vel.copy(s.wind!).negate().add(r.setY(0)); s.q.slerp(FLAT, k); s.heading = s.look = s.lastLook = 0; s.ref.set(0, 1, 0); s.free.copy(s.pos); s.thrust = cfg.mass * cfg.g * 0.1; s.gLoad = 1; s.path = 0; s.throttle = 0;
  for (const f of [s.FL, s.FR, s.JL, s.JR, s.Ffeet]) f.set(0, 0, 0);
  const most = Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry)); if (s.gripLatch && most < 0.15 && inp.to < 0.5) s.gripLatch = false;
  const go = inp.to > 0.5 || armThrottle(inp.lx, inp.rx) > 0.5 || (inp.ly < -0.6 && inp.ry < -0.6) || s.ask || (s.desk && (s.desk.climb || (s.desk.vs ?? 0) > 0)); s.ask = null;
  if (h === null || (go && !s.gripLatch && s.gripT > 0.4)) { s.cling = false; s.letGo = true; s.freeAt = s.t + HOLD.off; s.pos.y += 0.3; s.vel.copy(s.wind!).negate(); s.vel.y = h === null ? 0 : 9; if (h !== null) { /* the fin right behind: forward and to the side */ const fin = s.obstacles.some((b) => b.h > s.pos.y + 2 && Math.abs(b.x - s.pos.x) < b.hx + 1 && b.z < s.pos.z && b.z + b.hz > s.pos.z - 14); if (fin) { s.pos.z += 0.8; s.vel.z += 9; s.vel.x += s.pos.x < 0 ? -8 : 8; } else s.vel.z -= HOLD.aft; } s.pitchLatch = true; s.toSpent = true; s.armLatch = true; }
}
