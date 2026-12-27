// Camera motion of the attacks: the push-in of a charge, the kick of a shot, the settle after it. Presentation only; pure numbers,
// so main.ts decides where the camera stands and adds these on top. Every shot kicks AFTER it is aimed and comes back to rest.
import * as THREE from 'three';

export type Shot = 'palm' | 'chest' | 'rocket' | 'missile' | 'blast';
const deg = Math.PI / 180;
/** Peaks of each kick. w: rad/s of the spring (higher = snappier). side values are signed by the firing hand. */
export const SHOTCAM = {
  strength: 1, phoneRumble: 0.6,
  palm: { w: 22, pitch: 1.4, yaw: 0.5, roll: 1.3, back: 0.12, side: 0.03, fov: 4, rumble: 0.35 }, // degrees, m
  chest: { w: 10, pitch: 2, yaw: 0, roll: 0, back: 0.35, side: 0, fov: 10, rumble: 1 },
  rocket: { w: 15, pitch: 2.4, yaw: 0.6, roll: 1.6, back: 0.3, side: 0.06, fov: 6, rumble: 0.7 },
  missile: { w: 11, pitch: -0.5, yaw: 0.7, roll: 2, back: 0.35, side: 0.28, fov: 4, rumble: 0.35 }, // the shoulder dips as it leaves
  blast: { w: 14, pitch: 0.7, yaw: 0.3, roll: 0.5, back: 0.1, side: 0, fov: 1.5, rumble: 0.6 }, // a hit close by
  chargeFov: { palm: 5, chest: 9 }, // degrees narrower at full charge
  lockFov: 2, notch: 2.5, // narrower while a lock builds; short click when it is made
  rumblePos: 0.02, rumbleRot: 0.35, rumbleOut: 0.35, // m, degrees, s
  dirRate: 11, sideRate: 5, // 1/s: turning to another target; crossing to the other shoulder
};
const Z = 0.55, D = Math.sqrt(1 - Z * Z), PEAK = Math.exp((-Z / D) * Math.acos(Z)); // damped spring: peak of x = PEAK * v0 / w

export class ShotCam {
  // x, v of: pitch, yaw, roll (rad), back, side (m), fov (deg)
  private readonly x = [0, 0, 0, 0, 0, 0]; private readonly v = [0, 0, 0, 0, 0, 0];
  private w = 20; private t = 0; private rumble = 0; private click = 0; private chargeS = 0; private zoom = 0;

  /** side: +1 left hand, -1 right, 0 both. k scales it. */
  shoot(kind: Shot, side = 0, k = 1) {
    const s = SHOTCAM[kind], g = SHOTCAM.strength * k; this.w = s.w;
    [s.pitch * deg, s.yaw * deg * side, s.roll * deg * side, s.back, s.side * side, s.fov].forEach((p, i) => (this.v[i] += (p * g * s.w) / PEAK - this.v[i] * 0.5));
    this.rumble = Math.max(this.rumble, s.rumble * g);
    if (kind !== 'blast') this.chargeS = 0; // the squeeze lets go with the shot
  }
  lock() { this.click = 1; }
  /** charge 0..1 of the weapon being charged; lock 0..1 = progress of the lock being made. */
  step(dt: number, charge: number, kind: 'palm' | 'chest', lock: number) {
    this.t = (this.t + dt) % 1000;
    for (let left = dt; left > 1e-6; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.x.forEach((_, i) => { this.v[i] += (-this.w * this.w * this.x[i] - 2 * Z * this.w * this.v[i]) * h; this.x[i] += this.v[i] * h; });
    }
    this.rumble *= Math.exp(-dt / SHOTCAM.rumbleOut); this.click *= Math.exp(-dt / 0.1);
    this.chargeS += (charge - this.chargeS) * Math.min(1, dt * 12);
    const z = SHOTCAM.chargeFov[kind] * this.chargeS ** 1.5 + SHOTCAM.lockFov * lock + SHOTCAM.notch * this.click;
    this.zoom += (z - this.zoom) * Math.min(1, dt * 14);
  }
  reset() { this.x.fill(0); this.v.fill(0); this.rumble = this.click = this.chargeS = this.zoom = 0; }

  /** Smooth trembling (sines, no per-frame noise): the shot's, plus a faint one as a charge fills. */
  private shake(a: number, b: number, o: number) { const r = this.rumble + 0.3 * this.chargeS ** 3, q = this.t * 6.2832; return r * (0.6 * Math.sin(q * a + o) + 0.4 * Math.sin(q * b + 2 * o)); }
  /** Offset along the view's axes (right, up, back), m. */
  offset(out: THREE.Vector3, phone = 1) { const r = SHOTCAM.rumblePos * phone; return out.set(-this.x[4] + r * this.shake(11, 17, 1), r * this.shake(13, 19, 2), this.x[3]); }
  /** Extra pitch (up +), yaw (left +) and roll, rad. */
  turn(phone = 1) { const r = SHOTCAM.rumbleRot * deg * phone; return [this.x[0] + r * this.shake(12, 18, 3), this.x[1] + r * this.shake(10, 16, 4), this.x[2] + r * this.shake(9, 14, 5)] as const; }
  get fov() { return this.x[5] - this.zoom; }
}

/** Turns unit vector d towards unit vector to, eased; no jump when the target changes. */
export function easeDir(d: THREE.Vector3, to: THREE.Vector3, k: number) {
  const a = d.angleTo(to); if (a < 1e-5) return d.copy(to);
  const ax = d.clone().cross(to); if (ax.lengthSq() < 1e-10) ax.set(0, 1, 0);
  return d.applyAxisAngle(ax.normalize(), a * Math.min(1, k)).normalize();
}
