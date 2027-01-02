import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { Vector3 } from 'three';
import { Cave, readCave } from './canyon/cave';
import { COMB, Comb, PLACES } from './canyon/comb';
import { outward } from './canyon/cave';
import { Suit } from './flight';
import { ghostKey, haunted, Tape } from './ghost';
import { bestKey, levelled, setLevel } from './level';
import { courseOf, COURSES } from './race';
import { BASE, CHAPTER, found, keep, PAPERS } from './records';
import { FLAMES, gained, has, KINDS, lacks, nextFlame, putOn, REACTORS, type Slot, tally, TITLES, wear, WINGS } from './rewards';
import { STEPS, STORY, writeStory } from './story';

const shelf = (o: Record<string, string> = {}) => { const m = new Map(Object.entries(o)); return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) }; };
const run = (id: string, l: 'easy' | 'normal' | 'hard', medal: number) => { const c = levelled(courseOf(id)!, l); return JSON.stringify({ t: c.medals[medal] - 0.5, at: c.m.course!.map((_, i) => i + 1) }); };
afterEach(() => setLevel('normal'));
describe('what flying well brings', () => {
  it('nothing at first; the first thing of each kind is his', () => { const s = shelf(); expect(tally(s)).toEqual({ wings: 0, chapters: 0, clean: 0, papers: 0 }); expect(wear(s)).toEqual({ flame: 'blue', reactor: 'ice', title: 'test' }); for (const k of Object.keys(KINDS) as Slot[]) expect(has(tally(s), KINDS[k][0])).toBe(true); });
  it('the best medal of the three levels counts, once', () => { const s = shelf({ [bestKey('river', 'easy')]: run('river', 'easy', 0), [bestKey('river', 'normal')]: run('river', 'normal', 2), [bestKey('creek', 'hard')]: run('creek', 'hard', 1) }); expect(tally(s).wings).toBe(5); });
  it('everything can be had: all gold on easy, the whole story, clean, all papers', () => {
    const s = shelf({ story: 'end', papers: BASE.map((p) => p.id).join() }); for (const q of STEPS) { s.set(bestKey(q.mission, 'easy'), run(q.mission, 'easy', 0)); s.set(`clean.${q.mission}`, '1'); } const t = tally(s); expect(t).toEqual({ wings: WINGS, chapters: STORY.length, clean: STEPS.length, papers: 6 });
    for (const k of Object.keys(KINDS) as Slot[]) for (const g of KINDS[k]) { expect([g.id, has(t, g), lacks(t, g)]).toEqual([g.id, true, '']); expect(putOn(s, k, g.id)).toBe(true); expect(wear(s)[k]).toBe(g.id); } expect(nextFlame(t)).toBe(null);
  });
  it('a chapter is done only with its last mission; what it brings is told', () => { const n = STORY[0].steps.length, a = tally(shelf({ story: writeStory(n - 1) })), b = tally(shelf({ story: writeStory(n) })); expect([a.chapters, b.chapters]).toEqual([0, 1]); expect(gained(a, b).map((q) => q.g.id)).toEqual(['city', 'eve']); });
  it('what is not his cannot be put on, and is not worn when written by hand', () => { const s = shelf({ wear: '{"flame":"white","reactor":"first","title":"x"}' }); expect(wear(s)).toEqual({ flame: 'blue', reactor: 'ice', title: 'test' }); expect(putOn(s, 'flame', 'white')).toBe(false); expect(wear(shelf({ wear: 'null' })).flame).toBe('blue'); expect(wear(shelf({ wear: '{' })).flame).toBe('blue'); });
  it('steps are in reach of each other; names are told apart', () => { const w = FLAMES.map((f) => f.need.wings ?? 0); expect(w.every((v, i) => !i || (v > w[i - 1] && v - w[i - 1] <= 20))).toBe(true); expect(w[w.length - 1]).toBeLessThan(WINGS); for (const l of [FLAMES, REACTORS, TITLES, PAPERS]) expect(new Set(l.map((q) => q.name)).size).toBe(l.length); });
});
describe('the papers', () => {
  it('kept once; unknown ones never; one for each chapter', () => { const s = shelf(); expect([keep(s, 'log'), keep(s, 'log'), keep(s, 'nope')]).toEqual([true, false, false]); expect([...found(s)]).toEqual(['log']); expect(CHAPTER.length).toBe(STORY.length); for (const id of CHAPTER) expect(PAPERS.some((p) => p.id === id)).toBe(true); });
  it('one can take each from every spot one can stand on around it', () => {
    const b = gunzipSync(new Uint8Array(readFileSync('public/canyon/cave.bin.gz'))), cave = new Cave(readCave(b).walk), s = new Suit(), way = courseOf('cave')!.m.course!.map((g) => ({ ...g })); s.indoors = true;
    for (const p of PLACES) { const j = new Comb(s, way, Math.random, cave); let n = 0; for (let a = -2.4; a <= 2.4; a += 0.4) for (let c = -2.4; c <= 2.4; c += 0.4) { const u = p.at[0] + a, v = p.at[1] + c; if (Math.hypot(a, c) > COMB.near - 0.1 || cave.way(u, v) < 0.45) continue; const [x, z] = outward(u, v); s.pos.set(x, 17, z); s.vel.set(0, 0, 0); j.left = [{ ...p }]; j.hold = 0; let got = false; for (let i = 0; i < 90 && !got; i++) got = j.step(0) === 'ring'; expect([p.room, a, c, got]).toEqual([p.room, a, c, true]); n++; } expect(n).toBeGreaterThan(20); }
  });
});
describe('the best run flies along', () => {
  it('only where the way is the same every time', () => { expect(COURSES.filter(haunted).map((c) => c.id).sort()).toEqual(['alley', 'creek', 'fence', 'low', 'midtown', 'river', 'skyline', 'town']); expect(ghostKey(bestKey('low', 'easy'))).toBe('ghost.race.low.easy'); });
  it('what was noted is flown again, in between too; nothing after the end; rubbish is none', () => {
    const t = new Tape(), at = (s: number) => new Vector3(s * 60, 40 + Math.sin(s), s * -20); for (let n = 0; n <= 600; n++) t.note(n / 60, at(n / 60)); const r = Tape.read(t.text)!; for (const s of [0, 1.1, 5.37, 9.9]) { const [p] = r.at(s)!; expect(at(s).distanceTo(new Vector3(p.x, p.y, p.z))).toBeLessThan(1); } expect(r.at(11)).toBe(null); for (const x of [null, '', '1,2', '1,2,3,a,5,6']) expect(Tape.read(x)).toBe(null); expect(t.text.length).toBeLessThan(1000);
  });
});
