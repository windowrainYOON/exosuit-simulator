// The railway across the canyon and its freight train (draft): the line of rail.json, bed, sleepers, rails, timber trestles where the land falls away, telegraph poles; the cars of train.bin.
import * as THREE from 'three';
import type { CanyonLand } from './land';
import * as S from './shaders';

type P3 = [number, number, number];
const url = (f: string) => `${import.meta.env.BASE_URL}canyon/${f}`;
/** Collects boxes and strips in the train's vertex layout. */
class Heap {
  p: number[] = []; n: number[] = []; c: number[] = []; k: number[] = []; i: number[] = [];
  quad(a: P3, b: P3, c: P3, d: P3, col: P3, gloss: number, sun: number, ao = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0]; const l = 127 / (Math.hypot(x, y, z) || 1); x *= l; y *= l; z *= l; const o = this.p.length / 3;
    for (const q of [a, b, c, d]) { this.p.push(...q); this.n.push(x, y, z, 0); this.c.push(col[0] * 255, col[1] * 255, col[2] * 255, 128); this.k.push(ao * 255, gloss * 255, 0, sun * 255); } this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** A beam from a to b, w wide (along side), h high. */
  beam(a: P3, b: P3, w: number, h: number, side: P3, col: P3, sun = 1, gloss = 0.05) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1, D = d.map((v) => v / l), t = side[0] * D[0] + side[1] * D[1] + side[2] * D[2]; let s = [side[0] - D[0] * t, side[1] - D[1] * t, side[2] - D[2] * t]; const m = Math.hypot(...(s as P3)) || 1; s = s.map((v) => (v / m) * w * 0.5);
    const u = [s[1] * D[2] - s[2] * D[1], s[2] * D[0] - s[0] * D[2], s[0] * D[1] - s[1] * D[0]].map((v) => (v / (w * 0.5)) * h * 0.5), q = (e: P3, i: number, j: number): P3 => [e[0] + s[0] * i + u[0] * j, e[1] + s[1] * i + u[1] * j, e[2] + s[2] * i + u[2] * j];
    const A = [q(a, -1, -1), q(a, 1, -1), q(a, 1, 1), q(a, -1, 1)], B = [q(b, -1, -1), q(b, 1, -1), q(b, 1, 1), q(b, -1, 1)]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[j], A[i], B[i], B[j], col, gloss, sun); } this.quad(A[0], A[1], A[2], A[3], col, gloss, sun); this.quad(B[3], B[2], B[1], B[0], col, gloss, sun);
  }
  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(this.k), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); return new THREE.Mesh(g, mat);
  }
}
const WOODS: P3[] = [[0.48, 0.36, 0.27], [0.42, 0.31, 0.23], [0.53, 0.41, 0.32], [0.37, 0.27, 0.20]], TIE: P3 = [0.36, 0.28, 0.23], IRON: P3 = [0.52, 0.42, 0.36], STONE: P3 = [0.55, 0.49, 0.43];
const wood = (i: number) => WOODS[((i * 2654435761) >>> 0) % 4];

export async function createRail(renderer: THREE.WebGLRenderer, root: THREE.Group, land: CanyonLand, U: Record<string, { value: any }>, sunAt: (x: number, y: number, z: number) => number) {
  const [J, T, bin] = await Promise.all([fetch(url('rail.json')).then((r) => r.json()), fetch(url('train.json')).then((r) => r.json()), fetch(url('train.bin')).then((r) => r.arrayBuffer())]), L: P3[] = J.p, N = L.length, STEP = 10, len = (N - 1) * STEP;
  const kind = L.map((p) => { const e = p[1] - land.raw(p[0], p[2]); return e > 3.8 ? 3 : e < -13 ? 0 : e < 0 ? 1 : 2; }); // 3: bridge, 0: tunnel
  /** Point on the middle of the track and its direction, s m from the west end. */
  function at(s: number) { const u = Math.min(Math.max(s / STEP, 0), N - 1.001), i = Math.floor(u), t = u - i, a = L[Math.max(i - 1, 0)], b = L[i], c = L[i + 1], d = L[Math.min(i + 2, N - 1)], f = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3), g = (k: number) => 0.5 * (c[k] - a[k] + 2 * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t + 3 * (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t); const dx = g(0), dy = g(1), dz = g(2), l = Math.hypot(dx, dy, dz); return { p: [f(0), f(1), f(2)] as P3, d: [dx / l, dy / l, dz / l] as P3, k: kind[Math.round(u)] }; }
  const grid = new Map<number, number[]>(), G = 48, key = (i: number, j: number) => i * 4096 + j; L.forEach((p, i) => { const a = Math.floor(p[0] / G), b = Math.floor(p[2] / G); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const k = key(a + u + 2000, b + v + 2000); (grid.get(k) ?? grid.set(k, []).get(k)!).push(i); } });
  land.bed = (x, z) => { const c = grid.get(key(Math.floor(x / G) + 2000, Math.floor(z / G) + 2000)); if (!c) return null; let best = 1600, r: [number, number, number] | null = null; for (const i of c) { if (i >= N - 1) continue; const a = L[i], b = L[i + 1], ux = b[0] - a[0], uz = b[2] - a[2], t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz))), d = (x - a[0] - ux * t) ** 2 + (z - a[2] - uz * t) ** 2; if (d < best) { best = d; const k = kind[t < 0.5 ? i : i + 1]; r = [Math.sqrt(d), a[1] + (b[1] - a[1]) * t - 0.95, k === 3 ? 0 : k]; } } return r; };
  const mat = (sun: number) => new THREE.ShaderMaterial({ name: 'canyon-rail', vertexShader: S.RAIL_VERT, fragmentShader: S.RAIL_FRAG, uniforms: { ...U, uSunK: { value: sun } } }), fixed = mat(-1), group = new THREE.Group(); root.add(group);
  // ---------------------------------------------------------------- track
  const up: P3 = [0, 1, 0], off = (q: ReturnType<typeof at>, s: number, y: number): P3 => { const l = Math.hypot(q.d[0], q.d[2]); return [q.p[0] - (q.d[2] / l) * s, q.p[1] + y, q.p[2] + (q.d[0] / l) * s]; }, sideOf = (q: ReturnType<typeof at>): P3 => { const l = Math.hypot(q.d[0], q.d[2]); return [-q.d[2] / l, 0, q.d[0] / l]; };
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let c = 0; c < len; c += 200) {
    const h = new Heap(), e = Math.min(c + 200, len - 10);
    for (let s = c; s < e; s += 5) { const a = at(s), b = at(s + 5), w = sunAt(a.p[0], a.p[1] + 1, a.p[2]), br = a.k === 3 || b.k === 3; for (const r of [-0.755, 0.755]) { const u: P3 = off(a, r, -0.08), v: P3 = off(b, r, -0.08); h.beam(u, v, 0.075, 0.16, sideOf(a), IRON, w, 0.6); }
      if (!br) { const X = [-3.1, -1.75, 1.75, 3.1], Y = [-1.05, -0.32, -0.32, -1.05]; for (let i = 0; i < 3; i++) h.quad(off(a, X[i], Y[i]), off(a, X[i + 1], Y[i + 1]), off(b, X[i + 1], Y[i + 1]), off(b, X[i], Y[i]), STONE, 0.03, w); } else for (const r of [-1.35, -0.8, 0.8, 1.35]) h.beam(off(a, r, -0.65), off(b, r, -0.65), 0.26, 0.42, sideOf(a), wood(s + r * 10 | 0), w); }
    let lit0 = 1, seen = -1; for (let s = c; s < e; s += 0.66) { const q = at(s); if (Math.floor(s / 5) !== seen) { seen = Math.floor(s / 5); lit0 = sunAt(q.p[0], q.p[1] + 1, q.p[2]); } const  o = off(q, 0, -0.27), sd = sideOf(q), w = q.k === 3 ? 1.75 : 1.32, j = (rnd() - 0.5) * 0.12, t = 0.8 + rnd() * 0.45, col: P3 = [TIE[0] * t, TIE[1] * t, TIE[2] * t]; h.beam([o[0] - sd[0] * (w + j), o[1], o[2] - sd[2] * (w + j)], [o[0] + sd[0] * (w - j), o[1], o[2] + sd[2] * (w - j)], 0.24, 0.2, up, col, lit0); }
    for (let s = c + 12; s < e; s += 48) { const q = at(s); if (q.k !== 3 && q.k) { const b = off(q, -7.5, 0), g = land.at(b[0], b[2]), t = g + 8.4, sd = sideOf(q); if (Math.abs(g - q.p[1]) < 9) { const w = sunAt(b[0], g + 4, b[2]); h.beam([b[0], g - 0.5, b[2]], [b[0] + (rnd() - 0.5) * 0.5, t, b[2] + (rnd() - 0.5) * 0.5], 0.26, 0.26, sd, wood(s), w); for (const y of [0.4, 1.1]) h.beam([b[0] - sd[0] * 1.2, t - y, b[2] - sd[2] * 1.2], [b[0] + sd[0] * 1.2, t - y, b[2] + sd[2] * 1.2], 0.12, 0.14, up, wood(s + 1), w); } } }
    group.add(h.mesh(fixed));
  }
  // ---------------------------------------------------------------- timber trestles
  const bridges: { from: number; to: number; deep: number }[] = [];
  for (let i = 0; i < N; ) { if (kind[i] !== 3) { i++; continue; } let j = i; while (j < N && kind[j] === 3) j++;
    let deep = 0; for (let k = i; k < j; k++) deep = Math.max(deep, L[k][1] - land.raw(L[k][0], L[k][2])); const s0 = i * STEP - 6, s1 = Math.min(j * STEP - 4, len - 12); bridges.push({ from: s0, to: s1, deep }); let h = new Heap(), last: { q: ReturnType<typeof at>; legs: P3[][]; w: number } | null = null, count = 0; const bay = deep > 90 ? 9 : 7, tier = deep > 90 ? 9 : 6.5;
    for (let s = s0; s <= s1; s += bay) {
      const q = at(Math.max(s, 0)), sd = sideOf(q), top = q.p[1] - 0.92, g = land.raw(q.p[0], q.p[2]), H = top - g, m = Math.max(1, Math.ceil(H / tier)), legs: P3[][] = [], X = H > 60 ? [-1.9, -0.85, 0, 0.85, 1.9] : [-1.5, -0.55, 0.55, 1.5], fat = H > 60 ? 0.42 : 0.34;
      for (let t = 0; t <= m; t++) { const y = top - t * tier; legs.push(X.map((x) => { const bat = Math.abs(x) > 1.4 ? 0.125 : Math.abs(x) > 0.3 ? 0.05 : 0, r = x + Math.sign(x) * bat * t * tier; return [q.p[0] + sd[0] * r, y, q.p[2] + sd[2] * r] as P3; })); }
      const lit = (t: number) => sunAt(legs[t][2][0], legs[t][2][1], legs[t][2][2]);
      for (let t = 0; t < m; t++) { const A = legs[t], B = legs[t + 1], w = lit(t); if (land.raw(A[0][0], A[0][2]) > A[0][1] + 2 && land.raw(A[A.length - 1][0], A[A.length - 1][2]) > A[0][1] + 2) break;
        A.forEach((a, i) => h.beam(a, B[i], fat, fat, sd, wood(count + i * 7 + t * 13), w)); const e = A.length - 1; h.beam([A[0][0] - sd[0] * 0.4, A[0][1], A[0][2] - sd[2] * 0.4], [A[e][0] + sd[0] * 0.4, A[e][1], A[e][2] + sd[2] * 0.4], fat, fat * 1.05, up, wood(count + t), w);
        const f = [q.d[0] * 0.26, 0, q.d[2] * 0.26], sh = (p: P3, k: number): P3 => [p[0] + f[0] * k, p[1], p[2] + f[2] * k]; h.beam(sh(A[0], 1), sh(B[e], 1), 0.1, 0.28, up, wood(count + t + 3), w); h.beam(sh(A[e], -1), sh(B[0], -1), 0.1, 0.28, up, wood(count + t + 5), w);
        if (last && last.legs.length > t && last.legs[t].length === A.length) for (const i of [0, e]) { h.beam(last.legs[t][i], A[i], 0.2, 0.26, up, wood(count + i + t * 3), w); if (last.legs.length > t + 1 && (count + t) % 2 === 0) h.beam(last.legs[t][i], B[i], 0.12, 0.24, up, wood(count + i + t * 5), w); } }
      last = { q, legs, w: 0 }; if (++count % 14 === 0) { group.add(h.mesh(fixed)); h = new Heap(); }
    }
    if (h.i.length) group.add(h.mesh(fixed)); i = j; }
  // ---------------------------------------------------------------- cars
  const models: Record<string, THREE.BufferGeometry> = {}; for (const [n, m] of Object.entries(T) as [string, { at: number; nv: number; ni: number; len: number }][]) { const g = new THREE.BufferGeometry(), f = new THREE.InterleavedBuffer(new Float32Array(bin, m.at, m.nv * 6), 6), b = new Uint8Array(bin, m.at, m.nv * 24), s = new Int8Array(bin, m.at, m.nv * 24); g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0)); const nn = new Int8Array(m.nv * 4), c = new Uint8Array(m.nv * 4), k = new Uint8Array(m.nv * 4); for (let i = 0; i < m.nv; i++) for (let j = 0; j < 4; j++) { nn[i * 4 + j] = s[i * 24 + 12 + j]; c[i * 4 + j] = b[i * 24 + 16 + j]; k[i * 4 + j] = b[i * 24 + 20 + j]; } g.setAttribute('aN', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(k, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(bin, m.at + m.nv * 24, m.ni), 1)); g.computeBoundingSphere(); models[n] = g; }
  const cars: { m: THREE.Mesh; len: number; back: number }[] = [], basis = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  function put(m: THREE.Object3D, p: P3, dx: number, dy: number, dz: number) { X.set(dx, dy, dz).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)).normalize(); Y.crossVectors(Z, X); basis.makeBasis(X, Y, Z).setPosition(...p); m.matrixAutoUpdate = false; m.matrix.copy(basis); m.matrixWorldNeedsUpdate = true; }
  /** Makes the train up of these cars; '-' before a name turns the car round. */
  function make(names: string[]) { for (const c of cars) root.remove(c.m); cars.length = 0; let b = 0; for (const n of names) { const t = n.replace('-', ''), m = new THREE.Mesh(models[t], mat(1)); m.userData.turn = n[0] === '-'; const l = T[t].len; cars.push({ m, len: l, back: b + l / 2 }); b += l; root.add(m); } return b; }
  /** Sets its front s m from the west end; way 1: eastwards. */
  function go(s: number, way = 1) { for (const c of cars) { const a = at(s - way * (c.back - c.len * 0.32)), b = at(s - way * (c.back + c.len * 0.32)), k = c.m.userData.turn ? -1 : 1, p: P3 = [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, (a.p[2] + b.p[2]) / 2]; put(c.m, p, (a.p[0] - b.p[0]) * k, (a.p[1] - b.p[1]) * k, (a.p[2] - b.p[2]) * k); (c.m.material as THREE.ShaderMaterial).uniforms.uSunK.value = sunAt(p[0], p[1] + 2, p[2]); } }
  function place(n: string, s: number, side: number, turn = 1) { const q = at(s), m = new THREE.Mesh(models[n], mat(1)), p = off(q, side, 0); p[1] = Math.min(land.at(p[0], p[2]), q.p[1]) - 0.1; put(m, p, q.d[0] * turn, 0, q.d[2] * turn); root.add(m); (m.material as THREE.ShaderMaterial).uniforms.uSunK.value = sunAt(p[0], p[1] + 3, p[2]); return m; }
  // ---------------------------------------------------------------- shadows: seen from the sun
  const R = 4096, rt = new THREE.WebGLRenderTarget(R, R, { depthTexture: new THREE.DepthTexture(R, R, THREE.UnsignedIntType) }), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 3000), sun = new THREE.Vector3(...S.SUN), flat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }), stage = new THREE.Scene();
  function shadow(c: THREE.Vector3, r: number) {
    cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.position.copy(c).addScaledVector(sun, 1500); cam.lookAt(c); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); const kids = [group, ...cars.map((q) => q.m)], old = renderer.getRenderTarget(); for (const k of kids) stage.add(k); stage.overrideMaterial = flat; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(stage, cam); renderer.setRenderTarget(old); for (const k of kids) root.add(k);
    (U.uCastM.value as THREE.Matrix4).makeScale(0.5, 0.5, 0.5).setPosition(0.5, 0.5, 0.5).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); U.uCast.value = rt.depthTexture; U.uCastS.value.set(1 / R, Math.max(0.03, r / R * 1.6));
  }
  shadow(new THREE.Vector3(0, -5000, 0), 10);
  return { at, make, go, place, shadow, bridges, len, models, mat, root, group };
}
