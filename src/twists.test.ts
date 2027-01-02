import { describe, expect, it } from 'vitest';
import { DT } from './flight/config';
import { Suit } from './flight';
import { courseOf, Run } from './race';
import { RULE } from './rules';
import { ALLEY_LAMPS, clearAt, FENCE_LAMPS, GUST, headOf, inLight, spotOf, Tower, TOWER, untilClear } from './twists';

describe('what sets missions of one kind apart', () => {
  it('a light is where its spot is, narrower higher up, and wanders', () => { for (const l of [...ALLEY_LAMPS, ...FENCE_LAMPS]) for (let t = 0; t < 30; t += 1.7) { const [x, z] = spotOf(l, t), h = headOf(l, t); expect(inLight(l, t, { x, y: l.y + 1, z })).toBe(true); expect(inLight(l, t, { x: x + l.r * 2.5, y: l.y + 1, z: z + l.r * 2.5 })).toBe(false); expect(inLight(l, t, { x: h[0], y: h[1] + 5, z: h[2] })).toBe(false); if (l.high) { expect(inLight(l, t, { x: x + l.r * 0.7, y: l.y + 2, z })).toBe(true); expect(inLight(l, t, { x: x + l.r * 0.7, y: l.y + l.high * 0.6, z })).toBe(false); } } });
  it('whoever stays in the light is found out', () => { const s = new Suit(), c = courseOf('alley')!, r = new Run(c, s); let n = 0, e = null; while (!e && n++ < 9999) { const [x, z] = spotOf(ALLEY_LAMPS[0], r.watch!.t); s.pos.set(x, 30, z); e = r.tick(); } expect([e, n * DT > RULE.lamp * 0.9, n * DT < RULE.lamp + 0.5]).toEqual(['seen', true, true]); });
  it('two signals: the one he goes to first counts first; begun again they lie as before; the one put off grows', () => {
    const s = new Suit(), c = courseOf('patrol')!, r = new Run(c, s), w = c.m.course!, a = w[0], b = w[1]; expect(r.other).toBe(b); s.pos.set(b.x, b.y + 200, b.z); expect(r.tick()).toBe('swap'); expect(c.m.course![0]).toBe(b); expect(r.list[1]).toBe(a); expect(r.tick()).toBe(null);
    const q = new Run(c, s); expect([q.c.m.course![0].foes, q.c.m.course![1].mode]).toEqual([2, 'ground']); q.track.l.gate = 1; s.pos.set(2000, 500, 2000); // as if A were done: B (a landing) does not grow
    let n = 0; while (n++ < 60 * 60) expect(q.tick()).toBe(null);
    const u = new Run(c, s); s.pos.set(b.x, b.y + 200, b.z); u.tick(); u.track.l.gate = 1; s.pos.set(2500, 500, 2500); let e = null; n = 0; while (!(e = u.tick()) && n++ < 9999); expect([e, u.c.m.course![1].foes]).toEqual(['late', 3]);
  });
  it('the tower goes off when he stays beside it, once', () => { const t = new Tower(); let n = 0; while (!t.step(10, 2) && n++ < 999); expect(n * DT).toBeCloseTo(TOWER.hold, 1); expect(t.on).toBe(false); expect(t.step(10, 2)).toBe(false); const u = new Tower(); for (let i = 0; i < 999; i++) expect(u.step(10, 30)).toBe(false); });
  it('the sand clears for a while in every round, and one is told when', () => { let on = 0; for (let t = 0; t < GUST.T * 4; t += 0.1) { on += clearAt(t) > 0.5 ? 0.1 : 0; expect(untilClear(t)).toBeGreaterThanOrEqual(0); } expect(on / 4).toBeGreaterThan(GUST.clear - 1); expect(on / 4).toBeLessThan(GUST.clear + 2); });
});
