// The freight train on the canyon's railway, pure: which cars, where, how fast. Left alone it crosses the map, and after a while another one comes, with another engine and other cars.
// The chase (race.ts) takes it over. rail.ts draws it.
import { at, type Box, LEN, type P3, railSolids } from './line';

export type Kind = 'a' | 'b' | 'c' | 'd' | 'box' | 'hopper' | 'tank' | 'logs' | 'caboose';
/** m over the couplers (as in scripts/canyon/train.py) and up to the roof. */
export const SIZE: Record<Kind, [len: number, high: number]> = { a: [17.6, 4.42], b: [18, 4.6], c: [15.2, 4.45], d: [16.4, 4.5], box: [13.6, 4.35], hopper: [13.2, 3.55], tank: [13, 3.95], logs: [14, 3.6], caboose: [12.4, 3.9] };
export const ENGINES = ['a', 'b', 'c', 'd'] as const;
/** back: m from the front of the train to the middle of the car; tint: its paint. */
export interface Car { kind: Kind; back: number; turned: boolean; tint: P3 }
export const CALM = 23, REST = [18, 45] as const; // m/s; s until the next one comes
const PAINT: P3[] = [[1, 1, 1], [0.78, 1.45, 1.5], [0.6, 0.8, 1], [1.35, 1.2, 0.8], [0.55, 0.6, 0.62]];

export class Traffic {
  cars: Car[] = []; len = 0; s = 0; v = CALM; /** 1: eastwards, -1: westwards. */ way: 1 | -1 = -1; /** The hole in the last bridge is open. */ broken = false; /** The chase holds it. */ held = false; /** s until the next train; it is away. */ rest = 0; made = 0; /** m it went in the last step. */ went = 0;
  private last = -1; private stand = 0;
  constructor(public rnd: () => number = Math.random) { this.next(); this.s = 7200 + this.rnd() * 2600; }
  /** Makes up another train, never with the engine of the last one. */
  compose(open = 0) {
    const r = this.rnd, pick = <T>(a: readonly T[]) => a[Math.min(a.length - 1, Math.floor(r() * a.length))]; let e = Math.floor(r() * 4); if (e === this.last) e = (e + 1 + Math.floor(r() * 3)) % 4; this.last = e; const k = ENGINES[e], list: Kind[] = [k]; if (k !== 'c' && r() < 0.6) list.push(k);
    const n = 8 + Math.floor(r() * 5); while (list.length < n + 1) { const q = pick(['box', 'box', 'hopper', 'tank', 'logs'] as const), m = 1 + Math.floor(r() * 3); for (let i = 0; i < m && list.length < n + 1; i++) list.push(q); } for (let i = list.length - 1, m = open - list.filter((q) => q === 'hopper').length; m > 0 && i > 1; i -= 2) if (list[i] !== 'hopper') { list[i] = 'hopper'; m--; } list.push('caboose');
    let b = 0; const two = list[1] === k; this.cars = list.map((kind, i) => { const l = SIZE[kind][0], back = b + l / 2; b += l; return { kind, back, turned: two && i === 1, tint: kind === 'box' ? pick(PAINT) : kind === 'tank' ? pick([[1, 1, 1], [0.35, 0.36, 0.4], [1.25, 0.85, 0.6]] as P3[]) : [1, 1, 1] }; }); this.len = b; this.made++;
  }
  next() { this.compose(); this.way = this.rnd() < 0.5 ? 1 : -1; this.s = this.way > 0 ? this.len + 1 : LEN - this.len - 1; this.v = CALM; this.rest = 0; }
  /** For a mission: westwards, its front at s. broken: the last bridge has its hole; open: at least so many open cars. */
  stage(s: number, v: number, broken = true, open = 0) { this.compose(open); this.way = -1; this.s = s; this.v = v; this.held = true; this.broken = broken; this.rest = 0; }
  /** The chase is over: it stands a while, or goes on. */
  free() { if (!this.held) return; this.held = this.broken = false; this.stand = this.v < 1 ? 15 : 0; }
  move(dt: number) { this.went = this.v * dt * this.way; this.s += this.went; }
  /** Left alone. */
  update(dt: number) {
    if (this.held) return; if (this.rest > 0) { this.went = 0; if ((this.rest -= dt) <= 0) this.next(); return; }
    if (this.stand > 0) { this.stand -= dt; this.went = 0; return; }
    this.v += Math.max(-1.5 * dt, Math.min(0.6 * dt, CALM - this.v)); this.move(dt); if (this.way > 0 ? this.s >= LEN - 1 : this.s <= 1) this.rest = REST[0] + this.rnd() * (REST[1] - REST[0]);
  }
  get here() { return this.rest <= 0; }
  /** Middle of a car on the rails, and the way it looks (its front). */
  place(c: Car) { const h = SIZE[c.kind][0] * 0.32, m = this.s - this.way * c.back, a = at(m + this.way * h), b = at(m - this.way * h), k = c.turned ? -1 : 1; return { p: [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, (a.p[2] + b.p[2]) / 2] as P3, d: [(a.p[0] - b.p[0]) * k, (a.p[1] - b.p[1]) * k, (a.p[2] - b.p[2]) * k] as P3 }; }
  /** Its cars near a point as boxes; `car`: which one. */
  boxes(x: number, z: number, r: number, out: (Box & { car?: number })[]) {
    if (!this.here) return; this.cars.forEach((c, i) => {
      const q = this.place(c), [l, h] = SIZE[c.kind]; if (Math.hypot(q.p[0] - x, q.p[2] - z) > r + l) return; const m = Math.hypot(...q.d), n = Math.ceil(l / 2.4), hoist = c.kind === 'd' ? [2.95, 4.5] : [h, h];
      for (let k = 0; k <= n; k++) { const u = (k / n - 0.5) * (l - 3); out.push({ x: q.p[0] + (q.d[0] / m) * u, z: q.p[2] + (q.d[2] / m) * u, hx: 1.5, hz: 1.5, h: q.p[1] + (q.d[1] / m) * u + (Math.abs(u) < 1.6 ? hoist[1] : hoist[0]), y0: q.p[1] - 0.6, car: i }); }
    });
  }
}
/** The one of the canyon map. */
export const traffic = new Traffic();
/** Everything of the railway one can fly into or stand on, around a place. */
export function solids(x: number, y: number, z: number, r: number): Box[] { const out: Box[] = []; railSolids(x, y, z, Math.min(r, 60), traffic.broken, out); traffic.boxes(x, z, 40, out); return out; }
/** How far the car under his feet has taken him in the last step (x, y, z), or null. feet: height of the soles. */
export function ride(x: number, feet: number, z: number): P3 | null {
  const b: (Box & { car?: number })[] = []; traffic.boxes(x, z, 4, b); const on = b.find((q) => Math.abs(q.x - x) < q.hx && Math.abs(q.z - z) < q.hz && Math.abs(q.h - feet) < 0.7); if (!on) return null;
  const c = traffic.cars[on.car!], m = traffic.s - traffic.way * c.back, a = at(m - traffic.went).p, e = at(m).p; return [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
}
