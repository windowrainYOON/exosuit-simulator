// Small reactors in the gaps between the plates (user, 2027-01-02: not in the middle of a plate; room is made along the joint and the light sits down in it).
// A `cut` opens the two plates along their joint: what lies over the slot is really gone (`aSlot`, see paint.ts), walls and a floor go down from the edge, the lens lies on the floor. A `lie` rests in a gap the
// armour has anyway (between the vertebrae, behind the calf), a ring in the hollow of a joint's disc. Everything hangs on the model's own bones. Own layout for this armour, no film suit's.
// Their light is a reward's (rewards.ts, `REACTORS`); they burn brighter the harder he thrusts (`power`).
import * as THREE from 'three';

type From = 'x' | 'z' | '-z';
/** a, b: the ends of the slot as seen from `from` ([x or z, y], m, rest pose, left side; `once`: in the middle, not mirrored). */
type Slot = { from: From; a: [number, number]; b: [number, number]; lie?: boolean; once?: boolean; w?: number };
export const SLOTS: Record<string, Slot> = {
  temple: { from: 'x', a: [0.0755, 1.65], b: [0.0665, 1.622] }, collar: { from: 'z', a: [0.066, 1.4335], b: [0.13, 1.4345] }, breast: { from: 'z', a: [0.0135, 1.384], b: [0.0125, 1.345] },
  belly1: { from: 'z', a: [0.067, 1.17], b: [0.041, 1.147] }, belly2: { from: 'z', a: [0.0625, 1.092], b: [0.041, 1.069] }, belt: { from: 'z', a: [0.0885, 1.002], b: [0.088, 0.97] },
  capfore: { from: 'x', a: [0.0215, 1.38], b: [0.0155, 1.347] }, capback: { from: 'x', a: [-0.0675, 1.39], b: [-0.0645, 1.355] }, arm1: { from: 'x', a: [0.004, 1.125], b: [0.0175, 1.096] }, arm2: { from: 'x', a: [-0.037, 1.119], b: [-0.01, 1.095] },
  chevron: { from: '-z', a: [0.036, 1.2805], b: [0.009, 1.29] }, hip: { from: '-z', a: [0.12, 0.999], b: [0.086, 0.992] },
  spine1: { from: '-z', a: [-0.0155, 1.206], b: [0.0155, 1.206], lie: true, once: true }, spine2: { from: '-z', a: [-0.0155, 1.157], b: [0.0155, 1.157], lie: true, once: true }, spine3: { from: '-z', a: [-0.0155, 1.109], b: [0.0155, 1.109], lie: true, once: true }, spine4: { from: '-z', a: [-0.0155, 1.061], b: [0.0155, 1.061], lie: true, once: true },
  thigh: { from: 'x', a: [0.1275, 0.845], b: [0.1265, 0.795] }, thighb: { from: 'x', a: [-0.0405, 0.738], b: [-0.0405, 0.695] }, knee: { from: 'z', a: [0.127, 0.5125], b: [0.163, 0.5125] },
  shin: { from: 'z', a: [0.1775, 0.335], b: [0.1765, 0.293] }, shinin: { from: 'z', a: [0.134, 0.335], b: [0.1355, 0.293] }, calf: { from: 'x', a: [-0.0015, 0.4], b: [-0.0025, 0.345] }, calfb: { from: '-z', a: [0.1575, 0.311], b: [0.1565, 0.275], lie: true },
  foot: { from: 'x', a: [0.069, 0.0595], b: [0.045, 0.075] }, heel: { from: '-z', a: [0.193, 0.0468], b: [0.16, 0.0462] },
};
/** Rings in the hollows of the joints' discs: x of the hub's face, z, y, radius. */
export const RINGS = { hip: [0.2212, -0.003, 0.93, 0.0145], knee: [0.225, 0.0275, 0.5115, 0.0125], elbow: [0.3745, -0.0378, 1.1975, 0.0085], ankle: [0.2382, -0.0098, 0.1008, 0.009] };
/** Half the width of a slot, how far down its floor is, how far the cut reaches to both sides of the surface, m. */
export const W = 0.0052, DEEP = 0.0068, REACH = 0.011;
export interface Placed { name: string; c: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; n: THREE.Vector3; half: number; w: number; kind: 'cut' | 'lie' | 'ring'; /** height of the surface at each corner of the outline */ top: number[] }
/** The outline: pointed ends, as the plates are cut; corners also along the sides so that it follows the curve of the plate. */
export function outline(half: number, w: number): [number, number][] {
  const o: [number, number][] = [], n = 6, s = half - w; o.push([half, 0]); for (let i = 0; i <= n; i++) o.push([s - (2 * s * i) / n, w]); o.push([-half, 0]); for (let i = 0; i <= n; i++) o.push([-s + (2 * s * i) / n, -w]); return o;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where a line meets the mesh first (only the triangles of `tris`). */
function meet(P: ArrayLike<number>, tris: number[], o: THREE.Vector3, d: THREE.Vector3, far = 1) {
  const ray = new THREE.Ray(o, d), a = V(), b = V(), c = V(), h = V(); let best = far; const out = { t: Infinity, tri: -1, n: V() };
  for (let i = 0; i < tris.length; i += 3) { const [p, q, r] = [tris[i], tris[i + 1], tris[i + 2]]; a.fromArray(P as number[], p * 3); b.fromArray(P as number[], q * 3); c.fromArray(P as number[], r * 3); if (!ray.intersectTriangle(a, b, c, false, h)) continue; const t = h.distanceTo(o); if (t < best) { best = out.t = t; out.tri = i; out.n.copy(b).sub(a).cross(c.sub(a)).normalize(); } }
  return out.tri < 0 ? null : out;
}
/** Finds the slots on the mesh itself (positions as plain numbers, its triangles), so nothing has to be measured again when the model changes a little. */
export function place(P: ArrayLike<number>, index: ArrayLike<number>): Placed[] {
  const mids = [] as { name: string; s: Slot | null; r?: number[]; m: number }[]; for (const [name, s] of Object.entries(SLOTS)) for (const m of s.once ? [1] : [1, -1]) mids.push({ name, s, m }); for (const [name, r] of Object.entries(RINGS)) for (const m of [1, -1]) mids.push({ name: `ring ${name}`, s: null, r, m });
  const DIR = { x: V(1, 0, 0), z: V(0, 0, 1), '-z': V(0, 0, -1) }, seat = mids.map(({ s, r, m }) => { const f = s?.from ?? 'x', d = DIR[f].clone(); if (f === 'x') d.x = m; const at = (q: number[]) => (f === 'x' ? V(0, q[1], q[0]) : V(m * q[0], q[1], 0)); return { d, a: at(s?.a ?? r!.slice(1)), b: at(s?.b ?? r!.slice(1)) }; });
  // the triangles near each one, as seen from its side; what hides it from there (a hand before the hip) is left out by the limits of LOOK
  const near: number[][] = mids.map(() => []), q = [V(), V(), V()];
  const mid = seat.map((e) => e.a.clone().add(e.b).multiplyScalar(0.5)), R = seat.map((e, k) => e.a.distanceTo(e.b) / 2 + 0.02 + (mids[k].r ? 0.02 : 0));
  for (let i = 0; i < index.length; i += 3) { for (let c = 0; c < 3; c++) q[c].fromArray(P as number[], index[i + c] * 3);
    for (let k = 0; k < mids.length; k++) { const e = seat[k], x = e.d.x !== 0, o = mid[k], r = R[k]; if (Math.min(q[0].y, q[1].y, q[2].y) > o.y + r || Math.max(q[0].y, q[1].y, q[2].y) < o.y - r) continue; const g = x ? q.map((t) => t.z - o.z) : q.map((t) => t.x - o.x); if (Math.min(...g) > r || Math.max(...g) < -r) continue; if (x) { const s = q[0].x * e.d.x; if (s < 0.02 || (s > (o.y < 1.05 && o.y > 0.7 ? 0.25 : 1))) continue; } else if (q[0].z * e.d.z < -0.02) continue; near[k].push(index[i], index[i + 1], index[i + 2]); } }
  return mids.map(({ name, s, r, m }, k) => {
    const e = seat[k], hit = (p: THREE.Vector3) => { const o = p.clone().addScaledVector(e.d, 0.6), h = meet(P, near[k], o, e.d.clone().negate()); if (!h) throw new Error(`reactors: no plate at ${name}`); return o.addScaledVector(e.d, -h.t); };
    if (r) { const c = V(m * r[0], r[2], r[1]); return { name, c, u: V(0, 1, 0), v: V(0, 1, 0).cross(e.d), n: e.d, half: r[3], w: r[3] * 0.2, kind: 'ring', top: [] }; }
    const L = e.b.clone().sub(e.a), side = L.clone().cross(e.d).normalize(), w = s!.w ?? W, pts = [0.1, 0.3, 0.5, 0.7, 0.9].flatMap((t) => [-1, 1].map((z) => hit(e.a.clone().addScaledVector(L, t).addScaledVector(side, z * w * 1.6))));
    // the plane through the plates on both sides of the joint
    const A = pts.filter((_, i) => i % 2 === 0), B = pts.filter((_, i) => i % 2 === 1), mean = (l: THREE.Vector3[]) => l.reduce((t, p) => t.add(p), V()).divideScalar(l.length), u = A[0].clone().add(B[0]).sub(A[4]).sub(B[4]).normalize(), across = mean(B).sub(mean(A)), n = s!.lie ? e.d.clone() : u.clone().cross(across).normalize(); if (n.dot(e.d) < 0) n.negate();
    u.addScaledVector(n, -u.dot(n)).normalize(); const v = n.clone().cross(u), c = mean(pts), half = (L.length() / Math.max(0.5, Math.abs(u.dot(L.clone().normalize())))) / 2; if (s!.lie) { const d = pts.map((p) => p.dot(n)).sort((x, y) => x - y)[5]; c.addScaledVector(n, d - c.dot(n)); }
    const top = outline(half, w).map(([x, y]) => { if (s!.lie) return 0; const o = c.clone().addScaledVector(u, x).addScaledVector(v, y).addScaledVector(n, REACH), h = meet(P, near[k], o, n.clone().negate(), 2 * REACH); return h ? REACH - h.t : 0; });
    return { name, c, u, v, n, half, w, kind: s!.lie ? 'lie' : 'cut', top };
  });
}
/** Opens the plates: every triangle that a slot touches gets corners of its own which know where they are in it (along, across, height, half its length); by the breastbone and the backbone one triangle can lie under two (`slot2`). twice: under more, must be 0. Returns the new geometry's index and source corners. */
export function cutOut(P: ArrayLike<number>, index: ArrayLike<number>, list: Placed[]) {
  const cuts = list.filter((s) => s.kind === 'cut'), idx = Array.from(index), from: number[] = [], slot: number[] = [], slot2: number[] = [], q = [V(), V(), V()], d = V(), first = P.length / 3; let twice = 0;
  for (let i = 0; i < idx.length; i += 3) { for (let c = 0; c < 3; c++) q[c].fromArray(P as number[], idx[i + c] * 3); let was = 0;
    for (const s of cuts) { const r = s.half + 0.03; if (q.every((p) => Math.abs(p.y - s.c.y) > r || Math.abs(p.x - s.c.x) > r + 0.02) && Math.min(...q.map((p) => p.distanceTo(s.c))) > 0.06) continue;
      const l = q.map((p) => { d.copy(p).sub(s.c); return [d.dot(s.u), d.dot(s.v), d.dot(s.n)]; }), lo = (k: number) => Math.min(l[0][k], l[1][k], l[2][k]), hi = (k: number) => Math.max(l[0][k], l[1][k], l[2][k]), m = 0.0015; if (lo(0) > s.half + m || hi(0) < -s.half - m || lo(1) > s.w + m || hi(1) < -s.w - m || lo(2) > REACH || hi(2) < -REACH) continue;
      if (was === 2) { twice++; continue; } if (++was === 2) { const o = slot2.length - 12; for (let c = 0; c < 3; c++) slot2.splice(o + c * 4, 4, l[c][0], l[c][1], l[c][2], s.half); continue; } for (let c = 0; c < 3; c++) { slot2.push(9, 9, 9, 0); from.push(idx[i + c]); slot.push(l[c][0], l[c][1], l[c][2], s.half); idx[i + c] = first + from.length - 1; } } }
  return { idx, from, slot, slot2, twice };
}
export const LIGHT = { uReactor: { value: new THREE.Color(0.32, 0.72, 1) }, uPower: { value: 1 }, /** how far each plate is open (check.ts) */ uLift: { value: Array.from({ length: 24 }, () => new THREE.Vector4()) } };
export function setReactors(c: readonly number[]) { LIGHT.uReactor.value.setRGB(c[0], c[1], c[2]); }
/** k: 0 at rest .. 1 full thrust; t s: at rest they breathe a little. */
export function power(k: number, t: number, dt: number) { k = THREE.MathUtils.clamp(k, 0, 1); const to = 0.72 + 0.6 * k + 0.05 * Math.sin(t * 1.9) * (1 - k); LIGHT.uPower.value += (to - LIGHT.uPower.value) * Math.min(1, dt * 7); }
/** Walls, floor and lens. glow: 0 dark metal .. 1 the lens; on the walls the light falls off upwards. */
export function reactorShape(list: Placed[]) {
  const pos: number[] = [], glow: number[] = [], p = V();
  for (const s of list) {
    const put = (x: number, y: number, h: number, g: number) => { p.copy(s.c).addScaledVector(s.u, x).addScaledVector(s.v, y).addScaledVector(s.n, h); pos.push(p.x, p.y, p.z); glow.push(g); };
    const band = (A: number[][], B: number[][], ga: number, gb: number) => { for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length, a = A[i], b = A[j], c = B[j], d = B[i]; for (const [t, g] of [[a, ga], [b, ga], [c, gb], [a, ga], [c, gb], [d, gb]] as [number[], number][]) put(t[0], t[1], t[2], g); } };
    if (s.kind === 'ring') { const N = 28, ring = (r: number, h: number) => Array.from({ length: N }, (_, i) => [Math.cos(i / N * 2 * Math.PI) * r, Math.sin(i / N * 2 * Math.PI) * r, h]), R = s.half, w = s.w; band(ring(R + w * 1.7, -0.002), ring(R + w * 1.5, 0.0022), 0, 0); band(ring(R + w * 1.5, 0.0022), ring(R + w, 0.0018), 0, 0.1); band(ring(R + w, 0.0018), ring(R, 0.0026), 0.5, 1); band(ring(R, 0.0026), ring(R - w, 0.0018), 1, 0.5); band(ring(R - w, 0.0018), ring(R - w * 1.6, -0.001), 0.1, 0); continue; }
    const at = (half: number, w: number, h: (i: number) => number) => outline(half, w).map(([x, y], i) => [x, y, h(i)]), cut = s.kind === 'cut', T = (i: number) => s.top[i], k = s.w * 0.66, L = s.half - s.w * 0.9;
    if (cut) { const fl = (i: number) => s.top[i] - DEEP; band(at(s.half + 0.0005, s.w + 0.0005, (i) => T(i) - 0.0003), at(s.half - 0.0004, s.w - 0.0004, (i) => T(i) - 0.0014), 0, 0); band(at(s.half - 0.0004, s.w - 0.0004, (i) => T(i) - 0.0014), at(s.half - 0.0006, s.w - 0.0006, fl), 0.02, 0.3); band(at(s.half - 0.0006, s.w - 0.0006, fl), at(L, k, fl), 0.1, 0.1); band(at(L, k, fl), at(L - 0.0004, k * 0.9, (i) => fl(i) + 0.0022), 0.3, 0.6); band(at(L - 0.0004, k * 0.9, (i) => fl(i) + 0.0022), at(L - k * 0.8, 0, (i) => fl(i) + 0.003), 0.6, 1.1); }
    else { band(at(s.half + 0.001, s.w + 0.001, () => -0.004), at(s.half, s.w, () => 0.003), 0, 0); band(at(s.half, s.w, () => 0.003), at(s.half - 0.001, s.w * 0.74, () => 0.003), 0, 0); band(at(s.half - 0.001, s.w * 0.74, () => 0.003), at(s.half - 0.0015, s.w * 0.66, () => 0.0015), 0, 0.3); band(at(s.half - 0.0015, s.w * 0.66, () => 0.0015), at(s.half - s.w * 0.8, 0, () => 0.0028), 0.6, 1.1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(glow, 1)); g.computeVertexNormals(); return g;
}
/** Opens the body and sets them in. Each corner takes the bones of the nearest corner of the mesh, so it goes with its plates. The shine on the paint around is written into aPlate.w (paint.ts). After paintSuit. joints: the mesh of the discs, which carries the rings. */
export function addReactors(body: THREE.SkinnedMesh, joints?: THREE.SkinnedMesh): THREE.Material {
  const G = body.geometry, A = G.attributes, n0 = A.position.count, P = new Float32Array(n0 * 3); for (let i = 0; i < n0; i++) { P[i * 3] = A.position.getX(i); P[i * 3 + 1] = A.position.getY(i); P[i * 3 + 2] = A.position.getZ(i); }
  const list = place(P, G.index!.array), g = reactorShape(list), pg = g.attributes.position, near = new Float32Array(pg.count).fill(Infinity), who = new Uint32Array(pg.count), paint = A.aPlate as THREE.BufferAttribute | undefined, per: number[] = []; { const one = (s: Placed) => reactorShape([s]).attributes.position.count; let o = 0; for (const s of list) { per.push(o); o += one(s); } per.push(o); }
  for (let i = 0; i < n0; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let shine = 0;
    for (let k = 0; k < list.length; k++) { const s = list[k], dy = y - s.c.y; if (dy > 0.06 || dy < -0.06) continue; const dx = x - s.c.x, dz = z - s.c.z, d = dx * dx + dy * dy + dz * dz; if (d > 0.0036) continue;
      const l = dx * s.u.x + dy * s.u.y + dz * s.u.z, t = s.kind === 'ring' ? 0 : THREE.MathUtils.clamp(l, -s.half, s.half), e = d - 2 * l * t + t * t, r = 0.0115; if (e < r * r * 5) shine += Math.exp(-e / (r * r)) * (s.kind === 'ring' ? 0.5 : 0.8);
      for (let c = per[k]; c < per[k + 1]; c++) { const a = pg.getX(c) - x, b = pg.getY(c) - y, f = pg.getZ(c) - z, q = a * a + b * b + f * f; if (q < near[c]) { near[c] = q; who[c] = i; } } }
    if (paint && shine > 0) paint.setW(i, Math.min(255, Math.round(shine * 255))); }
  const copy = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, src: ArrayLike<number>, keep: number) => { const S = a.itemSize, plain = a as THREE.BufferAttribute, T = (a instanceof THREE.InterleavedBufferAttribute ? a.data.array : plain.array).constructor as new (n: number) => Float32Array, out = new THREE.BufferAttribute(new T((keep + src.length) * S), S, a.normalized); for (let i = 0; i < keep + src.length; i++) { const f = i < keep ? i : src[i - keep]; for (let c = 0; c < S; c++) out.setComponent(i, c, a.getComponent(f, c)); } return out; };
  g.setAttribute('skinIndex', copy(A.skinIndex, who, 0)); g.setAttribute('skinWeight', copy(A.skinWeight, who, 0));
  if (joints) { const J = joints.geometry.attributes, p = J.position; list.forEach((s, k) => { if (s.kind !== 'ring') return; let b = Infinity, v = 0; for (let i = 0; i < p.count; i++) { const d = (p.getX(i) - s.c.x) ** 2 + (p.getY(i) - s.c.y) ** 2 + (p.getZ(i) - s.c.z) ** 2; if (d < b) { b = d; v = i; } } for (let i = per[k]; i < per[k + 1]; i++) for (let c = 0; c < 4; c++) { g.attributes.skinIndex.setComponent(i, c, J.skinIndex.getComponent(v, c)); g.attributes.skinWeight.setComponent(i, c, J.skinWeight.getComponent(v, c)); } }); }
  const { idx, from, slot, slot2 } = cutOut(P, G.index!.array, list), N = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(A)) N.setAttribute(k, copy(a as THREE.BufferAttribute, from, n0));
  for (const [k, v] of [['aSlot', slot], ['aSlot2', slot2]] as const) { const far = new Float32Array((n0 + from.length) * 4).fill(9); far.set(v, n0 * 4); N.setAttribute(k, new THREE.BufferAttribute(far, 4)); } N.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); body.geometry = N;
  const m = new THREE.MeshStandardMaterial({ name: 'Reactors', color: 0x1b1d20, metalness: 0.8, roughness: 0.42, alphaHash: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, LIGHT); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow; uniform vec3 uReactor; uniform float uPower;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float lit = max(uReactor.r, max(uReactor.g, uReactor.b)); totalEmissiveRadiance += vGlow * uPower * (uReactor * 3.6 + 1.3 * lit * vGlow * vGlow); }'); }; // (the white in it: a lens looks hot, not painted)
  const mesh = new THREE.SkinnedMesh(g, m); mesh.name = 'Reactors'; mesh.frustumCulled = false; body.parent!.add(mesh); mesh.position.copy(body.position); mesh.quaternion.copy(body.quaternion); mesh.scale.copy(body.scale); mesh.bind(body.skeleton, body.bindMatrix); return m;
}
