// The picture of the railway (line.ts) and its train (train.ts): bed, sleepers, rails, timber trestles, telegraph poles, a small station, the cars, their exhaust and their shadows.
// Far away everything is drawn roughly; what one comes near to is built then, a piece at a time.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { CanyonLand } from './land';
import * as R from './line';
import * as S from './shaders';
import { type Kind, traffic } from './train';

type P3 = R.P3;
/** near, car: m to the last fully built piece and car; shade: size of the shadow picture (0: none), m it reaches; every: frames from one to the next; puffs: of exhaust. */
const LEVEL = { high: { near: 520, car: 130, shade: 2048, reach: 230, every: 1, puffs: 72 }, low: { near: 260, car: 45, shade: 1024, reach: 120, every: 2, puffs: 40 }, lite: { near: 170, car: 25, shade: 0, reach: 0, every: 9, puffs: 26 } };
const TIMBER: P3[] = [[0.48, 0.36, 0.27], [0.42, 0.31, 0.23], [0.53, 0.41, 0.32], [0.37, 0.27, 0.2]], TIE: P3 = [0.36, 0.28, 0.23], IRON: P3 = [0.52, 0.42, 0.36], STONE: P3 = [0.55, 0.49, 0.43], UP: P3 = [0, 1, 0];
const wood = (i: number) => TIMBER[(Math.imul(Math.round(i), 2654435761) >>> 0) % 4], rough = (i: number) => ((Math.imul(Math.round(i * 97), 2246822519) >>> 0) % 1000) / 1000;

/** Collects beams and strips. */
class Heap {
  private n = 0; private p = new Float32Array(3 * 4096); private a = new Int8Array(4 * 4096); private c = new Uint8Array(4 * 4096); private k = new Uint8Array(2 * 4096); private ix: number[] = [];
  private grow() { const g = <T extends Float32Array | Int8Array | Uint8Array>(o: T): T => { const q = new (o.constructor as new (n: number) => T)(o.length * 2); (q as Float32Array).set(o as Float32Array); return q; }; this.p = g(this.p); this.a = g(this.a); this.c = g(this.c); this.k = g(this.k); }
  quad(a: P3, b: P3, c: P3, d: P3, col: P3, gloss: number, sun: number, ao = 1) {
    if (this.n * 3 + 12 > this.p.length) this.grow(); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = 127 / (Math.hypot(x, y, z) || 1), o = this.n; x *= l; y *= l; z *= l;
    for (const q of [a, b, c, d]) { const i = this.n++; this.p.set(q, i * 3); this.a[i * 4] = x; this.a[i * 4 + 1] = y; this.a[i * 4 + 2] = z; this.a[i * 4 + 3] = sun * 127; this.c[i * 4] = col[0] * 255; this.c[i * 4 + 1] = col[1] * 255; this.c[i * 4 + 2] = col[2] * 255; this.c[i * 4 + 3] = 128; this.k[i * 2] = ao * 255; this.k[i * 2 + 1] = gloss * 255; }
    this.ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** From a to b, w wide (along side), h high; ends: closed. */
  beam(a: P3, b: P3, w: number, h: number, side: P3, col: P3, sun = 1, ends = false, gloss = 0.05) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1, X = dx / l, Y = dy / l, Z = dz / l, t = side[0] * X + side[1] * Y + side[2] * Z; let sx = side[0] - X * t, sy = side[1] - Y * t, sz = side[2] - Z * t; const m = Math.hypot(sx, sy, sz) || 1; sx /= m; sy /= m; sz /= m;
    const ux = sy * Z - sz * Y, uy = sz * X - sx * Z, uz = sx * Y - sy * X, q = (e: P3, i: number, j: number): P3 => [e[0] + sx * i * w + ux * j * h, e[1] + sy * i * w + uy * j * h, e[2] + sz * i * w + uz * j * h], C = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], A = C.map((c) => q(a, c[0], c[1])), B = C.map((c) => q(b, c[0], c[1]));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[j], A[i], B[i], B[j], col, gloss, sun); } if (ends) { this.quad(A[0], A[1], A[2], A[3], col, gloss, sun); this.quad(B[3], B[2], B[1], B[0], col, gloss, sun); }
  }
  mesh(mat: THREE.Material) {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('aN', new THREE.BufferAttribute(this.a.slice(0, n * 4), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(this.c.slice(0, n * 4), 4, true)); g.setAttribute('aK', new THREE.BufferAttribute(this.k.slice(0, n * 2), 2, true));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.ix) : new Uint32Array(this.ix), 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; return m;
  }
}
interface Piece { x: number; y: number; z: number; r: number; far: THREE.Mesh; near: THREE.Mesh | null; build: () => THREE.Mesh }

export async function createRail(renderer: THREE.WebGLRenderer, root: THREE.Group, land: CanyonLand, U: Record<string, { value: any }>, sunAt: (x: number, y: number, z: number) => number, quality: keyof typeof LEVEL) {
  const Q = LEVEL[quality], raw = new Uint8Array((await fetch(`${import.meta.env.BASE_URL}canyon/train.bin.gz`).then((r) => r.arrayBuffer())) as ArrayBuffer), bin = (raw[0] === 31 && raw[1] === 139 ? gunzipSync(raw) : raw).slice().buffer as ArrayBuffer, headN = new DataView(bin).getUint32(0, true);
  const T = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, headN))) as Record<string, [[number, number, number], [number, number, number], number]>;
  const white: P3 = [1, 1, 1], mat = (sun: number) => new THREE.ShaderMaterial({ name: 'canyon-rail', vertexShader: S.RAIL_VERT, fragmentShader: S.RAIL_FRAG, uniforms: { ...U, uSunK: { value: sun }, uTint: { value: new THREE.Vector3(...white) } } }), fixed = mat(-1);
  const pieces: Piece[] = [], always: THREE.Mesh[] = [], group = new THREE.Group(); root.add(group); const add = (m: THREE.Mesh) => { group.add(m); return m; }, hole = R.hole(), inHole = (s: number) => s > hole[0] - 0.01 && s < hole[1] - 0.01;
  // ---------------------------------------------------------------- track
  const sunny = new Map<number, number>(), sunS = (s: number) => { const k = Math.round(s / 10); let v = sunny.get(k); if (v === undefined) { const p = R.at(k * 10).p; sunny.set(k, (v = sunAt(p[0], p[1] + 1, p[2]))); } return v; };
  function track(h: Heap, a: number, e: number, fine: boolean, want: (s: number) => boolean) {
    const D = fine ? 5 : 10;
    for (let s = a; s < e - 0.01; s += D) {
      if (!want(s + D / 2)) continue; const p = R.at(s), q = R.at(Math.min(s + D, e)), sun = sunS(s), br = R.kindAt(s) === 3 || R.kindAt(s + D) === 3, sd = R.sideOf(p);
      for (const r of [-0.755, 0.755]) if (fine) h.beam(R.off(p, r, -0.08), R.off(q, r, -0.08), 0.075, 0.16, sd, IRON, sun, false, 0.6); else h.quad(R.off(p, r - 0.05, 0), R.off(p, r + 0.05, 0), R.off(q, r + 0.05, 0), R.off(q, r - 0.05, 0), IRON, 0.6, sun);
      if (!fine) h.quad(R.off(p, br ? -1.75 : -1.3, -0.17), R.off(p, br ? 1.75 : 1.3, -0.17), R.off(q, br ? 1.75 : 1.3, -0.17), R.off(q, br ? -1.75 : -1.3, -0.17), [0.42, 0.35, 0.3], 0.03, sun);
      if (!br) { const X = [-3.1, -1.75, 1.75, 3.1], Y = [-1.05, -0.32, -0.32, -1.05]; for (let i = 0; i < 3; i++) h.quad(R.off(p, X[i], Y[i]), R.off(p, X[i + 1], Y[i + 1]), R.off(q, X[i + 1], Y[i + 1]), R.off(q, X[i], Y[i]), STONE, 0.03, sun); }
      else for (const r of fine ? [-1.35, -0.8, 0.8, 1.35] : [-1.35, 1.35]) h.beam(R.off(p, r, -0.65), R.off(q, r, -0.65), 0.26, 0.42, sd, wood(s + r * 10), sun);
    }
    if (fine) for (let s = a; s < e; s += 0.66) { if (!want(s)) continue; const q = R.at(s), o = R.off(q, 0, -0.27), sd = R.sideOf(q), w = R.kindAt(s) === 3 ? 1.75 : 1.32, j = (rough(s) - 0.5) * 0.12, t = 0.8 + rough(s + 0.3) * 0.45, c: P3 = [TIE[0] * t, TIE[1] * t, TIE[2] * t]; h.beam([o[0] - sd[0] * (w + j), o[1], o[2] - sd[2] * (w + j)], [o[0] + sd[0] * (w - j), o[1], o[2] + sd[2] * (w - j)], 0.24, 0.2, UP, c, sunS(s), true); }
    for (let s = Math.ceil(a / 48) * 48; s < e; s += 48) { // telegraph
      const q = R.at(s); if (R.kindAt(s) === 3 || R.HOUSES.some((g) => Math.abs(g.s - s) < 14)) continue; const b = R.off(q, -7.5, 0), g = land.at(b[0], b[2]), t = g + 8.4, sd = R.sideOf(q); if (Math.abs(g - q.p[1]) > 9) continue; const w = sunAt(b[0], g + 4, b[2]);
      h.beam([b[0], g - 0.5, b[2]], [b[0] + (rough(s) - 0.5) * 0.5, t, b[2] + (rough(s + 1) - 0.5) * 0.5], 0.26, 0.26, sd, wood(s), w); for (const y of [0.4, 1.1]) h.beam([b[0] - sd[0] * 1.2, t - y, b[2] - sd[2] * 1.2], [b[0] + sd[0] * 1.2, t - y, b[2] + sd[2] * 1.2], 0.12, 0.14, UP, wood(s + 1), w);
    }
  }
  const piece = (build: (fine: boolean) => THREE.Mesh) => { const far = add(build(false)), b = far.geometry.boundingSphere!; pieces.push({ x: b.center.x, y: b.center.y, z: b.center.z, r: b.radius, far, near: null, build: () => build(true) }); };
  for (let c = 0; c < R.LEN - 10; c += 200) piece((fine) => { const h = new Heap(); track(h, c, Math.min(c + 200, R.LEN - 10), fine, (s) => !inHole(s)); return h.mesh(fixed); });
  // ---------------------------------------------------------------- trestles
  const span: THREE.Mesh[] = [], stub: THREE.Mesh[] = [];
  for (const b of R.bridges) {
    const at = R.bents(b), tall = b.deep > 60, X = R.posts(tall), fat = tall ? 0.42 : 0.34, tier = R.tierOf(b), E = X.length - 1;
    const section = (i0: number, i1: number, fine: boolean) => {
      const h = new Heap(); let last: { legs: P3[][]; s: number } | null = null;
      for (let i = Math.max(0, i0 - 1); i < i1; i++) {
        const q = R.at(at[i]), sd = R.sideOf(q), top = q.p[1] - R.DECK, H = top - land.raw(q.p[0], q.p[2]), m = Math.max(1, Math.ceil((H + 1) / tier)), legs: P3[][] = []; for (let t = 0; t <= m; t++) legs.push(X.map((x) => { const r = R.lean(x, t * tier); return [q.p[0] + sd[0] * r, top - t * tier, q.p[2] + sd[2] * r] as P3; }));
        const mid = (y: number) => sunAt(q.p[0], y, q.p[2]), s0 = mid(top), s1 = mid(top - H * 0.5), s2 = mid(top - H * 0.92), joined = last && at[i] - last.s < R.bayOf(b) * 1.6;
        if (i >= i0) for (let t = 0; t < m; t++) {
          const A = legs[t], B = legs[t + 1]; if (land.raw(A[0][0], A[0][2]) > A[0][1] + 2 && land.raw(A[E][0], A[E][2]) > A[0][1] + 2) break; const u = t / m, w = u < 0.5 ? s0 + (s1 - s0) * u * 2 : s1 + (s2 - s1) * (u * 2 - 1), n = i * 31 + t * 7;
          A.forEach((a, k) => { if (fine || k === 0 || k === E || (tall && k === 2)) h.beam(a, B[k], fat, fat, sd, wood(n + k), w); });
          h.beam([A[0][0] - sd[0] * 0.4, A[0][1], A[0][2] - sd[2] * 0.4], [A[E][0] + sd[0] * 0.4, A[E][1], A[E][2] + sd[2] * 0.4], fat, fat * 1.05, UP, wood(n + 9), w);
          const f = [q.d[0] * 0.26, 0, q.d[2] * 0.26], sh = (p: P3, k: number): P3 => [p[0] + f[0] * k, p[1], p[2] + f[2] * k]; h.beam(sh(A[0], 1), sh(B[E], 1), 0.1, 0.28, UP, wood(n + 3), w); if (fine) h.beam(sh(A[E], -1), sh(B[0], -1), 0.1, 0.28, UP, wood(n + 5), w);
          if (joined && last!.legs.length > t) for (const k of [0, E]) { if (fine || t % 2 === 0) h.beam(last!.legs[t][k], A[k], 0.2, 0.26, UP, wood(n + k), w); if (fine && last!.legs.length > t + 1 && (i + t) % 2 === 0) h.beam(last!.legs[t][k], B[k], 0.12, 0.24, UP, wood(n + k + 1), w); }
        }
        last = { legs, s: at[i] };
      }
      return h.mesh(fixed);
    };
    for (let i = 0; i < at.length; i += 6) { const e = Math.min(i + 6, at.length); piece((fine) => section(i, e, fine)); }
    for (const o of b.open) { // a truss over the opening
      const h = new Heap(), n = 8, P = (k: number) => R.at(o[0] + ((o[1] - o[0]) * k) / n), y0 = -R.DECK - 0.1, y1 = -R.TRUSS + 0.4;
      for (let k = 0; k <= n; k++) { const p = P(k), sd = R.sideOf(p), w = sunS(o[0]), q = k < n ? P(k + 1) : null; for (const x of [-1.9, 1.9]) { h.beam(R.off(p, x, y0), R.off(p, x, y1), 0.3, 0.3, sd, wood(k + x), w); if (q) { h.beam(R.off(p, x, y0), R.off(q, x, y0), 0.34, 0.4, sd, wood(k), w); h.beam(R.off(p, x, y1), R.off(q, x, y1), 0.34, 0.42, sd, wood(k + 2), w); h.beam(R.off(p, x, k < n / 2 ? y0 : y1), R.off(q, x, k < n / 2 ? y1 : y0), 0.24, 0.32, sd, wood(k + 5), w); } } for (const y of [y0, y1]) h.beam(R.off(p, -2.1, y), R.off(p, 2.1, y), 0.28, 0.34, UP, wood(k + 7), w); if (q) h.beam(R.off(p, -1.9, y1), R.off(q, 1.9, y1), 0.12, 0.2, UP, wood(k + 8), w); }
      const last = o === hole; if (last) track(h, o[0], o[1], true, () => true); const m = add(h.mesh(fixed)); if (last) span.push(m); else always.push(m);
      if (last) { // what is left of it: beams and rails that hang into the gap
        const j = new Heap(); for (const [e, w] of [[o[0], 1], [o[1], -1]] as const) for (let k = 0; k < 11; k++) { const x = -1.8 + (k % 5) * 0.9, l = 1.6 + rough(k + e) * 4.6, d = rough(k * 3 + e) * l * 0.75, iron = k > 8; if (iron) { const r = k === 9 ? -0.755 : 0.755; j.beam(R.off(R.at(e), r, -0.08), R.off(R.at(e + w * 5), r + 0.3, -1.2), 0.075, 0.16, UP, IRON, 1, true, 0.6); j.beam(R.off(R.at(e + w * 5), r + 0.3, -1.2), R.off(R.at(e + w * 8), r + 0.7, -4), 0.075, 0.16, UP, IRON, 1, true, 0.6); } else j.beam(R.off(R.at(e - w * 0.3), x, k % 3 ? -0.65 : -4.5), R.off(R.at(e + w * l), x + rough(k) - 0.5, (k % 3 ? -0.65 : -4.5) - d), 0.26, 0.3, UP, wood(k), 1, true); }
        const q = add(j.mesh(fixed)); q.visible = false; stub.push(q);
      }
    }
  }
  // ---------------------------------------------------------------- cars, station
  const shapes: Record<string, THREE.BufferGeometry[]> = {}; for (const [n, m] of Object.entries(T)) shapes[n] = [m[0], m[1]].map(([a, nv, ni]) => {
    const g = new THREE.BufferGeometry(); let o = 4 + headN + a; g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(bin, o, nv * 4), 4)); o += nv * 8; g.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(bin, o, nv * 4), 4, true)); o += nv * 4; g.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(bin, o, nv * 4), 4, true)); o += nv * 4;
    g.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(bin, o, nv * 2), 2, true)); o += (nv * 2 + 3) & ~3; g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, o, ni), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3000, 0), 12500); return g; });
  const basis = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), MM = 0.001;
  function put(m: THREE.Object3D, p: P3, d: P3) { X.set(...d).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)).normalize(); Y.crossVectors(Z, X); basis.makeBasis(X, Y, Z).scale(new THREE.Vector3(MM, MM, MM)).setPosition(...p); m.matrix.copy(basis); m.matrixWorld.copy(basis); }
  const car = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat(1)); m.matrixAutoUpdate = false; m.visible = false; return add(m); };
  const slots = Array.from({ length: 16 }, () => car(shapes.box[1])), houses = R.HOUSES.map((h) => { const q = R.at(h.s), p = R.off(q, h.side, 0), m = car(shapes[h.name][0]); p[1] = h.y; put(m, p, [-q.d[0], 0, -q.d[2]]); (m.material as THREE.ShaderMaterial).uniforms.uSunK.value = sunAt(p[0], p[1] + 3, p[2]); m.visible = true; return { m, h, p }; });
  // ---------------------------------------------------------------- exhaust and headlight
  const N = Q.puffs + 2, pos = new Float32Array(N * 3), look = new Float32Array(N * 3), vel = new Float32Array(N * 3), age = new Float32Array(N).fill(99), pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); pg.setAttribute('aLook', new THREE.BufferAttribute(look, 3).setUsage(THREE.DynamicDrawUsage));
  const puffM = new THREE.ShaderMaterial({ name: 'canyon-puff', vertexShader: S.PUFF_VERT, fragmentShader: S.PUFF_FRAG, uniforms: { ...U, uHigh: { value: 720 } }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), puffs = new THREE.Points(pg, puffM); puffs.frustumCulled = false; puffs.matrixAutoUpdate = false; puffs.renderOrder = 5; group.add(puffs);
  const STACK: Record<string, [x: number, y: number][]> = { a: [[-0.6, 4.65], [0.9, 4.65]], b: [[-2.2, 4.35], [-0.6, 4.35]], c: [[2.9, 5], [3.6, 5]], d: [[3, 3.45], [-3, 3.45]] }, LAMP: Record<string, [number, number]> = { a: [7.95, 2.78], b: [7.45, 3.13], c: [7.1, 4.28], d: [6.45, 3.12] }; let nextPuff = 0, puffT = 0; const LIFE = 2.6, v = new THREE.Vector3(), size = new THREE.Vector2();
  function smoke(dt: number, seen: boolean) {
    puffT += dt; const every = LIFE / Q.puffs, lead = slots[0], engines = traffic.cars.filter((c) => STACK[c.kind]).length;
    if (seen) while (puffT > every) { puffT -= every; const i = nextPuff++ % Q.puffs, e = engines > 1 && i % 2 ? 1 : 0, st = STACK[traffic.cars[e].kind], [sx, sy] = st[(i >> 1) % 2]; v.set(sx / MM, sy / MM, 0).applyMatrix4(slots[e].matrixWorld); const d = traffic.place(traffic.cars[0]).d, l = Math.hypot(...d), w = traffic.v * 0.35; pos.set([v.x, v.y, v.z], i * 3); vel.set([(d[0] / l) * w + (Math.random() - 0.5) * 2, 4.2 + Math.random() * 1.6, (d[2] / l) * w + (Math.random() - 0.5) * 2], i * 3); age[i] = puffT; for (const c of [0, 2]) pos[i * 3 + c] += (d[c] / l) * -traffic.v * 0.65 * Math.random() * every; } else puffT = 0;
    for (let i = 0; i < Q.puffs; i++) { const a = (age[i] += dt), k = a / LIFE; if (k > 1) { look[i * 3 + 1] = 0; continue; } const f = Math.exp(-dt * 0.9); for (let c = 0; c < 3; c++) { pos[i * 3 + c] += vel[i * 3 + c] * dt; vel[i * 3 + c] *= f; } look[i * 3] = 1.5 + 7.5 * k ** 0.8; look[i * 3 + 1] = 0.6 * (1 - k) ** 1.5; }
    const g = LAMP[traffic.cars[0].kind]; v.set(g[0] / MM, g[1] / MM, 0).applyMatrix4(lead.matrixWorld); for (const [j, z, a] of [[0, 1.7, 0.95], [1, 7, 0.24]] as const) { const i = Q.puffs + j; pos.set([v.x, v.y, v.z], i * 3); look.set([z * (j ? 1 + 1.6 * U.uAirK.value[2] : 1), seen ? a : 0, 1], i * 3); } U.uBeamP.value.set(v.x, v.y, v.z, seen ? U.uAirK.value[2] * 2.2 : 0); U.uBeamD.value.set(0.985, -0.17, 0).transformDirection(lead.matrixWorld);
    pg.attributes.position.needsUpdate = pg.attributes.aLook.needsUpdate = true; renderer.getDrawingBufferSize(size); puffM.uniforms.uHigh.value = size.y; puffs.visible = seen || look.some((q, i) => i % 3 === 1 && q > 0);
  }
  // ---------------------------------------------------------------- shadows: the railway seen from the sun
  const none = new THREE.DataTexture(new Uint8Array(4).fill(renderer.capabilities.reversedDepthBuffer ? 0 : 255), 1, 1); none.needsUpdate = true; U.uCast.value = none; const rt = Q.shade ? new THREE.WebGLRenderTarget(Q.shade, Q.shade, { depthTexture: new THREE.DepthTexture(Q.shade, Q.shade, THREE.FloatType) }) : null, cam = new THREE.OrthographicCamera(-Q.reach, Q.reach, Q.reach, -Q.reach, 1, 3200), sunV = new THREE.Vector3().fromArray(U.SUN.value), stage = new THREE.Scene(); stage.matrixWorldAutoUpdate = false;
  stage.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }); cam.updateProjectionMatrix(); const mid = new THREE.Vector3(1e9, 0, 0), want = new THREE.Vector3(); let frame = 0, cast = false, fresh = 0;
  function shadow(eye: THREE.Vector3, built: boolean) {
    if (!rt) return; frame++; if (frame % 8 === 1) { let best = 1e12; for (let s = 0; s < R.LEN; s += 40) { const p = R.at(s).p, d = (p[0] - eye.x) ** 2 + (p[1] - eye.y) ** 2 + (p[2] - eye.z) ** 2; if (d < best) best = d, want.set(...p); } const on = best < 900 ** 2; if (on !== cast) { cast = on; mid.x = 1e9; if (!on) U.uCast.value = none; } }
    if (!cast) return; const moved = mid.distanceTo(want) > 12, c = traffic.here ? traffic.place(traffic.cars[traffic.cars.length >> 1]).p : null, live = !!c && traffic.v > 0 && Math.hypot(c[0] - want.x, c[2] - want.z) < Q.reach + 110; if (!moved && !built && !(live && frame % Q.every === 0) && fresh > 0) { fresh--; return; } fresh = 90; if (moved) mid.copy(want);
    cam.position.copy(mid).addScaledVector(sunV, 1600); cam.lookAt(mid); cam.updateMatrixWorld(); stage.children = group.children.filter((m) => m !== puffs && m.visible); const old = renderer.getRenderTarget(), auto = renderer.info.autoReset; renderer.info.autoReset = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(stage, cam); renderer.setRenderTarget(old); renderer.info.autoReset = auto; stage.children = [];
    (U.uCastM.value as THREE.Matrix4).makeScale(0.5, 0.5, cam.reversedDepth ? 1 : 0.5).setPosition(0.5, 0.5, cam.reversedDepth ? 0 : 0.5).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse); U.uCast.value = rt.depthTexture; U.uCastS.value.set(1 / Q.shade, Math.max(0.05, (Q.reach / Q.shade) * 1.7));
  }
  let made = -1;
  return {
    /** Each frame. all: build whatever is near at once (after a jump). */
    update(dt: number, camera: THREE.PerspectiveCamera, all: boolean) {
      const e = camera.position; let built = false, best: Piece | null = null, bd = Infinity;
      for (const p of pieces) { const d = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z) - p.r; if (p.near) { if (d > Q.near * 1.5) { group.remove(p.near); p.near.geometry.dispose(); p.near = null; } } else if (d < Q.near) { if (all) { p.near = add(p.build()); built = true; } else if (d < bd) bd = d, best = p; } const n = !!p.near && d < Q.near * 1.1; if (p.near) p.near.visible = n; p.far.visible = !n; }
      if (best) { best.near = add(best.build()); best.far.visible = false; built = true; }
      if (span[0].visible === traffic.broken) { span[0].visible = !traffic.broken; stub[0].visible = traffic.broken; built = true; }
      if (!traffic.held) traffic.update(dt);
      if (made !== traffic.made) { made = traffic.made; slots.forEach((m, i) => { const c = traffic.cars[i]; if (c) (m.material as THREE.ShaderMaterial).uniforms.uTint.value.set(...c.tint); }); }
      let close = Infinity; slots.forEach((m, i) => { const c = traffic.cars[i]; m.visible = !!c && traffic.here; if (!m.visible) return; const q = traffic.place(c), d = Math.hypot(q.p[0] - e.x, q.p[1] - e.y, q.p[2] - e.z); close = Math.min(close, d); m.geometry = shapes[c.kind as Kind][d < Q.car ? 0 : 1]; put(m, q.p, q.d); if (d < 3000 && (frame + i) % 6 === 0 || all) (m.material as THREE.ShaderMaterial).uniforms.uSunK.value = sunAt(q.p[0], q.p[1] + 2.5, q.p[2]); });
      for (const h of houses) { const d = Math.hypot(h.p[0] - e.x, h.p[1] - e.y, h.p[2] - e.z); h.m.geometry = shapes[h.h.name][d < Q.car * 1.4 ? 0 : 1]; h.m.visible = d < 4000; }
      smoke(dt, traffic.here && close < 1500); if (!rt) frame++; shadow(e, built);
    },
    dispose() { root.remove(group); for (const m of group.children) { const q = m as THREE.Mesh; q.geometry.dispose(); if (q.material !== fixed) (q.material as THREE.Material).dispose(); } Object.values(shapes).flat().forEach((g) => g.dispose()); fixed.dispose(); none.dispose(); rt?.depthTexture?.dispose(); rt?.dispose(); (stage.overrideMaterial as THREE.Material).dispose(); },
  };
}
