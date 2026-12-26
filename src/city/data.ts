// Reads the packed map (scripts/nyc/compile.py): every building piece of Manhattan with its facts and collision boxes, and the
// 256 m tiles with exact outlines and streets.
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { TILE, tileSlot } from './constants';
import type { Facts, Finish, Source } from './source';

const u16 = (b: Uint8Array, o: number, n: number) => new Uint16Array(b.buffer, b.byteOffset + o, n);
const i16 = (b: Uint8Array, o: number, n: number) => new Int16Array(b.buffer, b.byteOffset + o, n);
const unzip = (buf: ArrayBuffer) => { const b = new Uint8Array(buf); return b[0] === 31 && b[1] === 139 ? gunzipSync(b) : b; }; // (a server may have unpacked it already)

/** Collision boxes of the whole map. Boxes of one building piece share their `facts`; the other boroughs have none. */
export function readCity(buf: ArrayBuffer): Source[] {
  const b = unzip(buf), d = new DataView(b.buffer, b.byteOffset), P = d.getUint32(4, true), B = d.getUint32(8, true), R = d.getUint32(12, true);
  let o = 16;
  const next = (n: number) => { const at = o; o += n * 2; return at; };
  const seed = u16(b, next(P), P), paint = u16(b, next(P), P), x = i16(b, next(B), B), z = i16(b, next(B), B), w = u16(b, next(B), B), l = u16(b, next(B), B), h = u16(b, next(B), B);
  const rest = i16(b, next(R * 5), R * 5), code = b.subarray(o, o + P), st = b.subarray(o + P, o + 2 * P), layer = b.subarray(o + 2 * P, o + 3 * P), count = b.subarray(o + 3 * P, o + 4 * P);
  const out: Source[] = [];
  for (let p = 0, k = 0; p < P; p++) {
    const facts: Facts = { cat: code[p] & 7, old: (code[p] & 8) > 0, storeys: st[p], layer: layer[p], seed: seed[p], paint: paint[p] };
    facts.tile = tileSlot(Math.floor((x[k] / 2 + w[k] / 4) / TILE), Math.floor((z[k] / 2 + l[k] / 4) / TILE)); // that of its first box, as in compile.py
    for (let i = 0; i < count[p]; i++, k++) out.push({ x: x[k] / 2 + w[k] / 4, z: z[k] / 2 + l[k] / 4, hx: w[k] / 4, hz: l[k] / 4, h: h[k] / 10, facts });
  }
  for (let i = 0; i < R; i++) out.push({ x: rest[i] / 2, z: rest[R + i] / 2, hx: rest[2 * R + i] / 2, hz: rest[3 * R + i] / 2, h: rest[4 * R + i] / 2 });
  return out;
}

export interface Piece { facts: Facts; rings: Float32Array[]; top: number; min: number; roof: number; roofH: number; /** Downhill bearing (deg), -1 unknown. */ dir: number; /** Of a bare box, already worked out. */ finish?: Finish }
export interface Line { half: number; cutA: number; cutB: number; p: number[] }
export interface TileData { pieces: Piece[]; roads: Float32Array[][]; walks: Float32Array[][]; lines: Line[] }
/** One tile; coordinates in metres of the map. Rings: the outline counter-clockwise in (x, z), then holes clockwise. */
export function readTile(buf: ArrayBuffer, cx: number, cz: number): TileData {
  const b = unzip(buf), d = new DataView(b.buffer, b.byteOffset);
  const nP = d.getUint16(4, true), nR = d.getUint16(6, true), nW = d.getUint16(8, true), nL = d.getUint16(10, true), hd = d.getUint32(12, true), n = d.getUint32(16, true);
  let o = 20, at = 20 + hd + ((4 - (hd % 4)) % 4), k = 0, px = 0, pz = 0;
  const sx = i16(b, at, n), sz = i16(b, at + n * 2, n);
  const points = (m: number) => { const r = new Float32Array(m * 2); for (let i = 0; i < m; i++, k++) { px = ((px + sx[k]) << 16) >> 16; pz = ((pz + sz[k]) << 16) >> 16; r[i * 2] = cx + px / 50; r[i * 2 + 1] = cz + pz / 50; } return r; };
  const rings = () => { const c = b[o++], ns: number[] = []; for (let i = 0; i < c; i++, o += 2) ns.push(d.getUint16(o, true)); return ns.map(points); };
  const pieces: Piece[] = [], roads: Float32Array[][] = [], walks: Float32Array[][] = [], lines: Line[] = [];
  for (let i = 0; i < nP; i++) {
    const c = b[o], facts: Facts = { cat: c & 7, old: (c & 8) > 0, storeys: b[o + 1], seed: d.getUint16(o + 2, true), paint: d.getUint16(o + 4, true), layer: b[o + 6] }, dir = b[o + 14];
    const p = { facts, roof: b[o + 7], top: d.getUint16(o + 8, true) / 10, min: d.getUint16(o + 10, true) / 10, roofH: d.getUint16(o + 12, true) / 10, dir: dir === 255 ? -1 : dir * 1.5 };
    o += 15; pieces.push({ ...p, rings: rings() });
  }
  for (let i = 0; i < nR; i++) roads.push(rings());
  for (let i = 0; i < nW; i++) walks.push(rings());
  for (let i = 0; i < nL; i++) { const half = d.getUint16(o, true) / 100, cutA = d.getUint16(o + 2, true) / 100, cutB = d.getUint16(o + 4, true) / 100, m = b[o + 6]; o += 7; lines.push({ half, cutA, cutB, p: [...points(m)] }); }
  return { pieces, roads, walks, lines };
}
