import { readFileSync } from 'node:fs';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Suit, ZERO_INPUT } from '../flight';
import { cfg, DT } from '../flight/config';
import { levelled, LEVELS, setLevel } from '../level';
import { stage } from '../missions';
import { courseOf, medal, Run } from '../race';
import { Cave, den, inward, MOUTH, outward, over, readCave, ROOMS } from './cave';
import { COMB, DESK, PLACES } from './comb';
import { CanyonLand, readHeights } from './land';

const unzip = (f: string) => gunzipSync(new Uint8Array(readFileSync(f))), zip = unzip('public/canyon/height.bin.gz'), land = new CanyonLand(readHeights(zip.slice().buffer as ArrayBuffer));
const cave = new Cave(readCave(unzip('public/canyon/cave.bin.gz')).walk);
const put = (u: number, v: number, a = 0) => { const s = new Suit(), [x, z] = outward(u, v); s.land = { at: (p, q) => (s.indoors && over(p, q) ? MOUTH.y : land.at(p, q)) }; s.hollow = cave; stage(s, { mode: 'ground', y: MOUTH.y + (u > 4 ? 0 : 0.09) }, x, z, MOUTH.a + a); if (u > 4) s.indoors = true; return s; };
/** Runs along a way on foot: the stick towards a point a little ahead. */
function follow(s: Suit, way: [number, number][], each: () => boolean, pace = 1, max = 120) {
  let k = 0, n = 0; while (n++ < max / DT) { const [u, v] = inward(s.pos.x, s.pos.z); while (k < way.length - 1 && Math.hypot(way[k][0] - u, way[k][1] - v) < 1.3) k++; if (k === way.length - 1 && Math.hypot(way[k][0] - u, way[k][1] - v) < 0.8) return true;
    const [x, z] = outward(...way[k]), a = Math.atan2(x - s.pos.x, z - s.pos.z) - s.look, last = Math.hypot(way[way.length - 1][0] - u, way[way.length - 1][1] - v) < 3; s.step({ ...ZERO_INPUT, lx: -Math.sin(a) * (last ? 0.85 : pace), ly: Math.cos(a) * (last ? 0.85 : pace) }); if (each()) return true; } return false;
}
describe('the cave base', () => {
  beforeAll(() => { den.now = cave; }); afterAll(() => { den.now = null; setLevel('normal'); });
  it('its floor meets the land, and there is rock over every room', () => { expect(Math.abs(land.raw(MOUTH.x, MOUTH.z) - MOUTH.y)).toBeLessThan(0.2); for (const r of ROOMS) for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const [x, z] = outward(r.at[0] + a * r.half[0], r.at[1] + b * r.half[1]); expect([r.id, land.at(x, z) > MOUTH.y + 14]).toEqual([r.id, true]); } });
  it('rooms are 3 to 11 m high, every record and the desk can be walked to', () => {
    for (const r of ROOMS) { const h: number[] = []; for (let a = -0.6; a <= 0.6; a += 0.1) for (let b = -0.6; b <= 0.6; b += 0.1) { const q = cave.roof(r.at[0] + a * r.half[0], r.at[1] + b * r.half[1]); if (q > 0.5) h.push(q); } expect([r.id, Math.max(...h) >= 3 && Math.max(...h) <= 11.3]).toEqual([r.id, true]); }
    const bad: string[] = []; for (const p of [...PLACES.map((q) => q.at), DESK]) { const w = cave.route([-6, 0], p); if (!w || Math.hypot(w[w.length - 2][0] - p[0], w[w.length - 2][1] - p[1]) > 1.6) bad.push(`${p} ${w && w[w.length - 2]}`); } expect(bad).toEqual([]);
  });
  it('he walks in and out, and cannot take off or fly in', () => {
    const s = put(-8, 0); expect(follow(s, [[-8, 0], [20, 3], [44, 1]], () => s.indoors && inward(s.pos.x, s.pos.z)[0] > 40)).toBe(true); expect([s.indoors, s.mode, Math.abs(s.pos.y - MOUTH.y - cfg.comHeight) < 0.02]).toEqual([true, 'ground', true]);
    let told = false; for (let i = 0; i < 120; i++) { s.step({ ...ZERO_INPUT, to: 1 }); told ||= s.lowRoof; } expect([told, s.mode]).toEqual([true, 'ground']); for (let i = 0; i < 60; i++) s.step(ZERO_INPUT);
    expect(follow(s, [[44, 1], [20, 3], [-6, 0]], () => false)).toBe(true); expect([s.indoors, s.mode]).toEqual([false, 'ground']);
    for (const v of [8, 60]) { const f = put(-30, 0); f.mode = 'hover'; f.onGround = false; f.pos.y += 3; f.vel.set(Math.sin(MOUTH.a) * v, 0, Math.cos(MOUTH.a) * v); for (let i = 0; i < 400; i++) { f.step(ZERO_INPUT); expect(inward(f.pos.x, f.pos.z)[0]).toBeLessThan(1.8); } expect(f.indoors).toBe(false); }
  });
  it('a stone on the cliff above is no wall down here', () => {
    const s = put(61, -34), [x, z] = outward(61, -39); s.obstacles = [{ x, z, hx: 2, hz: 2, h: 60 }]; expect(follow(s, cave.route([61, -34], [61, -41.3])!, () => false, 1, 8)).toBe(true);
  });
  it('no wall lets him through, whatever the sticks do', () => {
    let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [u, v] of [[62, 10], [66, 53], [110, 9], [101, -27], [106, 44], [31, -12.4], [30, 39.5], [61, -34]] as [number, number][]) { const w = cave.route([44, 1], [u, v])!, s = put(...w[w.length - 2]); let lx = 0, ly = 1; for (let i = 0; i < 60 * 60; i++) { if (i % 50 === 0) { const a = rnd() * 6.28; lx = Math.cos(a); ly = Math.sin(a); } s.step({ ...ZERO_INPUT, lx, ly, to: i % 400 < 6 ? 1 : 0 }); if (!s.indoors) break; const [a, b] = inward(s.pos.x, s.pos.z); expect([u, v, cave.way(a, b) > 0.15, s.pos.y - MOUTH.y < 4]).toEqual([u, v, true, true]); } }
  });
  for (const l of LEVELS) it(`${l}: the search from the landing ground and back`, () => {
    setLevel(l); const all: string[] = []; for (let k = 0; k < 3; k++) {
      const c = levelled(courseOf('cave')!), s = put(-12, 0), r = new Run(c, s), j = r.comb!; let guard = 0;
      while (!r.done && guard++ < 12) { const here = inward(s.pos.x, s.pos.z), g = r.gate, to: [number, number] = g < COMB.n ? j.left.map((q) => [Math.hypot(q.at[0] - here[0], q.at[1] - here[1]), q.at] as const).sort((a, b) => a[0] - b[0])[0][1] : g === COMB.n ? DESK : [-14, 0]; const w = cave.route(here, to)!; follow(s, w, () => { r.tick(); return r.gate !== g; }); for (let i = 0; i < 1500 && r.gate === g; i++) { s.step(ZERO_INPUT); r.tick(); } }
      all.push(`${r.t.toFixed(0)}:${r.done ? medal(c, r.t) : `stuck ${r.gate} ${inward(s.pos.x, s.pos.z).map((q) => q.toFixed(1))} ${j.left.map((q) => q.at)}`}`);
    } expect(all.every((q) => /:[012]$/.test(q)), all.join(' ')).toBe(true);
  });
});
