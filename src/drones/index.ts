// The target drones in one place: which kind each target is, their movement (fly.ts), what happens when one is hit (fall.ts)
// and the picture (render.ts). main.ts keeps its own target list (positions, locks, respawn, counting) and only asks here.
import * as THREE from 'three';
import type { Effects } from '../../effect';
import { Kind } from '../../effect/particles';
import { filmStart, fly, makeDrone, onRoad, pickGoal, SPEC, start, type Drone, type Star, type World } from './fly';
import { breakUp, fall, makeWreck } from './fall';
import { readModels, type Model, type ModelName } from './models';
import { DroneRenderer, type Look } from './render';

type Craft = Drone['model'];
/** The air targets in this order, over and over; the last FILMS of them are film drones. */
const AIR: Craft[] = ['quad', 'courier', 'taxi', 'quad', 'lifter', 'quad', 'courier', 'taxi', 'quad', 'courier'];
export const FILMS = 3, GROUND_Y = 1.4; // m: where a ground target is aimed at
const PAINT: Record<ModelName, number[]> = {
  quad: [0xffffff, 0xf2c230, 0xd8482c, 0x3c78b8], taxi: [0xf4f4f0, 0xf0b41c, 0x5fa8a0], courier: [0xf4f4f0, 0xd9502e, 0x2f6fae, 0xe8b52a], lifter: [0xf0a51e, 0xe4e4de, 0xc9472c],
  film: [0xf6f6f4, 0xf6f6f4], filmHead: [0xffffff], pod: [0xf0efe9, 0xe2b53a, 0x4d8f6c], hauler: [0xe07a28, 0xdadad4, 0x3f6f9f],
};
const HEAD = new THREE.Vector3(0, -0.38, 0); // where the camera hangs under the film drone
const v = new THREE.Vector3(), c = new THREE.Color(), SMOKE = new THREE.Color(0.2, 0.19, 0.185), PALE = new THREE.Color(0.42, 0.41, 0.4), SPARK = new THREE.Color(1, 0.6, 0.2), FLASH = new THREE.Color(1, 0.8, 0.5), DUST = new THREE.Color(0.55, 0.52, 0.48);
const look = (): Look => ({ model: 'quad', pos: new THREE.Vector3(), quat: new THREE.Quaternion(), paint: new THREE.Color(), sun: 1, roll: 0, steer: 0, char: 0, clock: 0, spin: 1, mark: null });
const YELLOW = new THREE.Color(1, 0.87, 0.2), ORANGE = new THREE.Color(1, 0.45, 0.1);

export class Drones {
  readonly list: Drone[] = []; readonly wrecks = Array.from({ length: 8 }, makeWreck); renderer: DroneRenderer | null = null;
  private looks: Look[]; private shown: (Look | null)[]; private paint: number[] = []; private sun: Float32Array; private size = new Map<ModelName, number>(); private n = 0; private frame = 0; private filmFrom: number;
  /** air, ground: how many of each main.ts has; ground ones come last. */
  constructor(private scene: THREE.Object3D, readonly world: World, private fx: Effects, readonly air: number, ground: number, private rnd: () => number = Math.random) {
    this.filmFrom = air - FILMS;
    for (let i = 0; i < air + ground; i++) { this.list.push(makeDrone(i >= air ? (i % 2 ? 'hauler' : 'pod') : i >= this.filmFrom ? 'film' : AIR[i % AIR.length], i)); this.paint.push(Math.floor(i / 3) + i); }
    const n = air + ground + FILMS + this.wrecks.length * 2; this.looks = Array.from({ length: n }, look); this.shown = this.looks.map(() => null); this.sun = new Float32Array(air + ground).fill(1);
  }
  /** Fetches the models. Until then, or if that fails, the caller keeps showing its points. */
  async load(url: string, quality: 'low' | 'high') {
    const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); let b = await r.arrayBuffer(); const h = new Uint8Array(b, 0, 2);
    if (h[0] === 0x1f && h[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); // (some servers unpack it themselves)
    this.use(readModels(b), quality);
  }
  use(models: Map<ModelName, Model>, quality: 'low' | 'high') {
    for (const m of models.values()) { const s = m.box.getSize(new THREE.Vector3()); this.size.set(m.name, Math.max(s.x, s.y, s.z) / 2); }
    this.renderer = new DroneRenderer(this.scene, models, this.looks.length, quality);
  }
  isFilm = (i: number) => i >= this.filmFrom && i < this.air;
  /** m from its middle to its edge, for the lock box. */
  reach = (i: number) => this.size.get(this.list[i].model) ?? 0;
  /** m around its middle that count as a hit for a wide beam. */
  hit = (i: number) => SPEC[this.list[i].model].hit;
  /** A target appears at p. kind: another model than its usual one (practice). */
  place(i: number, p: THREE.Vector3, star: Star, kind?: Craft) {
    const d = this.list[i], usual = i >= this.air ? d.model : this.isFilm(i) ? 'film' : AIR[i % AIR.length]; d.model = kind ?? usual; this.sun[i] = 1;
    if (i >= this.air) return;
    if (!kind && this.isFilm(i)) { filmStart(d, this.world, star, this.rnd); p.copy(d.pos); return; }
    const s = SPEC[d.model]; if (!kind) { p.y = Math.max(p.y, s.low + this.rnd() * 25, this.world.roof(p.x, p.z, s.r + (s.style === 'wing' ? 60 : 4)) + s.r + 10); }
    start(d, p, this.rnd() * 6.28, this.rnd); if (!kind) pickGoal(d, this.world, star.pos, this.rnd);
  }
  /** A ground target sets off from road node a to b. */
  road(i: number, a: number, b: number, p: THREE.Vector3) { const d = this.list[i]; onRoad(d, this.world, a, b, this.rnd); p.copy(d.pos).setY(GROUND_Y); }
  /** Moves target i and writes its place to p. practice: hangs still (easy 0) or drifts across. */
  step(i: number, p: THREE.Vector3, star: Star, dt: number, practice: boolean) { const d = this.list[i]; fly(d, this.world, star, dt, this.rnd, practice); p.copy(d.pos); if (i >= this.air) p.y = GROUND_Y; }

  /** Target i was hit: from here on it is a wreck (returned). from: where the shot came from. */
  crash(i: number, from: THREE.Vector3, hard: boolean, burst = true) { // burst false: an explosion of the effect pack already covers it
    const d = this.list[i]; let w = this.wrecks[0]; for (const q of this.wrecks) { if (!q.on) { w = q; break; } if (q.age > w.age) w = q; }
    v.copy(d.pos).sub(from).normalize(); breakUp(w, d, v, hard, this.rnd); w.paint = this.paint[i]; this.paint[i]++; if (!burst) return w;
    const S = hard ? 3 : 1.7, { x, y, z } = d.pos, f = this.fx.particles; f.emit(Kind.glow, x, y, z, 0, 0, 0, 1, S * 1.6, S * 2.6, 0.16, 0, 0, FLASH, 1.4, 0, -1e5);
    for (let k = 0, n = hard ? 8 : 5; k < n; k++) f.emit(Kind.fire, x, y, z, this.r(S * 3), this.r(S * 3), this.r(S * 3), 4, S * 0.5, S * 1.2, 0.5 + this.rnd() * 0.3, 0.02 * k, this.rnd(), SMOKE, 1, -1, -1e5, 0.2);
    this.sparks(x, y, z, hard ? 16 : 10, 14); return w;
  }
  private r = (a: number) => (this.rnd() - 0.5) * 2 * a;
  private sparks(x: number, y: number, z: number, n: number, s: number) {
    const f = this.fx.particles; for (let k = 0; k < n; k++) f.emit(Kind.spark, x, y, z, this.r(s), this.r(s) + 3, this.r(s), 1.2, 0.09, 0.03, 0.4 + this.rnd() * 0.5, 0, this.rnd(), SPARK, 1.3, 9.8, -1e5, 0.05);
  }
  private wreck(dt: number, eye: THREE.Vector3) {
    const f = this.fx.particles, gap = f.quality === 'low' ? 0.13 : 0.07;
    for (const w of this.wrecks) {
      if (!w.on) continue; const road = SPEC[w.model].style === 'road', y0 = road ? 1.4 : 0, near = w.pos.distanceToSquared(eye) < 1e6, over = fall(w, this.world, dt), { x, y, z } = w.pos;
      if (near) for (; w.smoke > gap; w.smoke -= gap) {
        const big = w.model === 'lifter' ? 1.5 : 1; f.emit(Kind.puff, x + this.r(0.5), y + y0 + this.r(0.4), z + this.r(0.5), w.vel.x * 0.2 + this.r(0.7), 1 + w.vel.y * 0.1, w.vel.z * 0.2 + this.r(0.7), 1.2, 0.7 * big, (2 + this.rnd()) * big, 1.4 + this.rnd() * 0.7, 0, this.rnd(), this.rnd() < 0.6 ? SMOKE : PALE, 0.75, -0.6, -1e5);
        if (this.rnd() < 0.55) f.emit(Kind.fire, x + this.r(0.4), y + y0, z + this.r(0.4), w.vel.x * 0.6, w.vel.y * 0.6 + 1, w.vel.z * 0.6, 1.5, 0.6 * big, 1.1 * big, 0.35, 0, this.rnd(), SMOKE, 1, -1, -1e5, 0.15);
        if (this.rnd() < 0.3) this.sparks(x, y + y0, z, 2, 6);
        if (road && Math.hypot(w.vel.x, w.vel.z) > 2) f.emit(Kind.puff, x + this.r(1), 0.25, z + this.r(1), this.r(1), 0.6, this.r(1), 2, 0.4, 1.8, 0.9, 0, this.rnd(), DUST, 0.4, 0, 0);
      } else w.smoke = 0;
      if (over) { // blows up; the pieces fall
        w.on = false; const S = w.model === 'lifter' ? 7 : road ? 4.2 : w.model === 'film' ? 3.6 : 5, top = this.world.roof(x, z, 1), fl = y > top - 2 ? top : 0; v.set(x, Math.max(y + y0, fl + 0.8), z); this.fx.explode(v, { size: S, duration: 2.4, floorY: y - fl < S * 3 ? fl : undefined });
        c.setHex(PAINT[w.model][w.paint % PAINT[w.model].length]).multiplyScalar(0.45);
        for (let k = 0, n = f.count(14); k < n; k++) f.emit(Kind.chip, x, v.y, z, this.r(S * 2.6) + w.vel.x * 0.3, S * (0.6 + this.rnd() * 1.6), this.r(S * 2.6) + w.vel.z * 0.3, 0.4, 0.25 + this.rnd() * 0.35, 0.2, 1.6 + this.rnd(), 0, this.rnd(), k % 3 ? SMOKE : c, 1, 9.8, y - fl < 40 ? fl : -1e5, this.rnd());
      }
    }
  }
  private put(m: ModelName, pos: THREE.Vector3, quat: THREE.Quaternion, paint: number, sun: number) { const L = this.looks[this.n]; this.shown[this.n++] = L; L.model = m; L.pos.copy(pos); L.quat.copy(quat); const p = PAINT[m]; L.paint.setHex(p[paint % p.length]); L.sun = sun; L.roll = L.steer = L.char = 0; L.clock = 0; L.spin = 0; L.mark = null; return L; }
  /** Wrecks move on, and everything is put on screen. dt 0 = paused. */
  draw(alive: (i: number) => boolean, camera: THREE.PerspectiveCamera, dt: number, now: number, height: number, sunK = 1, sunAt?: (p: THREE.Vector3) => number) {
    if (dt > 0) this.wreck(Math.min(dt, 0.1), camera.position); const R = this.renderer; if (!R) return; this.n = 0; this.frame++;
    for (let i = 0; i < this.list.length; i++) {
      if (!alive(i)) continue; const d = this.list[i]; if (sunAt && (this.frame + i) % 6 === 0) this.sun[i] += (sunAt(d.pos) - this.sun[i]) * 0.6; else if (!sunAt) this.sun[i] = 1;
      const L = this.put(d.model, d.pos, d.quat, this.paint[i], this.sun[i]); L.roll = d.roll; L.steer = d.steer; L.clock = d.clock; L.spin = d.spin; L.mark = i >= this.air ? ORANGE : YELLOW;
      if (d.model === 'film') this.put('filmHead', v.copy(HEAD).applyQuaternion(d.quat).add(d.pos), d.head, 0, this.sun[i]);
    }
    for (const w of this.wrecks) {
      if (!w.on) continue; const L = this.put(w.model, w.pos, w.quat, w.paint, 1); L.roll = w.roll; L.steer = w.steer; L.char = w.char; L.clock = w.clock; L.spin = w.spin;
      if (w.model === 'film') this.put('filmHead', v.copy(HEAD).applyQuaternion(w.quat).add(w.pos), w.quat, 0, 1).char = w.char;
    }
    for (let i = this.n; i < this.shown.length; i++) this.shown[i] = null;
    R.draw(this.shown, camera, now, height, sunK);
  }
}
export { HillWorld, LandWorld, World } from './fly';
export type { Star } from './fly';
