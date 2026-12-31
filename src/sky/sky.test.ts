import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cfg, DT } from '../flight/config';
import { Suit, ZERO_INPUT } from '../flight';
import { stage } from '../missions';
import { courseOf, medal, Run } from '../race';
import { fly } from '../race.test';
import { survey } from '../ruins/sites';
import { thumbs } from '../thumbs';
import { airspeed, BASE, blow, boxesOf, CONE, ENGINES, jets, LOOPS, wash } from './craft';
import { CARGO, DECK, GUARD } from './jobs';

const craft = boxesOf(JSON.parse(readFileSync('public/sky/jumbo.json', 'utf8'))), hit = (x: number, y: number, z: number, m: number) => craft.filter((b) => Math.abs(b.x - x) < b.hx + m && Math.abs(b.z - z) < b.hz + m && y > b.y0 - m && y < b.h + m);
describe('the airliner', () => {
  it('the rings hang free of it, the rounds of the jets too', () => {
    const c = courseOf('skyring')!, bad: string[] = []; c.m.course!.forEach((q, i) => { for (let a = 0; a < 6.28; a += 0.5) { const u = Math.cos(a) * q.r * 0.75; if (hit(q.x + Math.cos(q.yaw) * u, q.y + Math.sin(a) * q.r * 0.75, q.z - Math.sin(q.yaw) * u, 0).length) bad.push(`ring ${i}`); } }); expect([...new Set(bad)]).toEqual([]);
    LOOPS.forEach((l, i) => { for (let t = 0; t < 1; t += 0.004) { const p = l.getPointAt(t); if (hit(p.x, p.y, p.z, 1.6).length) bad.push(`loop ${i} at ${p.toArray().map(Math.round)}`); } }); expect(bad).toEqual([]);
  });
  it('one stands on its back and its wings; its walls hold', () => {
    for (const g of [...courseOf('skydeck')!.m.course!, { x: DECK[0], y: DECK[1] + BASE, z: DECK[2] }]) { const s = new Suit(); s.pos.set(g.x, g.y + 9, g.z); for (let t = 0; t < 30 && s.mode !== 'ground'; t += DT) { s.obstacles = craft; s.step({ ...ZERO_INPUT, lx: 0.45, rx: -0.45 }); } expect([s.mode, Math.abs(s.pos.y - cfg.comHeight - g.y) < 0.8, Math.round((s.pos.y - cfg.comHeight - g.y) * 10) / 10]).toEqual(['ground', true, expect.anything()]); }
  });
  it('the wash pushes aft a little, only behind the engines', () => {
    const [x, y, z] = ENGINES[0]; expect([wash(x, y + BASE, z - 14) > 0.7, wash(x, y + BASE, z + 6), wash(x + 9, y + BASE, z - 14), wash(x, y + BASE, z - 90)]).toEqual([true, 0, 0, 0]);
    const s = new Suit(); s.pos.set(x, y + BASE, z - 16); let k = 0; for (let t = 0; t < 1.5; t += DT) { s.step(ZERO_INPUT); k = Math.max(k, blow(s, DT, t)); } expect([k > 0.5, z - 16 - s.pos.z > 0.8, z - 16 - s.pos.z < 25, Math.round(z - 16 - s.pos.z)]).toEqual([true, true, true, expect.anything()]);
    expect([airspeed({ x: 0, y: 0, z: 0 }), airspeed({ x: 0, y: 0, z: 20 }) > CONE]).toEqual([900, true]);
  });
});
describe('its missions', () => {
  it('the rings: gold fast, a medal slowly, shaky thumbs get round', () => {
    const c = courseOf('skyring')!, o = [70, 45, 30].map((v) => { const { r, log } = fly(c, v); return [r.done, r.missed, r.crashes, medal(c, r.t), Math.round(r.t), `${log}`]; }); expect([o.every((q) => q[0] && (q[1] as number) <= 1 && !q[2] && q[3] !== null), o[0][3] !== null && (o[0][3] as number) < 2, JSON.stringify(o)]).toEqual([true, true, expect.anything()]);
    const h = [1, 2, 3, 4, 5, 6].map((i) => { const f = thumbs(i, 0.7), { r } = fly(c, 35, (p) => f(p)); return [r.done, Math.round(r.t), r.missed, r.crashes]; }); expect([h.filter((q) => q[0]).length >= 5, JSON.stringify(h)]).toEqual([true, expect.anything()]);
  }, 60000);
  for (const id of ['skycheck', 'skydeck']) it(`${id}: every place is free and reached`, () => {
    const c = courseOf(id)!; if (id === 'skycheck') for (const g of c.m.course!) expect([g.text, hit(g.x, g.y, g.z, 1).length]).toEqual([g.text, 0]); const { r, log } = fly(c, 45); expect([r.done, medal(c, r.t) !== null, `${Math.round(r.t)} ${r.at.map(Math.round)} ${log}`]).toEqual([true, true, expect.anything()]);
  });
  const near = (s: Suit, p: { x: number; y: number; z: number }, v: number) => { const d = new Vector3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z), L = d.length(); s.pos.addScaledVector(d, Math.min(1, (v * DT) / Math.max(L, 1e-3))); s.vel.copy(d).multiplyScalar(Math.min(v, L) / Math.max(L, 1)); };
  it('the cargo: falls past, is caught, set down three times; left alone it is lost and comes again', () => {
    const c = courseOf('skydrop')!, s = new Suit(), at = c.m.start; stage(s, at, at.at![0], at.at![1], at.at![2]); const r = new Run(c, s), j = r.job!; let n = 0; while (!r.done && n++ < 60 * 200) { if (j.crate) near(s, j.crate.held ? { x: DECK[0], y: DECK[1] + BASE + 1.4, z: DECK[2] } : j.crate.p, 24); r.tick(); } expect([r.done, medal(c, r.t), Math.round(r.t)]).toEqual([true, expect.any(Number), expect.anything()]);
    const s2 = new Suit(); stage(s2, at, -300, 0, 0); const q = new Run(c, s2); let e = null; n = 0; while (!(e = q.tick()) && n++ < 60 * 300); expect([e, q.gate, q.t > n * DT + CARGO.cost - 0.1]).toEqual(['lost', 0, true]);
  });
  it('the guard: shot down in time he wins; nobody there: failed', () => {
    let k = 5; survey.rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; const c = courseOf('skyguard')!, s = new Suit(), r = new Run(c, s); let n = 0, w = 0; while (!r.done && !r.failed && n++ < 60 * 300) { const i = jets.findIndex((q) => q.on); if (i >= 0 && (w += DT) > 5) { r.job!.hit(i); w = 0; } r.tick(); } expect([r.done, medal(c, r.t) !== null, `${Math.round(r.t)} ${r.job!.result}`]).toEqual([true, true, expect.anything()]);
    const q = new Run(c, new Suit()); n = 0; while (!q.failed && !q.done && n++ < 60 * 300) q.tick(); expect([q.failed, q.job!.why, q.t < 200]).toEqual([true, `드론이 여객기에 ${GUARD.most}번 부딪혔습니다.`, true]);
  });
});
