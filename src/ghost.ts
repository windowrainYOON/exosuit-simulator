// His own best run, flying along: where he was, four times a second. Pure (rewards.test.ts); ghostview.ts draws it. Only for the ways through rings: elsewhere the places change from run to run.
import type { Course } from './race';
export const EACH = 0.25; // s between two places
export const haunted = (c: Course) => !c.kind || c.kind === 'low';
export const ghostKey = (best: string) => `ghost.${best}`;
type P = { x: number; y: number; z: number };
export class Tape {
  /** dm, one place after the other. */ p: number[] = [];
  note(t: number, at: P) { while (this.p.length / 3 <= t / EACH && this.p.length < 7200) this.p.push(Math.round(at.x * 10), Math.round(at.y * 10), Math.round(at.z * 10)); }
  get text() { return this.p.join(); }
  static read(raw: string | null): Tape | null { const p = (raw ?? '').split(',').map(Number); if (p.length < 6 || p.length % 3 || p.some((v) => !Number.isFinite(v))) return null; const t = new Tape(); t.p = p; return t; }
  /** Where he was at t, and a moment later; null: he was through by then. */
  at(t: number): [P, P] | null {
    const n = this.p.length / 3, one = (s: number): P => { const k = Math.min(n - 1, Math.max(0, s / EACH)), i = Math.floor(k), j = Math.min(n - 1, i + 1), f = k - i, q = (o: number) => (this.p[i * 3 + o] * (1 - f) + this.p[j * 3 + o] * f) / 10; return { x: q(0), y: q(1), z: q(2) }; };
    return t / EACH > n - 1 ? null : [one(t), one(t + 0.3)];
  }
}
