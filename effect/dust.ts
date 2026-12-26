// Landing dust: a low ring that runs out over the ground, rolling puffs and small chips. Scaled by the landing speed.
import * as THREE from 'three';
import { rng, type Fx, type FxOptions } from './common';
import { Kind, Particles } from './particles';

export type DustOptions = {
  /** Ground colour (sRGB as seen on screen). */ color?: THREE.ColorRepresentation;
  /** Horizontal speed at touchdown (m/s): the dust is dragged along. */ drift?: THREE.Vector3;
  /** 0 = no chips (sand, snow, water), 1 = normal. */ debris?: number;
};
export class LandingDust implements Fx {
  private r: () => number;
  private c = new THREE.Color();
  private chip = new THREE.Color();
  constructor(private p: Particles, o: FxOptions = {}) { this.r = rng(o.seed ?? 2); }
  /** `at` = point on the ground, `speed` = downward speed (m/s): 1 soft, 6 firm, 15 or more a slam. */
  trigger(at: THREE.Vector3, speed: number, o: DustOptions = {}) {
    if (!(speed > 0.4)) return;
    const { p, r, c } = this, k = Math.min(speed / 15, 1), s = Math.pow(k, 0.65), { x, y, z } = at, dx = (o.drift?.x ?? 0) * 0.35, dz = (o.drift?.z ?? 0) * 0.35;
    c.set(o.color ?? 0xcfc6b4).convertLinearToSRGB(); // the shader works in screen colours
    p.emit(Kind.ring, x, y + 0.04, z, 0, 1, 0, 1, 0.4, 1.6 + 6.5 * s, 0.45 + 0.6 * s, 0, r(), c, 0.3 + 0.45 * k, 0, y, 0);
    for (let i = 0, n = p.count(12 + 48 * s); i < n; i++) {
      const a = (i + r()) / n * 6.2832, v = (2.2 + 11 * s) * (0.35 + 0.8 * r()), up = (0.25 + 1.2 * s) * r(), q = 0.25 + 0.3 * r();
      p.emit(Kind.puff, x + Math.cos(a) * q, y + 0.08, z + Math.sin(a) * q, Math.cos(a) * v + dx, up, Math.sin(a) * v + dz, 3.2, 0.12 + 0.12 * s, (0.4 + 0.72 * s) * (0.6 + 0.8 * r()),
        (0.8 + 1.1 * s) * (0.7 + 0.5 * r()), 0.03 * r(), r(), c, 0.42 + 0.3 * k, -0.25, y, 1);
    }
    const m = Math.round((o.debris ?? 1) * p.count(34 * k));
    this.chip.copy(c).multiplyScalar(0.62);
    if (k > 0.12) for (let i = 0; i < m; i++) {
      const a = r() * 6.2832, v = (1.5 + 6 * s) * (0.4 + 0.8 * r());
      p.emit(Kind.chip, x + Math.cos(a) * 0.3, y + 0.05, z + Math.sin(a) * 0.3, Math.cos(a) * v + dx, (1.5 + 5 * s) * (0.4 + 0.7 * r()), Math.sin(a) * v + dz, 0.5, 0.012 + 0.03 * r() * s, 0.012 + 0.03 * r() * s, 0.7 + 0.7 * r(), 0, r(), this.chip, 1, 9.8, y);
    }
  }
  update() {}
  shift() {}
  dispose() {}
}
