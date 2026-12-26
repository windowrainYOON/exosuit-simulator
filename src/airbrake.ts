// Back airbrake: when it opens (from the real slowdown and the brake input) and how each flap moves. Visual only: it
// reads the flight state and never changes it. The flap numbers are the model's (modeling/source.tar.gz: suit/airbrake.py).
import * as THREE from 'three';

/** Right-side flaps (the left mirrors x): turn axis, full angle (rad) and full pivot travel (m) in the chest frame. */
export const FLAPS = [
  { bone: 'airbrake', axis: [0.55147, 0.83259, 0.05170], angle: 0.8029, travel: [-0.0140, 0.0040, -0.0120] },
  { bone: 'airbrake_main', axis: [0.70584, -0.11834, -0.69841], angle: 1.0199, travel: [-0.0460, 0.0120, -0.0840] },
  { bone: 'airbrake_low', axis: [0.59587, -0.10179, -0.79661], angle: 1.1741, travel: [-0.0780, -0.0080, -0.0840] },
] as const;

export const AIRBRAKE = {
  vOpen: 20, // m/s: opens only above this ...
  vClose: 14, // ... and closes under this (walking, hover, landing)
  decelOpen: 8.4, // m/s^2 of drag slowdown that opens it (gravity on a climb does not count)
  decelLow: 6.7, // under this (and no brake input) it closes again
  decelFull: 30, // fully open
  brakeFull: 0.75, // arms pulled in this far = full brake (past cfg.cutStick 0.8 the thrust cuts: free fall)
  brakeOpen: 0.2, // brake (0..1 of that) that opens it
  brakeLow: 0.08,
  minOpen: 0.35, // the smallest opening while open, so it reads
  hold: 0.4, // s: stays open at least this long (unless accelerating or too slow)
};
export type BrakeState = {
  mode: string; onGround: boolean; slam: boolean; stun: number; throttle: number;
  vel: { x: number; y: number; z: number };
};

const cl = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export class Airbrake {
  /** Overall opening 0..1 (a touch over 1 in the overshoot). */
  s = 0;
  open = false;
  /** Opening per flap, in the order of FLAPS: blade first, the low plate fans out, trapezius last; closing in reverse. */
  readonly u = [0, 0, 0];
  /** Weight of the full-body brake pose, 0..1 (strong braking in cruise only). */
  pose = 0;
  decel = 0; // m/s^2, filtered drag slowdown along the path
  private v = 0;
  private lastV = -1;
  private openT = 0;
  private t = 0;

  /** One physics step. */
  step(dt: number, st: BrakeState) {
    const { x, y, z } = st.vel, V = Math.hypot(x, y, z);
    const raw = this.lastV < 0 ? 0 : cl((this.lastV - V) / dt - (V > 1 ? (9.81 * y) / V : 0), -60, 60);
    this.lastV = V;
    this.decel += (raw - this.decel) * Math.min(1, dt * 12);
    this.t += dt;
    const air = !st.onGround && !st.slam && st.stun <= 0 && (st.mode === 'cruise' || st.mode === 'hover');
    const brake = st.mode === 'cruise' ? cl(-st.throttle / AIRBRAKE.brakeFull) : 0, speeding = st.throttle > 0.05;
    if (this.open) {
      this.openT += dt;
      if (!air || speeding || V < AIRBRAKE.vClose || (this.openT > AIRBRAKE.hold && this.decel < AIRBRAKE.decelLow && brake < AIRBRAKE.brakeLow)) this.open = false;
    } else if (air && !speeding && V > AIRBRAKE.vOpen && (this.decel > AIRBRAKE.decelOpen || brake > AIRBRAKE.brakeOpen)) {
      this.open = true;
      this.openT = 0;
    }
    const want = Math.max(cl((this.decel - AIRBRAKE.decelLow) / (AIRBRAKE.decelFull - AIRBRAKE.decelLow)), brake);
    const target = this.open ? AIRBRAKE.minOpen + (1 - AIRBRAKE.minOpen) * want : 0;
    // Spring with a small overshoot: about 0.35 s to open.
    const w = 13, z2 = 2 * 0.72 * w;
    this.v = (this.v + w * w * (target - this.s) * dt) / (1 + z2 * dt + w * w * dt * dt);
    this.s = cl(this.s + this.v * dt, 0, 1.08);
    if (this.s <= 0 && this.v < 0) this.v = 0;
    if (!this.open && this.s < 0.002 && Math.abs(this.v) < 0.05) this.s = this.v = 0;
    // Each flap shakes a little in the airflow, at its own rate.
    const a = this.s * cl(V / 60), T = this.t * 2 * Math.PI, s = this.s, over = Math.max(0, s - 1) * 0.7;
    this.u[0] = Math.max(0, ease((s - 0.3) / 0.7) + over + 0.014 * a * Math.sin(T * 6.3) * cl(s * 2 - 1));
    this.u[1] = Math.max(0, ease(s / 0.75) + over + 0.01 * a * Math.sin(T * 3.7 + 1));
    this.u[2] = Math.max(0, ease((s - 0.1) / 0.85) + over + 0.02 * a * Math.sin(T * 5.1 + 2));
    const p = st.mode === 'cruise' && air ? ease(cl((brake - 0.55) / 0.35)) * ease(cl((s - 0.4) / 0.4)) : 0;
    this.pose += (p - this.pose) * Math.min(1, dt * (p > this.pose ? 6 : 3)); // out slower than in, so the legs do not swing past the body
    if (this.pose < 0.001 && p === 0) this.pose = 0;
  }
}

const AX = new THREE.Vector3();
/** Poses one flap bone. rest: its closed position; side 1 = left. Same path as the model's own clips. No allocation. */
export function poseFlap(bone: THREE.Object3D, rest: THREE.Vector3, k: number, u: number, side: number) {
  const f = FLAPS[k], m = side > 0 ? -1 : 1, c = cl(u), e = u - c;
  AX.set(f.axis[0], f.axis[1] * m, f.axis[2] * m); // mirrored turn: the axis keeps x and flips y, z
  bone.quaternion.setFromAxisAngle(AX, f.angle * u);
  // The arms swing out backwards first, then sideways.
  bone.position.set(rest.x + f.travel[0] * m * (Math.pow(c, 1.7) + e), rest.y + f.travel[1] * u, rest.z + f.travel[2] * (1 - Math.pow(1 - c, 1.8) + e));
}
