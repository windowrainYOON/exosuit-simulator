import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Suit, ZERO_INPUT } from '../flight';
import { cfg, DT } from '../flight/config';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { HillLand } from './land';
import { FROM, pick, put, SITES, solidAt, survey } from './sites';
import { boxes, type Layout, type Prop } from './layout';

const props = JSON.parse(readFileSync('public/ruins/props.json', 'utf8')) as Prop[], layout = JSON.parse(readFileSync('public/ruins/layout.json', 'utf8')) as Layout, all = boxes(props, layout);
const inside = (x: number, z: number, m: number, y = 0) => all.filter((b) => Math.abs(b.x - x) < b.hx + m && Math.abs(b.z - z) < b.hz + m && b.h > y);
const land = new HillLand(gunzipSync(new Uint8Array(readFileSync('public/ruins/height.bin.gz'))).slice().buffer as ArrayBuffer, layout.origin);
describe('the ruined city', () => {
  it('turns the solid parts with the things', () => {
    const p = [{ name: 'a', at: 0, v: 0, i: 0, wide: false, k: 1, r: 1, solid: [[0, 4, 0, 1, 9]] }] as Prop[], l = (t: number) => boxes(p, { names: ['a'], things: [[0, 100, 200, t, 0, 2, 5]], rect: [0, 0, 1], nodes: [], edges: [], core: [0, 0, 0], origin: [0, 0] })[0];
    expect(l(0)).toEqual({ x: 104, z: 201, hx: 4, hz: 1, h: 23 }); expect(l(1)).toMatchObject({ x: 101, z: 196, hx: 1, hz: 4 }); expect(l(2)).toMatchObject({ x: 96, z: 199 }); expect(l(3)).toMatchObject({ x: 99, z: 204 });
  });
  it('leaves the start and the streets free', () => {
    expect(inside(0, 0, 8)).toEqual([]); const bad: string[] = []; for (const [a, b] of layout.edges) { const [p, q] = [layout.nodes[a], layout.nodes[b]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5); for (let i = 0; i <= n; i++) { const x = p[0] + ((q[0] - p[0]) * i) / n, z = p[1] + ((q[1] - p[1]) * i) / n; if (inside(x, z, 0.5, land.at(x, z) + 3).length) bad.push(`${x},${z}`); } } expect(bad).toEqual([]);
  });
  it('lets him into the cooling tower and into the hall of the core from above, and stand there', () => {
    for (const [x, z, y] of [[-285, 1150, 118 + 24], [130, 1115, 70 + 33]]) { const s = new Suit(); s.land = land; s.pos.set(x, y, z); for (let t = 0; t < 40 && s.mode !== 'ground'; t += DT) { s.obstacles = inside(s.pos.x, s.pos.z, 30); s.step({ ...ZERO_INPUT, lx: 0.45, rx: -0.45 }); } expect([s.mode, s.crashed, s.pos.y < land.at(x, z) + cfg.comHeight + 0.3]).toEqual(['ground', false, true]); }
  });
  it('stands on the land: nothing hangs in the air or is buried, ridges all round, the river at 0', () => {
    const bad = layout.things.filter((t) => { const n = layout.names[t[0]], d = land.at(t[1], t[2]) - t[6]; return !n.startsWith('span') && props.find((p) => p.name === n)!.solid.length && n !== 'pylon' && n !== 'ship' && (d < -0.5 || d > 3); }).map((t) => `${layout.names[t[0]]} ${t[1]},${t[2]}`); expect(bad).toEqual([]);
    let top = 0; for (let x = -900; x < 900; x += 30) for (let z = -1300; z < -500; z += 30) top = Math.max(top, land.at(x, z)); expect(top).toBeGreaterThan(230); expect([land.water(0, 1950), land.at(0, 1950), land.water(0, 0), land.water(-690, 2150)]).toEqual([true, 0, false, false]);
    for (const [x, z] of [[4000, 300], [9000, -7000], [-12000, 100]]) expect(Number.isFinite(land.at(x, z))).toBe(true);
  });
  it('the bridge: one flies under it, and stands on it', () => {
    const fly = (y: number, v: number) => { const s = new Suit(); s.land = land; s.mode = 'cruise'; s.pos.set(-760, y, 1696); s.vel.set(v, 0, 0); s.heading = Math.PI / 2; for (let t = 0; t < 3; t += DT) { s.obstacles = inside(s.pos.x, s.pos.z, 40); s.water = land.water(s.pos.x, s.pos.z); s.step(ZERO_INPUT); } return s; };
    const s = fly(3, 40); expect([s.pos.x > -670, s.crashed, s.pos.y < 5]).toEqual([true, false, true]);
    const u = new Suit(); u.land = land; u.pos.set(-690, 16, 1700); for (let t = 0; t < 20 && u.mode !== 'ground'; t += DT) { u.obstacles = inside(u.pos.x, u.pos.z, 30); u.water = land.water(u.pos.x, u.pos.z); u.step({ ...ZERO_INPUT, lx: 0.45, rx: -0.45 }); } expect(u.pos.y - cfg.comHeight).toBeCloseTo(7, 0); expect(u.crashed).toBe(false);
  });
  it('the places of the survey: on free ground or a roof, open above, with room round the mark', () => {
    const bad: string[] = []; for (const q of SITES) { const on = all.filter((b) => Math.abs(b.x - q.x) < b.hx && Math.abs(b.z - q.z) < b.hz), floor = Math.max(land.at(q.x, q.z), ...on.map((b) => b.h)); if (Math.abs(floor - q.y) > 0.6) bad.push(`${q.text}: ${q.y}, floor ${floor.toFixed(2)}`); if (land.water(q.x, q.z) && !on.length) bad.push(`${q.text}: in the river`); if (all.some((b) => Math.abs(b.x - q.x) < b.hx + 3 && Math.abs(b.z - q.z) < b.hz + 3 && b.h > q.y + 0.7 && (b.y0 ?? -1e9) < q.y + 12)) bad.push(`${q.text}: no room`); }
    expect(bad).toEqual([]); expect(SITES.length).toBe(20); expect(solidAt(props).every((b, i) => b.length && Math.abs(b[0].x - SITES[i].x) < 7)).toBe(true);
  });
  it('a run asks for five others every time, all of them come up, ways about as long', () => {
    const seen = new Set<number>(); let was: number[] = [], same = 0; for (let i = 0; i < 80; i++) { const a = pick(); expect(new Set(a).size).toBe(5); if (a.filter((q) => was.includes(q)).length > 2) same++; was = a; a.forEach((q) => seen.add(q)); let L = 0, p = FROM; for (const q of a) { L += Math.hypot(SITES[q].x - p[0], SITES[q].z - p[1]); p = [SITES[q].x, SITES[q].z]; } expect(L).toBeGreaterThan(3000); expect(L).toBeLessThan(4000); }
    expect([seen.size, same]).toEqual([20, 0]); put([1, 2]); expect(survey.now).toEqual([1, 2]); put(null); expect(survey.now.length).toBe(20);
  });
});
