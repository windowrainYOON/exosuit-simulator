import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readCity } from './city/data';
import { DT } from './flight/config';
import { Suit, ZERO_INPUT } from './flight';
import { stage, type Pose } from './missions';
import { clock, COURSES, type Course, delta, medal, PENALTY, readBest, Run } from './race';
import { thumbs } from './thumbs';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { CanyonLand, readHeights } from './canyon/land';

const raw = readFileSync('public/city/nyc.bin'), city = [...readCity(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer)].filter((b) => Math.abs(b.x) < 1200 && b.z > -200 && b.z < 2600);
const zip = gunzipSync(new Uint8Array(readFileSync('public/canyon/height.bin.gz'))), land = new CanyonLand(readHeights(zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer));
const near = (x: number, z: number) => city.filter((b) => Math.abs(b.x - x) < b.hx + 200 && Math.abs(b.z - z) < b.hz + 200);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (x: number, m = 1) => Math.max(-m, Math.min(m, x));

/** A player who looks a little ahead along the way. fast: m/s on the straights. */
export function fly(c: Course, fast: number, hand: (p: Pose) => Pose = (p) => p, max = 400) {
  const s = new Suit(), at = c.m.start.at!, g = c.m.course!, dry = c.map === 'canyon', log: string[] = []; if (dry) s.land = land; stage(s, c.m.start, at[0], at[1], at[2]); const r = new Run(c, s); let n = 0;
  const way = [{ x: at[0], y: c.m.start.y, z: at[1] }, ...g];
  for (; !r.done && r.t < max; n++) {
    if (n % 12 === 0 && !dry) s.obstacles = near(s.pos.x, s.pos.z);
    const i = r.gate, v = s.vel.length(); let left = 8 + v * 0.55, k = i, px = s.pos.x, py = s.pos.y, pz = s.pos.z; const a = way[i];
    // the point `left` m further along the line of the rings, from the nearest point of the present stretch
    { const b = g[k], dx = b.x - a.x, dz = b.z - a.z, u = cl(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)), q = Math.max(0, u); px = a.x + dx * q; pz = a.z + dz * q; py = a.y + (b.y - a.y) * q; }
    for (; k < g.length; k++) { const b = g[k], d = Math.hypot(b.x - px, b.z - pz); if (d >= left || k === g.length - 1) { const f = d ? left / d : 0; px += (b.x - px) * f; pz += (b.z - pz) * f; py += (b.y - py) * f; break; } left -= d; px = b.x; py = b.y; pz = b.z; }
    const dx = px - s.pos.x, dz = pz - s.pos.z, d = Math.hypot(dx, dz), e = wrap(Math.atan2(dx, dz) - Math.atan2(s.vel.x, s.vel.z));
    // how far the way bends within the next 2.5 s: slower there
    let bend = 0, far = 0, h = Math.atan2(g[i].x - a.x, g[i].z - a.z); for (let j = i; j + 1 < g.length && far < v * 2.4 + 20; j++) { far += Math.hypot(g[j].x - (j === i ? s.pos.x : g[j - 1].x), g[j].z - (j === i ? s.pos.z : g[j - 1].z)); const w = Math.atan2(g[j + 1].x - g[j].x, g[j + 1].z - g[j].z); if (far < v * 2.4 + 20) bend += Math.abs(wrap(w - h)); h = w; }
    const want = bend > 0.45 ? 30 : bend > 0.2 ? Math.min(fast, 48) : fast; let p: Pose;
    if (s.mode === 'cruise' && s.pitchLatch) p = { lx: -0.5, rx: 0.5 }; // hands off up and down for a moment, as the card says
    else if (s.mode === 'cruise') { const rise = Math.asin(cl(s.vel.y / Math.max(v, 1))), pull = cl((Math.atan2(py - s.pos.y, d) - rise) * 2.4, 0.5), side = cl(e * 2.6), thr = cl((want - v) * 0.15, 0.8); p = { ly: -pull, ry: -pull, lx: cl(side - thr), rx: cl(side + thr) }; }
    else p = s.mode === 'ground' ? { to: 1 } : { ly: -1, ry: -1, lx: cl((s.pos.y - py) * 0.05, 0.3), rx: cl((py - s.pos.y) * 0.05, 0.3) };
    const c0 = r.crashes; s.step({ ...ZERO_INPUT, ...hand(p) }); const ev = r.tick();
    if (r.crashes > c0) log.push(`crash@${r.t.toFixed(0)} gate ${r.gate} ${s.pos.toArray().map(Math.round)}`); if (ev === 'miss') log.push(`miss ${r.gate - 1}@${r.t.toFixed(0)}`);
    if (ev === 'back') { const st = r.place(); stage(s, st, st.at![0], st.at![1], st.at![2]); if (!dry) s.obstacles = near(s.pos.x, s.pos.z); r.placed(); }
  }
  return { r, log };
}

describe('time attack', () => {
  for (const c of COURSES) {
    it(`${c.id}: every ring hangs free of the houses and the rock, and so does each place to go on from`, () => {
      const g = c.m.course!, bad: string[] = [];
      g.forEach((q, i) => {
        if (c.map === 'canyon') { for (let a = 0; a < 6.28; a += 0.4) { const u = Math.cos(a) * q.r, x = q.x + Math.cos(q.yaw) * u, z = q.z - Math.sin(q.yaw) * u; if (land.at(x, z) > q.y + Math.sin(a) * q.r - 3) { bad.push(`ring ${i} in the rock`); break; } } return; }
        for (const b of city) { if (b.h < q.y - q.r) continue; const nx = Math.cos(q.yaw), nz = -Math.sin(q.yaw); for (const u of [-q.r, 0, q.r]) if (Math.abs(q.x + nx * u - b.x) < b.hx && Math.abs(q.z + nz * u - b.z) < b.hz) bad.push(`ring ${i} at ${u}`); } });
      expect(bad).toEqual([]);
    });
    it(`${c.id}: a clean run at 85, 70 and 40 m/s is worth gold, at least silver, and bronze`, () => {
      const o = [85, 70, 40].map((v) => { const { r, log } = fly(c, v); return [r.done, r.missed, r.crashes, medal(c, r.t), `${r.t.toFixed(1)} ${log}`]; });
      expect(o.map((q) => q.slice(0, 3))).toEqual([0, 1, 2].map(() => [true, 0, 0])); expect([o[0][3], (o[1][3] as number) < 2, o[2][3], `${o.map((q) => q[4])}`]).toEqual([0, true, 2, expect.anything()]);
    });
    it(`${c.id}: shaky thumbs get round too`, () => {
      const o = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const h = thumbs(i, 0.7), { r } = fly(c, 45, (p) => h(p)); return { ok: r.done, t: Math.round(r.t), missed: r.missed, crashes: r.crashes }; });
      expect([o.filter((q) => q.ok).length >= 7, JSON.stringify(o)]).toEqual([true, expect.anything()]);
    }, 60000);
  }
  it('a ring flown past costs time, a crash goes on at the last ring', () => {
    const c = COURSES[0], s = new Suit(), g = c.m.course!; stage(s, c.m.start, g[0].x, g[0].z - 5, 0); s.pos.y = g[0].y; const r = new Run(c, s);
    s.pos.z += 10; expect(r.tick()).toBe('ring'); s.pos.set(g[1].x + 20, g[1].y, g[1].z - 2); expect(r.tick()).toBe(null); s.pos.z += 4; const t = r.t; expect(r.tick()).toBe('miss'); expect(r.t).toBeCloseTo(t + DT + PENALTY); expect(r.missed).toBe(1);
    s.crashed = true; r.tick(); s.crashed = false; let k = 0; while (r.tick() !== 'back') if (++k > 1000) break; expect(r.crashes).toBe(1);
    const p = r.place(); expect(p).toMatchObject({ mode: 'cruise', at: [g[1].x, g[1].z, expect.any(Number)] }); stage(s, p, p.at![0], p.at![1], p.at![2]); r.placed(); r.tick(); expect([r.gate, r.missed]).toEqual([2, 1]);
  });
  it('writes and reads times', () => {
    expect([clock(83.456), clock(5), clock(59.999), delta(-0.314), delta(1)]).toEqual(['1:23.46', '0:05.00', '1:00.00', '−0.31', '+1.00']);
    const c = COURSES[0], at = c.m.course!.map((_, i) => i + 1); expect(readBest(JSON.stringify({ t: 90, at }), c)).toEqual({ t: 90, at }); for (const x of [null, '{', '{"t":90,"at":[1]}', '{"t":-1}']) expect(readBest(x, c)).toBe(null);
  });
});
