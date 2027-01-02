import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOUD, loudness, type Moment, scoreFor, SCORES, URGENT } from './music';
import { COURSES } from './race';

const at = (o: Partial<Moment>): Moment => ({ home: false, map: 'manhattan', run: null, ending: false, lesson: false, ...o });
describe('background music', () => {
  it('every tune is there and every mission has one', () => { for (const s of SCORES) expect(existsSync(`public/music/${s}.mp3`), s).toBe(true); for (const c of COURSES) expect(SCORES).toContain(scoreFor(at({ map: c.map, run: { id: c.id, kind: c.kind, hot: false } }))); });
  it('the first window, the places and the end have their own; hiding and fighting sound different', () => {
    expect(scoreFor(at({ home: true, map: 'sky' }))).toBe('home'); expect(new Set(['manhattan', 'canyon', 'ruins', 'sky'].map((map) => scoreFor(at({ map })))).size).toBe(4); expect(scoreFor(at({ ending: true }))).toBe('end');
    expect(scoreFor(at({ run: { id: 'alley', kind: 'low', hot: false } }))).toBe('sneak'); expect(scoreFor(at({ run: { id: 'alarm', kind: 'alarm', hot: false } }))).toBe('fight'); expect(scoreFor(at({ map: 'canyon', run: { id: 'train', kind: 'train', hot: true } }))).toBe('climax');
  });
  it('every mission but the first flight presses on, on no map with the tune of free flight', () => { for (const c of COURSES) { const t = scoreFor(at({ map: c.map, run: { id: c.id, kind: c.kind, hot: false } })); expect([c.id, URGENT.includes(t)]).toEqual([c.id, c.kind !== 'first']); } for (const map of ['manhattan', 'canyon', 'ruins', 'sky']) expect(URGENT).not.toContain(scoreFor(at({ map }))); });
  it('off is off, and it makes room for her lines', () => { const m = at({ run: { id: 'midtown', hot: false } }); expect(loudness('off', m, { paused: false, talks: false })).toBe(0); expect(loudness('mid', m, { paused: false, talks: true })).toBeLessThan(loudness('mid', m, { paused: false, talks: false })); expect(LOUD.low).toBeLessThan(LOUD.high); });
});
