// Saved progress, chapters and the sentences on the card (missions.test.ts flies the pictures).
import { describe, expect, it } from 'vitest';
import { CHAPTERS, CORE, handOk, MISSIONS, mission, sentence, tipFor } from './missions';
import { load } from './onboarding';
import { ZERO_INPUT } from './physics';

describe('courses', () => {
  it('six in the order asked for, each ends with its mission; every lesson is in one', () => {
    const own = CHAPTERS.flatMap((c) => c.ids); expect([...own].sort()).toEqual(MISSIONS.map((m) => m.id).sort()); expect(new Set(own).size).toBe(own.length);
    expect(CORE.map((c) => c.id)).toEqual(['hover', 'cruise', 'ground', 'switch', 'attack', 'strike']);
    for (const c of CORE) c.ids.forEach((k, i) => expect(!!mission(k).task, k).toBe(i === c.ids.length - 1));
  });
});
describe('saved progress', () => {
  it('first visit starts; a visitor of the older note does not', () => {
    expect(load(null, false).fresh).toBe(true); expect(load(null, true)).toMatchObject({ fresh: false, old: true, saved: { done: true } }); expect(load('{broken', false).fresh).toBe(true);
  });
  it('the older trainings: check marks of lessons carry over, missions are new, a half-way player goes on', () => {
    const half = load(JSON.stringify({ i: 6, done: false }), false); expect(half.saved.ok).toEqual(['fwd', 'yaw', 'up', 'land', 'walk', 'takeoff']); expect(half.saved).toMatchObject({ v: 3, ch: 'hover', at: 'back', done: false });
    const full = load(JSON.stringify({ v: 2, ok: ['fwd', 'loop', 'hunt', 'nope'], at: 'loop', ch: 'acro', done: true }), true); expect(full.saved.ok).toEqual(['fwd', 'loop']); expect(full.old).toBe(true);
  });
  it('this version: kept as it was, unknown names and broken values dropped', () => {
    const s = load(JSON.stringify({ v: 3, ok: ['loop', 'loop', 'nope', 'hunt'], at: 'defend', ch: 'attack', best: { sky: 61.5, loop: 3, rings: 'x' }, done: false }), true).saved;
    expect(s).toEqual({ v: 3, ok: ['loop', 'hunt'], at: 'defend', ch: 'attack', best: { sky: 61.5 }, done: false });
    expect(load(JSON.stringify({ v: 3, ok: null, at: 'gone', ch: 'gone' }), true).saved).toMatchObject({ ok: [], at: 'fwd', ch: 'hover' });
  });
});
describe('sentences', () => {
  it('every part to do has a short one for every device; no touch words on a keyboard or pad', () => {
    for (const m of MISSIONS) m.demo.forEach(([, p], i) => {
      if (!Object.keys(p).length && !(m.say?.[i]) && m.id !== 'hero' && !m.task) return;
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
