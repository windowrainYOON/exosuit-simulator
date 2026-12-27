// Low-poly part builder for the drone models: parts are added with a style and a transform, corners sharper than the
// crease angle stay hard, and everything ends up in one indexed geometry per model. No DOM, no files: also runs in tests.
import * as THREE from 'three';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/** Texture layers (src/drones/textures.ts). */
export const LAYER = { panel: 0, metal: 1, hazard: 2, vent: 3, ribs: 4, decal: 5, glass: 6, plain: 7 } as const;
export interface Style { c: number; /** 1 = takes the variant's paint colour. */ paint?: number; layer?: number; rough?: number; metal?: number; glow?: number; /** Texture turned by 90 degrees. */ turn?: boolean; /** Tile size, m. */ size?: number }
export const st = (c: number, o: Partial<Style> = {}): Style => ({ c, ...o });
export interface Spin { at: THREE.Vector3; axis: THREE.Vector3; /** rad/s */ rate: number }
/** One cross-section of a loft along z: width, height, centre height, squareness (2 = ellipse, higher = boxier), centre x. */
export type Section = [z: number, w: number, h: number, y: number, p?: number, x?: number];
type P3 = [number, number, number];

const v = new THREE.Vector3(), n = new THREE.Vector3();
export class Builder {
  private pos: number[] = []; private nor: number[] = []; private uv: number[] = []; private col: number[] = []; private surf: number[] = []; private piv: number[] = []; private ax: number[] = [];
  readonly m = new THREE.Matrix4(); spin: Spin | null = null; crease = 0.6;
  /** far = the light version: fewer sides, small parts left out. */
  readonly far: boolean;
  constructor(far = false) { this.far = far; }
  at(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { this.m.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z); return this; }
  home() { this.m.identity(); return this; }
  /** Runs f for the right and the left side (the caller mirrors positions with the sign). */
  both(f: (side: 1 | -1) => void) { f(1); f(-1); }
  /** Adds triangles (corner list in part space). style may change from triangle to triangle; cell = one decal instead of tiling. */
  add(tri: number[], style: Style | ((k: number) => Style), cell?: number) {
    if (!tri.length) return this;
    let g: THREE.BufferGeometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    g.applyMatrix4(this.m); g = toCreasedNormals(g, this.crease);
    const P = g.getAttribute('position'), N = g.getAttribute('normal'), fn = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), s = this.spin, C = new THREE.Color();
    for (let i = 0; i < P.count; i += 3) {
      const q = typeof style === 'function' ? style(i / 3) : style, c = C.set(q.c), size = q.size ?? (q.layer === LAYER.hazard ? 0.9 : q.layer === LAYER.ribs ? 1.2 : q.layer === LAYER.vent ? 0.6 : 2.2);
      a.fromBufferAttribute(P, i + 1); b.fromBufferAttribute(P, i + 2); v.fromBufferAttribute(P, i); fn.crossVectors(a.sub(v), b.sub(v)).normalize();
      const ay = Math.abs(fn.y), ax = Math.abs(fn.x), az = Math.abs(fn.z);
      for (let k = 0; k < 3; k++) {
        v.fromBufferAttribute(P, i + k); n.fromBufferAttribute(N, i + k);
        let U: number, V: number;
        if (cell !== undefined) { U = tri[(i + k) * 3]; V = tri[(i + k) * 3 + 1]; } // decal quads carry 0..1 in x, y (see decal)
        else { [U, V] = ay >= ax && ay >= az ? [v.x, v.z] : ax >= az ? [v.z, v.y] : [v.x, v.y]; if (q.turn) [U, V] = [V, U]; U /= size; V /= size; }
        this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.uv.push(U, V); this.col.push(c.r, c.g, c.b, q.paint ?? 0);
        this.surf.push(q.layer ?? LAYER.plain, q.rough ?? 0.5, q.metal ?? 0, q.glow ?? 0);
        this.piv.push(s ? s.at.x : 0, s ? s.at.y : 0, s ? s.at.z : 0, s ? s.rate : 0); this.ax.push(s ? s.axis.x : 0, s ? s.axis.y : 1, s ? s.axis.z : 0);
      }
    }
    return this;
  }
  /** Skin over cross-sections along z, closed at both ends. pick(section, side) can restyle faces (side 0 = +x, a quarter = top; section -1 / -2 = rear / front cap). */
  loft(secs: Section[], sides: number, style: Style, pick?: (i: number, j: number, sides: number) => Style | null) {
    const N = sides, ring = secs.map(([z, w, h, y, p = 2.6, x = 0]) => Array.from({ length: N }, (_, j) => {
      const a = ((j + 0.5) / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / p;
      return [x + (w / 2) * Math.sign(c) * Math.abs(c) ** e, y + (h / 2) * Math.sign(s) * Math.abs(s) ** e, z];
    }));
    const t: number[] = [], who: Style[] = [], up = secs[1][0] > secs[0][0];
    for (let i = 0; i + 1 < ring.length; i++) for (let j = 0; j < N; j++) {
      const a = ring[i][j], b = ring[i][(j + 1) % N], c = ring[i + 1][(j + 1) % N], d = ring[i + 1][j], q = pick?.(i, j, N) ?? style;
      if (up) t.push(...a, ...b, ...c, ...a, ...c, ...d); else t.push(...a, ...c, ...b, ...a, ...d, ...c);
      who.push(q, q);
    }
    for (const [i, front] of [[0, !up], [ring.length - 1, up]] as const) {
      const r = ring[i], q = pick?.(front ? -2 : -1, 0, N) ?? style;
      for (let j = 1; j + 1 < N; j++) { t.push(...r[0], ...(front ? r[j] : r[j + 1]), ...(front ? r[j + 1] : r[j])); who.push(q); }
    }
    return this.add(t, (k) => who[k]);
  }
  /** Box with chamfered edges, centred. top = width and depth factor of the upper face. */
  box(w: number, h: number, d: number, style: Style, bevel = 0.04, top: [number, number] = [1, 1], pick?: (n: THREE.Vector3) => Style | null) {
    const b = Math.min(bevel, w / 3, h / 3, d / 3), t: number[] = [], c: THREE.Vector3[][] = [];
    for (let k = 0; k < 8; k++) {
      const sx = k & 1 ? 1 : -1, sy = k & 2 ? 1 : -1, sz = k & 4 ? 1 : -1, f = sy > 0 ? top : [1, 1], X = (sx * w * f[0]) / 2, Y = (sy * h) / 2, Z = (sz * d * f[1]) / 2;
      c.push([new THREE.Vector3(X, Y - sy * b, Z - sz * b), new THREE.Vector3(X - sx * b, Y, Z - sz * b), new THREE.Vector3(X - sx * b, Y - sy * b, Z)]);
    }
    const mid = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    const poly = (p: THREE.Vector3[]) => { // wound outward from the box centre
      mid.set(0, 0, 0); p.forEach((q) => mid.add(q)); e1.subVectors(p[1], p[0]); e2.subVectors(p[2], p[0]);
      if (e1.cross(e2).dot(mid) < 0) p.reverse();
      for (let i = 1; i + 1 < p.length; i++) t.push(...p[0].toArray(), ...p[i].toArray(), ...p[i + 1].toArray());
    };
    for (let a = 0; a < 3; a++) { const o = [1, 2, 4].filter((q) => q !== 1 << a); for (const s of [0, 1 << a]) poly([s, s | o[0], s | o[0] | o[1], s | o[1]].map((k) => c[k][a])); }
    if (b > 0 && !this.far) {
      for (let a = 0; a < 3; a++) { const o = [0, 1, 2].filter((q) => q !== a); for (let q = 0; q < 4; q++) { const k = (q & 1 ? 1 << o[0] : 0) | (q & 2 ? 1 << o[1] : 0), l = k | (1 << a); poly([c[k][o[0]], c[l][o[0]], c[l][o[1]], c[k][o[1]]]); } }
      for (let k = 0; k < 8; k++) poly([c[k][0], c[k][1], c[k][2]]);
    }
    const f = new THREE.Vector3();
    return this.add(t, pick ? (k) => { const g = t.slice(k * 9, k * 9 + 9); e1.set(g[3] - g[0], g[4] - g[1], g[5] - g[2]); e2.set(g[6] - g[0], g[7] - g[1], g[8] - g[2]); return pick(f.crossVectors(e1, e2).normalize()) ?? style; } : style);
  }
  /** Surface of revolution about y from a profile of [radius, height] running upward on the outside; closed = the profile is a loop (duct). */
  lathe(profile: [number, number][], sides: number, style: Style | ((i: number) => Style), closed = false) {
    const t: number[] = [], who: Style[] = [], L = profile.length, N = sides;
    const P = ([r, y]: [number, number], j: number) => { const a = ((j % N) / N) * Math.PI * 2; return [r * Math.cos(a), y, r * Math.sin(a)]; };
    for (let i = 0; i < (closed ? L : L - 1); i++) for (let j = 0; j < N; j++) {
      const p = profile[i], q = profile[(i + 1) % L], a = P(p, j), b = P(p, j + 1), c = P(q, j + 1), d = P(q, j), s = typeof style === 'function' ? style(i) : style;
      if (p[0] > 1e-4) { t.push(...a, ...d, ...b); who.push(s); }
      if (q[0] > 1e-4) { t.push(...b, ...d, ...c); who.push(s); }
    }
    return this.add(t, (k) => who[k]);
  }
  /** Upright cylinder or cone standing on y = 0. */
  can(r0: number, r1: number, h: number, sides: number, style: Style, bevel = 0) {
    return this.lathe(bevel ? [[0, 0], [r0, 0], [r1, h - bevel], [r1 - bevel, h], [0, h]] : [[0, 0], [r0, 0], [r1, h], [0, h]], sides, style);
  }
  /** Beam between two points, w x h, optionally tapering. */
  beam(a: P3, b: P3, w: number, h: number, style: Style, taper = 1, p = 5, sides = 8) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length(), keep = this.m.clone();
    this.m.multiply(new THREE.Matrix4().lookAt(B, A, Math.abs(d.y) > len * 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setPosition(A));
    this.loft([[0, w, h, 0, p], [len, w * taper, h * taper, 0, p]], this.far ? 4 : sides, style); this.m.copy(keep); return this;
  }
  /** Rotor at the transform's place, turning about its y: hub and twisted blades. */
  rotor(r: number, blades: number, rate: number, style: Style, tip: Style, chord = 0.2, hub = 0.12) {
    const keep = this.m.clone(); this.spin = { at: new THREE.Vector3().setFromMatrixPosition(this.m), axis: new THREE.Vector3(0, 1, 0).transformDirection(this.m), rate };
    if (!this.far) this.can(hub, hub * 0.7, hub * 1.1, 8, st(0x24272b, { rough: 0.4, metal: 0.6 }));
    const dir = Math.sign(rate);
    for (let k = 0; k < blades; k++) {
      this.m.copy(keep).multiply(new THREE.Matrix4().makeRotationY((k / blades) * Math.PI * 2 + 0.3));
      const cut = this.far ? [hub, r] : [hub * 0.6, r * 0.35, r * 0.86, r], t: number[] = [], who: Style[] = [];
      const sec = (x: number) => { const f = x / r, c = chord * (f < 0.2 ? 0.55 : 1.05 - 0.45 * f), w = 0.34 - 0.24 * f; return [[x, hub * 0.55 + (c / 2) * Math.sin(w), (-dir * c) / 2], [x, hub * 0.55 - (c / 2) * Math.sin(w), (dir * c) / 2], [x, hub * 0.55 + chord * 0.09, 0]]; };
      for (let i = 0; i + 1 < cut.length; i++) {
        const [a, b, c] = sec(cut[i]), [d, e, f] = sec(cut[i + 1]), q = !this.far && i === cut.length - 2 ? tip : style;
        const F = (p: number[][]) => { t.push(...p[0], ...(dir > 0 ? p[1] : p[2]), ...(dir > 0 ? p[2] : p[1])); who.push(q); };
        F([a, c, d]); F([d, c, f]); F([c, b, f]); F([f, b, e]); F([b, a, e]); F([e, a, d]);
      }
      this.add(t, (i) => who[i]);
    }
    this.spin = null; this.m.copy(keep); return this;
  }
  /** Flat sticker, w x h, facing +z of the transform, from cell (row by row from the top) of the 4 x 4 decal sheet, cols cells wide. */
  decal(cell: number, w: number, h: number, c = 0xf2f2ee, cols = 1) {
    if (this.far) return this;
    const u0 = (cell % 4) / 4, v0 = 1 - (Math.floor(cell / 4) + 1) / 4, u1 = u0 + cols / 4, v1 = v0 + 1 / 4, keep = this.m.clone();
    this.m.multiply(new THREE.Matrix4().makeScale(w / (cols / 4), h * 4, 1)).multiply(new THREE.Matrix4().makeTranslation(-(u0 + cols / 8), -(v0 + 1 / 8), 0));
    this.add([u0, v0, 0, u1, v0, 0, u1, v1, 0, u0, v0, 0, u1, v1, 0, u0, v1, 0], st(c, { layer: LAYER.decal, rough: 0.6 }), cell); this.m.copy(keep); return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), f = (a: number[], k: number) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.col, 4)); g.setAttribute('surf', f(this.surf, 4)); g.setAttribute('pivot', f(this.piv, 4)); g.setAttribute('axis', f(this.ax, 3));
    return mergeVertices(g, 1e-4);
  }
}
