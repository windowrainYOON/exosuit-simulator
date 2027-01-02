import { describe, expect, it } from 'vitest';
import { aimAt, descent, DOWN, lengthOf, sceneOf, SCENES, shotAt } from './scenes';
import { STORY } from './story';
describe('the films between the missions', () => {
  it('one before and one after each chapter, on its map', () => { STORY.forEach((c, k) => { for (const end of [false, true]) expect([k, end, sceneOf(k, end)?.map]).toEqual([k, end, c.map]); }); expect(SCENES.length).toBe(8); });
  it('short, every line has time to be read, every shot has a camera or is flown', () => { for (const s of SCENES) { const L = lengthOf(s); expect(L).toBeGreaterThan(8); expect(L).toBeLessThan(s.landing ? 75 : s.check ? 27 : 14); expect(shotAt(s, L + 0.01)).toBe(null); for (const q of s.shots) { expect(!!q.free || (!!q.a && !!q.at)).toBe(true); (q.say ?? []).forEach(([t, w], i) => expect([w, (q.say![i + 1]?.[0] ?? q.s) - t >= Math.min(8, 1 + w.length * 0.055)]).toEqual([w, true])); } } });
  it('the frame turns with him: ahead is ahead', () => { const a = aimAt({ s: 1, a: [0, 0, 5], at: [0, 0, 0] }, 0, { p: [10, 2, 20], h: Math.PI / 2 }); expect(a.eye.map((v) => +v.toFixed(3))).toEqual([15, 2, 20]); });
  it('the way down: clouds up, white while they are passed, then ground that comes up smoothly to the touch-down', () => {
    expect(descent(0)).toMatchObject({ sink: 0, white: 0, alt: null }); expect(descent(DOWN.ground - 0.1).white).toBeGreaterThan(0.98); expect(descent(DOWN.ground + 0.1).white).toBeGreaterThan(0.98); expect(descent(30).white).toBe(0);
    let was = 1e9; for (let t = DOWN.ground; t < 75; t += 0.1) { const a = descent(t).alt!; expect(a).toBeLessThanOrEqual(was); expect(was > 1e8 || was - a < 1.5).toBe(true); was = a; } expect(descent(DOWN.touch).alt).toBe(0);
  });
});
