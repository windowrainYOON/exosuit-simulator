import { RULE } from './rules';
import { levelled } from './level';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readCity } from './city/data';
import { DT } from './flight/config';
import { Vector3 } from 'three';
import { HEAD, Suit, ZERO_INPUT } from './flight';
import { stage, type Pose } from './missions';
import { clock, courseOf, COURSES, type Course, delta, medal, readBest, Run } from './race';
import { boxes } from './ruins/layout';
import { survey } from './ruins/sites';
import { pilot } from './pilot';
import { thumbs } from './thumbs';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { CanyonLand, readHeights } from './canyon/land';
import { layRail } from './canyon/line';
import { solids as railway, traffic } from './canyon/train';
import { boxesOf } from './sky/craft';
import { HOME, manner } from './drones/local';
import { fly as step, HillWorld, LandWorld, makeDrone, start } from './drones/fly';
import { HillLand } from './ruins/land';

const raw = readFileSync('public/city/nyc.bin'), city = [...readCity(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)].filter((b) => Math.abs(b.x) < 1200 && b.z > -200 && b.z < 2600);
const zip = gunzipSync(new Uint8Array(readFileSync('public/canyon/height.bin.gz'))), land = new CanyonLand(readHeights(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer));
layRail(land);
const plan = JSON.parse(readFileSync('public/ruins/layout.json', 'utf8')), hills = new HillLand(gunzipSync(new Uint8Array(readFileSync('public/ruins/height.bin.gz'))).slice().buffer as ArrayBuffer, plan.origin);
const ruins = boxes(JSON.parse(readFileSync('public/ruins/props.json', 'utf8')), plan);
const near = (x: number, z: number, all = city as { x: number; z: number; hx: number; hz: number; h: number }[]) => all.filter((b) => Math.abs(b.x - x) < b.hx + 200 && Math.abs(b.z - z) < b.hz + 200);

const craft = boxesOf(JSON.parse(readFileSync('public/sky/jumbo.json', 'utf8')));
/** A player who looks a little ahead along the way. fast: m/s on the straights. */
export function fly(c: Course, fast: number, hand: (p: Pose) => Pose = (p) => p, max = 400) {
  const s = new Suit(), at = c.m.start.at!, g = c.m.course!, dry = c.map === 'canyon', log: string[] = []; if (dry) s.land = land; else if (c.map === 'ruins') s.land = hills; else if (c.map === 'sky') s.wind = new Vector3(0, 0, -HEAD); stage(s, c.m.start, at[0], at[1], at[2]); const r = new Run(c, s); let n = 0;
  for (; !r.done && r.t < max; n++) {
    if (n % 12 === 0 && !dry) s.obstacles = near(s.pos.x, s.pos.z, c.map === 'sky' ? craft : c.map === 'ruins' ? ruins : city);
    if (c.map === 'canyon' && n % 2 === 0) s.obstacles = railway(s.pos.x, s.pos.y, s.pos.z, 90);
    const p = pilot(r, s, fast);
    const c0 = r.crashes; s.step({ ...ZERO_INPUT, ...hand(p) }); { const q = g[r.gate]; if (q?.foes && Math.hypot(s.pos.x - q.x, s.pos.z - q.z) < 300 && n % 180 === 0) r.track.l.kills++; } const ev = r.tick();
    if (r.crashes > c0) log.push(`crash@${r.t.toFixed(0)} gate ${r.gate} ${s.pos.toArray().map(Math.round)}`); if (ev === 'seen') log.push(`seen@${r.t.toFixed(0)} gate ${r.gate}`); if (ev === 'miss') log.push(`miss ${r.gate - 1}@${r.t.toFixed(0)}`);
    if (ev === 'back') { const st = r.place(); stage(s, st, st.at![0], st.at![1], st.at![2]); if (!dry) s.obstacles = near(s.pos.x, s.pos.z, c.map === 'sky' ? craft : c.map === 'ruins' ? ruins : city); r.placed(); }
  }
  return { r, log };
}

const job = (c: Course) => ['escort', 'deliver', 'bridges', 'rocks'].includes(c.kind ?? ''); // railjobs.test.ts
describe('time attack', () => {
  for (const c of COURSES.filter((q) => q.map !== 'sky')) {
    if (c.kind === 'first') it('first: one thing after the other, slowly or fast, nothing to fail', () => { const o = [40, 60].map((v) => { const { r, log } = fly(c, v); return [r.done, r.crashes, medal(c, r.t), `${r.t.toFixed(0)} ${log} ${r.at.map((t) => t.toFixed(0))}`]; }); expect([o.map((q) => q.slice(0, 2)), (o[1][2] as number) <= 1, o.map((q) => q[3])]).toEqual([[[true, 0], [true, 0]], true, expect.anything()]); });
    if (c.kind !== 'alarm' && c.kind !== 'search' && c.kind !== 'train' && c.kind !== 'stay' && c.kind !== 'comb' && !job(c)) it(`${c.id}: every ring hangs free of the houses and the rock, and so does each place to go on from`, () => {
      const g = c.m.course!, bad: string[] = [];
      g.forEach((q, i) => {
        if (q.kind === 'spot') { if (Math.abs((c.map === 'canyon' ? land.at(q.x, q.z) : c.map === 'ruins' ? hills.at(q.x, q.z) : 0) - q.y) > 1) bad.push('place off the ground'); return; }
        if (c.map === 'canyon') { for (let a = 0; a < 6.28; a += 0.4) { const u = Math.cos(a) * q.r, x = q.x + Math.cos(q.yaw) * u, z = q.z - Math.sin(q.yaw) * u; if (land.at(x, z) > q.y + Math.sin(a) * q.r - 3) { bad.push(`ring ${i} in the rock`); break; } } return; }
        if (c.map === 'ruins' && hills.at(q.x, q.z) > q.y - q.r - 3) bad.push(`ring ${i} in the hill`);
        for (const b of c.map === 'sky' ? craft : c.map === 'ruins' ? ruins : city) { if (b.h < q.y - q.r) continue; const nx = Math.cos(q.yaw), nz = -Math.sin(q.yaw); for (const u of [-q.r, 0, q.r]) if (Math.abs(q.x + nx * u - b.x) < b.hx && Math.abs(q.z + nz * u - b.z) < b.hz) bad.push(`ring ${i} at ${u}`); } });
      expect(bad).toEqual([]);
    });
    if (!c.kind) it(`${c.id}: a clean run at 85, 70 and 40 m/s is worth gold, at least silver, and bronze`, () => {
      const o = [85, 70, 40].map((v) => { const { r, log } = fly(c, v); return [r.done, r.missed, r.crashes + r.caught, medal(c, r.t), `${r.t.toFixed(1)} ${log}`]; });
      expect(o.map((q) => q.slice(0, 3))).toEqual([0, 1, 2].map(() => [true, 0, 0])); expect([o[0][3], (o[1][3] as number) < 2, o[2][3], `${o.map((q) => q[4])}`]).toEqual([0, true, 2, expect.anything()]);
    });
    if (c.kind !== 'alarm' && c.kind !== 'search' && c.kind !== 'train' && c.kind !== 'stay' && c.kind !== 'comb' && !job(c)) it(`${c.id}: shaky thumbs get round too`, () => {
      const o = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const h = thumbs(i, 0.7), { r } = fly(c, 45, (p) => h(p)); return { ok: r.done || (c.id !== 'low' && !!c.lid && r.gate === c.m.course!.length - 1), t: Math.round(r.t), missed: r.missed, crashes: r.crashes }; }); // the way itself; this player's landings are tried with the first low run
      expect([o.filter((q) => q.ok).length >= 7, JSON.stringify(o)]).toEqual([true, expect.anything()]);
    }, 60000);
  }
  for (const id of ['alarm', 'patrol', 'nest']) it(`${id}: to every place, drones down, landings`, () => {
    const c = courseOf(id)!, { r, log } = fly(c, 80); expect([r.done, r.crashes, medal(c, r.t) !== null, `${r.t.toFixed(0)} ${r.at.map(Math.round)} ${log}`]).toEqual([true, 0, true, expect.anything()]);
  });
  it('the search: every signal is outside of the walls, can be reached and is recorded only when he lingers', () => {
    const c = courseOf('signs')!; for (const g of c.m.course!) expect(ruins.filter((b) => Math.abs(b.x - g.x) < b.hx && Math.abs(b.z - g.z) < b.hz && b.h > g.y)).toEqual([]);
    let k = 5; survey.rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; const o = Array.from({ length: 12 }, (_, i) => { const { r, log } = fly(c, i % 2 ? 80 : 60); return { done: r.done, crashes: r.crashes, t: Math.round(r.t), medal: medal(c, r.t), at: r.at.map(Math.round), to: c.m.course!.map((g) => g.text), log }; });
    expect([o.every((q) => q.done && q.crashes <= 1 && q.medal !== null), JSON.stringify(o)]).toEqual([true, expect.anything()]);
    const s = new Suit(); stage(s, c.m.start, 0, 0, 0); const q = new Run(c, s), g = c.m.course![0], far = q.signal; s.pos.set(g.x, g.y, g.z); expect(q.signal).toBeGreaterThan(far); s.vel.set(20, 0, 0); for (let i = 0; i < 400; i++) q.tick(); expect(q.gate).toBe(0); s.vel.set(0, 0, 0); let n = 0; while (!q.gate && n++ < 999) q.tick(); expect(n * DT).toBeCloseTo(1.5, 1);
  });
  for (const id of ['trace', 'distress']) it(`${id}: five places, others every time, all free and reached`, () => {
    const c = courseOf(id)!; for (const g of c.pool!.spots) { if (c.map === 'canyon') expect(Math.abs(land.at(g.x, g.z) - g.y)).toBeLessThan(6); else expect(city.filter((b) => Math.abs(b.x - g.x) < b.hx && Math.abs(b.z - g.z) < b.hz && b.h > g.y)).toEqual([]); }
    let k = 9; survey.rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; const o = Array.from({ length: 10 }, (_, i) => { const { r, log } = fly(c, i % 2 ? 80 : 60, undefined, 600); return { done: r.done, crashes: r.crashes, t: Math.round(r.t), medal: medal(c, r.t), to: c.m.course!.map((g) => g.text), log }; });
    expect([o.every((q) => q.done && q.crashes <= 1 && q.medal !== null), new Set(o.map((q) => q.to.join())).size > 6, JSON.stringify(o)]).toEqual([true, true, expect.anything()]);
  }, 60000);
  for (const id of ['alley', 'fence']) it(`${id}: under the lid to the landing`, () => {
    const c = courseOf(id)!, o = [70, 45].map((v) => { const { r, log } = fly(c, v); return [r.done, r.missed, r.crashes, r.caught, medal(c, r.t), Math.round(r.t), `${log}`]; }); expect([o.every((q) => q[0] && !q[1] && !q[2] && !q[3] && q[4] !== null), JSON.stringify(o)]).toEqual([true, expect.anything()]);
  });
  it('the low run: under the lid to the landing; above it he is seen and goes on from the last ring', () => {
    const c = courseOf('low')!; for (const v of [70, 45]) { const { r, log } = fly(c, v); expect([r.done, r.missed, r.crashes, r.caught, medal(c, r.t) !== null, `${log}`]).toEqual([true, 0, 0, 0, true, expect.anything()]); }
    const s = new Suit(); s.land = land; stage(s, c.m.start, c.m.start.at![0], c.m.start.at![1], c.m.start.at![2]); const r = new Run(c, s); expect(r.lid).toBeCloseTo(78, 0); s.pos.y = 90; let e = null, n = 0; while (!(e = r.tick()) && n++ < 9999); expect([e, r.caught]).toEqual(['seen', 1]); expect(r.t).toBeCloseTo(RULE.seen, 1);
  });
  it('the runaway train: caught, braked at four cars, pushed to a stop before the hole; a steady player gets gold, a slow one a medal, one who does nothing loses', () => {
    let k = 7; traffic.rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; const c = courseOf('train')!, o = [85, 70, 55].map((v) => { const { r, log } = fly(c, v); return { done: r.done, fail: r.failed, t: Math.round(r.t), at: r.at.map(Math.round), left: Math.round(r.left), crashes: r.crashes, log }; });
    expect([o.every((q) => q.done && !q.fail && !q.crashes && q.left > 1500), o.map((q) => medal(c, q.t) !== null), JSON.stringify(o)]).toEqual([true, [true, true, true], expect.anything()]); expect([medal(c, o[0].t), JSON.stringify(o)]).toEqual([0, expect.anything()]);
    const h = [1, 2, 3, 4, 5, 6].map((i) => { const f = thumbs(i, 0.7), { r } = fly(c, 70, (p) => f(p)); return { done: r.done, t: Math.round(r.t), crashes: r.crashes }; }); expect([h.filter((q) => q.done).length >= 5, JSON.stringify(h)]).toEqual([true, expect.anything()]);
    const s = new Suit(); s.land = land; stage(s, c.m.start, c.m.start.at![0], c.m.start.at![1], c.m.start.at![2]); const r = new Run(c, s); let e = null, n = 0; while ((e = r.tick()) !== 'fail' && n++ < 60 * 600); expect([e, r.failed, r.done, Math.round(r.t)]).toEqual(['fail', true, false, expect.any(Number)]); traffic.free();
  }, 60000);
  it('the drones of canyon and dead town stay round their place and off the ground', () => {
    for (const [h, g] of [['canyon', { x: 217, y: 540, z: 900 }], ['ruins', { x: 130, y: 130, z: 1110 }]] as const) for (const i of [0, 1, 2]) {
      const d = makeDrone('quad', i), L = h === 'canyon' ? land : hills, w = h === 'canyon' ? new LandWorld(land) : new HillWorld(new Map(), { x: [], z: [], adj: [] }, hills); start(d, new Vector3(g.x + HOME[h].ring, g.y, g.z), 0, () => 0.5); let far = 0, low = 1e9, way = 0; const was = new Vector3().copy(d.pos), star = { pos: new Vector3(), vel: new Vector3(), eye: new Vector3(), look: 0, rise: 0 };
      for (let t = 0; t < 60; t += 1 / 60) { manner(h, d, i, g, t, 1 / 60); step(d, w, star, 1 / 60, () => 0.5, true); far = Math.max(far, Math.hypot(d.pos.x - g.x, d.pos.z - g.z)); low = Math.min(low, d.pos.y - L.at(d.pos.x, d.pos.z)); way += d.pos.distanceTo(was); was.copy(d.pos); }
      expect([h, i, far < HOME[h].ring * 2, low > 8, way > 80]).toEqual([h, i, true, true, true]);
    }
  });
  it('a ring flown past costs time, a crash goes on at the last ring', () => {
    const c = COURSES[0], s = new Suit(), g = c.m.course!; stage(s, c.m.start, g[0].x, g[0].z - 5, 0); s.pos.y = g[0].y; const r = new Run(c, s);
    s.pos.z += 10; expect(r.tick()).toBe('ring'); s.pos.set(g[1].x + 20, g[1].y, g[1].z - 2); expect(r.tick()).toBe(null); s.pos.z += 4; const t = r.t; expect(r.tick()).toBe('miss'); expect(r.t).toBeCloseTo(t + DT + RULE.penalty); expect(r.missed).toBe(1);
    s.crashed = true; r.tick(); s.crashed = false; for (let k = 0; k < 300; k++) expect(r.tick()).not.toBe('back'); expect(r.crashes).toBe(1); // goes on where he hit
    const p = r.place(); expect(p).toMatchObject({ mode: 'cruise', at: [g[1].x, g[1].z, expect.any(Number)] }); stage(s, p, p.at![0], p.at![1], p.at![2]); r.placed(); r.tick(); expect([r.gate, r.missed]).toEqual([2, 1]);
  });
  it('writes and reads times', () => {
    expect([clock(83.456), clock(5), clock(59.999), delta(-0.314), delta(1)]).toEqual(['1:23.46', '0:05.00', '1:00.00', '−0.31', '+1.00']);
    const c = COURSES[0], at = c.m.course!.map((_, i) => i + 1); expect(readBest(JSON.stringify({ t: 90, at }), c)).toEqual({ t: 90, at }); for (const x of [null, '{', '{"t":90,"at":[1]}', '{"t":-1}']) expect(readBest(x, c)).toBe(null);
  });
});
describe('the levels', () => {
  it('the ways through rings: a slow flight is a medal on easy, a fast one gold on hard is possible or near', () => {
    for (const c of COURSES.filter((q) => !q.kind)) { const e = fly(levelled(c, 'easy'), 45).r, h = fly(levelled(c, 'hard'), 75).r; expect([c.id, e.done, e.t <= levelled(c, 'easy').medals[2], h.done, h.t <= levelled(c, 'hard').medals[1]]).toEqual([c.id, true, true, true, true]); }
  }, 120000);
});
