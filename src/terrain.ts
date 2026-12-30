// Land drawn in squares that get finer close by, each with a hem against gaps to its neighbours. Used by the canyon and the ruined city.
import * as THREE from 'three';

interface Piece { key: string; x: number; z: number; size: number; mesh: THREE.Mesh | null; kids: Piece[] | null; used: number; lo: number; hi: number }
/** grid: squares a side of a piece; leaf: m, the smallest piece; near: a piece is split closer than this many times its size (may change on the way). top: m, no land is higher. */
export interface SquareLevel { grid: number; leaf: number; near: number }
export class Squares {
  pieces = 0; /** Shows what c needs; budget: ms for new pieces (Infinity: all at once). */ look: (c: THREE.Vector3, budget: number) => void; dispose: () => void;
  constructor(root: THREE.Group, land: { at(x: number, z: number): number; raw(x: number, z: number): number }, mat: THREE.Material, Q: SquareLevel, top = 1600) { const made = squares(this, root, land, mat, Q, top); this.look = made.ground; this.dispose = made.dispose; }
}
function squares(self: Squares, root: THREE.Group, land: { at(x: number, z: number): number; raw(x: number, z: number): number }, mat: THREE.Material, Q: SquareLevel, top: number) {
  const grid = Q.grid;
  const g = () => grid; const index = hem(grid);
  function hem(n: number) {
    const w = n + 1, ix: number[] = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    const edge = [(i: number) => i, (i: number) => i * w + n, (i: number) => n * w + n - i, (i: number) => (n - i) * w]; edge.forEach((e, s) => { const o = w * w + s * w; for (let i = 0; i < n; i++) ix.push(e(i), e(i + 1), o + i, e(i + 1), o + i + 1, o + i); }); return new THREE.BufferAttribute(new Uint16Array(ix), 1);
  }
  const free: THREE.Mesh[] = [];
  function build(p: Piece) {
    const n = g(), w = n + 1, c = p.size / n, H = new Float32Array((n + 3) ** 2), fine = c < 4.5; let k = 0;
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) H[k++] = fine ? land.at(p.x + i * c, p.z + j * c) : land.raw(p.x + i * c, p.z + j * c);
    let m = free.pop(); if (!m) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array((w * w + 4 * w) * 3), 3)); q.setAttribute('normal', new THREE.BufferAttribute(new Int8Array((w * w + 4 * w) * 4), 4, true)); q.setIndex(index); q.boundingSphere = new THREE.Sphere(); m = new THREE.Mesh(q, mat); m.matrixAutoUpdate = false; root.add(m); self.pieces++; }
    const q = m.geometry, P = (q.attributes.position as THREE.BufferAttribute).array as Float32Array, N = (q.attributes.normal as THREE.BufferAttribute).array as Int8Array; p.lo = Infinity; p.hi = -Infinity; k = 0;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++, k++) {
      const o = (j + 1) * (n + 3) + i + 1, y = H[o], gx = (H[o + 1] - H[o - 1]) / (2 * c), gz = (H[o + n + 3] - H[o - n - 3]) / (2 * c), l = 127 / Math.hypot(gx, 1, gz); P[k * 3] = i * c; P[k * 3 + 1] = y; P[k * 3 + 2] = j * c; N[k * 4] = -gx * l; N[k * 4 + 1] = l; N[k * 4 + 2] = -gz * l; if (y < p.lo) p.lo = y; if (y > p.hi) p.hi = y;
    }
    const drop = c * 2.5 + 1, at = [(i: number) => i, (i: number) => i * w + n, (i: number) => n * w + n - i, (i: number) => (n - i) * w]; for (const e of at) for (let i = 0; i < w; i++, k++) { const o = e(i); P[k * 3] = P[o * 3]; P[k * 3 + 1] = P[o * 3 + 1] - drop; P[k * 3 + 2] = P[o * 3 + 2]; N[k * 4] = N[o * 4]; N[k * 4 + 1] = N[o * 4 + 1]; N[k * 4 + 2] = N[o * 4 + 2]; }
    q.attributes.position.needsUpdate = q.attributes.normal.needsUpdate = true; q.boundingSphere!.center.set(p.size / 2, (p.lo + p.hi) / 2, p.size / 2); q.boundingSphere!.radius = Math.hypot(p.size * 0.7072, (p.hi - p.lo) / 2 + drop); m.position.set(p.x, 0, p.z); m.updateMatrix(); m.visible = false; p.mesh = m;
  }
  const ROOT = Q.leaf * 128, tops = new Map<string, Piece>(), piece = (x: number, z: number, size: number): Piece => ({ key: '', x, z, size, mesh: null, kids: null, used: 0, lo: 0, hi: top });
  let tick = 0, waiting: { p: Piece; d: number }[] = [];
  const away = (p: Piece, c: THREE.Vector3) => { const dx = Math.max(p.x - c.x, 0, c.x - p.x - p.size), dz = Math.max(p.z - c.z, 0, c.z - p.z - p.size), dy = p.mesh ? Math.max(c.y - p.hi, 0, p.lo - c.y) : 0; return Math.hypot(dx, dy, dz); };
  const drop = (p: Piece) => { if (p.kids) p.kids.forEach(drop); p.kids = null; if (p.mesh) { p.mesh.visible = false; free.push(p.mesh); p.mesh = null; } };
  /** Shows p, or its quarters where they are closer and ready. */
  function show(p: Piece, c: THREE.Vector3) {
    p.used = tick; const d = away(p, c); if (!p.mesh) { waiting.push({ p, d: d / p.size }); return; }
    if (p.size > Q.leaf && d < Q.near * p.size) {
      const s = p.size / 2; p.kids ??= [piece(p.x, p.z, s), piece(p.x + s, p.z, s), piece(p.x, p.z + s, s), piece(p.x + s, p.z + s, s)]; let ready = true;
      for (const k of p.kids) if (!k.mesh) { ready = false; waiting.push({ p: k, d: away(k, c) / k.size }); } if (ready) { p.mesh.visible = false; for (const k of p.kids) show(k, c); return; } p.kids.forEach((k) => hide(k));
    } else if (p.kids && d > Q.near * p.size * 1.25) { p.kids.forEach(drop); p.kids = null; } else p.kids?.forEach((k) => hide(k));
    p.mesh.visible = true;
  }
  const hide = (p: Piece) => { if (p.mesh) p.mesh.visible = false; p.kids?.forEach(hide); };
  function ground(c: THREE.Vector3, budget: number) {
    const go = () => { tick++; waiting = []; const i = Math.floor(c.x / ROOT), j = Math.floor(c.z / ROOT); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = `${i + a},${j + b}`; let p = tops.get(k); if (!p) tops.set(k, (p = piece((i + a) * ROOT, (j + b) * ROOT, ROOT))); show(p, c); } for (const [k, p] of tops) if (p.used !== tick) { drop(p); tops.delete(k); } };
    go(); if (!waiting.length) return; const t0 = performance.now(); waiting.sort((a, b) => a.d - b.d);
    if (budget === Infinity) { for (let r = 0; r < 14 && waiting.length; r++) { for (const w of waiting) if (!w.p.mesh) build(w.p); go(); } return; }
    for (const w of waiting) { if (!w.p.mesh) build(w.p); if (performance.now() - t0 > budget) break; }
  }
  return { ground, dispose() { const all = (p: Piece) => { p.mesh?.geometry.dispose(); p.kids?.forEach(all); }; tops.forEach(all); for (const m of free) m.geometry.dispose(); } };
}
