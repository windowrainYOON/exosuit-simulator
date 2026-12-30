// Flies the archived flight code and the present one side by side, with the same hands, and reports every step in which anything differs.
import { Quaternion, Vector3 } from 'three';
import { Suit as Old } from './physics';
import { type Input, Suit, ZERO_INPUT } from '../../src/flight';
export type Player = (i: number, r: () => number, s: Suit) => Partial<Input>;
export const rng = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const same = (a: unknown, b: unknown): boolean => {
  if (a instanceof Vector3) { const c = b as Vector3; return Object.is(a.x + 0, c.x + 0) && Object.is(a.y + 0, c.y + 0) && Object.is(a.z + 0, c.z + 0); }
  if (a instanceof Quaternion) { const c = b as Quaternion; return a.x === c.x && a.y === c.y && a.z === c.z && a.w === c.w; }
  return typeof a === 'object' && a !== null ? true : Object.is(a, b) || a === b;
};
export interface Start { mode: 'hover' | 'cruise' | 'ground' | 'fall'; y: number; v: number; water?: boolean; town?: boolean }
export function fly(start: Start, steps: number, seed: number, hands: Player, see?: (n: Suit, o: Old, i: number, inp: Input) => void) {
  const o = new Old(), n = new Suit(), diff: { i: number; keys: string[] }[] = [];
  for (const s of [o, n]) {
    s.pos.set(0, start.y, 0); s.vel.set(0, start.mode === 'fall' ? -start.v : 0, start.mode === 'fall' ? 0 : start.v); s.mode = start.mode; if (start.mode === 'cruise') s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    s.water = !!start.water; const r = rng(seed + 1); if (start.town) s.obstacles = Array.from({ length: 40 }, () => ({ x: r() * 400 - 200, z: r() * 600 - 40, hx: 8 + r() * 14, hz: 8 + r() * 14, h: 8 + r() * 90 }));
  }
  const r = rng(seed), q = rng(seed + 2);
  for (let i = 0; i < steps; i++) {
    const inp = { ...ZERO_INPUT, ...hands(i, r, n) }, k = q(); const ask = k < 0.0006 ? 'stop' : k < 0.001 ? 'cut' : null; if (ask) o.ask = n.ask = ask; if (k > 0.998) o.faceLook = n.faceLook = !n.faceLook;
    o.step({ ...inp }); n.step({ ...inp }); see?.(n, o, i, inp);
    const keys = Object.keys(o).filter((f) => !same((o as unknown as Record<string, unknown>)[f], (n as unknown as Record<string, unknown>)[f])); if (keys.length) diff.push({ i, keys });
  }
  return { diff, old: o, now: n };
}
const cl = (v: number) => Math.max(-1, Math.min(1, v));
/** Thumbs that go from pose to pose, as people do: glides and snaps, a little shake, buttons now and then. */
export function thumbs(): Player {
  const P: Partial<Input>[] = [{}, { ly: -1, ry: -1 }, { ly: 1, ry: 1 }, { ly: -.5, ry: -.5 }, { ly: .3, ry: .3 }, { lx: 1, rx: -1 }, { lx: .6, rx: -.6 }, { lx: -1, rx: 1 }, { lx: -.5, rx: .5 }, { lx: 1, rx: -1, ly: 1, ry: -1 }, { lx: 1, rx: -1, ly: -1, ry: 1 }, { ly: 1, ry: -1 }, { ly: -.6, ry: .6 }, { rx: .8, ry: -.7 }, { lx: 1, rx: 1 }, { lx: -.6, rx: -.6, ly: -.8, ry: -.8 }, { ly: 1 }, { ry: -.85 }, { ly: -.8, lx: -.6, ry: -.8 }];
  let a: number[] = [0, 0, 0, 0], b = a.slice(), k = 1, d = 0.1, hold = 0, to = 0;
  return (_i, r) => {
    if (hold-- <= 0) { const p = P[Math.floor(r() * P.length)]; a = a.map((v, j) => v + (b[j] - v) * k); b = [p.lx ?? 0, p.ly ?? 0, p.rx ?? 0, p.ry ?? 0]; k = 0; d = r() < 0.3 ? 1 : 0.03 + r() * 0.2; hold = 15 + r() * 170; to = r() < 0.18 ? 5 + r() * 60 : 0; }
    k = Math.min(1, k + d); const v = a.map((x, j) => { const m = x + (b[j] - x) * k; return m ? cl(m + (r() - 0.5) * 0.08) : 0; });
    return { lx: v[0], ly: v[1], rx: v[2], ry: v[3], to: to-- > 0 ? 1 : 0 };
  };
}
