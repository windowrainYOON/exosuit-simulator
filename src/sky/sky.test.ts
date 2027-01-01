import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { levelled, setLevel } from '../level';
import { cfg, DT } from '../flight/config';
import { BEHIND, HOLD } from '../flight/carried';
import { HEAD, over, Suit, ZERO_INPUT } from '../flight';
import { stage } from '../missions';
import { courseOf, medal, Run } from '../race';
import { thumbs } from '../thumbs';
import { airspeed, BASE, blow, boxesOf, CONE, ENGINES, jets, LOOPS, skinOf, wash } from './craft';
import { FLOW_RINGS, GUARD, PREY, RESCUE } from './jobs';

const craft = boxesOf(JSON.parse(readFileSync('public/sky/jumbo.json', 'utf8'))), skinRaw = readFileSync('public/sky/skin.bin'), skin = skinOf(skinRaw.buffer.slice(skinRaw.byteOffset, skinRaw.byteOffset + skinRaw.byteLength) as ArrayBuffer), hit = (x: number, y: number, z: number, m: number) => craft.filter((b) => Math.abs(b.x - x) < b.hx + m && Math.abs(b.z - z) < b.hz + m && y > b.y0 - m && y < b.h + m);
describe('the airliner', () => {
  it('the rings hang free of it, wherever along it they are', () => {
    const c = courseOf('skyring')!, bad: string[] = []; c.m.course!.forEach((q, i) => { for (let a = 0; a < 6.28; a += 0.4) for (const k of [0.3, 0.9]) for (let z = -60; z < 50; z += 2) if (hit(q.x + Math.cos(a) * q.r * k, q.y + Math.sin(a) * q.r * k, z, 1).length) { bad.push(`ring ${i}`); return; } }); expect(bad).toEqual([]);
    LOOPS.forEach((l, i) => { for (let t = 0; t < 1; t += 0.004) { const p = l.getPointAt(t); if (hit(p.x, p.y, p.z, 1.6).length) bad.push(`loop ${i} at ${p.toArray().map(Math.round)}`); } }); expect(bad).toEqual([]);
  });
  const beside = (x: number, y: number, z: number) => { const s = new Suit(); s.wind = new Vector3(0, 0, -HEAD); s.skin = skin; stage(s, { mode: 'cruise', v: HEAD, y, at: [x, z, 0] }, x, z, 0); s.obstacles = craft; return s; };
  it('only cruise there: hands off he falls back at 20 km/h; brake, stop and crash end in cruise again', () => {
    const s = beside(-60, BASE + 5, 0); let hov = 0; for (let t = 0; t < 12; t += DT) s.step(ZERO_INPUT); expect([over(s).z, Math.abs(over(s).x) < 0.2, Math.abs(over(s).y) < 0.3]).toEqual([expect.closeTo(-BEHIND, 0), true, true]);
    for (const [T, p] of [[3, { lx: 0.8, rx: -0.8 }], [1, { ly: 1, ry: 1 }], [2, {}], [2, { lx: -1, rx: 1 }]] as [number, object][]) for (let t = 0; t < T; t += DT) { s.step({ ...ZERO_INPUT, ...p }); if (s.mode !== 'cruise') hov++; } expect(hov).toBe(0);
    const w = beside(-30, BASE + 1, 10); w.vel.set(70, 0, HEAD); let crash = 0; for (let t = 0; t < 6; t += DT) { w.step(ZERO_INPUT); crash += +w.crashed; expect(w.mode).toBe('cruise'); } expect(Number.isFinite(w.pos.x)).toBe(true);
  });
  it('he takes hold of its back and its wings, stays there, lets go with the arms spread', () => {
    for (const g of courseOf('skydeck')!.m.course!) {
      const s = beside(g.x, g.y + 0.6, g.z); for (let t = 0; t < 3; t += DT) s.step(ZERO_INPUT); expect([s.cling, Math.abs(s.pos.y - HOLD.high - g.y) < 0.9, Math.hypot(s.pos.x - g.x, s.pos.z - g.z) < 3, over(s).length() < 0.1]).toEqual([true, true, true, true]);
      for (let t = 0; t < 1.6; t += DT) s.step(t < 0.7 ? { ...ZERO_INPUT, lx: -1, rx: 1 } : ZERO_INPUT); expect([s.cling, s.mode, s.pos.y > g.y + 1.5]).toEqual([false, 'cruise', true]);
    }
    const f = beside(0, BASE + 8, -30); f.vel.z += 40; for (let t = 0; t < 2; t += DT) f.step({ ...ZERO_INPUT, lx: -0.6, rx: 0.6 }); expect(f.cling).toBe(false); // flown past fast: no
  });
  it('the wash pushes aft a little, only behind the engines', () => {
    const [x, y, z] = ENGINES[0]; expect([wash(x, y + BASE, z - 14) > 0.7, wash(x, y + BASE, z + 6), wash(x + 9, y + BASE, z - 14), wash(x, y + BASE, z - 90)]).toEqual([true, 0, 0, 0]);
    const run = (w: boolean) => { const s = beside(x, y + BASE - 1.4, z - 12); let k = 0; for (let t = 0; t < 1.5; t += DT) { s.step(ZERO_INPUT); if (w) k = Math.max(k, blow(s, DT, t)); } return [k, s.pos.z]; }, a = run(true), b = run(false); expect([a[0] > 0.5, b[1] - a[1] > 1.5, b[1] - a[1] < 20, `${a} ${b}`]).toEqual([true, true, true, expect.anything()]);
    expect([airspeed({ x: 0, y: 0, z: 0 }), airspeed({ x: 0, y: 0, z: 20 }) > CONE]).toEqual([900, true]);
  });
});
/** Somebody new to it with two thumbs: looks every `slow` s, then one of five things: both hands up or down, one hand for aside, arms out when the place is ahead and does not come, else nothing. */
function novice(id: string, seed: number, slow = 0.35) {
  const c = levelled(courseOf(id)!), at = c.m.start.at!, s = new Suit(), th = thumbs(seed, 0.7); s.thumbs = true; s.wind = new Vector3(0, 0, -HEAD); s.skin = skin; s.obstacles = craft; stage(s, c.m.start, at[0], at[1], at[2]); const log: string[] = [], r = new Run(c, s); let want = {}, n = 0, lock = 0, most = 0, zMin = 0;
  for (; !r.done && !r.failed && r.t < 300; n++) {
    const g = c.m.course![r.gate];
    if (n % Math.round(slow / DT) === 0) {
      const v = over(s), flow = g.kind === 'ring' || c.kind === 'rescue', arms = c.kind === 'guard' || c.kind === 'chase', dx = g.x - s.pos.x - v.x * 0.9, dy = g.y + (g.mode ? (Math.hypot(g.x - s.pos.x, g.z - s.pos.z) > g.r ? 5 : 1.5) : 0) - s.pos.y - v.y * 0.7, dz = g.z - s.pos.z, ok = g.mode ? 2.5 : 5;
      if (s.cling) want = s.gripT < 0.8 ? {} : { lx: -0.9, rx: 0.9 };
      else if (arms) { const j = jets.filter((q) => q.on).sort((p, q) => p.pos.distanceTo(s.pos) - q.pos.distanceTo(s.pos))[0], e = j ? Math.atan2(j.pos.x - s.pos.x, j.pos.z - s.pos.z) - s.heading : 0; want = Math.abs(e) > 0.2 ? { ly: -Math.sign(e) * 0.35, ry: Math.sign(e) * 0.35 } : {}; }
      else if (Math.abs(dy) > ok && Math.abs(dy) > Math.abs(dx) * 0.6) { const k = Math.sign(dy) * Math.min(0.55, 0.3 + Math.abs(dy) * 0.012); want = { ly: -k, ry: -k }; }
      else if (Math.abs(dx) > ok) { const k = Math.min(0.6, 0.3 + Math.abs(dx) * 0.012); want = dx > 0 ? { ly: -k, ry: k } : { ly: k, ry: -k }; if (Math.abs(s.heading) > 0.6) want = {}; }
      else if (!flow && dz > 9) want = { lx: -0.6, rx: 0.6 };
      else want = {};
    }
    if (c.kind === 'guard' || c.kind === 'chase') { const i = jets.reduce((b, j, k) => (j.on && (b < 0 || j.pos.distanceTo(s.pos) < jets[b].pos.distanceTo(s.pos)) ? k : b), -1); const a = i < 0 ? 9 : Math.atan2(jets[i].pos.x - s.pos.x, jets[i].pos.z - s.pos.z) - s.heading; if (Math.abs(a) < 0.3 && jets[i].pos.distanceTo(s.pos) < 420) { if ((lock += DT) > 3.5) { r.job!.hit(i); lock = 0; } } else lock = Math.max(0, lock - DT); }
    s.step({ ...ZERO_INPUT, ...th(want) }); most = Math.max(most, Math.abs(s.heading)); zMin = Math.min(zMin, s.pos.z); const ev = r.tick(); if (ev) log.push(`${ev}@${r.t.toFixed(0)}`); if ((globalThis as any).TR && seed === 1 && n % 20 === 0 && n < 2400) console.log(r.gate, s.mode, s.cling, s.pos.toArray().map((q) => Math.round(q)).join(), 'h', s.heading.toFixed(2), 'v', over(s).toArray().map((q) => Math.round(q)).join(), JSON.stringify(want));
  }
  return { r, c, log, most, zMin };
}
describe('the levels', () => { afterEach(() => setLevel('normal'));
  for (const id of ['skyring', 'skycheck', 'skydrop', 'skyace', 'skyguard', 'skydeck']) it(`${id}: easy is a medal for everybody new, hard still can be done`, () => {
    const play = (l: 'easy' | 'hard') => { setLevel(l); return [1, 2, 3, 4, 5, 6].map((k) => { const { r, c, log } = novice(id, k, l === 'easy' ? 0.5 : 0.3); return { done: r.done, medal: medal(c, r.t), t: Math.round(r.t), miss: r.missed, log: `${log}` }; }); }, e = play('easy'), h = play('hard');
    expect([e.every((q) => q.done && q.medal !== null), h.filter((q) => q.done).length >= 4, JSON.stringify(e), JSON.stringify(h)]).toEqual([true, true, expect.anything(), expect.anything()]);
  }, 60000);
});
describe('its missions', () => {
  for (const id of ['skyring', 'skycheck', 'skydrop', 'skyace', 'skyguard', 'skydeck']) it(`${id}: somebody new with two thumbs finishes it, head to the front`, () => {
    const o = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => { const { r, c, log, most, zMin } = novice(id, k); return { done: r.done, medal: medal(c, r.t), t: Math.round(r.t), miss: r.missed, crash: r.crashes, turned: +most.toFixed(1), z: Math.round(zMin), log: `${log}` }; });
    expect([o.filter((q) => q.done).length, o.filter((q) => q.medal !== null).length >= 7, o.filter((q) => q.turned > 1.6).length <= 1, JSON.stringify(o)]).toEqual([8, true, true, expect.anything()]);
  }, 60000);
  it('the rings: hands off alone is no medal, one meets a ring every few seconds', () => { const c = courseOf('skyring')!, gap = FLOW_RINGS.gap / (FLOW_RINGS.v - BEHIND); expect(gap > 3.5 && gap < 6).toBe(true); const w = c.m.course!; for (let i = 1; i < w.length; i++) expect(Math.hypot(w[i].x - w[i - 1].x, w[i].y - w[i - 1].y) / gap).toBeLessThan(6.5); });
  it('the guard: nobody there, it fails', () => { const c = courseOf('skyguard')!, q = new Run(c, new Suit()); let n = 0; while (!q.failed && !q.done && n++ < 60 * 300) q.tick(); expect([q.failed, q.job!.why, q.t < 200]).toEqual([true, `드론이 여객기에 ${GUARD.most}번 부딪혔습니다.`, true]); });
  it('a passenger he misses comes down by parachute, the next one comes', () => { const c = courseOf('skydrop')!, s = new Suit(); s.wind = new Vector3(0, 0, -HEAD); stage(s, { mode: 'cruise', v: HEAD, y: BASE + 200, at: [-200, 0, 0] }, -200, 0, 0); const q = new Run(c, s); let e = null, n = 0; while (!(e = q.tick()) && n++ < 60 * 300) s.step(ZERO_INPUT); expect([e, q.gate, q.t > n * DT + RESCUE.cost - 0.1]).toEqual(['lost', 0, true]); });
  it('the rescue: as many as the level says, hand in hand in the order they were caught, all on the net at the end', () => {
    try { for (const [l, n] of [['easy', 3], ['normal', 5], ['hard', 7]] as const) { setLevel(l); const c = levelled(courseOf('skydrop')!); expect([RESCUE.n, c.m.course!.length]).toEqual([n, n + 1]); const s = new Suit(); s.wind = new Vector3(0, 0, -HEAD); stage(s, c.m.start, c.m.start.at![0], c.m.start.at![1], 0); const q = new Run(c, s); let most = 0;
      for (let i = 0; i < 60 * 200 && !q.done; i++) { const j = q.air!, p = j.net ?? j.people.find((x) => x.st === 'fall')?.p; if (p) s.pos.copy(p); q.tick(); const held = j.people.filter((x) => x.st === 'chain'); most = Math.max(most, held.length); expect(held.map((x) => x.place)).toEqual(held.map((_, k) => k)); }
      expect([q.done, most, q.air!.people.filter((p) => p.st === 'saved').length]).toEqual([true, n, n]); } } finally { setLevel('normal'); }
  });
  it('the jets of the chase stay ahead of him and over the airliner', () => { const c = courseOf('skyace')!, s = new Suit(); s.wind = new Vector3(0, 0, -HEAD); stage(s, c.m.start, 0, 90, 0); const r = new Run(c, s); let bad = 0, seen = 0; for (let t = 0; t < 40; t += DT) { s.step(ZERO_INPUT); r.tick(); for (const j of jets) if (j.on && t > 3) { seen++; if (j.pos.z - s.pos.z < 70 || Math.abs(Math.atan2(j.pos.x - s.pos.x, j.pos.z - s.pos.z)) > 0.35 || hit(j.pos.x, j.pos.y, j.pos.z, 3).length) bad++; } } expect([bad, seen > 1000, PREY.waves.length]).toEqual([0, true, 3]); });
});
