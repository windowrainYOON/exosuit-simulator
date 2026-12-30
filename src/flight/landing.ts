// Slowing down for good: emergency stop, the landing by itself, the superhero landing.
import { Quaternion, Vector3 } from 'three';
import { cfg } from './config';
import { armThrottle, clamp, type Input, Y } from './sticks';
import type { State } from './state';
import { contact, floorBelow } from './world';

/** Scripted flight: the jets that make `force` (N) while carrying the weight; the hands take `share` of it. */
function push(suit: State, force: Vector3, m: number, share: number) {
  suit.Ffeet.copy(force).addScaledVector(Y, m * cfg.g); suit.thrust = suit.Ffeet.length();
  suit.FL.copy(suit.Ffeet).multiplyScalar(share / 2); suit.FR.copy(suit.FL); suit.Ffeet.multiplyScalar(1 - share);
}

/** Emergency stop under way: against the way it goes, the weight carried; nothing else acts. */
export function stopForce(suit: State, force: Vector3, dt: number) {
  const m = cfg.mass, g = cfg.g;
  const V = suit.vel.length();
  if (V < 0.8 || suit.mode !== 'hover' || suit.onGround) suit.stopV0 = suit.stopA = 0;
  else {
    const lim = (cfg.stopMinG + (Math.sqrt(cfg.stopMaxG ** 2 - 1) - cfg.stopMinG) * clamp((suit.stopV0 - 15) / (cfg.stopFast - 15), 0, 1)) * g;
    suit.stopA = Math.min(lim, suit.stopA + (lim / cfg.stopOnset) * dt, Math.sqrt((2 * lim * V) / cfg.stopEase));
    push(suit, force.copy(suit.vel).multiplyScalar((-suit.stopA * m) / V), m, 0.5);
  }
}

/** Coming down by itself: brakes, drops, and hits the ground running. */
export function landForce(suit: State, force: Vector3) {
  const m = cfg.mass, g = cfg.g;
  const h = Math.max(0, suit.pos.y - cfg.comHeight - floorBelow(suit)), hv = new Vector3(suit.vel.x, 0, suit.vel.z), hs = hv.length();
  const dir = hs > 0.3 ? hv.divideScalar(hs) : new Vector3(Math.sin(suit.heading), 0, Math.cos(suit.heading)), braking = hs > cfg.landRun + 0.8;
  const drop = braking ? (h > 1.5 ? Math.min(cfg.landDrop, 2 * h) * clamp(1.7 - hs / 60, 0.45, 1) : 0.2) : Math.min(cfg.landDrop, 3.5 + 1.8 * h); // brakes first, then straight down onto the feet
  force.copy(dir).multiplyScalar(m * clamp(8 * (Math.min(cfg.landRun, suit.landV) - hs), -suit.landA, 3)); force.y = m * clamp(9 * (-drop - suit.vel.y), -20, 32);
  push(suit, force, m, 0);
  for (const [F, side] of [[suit.FL, 1], [suit.FR, -1]] as const) { // the palms hold it level: down, a little out and ahead
    F.set(-Math.cos(suit.heading) * side, 0, Math.sin(suit.heading) * side).multiplyScalar(0.45).addScaledVector(Y, 1).addScaledVector(dir, -0.35).multiplyScalar(0.14 * m * g); suit.Ffeet.sub(F);
  }
}

/** Watches for a slow-down that means landing, and for the hands that call the landing off. */
export function landWatch(suit: State, inp: Input, dt: number) {
  const V = suit.vel.length(); suit.slowRate += ((V - suit.lastV) / dt - suit.slowRate) * Math.min(1, dt * 8); suit.lastV = V;
  const inward = -armThrottle(inp.lx, inp.rx), other = Math.max(Math.abs(inp.ly + inp.ry), Math.abs(inp.ly - inp.ry)) / 2;
  suit.brakeT = suit.mode === 'cruise' && !suit.vClimb && inward > 0.15 && inward >= cfg.brakeLead * other && !(suit.rollArmed && cfg.brakeLead) ? suit.brakeT + dt : 0;
  const h = suit.pos.y - cfg.comHeight - floorBelow(suit);
  if (suit.water || suit.slam || suit.stun > 0 || suit.stopping || suit.onGround || (suit.mode !== 'cruise' && suit.mode !== 'hover')) { if (suit.mode !== 'hover' || !suit.onGround) suit.autoLand = false; suit.slowT = 0; suit.fromFast = false; return; }
  if (suit.autoLand) {
    const fwd = Math.max(Math.abs(inp.lx + inp.rx) / 2, Math.abs(inp.ly + inp.ry) / 2, Math.abs(inp.ly - inp.ry) / 2);
    if (suit.landLatch && fwd < 0.15) suit.landLatch = false;
    if (armThrottle(inp.lx, inp.rx) > 0.35 || (!suit.landLatch && fwd > 0.3) || suit.ask || h > cfg.landHeight + 8) { suit.autoLand = suit.fromFast = false; suit.slowT = 0; suit.pitchLatch = suit.downLatch = true; }
    return;
  }
  // The brake is the arms pulled in. Begun in cruise it counts on through the change to hover.
  if (suit.mode === 'cruise') suit.fromFast = true;
  suit.slowT = suit.fromFast && suit.slowRate < -0.3 && armThrottle(inp.lx, inp.rx) < -0.15 ? suit.slowT + dt : 0;
  if (suit.mode === 'hover' && !suit.slowT) suit.fromFast = false;
  if (suit.slowT < cfg.landAfter || h > cfg.landHeight || h < 0.5) return;
  suit.autoLand = suit.landLatch = true; suit.slowT = 0; suit.landV = Math.hypot(suit.vel.x, suit.vel.z); suit.landA = clamp((suit.landV - cfg.landRun) / cfg.landTime, 1.5 * cfg.g, cfg.landMaxG * cfg.g);
  if (suit.mode === 'cruise') { suit.mode = 'hover'; suit.vClimb = suit.looping = suit.gcas = suit.gcasFail = false; suit.rollAcc = suit.inv = suit.climbT = 0; suit.altHold = null; }
  if (Math.hypot(suit.vel.x, suit.vel.z) > 0.5) suit.heading = suit.look = suit.lastLook = Math.atan2(suit.vel.x, suit.vel.z);
}

export function startFlip(suit: State) {
  suit.mode = 'flip';
  suit.flipT = 0;
  suit.vClimb = false;
  suit.flipQ0.copy(suit.q);
  if (Math.hypot(suit.vel.x, suit.vel.z) > 0.5) suit.heading = Math.atan2(suit.vel.x, suit.vel.z);
  // Turn from the dive attitude to upright, plus one full extra turn about the same axis.
  const d = new Quaternion().setFromAxisAngle(Y, suit.heading).multiply(suit.q.clone().invert());
  if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
  const sh = Math.sqrt(Math.max(0, 1 - d.w * d.w));
  if (sh < 1e-4) suit.flipAxis.set(1, 0, 0).applyAxisAngle(Y, suit.heading);
  else suit.flipAxis.set(d.x / sh, d.y / sh, d.z / sh);
  suit.flipAngle = 2 * Math.acos(clamp(d.w, -1, 1)) + 2 * Math.PI;
}

/** Scripted tumble: attitude follows a fixed rotation, speed bleeds to a controlled feet-first drop. */
export function flipStep(suit: State, dt: number) {
  suit.flipT += dt;
  const s = Math.min(suit.flipT / cfg.flipTime, 1), e = s * s * (3 - 2 * s);
  suit.q.copy(new Quaternion().setFromAxisAngle(suit.flipAxis, e * suit.flipAngle).multiply(suit.flipQ0));
  suit.w.set(0, 0, 0);
  const v0 = suit.vel.clone();
  suit.vel.lerp(new Vector3(suit.vel.x * 0.2, -cfg.heroDropSpeed, suit.vel.z * 0.2), 1 - Math.exp(-4 * dt));
  suit.gLoad = v0.sub(suit.vel).length() / dt / cfg.g;
  suit.thrust = 0;
  suit.FL.set(0, 0, 0); suit.FR.set(0, 0, 0); suit.JL.set(0, 0, 0); suit.JR.set(0, 0, 0); suit.Ffeet.set(0, 0, 0);
  const py = suit.pos.y;
  suit.pos.addScaledVector(suit.vel, dt);
  if (s >= 1) { suit.mode = 'hover'; suit.slam = true; suit.vsCmd = 0; }
  contact(suit, py);
}
