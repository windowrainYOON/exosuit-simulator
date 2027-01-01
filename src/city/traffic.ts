// Cars under way on the streets of the near tiles: lanes, turns at junctions, lights, keeping their distance. No scene here (traffic.test.ts).
// Only those around the suit move; one that leaves that circle comes back in somewhere else on its rim, out of sight.
import { hash3 } from './source';
import { inSquare, SQUARE } from './squareplan';

/** A street between two junctions: half its width, metres of each end that belong to the junction, x z pairs. */
export interface Way { half: number; cutA: number; cutB: number; p: ArrayLike<number> }
interface Node { x: number; z: number; ways: number; out: Lane[] }
interface Lane { tile: number; way: number; x: Float32Array; z: Float32Array; at: Float32Array; off: number; a: Node; b: Node; s0: number; s1: number; stop: boolean; axis: 0 | 1; gone?: boolean }
export interface Car { id: number; lane: Lane; s: number; v: number; top: number; kind: number; paint: number; x: number; z: number; h: number; next: Lane | null; bend: Float32Array | null; bendLen: number; brake: boolean; t: number; /** m driven, turn of the front wheels (rad), nose down (rad). */ run: number; steer: number; dip: number }

/** Which car: model * 16 + colour. 0 sedan, 1 SUV, 2 hatchback, 3 minivan, 4 pickup; colours 0-9, 10 = yellow cab (sedans). q, r: 0..1. */
export const MODELS = 5;
export function carCode(q: number, r: number): number {
  const kind = q < 0.42 ? 0 : q < 0.64 ? 1 : q < 0.8 ? 2 : q < 0.91 ? 3 : 4; return kind * 16 + (kind === 0 && (q * 53) % 1 < 0.42 ? 10 : Math.floor(((r * 91) % 1) * 10));
}
export const LANE = { edge: 2.2, wide: 3.1 }; // as painted (ROAD_FRAG)
/** Middles of the lanes, m right of the centre line; negative ones run the other way. One lane: a one-way street. */
export function lanesOf(half: number): number[] {
  const room = 2 * half - 2 * LANE.edge, n = Math.max(1, Math.floor(room / LANE.wide + 0.3)), w = room / n;
  return Array.from({ length: n }, (_, i) => -half + LANE.edge + (i + 0.5) * w);
}
const CYCLE = 26, GREEN = 10.5, LEN = 4.7, ACC = 2.1, SLOW = 3.2, HARD = 7;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Traffic {
  cars: Car[] = [];
  private nodes = new Map<string, Node>(); private tiles = new Map<number, Lane[]>(); private time = 0; private ids = 0; private seed = 1; private live: Car[] = [];
  private rnd() { return hash3(this.seed++, 7, 91); }
  private node(x: number, z: number): Node {
    const i = Math.round(x / 2), j = Math.round(z / 2);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const n = this.nodes.get(`${i + a},${j + b}`); if (n && Math.hypot(n.x - x, n.z - z) < 1.6) return n; }
    const n = { x, z, ways: 0, out: [] }; this.nodes.set(`${i},${j}`, n); return n;
  }
  /** The streets of a tile, with some cars on them. `share`: cars per 100 m of lane. */
  add(tile: number, ways: Way[], share = 1.7) {
    if (this.tiles.has(tile)) return; const mine: Lane[] = []; this.tiles.set(tile, mine);
    ways.forEach((w, k) => {
      const n = w.p.length / 2; if (w.half < 3.4 || n < 2) return;
      const ends = [this.node(w.p[0], w.p[1]), this.node(w.p[n * 2 - 2], w.p[n * 2 - 1])]; ends[0].ways++; ends[1].ways++;
      for (const c of lanesOf(w.half)) {
        const back = c < -0.01, x = new Float32Array(n), z = new Float32Array(n), at = new Float32Array(n);
        for (let i = 0; i < n; i++) { const q = back ? n - 1 - i : i; x[i] = w.p[q * 2]; z[i] = w.p[q * 2 + 1]; at[i] = i ? at[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : 0; }
        const len = at[n - 1], [ca, cb] = back ? [w.cutB, w.cutA] : [w.cutA, w.cutB], [a, b] = back ? [ends[1], ends[0]] : ends; if (len < 0.5) continue;
        const s0 = Math.min(len * 0.45, ca + 1), s1 = Math.max(s0, len - (cb > 0.1 ? cb + 6.4 + LEN / 2 : 0.4)), dx = x[n - 1] - x[n - 2], dz = z[n - 1] - z[n - 2];
        const lane: Lane = { tile, way: tile * 4096 + k, x, z, at, off: Math.abs(c), a, b, s0, s1, stop: cb > 0.1, axis: Math.abs(dx) > Math.abs(dz) ? 0 : 1 };
        mine.push(lane); a.out.push(lane);
        for (let s = s0 + 6 * this.rnd(); s < s1 - 4; s += 11 + this.rnd() * 6) { const q = inSquare(x[0], z[0], 40) && Math.abs(x[n - 1] - x[0]) < 40; if (q) s -= 4.6; if (this.rnd() < (q ? SQUARE.cars : share * 0.14)) this.put(lane, s, q); }
      }
    });
  }
  private put(lane: Lane, s: number, cab = false) {
    const code = cab && this.rnd() < SQUARE.cabs ? 10 : carCode(this.rnd(), this.rnd()), c: Car = { id: this.ids++, lane, s, v: 6, top: 8.5 + this.rnd() * 3.5, kind: code >> 4, paint: code % 16, x: 0, z: 0, h: 0, next: null, bend: null, bendLen: 0, brake: false, t: 0, run: this.rnd() * 9, steer: 0, dip: 0 };
    this.place(c, true); this.cars.push(c);
  }
  remove(tile: number) {
    const l = this.tiles.get(tile); if (!l) return; this.tiles.delete(tile); const ways = new Set<number>();
    for (const a of l) { a.gone = true; a.a.out = a.a.out.filter((o) => o !== a); if (!ways.has(a.way)) { ways.add(a.way); a.a.ways--; a.b.ways--; } }
    for (const [k, n] of this.nodes) if (n.ways <= 0) this.nodes.delete(k);
    this.cars = this.cars.filter((c) => !c.lane.gone); for (const c of this.cars) if (c.next?.gone) c.next = null;
  }
  /** A point of a lane: x, z, heading. */
  private on(l: Lane, s: number, out: number[]) {
    let i = 1; const n = l.at.length; while (i < n - 1 && l.at[i] < s) i++;
    const len = l.at[i] - l.at[i - 1] || 1, t = (s - l.at[i - 1]) / len, dx = (l.x[i] - l.x[i - 1]) / len, dz = (l.z[i] - l.z[i - 1]) / len;
    out[0] = l.x[i - 1] + dx * len * t - dz * l.off; out[1] = l.z[i - 1] + dz * len * t + dx * l.off; out[2] = Math.atan2(dx, dz); return out;
  }
  private tmp = [0, 0, 0]; private tmp2 = [0, 0, 0];
  private place(c: Car, snap = false, dt = 0) {
    const p = this.tmp; let h: number;
    if (c.bend && c.s < c.lane.s0) { // on the way across a junction
      const u = Math.max(0, Math.min(0.9999, 1 - (c.lane.s0 - c.s) / c.bendLen)) * 12, i = Math.floor(u), f = u - i, b = c.bend;
      p[0] = b[i * 2] + (b[i * 2 + 2] - b[i * 2]) * f; p[1] = b[i * 2 + 1] + (b[i * 2 + 3] - b[i * 2 + 1]) * f; h = Math.atan2(b[i * 2 + 2] - b[i * 2], b[i * 2 + 3] - b[i * 2 + 1]);
    } else { c.bend = null; h = this.on(c.lane, c.s, p)[2]; }
    const was = c.h; c.x = p[0]; c.z = p[1]; c.h = snap ? h : c.h + wrap(h - c.h) * Math.min(1, dt * 7);
    if (dt > 0) { const go = c.v * dt, to = go > 0.004 ? Math.max(-0.6, Math.min(0.6, Math.atan((wrap(c.h - was) / go) * 2.7))) : c.steer; c.run += go; c.steer += (to - c.steer) * Math.min(1, dt * 6); }
  }
  private choose(c: Car): Lane | null {
    const l = c.lane, h0 = this.on(l, l.at[l.at.length - 1], this.tmp2)[2]; let sum = 0, pick: Lane | null = null, home: Lane | null = null;
    for (const o of l.b.out) {
      if (o.way === l.way) { home = o; continue; }
      const turn = Math.abs(wrap(this.on(o, 0, this.tmp2)[2] - h0)); if (turn > 2.4) continue;
      const w = Math.exp(-turn * 1.7) / (1 + Math.abs(o.off - l.off) * (turn < 0.5 ? 1.5 : 0.2)); sum += w; if (this.rnd() * sum < w) pick = o;
    }
    return pick ?? home;
  }
  /** Lights: one axis, then the other, with a pause between; every junction at a time of its own. */
  green(l: Lane): boolean {
    if (!l.stop || l.b.ways < 3) return true;
    const t = (this.time + hash3(Math.round(l.b.x), Math.round(l.b.z), 3) * CYCLE + (l.axis ? CYCLE / 2 : 0)) % CYCLE; return t < GREEN;
  }
  /** (x, z): the middle of the circle of radius R that moves. `walker`: the suit, when it stands in the street. */
  step(dt: number, x: number, z: number, R: number, walker: { x: number; z: number } | null) {
    this.time += dt; const live = this.live; live.length = 0; const R2 = R * R;
    for (const c of this.cars) if ((c.x - x) ** 2 + (c.z - z) ** 2 < R2) live.push(c); else if (c.t > 0) this.again(c, x, z, R) && live.push(c);
    for (const c of live) {
      c.t += dt; const l = c.lane, sin = Math.sin(c.h), cos = Math.cos(c.h); let want = c.top, gap = 1e9;
      const ahead = (ox: number, oz: number, half: number, far: number) => { const dx = ox - c.x, dz = oz - c.z, f = dx * sin + dz * cos; return f > 0 && f < far && Math.abs(dx * cos - dz * sin) < half ? f : 0; };
      for (const o of live) {
        if (o === c || Math.abs(o.x - c.x) > 26 || Math.abs(o.z - c.z) > 26) continue;
        const cross = Math.abs(wrap(o.h - c.h)), f = ahead(o.x, o.z, cross > 0.6 && cross < 2.5 ? 2.9 : 1.45, 26); if (!f) continue;
        if (cross > 0.5 && c.id < o.id) { const dx = c.x - o.x, dz = c.z - o.z; if (dx * Math.sin(o.h) + dz * Math.cos(o.h) > 0) continue; } // both in each other's way: one goes
        gap = Math.min(gap, f - LEN + (o.v * o.v) / (2 * SLOW) * (cross < 0.6 ? 0.8 : 0));
      }
      if (walker) { const f = ahead(walker.x, walker.z, 1.5, 24); if (f) gap = Math.min(gap, f - LEN / 2 - 1.2); }
      const end = l.s1 - c.s; c.next ??= this.choose(c);
      if (end > -0.01) {
        if (!this.green(l) && end < 60 && end > (c.v * c.v) / (2 * HARD) - 0.5) gap = Math.min(gap, end + 0.6);
        if (c.next) { const turn = Math.abs(wrap(this.on(c.next, 0, this.tmp2)[2] - c.h)); if (turn > 0.5) want = Math.min(want, Math.sqrt(20 + 2 * 2.4 * Math.max(0, end))); }
      }
      if (c.bend) want = Math.min(want, Math.abs(wrap(this.on(l, l.s0, this.tmp2)[2] - c.h)) > 0.3 ? 4.8 : c.top);
      want = Math.min(want, Math.sqrt(2 * SLOW * Math.max(0, gap - 1.4)));
      const dv = want - c.v; c.v = Math.max(0, c.v + (dv > 0 ? Math.min(dv, ACC * dt) : Math.max(dv, -HARD * dt))); const pull = dv < -0.02 ? Math.max(dv / dt, -HARD) : dv > 0.02 ? ACC : 0; c.dip += (pull * -0.0042 - c.dip) * Math.min(1, dt * 5); c.brake = dv < -0.25 || (c.v < 0.3 && want < 0.5);
      c.s += c.v * dt;
      if (c.s >= l.s1) {
        const n = c.next; if (!n) { this.again(c, x, z, R, true); continue; }
        const p = this.on(l, l.s1, [0, 0, 0]), q = this.on(n, n.s0, [0, 0, 0]), k = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.42, b = new Float32Array(26); let len = 0;
        for (let i = 0; i <= 12; i++) {
          const t = i / 12, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
          b[i * 2] = w[0] * p[0] + w[1] * (p[0] + Math.sin(p[2]) * k) + w[2] * (q[0] - Math.sin(q[2]) * k) + w[3] * q[0]; b[i * 2 + 1] = w[0] * p[1] + w[1] * (p[1] + Math.cos(p[2]) * k) + w[2] * (q[1] - Math.cos(q[2]) * k) + w[3] * q[1];
          if (i) len += Math.hypot(b[i * 2] - b[i * 2 - 2], b[i * 2 + 1] - b[i * 2 - 1]);
        }
        const over = c.s - l.s1; c.lane = n; c.next = null;
        if (len > 0.3) { c.bend = b; c.bendLen = len; c.s = n.s0 - len + over; } else { c.bend = null; c.s = n.s0 + over; }
      }
      this.place(c, false, dt);
    }
  }
  /** Back in at the rim, on a lane that leads inward and is free there. */
  private again(c: Car, x: number, z: number, R: number, stuck = false): boolean {
    const tiles = [...this.tiles.values()]; if (!tiles.length) return false;
    for (let i = 0; i < 14; i++) {
      const T = tiles[Math.floor(this.rnd() * tiles.length)], l = T[Math.floor(this.rnd() * T.length)]; if (!l || l.s1 - l.s0 < 8) continue;
      const s = l.s0 + this.rnd() * (l.s1 - l.s0 - 6), p = this.on(l, s, [0, 0, 0]), dx = p[0] - x, dz = p[1] - z, d = Math.hypot(dx, dz);
      if (d < R * 0.78 || d > R * 0.98 || dx * Math.sin(p[2]) + dz * Math.cos(p[2]) > -0.2 * d || this.cars.some((o) => o !== c && Math.abs(o.x - p[0]) < 9 && Math.abs(o.z - p[1]) < 9)) continue;
      c.lane = l; c.s = s; c.next = null; c.bend = null; c.v = c.top * 0.8; this.place(c, true); return true;
    }
    if (stuck) { c.v = 0; c.s = c.lane.s1 - 0.01; } return false;
  }
}
