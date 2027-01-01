import { afterEach, describe, expect, it } from 'vitest';
import { bestKey, isLevel, levelled, LEVELS, setLevel } from './level';
import { CHASE, COURSES, words } from './race';
import { ESCORT, ROCKS } from './railjobs';
import { RULE } from './rules';
import { GUARD, PREY } from './sky/jobs';
afterEach(() => setLevel('normal'));
describe('the levels', () => {
  it('normal is what the missions say; there and back changes nothing', () => { const was = JSON.stringify([RULE, CHASE, ESCORT, ROCKS, GUARD, PREY]); for (const l of LEVELS) setLevel(l); setLevel('normal'); expect(JSON.stringify([RULE, CHASE, ESCORT, ROCKS, GUARD, PREY])).toBe(was); for (const c of COURSES) expect(levelled(c)).toBe(c); });
  it('easy has wider rings, more time, fewer drones; hard the other way round; as many stages', () => {
    for (const c of COURSES) { const e = levelled(c, 'easy'), h = levelled(c, 'hard'); const crowd = c.kind === 'rescue'; if (c.kind === 'stay') { expect([e.medals[0], c.medals[0], h.medals[0]]).toEqual([115, 165, 225]); continue; } /* easy = a shorter night */ expect([c.id, e.m.course!.length, h.m.course!.length]).toEqual([c.id, crowd ? 4 : c.m.course!.length, crowd ? 8 : c.m.course!.length]); if (crowd) continue; /* fewer or more passengers, so less or more time */ c.medals.forEach((m, i) => { expect(e.medals[i]).toBeGreaterThan(m); expect(h.medals[i]).toBeLessThanOrEqual(m); }); expect(h.medals[0] < h.medals[1] && h.medals[1] < h.medals[2]).toBe(true); c.m.course!.forEach((g, i) => { expect(e.m.course![i].r >= g.r && h.m.course![i].r <= g.r).toBe(true); if (g.foes) expect(e.m.course![i].foes! <= g.foes && h.m.course![i].foes! >= g.foes && h.m.course![i].foes! <= 5).toBe(true); }); expect(e.m.course).not.toBe(c.m.course); }
    for (const l of LEVELS) { setLevel(l); expect([ESCORT.waves.length, ROCKS.at.length, GUARD.waves.length, PREY.waves.length, Math.max(...ESCORT.waves, ...ROCKS.at.map((a) => a[1])) <= 5]).toEqual([5, 4, 4, 3, true]); for (const c of COURSES) for (const w of [c.about, c.rule, c.tip]) if (w !== undefined) expect(/undefined|NaN/.test(words(w))).toBe(false); }
  });
  it('records are kept apart', () => { expect(LEVELS.map((l) => bestKey('river', l))).toEqual(['race.river.easy', 'race.river', 'race.river.hard']); expect([isLevel('hard'), isLevel('x'), isLevel(null)]).toEqual([true, false, false]); });
});
