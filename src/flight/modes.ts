// Which flight state the suit is in: the gestures that ask for another one, and the changes themselves.
import { cfg } from './config';
import { armThrottle, clamp, DEG, type Input } from './sticks';
import type { Frame, State } from './state';
import { Vector3 } from 'three';
import { groundAt } from './world';

/** The part of the throw both hands share (0 when they are apart). */
export const both = (l: number, r: number) => (l * r > 0 ? (l + r) / 2 : 0);
/** The hands less what is only left over from a change just made (vertical climb entry, emergency stop). */
export function settled(suit: State, inp: Input, dt: number): Input {
  // Vertical climb entry re-centers the sticks: the held position reads as neutral until the stick comes back.
  // The reference follows the thumb, slowly (a grip that slackens for a moment and tightens again is no
  // new pull); between it and the center the thumb gives nothing, so easing off is neither a pull nor a push.
  const ease = (an: number, y: number) => (an * y <= 0 || Math.abs(y) < 0.1 ? (Math.abs(an) < 0.05 ? 0 : an * Math.exp(-dt / 0.12)) : an + (y - an) * Math.min(1, dt / (Math.abs(y) > Math.abs(an) ? 1.2 : 0.8)));
  const past = (an: number, y: number) => (!an || an * y < 0 ? y : Math.sign(an) * Math.max(0, Math.abs(y) - Math.abs(an)));
  // Only what both hands do together: the gap between them is the steering wheel, that is never read as neutral. Out of the vertical climb: raw hands again.
  const c = both(inp.ly, inp.ry); suit.anchorL = suit.anchorR = suit.mode === 'cruise' && !suit.vClimb ? 0 : Math.abs(inp.ly) < 0.1 !== Math.abs(inp.ry) < 0.1 && suit.anchorL ? suit.anchorL * Math.exp(-dt / 0.5) : ease(suit.anchorL, c); // one thumb slipped off for a moment: kept, fading
  if (suit.anchorL) {
    const one = Math.abs(inp.ly) < 0.1 !== Math.abs(inp.ry) < 0.1, off = one ? 0 : c - past(suit.anchorL, c);
    inp = one ? { ...inp, ly: past(suit.anchorL, inp.ly), ry: past(suit.anchorL, inp.ry) } : { ...inp, ly: inp.ly - off, ry: inp.ry - off };
  }
  if (suit.stopLatch) { if (Math.max(inp.ly, inp.ry) < 0.12 || suit.mode !== 'hover') suit.stopLatch = false; else inp = { ...inp, ly: Math.min(inp.ly, 0), ry: Math.min(inp.ry, 0) }; }
  return inp;
}

/** The quick gestures. Returns: do the arms cut the thrust? Notes a barrel roll and how long the hands have been down. */
export function gestures(suit: State, { inp, dt, ask }: Frame): boolean {
  const { lx: xL, ly: yL, rx: xR, ry: yR } = inp;
  const handsUp = Math.min(yL, yR); // both hands must go up for the emergency stop
  if (handsUp <= cfg.brakeFrom) suit.lowT = suit.t;
  // Barrel roll (cruise, free fall): sticks held apart in y (half the gap past rollDiffMin), then both pulled inward
  // past rollInStick; held = rolling, faster the further in. While it is held, the inward pull is no airbrake or cut.
  const flick = suit.thumbs ? cfg.touchFlick : 1, diffY = (yL - yR) / 2, inward = -armThrottle(xL, xR);
  // Once rolling, a looser gesture keeps it going (rollKeep of both marks, and rollGrace s below that with both thumbs on).
  const air = suit.mode === 'cruise' || suit.mode === 'fall', kp = cfg.rollKeep;
  if (suit.thumbs) suit.rollArmed = false; // touch: hands apart and swinging inward stay a steering wheel (user rule 2026-12-31)
  else if (air && Math.abs(diffY) >= cfg.rollDiffMin && inward >= cfg.rollInStick) suit.rollArmed = true, suit.rollOff = 0;
  else if (suit.rollArmed) {
    const on = (xL || yL) && (xR || yR), same = Math.sign(diffY) === Math.sign(suit.rollThrow);
    if (same && Math.abs(diffY) >= cfg.rollDiffMin * kp && inward >= cfg.rollInStick * kp) suit.rollOff = 0; else suit.rollOff += dt;
    if (!air || !on || Math.abs(diffY) < 0.2 || suit.rollOff > cfg.rollGrace) suit.rollArmed = false;
  }
  suit.rollThrow = !suit.rollArmed ? 0 : suit.rollOff ? suit.rollThrow : Math.sign(diffY) * (0.5 + 0.5 * clamp((inward - cfg.rollInStick) / (1 - cfg.rollInStick), 0, 1)); // + = right
  // Arms snapped in to the stop, as quick as the emergency stop, cut the thrust (a slower pull, however far, brakes or descends); not with the sticks far apart in y (that is a roll starting or ending).
  if (inward <= 0) suit.inT = suit.t;
  const cut = ask === 'cut' || (inward >= cfg.cutStick * flick && suit.t - suit.inT <= cfg.brakeWindow && Math.abs(diffY) < 0.5 && !suit.rollArmed);
  if (inp.to < 0.5) suit.toSpent = false;
  if (!suit.toSpent) suit.launchAge += dt; // counted from letting go of the button: until then the thumb is busy
  if (suit.mode !== 'cruise') suit.wheelBank = 0;
  return cut;
}

export function change(suit: State, { inp, ask, sy, u, hq }: Frame, cut: boolean) {
  const { lx: xL, ly: yL, rx: xR, ry: yR } = inp, handsUp = Math.min(yL, yR);
  const hSpeed = Math.hypot(suit.vel.x, suit.vel.z);
  const tiltDeg = Math.acos(clamp(u.y, -1, 1)) / DEG;
  const fwdLean = u.dot(new Vector3(0, 0, 1).applyQuaternion(hq));

  if (suit.mode !== 'hover' || tiltDeg < cfg.standTiltDeg || (sy <= -0.6 && armThrottle(xL, xR) > -0.15)) suit.standUp = false; // upright again, or a clear push forward
  if (suit.mode === 'hover' && !suit.standUp && hSpeed > cfg.cruiseEnterSpeed && tiltDeg > cfg.cruiseEnterTiltDeg && fwdLean > 0 && sy < 0) {
    suit.mode = 'cruise';
    suit.pitchLatch = true; // sticks are still held down from the hover lean
  } else if (suit.mode === 'cruise') {
    // Emergency stop: hands snapped up fast (not a slow full nose-down).
    suit.braked = ask === 'stop' || (handsUp >= cfg.brakeStick * (suit.thumbs ? cfg.touchFlick : 1) && suit.t - suit.lowT <= cfg.brakeWindow);
    if (suit.braked || suit.vel.length() < cfg.cruiseExitSpeed || (suit.brakeT >= cfg.brakeHoverTime && suit.vel.length() <= cfg.brakeHoverSpeed * (suit.slowRate > -1.2 ? 1.2 : 1))) {
      suit.mode = 'hover'; suit.stopLatch = suit.braked; suit.standUp = true;
      if (suit.braked) suit.stopV0 = suit.vel.length(), suit.stopA = 0, suit.fromFast = false;
      if (Math.hypot(suit.vel.x, suit.vel.z) > 0.5) suit.heading = Math.atan2(suit.vel.x, suit.vel.z);
    } else if (cut) { // arms pulled hard in: thrust off, free fall
      suit.mode = 'fall';
      suit.fallLatch = true;
      suit.vClimb = suit.looping = suit.gcas = suit.gcasFail = false;
      suit.climbT = suit.rollAcc = suit.inv = 0;
    }
  } else if (suit.mode === 'hover' && cut && !suit.launchLatch && !suit.slam && suit.stun <= 0 && suit.pos.y - groundAt(suit) > 5) {
    suit.mode = 'fall'; // hover too: arms pulled hard in cut the thrust (not in the last 5 m, so a fast descent still lands)
    suit.fallLatch = true;
    suit.altHold = null;
    suit.rollAcc = 0;
  } else if (suit.mode === 'fall' && (armThrottle(xL, xR) >= cfg.relightStick || ask === 'stop')) { // arms spread out: thrust back
    suit.mode = suit.vel.length() >= cfg.cruiseExitSpeed ? 'cruise' : 'hover';
    suit.pitchLatch = true;
    suit.ref.set(0, 0, 0);
    suit.rollAcc = 0;
    suit.vsCmd = 0;
  }

  if (suit.mode === 'hover' && suit.launchHoldT >= cfg.launchClimbHold) { // held launch: straight into the vertical climb
    suit.mode = 'cruise';
    suit.altHold = null;
    suit.launchLatch = false;
    suit.launchHoldT = 0;
    suit.ref.set(0, 0, 0);
    suit.vClimb = true;
    suit.vcT = 0;
    suit.anchorL = suit.anchorR = both(yL, yR); // the thumbs as they are now read as neutral
  }
}
