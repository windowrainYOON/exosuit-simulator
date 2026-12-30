import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Suit, ZERO_INPUT } from '../flight';
import { cfg, DT } from '../flight/config';
import { boxes, type Layout, type Prop } from './layout';

const props = JSON.parse(readFileSync('public/ruins/props.json', 'utf8')) as Prop[], layout = JSON.parse(readFileSync('public/ruins/layout.json', 'utf8')) as Layout, all = boxes(props, layout);
const inside = (x: number, z: number, m: number, y = 0) => all.filter((b) => Math.abs(b.x - x) < b.hx + m && Math.abs(b.z - z) < b.hz + m && b.h > y);
describe('the ruined city', () => {
  it('turns the solid parts with the things', () => {
    const p = [{ name: 'a', at: 0, v: 0, i: 0, wide: false, k: 1, r: 1, solid: [[0, 4, 0, 1, 9]] }] as Prop[], l = (t: number) => boxes(p, { names: ['a'], things: [[0, 100, 200, t, 0, 2]], rect: [0, 0, 1], nodes: [], edges: [] })[0];
    expect(l(0)).toEqual({ x: 104, z: 201, hx: 4, hz: 1, h: 18 }); expect(l(1)).toMatchObject({ x: 101, z: 196, hx: 1, hz: 4 }); expect(l(2)).toMatchObject({ x: 96, z: 199 }); expect(l(3)).toMatchObject({ x: 99, z: 204 });
  });
  it('leaves the start and the streets free', () => {
    expect(inside(0, 0, 8)).toEqual([]); const bad: string[] = []; for (const [a, b] of layout.edges) { const [p, q] = [layout.nodes[a], layout.nodes[b]], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5); for (let i = 0; i <= n; i++) { const x = p[0] + ((q[0] - p[0]) * i) / n, z = p[1] + ((q[1] - p[1]) * i) / n; if (inside(x, z, 0.5, 3).length) bad.push(`${x},${z}`); } } expect(bad).toEqual([]);
  });
  it('lets him into the cooling tower and into the hall of the core from above, and stand there', () => {
    for (const [x, z, y] of [[-285, 1150, 118], [130, 1115, 70]]) { const s = new Suit(); s.pos.set(x, y, z); for (let t = 0; t < 40 && s.mode !== 'ground'; t += DT) { s.obstacles = inside(s.pos.x, s.pos.z, 30); s.step({ ...ZERO_INPUT, lx: 0.45, rx: -0.45 }); } expect([s.mode, s.crashed, s.pos.y < cfg.comHeight + 0.3]).toEqual(['ground', false, true]); }
  });
});
