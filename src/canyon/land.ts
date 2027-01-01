// The land of the canyon: how high it is anywhere, how steep, where the river is. Pure (no scene), the same for the picture and for the flight.
// Real elevations (6 m a sample, scripts/canyon/land.py); in between a smooth surface, on steep ground broken into ledges and ribs of rock.
// Past the edge the land goes on mirrored, so it never ends. y = 0 is the river where the flight starts; x east, z south.
import { laid as gate } from './cave';
import type { Land } from '../flight/world';

export const ORIGIN = [1080, 1061] as const; // the sample at x = z = 0
const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), fl = Math.floor;
/** Same noise everywhere, -1..1. */
function hash(i: number, j: number) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; }
export function noise(x: number, z: number) {
  const i = fl(x), j = fl(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b;
}
export const random = (i: number, j: number, k: number) => (hash(i + k * 7919, j - k * 104729) + 1) / 2;

/** What land.py wrote, unpacked: heights in steps, row by row from the north-west. */
export function readHeights(b: ArrayBuffer, origin: readonly [number, number] = ORIGIN) {
  const v = new DataView(b), n = v.getUint32(0, true), cell = v.getFloat32(4, true), low = v.getFloat32(8, true), step = v.getFloat32(12, true), lo = new Uint8Array(b, 16, n * n), hi = new Uint8Array(b, 16 + n * n, n * n), q = new Int32Array(n * n);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const z = lo[k] | (hi[k] << 8), d = z & 1 ? -((z + 1) >> 1) : z >> 1; q[k] = d + (i ? q[k - 1] : 0) + (j ? q[k - n] : 0) - (i && j ? q[k - n - 1] : 0); }
  const h = new Float32Array(n * n), base = low + q[origin[1] * n + origin[0]] * step; for (let k = 0; k < h.length; k++) h[k] = low + q[k] * step - base; return { n, cell, h, base };
}

export class CanyonLand implements Land {
  readonly n: number; readonly cell: number; readonly h: Float32Array; readonly size: number;
  /** 0..255 per sample: how much rock breaks through (steep). */ private rock: Uint8Array;
  /** Set once the light picture is there: 0..255 river per sample. */ wet: Uint8Array | null = null;
  constructor(d: { n: number; cell: number; h: Float32Array }) {
    const { n, cell, h } = d; this.n = n; this.cell = cell; this.h = h; this.size = n * cell; const r = (this.rock = new Uint8Array(n * n));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, gx = h[j * n + Math.min(i + 1, n - 1)] - h[j * n + Math.max(i - 1, 0)], gz = h[Math.min(j + 1, n - 1) * n + i] - h[Math.max(j - 1, 0) * n + i]; r[k] = 255 * cl((Math.hypot(gx, gz) / (2 * cell) - 0.45) / 0.6, 0, 1); }
  }
  /** Sample index, mirrored past the edge. */
  private m(i: number) { const p = 2 * this.n; i = ((i % p) + p) % p; return i < this.n ? i : p - 1 - i; }
  /** The bare elevations, straight lines between them. Quick: for looking far. */
  raw(x: number, z: number) {
    const u = x / this.cell + ORIGIN[0], v = z / this.cell + ORIGIN[1], i = fl(u), j = fl(v), a = u - i, b = v - j, i0 = this.m(i), i1 = this.m(i + 1), j0 = this.m(j) * this.n, j1 = this.m(j + 1) * this.n, h = this.h;
    return (h[j0 + i0] * (1 - a) + h[j0 + i1] * a) * (1 - b) + (h[j1 + i0] * (1 - a) + h[j1 + i1] * a) * b;
  }
  private pick(t: Uint8Array, x: number, z: number) { return t[this.m(Math.round(z / this.cell + ORIGIN[1])) * this.n + this.m(Math.round(x / this.cell + ORIGIN[0]))]; }
  private soft(t: Uint8Array, x: number, z: number) {
    const u = x / this.cell + ORIGIN[0], v = z / this.cell + ORIGIN[1], i = fl(u), j = fl(v), a = u - i, b = v - j, i0 = this.m(i), i1 = this.m(i + 1), j0 = this.m(j) * this.n, j1 = this.m(j + 1) * this.n;
    return ((t[j0 + i0] * (1 - a) + t[j0 + i1] * a) * (1 - b) + (t[j1 + i0] * (1 - a) + t[j1 + i1] * a) * b) / 255;
  }
  /** Through the samples in curves (Catmull-Rom). */
  private smooth(x: number, z: number) {
    const u = x / this.cell + ORIGIN[0], v = z / this.cell + ORIGIN[1], i = fl(u), j = fl(v), a = u - i, b = v - j, h = this.h;
    const w0 = a * (-0.5 + a * (1 - 0.5 * a)), w1 = 1 + a * a * (-2.5 + 1.5 * a), w2 = a * (0.5 + a * (2 - 1.5 * a)), w3 = a * a * (-0.5 + 0.5 * a), i0 = this.m(i - 1), i1 = this.m(i), i2 = this.m(i + 1), i3 = this.m(i + 2);
    const row = (q: number) => { const o = this.m(q) * this.n; return h[o + i0] * w0 + h[o + i1] * w1 + h[o + i2] * w2 + h[o + i3] * w3; };
    return row(j - 1) * b * (-0.5 + b * (1 - 0.5 * b)) + row(j) * (1 + b * b * (-2.5 + 1.5 * b)) + row(j + 1) * b * (0.5 + b * (2 - 1.5 * b)) + row(j + 2) * b * b * (-0.5 + 0.5 * b);
  }
  /** m above the river at the start. What one stands on and flies into. */
  at(x: number, z: number) { const y = this.bed ? this.laid(x, z, this.bare(x, z)) : this.bare(x, z); return gate(x, z, y); }
  private bare(x: number, z: number) {
    const s = this.soft(this.rock, x, z); if (s < 0.004) return this.smooth(x, z) + (this.water(x, z) ? 0 : 0.12 * noise(x * 0.31, z * 0.31));
    const wx = noise(x * 0.085, z * 0.085) + 0.5 * noise(x * 0.23 + 9, z * 0.23), wz = noise(x * 0.085 + 40, z * 0.085 + 17) + 0.5 * noise(x * 0.23, z * 0.23 + 31);
    let y = this.smooth(x + wx * 2.6 * s, z + wz * 2.6 * s); // ribs and gullies
    const t = 5.5, q = y / t + 0.35 * noise(x * 0.03, z * 0.03 + 77), f = q - fl(q), e = f < 0.5 ? 8 * f * f * f * f : 1 - 8 * (1 - f) ** 4; y += (e - f) * t * 0.42 * s; // ledges
    return y + 0.35 * s * noise(x * 0.6, z * 0.6);
  }
  /** The railway's bed at a point near it (rail.ts): distance to the middle, height of the bed, 1 where it lies in a cutting, 2 where on a bank, 0 neither. */ bed: ((x: number, z: number) => [number, number, number] | null) | null = null;
  private laid(x: number, z: number, y: number) { const b = this.bed?.(x, z); if (!b || !b[2]) return y; return b[2] === 1 ? Math.min(y, b[1] + Math.max(0, b[0] - 4.2) * 1.5) : y < b[1] ? Math.max(y, b[1] - Math.max(0, b[0] - 3.4) * 0.72) : Math.min(y, b[1] + Math.max(0, b[0] - 4.2) * 1.5); }
  water(x: number, z: number) { return !!this.wet && this.pick(this.wet, x, z) > 128; }
  /** Is the way from a to b (points above the land) free? `step` m between looks. (`raw` knows nothing of the railway's cuttings: what it says is looked at again.) */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, step = 12) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(L / step); for (let k = 1; k < n; k++) { const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t + 0.5; if (this.raw(x, z) > y && this.at(x, z) > y) return false; } return true;
  }
}
/** Fetches and unpacks. */
export async function loadLand(url: string, unzip: (b: Uint8Array) => Uint8Array) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); let b: Uint8Array = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = unzip(b); // (a server may have unpacked it already)
  return new CanyonLand(readHeights(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer));
}
