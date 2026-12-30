// Meshes tiles and sweeps shadow maps off the main thread.
import { TILE } from './constants';
import type { Solid } from '../camwall';
import { readTile, type Piece, type TileData } from './data';
import { asPiece, buildingMesh, edgeDistance, inside, tileKey, tileOf } from './mesh';
import { shadeMap } from './shade';
import type { Source } from './source';
import { buildStreets, cars, lamps, junctions, lineStreet, mappedStreets, measure, parkTrees, roadMesh, streetTrees, things, type Near, type Street } from './streets';

export interface InitMsg {
  type: 'init';
  /** x, z, half sizes x and z, height (m) per box; the first `mapped` belong to pieces that come with the tiles. */
  boxes: Float32Array; mapped: number;
  /** Where the tiles are, and which there are (x, z pairs). */
  url: string; list: Int16Array;
  nodeX: Float32Array; nodeZ: Float32Array; edges: Uint32Array;
  /** Ground classes, one byte per cell: bit 0 park, bit 1 water. */
  mask: Uint8Array; mw: number; mh: number; rect: [number, number, number, number];
}
export interface TileMsg { type: 'tile'; tx: number; tz: number; cars: boolean; /** All the roof equipment. */ rich: boolean }
export interface ShadeMsg { type: 'shade'; cx: number; cz: number; cell: number; n: number; sun: [number, number, number] }

const tiles = new Map<number, Source[]>(), bare = new Map<number, Source[]>(), mappedTiles = new Set<number>(), cells = new Map<number, Source[]>();
let streets = new Map<number, Street[]>(), m: InitMsg;
const cellOf = (v: number) => Math.floor(v / 32);
const near: Near = {
  inside(x, z, g) {
    for (const b of cells.get(tileKey(cellOf(x), cellOf(z))) ?? []) if (Math.abs(x - b.x) < b.hx + g && Math.abs(z - b.z) < b.hz + g) return true;
    return false;
  },
};
/** Does a building higher than y stand over (x, z)? */
const covered = (x: number, z: number, y: number) => (cells.get(tileKey(cellOf(x), cellOf(z))) ?? []).some((b) => b.h > y && Math.abs(x - b.x) < b.hx + 0.5 && Math.abs(z - b.z) < b.hz + 0.5);
const maskAt = (x: number, z: number) => {
  const i = Math.floor(((x - m.rect[0]) / m.rect[2]) * m.mw), j = Math.floor(((z - m.rect[1]) / m.rect[3]) * m.mh);
  return i < 0 || j < 0 || i >= m.mw || j >= m.mh ? 0 : m.mask[j * m.mw + i];
};
const push = <T,>(map: Map<number, T[]>, k: number, v: T) => { const l = map.get(k); if (l) l.push(v); else map.set(k, [v]); };

/** What the camera keeps out of: the outline up to the top of the parapet. */
function prism(p: Piece): Solid {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0, r = p.rings[0]; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
  return { x0, x1, z0, z1, y0: p.min ? p.min - 0.4 : -1, y1: p.top + (p.roof ? 0 : 1.1), rings: p.rings };
}

/** A strip on the ground around every building, for the dark at the foot of its walls: x, share of the way out (0 at the wall), z. Three corners each. */
function skirts(list: Piece[]) {
  const out: number[] = [];
  for (const p of list) {
    if (p.min > 0.5) continue; const r = p.rings[0], n = r.length / 2, w = Math.min(2.4, 0.9 + p.top * 0.05); if (n < 3) continue;
    let area = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += r[i * 2] * r[j * 2 + 1] - r[j * 2] * r[i * 2 + 1]; }
    const s = area > 0 ? 1 : -1, N = Array.from({ length: n }, (_, i) => { const j = (i + 1) % n, x = r[j * 2] - r[i * 2], z = r[j * 2 + 1] - r[i * 2 + 1], l = Math.hypot(x, z) || 1; return [(z / l) * s * w, (-x / l) * s * w]; });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[i * 2], az = r[i * 2 + 1], bx = r[j * 2], bz = r[j * 2 + 1], [nx, nz] = N[i], [mx, mz] = N[j];
      if (Math.hypot(bx - ax, bz - az) > 0.3) out.push(ax, 0, az, bx, 0, bz, bx + nx, 1, bz + nz, ax, 0, az, bx + nx, 1, bz + nz, ax + nx, 1, az + nz);
      if ((nx * mz - nz * mx) * s > 0.05) out.push(bx, 0, bz, bx + nx, 1, bz + nz, bx + mx, 1, bz + mz); // round an outer corner
    }
  }
  return Float32Array.from(out);
}

/** Buildings within r of (x, z) (a square), by tile. */
function* around(x: number, z: number, r: number) {
  for (let i = tileOf(x - r) - 1; i <= tileOf(x + r) + 1; i++) for (let j = tileOf(z - r) - 1; j <= tileOf(z + r) + 1; j++) yield* tiles.get(tileKey(i, j)) ?? [];
}
const buffers = (o: object, out: ArrayBuffer[] = []) => { for (const v of Object.values(o)) { if (ArrayBuffer.isView(v)) out.push(v.buffer as ArrayBuffer); else if (v && typeof v === 'object') buffers(v, out); } return out; };

async function run(data: InitMsg | TileMsg | ShadeMsg) {
  const post = (r: object) => (self as unknown as Worker).postMessage(r, buffers(r));
  if (data.type === 'init') {
    m = data;
    const d = m.boxes;
    for (let i = 0; i < d.length; i += 5) {
      const b: Source = { x: d[i], z: d[i + 1], hx: d[i + 2], hz: d[i + 3], h: d[i + 4] }, k = tileKey(tileOf(b.x), tileOf(b.z));
      push(tiles, k, b); if (i >= m.mapped * 5) push(bare, k, b);
      for (let p = cellOf(b.x - b.hx); p <= cellOf(b.x + b.hx); p++) for (let q = cellOf(b.z - b.hz); q <= cellOf(b.z + b.hz); q++) push(cells, tileKey(p, q), b);
    }
    for (let i = 0; i < m.list.length; i += 2) mappedTiles.add(tileKey(m.list[i], m.list[i + 1]));
    const all = buildStreets({ x: m.nodeX, z: m.nodeZ, edges: m.edges });
    for (const s of all) measure(s, near);
    junctions(all, m.nodeX.length);
    streets = new Map();
    for (const s of all) { const k = (s.p.length >> 2) * 2; const t = tileKey(tileOf(s.p[k]), tileOf(s.p[k + 1])); if (!mappedTiles.has(t)) push(streets, t, s); }
    post({ type: 'ready' });
  } else if (data.type === 'tile') {
    const { tx, tz } = data, k = tileKey(tx, tz), cx = (tx + 0.5) * TILE, cz = (tz + 0.5) * TILE;
    let t: TileData | null = null;
    if (mappedTiles.has(k)) {
      try { const r = await fetch(`${m.url}t/${tx}_${tz}.bin`); if (!r.ok) throw new Error(String(r.status)); t = readTile(await r.arrayBuffer(), cx, cz); }
      catch { post({ type: 'failed', tx, tz }); return; } // the far boxes stay; asked for again later
    }
    const st = t ? t.lines.map(lineStreet) : streets.get(k) ?? [];
    // park trees keep off the roads of this tile and its neighbours
    const close: Street[] = [];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) close.push(...(streets.get(tileKey(tx + i, tz + j)) ?? []));
    const onRoad = (x: number, z: number) => (t ? t.roads.some((r) => inside(x, z, r) || edgeDistance(x, z, r) < 2.2) : false) || close.some((s) => {
      for (let i = 0; i + 3 < s.p.length; i += 2) {
        const ax = s.p[i], az = s.p[i + 1], ex = s.p[i + 2] - ax, ez = s.p[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1)));
        if (Math.hypot(x - ax - ex * t, z - az - ez * t) < s.half + 2.2) return true;
      }
      return false;
    });
    const water = (x: number, z: number) => (maskAt(x, z) & 2) > 0, park = (x: number, z: number) => (maskAt(x, z) & 3) === 1;
    const green = [0, 1, 2, 3, 4].some((i) => [0, 1, 2, 3, 4].some((j) => park(cx + (i - 2) * TILE * 0.24, cz + (j - 2) * TILE * 0.24)));
    const wood = Float32Array.from([...streetTrees(st, near, (x, z) => water(x, z) || (t ? t.roads.some((r) => inside(x, z, r)) : false)), ...(green ? parkTrees(tx, tz, park, near, onRoad) : [])]), posts = Float32Array.from(lamps(st));
    const clear = (l: Float32Array, x: number, z: number, r: number) => { for (let i = 0; i < l.length; i += 4) if (Math.abs(l[i] - x) < r && Math.abs(l[i + 1] - z) < r) return false; return true; };
    const stuff = data.cars ? things(st, (x, z) => clear(wood, x, z, 0.8) && clear(posts, x, z, 0.8) && !near.inside(x, z, 0.4) && !water(x, z) && !(t && t.roads.some((r) => inside(x, z, r)))) : [];
    post({
      type: 'tile', tx, tz, mapped: !!t, buildings: buildingMesh([...(t ? t.pieces : []), ...(bare.get(k) ?? []).map(asPiece)], covered, data.rich), roads: t ? mappedStreets(t, cx, cz) : roadMesh(st),
      trees: wood, cars: Float32Array.from(data.cars ? cars(st, stuff) : []), lamps: posts, things: Float32Array.from(stuff, (v, i) => (i % 4 === 3 && !t ? v + 8 : v)), walks: t ? t.walks.map((w) => w.map((r) => r.slice())) : [],
      skirt: skirts([...(t ? t.pieces : []), ...(bare.get(k) ?? []).map(asPiece)]),
      walls: t ? t.pieces.map(prism) : [], ways: data.cars ? st.map((s) => ({ half: s.half, cutA: s.cutA, cutB: s.cutB, p: Float32Array.from(s.p) })) : [],
    });
  } else {
    post({ type: 'shade', cx: data.cx, cz: data.cz, cell: data.cell, data: shadeMap(around(data.cx, data.cz, (data.n * data.cell) / 2 + 200), data.cx, data.cz, data.cell, data.n, data.sun), sun: data.sun });
  }
}
self.onmessage = ({ data }: MessageEvent<InitMsg | TileMsg | ShadeMsg>) => {
  run(data).catch((e) => {
    if (data.type === 'tile') { console.error('city tile', data.tx, data.tz, e); (self as unknown as Worker).postMessage({ type: 'failed', tx: data.tx, tz: data.tz }); }
    else setTimeout(() => { throw e; }); // to the page's onerror
  });
};
