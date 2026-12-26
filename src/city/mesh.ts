// Building mesher: exact outlines with their facts (or bare boxes) -> walls with a window grid, parapet, cornice, roofs, roof
// equipment. After buildingMesh() of Procedural New York (MIT, see THIRD_PARTY_NOTICES.md): same wall layout, roofs, equipment
// and vertex data; changed to indexed, packed vertices; stone cornices and wooden water tanks added; no balconies.
import earcut from 'three/src/extras/lib/earcut.js';
import { CAT, KIND, TILE, WALL } from './constants';
import type { Piece } from './data';
import { bays, dice, finishOf, floorHeight, jitter, lin, type Finish, type Source } from './source';

/** Packed vertices: 40 bytes each. */
export interface BuildingMesh {
  position: Float32Array; normal: Int8Array; color: Uint8Array;
  /** Column coordinate (whole = bay edge) and height above the ground (m). */
  uv: Float32Array;
  /** Building height (dm), floor height (cm), bay width (cm, 0 = no windows), seed. */
  dims: Uint16Array;
  /** Category + 8 * old, layer, kind, unused. */
  code: Uint8Array;
  index: Uint32Array;
}
type V3 = [number, number, number];

const grow = <T extends { length: number }>(a: T, need: number): T => {
  if (need <= a.length) return a;
  const b = new (a.constructor as new (n: number) => T & { set(a: T): void })(Math.max(a.length * 2, need)); b.set(a); return b;
};
class Out {
  n = 0; ni = 0;
  position = new Float32Array(3 << 14); normal = new Int8Array(4 << 14); color = new Uint8Array(4 << 14); uv = new Float32Array(2 << 14);
  dims = new Uint16Array(4 << 14); code = new Uint8Array(4 << 14); index = new Uint32Array(6 << 13);
  // of the building being written
  top = 0; fh = 3; f!: Finish;
  room(v: number, i: number) {
    const m = this.n + v;
    if (m * 3 > this.position.length) {
      this.position = grow(this.position, m * 3); this.normal = grow(this.normal, m * 4); this.color = grow(this.color, m * 4);
      this.uv = grow(this.uv, m * 2); this.dims = grow(this.dims, m * 4); this.code = grow(this.code, m * 4);
    }
    this.index = grow(this.index, this.ni + i);
  }
  vtx(x: number, y: number, z: number, n: V3, c: V3, u: number, kind: number, layer: number, bay: number) {
    const k = this.n++, a = k * 4, f = this.f;
    this.position[k * 3] = x; this.position[k * 3 + 1] = y; this.position[k * 3 + 2] = z;
    this.normal[a] = n[0] * 127; this.normal[a + 1] = n[1] * 127; this.normal[a + 2] = n[2] * 127;
    this.color[a] = enc(c[0]); this.color[a + 1] = enc(c[1]); this.color[a + 2] = enc(c[2]); this.color[a + 3] = 255;
    this.uv[k * 2] = u; this.uv[k * 2 + 1] = y;
    this.dims[a] = Math.min(65535, Math.round(this.top * 10)); this.dims[a + 1] = Math.round(this.fh * 100); this.dims[a + 2] = Math.round(bay * 100); this.dims[a + 3] = f.seed;
    this.code[a] = f.cat + (f.old ? 8 : 0); this.code[a + 1] = layer; this.code[a + 2] = kind;
    return k;
  }
  /** Corners as seen from the front: bottom left, bottom right, top right, top left. */
  quad(p: V3, q: V3, r: V3, s: V3, n: V3, c: V3, kind: number, layer: number, u0 = 0, u1 = 0, bay = 0) {
    this.room(4, 6);
    const k = this.vtx(p[0], p[1], p[2], n, c, u0, kind, layer, bay);
    this.vtx(q[0], q[1], q[2], n, c, u1, kind, layer, bay); this.vtx(r[0], r[1], r[2], n, c, u1, kind, layer, bay); this.vtx(s[0], s[1], s[2], n, c, u0, kind, layer, bay);
    this.index.set([k, k + 1, k + 2, k, k + 2, k + 3], this.ni); this.ni += 6;
  }
  /** A sloping or flat triangle that faces up. */
  tri(p: V3, q: V3, r: V3, c: V3, kind: number, layer: number) {
    let n: V3 = [(q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1]), (q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2]), (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])];
    const l = Math.hypot(...n); if (l < 1e-5) return;
    if (n[1] < 0) { [q, r] = [r, q]; n = [-n[0], -n[1], -n[2]]; }
    n = [n[0] / l, n[1] / l, n[2] / l];
    this.room(3, 3);
    const k = this.vtx(p[0], p[1], p[2], n, c, 0, kind, layer, 0); this.vtx(q[0], q[1], q[2], n, c, 0, kind, layer, 0); this.vtx(r[0], r[1], r[2], n, c, 0, kind, layer, 0);
    this.index.set([k, k + 1, k + 2], this.ni); this.ni += 3;
  }
  /** An upright box on y0 turned to (dx, dz), without a floor. */
  box(x: number, z: number, y0: number, y1: number, hx: number, hz: number, dx: number, dz: number, c: V3, layer: number) {
    const P = (a: number, b: number, y: number): V3 => [x + dx * hx * a - dz * hz * b, y, z + dz * hx * a + dx * hz * b], S = KIND.SOLID;
    this.quad(P(-1, 1, y1), P(1, 1, y1), P(1, -1, y1), P(-1, -1, y1), [0, 1, 0], c, S, layer);
    this.quad(P(-1, 1, y0), P(1, 1, y0), P(1, 1, y1), P(-1, 1, y1), [-dz, 0, dx], c, S, layer);
    this.quad(P(1, -1, y0), P(-1, -1, y0), P(-1, -1, y1), P(1, -1, y1), [dz, 0, -dx], c, S, layer);
    this.quad(P(1, 1, y0), P(1, -1, y0), P(1, -1, y1), P(1, 1, y1), [dx, 0, dz], c, S, layer);
    this.quad(P(-1, -1, y0), P(-1, 1, y0), P(-1, 1, y1), P(-1, -1, y1), [-dx, 0, -dz], c, S, layer);
  }
  done(): BuildingMesh {
    const { n, ni } = this;
    return { position: this.position.slice(0, n * 3), normal: this.normal.slice(0, n * 4), color: this.color.slice(0, n * 4), uv: this.uv.slice(0, n * 2),
      dims: this.dims.slice(0, n * 4), code: this.code.slice(0, n * 4), index: this.index.slice(0, ni) };
  }
}
// Vertex colours are stored as the square root (more steps in the dark, where walls are).
const enc = (c: number) => Math.round(Math.sqrt(Math.min(1, Math.max(0, c))) * 255);

const GREY: V3 = [lin(0.7), lin(0.71), lin(0.71)], DUCT: V3 = [lin(0.56), lin(0.57), lin(0.58)], TANK: V3 = [lin(0.44), lin(0.36), lin(0.29)], IRON: V3 = [lin(0.2), lin(0.2), lin(0.2)];
const SLATE: V3[] = [[0.2, 0.21, 0.23], [0.3, 0.42, 0.37], [0.3, 0.22, 0.18], [0.34, 0.34, 0.35]].map((c) => c.map(lin) as V3); // slate, green copper, brown, lead

const area = (r: Float32Array) => { let s = 0; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n; s += r[i] * r[j + 1] - r[j] * r[i + 1]; } return s / 2; };
export function inside(x: number, z: number, rings: Float32Array[]) {
  let c = false;
  for (const r of rings) for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c;
  return c;
}
export function edgeDistance(x: number, z: number, rings: Float32Array[]) {
  let best = Infinity;
  for (const r of rings) for (let i = 0, n = r.length; i < n; i += 2) {
    const j = (i + 2) % n, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], t = Math.max(0, Math.min(1, ((x - r[i]) * dx + (z - r[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - r[i] - dx * t, z - r[i + 1] - dz * t));
  }
  return best;
}
/** Smallest rectangle around a ring, along one of its edges: middle, unit long axis, half lengths a >= b. */
function minRect(r: Float32Array) {
  let best: { s: number; x: number; z: number; ax: number; az: number; a: number; b: number } | null = null;
  for (let i = 0; i < r.length; i += 2) {
    const j = (i + 2) % r.length; let dx = r[j] - r[i], dz = r[j + 1] - r[i + 1]; const l = Math.hypot(dx, dz);
    if (l < 0.5) continue;
    dx /= l; dz /= l;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (let k = 0; k < r.length; k += 2) { const u = r[k] * dx + r[k + 1] * dz, v = r[k + 1] * dx - r[k] * dz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const s = (u1 - u0) * (v1 - v0);
    if (!best || s < best.s) {
      const u = (u0 + u1) / 2, v = (v0 + v1) / 2, a = (u1 - u0) / 2, b = (v1 - v0) / 2, x = u * dx - v * dz, z = u * dz + v * dx;
      best = a >= b ? { s, x, z, ax: dx, az: dz, a, b } : { s, x, z, ax: -dz, az: dx, a: b, b: a };
    }
  }
  return best;
}

/** A bare box as a piece. */
export function asPiece(b: Source): Piece {
  const j = jitter(b), x0 = b.x - j.hx, x1 = b.x + j.hx, z0 = b.z - j.hz, z1 = b.z + j.hz, f = finishOf(b);
  return { facts: { cat: f.cat, old: f.old, storeys: f.storeys, seed: f.seed, paint: 0, layer: 255 }, rings: [Float32Array.of(x0, z0, x1, z0, x1, z1, x0, z1)], top: j.h, min: 0, roof: 0, roofH: 0, dir: -1, finish: f };
}

/** `covered`: does something higher than y stand over (x, z)? (No equipment under towers.) */
export function buildingMesh(list: Piece[], covered: (x: number, z: number, y: number) => boolean, rich = true): BuildingMesh {
  const o = new Out();
  for (const b of list) {
    const f = b.finish ?? finishOf({ x: 0, z: 0, hx: 0, hz: 0, h: b.top, facts: b.facts }), outer = b.rings[0], cat = f.cat, rnd = dice(f.seed, Math.round(outer[0] * 4));
    o.f = f; o.top = b.top; o.fh = floorHeight(b.top, f.storeys);
    const size = Math.abs(area(outer)), rect = b.roof === 3 || b.roof === 4 ? minRect(outer) : null;
    let roof = b.roof; if (rect && (b.rings.length > 1 || size / rect.s < 0.75)) roof = 0;
    if ((roof === 1 || roof === 2) && b.rings.length > 1) roof = 0;
    const rh = roof ? b.roofH : 0, eave = b.top - rh, up = 0.018; // (a hair of play where a piece stands on another)
    // skillion: the lid slopes down towards `dir` (compass; the map is turned 29 degrees)
    let slope: ((x: number, z: number) => number) | null = null;
    if (roof === 5) {
      const R = minRect(outer), t = ((b.dir - 29) * Math.PI) / 180, dx = b.dir < 0 && R ? -R.az : Math.sin(t), dz = b.dir < 0 && R ? R.ax : -Math.cos(t);
      let lo = Infinity, hi = -Infinity; for (let i = 0; i < outer.length; i += 2) { const d = outer[i] * dx + outer[i + 1] * dz; lo = Math.min(lo, d); hi = Math.max(hi, d); }
      slope = (x, z) => b.top - rh * ((x * dx + z * dz - lo) / (hi - lo || 1));
    }
    const parapet = roof ? 0 : cat === CAT.HOUSE ? 0.3 : b.top > 30 ? 1.1 : 0.7, y = eave + parapet, y0 = b.min ? b.min - 0.4 : 0;
    const inner = f.wall.map((c) => c * 0.7) as V3, cope = f.wall.map((c) => Math.min(1, c * 1.15)) as V3, W = KIND.WALL, S = KIND.SOLID;
    let longest = 0, lx = 1, lz = 0;
    // ---- walls. A curve comes as many short edges: there the window bays are counted along the curve as a whole.
    for (const r of b.rings) {
      const n = r.length; let run = 0;
      for (let i = n - 2; i >= 0; i -= 2) { // against the ring's direction: left to right as seen from outside
        const j = (i + 2) % n, ax = r[j], az = r[j + 1], bx = r[i], bz = r[i + 1], len = Math.hypot(bx - ax, bz - az);
        if (len < 0.05) continue;
        const dx = (bx - ax) / len, dz = (bz - az) / len, N: V3 = [-dz, 0, dx], short = len < 3 && n > 16;
        const k = short ? 1 : bays(len, cat), bay = short ? 3 : k ? len / k : 0, u0 = short ? run / 3 : 0, u1 = short ? (run + len) / 3 : k;
        run += len;
        const ya = slope ? slope(ax, az) : y, yb = slope ? slope(bx, bz) : y;
        o.quad([ax, y0, az], [bx, y0, bz], [bx, yb, bz], [ax, ya, az], N, f.wall, W, f.layer, u0, u1, bay);
        if (parapet) o.quad([bx, eave, bz], [ax, eave, az], [ax, y, az], [bx, y, bz], [dz, 0, -dx], inner, S, f.layer);
        if (r === outer && len > longest) { longest = len; lx = dx; lz = dz; }
      }
    }
    // ---- roof
    const pitched = roof === 5 ? f.roof : SLATE[Math.floor(rnd() * SLATE.length)];
    if (roof === 1 || roof === 2) {
      let cx = 0, cz = 0; for (let i = 0; i < outer.length; i += 2) { cx += outer[i]; cz += outer[i + 1]; } cx /= outer.length / 2; cz /= outer.length / 2;
      const rings = roof === 1 ? [[1, 0], [0, 1]] : [[1, 0], [0.92, 0.38], [0.71, 0.71], [0.38, 0.92], [0, 1]];
      for (let s = 0; s + 1 < rings.length; s++) for (let i = 0; i < outer.length; i += 2) {
        const j = (i + 2) % outer.length, P = (k: number, [m, h]: number[]): V3 => [cx + (outer[k] - cx) * m, eave + rh * h, cz + (outer[k + 1] - cz) * m];
        o.tri(P(i, rings[s]), P(j, rings[s]), P(j, rings[s + 1]), pitched, S, WALL.SIDING); o.tri(P(i, rings[s]), P(j, rings[s + 1]), P(i, rings[s + 1]), pitched, S, WALL.SIDING);
      }
    } else if (rect && roof) { // gabled or hipped over the bounding rectangle
      const { x, z, ax, az, a, b: h } = rect, sx = -az, sz = ax, hip = roof === 4 && a - h > 0.3, reach = hip ? a - h : a;
      const C = (p: number, q: number): V3 => [x + ax * p * a + sx * q * h, eave, z + az * p * a + sz * q * h], R0: V3 = [x - ax * reach, b.top, z - az * reach], R1: V3 = [x + ax * reach, b.top, z + az * reach];
      o.tri(C(-1, 1), C(1, 1), R1, pitched, S, WALL.SIDING); o.tri(C(-1, 1), R1, R0, pitched, S, WALL.SIDING); o.tri(C(-1, -1), C(1, -1), R1, pitched, S, WALL.SIDING); o.tri(C(-1, -1), R1, R0, pitched, S, WALL.SIDING);
      if (hip) { o.tri(C(1, 1), C(1, -1), R1, pitched, S, WALL.SIDING); o.tri(C(-1, 1), C(-1, -1), R0, pitched, S, WALL.SIDING); }
      else for (const s of [-1, 1]) { const N: V3 = [ax * s, 0, az * s], p = C(s, s), q = C(s, -s), t: V3 = [x + ax * s * a, b.top, z + az * s * a]; o.quad(p, q, t, t, N, f.wall, S, f.layer); }
    } else {
      const flat: number[] = [], holes: number[] = [];
      b.rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const v of r) flat.push(v); });
      const idx = earcut(flat, holes, 2), n = flat.length / 2;
      if (slope) for (let i = 0; i < idx.length; i += 3) { const P = (k: number): V3 => [flat[k * 2], slope!(flat[k * 2], flat[k * 2 + 1]), flat[k * 2 + 1]]; o.tri(P(idx[i]), P(idx[i + 1]), P(idx[i + 2]), pitched, KIND.FLAT_ROOF, WALL.ROOF); }
      else {
        o.room(n, idx.length);
        const k = o.n; for (let i = 0; i < n; i++) o.vtx(flat[i * 2], eave - up, flat[i * 2 + 1], [0, 1, 0], f.roof, 0, KIND.FLAT_ROOF, WALL.ROOF, 0);
        for (let i = 0; i < idx.length; i += 3) {
          const p = idx[i], q = idx[i + 1], r = idx[i + 2], c = (flat[q * 2] - flat[p * 2]) * (flat[r * 2 + 1] - flat[p * 2 + 1]) - (flat[q * 2 + 1] - flat[p * 2 + 1]) * (flat[r * 2] - flat[p * 2]);
          o.index.set(c < 0 ? [k + p, k + q, k + r] : [k + p, k + r, k + q], o.ni); o.ni += 3;
        }
      }
    }
    if (roof || size < 25) continue;
    // ---- cornice of an old building: a band standing out under the roofline
    const n = outer.length / 2;
    if (f.old && b.top > 9 && n <= 14 && size > 45) {
      const d = b.top > 25 ? 0.55 : 0.4, yb = y - (b.top > 25 ? 1 : 0.6), at = (i: number) => ((i % n) + n) % n;
      const pts = Array.from({ length: n }, (_, i): [number, number] => {
        const p = at(i - 1), q = at(i + 1), ax = outer[i * 2] - outer[p * 2], az = outer[i * 2 + 1] - outer[p * 2 + 1], bx = outer[q * 2] - outer[i * 2], bz = outer[q * 2 + 1] - outer[i * 2 + 1], la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
        const nx = az / la + bz / lb, nz = -ax / la - bx / lb, m = Math.max(0.5, 1 + (ax * bx + az * bz) / (la * lb)); // mitre
        return [outer[i * 2] + (nx / m) * d, outer[i * 2 + 1] + (nz / m) * d];
      });
      for (let i = 0; i < n; i++) {
        const j = at(i + 1), [ax, az] = pts[j], [bx, bz] = pts[i], ix = outer[j * 2], iz = outer[j * 2 + 1], kx = outer[i * 2], kz = outer[i * 2 + 1], l = Math.hypot(bx - ax, bz - az);
        if (l < 0.6) continue;
        const N: V3 = [-(bz - az) / l, 0, (bx - ax) / l];
        o.quad([ax, yb, az], [bx, yb, bz], [bx, y, bz], [ax, y, az], N, cope, S, WALL.CONCRETE);
        o.quad([ax, y, az], [bx, y, bz], [kx, y, kz], [ix, y, iz], [0, 1, 0], cope, S, WALL.CONCRETE);
        o.quad([ix, yb, iz], [kx, yb, kz], [bx, yb, bz], [ax, yb, az], [0, -1, 0], inner, S, WALL.CONCRETE);
      }
    }
    // ---- rooftop equipment: stair and lift housing, air conditioners, water tanks, ducts
    if (size > 70 && b.top > 7) {
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let i = 0; i < outer.length; i += 2) { x0 = Math.min(x0, outer[i]); x1 = Math.max(x1, outer[i]); z0 = Math.min(z0, outer[i + 1]); z1 = Math.max(z1, outer[i + 1]); }
      const place = (half: number): [number, number] | null => {
        for (let t = 0; t < 8; t++) { const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); if (inside(x, z, b.rings) && edgeDistance(x, z, b.rings) > half + 0.7 && !covered(x, z, b.top + 0.6)) return [x, z]; }
        return null;
      };
      if (f.storeys >= 4 && size > 110) {
        const hx = 1.6 + rnd() * 1.2, hz = 1.5 + rnd() * 0.8, p = place(Math.hypot(hx, hz));
        if (p) o.box(p[0], p[1], eave, eave + 2.7 + rnd() * 0.9, hx, hz, lx, lz, f.wall, f.layer);
      }
      const count = Math.min(!rich ? 2 : cat === CAT.GLASS ? 4 : 6, Math.floor(size / 150) + 1);
      for (let e = 0; e < count; e++) {
        const type = rnd();
        if (type < 0.5) { // a row of air-conditioner condensers
          const units = 1 + Math.floor(rnd() * 3), p = place(units * 0.6 + 0.3);
          if (p) for (let u = 0; u < units; u++) { const off = (u - (units - 1) / 2) * 1.15; o.box(p[0] + lx * off, p[1] + lz * off, eave, eave + 0.95, 0.48, 0.24, lx, lz, GREY, WALL.SIDING); }
        } else if (type < 0.74 && cat !== CAT.GLASS && b.top > 18) { const p = place(1.7); if (p) tank(o, p[0], p[1], eave, rich); }
        else { // plant enclosure / duct
          const big = cat === CAT.GLASS, hx = 1 + rnd() * (big ? 4 : 1.5), hz = 0.7 + rnd() * (big ? 3 : 0.8), p = place(Math.hypot(hx, hz));
          if (p) o.box(p[0], p[1], eave, eave + 1.1 + rnd() * (big ? 2.4 : 1.4), hx, hz, lx, lz, DUCT, WALL.SIDING);
        }
      }
    }
  }
  return o.done();
}
// New York's round wooden water tank: weathered staves with iron hoops, a cone, four legs on a frame.
function tank(o: Out, x: number, z: number, y: number, rich: boolean) {
  const N = rich ? 10 : 7, r = 1.3, S = KIND.SOLID, L = 2.2, H = 2.7, p = (t: number, R: number, h: number): V3 => [x + Math.sin(t) * R, y + h, z + Math.cos(t) * R];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, e = ((i + 1) / N) * Math.PI * 2, m = (a + e) / 2, n: V3 = [Math.sin(m), 0, Math.cos(m)], g = 0.8 + 0.4 * (((i * 7) % 5) / 4), wood = TANK.map((c) => c * g) as V3;
    o.quad(p(a, r, L), p(e, r, L), p(e, r * 0.95, L + H), p(a, r * 0.95, L + H), n, wood, S, WALL.PLASTER);
    o.tri(p(a, r + 0.1, L + H), p(e, r + 0.1, L + H), [x, y + L + H + 0.95, z], DUCT, S, WALL.PLASTER);
    if (rich) for (const h of [0.5, 1.6]) o.quad(p(a, r + 0.02, L + h), p(e, r + 0.02, L + h), p(e, r + 0.02, L + h + 0.07), p(a, r + 0.02, L + h + 0.07), n, IRON, S, WALL.PLASTER);
  }
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) o.box(x + sx * 0.8, z + sz * 0.8, y, y + L - 0.2, 0.08, 0.08, 1, 0, IRON, WALL.PLASTER);
  o.box(x, z, y + L - 0.2, y + L, 1.15, 1.15, 1, 0, IRON, WALL.PLASTER);
}

/** Key of a tile or grid cell. */
export const tileKey = (tx: number, tz: number) => (tx + 512) * 1024 + (tz + 512);
export const tileOf = (v: number) => Math.floor(v / TILE);
