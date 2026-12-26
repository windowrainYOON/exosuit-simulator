import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TILE, tileSlot } from './constants';
import { readCity, readTile, type Piece } from './data';
import { asPiece, buildingMesh, edgeDistance, inside } from './mesh';
import type { Source } from './source';
import { mappedStreets } from './streets';

const dir = new URL('../../public/', import.meta.url).pathname;
const buf = (f: string) => { const b = readFileSync(dir + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
const city = readCity(buf('city/nyc.bin')), list = JSON.parse(readFileSync(`${dir}city/tiles.json`, 'utf8')) as [number, number][];
const tile = ([x, z]: [number, number]) => readTile(buf(`city/t/${x}_${z}.bin`), (x + 0.5) * TILE, (z + 0.5) * TILE);
const bySlot = new Map<number, Source[]>();
for (const b of city) if (b.facts) { const l = bySlot.get(b.facts.tile!); if (l) l.push(b); else bySlot.set(b.facts.tile!, [b]); }
const some = [[0, 3], [-1, 5], [0, 7], [-3, 9], [1, 32], [2, 30], [3, -20], [-4, 14]] as [number, number][]; // Midtown, the Village, downtown, Harlem

/** Old and new boxes in a 32 m grid: is a point inside one? */
function grid(boxes: Source[]) {
  const m = new Map<number, Source[]>(), c = (v: number) => Math.floor(v / 32), key = (i: number, j: number) => (i + 1000) * 4000 + j + 1000;
  for (const b of boxes) for (let i = c(b.x - b.hx); i <= c(b.x + b.hx); i++) for (let j = c(b.z - b.hz); j <= c(b.z + b.hz); j++) { const k = key(i, j), l = m.get(k); if (l) l.push(b); else m.set(k, [b]); }
  return (x: number, z: number, g = 0) => (m.get(key(c(x), c(z))) ?? []).some((b) => Math.abs(x - b.x) < b.hx + g && Math.abs(z - b.z) < b.hz + g);
}

describe('packed city', () => {
  it('has every tile, small enough to fetch on the way', () => {
    let total = 0;
    for (const [x, z] of list) { const f = `${dir}city/t/${x}_${z}.bin`; expect(existsSync(f)).toBe(true); const s = statSync(f).size; expect(s).toBeLessThan(20000); total += s; }
    expect(readdirSync(`${dir}city/t`).length).toBe(list.length);
    expect(total).toBeLessThan(5e6);
  });
  it('gives each drawn piece its boxes, in the same tile', () => {
    let pieces = 0;
    for (const t of list) {
      const d = tile(t), facts = new Set((bySlot.get(tileSlot(...t)) ?? []).map((b) => b.facts));
      expect(d.pieces.length).toBe(facts.size); pieces += d.pieces.length;
    }
    expect(pieces).toBe(new Set(city.map((b) => b.facts).filter(Boolean)).size);
  });
  it('can be touched where it is drawn, and nowhere else', () => {
    let on = 0, miss = 0, off = 0, ghost = 0;
    const near = grid(city);
    for (const t of some) {
      const d = tile(t);
      for (const p of d.pieces) { // points 1.5 m inside the outline
        const r = p.rings[0]; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
        for (let x = x0 + 1; x < x1; x += 4) for (let z = z0 + 1; z < z1; z += 4) if (inside(x, z, p.rings) && edgeDistance(x, z, p.rings) > 1.5) { on++; if (!near(x, z)) miss++; }
      }
      for (const w of d.roads) for (let i = 0; i < w[0].length; i += 2) { off++; if (near(w[0][i], w[0][i + 1])) ghost++; } // kerbs: free of walls
    }
    expect(on).toBeGreaterThan(5000);
    console.log(`points inside outlines without a box: ${miss} of ${on}; kerb points inside a box: ${ghost} of ${off}`);
    expect(miss / on).toBeLessThan(0.005);
    expect(ghost / off).toBeLessThan(0.03);
  });
  it('lies in the frame of the road graph: streets as free of buildings as with the old boxes', () => {
    const d = new Int16Array(buf('maps/manhattan.bin')), old: Source[] = [];
    for (let i = 0; i < d.length; i += 5) old.push({ x: d[i] / 2, z: d[i + 1] / 2, hx: d[i + 2] / 2, hz: d[i + 3] / 2, h: d[i + 4] / 2 });
    const rb = buf('maps/manhattan-roads.bin'), n = new Uint32Array(rb, 0, 1)[0], nd = new Int16Array(rb, 4, n * 2), a = grid(old), b = grid(city);
    let was = 0, is = 0;
    for (let i = 0; i < n; i++) { if (a(nd[i * 2] / 2, nd[i * 2 + 1] / 2, 1)) was++; if (b(nd[i * 2] / 2, nd[i * 2 + 1] / 2, 1)) is++; }
    console.log(`road nodes in or within 1 m of a building: ${was} of ${n} before, ${is} now`);
    expect(is).toBeLessThanOrEqual(was);
  });
});

describe('meshes', () => {
  const cube: Piece = asPiece({ x: 5, z: -7, hx: 10, hz: 8, h: 24 });
  it('close every wall, face outwards and keep to the outline', () => {
    const m = buildingMesh([cube], () => false), c = [5, 12, -7];
    for (let i = 0; i < m.index.length; i += 3) {
      const [a, b, d] = [m.index[i], m.index[i + 1], m.index[i + 2]], P = (k: number) => [m.position[k * 3], m.position[k * 3 + 1], m.position[k * 3 + 2]];
      const u = P(b).map((v, k) => v - P(a)[k]), w = P(d).map((v, k) => v - P(a)[k]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      expect(n[0] * m.normal[a * 4] + n[1] * m.normal[a * 4 + 1] + n[2] * m.normal[a * 4 + 2]).toBeGreaterThan(0); // wound as its normal says
      if (m.code[a * 4 + 2] === 0) expect((P(a)[0] - c[0]) * m.normal[a * 4] + (P(a)[2] - c[2]) * m.normal[a * 4 + 2]).toBeGreaterThan(0);
    }
  });
  it('draw no piece far outside its boxes, at any height', () => {
    for (const t of some) {
      const m = buildingMesh(tile(t).pieces, () => false), top = Math.max(...(bySlot.get(tileSlot(...t)) ?? []).map((b) => b.h));
      for (let i = 1; i < m.position.length; i += 3) { expect(Number.isFinite(m.position[i])).toBe(true); if (m.position[i] > top + 70) throw new Error(`height ${m.position[i]} over ${top}`); }
      expect(m.index.reduce((a, b) => Math.max(a, b), 0)).toBeLessThan(m.position.length / 3);
    }
  });
  it('lay streets flat, facing up', () => {
    for (const t of some) {
      const m = mappedStreets(tile(t), (t[0] + 0.5) * TILE, (t[1] + 0.5) * TILE), p = m.position; let down = 0;
      for (let i = 0; i < m.index.length; i += 3) { const [a, b, c] = [m.index[i] * 3, m.index[i + 1] * 3, m.index[i + 2] * 3]; if ((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]) < -1e-2) down++; }
      expect(down / (m.index.length / 3)).toBeLessThan(0.01);
    }
  });
});
