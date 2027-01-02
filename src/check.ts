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
export interface Panel { kind: string; t: number; hold: number; /** height of its middle, m */ y: number; /** straight off the body */ dir: P3; verts: number[]; move: Float32Array }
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
    if (v.length < 40) continue; const k = PLATES[(plate[v.find((i) => plate[i] > 0) ?? v[0]] ?? 0) - 1], L = k && LIFT[k]; if (!L) continue;
    const c = [0, 0, 0], lo = [9, 9, 9], hi = [-9, -9, -9]; for (const i of v) for (let a = 0; a < 3; a++) { const q = P[i * 3 + a]; c[a] += q / v.length; if (q < lo[a]) lo[a] = q; if (q > hi[a]) hi[a] = q; } const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); if (size < 0.035) continue;
    const s = c[0] > 0.02 ? 1 : c[0] < -0.02 ? -1 : 0, name = lineOf(k, c[1]), [a, b] = LINE[name], ax = [(b[0] - a[0]) * (s || 1), b[1] - a[1], b[2] - a[2]], w = ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2, u = ((c[0] - a[0] * (s || 1)) * ax[0] + (c[1] - a[1]) * ax[1] + (c[2] - a[2]) * ax[2]) / w;
    const d = [c[0] - a[0] * (s || 1) - ax[0] * u, c[1] - a[1] - ax[1] * u, c[2] - a[2] - ax[2] * u]; if (name === 'body' && !s) d[0] = 0; if (L.to) { d[0] = L.to[0] * (s || 1); d[1] = L.to[1]; d[2] = L.to[2]; } const dl = Math.hypot(d[0], d[1], d[2]) || 1; for (let i = 0; i < 3; i++) d[i] /= dl;
    const y = k === 'belly' ? Math.round(c[1] / 0.09) * 0.09 : c[1], off = L.up * (k === 'belly' && v.length < 200 ? 1.5 : 1); const edge = L.edge === 'low' ? lo[1] : hi[1], sgn = L.edge === 'low' ? 1 : -1, tilt = L.edge ? L.tilt ?? 0 : 0, move = new Float32Array(v.length * 3);
    v.forEach((i, j) => { const far = Math.max(0, (P[i * 3 + 1] - edge) * sgn), out = off + far * tilt, sink = (P[i * 3] - c[0]) * d[0] + (P[i * 3 + 1] - c[1]) * d[1] + (P[i * 3 + 2] - c[2]) * d[2]; for (let q = 0; q < 3; q++) move[j * 3 + q] = d[q] * out; move[j * 3 + 1] -= sgn * sink * tilt; });
    out.push({ kind: k, y: c[1], dir: d as P3, t: (typeof L.t === 'number' ? L.t : L.t(c)) + (L.wave ?? 0) * (y - (k === 'spine' ? 1 : k === 'belly' ? 1 : lo[1])) + (s < 0 ? 0.14 : 0), hold: L.hold ?? 0.65, verts: v, move });
  }
  return out.sort((p, q) => p.t - q.t);
}

/** A curve through its points without overshoot: [t, values ...]. */
function curve(k: number[][]) {
  const n = k.length, m = k[0].length - 1, slope = k.map((_, i) => Array.from({ length: m }, (_, c) => { if (!i || i === n - 1) return 0; const a = (k[i][c + 1] - k[i - 1][c + 1]) / (k[i][0] - k[i - 1][0]), b = (k[i + 1][c + 1] - k[i][c + 1]) / (k[i + 1][0] - k[i][0]); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); }));
  return (t: number) => { let i = 0; while (i < n - 2 && t > k[i + 1][0]) i++; const h = k[i + 1][0] - k[i][0], u = Math.max(0, Math.min(1, (t - k[i][0]) / h)), u2 = u * u, u3 = u2 * u; return Array.from({ length: m }, (_, c) => (2 * u3 - 3 * u2 + 1) * k[i][c + 1] + (u3 - 2 * u2 + u) * h * slope[i][c] + (3 * u2 - 2 * u3) * k[i + 1][c + 1] + (u3 - u2) * h * slope[i + 1][c]); };
}
// How he stands through it (user, 2027-01-02: more natural): the weight goes over one foot before the other leaves the ground, one arm leads, nothing is quite the same on both sides. Left = first.
/** Hips: to his left, up, ahead (m), nod, lean, turn (rad). */
const HIPS = curve([[0, 0.014, -0.014, 0, 0.02, 0.012, 0.05], [3.1, 0.016, -0.014, 0, 0.02, 0.012, 0.05], [3.75, -0.062, -0.03, 0.004, 0.035, -0.03, 0.07], [4.7, -0.064, -0.034, 0.004, 0.04, -0.035, 0.05], [5.25, 0.060, -0.032, 0.004, 0.035, 0.03, -0.05], [6.2, 0.063, -0.034, 0.004, 0.04, 0.035, -0.04], [6.85, 0.006, -0.03, 0, 0.04, 0, 0], [7.7, 0.004, -0.150, -0.045, 0.24, 0, 0.02], [8.5, -0.014, -0.138, -0.04, 0.22, -0.012, -0.05], [9.6, -0.020, -0.018, 0, 0.03, -0.016, -0.05],
  [10.6, -0.024, -0.016, 0, 0.02, -0.018, -0.07], [12.6, 0.014, -0.016, 0, 0.02, 0.012, 0.03], [14.0, 0.010, -0.016, 0, 0.03, 0.008, 0.02], [15.3, 0, -0.036, -0.02, 0.13, 0, 0], [17.2, 0, -0.036, -0.02, 0.13, 0, 0], [18.5, 0.016, -0.016, 0, 0.02, 0.012, 0.04], [19.9, 0, -0.012, 0.012, -0.035, 0, 0], [21.4, 0, -0.012, 0.012, -0.035, 0, 0], [22.6, -0.014, -0.018, 0, 0.02, -0.01, -0.04], [24.4, -0.010, -0.022, 0, 0.03, -0.008, -0.03], [25.0, 0, -0.009, 0.004, -0.015, 0, 0], [26.6, 0, -0.011, 0.002, -0.005, 0, 0]]);
/** Waist and breast: nod, turn, lean each. */
const TRUNK = curve([[0, 0.02, -0.02, -0.01, 0.01, -0.03, -0.012], [3.1, 0.02, -0.02, -0.01, 0.01, -0.03, -0.012], [4.2, 0.02, -0.03, 0.025, 0.02, -0.04, 0.03], [5.7, 0.02, 0.03, -0.025, 0.02, 0.03, -0.03], [7.0, 0.01, 0, 0, 0, 0, 0], [8, -0.03, 0.02, 0, -0.05, 0.03, 0], [9.7, 0.02, 0.03, 0.01, 0.01, 0.02, 0.012], [11.2, 0.04, 0.05, 0.01, 0.06, 0.07, 0.015], [12.9, 0.04, -0.04, -0.01, 0.06, -0.06, -0.012], [14.2, 0.03, 0, 0, 0.03, 0, 0], [15.4, 0.10, 0, 0, 0.13, 0, 0], [17.2, 0.10, 0, 0, 0.13, 0, 0], [18.5, 0.02, -0.02, -0.01, 0, -0.02, -0.01], [19.9, -0.04, 0, 0, -0.08, 0, 0], [21.4, -0.04, 0.02, 0, -0.08, 0.02, 0], [22.7, 0.02, 0.02, 0.008, 0.01, 0.02, 0.01], [24.5, 0.03, 0.01, 0.005, 0.03, 0.01, 0.005], [25.05, -0.03, 0, 0, -0.06, 0, 0], [26.6, -0.02, 0, 0, -0.045, 0, 0]]);
/** An arm: away from the side, forward, turned in, elbow, palm turned in, wrist. */
const HANG = [0.15, 0.03, 0.22, 0.34, 0.1, 0.06], ARMS = [
  curve([[0, ...HANG], [3.1, ...HANG], [4.2, 0.24, 0.06, 0.2, 0.42, 0.1, 0.05], [5.7, 0.20, 0.02, 0.2, 0.36, 0.1, 0.05], [7.0, 0.17, 0.05, 0.22, 0.4, 0.1, 0.05], [8.0, 0.27, 0.34, 0.25, 0.72, 0.1, 0.1], [9.6, ...HANG], [10.25, 0.17, 0.1, 0.3, 0.6, 0, 0], [11.05, 0.30, 0.50, 0.50, 1.62, -0.35, -0.05], [11.9, 0.31, 0.52, 0.48, 1.66, -0.75, -0.12], [12.7, 0.30, 0.50, 0.46, 1.58, 0.45, 0.12], [13.5, 0.27, 0.40, 0.42, 1.35, 0.25, 0.05], [14.4, 0.18, 0.05, 0.25, 0.42, 0.1, 0.05], [15.4, 0.34, -0.20, 0.05, 0.46, 0.1, 0.05], [17.1, 0.36, -0.22, 0.05, 0.44, 0.1, 0.05], [18.6, 0.17, 0.02, 0.2, 0.36, 0.1, 0.05], [19.9, 0.52, -0.06, 0.02, 0.52, -0.1, 0.02], [21.4, 0.55, -0.06, 0.02, 0.50, -0.1, 0.02], [22.8, 0.20, 0.03, 0.2, 0.36, 0.1, 0.05], [24.4, 0.18, 0.04, 0.2, 0.38, 0.1, 0.05], [25.05, 0.27, -0.06, 0.16, 0.52, 0.1, 0.02], [26.6, 0.25, -0.04, 0.18, 0.48, 0.1, 0.03]]),
  curve([[0, 0.14, 0.05, 0.2, 0.28, 0.1, 0.04], [3.1, 0.14, 0.05, 0.2, 0.28, 0.1, 0.04], [4.2, 0.19, 0.01, 0.2, 0.34, 0.1, 0.05], [5.7, 0.25, 0.07, 0.2, 0.44, 0.1, 0.05], [7.0, 0.16, 0.05, 0.22, 0.38, 0.1, 0.05], [8.1, 0.25, 0.30, 0.25, 0.66, 0.1, 0.1], [9.7, 0.14, 0.05, 0.2, 0.28, 0.1, 0.04], [10.8, 0.16, 0.06, 0.22, 0.34, 0.1, 0], [11.75, 0.24, 0.28, 0.42, 1.22, -0.2, -0.05], [12.6, 0.27, 0.36, 0.44, 1.42, -0.6, -0.1], [13.35, 0.26, 0.34, 0.42, 1.36, 0.4, 0.1], [14.0, 0.21, 0.16, 0.3, 0.8, 0.2, 0.05], [14.7, 0.17, 0.02, 0.22, 0.36, 0.1, 0.05], [15.5, 0.32, -0.18, 0.05, 0.44, 0.1, 0.05], [17.2, 0.34, -0.21, 0.05, 0.42, 0.1, 0.05], [18.7, 0.16, 0.04, 0.2, 0.3, 0.1, 0.05], [20.05, 0.48, -0.05, 0.02, 0.48, -0.1, 0.02], [21.5, 0.52, -0.05, 0.02, 0.46, -0.1, 0.02], [22.9, 0.17, 0.04, 0.2, 0.32, 0.1, 0.05], [24.4, 0.16, 0.05, 0.2, 0.34, 0.1, 0.05], [25.1, 0.25, -0.05, 0.16, 0.48, 0.1, 0.02], [26.6, 0.23, -0.03, 0.18, 0.44, 0.1, 0.03]])];
/** A foot: where it stands (out, up, ahead), toes down, edge; the left is a little ahead. */
const LIFTS = [curve([[0, 0, 0, 0, 0], [3.65, 0, 0, 0, 0], [3.95, 0.028, -0.01, 0.42, 0], [4.25, 0.105, -0.06, 0.30, 0.08], [4.5, 0.11, -0.055, -0.18, 0.16], [4.72, 0.095, -0.03, -0.05, -0.1], [5.02, 0, 0, 0, 0], [26.6, 0, 0, 0, 0]]), curve([[0, 0, 0, 0, 0], [5.15, 0, 0, 0, 0], [5.45, 0.028, -0.01, 0.42, 0], [5.75, 0.10, -0.06, 0.28, -0.08], [5.98, 0.105, -0.05, -0.2, -0.16], [6.2, 0.09, -0.03, -0.05, 0.1], [6.55, 0, 0, 0, 0], [26.6, 0, 0, 0, 0]])];
/** The body at t. hips, trunk, arms as above; feet: [out, up, ahead, toes down, edge, toes out]; lids, ribs, flaps, hatch, calf: how far open; finger: curl of one; light, palm, sole: reactors, short burns, 0..1; sway: how much of this pose he takes. */
export interface Pose { hips: number[]; trunk: number[]; arms: number[][]; feet: number[][]; finger: (side: number, f: number) => number; lid: [number, number]; ribs: [number, number, number]; flaps: [number, number, number]; hatch: number; calf: number; light: number; palm: number; sole: number; sway: number }
const bump = (t: number, a: number, b: number, e = 0.35) => sm((t - a) / e) * (1 - sm((t - b) / e));
export function poseAt(t: number): Pose {
  const f = C.feet, a = C.arms, k = C.back, c = C.chest, h = C.all + 1.1, air = Math.sin(t * 1.75), hips = HIPS(t), trunk = TRUNK(t); hips[1] += 0.0025 * air; hips[0] += 0.003 * Math.sin(t * 0.83); trunk[0] += 0.006 * air; trunk[3] -= 0.016 * air;
  const arms = ARMS.map((q, i) => { const v = q(t); v[0] += 0.008 * Math.sin(t * 1.75 - 0.5); v[1] += 0.008 * Math.sin(t * 1.1 + i * 2); v[3] += 0.012 * Math.sin(t * 1.3 + i * 1.3); return v; });
  return {
    hips, trunk, arms, feet: LIFTS.map((q, i) => { const [up, z, toe, edge] = q(t); return [0.142, up, z + (i ? -0.03 : 0.028), toe, edge, i ? 0.2 : 0.13]; }),
    finger: (s, i) => { const at = a + 1.15 + s * 0.75 + i * 0.16, roll = Math.max(bump(t, at, at + 0.42, 0.2), bump(t, a + 2.9 + s * 0.2, a + 3.45 + s * 0.2, 0.22)), open = bump(t, a + 0.5 + s * 0.6, a + 3.3, 0.4), fist = bump(t, h + 1.55, C.end + 1, 0.35); return Math.max(0.3 + 0.07 * i - 0.24 * open + 0.03 * Math.sin(t * 0.9 + i), roll * 0.95, fist * 0.98); },
    lid: [Math.max(openAt(t, a + 1.3, 1.1), waveAt(t, 1)), Math.max(openAt(t, a + 1.75, 1.1), waveAt(t, 1))],
    ribs: [Math.max(openAt(t, c + 0.7, 1), waveAt(t, 1.3)), Math.max(openAt(t, c + 0.85, 1), waveAt(t, 1.25)), Math.max(openAt(t, c + 1, 1), waveAt(t, 1.2))], flaps: [Math.max(openAt(t, k + 1.3, 1.1), waveAt(t, 1.5)), Math.max(openAt(t, k + 1.5, 1.1), waveAt(t, 1.4)), Math.max(openAt(t, k + 1.7, 1), waveAt(t, 1.3))], hatch: Math.max(openAt(t, k + 0.9, 1.9), waveAt(t, 1.3)), calf: Math.max(openAt(t, f + 1.7, 1.4), waveAt(t, 0.4)),
    light: t < h + 1.6 ? 0.18 + 0.5 * Math.max(0, Math.sin(t * 9)) ** 8 * (t < f ? 1 : 0.35) : sm((t - h - 1.6) / 0.25), palm: 0, sole: bump(t, h + 2.3, C.end, 0.3), sway: sm(t / 0.7) * (1 - sm((t - C.end + 0.35) / 0.35)),
  };
}
/** What is heard: [s, sound, loudness, pitch, side]. Each group of plates: a cylinder as it opens, a lock as it shuts; under it all the hum (`bay` in sound.ts). Baked by scripts/check_sounds.py. */
export type Cue = [number, 'press' | 'latch' | 'servo' | 'flaps' | 'sweep' | 'surge', number, number, number];
const both = (t: number, hold: number, g: number, r: number, pan = 0): Cue[] => [[t, 'press', g * 1.45, r, pan], [t + 0.02 + hold, 'latch', g * 1.6, r * 1.02, -pan]], ticks = (t: number, n: number, every: number, g: number, r: number): Cue[] => Array.from({ length: n }, (_, i) => [t + i * every, 'latch', g * 1.5, r + i * 0.03, (i % 2 ? 1 : -1) * 0.2] as Cue);
export const CUES: Cue[] = ([
  [C.feet + 0.3, 'servo', 0.4, 1.1, 0.2], ...both(C.feet + 0.45, 0.5, 0.42, 1.3, 0.2), ...both(C.feet + 1.3, 0.9, 0.5, 1.05, -0.2), ...both(C.feet + 1.7, 1.4, 0.62, 0.84, 0), [C.feet + 2.1, 'servo', 0.4, 0.95, -0.2], ...both(C.feet + 2.95, 1.05, 0.5, 1, 0.2),
  ...both(C.legs + 0.5, 0.55, 0.52, 1.05, -0.2), ...both(C.legs + 1, 1.05, 0.55, 0.9, 0.2), ...both(C.legs + 1.4, 0.95, 0.55, 0.86, -0.2), ...both(C.legs + 2.05, 0.6, 0.46, 1.08, 0.2), [C.legs + 2.5, 'servo', 0.36, 0.85, 0],
  [C.arms, 'servo', 0.42, 1, 0.3], ...both(C.arms + 0.5, 0.8, 0.36, 1.4, 0.3), ...both(C.arms + 1.1, 1, 0.5, 1.12, 0.25), ...both(C.arms + 1.55, 1.1, 0.5, 1.2, -0.25), ...both(C.arms + 2.1, 0.5, 0.44, 1.24, -0.2), [C.arms + 2.9, 'servo', 0.4, 1.45, 0], [C.arms + 3.4, 'servo', 0.34, 1.6, 0.2],
  ...both(C.back + 0.15, 0.9, 0.46, 0.92, 0), ...ticks(C.back + 0.5, 8, 0.2, 0.24, 1.25), ...both(C.back + 0.9, 1.9, 0.6, 0.82, 0), [C.back + 1.3, 'flaps', 0.55, 1.05, 0], ...both(C.back + 1.55, 1.15, 0.62, 0.9, 0.2), [C.back + 2.85, 'flaps', 0.45, 1.2, 0],
  ...ticks(C.chest + 0.2, 6, 0.14, 0.26, 1.15), ...both(C.chest + 0.72, 1, 0.5, 1, -0.3), ...both(C.chest + 1.35, 1.1, 0.64, 0.84, 0), ...both(C.chest + 1.9, 0.9, 0.55, 0.98, 0.3), ...both(C.chest + 2.2, 0.65, 0.48, 1.12, -0.3),
  [C.all + 0.3, 'sweep', 0.72, 1, 0], [C.all + 2.55, 'surge', 0.85, 1, 0], [C.all + 2.68, 'servo', 0.4, 1.3, 0],
] as Cue[]).sort((a, b) => a[0] - b[0]);
