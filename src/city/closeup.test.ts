import { expect, it } from 'vitest';
import { Guard, radii, wanted } from './closeup';
it('close detail comes on when slow and low, and stays until clearly faster', () => {
  expect(wanted(false, 5, 1)).toBe(true); expect(wanted(false, 18, 1)).toBe(false); expect(wanted(true, 18, 1)).toBe(true); expect(wanted(true, 30, 1)).toBe(false); expect(wanted(false, 5, 200)).toBe(false);
});
it('as many real trees as allowed, nearest first', () => {
  const d = Array.from({ length: 60 }, (_, i) => 4 + i); expect(radii(d, 7, 22, 62)).toEqual([11, 33]); expect(radii([5, 9], 7, 22, 62)).toEqual([31, 62]); expect(radii(d, 0, 0, 62)).toEqual([0, 0]);
});
it('slow frames take the detail away, a steady 30 does not', () => {
  const run = (ms: number) => { const g = new Guard(); for (let i = 0; i < 800; i++) g.add(ms); return g.share; }; expect([run(16.7), run(33.4), run(27)]).toEqual([1, 1, 0.25]);
});
