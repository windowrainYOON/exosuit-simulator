// The railway across the canyon, pure (no scene): where the line runs, its cuttings and banks, the timber trestles with their openings, and what one can fly into. The picture is rail.ts, the train train.ts.
import RAIL from './rail.json';
import type { CanyonLand } from './land';

export type P3 = [number, number, number];
export type Box = { x: number; z: number; hx: number; hz: number; h: number; y0?: number };
const L = RAIL as P3[], N = L.length, STEP = 10;
/** m, from the west end to the east end; the station. */
export const LEN = (N - 1) * STEP, STATION = 11575;
/** 1: in a cutting, 2: on a bank, 3: on a bridge. Known once the land is (layRail). */
let kind: Uint8Array = new Uint8Array(N);
export interface Bridge { from: number; to: number; deep: number; /** Bents that stand apart, to fly through under a truss: from, to. */ open: [number, number][] }
export let bridges: Bridge[] = [];
/** Beside the track: a small station and its water tower. y: their floor; half: along the track, across; high. */
export const HOUSES: { name: 'station' | 'tower'; s: number; side: number; y: number; half: [number, number]; high: number }[] = [{ name: 'station', s: STATION - 1, side: -8.5, y: 0, half: [5.4, 3], high: 5.2 }, { name: 'tower', s: STATION + 15, side: -7.5, y: 0, half: [2.6, 2.6], high: 11 }];
/** The last bridge in the west: its opening has no track while the train is chased. */
export const OPEN = 44;

/** Middle of the track (top of the rails) and its direction, s m from the west end. */
export function at(s: number) {
  const u = Math.min(Math.max(s / STEP, 0), N - 1.001), i = Math.floor(u), t = u - i, a = L[Math.max(i - 1, 0)], b = L[i], c = L[i + 1], d = L[Math.min(i + 2, N - 1)];
  const f = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3), g = (k: number) => 0.5 * (c[k] - a[k] + 2 * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t + 3 * (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t);
  const dx = g(0), dy = g(1), dz = g(2), l = Math.hypot(dx, dy, dz) || 1; return { p: [f(0), f(1), f(2)] as P3, d: [dx / l, dy / l, dz / l] as P3 };
}
export type Spot = ReturnType<typeof at>;
export const kindAt = (s: number) => kind[Math.min(N - 1, Math.max(0, Math.round(s / STEP)))];
/** To the right of eastwards, level. */
export const sideOf = (q: Spot): P3 => { const l = Math.hypot(q.d[0], q.d[2]) || 1; return [-q.d[2] / l, 0, q.d[0] / l]; };
export const off = (q: Spot, s: number, y: number): P3 => { const r = sideOf(q); return [q.p[0] + r[0] * s, q.p[1] + y, q.p[2] + r[2] * s]; };

const G = 48, grid = new Map<number, number[]>(), key = (x: number, z: number) => (Math.floor(x / G) + 2000) * 4096 + Math.floor(z / G) + 2000;
L.forEach((p, i) => { for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const k = key(p[0] + u * G, p[2] + v * G); const c = grid.get(k); if (c) c.push(i); else grid.set(k, [i]); } });
/** The nearest place on the line, if it is within about 45 m. */
export function near(x: number, z: number): { s: number; d: number } | null {
  const c = grid.get(key(x, z)); if (!c) return null; let best = 45 * 45, s = -1;
  for (const i of c) { if (i >= N - 1) continue; const a = L[i], b = L[i + 1], ux = b[0] - a[0], uz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz))), d = (x - a[0] - ux * t) ** 2 + (z - a[2] - uz * t) ** 2; if (d < best) best = d, s = (i + t) * STEP; }
  return s < 0 ? null : { s, d: Math.sqrt(best) };
}
/** Puts the line on the land: banks and cuttings in its shape, bridges over what is deeper. */
export function layRail(land: CanyonLand) {
  if (land.bed) return; kind = Uint8Array.from(L, (p) => { const e = p[1] - land.raw(p[0], p[2]); return e > 3.8 ? 3 : e < 0 ? 1 : 2; }); bridges = [];
  for (let i = 0; i < N; ) {
    if (kind[i] !== 3) { i++; continue; } let j = i; while (j < N && kind[j] === 3) j++;
    const from = Math.max(0, i * STEP - 6), to = Math.min(j * STEP - 4, LEN - 12), open: Bridge['open'] = [], h: [number, number][] = []; let deep = 0;
    for (let k = i; k < j; k++) { const e = L[k][1] - land.raw(L[k][0], L[k][2]); h.push([k * STEP, e]); deep = Math.max(deep, e); }
    if (deep > 38) for (const [s, e] of h.sort((a, b) => b[1] - a[1])) if (e > Math.max(38, deep * 0.55) && s - from > 40 && to - s > 40 && open.every((o) => Math.abs((o[0] + o[1]) / 2 - s) > 150)) open.push([s - OPEN / 2, s + OPEN / 2]);
    bridges.push({ from, to, deep, open: open.sort((a, b) => a[0] - b[0]) }); i = j;
  }
  for (const h of HOUSES) { const q = at(h.s), p = off(q, h.side, 0); h.y = Math.min(land.at(p[0], p[2]), q.p[1]) - 0.1; }
  land.bed = (x, z) => { const n = near(x, z); if (!n || n.d > 40) return null; const u = n.s / STEP, i = Math.floor(u), k = kind[Math.round(u)]; return [n.d, L[i][1] + (L[Math.min(i + 1, N - 1)][1] - L[i][1]) * (u - i) - 0.95, k === 3 ? 0 : k]; };
}
/** Where the chased train must not get to: the hole in the last bridge. */
export const hole = () => bridges.find((b) => b.deep > 60)!.open[0];

// ---------------------------------------------------------------- trestles
/** m between the bents and between their storeys. */
export const bayOf = (b: Bridge) => (b.deep > 90 ? 9 : 7), tierOf = (b: Bridge) => (b.deep > 90 ? 9 : 6.5);
/** Where the bents of a bridge stand; at both ends of an opening one. */
export function bents(b: Bridge): number[] { const o: number[] = [], bay = bayOf(b), cut = [b.from, ...b.open.flat(), b.to]; for (let i = 0; i < cut.length; i += 2) { const L0 = cut[i + 1] - cut[i], n = Math.max(1, Math.round(L0 / bay)); for (let k = 0; k <= n; k++) o.push(cut[i] + (L0 * k) / n); } return o; }
/** Sideways places of the posts of a bent, `down` m under the deck. */
export const posts = (tall: boolean) => (tall ? [-1.9, -0.85, 0, 0.85, 1.9] : [-1.5, -0.55, 0.55, 1.5]);
export const lean = (x: number, down: number) => x + Math.sign(x) * (Math.abs(x) > 1.4 ? 0.125 : Math.abs(x) > 0.3 ? 0.05 : 0) * down;
export const DECK = 0.92, TRUSS = 7;

let sorted: { b: Bridge; s: number[] }[] | null = null, of: Bridge[] | null = null;
/** What is solid of the railway around a point: decks (`gone`: the hole in the last bridge is open) and bents, as upright boxes. */
export function railSolids(x: number, y: number, z: number, r: number, gone: boolean, out: Box[]) {
  if (of !== bridges) { of = bridges; sorted = bridges.map((b) => ({ b, s: bents(b) })); }
  const n = near(x, z); if (!n) return; const a = n.s - r, e = n.s + r;
  for (const g of HOUSES) if (g.s > a && g.s < e) for (let u = -g.half[0] + 1.3; u <= g.half[0] - 1.2; u += 1.3) { const p = off(at(g.s + u), g.side, 0); out.push({ x: p[0], z: p[2], hx: g.half[1] * 0.8, hz: g.half[1] * 0.8, h: g.y + g.high }); }
  for (const { b, s } of sorted!) {
    if (b.to < a || b.from > e) continue; const no = gone ? hole() : null, tall = b.deep > 60;
    for (let q = Math.max(b.from, Math.ceil(a / 3) * 3); q <= Math.min(b.to, e); q += 3) { if (no && q > no[0] && q < no[1]) continue; const p = at(q).p, t = b.open.some((o) => q > o[0] && q < o[1]); out.push({ x: p[0], z: p[2], hx: 1.9, hz: 1.9, h: p[1] - 0.12, y0: p[1] - (t ? TRUSS : 1.3) }); }
    for (const q of s) { if (Math.abs(q - n.s) > Math.min(r, 32)) continue; const w = at(q), top = w.p[1] - DECK, down = top - y; if (down < -3 || down > b.deep + 12) continue; const half = lean(tall ? 1.9 : 1.5, Math.max(down, 0)), sd = sideOf(w); if (n.d > half + 14) continue;
      for (let u = -half; u <= half + 0.01; u += Math.max(0.8, half / Math.ceil(half / 0.9))) out.push({ x: w.p[0] + sd[0] * u, z: w.p[2] + sd[2] * u, hx: 0.5, hz: 0.5, h: Math.min(top, y + 6), y0: y - 9 }); }
  }
}
/** Which opening lies here: its number, or -1. */
export function opening(s: number): number { let i = 0; for (const b of bridges) for (const o of b.open) { if (s > o[0] && s < o[1]) return i; i++; } return -1; }
