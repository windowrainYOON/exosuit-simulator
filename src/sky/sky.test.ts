import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cfg, DT } from '../flight/config';
import { BEHIND, HOLD } from '../flight/carried';
import { HEAD, over, Suit, ZERO_INPUT } from '../flight';
import { stage } from '../missions';
import { courseOf, medal, Run } from '../race';
import { fly } from '../race.test';
import { survey } from '../ruins/sites';
import { thumbs } from '../thumbs';
import { airspeed, BASE, blow, boxesOf, CONE, ENGINES, jets, LOOPS, skinOf, wash } from './craft';
import { CARGO, DECK, GUARD } from './jobs';

const craft = boxesOf(JSON.parse(readFileSync('public/sky/jumbo.json', 'utf8'))), skinRaw = readFileSync('public/sky/skin.bin'), skin = skinOf(skinRaw.buffer.slice(skinRaw.byteOffset, skinRaw.byteOffset + skinRaw.byteLength) as ArrayBuffer), hit = (x: number, y: number, z: number, m: number) => craft.filter((b) => Math.abs(b.x - x) < b.hx + m && Math.abs(b.z - z) < b.hz + m && y > b.y0 - m && y < b.h + m);
describe('the airliner', () => {
  it('the rings hang free of it, the rounds of the jets too', () => {
    const c = courseOf('skyring')!, bad: string[] = []; c.m.course!.forEach((q, i) => { for (let a = 0; a < 6.28; a += 0.5) { const u = Math.cos(a) * q.r * 0.75; if (hit(q.x + Math.cos(q.yaw) * u, q.y + Math.sin(a) * q.r * 0.75, q.z - Math.sin(q.yaw) * u, 0).length) bad.push(`ring ${i}`); } }); expect([...new Set(bad)]).toEqual([]);
    LOOPS.forEach((l, i) => { for (let t = 0; t < 1; t += 0.004) { const p = l.getPointAt(t); if (hit(p.x, p.y, p.z, 1.6).length) bad.push(`loop ${i} at ${p.toArray().map(Math.round)}`); } }); expect(bad).toEqual([]);
  });
  const beside = (x: number, y: number, z: number) => { const s = new Suit(); s.wind = new Vector3(0, 0, -HEAD); s.skin = skin; stage(s, { mode: 'cruise', v: HEAD, y, at: [x, z, 0] }, x, z, 0); s.obstacles = craft; return s; };
  it('only cruise there: hands off he falls back at 20 km/h; brake, stop and crash end in cruise again', () => {
    const s = beside(-60, BASE + 5, 0); let hov = 0; for (let t = 0; t < 12; t += DT) s.step(ZERO_INPUT); expect([over(s).z, Math.abs(over(s).x) < 0.2, Math.abs(over(s).y) < 0.3]).toEqual([expect.closeTo(-BEHIND, 0), true, true]);
    for (const [T, p] of [[3, { lx: 0.8, rx: -0.8 }], [1, { ly: 1, ry: 1 }], [2, {}], [2, { lx: -1, rx: 1 }]] as [number, object][]) for (let t = 0; t < T; t += DT) { s.step({ ...ZERO_INPUT, ...p }); if (s.mode !== 'cruise') hov++; } expect(hov).toBe(0);
    const w = beside(-30, BASE + 1, 10); w.vel.set(70, 0, HEAD); let crash = 0; for (let t = 0; t < 6; t += DT) { w.step(ZERO_INPUT); crash += +w.crashed; expect(w.mode).toBe('cruise'); } expect(Number.isFinite(w.pos.x)).toBe(true);
  });
  it('he takes hold of its back and its wings, stays there, lets go with the arms spread', () => {
    for (const g of [...courseOf('skydeck')!.m.course!, { x: DECK[0], y: DECK[1] + BASE, z: DECK[2] }]) {
      const s = beside(g.x, g.y + 0.6, g.z); for (let t = 0; t < 3; t += DT) s.step(ZERO_INPUT); expect([s.cling, Math.abs(s.pos.y - HOLD.high - g.y) < 0.9, Math.hypot(s.pos.x - g.x, s.pos.z - g.z) < 3, over(s).length() < 0.1]).toEqual([true, true, true, true]);
      for (let t = 0; t < 1; t += DT) s.step({ ...ZERO_INPUT, lx: -1, rx: 1 }); expect([s.cling, s.mode, s.pos.y > g.y + 3]).toEqual([false, 'cruise', true]);
    }
    const f = beside(0, BASE + 8, -30); f.vel.z += 40; for (let t = 0; t < 2; t += DT) f.step({ ...ZERO_INPUT, lx: -0.6, rx: 0.6 }); expect(f.cling).toBe(false); // flown past fast: no
  });
  it('the wash pushes aft a little, only behind the engines', () => {
    const [x, y, z] = ENGINES[0]; expect([wash(x, y + BASE, z - 14) > 0.7, wash(x, y + BASE, z + 6), wash(x + 9, y + BASE, z - 14), wash(x, y + BASE, z - 90)]).toEqual([true, 0, 0, 0]);
    const run = (w: boolean) => { const s = beside(x, y + BASE - 1.4, z - 12); let k = 0; for (let t = 0; t < 1.5; t += DT) { s.step(ZERO_INPUT); if (w) k = Math.max(k, blow(s, DT, t)); } return [k, s.pos.z]; }, a = run(true), b = run(false); expect([a[0] > 0.5, b[1] - a[1] > 1.5, b[1] - a[1] < 20, `${a} ${b}`]).toEqual([true, true, true, expect.anything()]);
    expect([airspeed({ x: 0, y: 0, z: 0 }), airspeed({ x: 0, y: 0, z: 20 }) > CONE]).toEqual([900, true]);
  });
});
describe('its missions', () => {
  it('the rings: gold fast, a medal slowly, shaky thumbs get round', () => {
    const c = courseOf('skyring')!, o = [70, 50, 35].map((v) => { const { r, log } = fly(c, v); return [r.done, r.missed, r.crashes, medal(c, r.t), Math.round(r.t), `${log}`]; }); expect([o.every((q) => q[0] && (q[1] as number) <= 2 && !q[2] && q[3] !== null), o[0][3] !== null && (o[0][3] as number) < 2, JSON.stringify(o)]).toEqual([true, true, expect.anything()]);
    const h = [1, 2, 3, 4, 5, 6].map((i) => { const f = thumbs(i, 0.7), { r } = fly(c, 40, (p) => f(p)); return [r.done, Math.round(r.t), r.missed, r.crashes]; }); expect([h.filter((q) => q[0]).length >= 5, JSON.stringify(h)]).toEqual([true, expect.anything()]);
  }, 60000);
  for (const id of ['skycheck', 'skydeck']) it(`${id}: every place is free and reached`, () => {
    const c = courseOf(id)!; if (id === 'skycheck') for (const g of c.m.course!) expect([g.text, hit(g.x, g.y, g.z, 1).length]).toEqual([g.text, 0]); const { r, log } = fly(c, 30); expect([r.done, medal(c, r.t) !== null, `${Math.round(r.t)} ${r.at.map(Math.round)} ${log}`]).toEqual([true, true, expect.anything()]);
  });
  const near = (s: Suit, p: { x: number; y: number; z: number }, v: number) => { const d = new Vector3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z), L = d.length(); s.pos.addScaledVector(d, Math.min(1, (v * DT) / Math.max(L, 1e-3))); s.vel.copy(d).multiplyScalar(Math.min(v, L) / Math.max(L, 1)).sub(s.wind!); };
  const beside2 = (x: number, y: number, z: number) => { const s = new Suit(); s.wind = new Vector3(0, 0, -HEAD); stage(s, { mode: 'cruise', v: HEAD, y, at: [x, z, 0] }, x, z, 0); return s; };
  it('the cargo: falls past, is caught, set down three times; left alone it is lost and comes again', () => {
    const c = courseOf('skydrop')!, at = c.m.start, s = beside2(at.at![0], at.y, at.at![1]); const r = new Run(c, s), j = r.air!; let n = 0; while (!r.done && n++ < 60 * 200) { if (j.crate) near(s, j.crate.held ? { x: DECK[0], y: DECK[1] + BASE + 1.4, z: DECK[2] } : j.crate.p, 24); r.tick(); } expect([r.done, medal(c, r.t), Math.round(r.t)]).toEqual([true, expect.any(Number), expect.anything()]);
    const s2 = beside2(-300, at.y, 0); const q = new Run(c, s2); let e = null; n = 0; while (!(e = q.tick()) && n++ < 60 * 300); expect([e, q.gate, q.t > n * DT + CARGO.cost - 0.1]).toEqual(['lost', 0, true]);
  });
  it('the guard: shot down in time he wins; nobody there: failed', () => {
    let k = 5; survey.rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; const c = courseOf('skyguard')!, s = beside2(0, BASE, 0), r = new Run(c, s); let n = 0, w = 0; while (!r.done && !r.failed && n++ < 60 * 300) { const i = jets.findIndex((q) => q.on); if (i >= 0 && (w += DT) > 5) { r.job!.hit(i); w = 0; } r.tick(); } expect([r.done, medal(c, r.t) !== null, `${Math.round(r.t)} ${r.job!.result}`]).toEqual([true, true, expect.anything()]);
    const q = new Run(c, new Suit()); n = 0; while (!q.failed && !q.done && n++ < 60 * 300) q.tick(); expect([q.failed, q.job!.why, q.t < 200]).toEqual([true, `드론이 여객기에 ${GUARD.most}번 부딪혔습니다.`, true]);
  });
});
