// Where the camera goes for a manoeuvre: round to the side that shows it, closer, lower, and back. Presentation only; main.ts adds it to
// the chase camera. Every move is one swell (in, held, out), so nothing jumps; the player's own hands on the view win over it.
import * as THREE from 'three';

/** yaw: round the suit (rad, to the side it shows); up: m; dist: m from the suit; fov: deg added to a 58 deg lens; center: 0..1 looks at the suit itself, low m under its middle; t: s in, held until, gone. */
export type Move = { yaw: number; up: number; dist: number; fov: number; center: number; low?: number; t: [number, number, number] };
export const MOVES: Record<string, Move> = {
  takeoff: { yaw: 0.8, up: -0.8, dist: 2.8, fov: 4, center: 0.85, low: 0.15, t: [0.3, 0.75, 1.9] }, // from below: it climbs out over the camera
  runoff: { yaw: 0.7, up: -0.4, dist: 3.6, fov: 2, center: 0.7, t: [0.3, 0.6, 1.6] },
  cruise: { yaw: 0.3, up: -0.3, dist: 9.5, fov: 24, center: 0.3, t: [0.22, 0.4, 1.5] }, // left behind for a moment, then catches up
  stop: { yaw: 0.7, up: -0.1, dist: 3.8, fov: -4, center: 0.7, t: [0.35, 0.8, 1.9] },
  emergency: { yaw: 0.95, up: -0.15, dist: 5.2, fov: -8, center: 0.9, t: [0.3, 0.55, 1.6] }, // from the side: the legs shoot ahead of the body
  approach: { yaw: 0.95, up: -0.2, dist: 3.9, fov: -4, center: 0.85, low: 0.15, t: [0.3, 0.5, 1.5] }, // held down to the ground and through the run-out
  relight: { yaw: 0.5, up: 0, dist: 5.4, fov: 6, center: 0.6, t: [0.25, 0.5, 1.5] },
  cut: { yaw: 0.35, up: 0.5, dist: 5, fov: 4, center: 0.6, t: [0.3, 0.5, 1.6] },
  tumble: { yaw: 0.75, up: -0.4, dist: 6, fov: 4, center: 0.9, t: [0.25, 0.6, 1.4] },
  hero: { yaw: 1.45, up: -0.45, dist: 2.7, fov: -12, center: 1, low: 0.55, t: [0.3, 1.1, 2.4] }, // low, three-quarter: the fist, the knee, the rise
  hard: { yaw: 0.9, up: -0.3, dist: 2.8, fov: -8, center: 0.9, low: 0.4, t: [0.28, 0.65, 1.6] },
  land: { yaw: 0.5, up: -0.25, dist: 3.4, fov: 0, center: 0.7, low: 0.25, t: [0.25, 0.5, 1.5] },
  jump: { yaw: 0.4, up: -0.35, dist: 3.4, fov: -2, center: 0.5, t: [0.2, 0.45, 1.2] },
  jumpLand: { yaw: 0.2, up: -0.3, dist: 3.2, fov: 0, center: 0.4, t: [0.12, 0.2, 0.9] },
  push: { yaw: 1.15, up: -0.1, dist: 3.7, fov: -4, center: 1, t: [0.7, 1.2, 2.6] }, // against the train: from the side, held as long as it goes on
  load: { yaw: 0.9, up: 0.1, dist: 3.5, fov: -2, center: 0.9, low: 0.45, t: [0.35, 0.7, 1.7] }, // a crate picked up or set down
  roll: { yaw: 0, up: 0.2, dist: 8.6, fov: 24, center: 0.5, t: [0.25, 0.6, 1.2] },
};
const smooth = (x: number) => { const q = Math.min(Math.max(x, 0), 1); return q * q * (3 - 2 * q); };
export class MoveCam {
  /** What to add now: yaw (rad), up (m), distance and its weight, fov (deg), how far the view centres on the suit. */
  yaw = 0; up = 0; dist = 0; w = 0; fov = 0; center = 0; low = 0;
  private m: Move | null = null; private t = 0; private side = 1; private hands = 1; private dv = 0; private yv = 0; private uv = 0;
  /** side: +1 = the camera goes round to the suit's left. */
  start(kind: string, side: number) { const m = MOVES[kind]; if (!m) return; this.m = m; this.t = m.t[0] * (this.w > 0.98 ? 1 : 0.5 - Math.sin(Math.asin(1 - 2 * Math.min(1, Math.max(0, this.w))) / 3)); this.side = Math.abs(this.yaw) > 0.15 ? Math.sign(this.yaw) : side; } // already round one side: stays there
  /** hold: the manoeuvre is not over; free 0..1: how far the view is left alone by the player; calm: reduced motion. */
  step(dt: number, hold: boolean, free: number, calm: boolean) {
    this.hands += (free - this.hands) * Math.min(1, dt * 6);
    const m = this.m; let k = 0;
    if (m) { this.t += dt; if (hold) this.t = Math.min(this.t, m.t[1]); k = smooth(this.t / m.t[0]) * (1 - smooth((this.t - m.t[1]) / (m.t[2] - m.t[1]))); if (this.t > m.t[2]) this.m = null; }
    k *= calm ? 0.35 : 1; const y = k * this.hands;
    // Eased again: a new move that cuts into the last one bends the path instead of breaking it.
    const e = 1 - Math.exp(-dt * 12), f = 1 - Math.exp(-dt * 11); this.yv += ((m ? m.yaw * this.side * y : 0) - this.yv) * f; this.uv += ((m ? m.up * k : 0) - this.uv) * e; this.dv += (k - this.dv) * e;
    this.yaw = this.yv; this.up = this.uv; this.w = this.dv; if (m) this.dist = this.dist && this.w > 0.05 ? this.dist + (m.dist - this.dist) * e : m.dist;
    if (m) this.fov += (m.fov - this.fov) * (this.w > 0.05 ? e : 1); this.center += ((m ? m.center * k : 0) - this.center) * e; this.low += ((m?.low ?? 0) * (m ? k : 0) - this.low) * e;
  }
  reset() { this.m = null; this.yaw = this.up = this.w = this.fov = this.center = this.low = this.dv = this.yv = this.uv = 0; }
}
/** Turns the camera's place round the suit and brings it to the move's distance (keeps the height over it). */
export function place(want: THREE.Vector3, c: MoveCam) {
  if (c.w < 1e-3 && Math.abs(c.yaw) < 1e-3) return want;
  const r = Math.hypot(want.x, want.z), k = r > 1e-3 ? (r + (Math.sqrt(Math.max(0.25, c.dist * c.dist - want.y * want.y)) - r) * c.w) / r : 1, s = Math.sin(c.yaw), o = Math.cos(c.yaw), { x, z } = want;
  return want.set((x * o + z * s) * k, want.y + c.up, (z * o - x * s) * k);
}
