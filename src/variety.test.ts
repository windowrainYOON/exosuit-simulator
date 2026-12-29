import { describe, expect, it } from 'vitest';
import { lookW, mirrored, pick, WAYS } from './variety';
describe('variety', () => {
  it('has three ways or more for everything', () => { for (const [k, w] of Object.entries(WAYS)) expect(w.length, k).toBeGreaterThanOrEqual(3); });
  it('never shows the same way twice running, and shows them all', () => {
    for (const k of Object.keys(WAYS)) { let was = -1; const seen = new Set<number>(); for (let i = 0; i < 200; i++) { const p = pick(k, { fast: true }); expect(p.i).not.toBe(was); seen.add(was = p.i); } expect(seen.size).toBe(WAYS[k].length); }
  });
  it('keeps the ways for speed to speed, and the asked side', () => { for (let i = 0; i < 60; i++) { expect(pick('emergency', { fast: false }).way.fast).toBeFalsy(); expect(pick('stop', { side: 1 }).mirror).toBe(false); expect(pick('stop', { side: -1 }).mirror).toBe(true); expect(pick('runoff', { side: -1 }).mirror).toBe(false); } });
  it('eases in and out, holds, and mirrors twice back to itself', () => {
    const l = WAYS.hero[0].look!; expect(lookW(l, 0)).toBe(0); expect(lookW(l, l.t[1])).toBeCloseTo(1); expect(lookW(l, l.t[2])).toBeCloseTo(0); expect(lookW(l, l.t[1], true)).toBeCloseTo(1);
    const m = mirrored(l); expect(m.L![0][0]).toBeCloseTo(-l.R![0][0]); expect(mirrored(m).R).toEqual(l.R);
  });
});
