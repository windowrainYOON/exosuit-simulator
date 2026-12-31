import { readFileSync } from 'node:fs';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { describe, expect, it } from 'vitest';
import { Suit, ZERO_INPUT } from '../flight';
import { cfg } from '../flight/config';
import { CanyonLand, readHeights } from './land';
import { at, bridges, hole, kindAt, layRail, LEN, near, off, sideOf } from './line';
import { ride, SIZE, solids, traffic, Traffic } from './train';

const b = gunzipSync(new Uint8Array(readFileSync('public/canyon/height.bin.gz'))), land = new CanyonLand(readHeights(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)); layRail(land);
describe('the railway', () => {
  it('crosses the whole map, never steeper than 4 %, on banks, in cuttings and on trestles', () => {
    expect(LEN).toBeGreaterThan(14000); expect([at(0).p[0] < -6000, at(LEN).p[0] > 5000]).toEqual([true, true]); const bad: string[] = []; let deep = 0;
    for (let s = 20; s < LEN - 20; s += 7) { const p = at(s); if (Math.abs(p.d[1]) > 0.045) bad.push(`steep ${s} ${p.d[1].toFixed(3)}`); const g = land.at(p.p[0], p.p[2]); if (g > p.p[1] - 0.3) bad.push(`buried ${s} ${(g - p.p[1]).toFixed(1)}`); if (kindAt(s) !== 3 && g < p.p[1] - 5.5) bad.push(`in the air ${s} ${(p.p[1] - g).toFixed(1)}`); deep = Math.max(deep, p.p[1] - g); }
    expect(bad).toEqual([]); expect(deep).toBeGreaterThan(200); expect(bridges.filter((q) => q.open.length).length).toBeGreaterThanOrEqual(8);
  });
  it('no car leans into a cutting', () => { const bad: string[] = []; for (let s = 40; s < LEN - 40; s += 9) { const q = at(s); if (kindAt(s) === 3) continue; for (const x of [-1.9, 1.9]) for (const y of [0.6, 4.4]) { const p = off(q, x, y); if (land.at(p[0], p[2]) > p[1]) bad.push(`${s} ${x} ${y}`); } } expect(bad).toEqual([]); });
  it('one flies through the openings under the deck, not through deck, bents or cars; the hole is open only in the chase', () => {
    for (const o of bridges.flatMap((q) => q.open)) {
      const m = (o[0] + o[1]) / 2, q = at(m), d = sideOf(q), go = (y: number, along: number) => { const s = new Suit(), w = at(m + along); s.land = land; s.pos.set(w.p[0] - d[0] * 40, w.p[1] + y, w.p[2] - d[2] * 40); s.mode = 'cruise'; s.vel.set(d[0] * 40, 0, d[2] * 40); s.heading = Math.atan2(d[0], d[2]); s.q.setFromAxisAngle(s.pos.clone().set(0, 1, 0), s.heading); let hit = false; for (let i = 0; i < 110; i++) { s.obstacles = solids(s.pos.x, s.pos.y, s.pos.z, 90); s.step(ZERO_INPUT); hit ||= s.crashed || s.wallBraking; } return hit; };
      expect([go(-14, 0), go(-0.6, 0)], `${m}`).toEqual([false, true]);
    }
    const h = hole(), p = at((h[0] + h[1]) / 2).p, deck = () => solids(p[0], p[1], p[2], 90).some((q) => Math.abs(q.x - p[0]) < q.hx && Math.abs(q.z - p[2]) < q.hz && q.h > p[1] - 1 && q.h < p[1] + 1); expect(deck()).toBe(true); traffic.stage(9000, 0); expect(deck()).toBe(false); traffic.free(); expect(deck()).toBe(true);
  });
});
describe('the train', () => {
  it('another engine every time, all four of them, both ways, a caboose at the end', () => {
    const t = new Traffic(), seen = new Set<string>(), ways = new Set<number>(); let last = t.cars[0].kind; for (let i = 0; i < 60; i++) { t.next(); expect(t.cars[0].kind).not.toBe(last); last = t.cars[0].kind; seen.add(last); ways.add(t.way); expect(t.cars[t.cars.length - 1].kind).toBe('caboose'); expect(t.cars.length).toBeLessThanOrEqual(16); expect(t.s > 0 && t.s < LEN).toBe(true); }
    expect([seen.size, ways.size]).toEqual([4, 2]);
  });
  it('goes to the end, then the next one comes', () => { const t = new Traffic(), n = t.made; let s = 0; while (t.made === n && s < 2000) { t.update(0.5); s += 0.5; } expect(t.made).toBe(n + 1); expect(s).toBeLessThan(700); });
  it('carries who stands on it, and holds him', () => {
    traffic.stage(6500, 20); const c = traffic.cars.findIndex((q) => q.kind === 'box' || q.kind === 'tank' || q.kind === 'logs' || q.kind === 'hopper'), car = traffic.cars[c], h = SIZE[car.kind][1], s = new Suit(); s.land = land; const q = traffic.place(car); s.pos.set(q.p[0], q.p[1] + h + cfg.comHeight + 0.3, q.p[2]);
    for (let i = 0; i < 60 * 12; i++) { traffic.move(1 / 60); if (i > 0) { const k = ride(s.pos.x, s.pos.y - cfg.comHeight - (s.onGround ? 0 : 0.3), s.pos.z); if (k) { s.pos.x += k[0]; s.pos.y += k[1]; s.pos.z += k[2]; s.free.copy(s.pos); } } s.obstacles = solids(s.pos.x, s.pos.y, s.pos.z, 90); s.step({ ...ZERO_INPUT, lx: s.onGround ? 0 : 0.4, rx: s.onGround ? 0 : -0.4 }); }
    const e = traffic.place(car); expect(Math.hypot(s.pos.x - e.p[0], s.pos.z - e.p[2])).toBeLessThan(6); expect(Math.abs(s.pos.y - cfg.comHeight - e.p[1] - h)).toBeLessThan(0.8); expect(near(s.pos.x, s.pos.z)!.d).toBeLessThan(2); traffic.free();
  });
});
