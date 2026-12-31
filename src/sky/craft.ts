// The airliner as something to fly round: it stands still, the air with everything in it goes with it at 900 km/h. Places on it, its solid boxes, the wash of
// its engines, the ways of the jet drones. Pure (sky.test.ts); sky.ts draws it. x + = its left, z + = forward, y m above BASE, which is some 10.4 km up.
import { CatmullRomCurve3, Vector3 } from 'three';
import type { Suit } from '../flight';

export const BASE = 3000, FLOW = 250, SEA = 7400; // y of the flight in the simulation; m/s of the air over the clouds; m added for the height shown
export const FLOOR = BASE - 1000; // m: the clouds take him
export const HOME: [x: number, y: number, z: number] = [-46, BASE + 9, -42]; // flying along with it, head to the front
/** Middles of the engines' fans; their hot end is some 8 m further aft. */
export const ENGINES: [number, number, number][] = [[11.9, -2.5, 5.9], [21.1, -1.32, -2.75], [-11.9, -2.5, 5.9], [-21.1, -1.32, -2.75]];
export const TIPS: [number, number, number][] = [[34.1, 2.24, -20.6], [-34.1, 2.24, -20.6]];
export type Box = { x: number; z: number; hx: number; hz: number; h: number; y0: number };
export const boxesOf = (list: number[][]): Box[] => list.map(([x, z, hx, hz, h, y0]) => ({ x, z, hx, hz, h: BASE + h, y0: BASE + y0 }));
/** The top side of its skin (skin.bin: cm every 0.4 m): height at x, z, or null where there is nothing. */
export function skinOf(b: ArrayBuffer) {
  const h = new Int16Array(b), N = 173, M = 195; return (x: number, z: number): number | null => { const u = (x + 34.4) / 0.4, v = (z + 43) / 0.4, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= N - 1 || j >= M - 1) return null; const q = [h[j * N + i], h[j * N + i + 1], h[(j + 1) * N + i], h[(j + 1) * N + i + 1]], a = u - i, c = v - j; if (Math.min(...q) < -30000) { const m = Math.max(...q); return m < -30000 ? null : BASE + m / 100; } return BASE + ((q[0] * (1 - a) + q[1] * a) * (1 - c) + (q[2] * (1 - a) + q[3] * a) * c) / 100; };
}
/** How strong the wash is here, 0..1: a cone behind each engine, gone after 60 m. */
export function wash(x: number, y: number, z: number): number {
  let k = 0; for (const [ex, ey, ez] of ENGINES) { const back = ez - 8 - z; if (back < -1 || back > 60) continue; const r = Math.hypot(x - ex, y - BASE - ey), R = 2.2 + back * 0.055; k = Math.max(k, Math.max(0, 1 - (r / R) ** 2) * (1 - Math.max(0, back) / 60)); } return k;
}
/** The push of it (user: a little, not too much): m/s² aft, and a tremble. */
export const PUSH = 15, TREMBLE = 7;
export function blow(s: Suit, dt: number, t: number): number {
  const k = wash(s.pos.x, s.pos.y, s.pos.z); if (k > 0 && !s.cling) { s.vel.z -= PUSH * k * dt; s.vel.x += Math.sin(t * 31) * TREMBLE * k * dt; s.vel.y += Math.sin(t * 37 + 1) * TREMBLE * k * dt; } return k;
}
/** km/h through the air; v: against the airliner. */
export const airspeed = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z + FLOW) * 3.6;
/** From here on a cloud of vapour stands round him (user: 960-980); at this height sound does some 1070. */
export const CONE = 960;

const P = (l: number[][]) => new CatmullRomCurve3(l.map(([x, y, z]) => new Vector3(x, y + BASE, z)), true, 'centripetal');
/** Rounds of the jets: wide round it all; under the wing between the engines and back outside (left, right); over the back and under the tail; out ahead of the nose. */
export const LOOPS = [
  P([[-58, 10, 30], [-20, 16, 62], [24, 14, 60], [58, 8, 26], [62, 4, -30], [28, 12, -76], [-22, 15, -78], [-60, 9, -34]]),
  P([[16.5, -4.2, 34], [16.5, -4.4, 8], [16.5, -4.6, -14], [18, -3, -40], [30, 6, -66], [50, 13, -44], [50, 13, 0], [40, 9, 36], [26, 0, 50]]),
  P([[-16.5, -4.2, 34], [-16.5, -4.4, 8], [-16.5, -4.6, -14], [-18, -3, -40], [-30, 6, -66], [-50, 13, -44], [-50, 13, 0], [-40, 9, 36], [-26, 0, 50]]),
  P([[0, 11, 40], [3, 10.5, 8], [9, 10, -18], [13, 12, -40], [0, 13, -62], [-13, 4, -52], [-15, -9, -20], [-10, -12, 14], [-3, -9, 46], [0, 2, 62]]),
];
const LEN = LOOPS.map((l) => l.getLength());
/** One of the drones. loop: its round, at: m along it; to: it flies at a place of the craft; else it is not there. */
export interface Jet { on: boolean; kind: 'parcel' | 'weather' | 'racer'; loop: number; at: number; v: number; to: Vector3 | null; held: number; pos: Vector3; dir: Vector3; up: Vector3; vel: Vector3 }
export const KINDS = ['racer', 'weather', 'parcel'] as const;
export const jets: Jet[] = Array.from({ length: 10 }, (_, i) => ({ on: false, kind: KINDS[i % 3], loop: i % LOOPS.length, at: 0, v: 40, to: null, held: 0, pos: new Vector3(0, -1000, 0), dir: new Vector3(0, 0, 1), up: new Vector3(0, 1, 0), vel: new Vector3() }));
const a = new Vector3(), b = new Vector3(), Y = new Vector3(0, 1, 0), side = new Vector3();
export function send(i: number, loop: number, at: number, v: number, kind: Jet['kind'] = KINDS[i % 3]) { const j = jets[i]; Object.assign(j, { on: true, kind, loop, at: at * LEN[loop], v, to: null, held: 0 }); step(j, 0); }
/** From afar straight at a place on the craft. */
export function attack(i: number, from: Vector3, to: Vector3, v: number) { const j = jets[i]; Object.assign(j, { on: true, kind: KINDS[i % 3], v, to: to.clone(), held: 0 }); j.pos.copy(from); step(j, 0); }
export function step(j: Jet, dt: number) {
  if (!j.on) return; if (j.to) { a.copy(j.to).sub(j.pos); const d = a.length(); a.divideScalar(d || 1); j.dir.lerp(a, dt ? Math.min(1, dt * 3) : 1).normalize(); j.up.copy(Y); j.vel.copy(j.dir).multiplyScalar(j.v); j.pos.addScaledVector(j.vel, Math.min(dt, d / j.v)); return; }
  const L = LEN[j.loop], c = LOOPS[j.loop]; j.at = (j.at + j.v * dt) % L; c.getPointAt(j.at / L, j.pos); c.getTangentAt(j.at / L, j.dir); c.getTangentAt(((j.at + 6) % L) / L, b); side.copy(b).sub(j.dir).multiplyScalar(j.v * j.v / 6 / 9.8); j.up.copy(Y).add(side).normalize(); j.vel.copy(j.dir).multiplyScalar(j.v);
}
