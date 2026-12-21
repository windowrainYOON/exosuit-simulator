// Pure flight physics. No scene objects: three.js math only.
// Frame: +Y up, +Z forward, -X right, +X left.
// Stick y > 0 = pushed up. J = exhaust direction, F = -J = reaction force.
import { Euler, Quaternion, Vector3 } from 'three';
import { cfg, DT } from './config';

export interface Input {
  lx: number; ly: number; rx: number; ry: number; // sticks, -1..1
  lt: number; rt: number; // triggers, 0..1
}
export const ZERO_INPUT: Input = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };

const DEG = Math.PI / 180;
const Y = new Vector3(0, 1, 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Stick deflection -> tilt degrees (signed). Log curve inside trim, steep outside. */
export function shape(a: number): number {
  const s = Math.min(Math.abs(a), 1);
  const { trim, innerMaxDeg: i, outerMaxDeg: o, logK: k } = cfg;
  const d = s <= trim
    ? (i * Math.log1p((k * s) / trim)) / Math.log1p(k)
    : i + ((o - i) * (s - trim)) / (1 - trim);
  return Math.sign(a) * d;
}

export class Suit {
  pos = new Vector3(); // CoM (shoulders)
  vel = new Vector3();
  q = new Quaternion();
  w = new Vector3(); // angular velocity, world frame
  heading = 0; // rad about +Y; forward = (sin, 0, cos)
  mode: 'hover' | 'cruise' = 'hover';
  stun = 0; // hard-landing freeze timer
  // Telemetry, world frame, newtons.
  JL = new Vector3(); JR = new Vector3();
  FL = new Vector3(); FR = new Vector3();
  Ffeet = new Vector3();
  thrust = 0;
  bank = 0; // cruise bank, rad, + = right
  hardLanded = false; // true for the step a hard landing happens

  constructor() { this.reset(); }

  reset() {
    this.pos.set(0, 10, 0);
    this.vel.set(0, 0, 0);
    this.q.identity();
    this.w.set(0, 0, 0);
    this.heading = 0;
    this.mode = 'hover';
    this.stun = 0;
  }

  up() { return Y.clone().applyQuaternion(this.q); }

  step(inp: Input, dt = DT) {
    const m = cfg.mass, g = cfg.g;
    this.hardLanded = false;
    if (this.stun > 0) { this.stun -= dt; inp = ZERO_INPUT; }
    const { lx: xL, ly: yL, rx: xR, ry: yR } = inp;
    const sx = clamp(xL + xR, -1, 1); // + = lean left
    const sy = clamp(yL + yR, -1, 1); // - = lean forward
    const throttle = clamp(-(yL + yR) / 2, -1, 1);
    const u = this.up();
    const hq = new Quaternion().setFromAxisAngle(Y, this.heading);
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    const tiltDeg = Math.acos(clamp(u.y, -1, 1)) / DEG;
    const fwdLean = u.dot(new Vector3(0, 0, 1).applyQuaternion(hq));

    if (this.mode === 'hover' && hSpeed > cfg.cruiseEnterSpeed && tiltDeg > cfg.cruiseEnterTiltDeg && fwdLean > 0 && throttle > 0) {
      this.mode = 'cruise';
    } else if (this.mode === 'cruise' && (this.vel.length() < cfg.cruiseExitSpeed || throttle < -0.8)) {
      this.mode = 'hover'; // speed loss or flare (both sticks up)
      this.heading = Math.atan2(this.vel.x, this.vel.z);
    }

    const force = new Vector3(0, -m * g, 0);
    let target: Quaternion;

    if (this.mode === 'hover') {
      // Attitude command: reaction pushes the body, body leans the same way.
      let pitch = shape(-sy); // + = forward
      if (pitch < 0) pitch *= cfg.backwardScale;
      let lean = shape(sx); // + = left (+X)
      const vH = this.vel.clone().applyQuaternion(hq.clone().invert());
      const brake = (v: number) => clamp(-cfg.brakeDegPerMps * v, -cfg.brakeMaxDeg, cfg.brakeMaxDeg);
      if (Math.abs(sy) < 0.05) pitch = brake(vH.z); // counter-tilt braking
      if (Math.abs(sx) < 0.05) lean = brake(vH.x);
      this.heading += cfg.yawRateMax * ((yL - yR) / 2) * dt; // yL<0, yR>0 -> right turn (-)
      // rotation.z < 0 leans the head toward +X (left).
      target = new Quaternion().setFromEuler(new Euler(pitch * DEG, this.heading, -lean * DEG, 'YXZ'));

      // Hand reaction forces in the heading frame.
      const hand = (x: number, y: number) =>
        new Vector3(cfg.handAccel * x, 0, -cfg.handAccel * y * (y > 0 ? cfg.backwardScale : 1))
          .multiplyScalar(m).applyQuaternion(hq);
      this.FL.copy(hand(xL, yL));
      this.FR.copy(hand(xR, yR));
      force.add(this.FL).add(this.FR);

      // Feet thrust along body up, compensated for tilt, plus vertical speed hold.
      const ay = cfg.vsGain * (cfg.vsMax * (inp.rt - inp.lt) - this.vel.y);
      this.thrust = clamp((m * (g + ay)) / Math.max(u.y, cfg.minCos), 0, 6 * m * g);
      force.addScaledVector(this.vel, -cfg.dragHover * m * this.vel.length());
      this.bank = 0;
    } else {
      // Cruise: body along velocity, belly down, lift from the back, bank-to-turn.
      const V = this.vel.length();
      const vd = this.vel.clone().divideScalar(V);
      const gamma = Math.asin(clamp(vd.y, -1, 1));
      this.heading = Math.atan2(vd.x, vd.z);
      this.bank = cfg.maxBankDeg * DEG * clamp(-sx + (yR - yL) / 2, -1, 1);
      target = new Quaternion().setFromAxisAngle(Y, this.heading)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 - gamma))
        .multiply(new Quaternion().setFromAxisAngle(Y, this.bank)); // + about local Y = right wing down

      const gammaT = cfg.climbMaxDeg * DEG * (inp.rt - inp.lt);
      const aLift = clamp((g * Math.cos(gamma)) / Math.cos(this.bank) + cfg.climbGain * V * (gammaT - gamma), -2 * g, 6 * g)
        * Math.min(1, (V / cfg.cruiseEnterSpeed) ** 2);
      const back = new Vector3(0, 0, -1).applyQuaternion(this.q);
      force.addScaledVector(back, m * aLift);
      this.thrust = m * (cfg.cruiseIdleAccel + cfg.cruiseMaxAccel * Math.max(throttle, 0));
      const c = cfg.dragCruise * (1 + cfg.airbrake * Math.max(-throttle, 0));
      force.addScaledVector(this.vel, -c * m * V);
      // Hands swept back along the body; thrust is carried by the feet term.
      this.FL.copy(u).multiplyScalar(this.thrust * 0.1);
      this.FR.copy(this.FL);
    }

    this.Ffeet.copy(u).multiplyScalar(this.thrust);
    force.add(this.Ffeet);
    this.JL.copy(this.FL).negate();
    this.JR.copy(this.FR).negate();

    // Attitude PD torque (unit inertia), critically damped.
    const e = new Quaternion().copy(target).multiply(this.q.clone().invert());
    if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w);
    const s = Math.sqrt(Math.max(0, 1 - e.w * e.w));
    const err = s < 1e-6 ? new Vector3() : new Vector3(e.x, e.y, e.z).multiplyScalar((2 * Math.acos(clamp(e.w, -1, 1))) / s);
    const wn = cfg.attWn;
    this.w.addScaledVector(err, wn * wn * dt).addScaledVector(this.w, -2 * wn * dt);
    const wl = this.w.length();
    if (wl > 1e-9) this.q.premultiply(new Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * dt)).normalize();

    this.vel.addScaledVector(force, dt / m);
    this.pos.addScaledVector(this.vel, dt);

    // Ground: feet may not go below y = 0. Landing zeroes velocity.
    const feetY = this.pos.y - cfg.comHeight * this.up().y;
    if (feetY < 0) {
      this.pos.y -= feetY;
      if (this.vel.y < -cfg.hardLandSpeed) { this.stun = cfg.hardLandTime; this.hardLanded = true; }
      if (this.vel.y < 0) this.vel.y = 0;
      if (this.mode === 'cruise' || this.hardLanded) { this.vel.set(0, 0, 0); this.mode = 'hover'; }
    }

    if (![this.pos.x, this.pos.y, this.pos.z, this.q.w].every(Number.isFinite)) this.reset();
  }
}
