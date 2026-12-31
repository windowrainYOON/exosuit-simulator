import { describe, expect, it } from 'vitest';
import { HOURS, ORDER } from './city/times';
import { FIRST_MOOD, MOOD, moodOf, type RGB, skiesOf, type WildMap } from './moods';
import { COURSES } from './race';
const MAPS: WildMap[] = ['canyon', 'ruins', 'sky'], sum = (c: RGB) => c[0] + c[1] + c[2], lit = (m: ReturnType<typeof moodOf>) => (sum(m.light) * 0.4 + sum(m.sky)) * m.expose;
describe('hours and weather of the maps', () => {
  it('every mission has its own, one its map knows', () => { for (const c of COURSES) { const m = MOOD[c.id]; expect([c.id, !!m]).toEqual([c.id, true]); expect(Object.hasOwn(HOURS, m[0])).toBe(true); expect([c.id, skiesOf(c.map).includes(m[1])]).toEqual([c.id, true]); } expect(Object.keys(MOOD).filter((k) => !COURSES.some((c) => c.id === k))).toEqual([]); });
  it('each map has missions at more than two different hours or skies', () => { for (const map of Object.keys(FIRST_MOOD)) expect(new Set(COURSES.filter((c) => c.map === map).map((c) => MOOD[c.id].join())).size).toBeGreaterThan(2); });
  it('the light comes from above, is a direction, and gets less from noon to night; never so dark that one flies blind', () => {
    for (const map of MAPS) for (const w of skiesOf(map)) { const v = ORDER.map((h) => { const m = moodOf(map, h, w); expect(Math.hypot(...m.sun)).toBeCloseTo(1, 2); expect(m.sun[1]).toBeGreaterThan(0.05); return lit(m); }); expect([map, w, v[2] < v[1], v[3] < v[1], Math.min(...v) > 0.12]).toEqual([map, w, true, true, true]); }
  });
  it('the first look of each map is the one it was drawn for', () => { expect(moodOf('canyon', 'gold', 'clear').light).toEqual([4.3, 3.1, 2.02]); expect(moodOf('ruins', ...FIRST_MOOD.ruins).sky).toEqual([0.98, 1.08, 1.16]); expect(moodOf('sky', 'day', 'clear').top).toEqual([0.016, 0.066, 0.25]); });
});
