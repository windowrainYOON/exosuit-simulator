// Explosion: flash, fireball that cools into smoke, shock ring, sparks and a short light. Graphics only.
import * as THREE from 'three';
import { rng, step, type Fx, type FxOptions } from './common';
import { Kind, Particles } from './particles';

export type ExplosionOptions = {
  /** Fireball radius (m). */ size?: number;
  /** Time until the smoke is gone (s). */ duration?: number;
  /** Ground height, if there is ground near: the fire stays above it and a dust ring runs out. */ floorY?: number;
};
const FLASH = new THREE.Color(1, 0.8, 0.5), SOOT = new THREE.Color(0.2, 0.185, 0.18), SMOKE = new THREE.Color(0.36, 0.34, 0.33), SPARK = new THREE.Color(1, 0.55, 0.16),
  SHOCK = new THREE.Color(0.95, 0.88, 0.78), DUST = new THREE.Color(0.72, 0.67, 0.58);

export class Explosion implements Fx {
  /** One light for all explosions, always in the scene (adding a light later would recompile every material). null on low. */
  readonly light: THREE.PointLight | null;
  private r: () => number;
  private peak = 0;
  private age = 1;
  private hold = 0.3;
  constructor(scene: THREE.Object3D, private p: Particles, o: FxOptions = {}) {
    this.r = rng(o.seed ?? 1);
    this.light = p.quality === 'low' ? null : new THREE.PointLight(0xffa860, 0, 1, 1.6);
    if (this.light) scene.add(this.light);
  }
  trigger(at: THREE.Vector3, o: ExplosionOptions = {}) {
    const { p, r } = this, S = o.size ?? 4, T = o.duration ?? 2.6, fl = o.floorY ?? -1e5, { x, y, z } = at;
    p.emit(Kind.glow, x, y, z, 0, 0, 0, 1, S * 2.2, S * 3.6, 0.09 * T, 0, 0, FLASH, 1.5, 0, fl);
    p.emit(Kind.shell, x, y, z, 0, 0, 0, 1, S * 0.4, S * 4.2, 0.2 * T, 0.01, r(), SHOCK, 0.5, 0, fl, 1);
    if (y - fl < S * 2) p.emit(Kind.ring, x, fl + 0.05, z, 0, 1, 0, 1, S * 0.5, S * 4.5, 0.4 * T, 0.03, r(), DUST, 0.6, 0, fl, 0);
    // Smoke first (behind), then fire over it: the pool draws in the order of birth.
    for (let i = 0, n = p.count(20); i < n; i++) {
      const [a, b, c] = this.dir(), v = S * (0.7 + 1.2 * r()), q = S * 0.35;
      p.emit(Kind.puff, x + a * q, y + b * q, z + c * q, a * v, b * v + S * 0.25, c * v, 2.4, S * 0.3, S * (0.95 + 0.5 * r()), T * (0.6 + 0.4 * r()), T * (0.05 + 0.08 * r()), r(), i % 3 ? SMOKE : SOOT, 0.8, -S * 0.22, fl);
    }
    for (let i = 0, n = p.count(34); i < n; i++) {
      const [a, b, c] = this.dir(), k = i / n, v = S * (1 + 3.1 * k), q = S * 0.15;
      p.emit(Kind.fire, x + a * q, y + b * q, z + c * q, a * v, b * v, c * v, 4.2, S * 0.32, S * (0.95 - 0.3 * k + 0.25 * r()), T * (0.3 + 0.24 * r()), 0.02 * T * r(), r(), SOOT, 1, -S * 0.5, fl, 0.5 * r());
    }
    for (let i = 0, n = p.count(44); i < n; i++) {
      const [a, b, c] = this.dir(), v = S * (3.5 + 5.5 * r());
      p.emit(Kind.spark, x, y, z, a * v, b * v + S * 0.6, c * v, 1.3, S * 0.022, S * 0.008, T * (0.22 + 0.36 * r()), 0.01, r(), SPARK, 1.3, 9.8, fl, 0.05);
    }
    if (this.light && S * 60 >= this.light.intensity) { this.light.position.set(x, y + S * 0.3, z); this.light.distance = S * 14; this.peak = S * S * 45; this.age = 0; this.hold = 0.11 * T; }
  }
  private d: [number, number, number] = [0, 0, 0];
  private dir() { const u = this.r() * 2 - 1, a = this.r() * 6.2832, s = Math.sqrt(1 - u * u); this.d[0] = Math.cos(a) * s; this.d[1] = u; this.d[2] = Math.sin(a) * s; return this.d; }
  update(dt: number) {
    if (!this.light || this.age > this.hold * 8) { if (this.light) this.light.intensity = 0; return; }
    this.age += step(dt);
    this.light.intensity = this.peak * Math.exp(-this.age / this.hold);
  }
  shift(o: THREE.Vector3) { this.light?.position.add(o); }
  dispose() { this.light?.removeFromParent(); this.light?.dispose(); }
}
