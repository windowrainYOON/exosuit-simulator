// Streets. Manhattan: the city's own outlines of carriageways and sidewalks, with kerbs along their edges, and markings along
// measured centre lines (scripts/nyc). Other boroughs: only the map's road graph, so carriageways as wide as the houses leave
// room for. Then street and park trees, parked and driving cars, the same way for both.
import { STREET, TILE } from './constants';
import earcut from 'three/src/extras/lib/earcut.js';
import type { Line, TileData } from './data';
import { hash3 } from './source';

export interface Graph { x: ArrayLike<number>; z: ArrayLike<number>; edges: Uint32Array }
export interface Near { /** Is (x, z) inside a building, grown by m? */ inside(x: number, z: number, m: number): boolean }

/** A stretch of street between two junctions (or a dead end). */
export interface Street {
  p: number[]; // x, z pairs
  len: number;
  a: number; b: number; // graph nodes at its ends
  half: number; // half the width of the carriageway (m)
  cutA: number; cutB: number; // metres at each end that belong to the junction (no markings)
}

/** Joins the graph's short edges into streets that run from junction to junction. */
export function buildStreets(g: Graph): Street[] {
  const n = g.x.length, deg = new Uint8Array(n), E = g.edges, first = new Int32Array(n + 1);
  for (let i = 0; i < E.length; i++) first[E[i] + 1]++;
  for (let i = 0; i < n; i++) first[i + 1] += first[i];
  const at = first.slice(0, n), adj = new Int32Array(E.length), used = new Uint8Array(E.length / 2);
  for (let i = 0; i < E.length; i++) adj[at[E[i]]++] = i;
  for (let i = 0; i < n; i++) deg[i] = Math.min(255, first[i + 1] - first[i]);
  const out: Street[] = [];
  const walk = (from: number, half: number) => { // half-edge index: E[half] = from
    const p = [g.x[from], g.z[from]];
    let at = from, h = half, len = 0;
    for (;;) {
      used[h >> 1] = 1;
      const to = E[h ^ 1];
      len += Math.hypot(g.x[to] - g.x[at], g.z[to] - g.z[at]);
      p.push(g.x[to], g.z[to]);
      at = to;
      if (deg[to] !== 2 || to === from) break;
      const x = adj[first[to]], y = adj[first[to] + 1], next = (x >> 1) === (h >> 1) ? y : x;
      if (used[next >> 1]) break;
      h = next;
    }
    if (len > 1) out.push({ p, len, a: from, b: at, half: 0, cutA: 0, cutB: 0 });
  };
  for (let i = 0; i < n; i++) if (deg[i] !== 2) for (let k = first[i]; k < first[i + 1]; k++) if (!used[adj[k] >> 1]) walk(i, adj[k]);
  for (let e = 0; e < used.length; e++) if (!used[e]) walk(E[e * 2], e * 2); // rings
  return out;
}
const REACH = 24;
/** Width of a street, from the gap between the houses along it (the graph does not say). */
export function measure(s: Street, near: Near) {
  const d: number[] = [];
  along(s, 18, 9, (x, z, dx, dz) => {
    let m = REACH;
    for (const side of [1, -1]) for (let r = 2; r < REACH; r += 1) if (near.inside(x - dz * r * side, z + dx * r * side, 0)) { m = Math.min(m, r); break; }
    d.push(m);
  });
  d.sort((a, b) => a - b);
  const gap = d.length ? d[d.length >> 1] : REACH;
  s.half = gap >= REACH ? 4.2 : Math.min(9.5, Math.max(2.4, gap - (gap < 7 ? 1.6 : gap < 12 ? 3.8 : 5)));
}
/** Calls f at every `step` metres (from `start`) with position and direction. */
export function along(s: Street, step: number, start: number, f: (x: number, z: number, dx: number, dz: number, at: number) => void) {
  let base = 0, next = start;
  for (let i = 0; i + 3 < s.p.length; i += 2) {
    const ax = s.p[i], az = s.p[i + 1], ex = s.p[i + 2] - ax, ez = s.p[i + 3] - az, l = Math.hypot(ex, ez);
    if (l < 1e-6) continue;
    while (next <= base + l) { const t = (next - base) / l; f(ax + ex * t, az + ez * t, ex / l, ez / l, next); next += step; }
    base += l;
  }
}
/** Room each junction takes from the streets that meet in it: half the widest of the others. */
export function junctions(streets: Street[], nodes: number) {
  const w1 = new Float32Array(nodes), w2 = new Float32Array(nodes), c = new Uint8Array(nodes);
  for (const s of streets) for (const n of [s.a, s.b]) { c[n]++; if (s.half > w1[n]) { w2[n] = w1[n]; w1[n] = s.half; } else if (s.half > w2[n]) w2[n] = s.half; }
  for (const s of streets) {
    const cut = (n: number) => (c[n] < 3 ? 0 : (s.half >= w1[n] ? w2[n] : w1[n]) + 0.6);
    s.cutA = cut(s.a); s.cutB = cut(s.b);
  }
}

export interface RoadMesh {
  position: Float32Array;
  /** Across (m from the centre line), along (m from the start of the markings; negative inside the junction). */
  uv: Float32Array;
  /** Half width (m), length between the junctions (m; the shader mirrors the far end). */
  way: Float32Array;
  index: Uint32Array;
}
/** Carriageways of the streets whose middle lies in a tile. */
export function roadMesh(streets: Street[]): RoadMesh {
  const pos: number[] = [], uv: number[] = [], way: number[] = [], idx: number[] = [];
  streets.forEach((s, k) => {
    const n = s.p.length / 2, y = 0.02 + (k % 8) * 0.004, L = Math.max(0, s.len - s.cutA - s.cutB);
    let at = 0;
    for (let i = 0; i < n; i++) {
      const px = s.p[i * 2], pz = s.p[i * 2 + 1];
      let ax = 0, az = 0, bx = 0, bz = 0;
      if (i > 0) { ax = px - s.p[i * 2 - 2]; az = pz - s.p[i * 2 - 1]; const l = Math.hypot(ax, az) || 1; at += l; ax /= l; az /= l; }
      if (i < n - 1) { bx = s.p[i * 2 + 2] - px; bz = s.p[i * 2 + 3] - pz; const l = Math.hypot(bx, bz) || 1; bx /= l; bz /= l; }
      let dx = ax + bx, dz = az + bz; const l = Math.hypot(dx, dz);
      if (l < 0.2) { dx = bx || ax; dz = bz || az; } else { dx /= l; dz /= l; }
      // a mitre at bends, so that the kerb keeps its distance
      const c = i > 0 && i < n - 1 ? Math.min(1.6, 1 / Math.max(0.3, dx * bx + dz * bz)) : 1, w = s.half * c;
      for (const side of [1, -1]) { pos.push(px - dz * w * side, y, pz + dx * w * side); uv.push(s.half * side, at - s.cutA); way.push(s.half, L); }
      if (i) { const v = (pos.length / 3) - 4; idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); }
    }
  });
  return { position: Float32Array.from(pos), uv: Float32Array.from(uv), way: Float32Array.from(way), index: Uint32Array.from(idx) };
}

/** A mapped centre line as a street. */
export function lineStreet(l: Line): Street {
  let len = 0; for (let i = 2; i < l.p.length; i += 2) len += Math.hypot(l.p[i] - l.p[i - 2], l.p[i + 1] - l.p[i - 1]);
  return { p: l.p, len, a: -1, b: -1, half: l.half, cutA: l.cutA, cutB: l.cutB };
}
/** Mapped streets of a tile around (cx, cz): asphalt and sidewalks as flat shapes, kerbs, and the paint on top. */
export function mappedStreets(t: TileData, cx: number, cz: number): RoadMesh {
  const paint = roadMesh(t.lines.map(lineStreet)), pos: number[] = [], uv: number[] = [], way: number[] = [], idx: number[] = [], H = TILE / 2 - 0.05;
  const v = (x: number, y: number, z: number, u: number, k: number) => { pos.push(x, y, z); uv.push(u, 0); way.push(k, 0); return way.length / 2 - 1; };
  const shape = (rings: Float32Array[], y: number, kind: number) => {
    const flat: number[] = [], holes: number[] = [], base = way.length / 2;
    rings.forEach((r, i) => { if (i) holes.push(flat.length / 2); for (const c of r) flat.push(c); });
    for (let i = 0; i < flat.length; i += 2) v(flat[i], y, flat[i + 1], 0, kind);
    const e = earcut(flat, holes, 2);
    for (let i = 0; i < e.length; i += 3) {
      const [a, b, c] = [e[i], e[i + 1], e[i + 2]], up = (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]) - (flat[b * 2 + 1] - flat[a * 2 + 1]) * (flat[c * 2] - flat[a * 2]) < 0;
      idx.push(base + a, base + (up ? b : c), base + (up ? c : b));
    }
  };
  for (const w of t.walks) shape(w, 0.01, STREET.WALK);
  for (const r of t.roads) {
    shape(r, 0.018, STREET.ASPHALT);
    // kerb and gutter: a strip on both sides of every edge that is not the cut at the tile's border
    for (const q of r) for (let i = 0, n = q.length; i < n; i += 2) {
      const j = (i + 2) % n, ax = q[i], az = q[i + 1], bx = q[j], bz = q[j + 1], l = Math.hypot(bx - ax, bz - az);
      if (l < 0.05 || [cx - H, cx + H].some((e) => Math.sign(e - cx) * (ax - e) > 0 && Math.sign(e - cx) * (bx - e) > 0) || [cz - H, cz + H].some((e) => Math.sign(e - cz) * (az - e) > 0 && Math.sign(e - cz) * (bz - e) > 0)) continue;
      const nx = (bz - az) / l, nz = -(bx - ax) / l, O = 0.22, I = -0.7, e = 0.08 / l, ex = (bx - ax) * e, ez = (bz - az) * e; // (nx, nz) away from the road
      const a = v(ax - ex + nx * I, 0.024, az - ez + nz * I, I, STREET.KERB), b = v(bx + ex + nx * I, 0.024, bz + ez + nz * I, I, STREET.KERB), c = v(bx + ex + nx * O, 0.024, bz + ez + nz * O, O, STREET.KERB), d = v(ax - ex + nx * O, 0.024, az - ez + nz * O, O, STREET.KERB);
      idx.push(a, b, c, a, c, d);
    }
  }
  const n = way.length / 2, join = (a: number[], b: Float32Array) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  for (let i = 1; i < paint.position.length; i += 3) paint.position[i] += 0.012;
  const index = new Uint32Array(idx.length + paint.index.length); index.set(idx); paint.index.forEach((k, i) => { index[idx.length + i] = k + n; });
  return { position: join(pos, paint.position), uv: join(uv, paint.uv), way: join(way, paint.way), index };
}

/** Trees: x, z, height, kind + turn. */
export function streetTrees(streets: Street[], near: Near, water: (x: number, z: number) => boolean): number[] {
  const out: number[] = [];
  streets.forEach((s) => {
    if (s.half < 3.4 || s.len < 40) return;
    const r0 = hash3(Math.round(s.p[0]), Math.round(s.p[1]), 5);
    if (r0 < 0.18) return; // some streets have none
    along(s, 9.5, s.cutA + 9, (x, z, dx, dz, at) => {
      if (at > s.len - s.cutB - 9) return;
      for (const side of [1, -1]) {
        const r = hash3(Math.round(x * 4), Math.round(z * 4), side), q = hash3(Math.round(z * 4), Math.round(x * 4), side + 3);
        if (r < 0.42) continue;
        const o = (s.half + 1.3) * side, tx = x - dz * o, tz = z + dx * o;
        if (near.inside(tx, tz, 1.2) || water(tx, tz)) continue;
        out.push(tx, tz, 7 + q * 5, Math.floor(r * 971) % 4 + q * 0.99);
      }
    });
  });
  return out;
}
export function parkTrees(tx: number, tz: number, park: (x: number, z: number) => boolean, near: Near, onRoad: (x: number, z: number) => boolean): number[] {
  const out: number[] = [], step = 10.5, n = Math.floor(TILE / step), d = TILE / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = hash3(tx * n + i, tz * n + j, 1), b = hash3(tx * n + i, tz * n + j, 2), c = hash3(tx * n + i, tz * n + j, 3);
    const x = tx * TILE + (i + 0.1 + a * 0.8) * d, z = tz * TILE + (j + 0.1 + b * 0.8) * d;
    // open lawns: large patches without trees (Sheep Meadow, where the flight starts, is one)
    const lawn = noise(x / 95, z / 95) * 0.65 + noise(x / 34 + 9, z / 34) * 0.35;
    if (lawn < 0.46 || c < 0.12 || Math.hypot(x, z) < 95 || !park(x, z) || onRoad(x, z) || near.inside(x, z, 3)) continue;
    out.push(x, z, 9 + c * 9, Math.floor(a * 977) % 4 + b * 0.99);
  }
  return out;
}
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a: number, b: number) => hash3(a, b, 77);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
/** Cars: x, z, heading (rad), type * 16 + colour, + 0.3 when under way. Parked along the kerbs, and some on the lanes. */
export function cars(streets: Street[]): number[] {
  const out: number[] = [];
  for (const s of streets) {
    if (s.half < 3.6 || s.len < 30) continue;
    along(s, 6.4, s.cutA + 9, (x, z, dx, dz, at) => {
      if (at > s.len - s.cutB - 9) return;
      const turn = Math.atan2(dx, dz);
      for (const side of [1, -1]) {
        const r = hash3(Math.round(x * 4), Math.round(z * 4), side + 11), q = hash3(Math.round(z * 4), Math.round(x * 4), side + 17), o = (s.half - 1.15) * side;
        if (r < 0.6) out.push(x - dz * o, z + dx * o, turn + (q < 0.5 && s.half < 5 ? Math.PI : 0) + (q - 0.5) * 0.04, car(q, r));
        else if (r > 0.9 && s.half > 4.4) { const l = side * 1.75; out.push(x - dz * l, z + dx * l, turn, car(1 - q, (r * 7) % 1) + 0.3); }
      }
    });
  }
  return out;
}
/** Street lamps: x, z, heading (rad, over the road), a number of its own 0..1. On both kerbs in turn. */
export function lamps(streets: Street[]): number[] {
  const out: number[] = [];
  for (const s of streets) {
    if (s.half < 2.6 || s.len < 24) continue;
    let k = 0;
    along(s, s.half > 6 ? 27 : 31, s.cutA + 4, (x, z, dx, dz, at) => {
      if (at > s.len - s.cutB - 3) return;
      for (const side of s.half > 6 ? [1, -1] : [k++ % 2 ? 1 : -1]) { const o = (s.half + 0.55) * side; out.push(x - dz * o, z + dx * o, Math.atan2(dz * side, -dx * side), hash3(Math.round(x), Math.round(z), side + 29)); }
    });
  }
  return out;
}
// 0 sedan, 1 small, 2 van; colours 0-9, 10 = yellow cab
const car = (q: number, r: number) => (q < 0.5 ? 0 : q < 0.8 ? 1 : 2) * 16 + ((q * 53) % 1 < 0.17 ? 10 : Math.floor(((r * 91) % 1) * 10));
