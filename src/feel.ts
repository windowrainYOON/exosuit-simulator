// Weight of thrust: how the camera, the flames, the body, the sound and the rumble answer the suit's real acceleration.
// Presentation only: it reads the flight state after each physics step and never changes it.
import * as THREE from 'three';

/** All of it in one place. strength scales everything; on: false = the feel before this. */
export const FEEL = {
  on: true,
  strength: 1,
  // Camera inertia (m, along the view's own axes; the view direction itself does not move, so the aim stays put).
  back: 1.6, // falls behind at hard acceleration ...
  close: 0.9, // ... closes in when slowing (the airbrake camera takes this over while it is open)
  side: 0.7, // pushed to the outside of a turn
  drop: 1, rise: 0.4, // sinks under g and at a launch; rises a little when a climb is stopped
  near: 2.3, // never closes in past this distance
  frame: 0.28, // side and drop stay under this share of the camera distance, so the suit stays in the picture
  refLong: 17, refSide: 32, refVert: 26, // m/s^2 where each reaches ~3/4 of its limit
  tau: 0.09, slow: 1.1, wash: 0.45, // s, s, share: a steady push eases off, a new one is felt
  attack: 7, release: 3.4, // 1/s: ~0.6 s to catch up
  jump: 0.35, // s: a launch kick (speed set in one step) is felt over this time
  // Onset of a boost, a launch or a climb.
  fov: 6, fovIn: 0.12, fovOut: 0.4, // degrees, s, s
  lean: 2.6, // rad/s kick on the torso lean spring (~5 deg into the thrust)
  dip: 0.06, dipTime: 0.13, // m, s: the body sinks into the push
  plumeLow: 0.4, plumeHigh: 1.28, plumeIn: 0.14, plumeOut: 0.32, // flame length: small and bright, past full, back to 1
  gap: 0.6, // s between onsets
  // Thrust vibration: slow sines instead of per-frame noise (m of camera / airframe at 3 g of thrust).
  camVib: 0.016, bodyVib: 0.009, phone: 0.5,
};

export type FeelState = {
  mode: string; vel: THREE.Vector3; throttle: number; thrust: number; launched: boolean; crashed: boolean; braked: boolean;
  hardLanded: boolean; slam: boolean; stun: number; onGround: boolean; vsCmd: number;
};
const cl = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);
const R = new THREE.Vector3(), U = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3();

/** Steady pad rumble [strong, weak], only while the suit really gains speed in cruise; hovering, gliding along, turning and slowing are still. */
export function steadyRumble(mode: string, vel: THREE.Vector3, acc: THREE.Vector3): [number, number] {
  const v = vel.length(), a = mode === 'cruise' && v > 1 ? acc.dot(vel) / v : 0, k = cl((a - 4) / 14, 0, 1); // m/s^2: from 4, full at 18
  return [0.22 * k, 0.3 * k];
}

export class ThrustFeel {
  /** Filtered acceleration (world, m/s^2) and its slow part. */
  readonly acc = new THREE.Vector3();
  private readonly fast = new THREE.Vector3();
  private readonly slow = new THREE.Vector3();
  private readonly pend = new THREE.Vector3(); // launch kick still to be felt (m/s)
  private readonly last = new THREE.Vector3();
  private seen = false;
  private boostArmed = true; private climbArmed = true; private lastMode = '';
  /** Seconds since the last onset and its strength 0..1. */
  t = 9; k = 0;
  /** Camera offset, eased (m): back +, right +, up +. */
  back = 0; side = 0; up = 0;
  private clock = 0;

  /** Nothing carried over (reset, crash, slam). */
  calm() { this.fast.set(0, 0, 0); this.slow.set(0, 0, 0); this.pend.set(0, 0, 0); this.acc.set(0, 0, 0); this.seen = false; }
  reset() { this.calm(); this.t = 9; this.k = this.back = this.side = this.up = 0; this.boostArmed = this.climbArmed = true; }

  /** After each physics step. Returns the strength of an onset starting now, else 0. */
  step(dt: number, s: FeelState): number {
    this.t += dt;
    const fly = s.mode === 'hover' || s.mode === 'cruise' || s.mode === 'fall';
    if (!fly && !s.launched || s.crashed || s.braked || s.hardLanded || s.slam || s.stun > 0) { this.calm(); this.last.copy(s.vel); this.seen = true; }
    else {
      if (!this.seen) this.last.copy(s.vel), this.seen = true;
      D.copy(s.vel).sub(this.last); this.last.copy(s.vel);
      if (D.length() > 90 * dt) { if (s.launched) this.pend.add(D); D.set(0, 0, 0); } // no real push is that hard: a set speed
      const p = Math.min(1, dt / FEEL.jump * 1.6);
      D.addScaledVector(this.pend, p).divideScalar(dt); this.pend.multiplyScalar(1 - p);
      this.fast.lerp(D, 1 - Math.exp(-dt / FEEL.tau));
      this.slow.lerp(this.fast, 1 - Math.exp(-dt / FEEL.slow));
      this.acc.copy(this.fast).addScaledVector(this.slow, -FEEL.wash);
    }
    // Onsets: a launch, the arms going out in cruise, a climb starting in hover, the relight after a fall.
    let k = 0;
    if (s.throttle < 0.2) this.boostArmed = true;
    if (s.vsCmd < 1) this.climbArmed = true;
    if (s.launched) k = 1;
    else if (s.mode === 'cruise' && s.throttle > 0.45 && this.boostArmed) { this.boostArmed = false; k = cl(0.4 + 0.6 * s.throttle, 0, 1); }
    else if (s.mode === 'hover' && !s.onGround && s.vsCmd > 4 && s.vel.y < s.vsCmd - 2 && this.climbArmed && this.t > 2) { this.climbArmed = false; k = 0.55; }
    else if (this.lastMode === 'fall' && (s.mode === 'hover' || s.mode === 'cruise') && !s.onGround) k = 0.9;
    if (s.launched) this.climbArmed = this.boostArmed = false;
    this.lastMode = s.mode;
    if (!FEEL.on || !k || (this.t < FEEL.gap && !s.launched)) return 0;
    this.t = 0; this.k = k;
    return k * FEEL.strength;
  }

  /** Eases the camera offset. q = view, dist = camera distance, gate 0..1 (other cameras, calm motion), brake 0..1. */
  camera(dt: number, q: THREE.Quaternion, dist: number, gate: number, brake: number) {
    const g = FEEL.on ? FEEL.strength * gate : 0, a = this.acc;
    R.set(1, 0, 0).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q); B.set(0, 0, 1).applyQuaternion(q);
    const f = -a.dot(B), cap = FEEL.frame * dist;
    const to = (x: number, max: number, ref: number) => Math.min(max, cap) * Math.tanh(x / ref), v = a.dot(U);
    const want = [f > 0 ? FEEL.back * Math.tanh(f / FEEL.refLong) : Math.min(FEEL.close, Math.max(dist - FEEL.near, 0)) * (1 - cl(brake, 0, 1)) * Math.tanh(f / FEEL.refLong),
      -to(a.dot(R), FEEL.side, FEEL.refSide), -to(v, v > 0 ? FEEL.drop : FEEL.rise, FEEL.refVert)];
    const ease = (x: number, w: number) => x + (w * g - x) * (1 - Math.exp(-dt * (Math.abs(w * g) > Math.abs(x) ? FEEL.attack : FEEL.release)));
    this.back = ease(this.back, want[0]); this.side = ease(this.side, want[1]); this.up = ease(this.up, want[2]);
    this.clock = (this.clock + dt) % 1000;
  }

  /** Extra degrees of field of view, on top of the camera's own (not part of its dolly zoom). */
  get fov() {
    if (!FEEL.on || this.t > 4) return 0;
    const t = this.t, e = t < FEEL.fovIn ? Math.sin((t / FEEL.fovIn) * Math.PI / 2) : Math.exp(-(((t - FEEL.fovIn) / FEEL.fovOut) ** 1.5));
    return FEEL.fov * this.k * FEEL.strength * e;
  }
  /** Flame length factor: a small bright flash, past full, back to 1. */
  get plume() {
    const t = this.t, end = FEEL.plumeIn + FEEL.plumeOut;
    if (!FEEL.on || t >= end) return 1;
    const s = (x: number) => x * x * (3 - 2 * x);
    const p = t < FEEL.plumeIn ? FEEL.plumeLow + (FEEL.plumeHigh - FEEL.plumeLow) * s(t / FEEL.plumeIn) : 1 + (FEEL.plumeHigh - 1) * (1 - s((t - FEEL.plumeIn) / FEEL.plumeOut));
    return 1 + (p - 1) * this.k * Math.min(FEEL.strength, 1);
  }
  /** How far the body sinks against the push (m). */
  get dip() { const x = this.t / FEEL.dipTime; return FEEL.on && x < 2 ? FEEL.dip * this.k * FEEL.strength * Math.sin((x * Math.PI) / 2) ** 2 : 0; }

  /** Smooth vibration by thrust (in g), about unit size. o = another place, another phase. */
  vib(out: THREE.Vector3, thrustG: number, o = 0) {
    const t = this.clock + o, w = 6.2832, k = FEEL.on ? (cl(thrustG - 0.7, 0, 3) / 3) * FEEL.strength : 0;
    return out.set(Math.sin(t * 7.3 * w) * 0.6 + Math.sin(t * 11.9 * w + 1) * 0.4, Math.sin(t * 8.9 * w + 2) * 0.6 + Math.sin(t * 13.1 * w) * 0.4, Math.sin(t * 6.1 * w + 4) * 0.5).multiplyScalar(k);
  }
}
