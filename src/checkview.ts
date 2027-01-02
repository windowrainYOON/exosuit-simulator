// Moves the model through the check of check.ts: the pose, the plates in the vertex shader (paint.ts), and under each plate the hydraulics that push it open. For that time he wears a finer model (rig.detail).
import * as THREE from 'three';
import { CHECK, CLACKS, MOTORS, OPEN_GLSL, packed, type Panel, panels, type Pose, poseAt } from './check';
import { LIGHT } from './reactors';
import { loadPlates } from './paint';
import { fullFaces } from './plainshape';
import { type buildRig, RIG, SHIFT } from './suitModel';

type Rig = ReturnType<typeof buildRig>; const E = new THREE.Euler(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), BODY = V(0, -0.5, 0), SOLE = RIG.shin - RIG.ankle;
const turn = (x: number, y: number, z: number, q = Q) => q.setFromEuler(E.set(x, y, z));
/** The hip (x, z) and knee that bring the ankle to d, seen from the hip. */
export function reach(d: THREE.Vector3): [number, number, number] {
  const A = RIG.thigh, B = RIG.ankle, L = THREE.MathUtils.clamp(d.length(), 0.2, A + B - 1e-4), roll = Math.asin(THREE.MathUtils.clamp(d.x / L, -0.6, 0.6)), c = (v: number) => Math.acos(THREE.MathUtils.clamp(v, -1, 1));
  return [Math.atan2(-d.z, -d.y) - c((A * A + L * L - B * B) / (2 * A * L)), roll, Math.PI - c((A * A + B * B - L * L) / (2 * A * B))];
}
/** The pose on the rig's own bones, as much of it as `sway` says. */
export function strike(rig: Rig, p: Pose) {
  const w = p.sway, [x, y, z, nod, lean, yaw] = p.hips, root = turn(nod, yaw, lean, new THREE.Quaternion()), at = BODY.clone().add(V(x, y, z)).sub(BODY.clone().applyQuaternion(root)), inv = root.clone().invert(), to = (b: THREE.Object3D, q: THREE.Quaternion) => b.quaternion.slerp(q, w);
  to(rig.root, root); rig.root.position.copy(at).multiplyScalar(w); const t = p.trunk; to(rig.waist, turn(t[0], t[1], t[2])); to(rig.chest, turn(t[3], t[4], t[5]));
  for (const i of [0, 1]) {
    const s = i ? -1 : 1, [out, up, fore, toe, edge, splay] = p.feet[i], foot = turn(toe, s * splay, edge, new THREE.Quaternion()), ankle = V(s * out, up - SHIFT, fore).add(V(0, SOLE, 0).applyQuaternion(foot)), hip = V(s * RIG.hip[0], RIG.hip[1], RIG.hip[2]).applyQuaternion(root).add(at), [hx, hz, k] = reach(ankle.sub(hip).applyQuaternion(inv));
    const h = turn(hx, 0, hz, new THREE.Quaternion()), kn = turn(k, 0, 0, new THREE.Quaternion()), leg = root.clone().multiply(h).multiply(kn); to(rig.hips[i], h); to(rig.knees[i], kn); to(rig.kneecaps[i], turn(k / 2, 0, 0)); to(rig.ankles[i], leg.invert().multiply(foot));
    const [away, fwd, inn, el, palm, bend] = p.arms[i]; to(rig.pivots[i], turn(0, 0, s * away, new THREE.Quaternion()).multiply(turn(-fwd, 0, 0, Q2)).multiply(turn(0, -s * inn, 0))); to(rig.elbows[i], turn(-el, 0, 0)); to(rig.hands[i], turn(0, -s * palm, 0, new THREE.Quaternion()).multiply(turn(-bend, 0, 0, Q2)));
    if (p.lid[i]) rig.covers[i].quaternion.setFromAxisAngle(rig.hingeAxes[i], -s * 1.5 * p.lid[i]);
  }
  for (const f of rig.fingers) { const i = ['thumb', 'index', 'middle', 'ring', 'pinky'].findIndex((n) => f.name.startsWith(n)); f.bone.quaternion.slerp(Q.setFromAxisAngle(f.axis, p.finger(f.side > 0 ? 0 : 1, i) * f.fist), w); }
}

/** A cylinder under a plate: root in the body, tip on the plate's inner face. */
export interface Jack { root: THREE.Vector3; tip: THREE.Vector3; move: THREE.Vector3; w: number; r: number; v: number }
/** One to four for each plate that lifts, where it goes furthest. k: plate numbers (0: inner faces). */
export function jacks(list: Panel[], P: Float32Array, k: Uint8Array): Jack[] {
  const out: Jack[] = [], a = V(), b = V();
  for (const p of list) {
    if (/^(hand|neck|toe|instep)$/.test(p.kind)) continue; const inn = p.verts.map((v, j) => [v, j]).filter(([v]) => !k[v]); if (inn.length < 8) continue;
    const pos = (v: number, o = V()) => o.fromArray(P, v * 3), mv = (j: number, o = V()) => o.fromArray(p.move, j * 3), c = V(); let most = 0; for (const [v, j] of inn) { c.add(pos(v, a)); most = Math.max(most, mv(j, b).length()); } c.divideScalar(inn.length);
    const dir = V(...p.dir).normalize(), far = V(); let n = 0; for (const [v, j] of inn) if (mv(j, b).length() > most * 0.72) { far.add(pos(v, a)); n++; } far.divideScalar(n);
    let long = V(), size = 0; for (const [v] of inn) { pos(v, a).sub(c); a.addScaledVector(dir, -a.dot(dir)); if (a.length() > size) { size = a.length(); long = a.clone(); } } const hinge = c.clone().sub(far), tilt = hinge.length() > size * 0.2; hinge.addScaledVector(dir, -hinge.dot(dir)); const side = tilt ? hinge.clone().cross(dir).normalize() : long.normalize(); let wide = 0; for (const [v] of inn) wide = Math.max(wide, Math.abs(pos(v, a).sub(c).dot(side)));
    const spots: THREE.Vector3[] = size < 0.045 ? [c.clone()] : [0.5, -0.5].map((s) => (tilt ? far.clone().lerp(c, 0.35) : c.clone()).addScaledVector(side, s * wide)); if (size > 0.13 && tilt) spots.push(...[0.42, -0.42].map((s) => c.clone().addScaledVector(side, s * wide)));
    const r = THREE.MathUtils.clamp(size * 0.055, 0.0022, 0.0046), back = hinge.lengthSq() > 1e-8 ? hinge.normalize() : V(0, 1, 0);
    for (const s of spots) { let best = Infinity, g: number[] = []; for (const e of inn) { const d = pos(e[0], a).distanceToSquared(s); if (d < best) { best = d; g = e; } } const tip = pos(g[0]), move = mv(g[1]); out.push({ tip, move, root: tip.clone().addScaledVector(dir, -0.016 - r * 4).addScaledVector(back, 0.012 + r * 2), w: packed(p.t, p.hold, p.y), r, v: g[0] }); }
  }
  return out;
}
/** All of them in one mesh; the shader draws each out of its barrel as its plate goes. */
function jackMesh(list: Jack[], g: THREE.BufferGeometry) {
  const N = 8, D = [0.05, 0.055, 0.062], S = [0.2, 0.21, 0.22], H = [0.62, 0.63, 0.65], B = [0.42, 0.3, 0.1], ring: { r: number; z: number; part: number; c: number[] }[][] = [
    [[0, -1.2, 0], [1.25, -1.2, 0], [1.25, 1, 0], [1, 1.1, 0], [1, 5.6, 0], [1.28, 5.7, 0], [1.28, 6.9, 0], [0.7, 7, 0], [0, 7, 0]].map(([r, z, part], i) => ({ r, z, part, c: i > 4 && i < 8 ? S : i < 3 ? S : D })), [[0.72, 0, 1], [0.72, 0.56, 1], [0.86, 0.56, 1], [0.86, 0.62, 1], [0, 0.62, 1]].map(([r, z, part], i) => ({ r, z, part, c: i > 1 ? B : S })),
    [[0.46, 0, 2], [0.46, 1, 2]].map(([r, z, part]) => ({ r, z, part, c: H })), [[0.46, 3.4, 3], [1.0, 3.2, 3], [1.0, 1.7, 3], [1.3, 1.6, 3], [1.3, 0.9, 3], [0, 0.9, 3]].map(([r, z, part]) => ({ r, z, part, c: S }))];
  const root: number[] = [], tip: number[] = [], lift: number[] = [], at: number[] = [], nor: number[] = [], col: number[] = [], si: number[] = [], sw: number[] = [], ix: number[] = [], I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight');
  for (const j of list) for (const R of ring) {
    for (let k = 0; k + 1 < R.length; k++) { const a = R[k], b = R[k + 1], o = root.length / 3, unit = a.part === 0 || a.part === 3 ? j.r : 0.02, dz = (b.z - a.z) * unit * (a.part === 3 ? -1 : 1), dr = (b.r - a.r) * j.r, l = Math.hypot(dz, dr) || 1;
      for (const q of [a, b]) for (let i = 0; i < N; i++) { const t = (i / N) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t); root.push(j.root.x, j.root.y, j.root.z); tip.push(j.tip.x, j.tip.y, j.tip.z); lift.push(j.move.x, j.move.y, j.move.z, j.w); at.push(c * q.r * j.r, s * q.r * j.r, q.part === 0 || q.part === 3 ? q.z * j.r : q.z, q.part + j.r * 10); nor.push((c * dz) / l, (s * dz) / l, -dr / l); col.push(...q.c); for (let e = 0; e < 4; e++) { si.push(I.getComponent(j.v, e)); sw.push(W.getComponent(j.v, e)); } }
      for (let i = 0; i < N; i++) { const n = (i + 1) % N; ix.push(o + i, o + n, o + N + i, o + n, o + N + n, o + N + i); } }
  }
  const G = new THREE.BufferGeometry(), F = (n: string, a: number[], s: number) => G.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); F('position', root, 3); F('aTip', tip, 3); F('aLift', lift, 4); F('aAt', at, 4); F('normal', nor, 3); F('color', col, 3); G.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); F('skinWeight', sw, 4); G.setIndex(ix);
  const m = new THREE.MeshStandardMaterial({ name: 'Jacks', vertexColors: true, metalness: 0.95, roughness: 0.3, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, LIGHT);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTip; attribute vec4 aLift, aAt; uniform float uCheck;\n' + OPEN_GLSL)
      .replace('#include <beginnormal_vertex>', `float jOpen = uCheck > 0.0 ? plateOpen(uCheck, aLift.w) : 0.0; vec3 jEnd = aTip + aLift.xyz * jOpen, jAx = normalize(jEnd - position), jU = normalize(cross(jAx, abs(jAx.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), jV = cross(jAx, jU);
        vec3 objectNormal = jU * normal.x + jV * normal.y + jAx * normal.z; float jPart = floor(aAt.w), jR = (aAt.w - jPart) / 10.0, jL = distance(jEnd, position), jB = min(6.5 * jR, 0.8 * jL);`)
      .replace('#include <begin_vertex>', `float jZ = jPart < 0.5 ? min(aAt.z, aAt.z * jL / (7.5 * jR)) : jPart < 1.5 ? mix(jB, jL - 2.0 * jR, aAt.z) : jPart < 2.5 ? mix(jB, jL - jR, aAt.z) : jL - aAt.z; vec3 transformed = jOpen < 0.015 ? position : position + jAx * jZ + jU * aAt.x + jV * aAt.y;`); };
  const o = new THREE.SkinnedMesh(G, m); o.name = 'Jacks'; o.frustumCulled = false; return o;
}
export class CheckView {
  now: Pose | null = null; private list: Panel[] = []; private made = false; private was = 0;
  constructor(private suit: THREE.Object3D, private play: (what: 'servo' | 'flaps', g: number, r: number) => void, private rig?: Rig) {}
  /** Loads the finer model and finds its plates, when a check begins. */
  async make() {
    if (this.made) return; this.made = true; let mesh: THREE.SkinnedMesh | null = null, b: Uint8Array | null = null; const fine = await this.rig?.detail?.().catch((e) => { console.error('check:', e); return null; });
    if (fine) { mesh = fine.body; b = fine.plates; } else this.suit.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && (m.material as THREE.Material).name === 'Suit') mesh = m; }); if (!mesh) { this.made = false; return; }
    b ??= await loadPlates(); const m = mesh as THREE.SkinnedMesh, g = m.geometry, pos = g.getAttribute('position'), n = pos.count, P = new Float32Array(n * 3), k = new Uint8Array(n), skin = g.getAttribute('skinIndex'), own = /^(jet_|airbrake|forearm_cover)/;
    for (let i = 0; i < n; i++) { P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i); if (i * 2 < b.length) k[i] = b[i * 2]; }
    this.list = panels(P, fullFaces(g), k).filter((p) => !own.test(m.skeleton.bones[skin.getX(p.verts[0])].name)); if (this.list.length < 40) console.warn('check: only', this.list.length, 'plates'); // (those turn on hinges of their own)
    const a = new Float32Array(n * 4); this.list.forEach((p) => { const w = packed(p.t, p.hold, p.y); p.verts.forEach((v, q) => { a[v * 4] = p.move[q * 3]; a[v * 4 + 1] = p.move[q * 3 + 1]; a[v * 4 + 2] = p.move[q * 3 + 2]; a[v * 4 + 3] = w; }); }); g.setAttribute('aLift', new THREE.BufferAttribute(a, 4));
    if (fine) { const j = jackMesh(jacks(this.list, P, k), g); j.bind(m.skeleton, m.bindMatrix); j.castShadow = j.receiveShadow = m.castShadow; fine.group.add(j); if (this.now) this.rig!.swap(true); }
  }
  /** After his own pose. t: s of the check; null: none. */
  joints(rig: Rig, t: number | null) {
    const p = (this.now = t === null ? null : poseAt(t)); if (!p) { if (this.was) { LIGHT.uCheck.value = 0; rig.root.position.set(0, 0, 0); rig.swap(false); this.made = false; this.was = 0; } return; }
    if (!this.was) rig.swap(true); if (!this.made) void this.make(); LIGHT.uCheck.value = t!; strike(rig, p); // (not the head: it looks ahead by itself)
    const from = this.was, hear = (a: number) => a > from && a <= t! && t! - from < 0.5; for (const [a, r] of MOTORS) if (hear(a)) this.play('servo', 0.5, r); for (const a of CLACKS) if (hear(a)) this.play('flaps', 0.5, 1.15); this.was = Math.max(t!, 1e-3); LIGHT.uPower.value = 0.1 + 1.5 * p.light;
  }
}
export { CHECK };
