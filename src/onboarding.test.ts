// Saved progress, chapters and the sentences on the card (missions.test.ts flies the pictures).
import { describe, expect, it } from 'vitest';
import { CHAPTERS, handOk, HUNT, MISSIONS, mission, sentence, tipFor } from './missions';
import { load } from './onboarding';
import { ZERO_INPUT } from './physics';

describe('chapters', () => {
  it('every mission is in a chapter of its own kind, ids are unique, the first run is short', () => {
    const own = CHAPTERS.filter((c) => c.id !== 'basic').flatMap((c) => c.ids);
    expect([...own].sort()).toEqual(MISSIONS.map((m) => m.id).sort()); expect(new Set(own).size).toBe(own.length);
    expect(CHAPTERS[0].ids.length).toBeLessThanOrEqual(10); for (const k of CHAPTERS[0].ids) expect(mission(k)).toBeTruthy();
    for (const k of ['wheel', 'rollpull', 'beam', 'missile', 'chest', 'snipe']) expect(own).toContain(k);
  });
});
describe('saved progress', () => {
  it('first visit starts; a visitor of the older note does not', () => {
    expect(load(null, false).fresh).toBe(true); expect(load(null, true)).toMatchObject({ fresh: false, old: true, saved: { done: true } }); expect(load('{broken', false).fresh).toBe(true);
  });
  it('the first training: check marks carry over, a half-way player goes on, a finished one is offered the new chapters', () => {
    const half = load(JSON.stringify({ i: 6, kills: 0, time: 9, hunt: 0, done: false }), false);
    expect(half.saved.ok).toEqual(['fwd', 'yaw', 'up', 'land', 'walk', 'takeoff']); expect(half.saved.at).toBe('steer'); expect(half.saved.done).toBe(false);
    const full = load(JSON.stringify({ i: 11, kills: HUNT, time: 9, hunt: 5, done: true }), true);
    expect(full.saved.ok).toContain('hunt'); expect(full.saved.ok).toContain('beam'); expect(full.old).toBe(true);
  });
  it('this version: kept as it was, unknown names and broken values dropped', () => {
    const s = load(JSON.stringify({ v: 2, ok: ['loop', 'loop', 'nope'], at: 'barrelL', ch: 'acro', kills: 99, hunt: 'x', done: false }), true).saved;
    expect(s).toEqual({ v: 2, ok: ['loop'], at: 'barrelL', ch: 'acro', kills: HUNT - 1, hunt: 0, done: false });
    expect(load(JSON.stringify({ v: 2, ok: null, at: 'gone', ch: 'gone' }), true).saved).toMatchObject({ ok: [], at: 'fwd', ch: 'basic' });
  });
});
describe('sentences', () => {
  it('every part to do has a short one for every device; no touch words on a keyboard or pad', () => {
    for (const m of MISSIONS) m.demo.forEach(([, p], i) => {
      if (!Object.keys(p).length && !(m.say?.[i]) && m.id !== 'hero' && m.id !== 'hunt') return;
      for (const d of ['touch', 'key', 'pad'] as const) { const t = sentence(m, i, d); expect(t.length, `${m.id} ${i} ${d}`).toBeGreaterThan(4); expect(t.length, `${m.id} ${i} ${d}: ${t}`).toBeLessThanOrEqual(44); if (d !== 'touch') expect(t, m.id).not.toMatch(/TAKE OFF|BEAM|ROCKET|MISSILE/); if (d === 'key') expect(t, m.id).not.toMatch(/손(을|만|은)|엄지|스틱/); }
    });
  });
});
describe('pad words', () => {
  it('names the buttons of the pad in hand', () => {
    expect(sentence(mission('missile')!, 1, 'pad', 'ps')).toContain('L1을'); expect(sentence(mission('missile')!, 1, 'pad', 'xbox')).toContain('LB를');
    expect(sentence(mission('jump')!, 0, 'pad', 'ps')).toContain('✕를'); expect(sentence(mission('chest')!, 1, 'pad', 'ps')).toContain('L2와 R2를');
    for (const m of MISSIONS) for (const d of ['key', 'pad'] as const) for (const p of ['ps', 'xbox'] as const) expect(tipFor(m, d, p), m.id).not.toMatch(/TAKE OFF|BEAM|ROCKET|MISSILE|끌면/.test(m.tip) && d === 'pad' ? /TAKE OFF|BEAM|ROCKET|MISSILE|끌면/ : /TAKE OFF|BEAM|ROCKET|MISSILE/);
    expect(tipFor(mission('stop')!, 'pad', 'ps')).toContain('동그라미'); expect(tipFor(mission('stop')!, 'touch')).not.toContain('동그라미');
  });
});
describe('live feedback', () => {
  it('a hand is right when its thumb goes the shown way far enough; a hand with nothing to do is left out', () => {
    const p = { ly: 0.9, ry: -0.9 }; expect(handOk(p, 0.6, { ...ZERO_INPUT, ly: 0.7 }, 'l')).toBe(true); expect(handOk(p, 0.6, { ...ZERO_INPUT, ly: -0.7 }, 'l')).toBe(false); expect(handOk({ ry: -1 }, 0.6, ZERO_INPUT, 'l')).toBe(null);
  });
});
