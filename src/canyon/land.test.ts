import { readFileSync } from 'node:fs';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { describe, expect, it } from 'vitest';
import { Suit, ZERO_INPUT, type Input } from '../flight';
import { cfg, DT } from '../flight/config';
import { thumbs } from '../thumbs';
import { CanyonLand, readHeights } from './land';
import { fillCell } from './scatter';

const b = gunzipSync(new Uint8Array(readFileSync('public/canyon/height.bin.gz'))), data = readHeights(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), land = new CanyonLand(data);
const start = (x: number, z: number, up: number, heading = 0) => { const s = new Suit(); s.land = land; s.pos.set(x, land.at(x, z) + cfg.comHeight + up, z); s.heading = s.look = s.lastLook = heading; s.q.setFromAxisAngle(s.pos.clone().set(0, 1, 0), heading); return s; };
const under = (s: Suit) => land.at(s.pos.x, s.pos.z) - (s.pos.y - cfg.comHeight * s.up().y);
const fly = (s: Suit, secs: number, f: (t: number) => Partial<Input>, each?: () => void) => { for (let t = 0; t < secs; t += DT) { s.step({ ...ZERO_INPUT, ...f(t) }); each?.(); } };

describe('the canyon', () => {
  it('is the real one: 6 m a sample, 1580 m from the river to the rim, 0 at the start', () => {
    let lo = Infinity, hi = -Infinity; for (const v of data.h) { if (v < lo) lo = v; if (v > hi) hi = v; }
    expect([data.n, Math.round(data.cell), Math.round(hi - lo)]).toEqual([2048, 6, 1580]); expect(Math.abs(land.raw(0, 0))).toBeLessThan(0.01); expect(lo).toBeGreaterThan(-16);
  });
  it('has no gaps, and goes on past its edge', () => {
    let worst = 0; for (let k = 0; k < 4000; k++) { const x = (k * 137.7) % 30000 - 15000, z = (k * 991.3) % 30000 - 15000; worst = Math.max(worst, Math.abs(land.at(x, z) - land.at(x + 0.01, z))); } expect(worst).toBeLessThan(0.25);
  });
  it('lays the same stones every time, none in the air', () => {
    const c = fillCell(land, 3, -7); expect(fillCell(land, 3, -7)).toEqual(c); expect(c.stones.length + c.bushes.length).toBeGreaterThan(10); for (const s of [...c.stones, ...c.bushes]) expect(s.y).toBeLessThan(land.at(s.x, s.z));
  });
});
describe('flying in it', () => {
  const flat = (() => { for (let k = 0; ; k++) { const x = -900 + k * 17, z = -1500 - k * 5; if (Math.hypot(land.at(x + 4, z) - land.at(x - 4, z), land.at(x, z + 4) - land.at(x, z - 4)) / 8 < 0.12) return [x, z]; } })();
  it('comes down onto a slope, stands, walks with the feet on the ground, takes off', () => {
    const s = start(flat[0], flat[1], 8); fly(s, 9, () => ({ lx: 0.5, rx: -0.5 })); expect(s.mode).toBe('ground'); fly(s, 0.5, () => ({}));
    let air = 0, n = 0; const x = s.pos.x, z = s.pos.z; fly(s, 12, () => ({ ly: 0.8 }), () => { n++; if (s.mode !== 'ground') air++; expect(Math.abs(under(s))).toBeLessThan(0.05); }); expect(air / n).toBeLessThan(0.02); expect(Math.hypot(s.pos.x - x, s.pos.z - z)).toBeGreaterThan(10);
    fly(s, 0.3, () => ({})); fly(s, 0.9, () => ({ to: 1 })); fly(s, 2, () => ({})); expect(s.mode).toBe('hover'); expect(under(s)).toBeLessThan(-2);
  });
  it('is pulled up in front of rising ground', () => {
    let saved = 0, n = 0; for (let k = 0; k < 24; k++) { const s = start(-900 + k * 60, -1500, 60, k); s.mode = 'cruise'; s.vel.set(Math.sin(k) * 45, 0, Math.cos(k) * 45); let hit = false; fly(s, 6, (t) => (t < 1.5 ? { ly: 0.35, ry: 0.35 } : {}), () => { hit ||= s.crashed || s.hardLanded; }); n++; if (!hit) saved++; }
    expect(saved / n).toBeGreaterThan(0.8);
  });
  it('stops in front of a cliff or bounces off it, never goes through', () => {
    let deep = 0, crashes = 0; for (let k = 0; k < 40; k++) { const a = k * 0.157, s = start(500 + k * 40, -2500, 90, a); s.mode = 'cruise'; s.vel.set(Math.sin(a) * 80, 0, Math.cos(a) * 80); fly(s, 14, () => ({ lx: -0.8, rx: 0.8 }), () => { deep = Math.max(deep, under(s)); if (s.crashed) crashes++; }); expect(Number.isFinite(s.pos.x)).toBe(true); }
    expect([deep < 0.6, deep.toFixed(2), crashes]).toEqual([true, expect.anything(), expect.anything()]);
  });
  it('survives wild hands: never under the ground, never stuck', () => {
    let deep = 0; const modes = new Set<string>(); for (let k = 1; k <= 16; k++) {
      const s = start((k * 733) % 5000 - 2500, (k * 977) % 5000 - 2500, 40, k), h = thumbs(k), r = (i: number, t: number) => Math.sin(t * (0.3 + 0.13 * i) + k * i * 2.1) * 1.3; let still = 0, far = 0;
      fly(s, 60, (t) => h({ lx: r(1, t), ly: r(2, t), rx: r(3, t), ry: r(4, t), to: r(5, t) > 0.9 ? 1 : 0 }), () => { deep = Math.max(deep, under(s)); modes.add(s.mode); still = s.vel.length() < 0.05 ? still + DT : 0; far = Math.max(far, still); }); expect(far).toBeLessThan(12);
    }
    expect([deep < 0.6, deep.toFixed(2), [...modes].sort()]).toEqual([true, expect.anything(), expect.arrayContaining(['cruise', 'ground', 'hover'])]);
  });
});
