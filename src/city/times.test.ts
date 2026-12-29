import { describe, expect, it } from 'vitest';
import { HOURS, isHour, ORDER } from './times';
import { shadeMap } from './shade';
describe('hours', () => {
  it('every hour has a unit light above the horizon, and the city lights come on as the light goes', () => {
    for (const h of ORDER) { const s = HOURS[h].sun; expect(Math.hypot(...s)).toBeCloseTo(1, 6); expect(s[1]).toBeGreaterThan(0.1); }
    const sum = (c: readonly number[]) => c[0] + c[1] + c[2];
    for (let i = 1; i < ORDER.length; i++) { expect(HOURS[ORDER[i]].lights).toBeGreaterThan(HOURS[ORDER[i - 1]].lights); expect(sum(HOURS[ORDER[i]].skyCol)).toBeLessThan(sum(HOURS[ORDER[i - 1]].skyCol) + 0.01); }
    expect(isHour('night')).toBe(true); expect(isHour('toString')).toBe(false); expect(isHour(null)).toBe(false);
  });
  it('a high sun throws a shorter shadow than a low one', () => {
    const shaded = (h: 'day' | 'gold') => { const m = shadeMap([{ x: 0, z: 0, hx: 10, hz: 10, h: 60 }], 0, 0, 4, 200, HOURS[h].sun); let n = 0; for (let i = 0; i < m.length; i += 2) if (m[i] > 0) n++; return n; };
    expect(shaded('gold')).toBeGreaterThan(shaded('day') * 2);
  });
});
