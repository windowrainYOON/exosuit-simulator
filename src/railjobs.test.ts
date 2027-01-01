import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { DT } from './flight/config';
import { Suit, ZERO_INPUT } from './flight';
import { type Pose, stage } from './missions';
import { courseOf, medal, readBest, Run } from './race';
import { pilot } from './pilot';
import { thumbs } from './thumbs';
import { levelled, setLevel } from './level';
import { CanyonLand, readHeights } from './canyon/land';
import { at, kindAt, layRail, opening } from './canyon/line';
import { SIZE, solids, traffic } from './canyon/train';
import { DELIVER, ESCORT, passes, PASSES, ROCKS, sideAt, through } from './railjobs';

const zip = gunzipSync(new Uint8Array(readFileSync('public/canyon/height.bin.gz'))), land = new CanyonLand(readHeights(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer)); layRail(land);
let k = 7; beforeEach(() => { k = 7; traffic.rnd = () => (k = (k * 16807) % 2147483647) / 2147483647; });
const begin = (id: string) => { const c = levelled(courseOf(id)!), s = new Suit(), a = c.m.start.at!; s.land = land; stage(s, c.m.start, a[0], a[1], a[2]); return { c, s, r: new Run(c, s) }; };
/** Flown by the pilot. every: s between two hits on what is within 450 m (0: he does not shoot). */
function play(id: string, fast: number, every = 0, hand: (p: Pose) => Pose = (p) => p) {
  const { c, s, r } = begin(id); let wait = 0, n = 0; const log: string[] = [];
  for (; !r.done && !r.failed && r.t < 500; n++) {
    if (n % 2 === 0) s.obstacles = [...solids(s.pos.x, s.pos.y, s.pos.z, 90), ...r.rail!.solids()]; const c0 = r.crashes;
    s.step({ ...ZERO_INPUT, ...hand(pilot(r, s, fast)) }); wait += DT;
    if (every && wait > every) { const i = r.rail!.foes.findIndex((f) => f.on && Math.hypot(f.x - s.pos.x, f.y - s.pos.y, f.z - s.pos.z) < 450); if (i >= 0) { r.rail!.hit(i); wait = 0; } }
    const e = r.tick(); if (e) log.push(`${e}@${r.t.toFixed(0)}`); if (r.crashes > c0) log.push(`crash@${r.t.toFixed(0)}`);
  }
  const broken = traffic.broken; traffic.free(); return { c, r, log: `${id} ${r.t.toFixed(1)} ${r.rail!.why} ${log}`, medal: medal(c, r.t), broken };
}

describe('missions with the train', () => {
  it('nine deep bridges, each with a way through that keeps clear of the rock, a ring under each', () => {
    const p = passes(), { c } = begin('bridges'); expect([p.length, c.m.course!.length]).toEqual([PASSES, PASSES]);
    p.forEach((o, i) => { expect(opening(o)).toBeGreaterThanOrEqual(0); const g = c.m.course![i], q = at(o).p; expect(Math.hypot(g.x - q[0], g.z - q[2])).toBeLessThan(0.1); expect(q[1] - g.y - g.r).toBeGreaterThan(6.9); expect(g.y - g.r - land.at(g.x, g.z)).toBeGreaterThan(8); expect(through(sideAt(o, land)).length).toBe(6); });
  });
  it('the race: won by a steady flight, gold when fast, by most shaky thumbs too; lost by one who stays or flies over the bridges', () => {
    const o = [80, 70, 60].map((v) => play('bridges', v)); expect([o.map((q) => q.r.done), o[0].medal, o.every((q) => q.medal !== null), o.map((q) => q.r.crashes), o.some((q) => q.broken), o.map((q) => q.log)]).toEqual([[true, true, true], 0, true, [0, 0, 0], false, expect.anything()]);
    const h = [1, 2, 3, 4, 5, 6].map((i) => { const f = thumbs(i, 0.7); return play('bridges', 68, 0, (p) => f(p)); }); expect([h.filter((q) => q.r.done).length >= 4, h.map((q) => q.log)]).toEqual([true, expect.anything()]);
    const { r, s } = begin('bridges'); let e = null, n = 0; while ((e = r.tick()) !== 'fail' && n++ < 60 * 400) { const q = at(Math.max(300, traffic.s - 300)).p; s.pos.set(q[0], q[1] + 20, q[2]); } expect([e, r.failed, r.gate]).toEqual(['fail', true, 0]);
  }, 60000);
  it('the delivery: three crates on three open cars; a crash with one breaks it and it is fetched again; the train leaves', () => {
    for (let i = 0; i < 4; i++) { const q = play('deliver', 70); expect([q.r.done, q.medal !== null, q.r.rail!.crates.every((c) => c.d && !c.held), q.log]).toEqual([true, true, true, expect.anything()]); }
    const { r, s, c } = begin('deliver'), g = c.m.course!; expect(traffic.cars.filter((q) => q.kind === 'hopper').length).toBeGreaterThanOrEqual(DELIVER.n); for (const i of [0, 2, 4]) expect(Math.abs(land.at(g[i].x, g[i].z) - g[i].y)).toBeLessThan(0.01);
    const go = (i: number, up: number, v: boolean, t: number) => { let e = null; for (let n = 0; n < t / DT && !e; n++) { s.pos.set(g[i].x, g[i].y + up, g[i].z); const d = at(traffic.s).d; s.vel.set(v ? -d[0] * DELIVER.v : 0, 0, v ? -d[2] * DELIVER.v : 0); e = r.tick(); } return e; };
    expect(go(0, 20, false, 3)).toBe(null); expect(go(0, 3, false, 3)).toBe('ring'); expect(r.rail!.crates[0].held).toBe(true); expect(go(1, 3, false, 3)).toBe(null); expect(go(1, 12, true, 3)).toBe(null); // too fast against it, too high
    s.crashed = true; expect(r.tick()).toBe('drop'); s.crashed = false; expect([r.gate, r.at.length]).toEqual([0, 0]); expect(go(0, 3, false, 3)).toBe('ring'); expect(go(1, 3, true, 3)).toBe('ring'); expect(r.gate).toBe(2);
    s.pos.set(0, 900, 0); let e = null, n = 0; while ((e = r.tick()) !== 'fail' && n++ < 60 * 600); expect([e, r.rail!.why.includes('1/3')]).toEqual(['fail', true]);
  }, 60000);
  it('the escort: quick hits save every car, slow ones cost cars and time, none lose the train; a drone needs its time', () => {
    const o = [1.5, 3, 4.5, 6].map((v) => play('escort', 70, v)); expect([o.every((q) => q.r.done), o[0].medal, o[1].medal, o.slice(0, 3).every((q) => q.r.crashes === 0), o[3].medal !== null, o.map((q) => q.log)]).toEqual([true, 0, 0, true, true, expect.anything()]);
    const lost = play('escort', 70, 0); expect([lost.r.failed, lost.log.split('lost@').length - 1, lost.log]).toEqual([true, ESCORT.max - 1, expect.anything()]);
    const { r } = begin('escort'); let n = 0, held = 0; while (n++ < 60 * 60 && r.tick() !== 'lost') held = Math.max(held, ...r.rail!.foes.map((f) => f.hold)); expect(held).toBeCloseTo(ESCORT.hold, 0); expect(r.t).toBeGreaterThan(ESCORT.hold + ESCORT.cost);
    for (const f of r.rail!.foes.filter((q) => q.on && q.hold > 0)) { const c = traffic.cars[f.car], q = traffic.place(c); expect(Math.hypot(f.x - q.p[0], f.z - q.p[2])).toBeLessThan(0.5); expect(f.y - q.p[1]).toBeCloseTo(SIZE[c.kind][1] + 0.9, 0); }
  }, 60000);
  it('the boulders: they fall onto the track, not on a bridge; all shattered in time = done, one left = the train runs into it', () => {
    for (const [s, n] of ROCKS.at) for (let i = 0; i < n; i++) expect([s, kindAt(s - i * ROCKS.gap) !== 3]).toEqual([s, true]);
    const o = [1.5, 3, 5].map((v) => play('rocks', 75, v)); expect([o.every((q) => q.r.done && !q.r.crashes), o[0].medal, o[2].medal !== null, o.map((q) => q.log)]).toEqual([true, 0, true, expect.anything()]);
    const f = play('rocks', 75, 0); expect([f.r.failed, f.r.rail!.why.includes('0/12')]).toEqual([true, true]);
  }, 60000);
  it('on every level they can be won: easy by a slow one, hard by a good one', () => {
    try { const o: unknown[] = []; for (const [id, slow, fast, a, b] of [['escort', 55, 75, 6, 2], ['rocks', 60, 80, 6, 2], ['bridges', 50, 80, 0, 0], ['deliver', 55, 75, 0, 0]] as const) for (const l of ['easy', 'hard'] as const) { setLevel(l); const q = play(id, l === 'easy' ? slow : fast, l === 'easy' ? a : b); o.push([id, l, q.r.done, q.medal !== null]); ; } expect(o, JSON.stringify(o)).toEqual(['escort', 'rocks', 'bridges', 'deliver'].flatMap((id) => ['easy', 'hard'].map((l) => [id, l, true, true]))); } finally { setLevel('normal'); }
  }, 120000);
  it('their best times are kept like the others', () => { for (const id of ['escort', 'deliver', 'bridges', 'rocks']) { const c = courseOf(id)!, at = c.m.course!.map((_, i) => i); expect(readBest(JSON.stringify({ t: 100, at }), c)).toEqual({ t: 100, at }); } });
});
