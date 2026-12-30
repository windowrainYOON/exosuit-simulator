// Free fall: the thrust is off.
import { Quaternion, Vector3 } from 'three';
import { cfg } from './config';
import { armThrottle, clamp, DEG, shape, wrapPi, Y } from './sticks';
import type { Frame, State } from './state';

export function fall(suit: State, f: Frame) {
  const { inp, dt, sx, force } = f, { lx: xL, ly: yL, rx: xR, ry: yR } = inp, m = cfg.mass, g = cfg.g;
  // Free fall: no thrust, no lift, only gravity and body drag (terminal speed by pose).
  // Belly-down arch until the sticks are touched; arms pulled in = head-down dive. Rolls like cruise.
  if (Math.max(Math.abs(xL), Math.abs(yL), Math.abs(xR), Math.abs(yR)) < 0.15) suit.fallLatch = false;
  const dive = !suit.fallLatch && armThrottle(xL, xR) < -0.3 ? 1 : 0;
  suit.diveS += (dive - suit.diveS) * Math.min(1, dt * 3);
  const V = suit.vel.length(), vt = cfg.fallVtArch + (cfg.fallVtDive - cfg.fallVtArch) * suit.diveS;
  force.addScaledVector(suit.vel, (-m * g * V) / (vt * vt)); // drag = g at terminal speed
  const rollThrow = suit.rollThrow; // roll reversed, as in cruise
  suit.rollAcc = rollThrow ? wrapPi(suit.rollAcc + cfg.rollRateMax * shape(rollThrow, 0.25, 1) * dt) : 0;
  suit.bank = wrapPi((Math.abs(sx) >= 0.05 ? shape(clamp(-sx, -1, 1), cfg.cruiseBankInnerDeg, cfg.maxBankDeg) * DEG : 0) + suit.rollAcc);
  f.target = new Quaternion().setFromAxisAngle(Y, suit.heading)
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 + 0.45 * Math.PI * suit.diveS))
    .multiply(new Quaternion().setFromAxisAngle(Y, suit.bank));
  suit.thrust = suit.throttle = suit.pullG = 0;
  suit.FL.set(0, 0, 0); suit.FR.set(0, 0, 0);
}
