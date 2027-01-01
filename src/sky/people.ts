// The passengers of the rescue as one sees them (user, 2027-01-01): tumbling out of the door, hand in hand behind him, under a parachute, on the net. Six figures
// (public/sky/people.bin.gz, scripts/sky/people.py), 17 stiff bones each, posed here by directions. The mission's rules (jobs.ts) know nothing of it.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { Person, SkyJob } from './jobs';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), cl = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b), ease = (x: number) => { const q = cl(x); return q * q * (3 - 2 * q); };
type Side = 'l' | 'r'; const SIDES: [Side, number][] = [['l', 1], ['r', -1]];
/** Ways of the limbs in the body's own frame (x his left, y up, z his front), and how far the trunk bends and the head turns. */
export type Pose = Record<`${'uarm' | 'farm' | 'thigh' | 'shin'}_${Side}`, THREE.Vector3> & { bend: number; nod: number };
export const pose = (): Pose => ({ uarm_l: V(0.3, -1, 0), uarm_r: V(-0.3, -1, 0), farm_l: V(0.2, -1, 0.1), farm_r: V(-0.2, -1, 0.1), thigh_l: V(0.1, -1, 0), thigh_r: V(-0.1, -1, 0), shin_l: V(0.05, -1, -0.1), shin_r: V(-0.05, -1, -0.1), bend: 0, nod: 0 });
type Body = { geo: THREE.BufferGeometry; joints: THREE.Vector3[]; rest: Record<string, THREE.Vector3>; at: Record<string, THREE.Vector3> };
const X = V(1), ID = new THREE.Quaternion();

/** One figure: its bones all hang on the same root, each placed from the pose. */
class Figure {
  readonly root = new THREE.Group(); readonly mesh: THREE.SkinnedMesh; readonly now = pose(); private bones: THREE.Bone[];
  constructor(readonly b: Body, names: string[], mat: THREE.Material) {
    this.bones = names.map((n) => { const k = new THREE.Bone(); k.name = n; this.root.add(k); return k; }); this.mesh = new THREE.SkinnedMesh(b.geo, mat); this.mesh.frustumCulled = false; this.root.add(this.mesh);
    this.mesh.bind(new THREE.Skeleton(this.bones, b.joints.map((j) => new THREE.Matrix4().makeTranslation(-j.x, -j.y, -j.z))), new THREE.Matrix4()); this.names = new Map(names.map((n, i) => [n, i]));
  }
  private names: Map<string, number>; private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private p = V();
  private put(n: string, p: THREE.Vector3, q: THREE.Quaternion) { const k = this.bones[this.names.get(n)!]; k.position.copy(p); k.quaternion.copy(q); }
  /** Where a hand is in the body's frame, after `set`. */
  readonly hand: Record<Side, THREE.Vector3> = { l: V(), r: V() };
  set() {
    const { at, rest } = this.b, n = this.now, chestQ = this.q2, Q = this.q; this.put('hips', at.hips, ID);
    chestQ.setFromAxisAngle(X, n.bend * 0.5); this.put('spine', at.spine, chestQ); const c = at.chest.clone().sub(at.spine).applyQuaternion(chestQ).add(at.spine); chestQ.setFromAxisAngle(X, n.bend); this.put('chest', c, chestQ);
    const from = (k: string) => at[k].clone().sub(at.chest).applyQuaternion(chestQ).add(c), neck = from('neck'); Q.setFromAxisAngle(X, n.bend + n.nod * 0.5); this.put('neck', neck, Q); const head = at.head.clone().sub(at.neck).applyQuaternion(Q).add(neck); Q.setFromAxisAngle(X, n.bend + n.nod); this.put('head', head, Q);
    for (const [s] of SIDES) {
      const sh = from(`uarm_${s}`); Q.setFromUnitVectors(rest[`uarm_${s}`], this.p.copy(n[`uarm_${s}`]).normalize()); this.put(`uarm_${s}`, sh, Q); const el = at[`farm_${s}`].clone().sub(at[`uarm_${s}`]).applyQuaternion(Q).add(sh);
      Q.setFromUnitVectors(rest[`farm_${s}`], this.p.copy(n[`farm_${s}`]).normalize()); this.put(`farm_${s}`, el, Q); const ha = at[`hand_${s}`].clone().sub(at[`farm_${s}`]).applyQuaternion(Q).add(el); this.put(`hand_${s}`, ha, Q); this.hand[s].copy(ha).addScaledVector(this.p, 0.07);
      const hip = at[`thigh_${s}`]; Q.setFromUnitVectors(rest[`thigh_${s}`], this.p.copy(n[`thigh_${s}`]).normalize()); this.put(`thigh_${s}`, hip, Q); const kn = at[`shin_${s}`].clone().sub(hip).applyQuaternion(Q).add(hip);
      Q.setFromUnitVectors(rest[`shin_${s}`], this.p.copy(n[`shin_${s}`]).normalize()); this.put(`shin_${s}`, kn, Q); this.put(`foot_${s}`, at[`foot_${s}`].clone().sub(at[`shin_${s}`]).applyQuaternion(Q).add(kn), Q);
    }
  }
}
export function readPeople(buf: Uint8Array) {
  const b = buf[0] === 31 && buf[1] === 139 ? gunzipSync(buf) : buf, a = b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, n = new DataView(a).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(a, 4, n))) as { bones: string[]; who: { v: number; t: number; at: number[]; joints: number[][] }[] }, D = 4 + n;
  const bodies = h.who.map((w): Body => {
    const geo = new THREE.BufferGeometry(), at = (i: number) => D + w.at[i], i16 = new Int16Array(a.slice(at(0), at(0) + w.v * 6)), pos = new Float32Array(w.v * 3); for (let i = 0; i < pos.length; i++) pos[i] = i16[i] / 1e4;
    const joints = w.joints.map((j) => V(...(j as [number, number, number]))), J = Object.fromEntries(h.bones.map((k, i) => [k, joints[i]])); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(a.slice(at(1), at(1) + w.t * 6)), 1)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(a.slice(at(2), at(2) + w.v * 3)), 3, true));
    const rgb = new Uint8Array(a, at(3), w.v * 3), col = new Float32Array(w.v * 3); for (let i = 0; i < col.length; i++) { const c = rgb[i] / 255; col[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; } geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(a.slice(at(4), at(4) + w.v * 4)), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(a.slice(at(5), at(5) + w.v * 4)), 4, true));
    const rest: Record<string, THREE.Vector3> = {}; for (const [s] of SIDES) for (const [p, q] of [['uarm', 'farm'], ['farm', 'hand'], ['thigh', 'shin'], ['shin', 'foot']]) rest[`${p}_${s}`] = J[`${q}_${s}`].clone().sub(J[`${p}_${s}`]).normalize(); return { geo, joints, rest, at: J };
  }); return { bones: h.bones, bodies };
}

/** The ways of each limb for what he is doing; t: his own clock; i: which one he is, so that no two move alike. */
export function act(o: Pose, what: 'fall' | 'chain' | 'chute' | 'net', t: number, i: number, grip: 1 | -1 = 1, next = false) {
  const w = (f: number, p = 0) => Math.sin(t * f + i * 2.1 + p);
  for (const [s, x] of SIDES) { const u = o[`uarm_${s}`], f = o[`farm_${s}`], h = o[`thigh_${s}`], k = o[`shin_${s}`], ph = x > 0 ? 0 : 2.4;
    if (what === 'fall') { u.set(x, 0.35 + 0.45 * w(5.1, ph), 0.25 + 0.35 * w(4.3, ph + 1)); f.set(x * 0.7, 0.8 + 0.5 * w(6.7, ph), 0.5); h.set(x * 0.45, -1, 0.15 + 0.5 * w(4.7, ph)); k.set(x * 0.25, -0.8, -0.65 + 0.35 * w(5.6, ph)); }
    else if (what === 'chain') {
      if (x === grip) { u.set(-x * 0.12, 1, 0.12); f.set(-x * 0.28, 1, 0.05); } else if (next) { u.set(x * 0.85, -0.55, 0.05); f.set(x * 0.7, -0.8, 0.02); } else { u.set(x, -0.15 + 0.3 * w(2.6), 0.2); f.set(x * 0.8, 0.1 + 0.5 * w(3.1), 0.3); }
      h.set(x * 0.16, -1, 0.1 + 0.26 * w(2.9, ph)); k.set(x * 0.08, -1, -0.35 + 0.22 * w(3.3, ph)); }
    else if (what === 'chute') { u.set(x * 0.45, 1, 0.1); f.set(-x * 0.1, 1, 0.1); h.set(x * 0.12, -1, 0.15 + 0.08 * w(1.7, ph)); k.set(x * 0.06, -1, -0.12); }
    else { const wave = x === grip; if (wave) { u.set(x * 0.5, 1, 0.3); f.set(x * 0.45 * w(6), 1, 0.2); } else { u.set(x * 0.6, -0.8, -0.35); f.set(x * 0.3, -1, 0); } h.set(x * 0.35, -0.12, 1); k.set(x * 0.2, -0.75, 0.55); } }
  o.bend = what === 'fall' ? -0.25 + 0.12 * w(3.7) : what === 'net' ? 0.15 : what === 'chain' ? -0.08 : 0; o.nod = what === 'fall' ? -0.25 : what === 'chain' ? -0.45 : 0;
}

type Seen = { f: Figure; show: Pose; w: number; from: THREE.Vector3; fromQ: THREE.Quaternion; was: Person['st']; dir: THREE.Vector3; open: number };
export class People {
  readonly root = new THREE.Group(); private bodies: Body[] = []; private bones: string[] = []; private seen = new Map<Person, Seen>(); private free: Seen[] = []; private job: SkyJob | null = null; private time = 0; private near = 0;
  private mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }); private net: THREE.Group; private fans: THREE.Object3D[] = []; private chutes: THREE.Group[] = []; private chuteGeo: THREE.BufferGeometry; private chuteMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }); private cord = new THREE.LineBasicMaterial({ color: 0xe8e8e8 }); private cords: THREE.BufferGeometry;
  /** Where his hands have to be (body frame of the suit is the caller's): true once somebody hangs on the right (0) and on the left (1). */
  readonly on = [0, 0];
  constructor() {
    const g = new THREE.SphereGeometry(2.6, 24, 7, 0, Math.PI * 2, 0, 1.05), p = g.getAttribute('position'), c = new Float32Array(p.count * 3), a = new THREE.Color(0xff6a1f), w = new THREE.Color(0xf2f2ee);
    for (let i = 0; i < p.count; i++) { const k = Math.floor((i % 25) / 2) % 2 ? a : w, r = 1 + 0.05 * Math.abs(Math.sin(((i % 25) / 24) * Math.PI * 12)); c.set([k.r, k.g, k.b], i * 3); p.setXYZ(i, p.getX(i) * r, p.getY(i) * 0.8 + 2.1, p.getZ(i) * r); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); this.chuteGeo = g;
    const l: number[] = []; for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2; l.push((i % 2 ? 0.16 : -0.16), 0, 0, Math.cos(q) * 2.25, 3.13, Math.sin(q) * 2.25); } this.cords = new THREE.BufferGeometry(); this.cords.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); this.net = this.makeNet(); this.net.visible = false; this.root.add(this.net);
  }
  /** A round net in a padded ring, carried by four fans. */
  private makeNet() {
    const g = new THREE.Group(), R = 5, orange = new THREE.MeshStandardMaterial({ color: 0xff6a1f, roughness: 0.6 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5, metalness: 0.4 }), white = new THREE.MeshStandardMaterial({ color: 0xe9ebec, roughness: 0.5 }), rope = new THREE.LineBasicMaterial({ color: 0xd8dcd2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 10, 40), orange); ring.rotation.x = Math.PI / 2; g.add(ring); const l: number[] = [], sag = (x: number, z: number) => -0.9 * (1 - (x * x + z * z) / (R * R));
    for (let k = -9; k <= 9; k++) { const x = (k / 10) * R, h = Math.sqrt(R * R - x * x); for (let m = 0; m < 12; m++) { const a = -h + (2 * h * m) / 12, b = -h + (2 * h * (m + 1)) / 12; l.push(x, sag(x, a), a, x, sag(x, b), b, a, sag(a, x), x, b, sag(b, x), x); } } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); g.add(new THREE.LineSegments(lg, rope));
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, f = new THREE.Group(); f.position.set(Math.cos(a) * (R + 1.35), 0.15, Math.sin(a) * (R + 1.35)); const duct = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.13, 8, 28), white); duct.rotation.x = Math.PI / 2; f.add(duct, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.36, 12), dark)); const spin = new THREE.Group(); for (let b = 0; b < 3; b++) { const q = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.02, 0.13), dark); q.position.x = 0.43; const arm = new THREE.Group(); arm.rotation.y = (b * Math.PI * 2) / 3; q.rotation.x = 0.3; arm.add(q); spin.add(arm); } f.add(spin); this.fans.push(spin); const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0x7fff9f })); lamp.position.set(Math.cos(a) * 1.05, 0.15, Math.sin(a) * 1.05); f.add(lamp); g.add(f); } return g;
  }
  async load() { if (this.bodies.length) return; const r = await fetch(`${import.meta.env.BASE_URL}sky/people.bin.gz`); if (!r.ok) throw new Error(`people: ${r.status}`); const q = readPeople(new Uint8Array(await r.arrayBuffer())); this.bodies = q.bodies; this.bones = q.bones; }
  private take(p: Person): Seen { const b = this.bodies[p.who % this.bodies.length], k = this.free.findIndex((s) => s.f.b === b), s = k >= 0 ? this.free.splice(k, 1)[0] : { f: new Figure(b, this.bones, this.mat), show: pose(), w: 0, from: V(), fromQ: new THREE.Quaternion(), was: 'door' as const, dir: V(0, -0.6, -0.8), open: 0 }; s.w = 0; s.was = 'door'; s.open = 0; s.dir.set(0, -0.6, -0.8); act(s.f.now, 'fall', 0, p.who); this.root.add(s.f.root); return s; }
  /** hands: his right and left palm (world); nose: the way he flies; vel: m/s aside and up; call after his pose is set. */
  update(dt: number, job: SkyJob | null, hands: [THREE.Vector3, THREE.Vector3], nose: THREE.Vector3, vel: THREE.Vector3) {
    if (job !== this.job) { this.job = job; for (const s of this.seen.values()) { s.f.root.removeFromParent(); this.free.push(s); } this.seen.clear(); } this.time += dt; const list = job?.people ?? []; this.on[0] = this.on[1] = 0; this.net.visible = !!job?.net; const down = list.some((p) => p.st === 'saved'); this.near = down ? Math.min(1, this.near + dt / 1.1) : 0;
    if (job?.net) { this.net.position.copy(job.net); this.net.position.y -= 1.5; if (down) this.net.position.lerp(V().addVectors(hands[0], hands[1]).multiplyScalar(0.5).addScaledVector(nose, 7).add(V(0, -6.2, 0)), ease(this.near)); // let go over it, it keeps up with him in full view
      this.net.rotation.set(0.05 * Math.sin(this.time * 1.3), 0, 0.05 * Math.sin(this.time * 1.7)); for (const f of this.fans) f.rotation.y += dt * 38; } for (const c of this.chutes) c.visible = false; if (!job || !this.bodies.length) return;
    for (const [p, s] of this.seen) if (!list.includes(p)) { s.f.root.removeFromParent(); this.free.push(s); this.seen.delete(p); }
    const order = list.filter((p) => p.st !== 'door').sort((a, b) => a.place - b.place), chain: Seen[] = [], M = new THREE.Matrix4(), want = V(), q = new THREE.Quaternion(), U = V(), F = V(), R = V(); let chutes = 0; const held = order.filter((p) => p.st === 'chain' || p.st === 'saved').length;
    for (const p of order) {
      let s = this.seen.get(p); if (!s) { s = this.take(p); this.seen.set(p, s); s.f.root.position.copy(p.p); } const f = s.f, r = f.root, t = this.time + p.who; if (s.was !== p.st) { s.from.copy(r.position); s.fromQ.copy(r.quaternion); s.w = 0; s.was = p.st; } s.w = Math.min(1, s.w + dt / (p.st === 'chain' ? 0.75 : 0.9)); const e = ease(s.w);
      const go = (what: Parameters<typeof act>[1], grip: 1 | -1 = 1, next = false) => { act(s!.show, what, t, p.who, grip, next); const k = 1 - Math.exp(-dt * 9); for (const n of Object.keys(s!.show) as (keyof Pose)[]) { if (n === 'bend' || n === 'nod') f.now[n] += (s!.show[n] - f.now[n]) * k; else f.now[n].lerp(s!.show[n], k); } f.set(); };
      if (p.st === 'fall') { go('fall'); q.setFromEuler(new THREE.Euler(1.25 + 0.5 * Math.sin(t * 1.7), t * 0.9 * (p.who % 2 ? -1 : 1), 0.5 * Math.sin(t * 1.3))); r.quaternion.slerp(q, 1 - Math.exp(-dt * 6)); r.position.copy(p.p).sub(want.copy(f.b.at.spine).applyQuaternion(r.quaternion)); }
      else if (p.st === 'chain') {
        const sd = p.place % 2 ? 1 : -1, d = p.place >> 1, hang = p.place + 2 < held, grip = -sd as 1 | -1; this.on[p.place % 2] = 1; go('chain', grip, hang); const above = d ? chain[p.place - 2] : null;
        // Trails in the wind behind and below him, the farther down the chain the later it follows; his front into the wind.
        want.copy(nose).multiplyScalar(-0.62).addScaledVector(V(0, -1, 0), 0.72).addScaledVector(X, sd * (0.1 + 0.05 * d)).addScaledVector(vel, -0.028 * (d + 1)); want.x += 0.07 * Math.sin(t * 2.3); want.y += 0.05 * Math.sin(t * 2.9); s.dir.lerp(want.normalize(), 1 - Math.exp((-dt * 5) / (1 + d * 0.7))).normalize();
        U.copy(s.dir).negate(); F.copy(nose).addScaledVector(U, -nose.dot(U)).normalize(); R.crossVectors(U, F); q.setFromRotationMatrix(M.makeBasis(R, U, F)); r.quaternion.copy(s.fromQ).slerp(q, e);
        const at = above ? want.copy(above.f.hand[sd > 0 ? 'l' : 'r']).applyQuaternion(above.f.root.quaternion).add(above.f.root.position) : want.copy(hands[p.place % 2]); at.sub(U.copy(f.hand[grip > 0 ? 'l' : 'r']).applyQuaternion(r.quaternion)); r.position.copy(s.from).lerp(at, e); chain[p.place] = s;
      } else if (p.st === 'chute') {
        go('chute'); s.open = Math.min(1, s.open + dt / 0.7); q.setFromEuler(new THREE.Euler(-0.25 + 0.15 * Math.sin(t * 1.4), 0, 0.15 * Math.sin(t * 1.1))); r.quaternion.copy(s.fromQ).slerp(q, e); r.position.copy(p.p).sub(want.copy(f.b.at.spine).applyQuaternion(r.quaternion));
        let c = this.chutes[chutes]; if (!c) { c = new THREE.Group(); c.add(new THREE.Mesh(this.chuteGeo, this.chuteMat), new THREE.LineSegments(this.cords, this.cord)); this.chutes.push(c); this.root.add(c); } chutes++; c.visible = true; const k = ease(s.open); c.scale.set(0.15 + 0.85 * k, 0.5 + 0.5 * k, 0.15 + 0.85 * k); c.quaternion.copy(r.quaternion); c.position.copy(want.copy(f.b.at.neck).applyQuaternion(r.quaternion)).add(r.position);
      } else if (job.net) { // on the net: in a ring, looking at him
        const a = (p.place / Math.max(1, held)) * Math.PI * 2 + 0.4, rr = held > 1 ? 2.3 : 0; go('net', p.who % 2 ? 1 : -1); q.setFromAxisAngle(V(0, 1, 0), Math.PI + 0.5 * Math.sin(a * 2)); r.quaternion.copy(s.fromQ).slerp(q, e); want.set(Math.cos(a) * rr, -0.75 - f.b.at.hips.y + 0.12, Math.sin(a) * rr).add(this.net.position); const k = ease(cl((s.w * 0.9 - 0.04 * p.place) / 0.62)); r.position.copy(s.from).lerp(want, k); r.position.y += 0.8 * Math.sin(Math.PI * k);
      }
    }
  }
  dispose() { this.root.removeFromParent(); this.root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); for (const b of this.bodies) b.geo.dispose(); this.mat.dispose(); this.chuteMat.dispose(); }
}
