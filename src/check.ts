// The check before the first flight (user, 2027-01-02): part after part of the suit opens, turns and closes again, from the feet to the shoulders, while the camera goes up along him; then every plate once more, in one wave.
// Every kind of plate takes part but the helmet's, and the head is not turned (user, the same day).
// When and how each part moves, and which shells of the model are the plates that lift. Pure (check.test.ts); checkview.ts moves the model.
import { PLATES } from './paint';

type P3 = [number, number, number];
/** s after the film of the check began. */
export const CHECK = { feet: 3.2, legs: 6.6, arms: 10.2, back: 14.4, chest: 18.4, all: 22.2, end: 26.6 };
const C = CHECK;
/** How the plates of a kind lift: t: s of the lowest one (or from where it lies: x, y, z), wave: s later per m further up (minus: from above), up: m off the body, tilt: rad about the edge at its top, bottom or none; hold: s open; to: which way, left side (else straight off the limb). */
interface Lift { t: number | ((c: number[]) => number); wave?: number; up: number; tilt?: number; edge?: 'top' | 'low'; hold?: number; to?: P3 }
/** Plates with a hinge in the model (jets, airbrake, forearm lid) turn on that instead: checkview.ts leaves them out. */
export const LIFT: Partial<Record<(typeof PLATES)[number], Lift>> = {
  toe: { t: C.feet + 0.35, up: 0.012, tilt: 0.12, edge: 'low', to: [0, 1, 0.25] }, heel: { t: C.feet + 0.55, up: 0.016, tilt: 0.14, edge: 'top', to: [0, 0.3, -1] }, instep: { t: C.feet + 0.8, up: 0.014, tilt: 0.12, edge: 'top', to: [0, 0.8, 0.6] }, shin: { t: C.feet + 1.3, wave: 1.5, up: 0.020, tilt: 0.2, edge: 'low', hold: 0.9 }, shinfront: { t: C.legs - 0.5, up: 0.027, tilt: 0.23, edge: 'low', hold: 1.05 },
  disc: { t: (c) => (c[1] < 0.2 ? C.feet + 0.9 : c[1] < 0.8 ? C.legs + 0.8 : C.arms + 0.6), up: 0.014, hold: 0.9, to: [1, 0, 0] },
  knee: { t: C.legs + 0.5, wave: 2, up: 0.020, tilt: 0.37, edge: 'top' }, thighfront: { t: C.legs + 1, up: 0.020, tilt: 0.25, edge: 'top', hold: 1.05 }, thighside: { t: C.legs + 1.3, up: 0.024, tilt: 0.22, edge: 'top', hold: 0.95 }, thigh: { t: C.legs + 1.45, up: 0.022, tilt: 0.18, edge: 'top', hold: 0.9 }, thighback: { t: C.legs + 1.5, up: 0.020, tilt: 0.32, edge: 'top' }, hip: { t: C.legs + 2, up: 0.020, tilt: 0.23, edge: 'top' }, pelvis: { t: C.legs + 2.2, up: 0.018, tilt: 0.16, edge: 'top' },
  hand: { t: C.arms + 0.5, up: 0.010, hold: 0.8 }, fore: { t: C.arms + 1.1, up: 0.018, tilt: 0.16, edge: 'low', hold: 1 }, forepl: { t: C.arms + 1.5, up: 0.024, tilt: 0.42, edge: 'top', hold: 1.05 }, foretop: { t: C.arms + 1.75, up: 0.017, tilt: 0.28, edge: 'top', hold: 0.95 }, elbow: { t: C.arms + 2.1, up: 0.020, tilt: 0.23, edge: 'top' },
  butt: { t: C.back + 0.15, up: 0.022, tilt: 0.16, edge: 'top', hold: 0.9 }, spine: { t: C.back + 0.5, wave: 3.4, up: 0.024, hold: 0.5 }, chestside: { t: (c) => (c[2] < -0.03 ? C.back + 0.7 : C.chest + 0.4) + (c[1] - 1) * 2.4, up: 0.020, tilt: 0.12, edge: 'top', hold: 0.7 }, backup: { t: C.back + 1.6, up: 0.020, tilt: 0.28, edge: 'top', hold: 1.15 }, backlow: { t: C.back + 1.9, up: 0.020, tilt: 0.28, edge: 'top' },
  belly: { t: C.chest + 0.2, wave: 2.6, up: 0.022, hold: 0.7 }, chest: { t: C.chest + 1.3, up: 0.024, tilt: 0.16, edge: 'top', hold: 1.1 }, pec: { t: C.chest + 1.5, up: 0.022, tilt: 0.30, edge: 'top', hold: 1.15 }, pecin: { t: C.chest + 1.75, up: 0.027, tilt: 0.23, edge: 'top', hold: 0.85 }, collar: { t: C.chest + 1.9, up: 0.016, tilt: 0.14, edge: 'low', hold: 0.8 }, neck: { t: (c) => C.chest + 1.9 + (c[1] - 1.5) * 4, up: 0.008, hold: 0.6 },
  shoulder: { t: C.chest + 1.9, up: 0.024, tilt: 0.14, edge: 'low', hold: 0.9 }, shoulderpl: { t: C.chest + 2, up: 0.031, tilt: 0.37, edge: 'low', hold: 0.9 }, upper: { t: C.chest + 2.1, up: 0.020, tilt: 0.16, edge: 'top', hold: 0.7 }, upperside: { t: C.chest + 2.2, up: 0.024, tilt: 0.37, edge: 'top' }, upperfront: { t: C.chest + 2.3, up: 0.020, tilt: 0.32, edge: 'top' },
};
const sm = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
/** 0..1: open at t, if it begins at t0: springs up past its place a little, holds, closes. */
export function openAt(t: number, t0: number, hold = 0.45): number {
  const u = t - t0, IN = 0.26, OUT = 0.3; if (u <= 0 || u >= IN + hold + OUT) return 0; if (u < IN) return sm(u / IN) * 1.08; if (u < IN + hold) return 1 + 0.08 * Math.exp(-(u - IN) * 14) * Math.cos((u - IN) * 40); return 1 - sm((u - IN - hold) / OUT);
}

/** The wave at the end: every plate once more, from the soles up. */
export const WAVE = { from: C.all + 0.35, up: 0.95, hold: 0.55, much: 0.85 };
export const waveAt = (t: number, y: number) => WAVE.much * openAt(t, WAVE.from + WAVE.up * y, WAVE.hold);
/** t, hold and height of a plate in one number, exact in 32 bits (the vertex shader takes it apart: paint.ts); under 0: no plate. */
export const packed = (t: number, hold: number, y: number) => Math.round(t * 100) + 4096 * (Math.round(hold * 20) + 32 * Math.round(Math.max(0, Math.min(1.8, y)) * 30));
/** openAt and waveAt in the shader: how far the plate `w` is open at s. */
export const OPEN_GLSL = `float openAt(float t, float t0, float hold) { float u = t - t0; if (u <= 0.0 || u >= ${(0.56).toFixed(2)} + hold) return 0.0; if (u < 0.26) return smoothstep(0.0, 1.0, u / 0.26) * 1.08; if (u < 0.26 + hold) return 1.0 + 0.08 * exp(-(u - 0.26) * 14.0) * cos((u - 0.26) * 40.0); return 1.0 - smoothstep(0.0, 1.0, (u - 0.26 - hold) / 0.3); }
float plateOpen(float t, float w) { float h = floor(w / 4096.0), y = floor(h / 32.0) / 30.0; return max(openAt(t, (w - h * 4096.0) / 100.0, mod(h, 32.0) / 20.0), ${WAVE.much.toFixed(3)} * openAt(t, ${WAVE.from.toFixed(3)} + ${WAVE.up.toFixed(3)} * y, ${WAVE.hold.toFixed(3)})); }`;

/** A plate of the model: when it lifts, its vertices, and how far each of them goes when it is wholly open. */
export interface Panel { kind: string; t: number; hold: number; /** height of its middle, m */ y: number; verts: number[]; move: Float32Array }
/** Middle line of the limb a plate sits on: lifted away from it. */
const LINE: Record<string, [P3, P3]> = { leg: [[0.11, 0.95, 0.01], [0.155, 0.5, 0.01]], shin: [[0.155, 0.5, 0.01], [0.185, 0.06, 0.0]], arm: [[0.19, 1.446, -0.02], [0.306, 1.176, -0.038]], fore: [[0.306, 1.176, -0.038], [0.4, 0.941, 0.03]], body: [[0, 0.8, 0.02], [0, 1.9, 0.02]] };
const lineOf = (k: string, y: number) => (/^(thigh|hip)/.test(k) ? 'leg' : /^(shin|knee|heel|instep|toe)/.test(k) ? (y > 0.52 ? 'leg' : 'shin') : /^(upper|shoulder)/.test(k) ? 'arm' : /^(fore|elbow|hand)/.test(k) ? 'fore' : 'body');
/** The separate shells among the plates of LIFT. P: positions, at rest (soles at y 0); plate: number in PLATES + 1 per vertex (0: none; vertices added later have none of their own). */
export function panels(P: Float32Array, index: ArrayLike<number>, plate: ArrayLike<number>): Panel[] {
  const n = P.length / 3, id = new Int32Array(n), at = new Map<number, number>(); let m = 0; for (let i = 0; i < n; i++) { const k = (Math.round(P[i * 3] * 1e4) + 8192) * 1073741824 + (Math.round(P[i * 3 + 1] * 1e4) + 1024) * 32768 + Math.round(P[i * 3 + 2] * 1e4) + 8192; let g = at.get(k); if (g === undefined) at.set(k, (g = m++)); id[i] = g; }
  const up = new Int32Array(m).map((_, i) => i), top = (x: number) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; }; for (let i = 0; i < index.length; i += 3) { const a = top(id[index[i]]); up[top(id[index[i + 1]])] = a; up[top(id[index[i + 2]])] = top(a); }
  const shells = new Map<number, number[]>(); for (let i = 0; i < n; i++) { const r = top(id[i]), l = shells.get(r); if (l) l.push(i); else shells.set(r, [i]); }
  const out: Panel[] = [];
  for (const v of shells.values()) {
    if (v.length < 60) continue; const k = PLATES[(plate[v.find((i) => plate[i] > 0) ?? v[0]] ?? 0) - 1], L = k && LIFT[k]; if (!L) continue;
    const c = [0, 0, 0], lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of v) for (let a = 0; a < 3; a++) { const q = P[i * 3 + a]; c[a] += q / v.length; if (q < lo[a]) lo[a] = q; if (q > hi[a]) hi[a] = q; } const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); if (size < 0.035) continue;
    const s = c[0] > 0.02 ? 1 : c[0] < -0.02 ? -1 : 0, name = lineOf(k, c[1]), [a, b] = LINE[name], ax = [(b[0] - a[0]) * (s || 1), b[1] - a[1], b[2] - a[2]], w = ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2, u = ((c[0] - a[0] * (s || 1)) * ax[0] + (c[1] - a[1]) * ax[1] + (c[2] - a[2]) * ax[2]) / w;
    const d = [c[0] - a[0] * (s || 1) - ax[0] * u, c[1] - a[1] - ax[1] * u, c[2] - a[2] - ax[2] * u]; if (name === 'body' && !s) d[0] = 0; if (L.to) { d[0] = L.to[0] * (s || 1); d[1] = L.to[1]; d[2] = L.to[2]; } const dl = Math.hypot(d[0], d[1], d[2]) || 1; for (let i = 0; i < 3; i++) d[i] /= dl;
    const y = k === 'belly' ? Math.round(c[1] / 0.09) * 0.09 : c[1], off = L.up * (k === 'belly' && v.length < 200 ? 1.5 : 1); const edge = L.edge === 'low' ? lo[1] : hi[1], sgn = L.edge === 'low' ? 1 : -1, tilt = L.edge ? L.tilt ?? 0 : 0, move = new Float32Array(v.length * 3);
    v.forEach((i, j) => { const far = Math.max(0, (P[i * 3 + 1] - edge) * sgn), out = off + far * tilt, sink = (P[i * 3] - c[0]) * d[0] + (P[i * 3 + 1] - c[1]) * d[1] + (P[i * 3 + 2] - c[2]) * d[2]; for (let q = 0; q < 3; q++) move[j * 3 + q] = d[q] * out; move[j * 3 + 1] -= sgn * sink * tilt; });
    out.push({ kind: k, y: c[1], t: (typeof L.t === 'number' ? L.t : L.t(c)) + (L.wave ?? 0) * (y - (k === 'spine' ? 1 : k === 'belly' ? 1 : lo[1])) + (s < 0 ? 0.14 : 0), hold: L.hold ?? 0.65, verts: v, move });
  }
  return out.sort((p, q) => p.t - q.t);
}

/** The joints at t: added to how he stands (rad). side 0 = left. */
export interface Pose { hip: [number, number]; knee: [number, number]; ankle: [number, number]; roll: [number, number]; arm: number; spread: number; elbow: [number, number]; wrist: [number, number]; bend: [number, number]; finger: (side: number, f: number) => number; fingers: number; lid: [number, number]; waist: number; ribs: [number, number, number]; flaps: [number, number, number]; hatch: number; calf: number; /** reactors 0..1 */ light: number; /** a short burn of the hands and the soles, 0..1 */ palm: number; sole: number }
const bump = (t: number, a: number, b: number, e = 0.35) => sm((t - a) / e) * (1 - sm((t - b) / e));
export function poseAt(t: number): Pose {
  const f = C.feet, a = C.arms, k = C.back, c = C.chest, h = C.all + 1.1, step = (s: number) => bump(t, f + 0.3 + s * 1.3, f + 1.5 + s * 1.3, 0.3), up = bump(t, a - 0.1, k - 0.7, 0.6), roll = (s: number) => up * Math.sin(Math.max(0, t - a - 0.5 - s * 0.15) * 4.2) * (1 - sm((t - a - 2.2) / 0.5)), squat = bump(t, C.legs + 0.3, C.legs + 2.3, 0.5);
  return {
    hip: [-0.32 * step(0) - 0.2 * squat, -0.32 * step(1) - 0.2 * squat], knee: [0.62 * step(0) + 0.4 * squat, 0.62 * step(1) + 0.4 * squat], ankle: [(0.3 * Math.sin((t - f) * 7)) * step(0) - 0.2 * squat, (0.3 * Math.sin((t - f) * 7)) * step(1) - 0.2 * squat], roll: [0.16 * Math.cos((t - f) * 7) * step(0), 0.16 * Math.cos((t - f) * 7) * step(1)],
    arm: up, spread: bump(t, c + 1.6, C.all - 0.1, 0.5) * 0.42, elbow: [1.75 * up, 1.75 * up], wrist: [roll(0) * 0.9, roll(1) * 0.9], bend: [up * 0.35 * Math.sin(Math.max(0, t - a - 2.2) * 5) * bump(t, a + 2.2, a + 3.3, 0.2), up * 0.35 * Math.sin(Math.max(0, t - a - 2.2) * 5) * bump(t, a + 2.2, a + 3.3, 0.2)],
    fingers: Math.max(up, bump(t, h + 1.8, C.end, 0.4)), finger: (s, i) => (t > h ? 0.85 : Math.max(bump(t, a + 0.35 + i * 0.13 + s * 0.06, a + 0.85 + i * 0.13 + s * 0.06, 0.16), bump(t, a + 2.9, a + 3.5, 0.2))), lid: [Math.max(openAt(t, a + 1.3, 1.1), waveAt(t, 1)), Math.max(openAt(t, a + 1.45, 1.1), waveAt(t, 1))],
    waist: 0.05 * Math.sin(sm((t - c - 0.1) / 2) * Math.PI * 2) * (1 - 0.3 * sm(t - c)),
    ribs: [Math.max(openAt(t, c + 0.7, 1), waveAt(t, 1.3)), Math.max(openAt(t, c + 0.85, 1), waveAt(t, 1.25)), Math.max(openAt(t, c + 1, 1), waveAt(t, 1.2))], flaps: [Math.max(openAt(t, k + 1.3, 1.1), waveAt(t, 1.5)), Math.max(openAt(t, k + 1.5, 1.1), waveAt(t, 1.4)), Math.max(openAt(t, k + 1.7, 1), waveAt(t, 1.3))], hatch: Math.max(openAt(t, k + 0.9, 1.9), waveAt(t, 1.3)), calf: Math.max(openAt(t, f + 1.7, 1.4), waveAt(t, 0.4)),
    light: t < h + 1.6 ? 0.18 + 0.5 * Math.max(0, Math.sin(t * 9)) ** 8 * (t < f ? 1 : 0.35) : sm((t - h - 1.6) / 0.25), palm: bump(t, a + 2.5, a + 2.85, 0.1), sole: bump(t, h + 2.3, C.end, 0.3),
  };
}
/** When a motor is heard: [s, how high]. */
export const MOTORS: [number, number][] = [[C.feet + 0.3, 1.1], [C.feet + 1.1, 1.35], [C.feet + 1.6, 1.1], [C.legs + 0.3, 0.85], [C.legs + 1, 1.2], [C.legs + 2.3, 0.9], [C.arms, 1], [C.arms + 0.5, 1.5], [C.arms + 1.3, 1.25], [C.arms + 2.9, 1.5], [C.back + 0.4, 1.3], [C.chest + 0.2, 0.95], [C.chest + 1.5, 1.2], [C.chest + 2, 1.35], [C.all + 0.35, 1.1], [C.all + 1, 1.35], [C.all + 1.7, 1.55]];
export const CLACKS: number[] = [C.feet + 2.3, C.legs + 1.9, C.arms + 2.7, C.back + 1.3, C.back + 2.6, C.chest + 2.9, C.all + 1.3, C.all + 2.2, C.all + 2.9];
