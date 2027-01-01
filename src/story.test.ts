import { describe, expect, it } from 'vitest';
import { COURSES, courseOf } from './race';
import { readStory, readTime, stepAt, STEPS, STORY, writeStory } from './story';

describe('the story', () => {
  it('every step is a mission of its chapter\'s map, none twice; lines at gates that exist', () => {
    for (const c of STORY) for (const s of c.steps) { const m = courseOf(s.mission); expect([s.mission, m?.map]).toEqual([s.mission, c.map]); for (const k of Object.keys(s.at ?? {})) expect(Number(k)).toBeLessThan(m!.m.course!.length); }
    expect(new Set(STEPS.map((s) => s.mission)).size).toBe(STEPS.length); expect(new Set(COURSES.map((c) => c.id)).size).toBe(COURSES.length);
  });
  it('lines are short enough for two rows and long enough on the screen', () => {
    for (const c of STORY) for (const t of [...c.intro, c.end, ...c.steps.flatMap((s) => [s.go, ...Object.values(s.at ?? {})])]) { expect([t, t.length <= 62]).toEqual([t, true]); if (t) expect(readTime(t)).toBeGreaterThan(t.length / 14); }
  });
  it('progress is read with care', () => { expect(['3', '0', null, '', 'x', '-1', '999', 'end'].map(readStory)).toEqual([4, 0, null, null, null, null, STEPS.length, STEPS.length]); expect(stepAt(readStory('7'))!.mission).toBe('escort'); STEPS.forEach((_, i) => expect(readStory(writeStory(i))).toBe(i)); expect(readStory(writeStory(STEPS.length))).toBe(STEPS.length); expect(COURSES.filter((c) => !STEPS.some((s) => s.mission === c.id)).map((c) => c.id)).toEqual([]); expect(stepAt(0)!.mission).toBe('midtown'); expect([stepAt(null), stepAt(STEPS.length)]).toEqual([null, null]); });
});
