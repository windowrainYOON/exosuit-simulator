// Effect pack: one object that owns the shared particle pool and updates everything together.
import * as THREE from 'three';
import { Beam, type BeamOptions } from './beam';
import { VapourCone } from './cone';
import { step, type Fx, type FxOptions, type Quality } from './common';
import { LandingDust, type DustOptions } from './dust';
import { Explosion, type ExplosionOptions } from './explosion';
import { Particles } from './particles';
import { Nozzle, type NozzleOptions } from './thrust';
import { VapourTrails } from './trails';

export { Beam, Explosion, VapourCone, LandingDust, Nozzle, Particles, VapourTrails };
export { Kind } from './particles';
export { THRUST } from './thrust';
export { vapourStrength } from './trails';
export type { BeamOptions, DustOptions, ExplosionOptions, Fx, FxOptions, NozzleOptions, Quality };

export const SMOKE_SLOTS = 6;
export class Effects implements Fx {
  readonly particles: Particles;
  readonly trails: VapourTrails;
  /** Smoke behind missiles and rockets: `SMOKE_SLOTS` sources. */
  readonly smoke: VapourTrails;
  readonly cone: VapourCone;
  private items: Fx[] = [];
  private boom: Explosion;
  private land: LandingDust;
  private n = 0;
  constructor(private scene: THREE.Object3D, private o: FxOptions & { trails?: number } = {}) {
    this.particles = new Particles(scene, o.quality);
    this.trails = new VapourTrails(scene, o.trails ?? 4, this.sub());
    this.boom = new Explosion(scene, this.particles, this.sub());
    this.land = new LandingDust(this.particles, this.sub());
    this.smoke = new VapourTrails(scene, SMOKE_SLOTS, { ...this.sub(), life: 2, wide: 4, jump: 400, twist: 9, color: new THREE.Color(0.9, 0.89, 0.87) });
    this.cone = new VapourCone(scene, this.particles, this.sub());
    this.items.push(this.trails, this.smoke, this.cone, this.boom, this.land);
  }
  private sub() { return { quality: this.o.quality, seed: (this.o.seed ?? 1) * 101 + this.n++ }; }
  /** A beam source; keep one per hand and one for the chest. */
  beam(o: BeamOptions = {}) { const b = new Beam(this.scene, this.particles, { ...this.sub(), ...o }); this.items.push(b); return b; }
  /** A nozzle on `parent` (a bone); the flame leaves along its -Y. */
  nozzle(parent: THREE.Object3D, o: NozzleOptions = {}) { const f = new Nozzle(parent, this.scene, { ...this.sub(), ...o }); this.items.push(f); return f; }
  explode(at: THREE.Vector3, o?: ExplosionOptions) { this.boom.trigger(at, o); }
  landing(at: THREE.Vector3, speed: number, o?: DustOptions) { this.land.trigger(at, speed, o); }
  /** Once per frame, after the pose and the camera are final and before `renderer.render`. dt 0 = paused. */
  update(dt: number, camera: THREE.Camera) { const h = step(dt); for (const f of this.items) f.update(h, camera); this.particles.update(h); }
  shift(offset: THREE.Vector3) { for (const f of this.items) f.shift(offset); this.particles.shift(offset); }
  dispose() { for (const f of this.items) f.dispose(); this.items.length = 0; this.particles.dispose(); }
}
