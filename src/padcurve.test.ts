import { expect, it } from 'vitest';
import { PAD_LEVELS, type PadLevel, padStick } from './padcurve';

it('a pad stick is calm in the middle and full at the rim, at every level', () => {
  for (const l of Object.keys(PAD_LEVELS) as PadLevel[]) {
    expect(padStick(0.1, 0.05, l)).toEqual([0, 0]);
    expect(padStick(0, 0.96, l)[1]).toBeCloseTo(1); expect(padStick(-1, 0, l)[0]).toBe(-1);
    let was = 0; for (let v = 0; v <= 1; v += 0.01) { const y = padStick(0, v, l)[1]; expect(y).toBeGreaterThanOrEqual(was - 1e-9); expect(y - was).toBeLessThan(0.08); was = y; }
  }
  const half = (l: PadLevel) => padStick(0, 0.5, l)[1]; expect(half('mid')).toBeLessThan(0.38); expect(half('mid')).toBeGreaterThan(0.3); // half a stick still climbs and sinks
  expect(half('calm')).toBeLessThan(half('mid')); expect(half('quick')).toBeGreaterThan(half('mid'));
});
it('a straight push does not slip sideways, a diagonal keeps its direction', () => {
  expect(padStick(0.08, -0.8)[0]).toBe(0); const [x, y] = padStick(0.7, 0.7); expect(x).toBeCloseTo(y); expect(x).toBeGreaterThan(0.65);
});
