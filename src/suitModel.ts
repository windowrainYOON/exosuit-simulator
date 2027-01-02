// Suit model: the user's own armor design (mobile model v5, modeling/README.md), one skinned mesh with a 77-bone
// skeleton and 40 piston pins in public/models/suit.glb (modeling/suit_mobile.glb + the detail pass of modeling/detail). Not a copy of any film suit.
// The sim poses a rig of plain bones (buildRig: limbs straightened to hang along -Y, shoulders at y 0, soles at
// -1.44 = cfg.comHeight); syncSuit() carries that pose onto the model's skeleton each frame and drives the model's
// helper bones (shoulder plate, plate slides, half-angle creases, wrist twist, toe) by the same rules its clips use.
import * as THREE from 'three';
import PLATE_LIST from './jetplates.json';

type JetPlate = { name: string; side: number; on: string; verts: number[][]; axis: number[]; pivot: number[]; normal: number[]; noz: number[]; width: number; angle: number; mouth: number[]; mid?: number[]; bed?: number[]; tris?: number[] };
const PLATES = PLATE_LIST as JetPlate[];
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FLAPS, poseFlap } from './airbrake';
import { PLATE } from './backjet';
import { ageMetal, loadPlates, loadWear, loadWorks, paintSuit } from './paint';
import { addReactors } from './reactors';
import { plainShadow } from './plainshape';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

/** Rest-pose rig sizes (m), measured on suit.glb (ground at y 0) moved down by SHIFT. */
export const RIG = {
  shoulder: [0.181, 0.006, -0.02], // left (+X); right mirrors x
  upperArm: 0.2984, // shoulder -> elbow
  forearm: 0.2619, // elbow -> wrist
  hip: [0.122, -0.522, -0.002],
  thigh: 0.4073, // hip -> knee
  shin: 0.5146, // knee -> sole
  head: [0, 0.165, -0.008],
  hinge: [0.0329, -0.2067, -0.0308], // forearm cover hinge (left), elbow-local
  hingeAxis: [0.1215, 0.9921, -0.0304],
  waist: [0, -0.43, 0.008], // spine ball joint (pelvis -> waist)
  chest: [0, -0.225, 0], // chest ball joint (waist -> chest); shoulders and head hang on the chest
  ankle: 0.4144, // knee -> ankle
};
export const SHIFT = 1.44; // model ground (y 0) -> sim soles (y -1.44)

/** Bones are plain objects (the sim's pose). Left = index 0 (+X), right = 1 (-X). */
export function buildRig() {
  const B = (p: number[], parent?: THREE.Object3D) => {
    const b = new THREE.Object3D();
    b.position.set(p[0], p[1], p[2]);
    parent?.add(b);
    return b;
  };
  const m = (p: number[], sg: number) => [sg * p[0], p[1], p[2]];
  const rel = (p: number[]) => p.map((v, i) => v - RIG.chest[i]); // RIG keeps suit-frame positions
  const root = B([0, 0, 0]); // pelvis
  const waist = B(RIG.waist, root);
  const chest = B(RIG.chest.map((v, i) => v - RIG.waist[i]), waist);
  const head = B(rel(RIG.head), chest);
  const pivots = [1, -1].map((sg) => B(rel(m(RIG.shoulder, sg)), chest));
  const elbows = pivots.map((p) => B([0, -RIG.upperArm, 0], p));
  const hands = elbows.map((e) => B([0, -RIG.forearm, 0], e)); // wrist
  const hips = [1, -1].map((sg) => B(m(RIG.hip, sg), root));
  const knees = hips.map((h) => B([0, -RIG.thigh, 0], h));
  const ankles = knees.map((k) => B([0, -RIG.ankle, 0], k));
  const kneecaps = hips.map((h) => B([0, -RIG.thigh, 0], h)); // turns half the knee angle, as on the model
  // give: how far each shoulder joint has moved with its arm (chest frame, m; the clavicle's work).
  // Finger bones are the model's own (loadSuit); curl 0..1 = setFromAxisAngle(axis, curl * fist). pos: the joint in
  // the straightened hand frame (sim).
  const fingers: { bone: THREE.Object3D; axis: THREE.Vector3; fist: number; side: number; name: string; pos: THREE.Vector3 }[] = [];
  // Forearm covers (weapon bay lids) turn on their hinge: quaternion from hingeAxes[i] and an angle.
  const covers = [1, -1].map((sg, i) => B(m(RIG.hinge, sg), elbows[i]));
  const hingeAxes = [1, -1].map((sg) => new THREE.Vector3(sg * RIG.hingeAxis[0], RIG.hingeAxis[1], RIG.hingeAxis[2]));
  return { root, waist, chest, head, pivots, elbows, hands, hips, knees, ankles, kneecaps, covers, hingeAxes, fingers, give: [new THREE.Vector3(), new THREE.Vector3()], sync: (_floorY?: number) => {}, flaps: (_u: ArrayLike<number>) => {}, jets: PLATES.map((p) => ({ ...p, at: new THREE.Group(), hot: null as THREE.MeshStandardMaterial | null, joint: 0 })), plates: (_open: (name: string) => number) => {}, fade: (_a: number) => {}, /** The finer model of the check, loaded when it is wanted; swap puts it on, or away for good. */ detail: null as null | (() => Promise<Detail>), swap: (_on: boolean) => {} };
}
type Rig = ReturnType<typeof buildRig>;
export type Detail = { group: THREE.Group; body: THREE.SkinnedMesh; plates: Uint8Array };
/** The nozzle of a helper jet: a flat bell with vanes in it, its mouth at 0, blowing to -Y; it comes up from under the armour as its plate opens. a, b: half its width and depth, m. */
function jetNozzle(a: number, b: number) {
  const L = 0.024, N = 28, pos: number[] = [], sec = (k: number, y: number, t = 0) => Array.from({ length: N }, (_, i) => { const w = (i / N) * 2 * Math.PI, c = Math.cos(w), s = Math.sin(w); return [Math.sign(c) * Math.abs(c) ** 0.55 * (a * k - t), y, Math.sign(s) * Math.abs(s) ** 0.55 * (b * k - t)]; });
  const R = [sec(0.5, L), sec(0.66, L * 0.8), sec(0.66, L * 0.66), sec(0.78, L * 0.6), sec(0.92, L * 0.28), sec(1.06, L * 0.26), sec(1.06, L * 0.14), sec(0.97, L * 0.12), sec(1, 0), sec(1, 0, 0.0016), sec(0.86, L * 0.4, 0.0016), sec(0.6, L * 0.85, 0.0016)];
  const quad = (p: number[], q: number[], r: number[], s: number[]) => pos.push(...p, ...q, ...r, ...p, ...r, ...s); for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; quad(R[k][i], R[k][j], R[k + 1][j], R[k + 1][i]); }
  for (const x of [-0.5, 0, 0.5]) { const h = 0.0008, z = b * 0.86, y0 = L * 0.1, y1 = L * 0.8, X = x * a; for (const s of [-1, 1]) quad([X + s * h, y0, -z], [X + s * h, y0, z], [X * 0.66 + s * h, y1, z * 0.6], [X * 0.66 + s * h, y1, -z * 0.6]); quad([X - h, y0, -z], [X + h, y0, -z], [X + h, y0, z], [X - h, y0, z]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const heart = new THREE.BufferGeometry(), c: number[] = [], e = sec(0.8, L * 0.5, 0.0016); for (let i = 0; i < N; i++) c.push(0, L * 0.5, 0, ...e[i], ...e[(i + 1) % N]); heart.setAttribute('position', new THREE.Float32BufferAttribute(c, 3)); heart.computeVertexNormals();
  const o = new THREE.Group(), hot = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, emissive: 0xff8a3c, emissiveIntensity: 0, side: THREE.DoubleSide }); o.add(new THREE.Mesh(g, NOZZLE), new THREE.Mesh(heart, hot)); o.visible = false; return { o, hot };
}
const NOZZLE = new THREE.MeshStandardMaterial({ name: 'Nozzle', color: 0x6d7278, metalness: 0.9, roughness: 0.36, side: THREE.DoubleSide });
/** Where a jet would rather blow than straight down: outward, to the front (times as much as down). free: just so, not along its plate. */
const rib = { out: -0.1, fore: 0.75 }, AIM: Record<string, { out: number; fore: number; free?: boolean }> = { rib0: rib, rib1: rib, rib2: rib, hatch: { out: -0.1, fore: -0.7 }, calfin: { out: 0, fore: -0.14, free: true }, calfout: { out: 0.05, fore: -0.14, free: true } };
const JET = { q: new THREE.Quaternion(), n: new THREE.Vector3(), d: new THREE.Vector3(), x: new THREE.Vector3(), m: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0) };
/** Gives each plate over a jet (src/jetplates.json) a bone of its own at its hinge; the calves get a dark bed under it (chest and back have a bay in the model). Before the first picture. */
function hingePlates(rig: Rig, model: THREE.Object3D, bone: Record<string, THREE.Object3D>, at: (n: string) => THREE.Vector3) {
  let mesh: THREE.SkinnedMesh | null = null; model.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && (m.material as THREE.Material).name === 'Suit') mesh = m; }); if (!mesh) return;
  const m = mesh as THREE.SkinnedMesh, sk = m.skeleton, idx = m.geometry.getAttribute('skinIndex'), w = m.geometry.getAttribute('skinWeight'), dark = new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: 0.7, roughness: 0.55 }), names = sk.bones.map((b) => b.name);
  const V = (a: number[]) => new THREE.Vector3(a[0], a[1], a[2]), turn: { b: THREE.Bone; ax: THREE.Vector3; n: THREE.Vector3; j: Rig['jets'][number]; bed: THREE.Mesh | null; noz: THREE.Group; push: { o: THREE.Object3D; barrel: THREE.Mesh; rod: THREE.Mesh; tip: THREE.Vector3 }[]; u: number }[] = [], barrel = new THREE.CylinderGeometry(0.0042, 0.0042, 0.026, 10).translate(0, 0.013, 0), rod = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 8).translate(0, 0.5, 0), chrome = new THREE.MeshStandardMaterial({ name: 'Rod', color: 0xc8cbd0, metalness: 1, roughness: 0.2 });
  for (const j of rig.jets) {
    const on = bone[j.on], o = at(j.on), o0 = o, b = new THREE.Bone(), piv = V(j.pivot); b.name = `jet_${j.name}_${j.side > 0 ? 'l' : 'r'}`; b.position.copy(piv).sub(o); on.add(b);
    const from = names.indexOf(j.on), n = (j.joint = sk.bones.length); sk.bones.push(b); sk.boneInverses.push(new THREE.Matrix4().makeTranslation(o.x - piv.x, o.y - piv.y, o.z - piv.z).multiply(sk.boneInverses[from]));
    for (const [a, c] of j.verts) for (let i = a; i < a + c; i++) { idx.setXYZW(i, n, n, n, n); w.setXYZW(i, 1, 0, 0, 0); }
    let bed: THREE.Mesh | null = null; if (j.bed && j.tris && j.mid) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(j.bed, 3)); g.setIndex(j.tris); g.computeVertexNormals(); bed = new THREE.Mesh(g, dark); bed.position.copy(V(j.mid)).sub(o); bed.visible = false; on.add(bed); }
    j.at.position.copy(V(j.mouth)).sub(o); on.add(j.at); const P = PLATE[j.name], z = jetNozzle(P.r * P.wide, P.r * (P.deep ?? 1)); j.at.add(z.o); j.hot = z.hot;
    // two cylinders push it open: root in the body, tip under the plate
    const ax = V(j.axis), nn = V(j.normal), down = V(j.mouth).sub(piv); down.addScaledVector(nn, -down.dot(nn)); const calf = j.name.startsWith('calf'), push = (calf ? [0.16, -0.16] : [0.32, -0.32]).map((s) => { const at = ax.clone().multiplyScalar(s * j.width), o = new THREE.Object3D(), bl = new THREE.Mesh(barrel, dark), rd = new THREE.Mesh(rod, chrome); o.position.copy(piv).sub(o0).add(at).addScaledVector(down, calf ? 0.25 : 0.5).addScaledVector(nn, -0.026); o.add(bl, rd); o.visible = false; on.add(o); return { o, barrel: bl, rod: rd, tip: at.clone().addScaledVector(down, calf ? 0.62 : 0.95).addScaledVector(nn, calf ? -0.017 : -0.0105) }; });
    turn.push({ b, ax: V(j.axis), n: V(j.normal), j, bed, noz: z.o, push, u: -1 });
  }
  idx.needsUpdate = w.needsUpdate = true; sk.init();
  rig.plates = (open) => { for (const t of turn) { const u = open(t.j.name); if (u === t.u) continue; t.u = u; t.b.quaternion.setFromAxisAngle(t.ax, u * t.j.angle); if (t.bed) t.bed.visible = u > 0.02; t.noz.visible = u > 0.12; for (const c of t.push) { c.o.visible = u > 0.08; if (!c.o.visible) continue; const d = JET.d.copy(c.tip).applyQuaternion(t.b.quaternion).add(t.b.position).sub(c.o.position), l = d.length(); c.o.quaternion.setFromUnitVectors(JET.up, d.divideScalar(l)); c.barrel.scale.y = Math.min(1, l / 0.03); c.rod.scale.y = l; } t.noz.position.z = 0.026 * (1 - Math.min(1, u * 1.7));
    // The jet runs along under its plate: flat against it as it stands now, and within that toward AIM.
    const { q, n, d, x, m: M } = JET; n.copy(t.n).applyQuaternion(q.copy(t.b.quaternion)); d.set(AIM[t.j.name].out * t.j.side, -1, AIM[t.j.name].fore); if (!AIM[t.j.name].free) d.addScaledVector(n, -d.dot(n)); d.normalize(); x.crossVectors(d, n).normalize(); if (AIM[t.j.name].free) n.crossVectors(d, x).negate(); M.makeBasis(x, d.clone().negate(), n.negate()); t.j.at.quaternion.setFromRotationMatrix(M); } };
}

// Helper bone rules of the model (modeling/source.tar.gz: arm/pose.py bones(), suit/rig5.py), right arm, model axes
// turned to glb (x, z, -y), metres. The left arm is mirrored in and out.
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const H = v3(-0.181, 1.446, -0.02), E = v3(-0.3063717, 1.1758407, -0.0376106), W = v3(-0.4005, 0.941, 0.03);
const A0 = E.clone().sub(H).normalize(), FD = W.clone().sub(E).normalize();
const EAX = v3(-0.9451, 0.32677, 0).normalize(), DS = v3(-0.75, -0.66, 0).normalize(), NS = v3(-0.66, 0.75, 0).normalize();
const DEG = 180 / Math.PI, cl = THREE.MathUtils.clamp, ss = (x: number) => { const t = cl(x, 0, 1); return t * t * (3 - 2 * t); };
const mirQ = (q: THREE.Quaternion) => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);
const rotvec = (q: THREE.Quaternion) => {
  const s = q.w < 0 ? -1 : 1, n = Math.hypot(q.x, q.y, q.z);
  return n < 1e-9 ? v3(0, 0, 0) : v3(q.x, q.y, q.z).multiplyScalar((s * 2 * Math.atan2(n, Math.abs(q.w))) / n);
};
/** Arm helper bones from the upper arm's rotation in the chest frame (T) and the elbow's (F), both local quaternions.
 * side 1 = left. Returns pauldron rotation and offset, lip_up and slide_fore offsets (added to their rest offsets). */
export function armHelpers(side: number, T: THREE.Quaternion, F: THREE.Quaternion) {
  const t = side > 0 ? mirQ(T) : T, f = side > 0 ? mirQ(F) : F;
  const a = A0.clone().applyQuaternion(t), C = new THREE.Quaternion().setFromUnitVectors(A0, a);
  const r = Math.asin(cl(-a.x, -1, 1)) * DEG - Math.asin(-A0.x) * DEG;
  let fw = (Math.atan2(a.z, -a.y) - Math.atan2(A0.z, -A0.y)) * DEG;
  fw = (((fw + 180) % 360) + 360) % 360 - 180;
  fw *= cl(Math.hypot(a.y, a.z) / 0.5, 0, 1);
  const s = cl(0.31 * Math.max(0, r) + 0.26 * Math.abs(fw), 0, 20), ang = Math.acos(cl(A0.dot(a), -1, 1)) * DEG;
  const pd = DS.clone().multiplyScalar(s).addScaledVector(NS, cl(0.16 * ang, 0, 3.2)).multiplyScalar(0.001).applyQuaternion(C);
  const e = rotvec(f).dot(EAX) * DEG;
  const lip = A0.clone().multiplyScalar(-0.046 * ss((e - 28) / 72)).add(v3(0, 0, -0.0056 * cl((e - 8) / 22, 0, 1)));
  const sld = FD.clone().multiplyScalar(0.022 * ss((e - 62) / 40)).add(v3(0.45, 0, 0.89).multiplyScalar(0.0048 * cl((e - 38) / 22, 0, 1)));
  if (side > 0) for (const v of [pd, lip, sld]) v.x = -v.x;
  return { pq: side > 0 ? mirQ(C) : C, pp: pd, lip, sld };
}

const half = (q: THREE.Quaternion, k = 0.5) => new THREE.Quaternion().slerp(q, k);
const twistOf = (q: THREE.Quaternion, ax: THREE.Vector3) => { // twist part of q about ax (unit)
  const p = v3(q.x, q.y, q.z).projectOnVector(ax);
  return new THREE.Quaternion(p.x, p.y, p.z, q.w).normalize();
};

/** Loads suit.glb under the rig's parent and sets rig.sync; fingers take the fist pose from the motion bake. */
export async function loadSuit(rig: Rig, fistP: Promise<{ fist: Record<string, number[]> }>) {
  const [gltf, { fist }, plates, wear, works] = await Promise.all([new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/suit.glb`), fistP, loadPlates().catch((e) => { console.error('paint:', e); return null; }), loadWear('suit-wear.webp').catch((e) => { console.error('wear:', e); return null; }), loadWorks().catch((e) => { console.error('works:', e); return null; })]); // without the plates: grey, as baked
  const model = gltf.scene;
  model.position.y = -SHIFT;
  const bone: Record<string, THREE.Object3D> = {};
  const mats: THREE.Material[] = [];
  model.traverse((o) => {
    if (o.name) bone[o.name] = o;
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) { o.frustumCulled = false; mats.push((o as THREE.SkinnedMesh).material as THREE.Material); } // the bounds are the rest pose
  });
  // Fades out as grain (no sorting, no second shader to compile in flight) when the camera has to come close.
  for (const m of mats) m.alphaHash = true;
  rig.fade = (a) => { for (const m of mats) { m.opacity = a; m.visible = a > 0; } };
  const order: THREE.Object3D[] = [];
  bone.hips.traverse((o) => order.push(o));
  const rest = new Map(order.map((o) => [o, o.position.clone()]));
  const restW = (n: string) => { let p = v3(0, 0, 0), o: THREE.Object3D | null = bone[n]; while (o && o !== model) { p.add(rest.get(o) ?? o.position); o = o.parent; } return p; };
  const DOWN = v3(0, -1, 0), unbend = (a: string, b: string) => new THREE.Quaternion().setFromUnitVectors(restW(b).sub(restW(a)).normalize(), DOWN);
  // Model bone -> sim bone and the rotation that straightens its rest limb onto -Y (all model bones rest unrotated).
  const drive = new Map<THREE.Object3D, { s: THREE.Object3D; u: THREE.Quaternion }>();
  const I = new THREE.Quaternion();
  for (const [n, s] of [['hips', rig.root], ['spine', rig.waist], ['chest', rig.chest], ['head', rig.head]] as const) drive.set(bone[n], { s, u: I });
  ['l', 'r'].forEach((x, i) => {
    const ua = unbend('upper_arm_' + x, 'forearm_' + x), fa = unbend('forearm_' + x, 'hand_' + x);
    const th = unbend('thigh_' + x, 'shin_' + x), sh = unbend('shin_' + x, 'foot_' + x);
    for (const [n, s, u] of [['upper_arm', rig.pivots[i], ua], ['forearm', rig.elbows[i], fa], ['hand', rig.hands[i], fa], ['forearm_cover', rig.covers[i], fa],
      ['thigh', rig.hips[i], th], ['kneecap', rig.kneecaps[i], th], ['shin', rig.knees[i], sh], ['foot', rig.ankles[i], sh]] as const) drive.set(bone[n + '_' + x], { s, u });
    for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (const k of [1, 2, 3]) {
      const n = `${f}_${k}_${x}`, q = new THREE.Quaternion().fromArray(fist[n]), rv = rotvec(q), a = rv.length();
      rig.fingers.push({ bone: bone[n], axis: a > 1e-6 ? rv.divideScalar(a) : v3(1, 0, 0), fist: a, side: i === 0 ? 1 : -1, name: n,
        pos: restW(n).sub(restW('hand_' + x)).applyQuaternion(fa) });
    }
  });
  hingePlates(rig, model, bone, restW);
  const helpers = new Set(['pauldron', 'arm_half', 'elbow_half', 'lip_up', 'slide_fore', 'hip_half', 'knee_half', 'toe'].flatMap((n) => [bone[n + '_l'], bone[n + '_r']]));
  // Pistons across the joints: the housing hangs on one limb, the rod on the other, each turned to the other's pin, so they slide as
  // the joint bends. Both pins lie under the plates.
  const pistons = order.filter((o) => o.name.startsWith('pin_a_')).map((a) => {
    const b = bone['pin_b_' + a.name.slice(6)], g = restW(b.name).sub(restW(a.name)), L = g.length(), d = g.normalize();
    return { a, b, d, L, e: d.clone().negate(), pa: v3(0, 0, 0), pb: v3(0, 0, 0) };
  });
  for (const p of pistons) helpers.add(p.a).add(p.b);
  const aimPin = (o: THREE.Object3D, rest: THREE.Vector3, dir: THREE.Vector3) => { o.parent!.getWorldQuaternion(tmpQ).invert(); o.quaternion.setFromUnitVectors(rest, dir.applyQuaternion(tmpQ)); };
  const slidePistons = () => {
    model.parent!.updateMatrixWorld(true);
    for (const p of pistons) { p.a.getWorldPosition(p.pa); p.b.getWorldPosition(p.pb); }
    for (const p of pistons) { aimPin(p.a, p.d, fw.copy(p.pb).sub(p.pa).normalize()); aimPin(p.b, p.e, fw.copy(p.pa).sub(p.pb).normalize());
      const D = p.pa.distanceTo(p.pb) / p.L; p.b.scale.setScalar(Math.min(1, D / 0.87)); p.a.scale.setScalar(Math.min(1, D / 0.5)); } // fully in: neither part comes out past the other's pin
  };
  // Back airbrake flaps: their own layer, on top of any pose.
  const flapB = FLAPS.flatMap((f, k) => [1, -1].map((side) => ({ k, side, b: bone[f.bone + (side > 0 ? '_l' : '_r')] }))).filter((f) => f.b);
  for (const f of flapB) helpers.add(f.b);
  let flapsMoved = false;
  rig.flaps = (u) => {
    const on = u[0] > 0 || u[1] > 0 || u[2] > 0;
    if (!on && !flapsMoved) return;
    flapsMoved = on;
    for (const f of flapB) poseFlap(f.b, rest.get(f.b)!, f.k, u[f.k], f.side);
  };
  const twistAx = (x: string) => restW('hand_' + x).sub(restW('forearm_' + x)).normalize();
  const twAx = { l: twistAx('l'), r: twistAx('r') };
  const simQ = new Map<THREE.Object3D, THREE.Quaternion>(); // sim bone rotation in the suit frame
  const sq = (s: THREE.Object3D): THREE.Quaternion => {
    let q = simQ.get(s);
    if (!q) { q = s.parent === rig.root.parent ? s.quaternion.clone() : sq(s.parent!).clone().multiply(s.quaternion); simQ.set(s, q); }
    return q;
  };
  const gq = new Map<THREE.Object3D, THREE.Quaternion>([[model, I]]);
  const tmpQ = new THREE.Quaternion(), fw = v3(0, 0, 0), wp = v3(0, 0, 0);
  rig.sync = (floorY?: number) => {
    simQ.clear();
    for (const o of order) {
      if (helpers.has(o)) continue;
      const pq = gq.get(o.parent!)!, d = drive.get(o), nm = o.name, x = nm.slice(-1) as 'l' | 'r';
      if (d) o.quaternion.copy(pq).invert().multiply(sq(d.s)).multiply(d.u);
      else if (nm === 'neck') o.quaternion.copy(half(pq.clone().invert().multiply(sq(rig.head))));
      else if (nm.startsWith('forearm_twist')) { // the twist bone takes the hand's twist about the forearm, the hand the rest
        const hd = drive.get(bone['hand_' + x])!;
        o.quaternion.copy(twistOf(pq.clone().invert().multiply(sq(hd.s)).multiply(hd.u), twAx[x]));
      } else if (nm.startsWith('shoulder_')) { o.quaternion.identity(); o.position.copy(rest.get(o)!).add(rig.give[x === 'l' ? 0 : 1]); } // the clavicle: the joint moves, the upper arm turns
      if (o === bone.hips) o.position.copy(rest.get(o)!).sub(v3(0, SHIFT, 0)).applyQuaternion(rig.root.quaternion).add(rig.root.position).add(v3(0, SHIFT, 0));
      gq.set(o, pq.clone().multiply(o.quaternion));
    }
    for (const [i, x] of (['l', 'r'] as const).entries()) {
      const side = i === 0 ? 1 : -1, b = (n: string) => bone[`${n}_${x}`];
      const T = b('upper_arm').quaternion, F = b('forearm').quaternion, h = armHelpers(side, T, F);
      b('pauldron').quaternion.copy(h.pq); b('pauldron').position.copy(rest.get(b('pauldron'))!).add(h.pp).add(rig.give[i]);
      b('arm_half').quaternion.copy(half(T)); b('arm_half').position.copy(rest.get(b('arm_half'))!).addScaledVector(rig.give[i], 0.6);
      b('elbow_half').quaternion.copy(half(F));
      b('lip_up').position.copy(rest.get(b('lip_up'))!).add(h.lip);
      b('slide_fore').position.copy(rest.get(b('slide_fore'))!).add(h.sld);
      b('hip_half').quaternion.copy(half(b('thigh').quaternion));
      b('knee_half').quaternion.copy(half(b('shin').quaternion));
      b('toe').quaternion.identity();
    }
    if (floorY !== undefined) toes(floorY);
    slidePistons();
  };
  const toes = (floorY: number) => {
    // Toe (suit/rig5.py toe_track): the front of the foot stays flat on the ground while the heel lifts.
    model.parent!.updateMatrixWorld(true);
    for (const x of ['l', 'r']) {
      const toe = bone['toe_' + x];
      fw.set(0, 0, 1).applyQuaternion(bone['foot_' + x].getWorldQuaternion(tmpQ));
      toe.getWorldPosition(wp);
      const up = Math.atan2(-fw.y, Math.hypot(fw.x, fw.z)), near = cl((0.022 + 0.045 - (wp.y - floorY)) / 0.035, 0, 1);
      toe.quaternion.setFromAxisAngle(v3(1, 0, 0), -cl(up, 0, 0.733) * near);
    }
  };
  let body: THREE.SkinnedMesh | undefined; model.traverse((o) => { const n = ((o as THREE.Mesh).material as THREE.Material | undefined)?.name; if (n === 'Suit') body = o as THREE.SkinnedMesh; });
  if (body && plates) paintSuit(body, plates, wear);
  for (const m of mats) if (m.name === 'Mechanism' || m.name === 'Lining') ageMetal(m as THREE.MeshStandardMaterial, m.name === 'Lining', works);
  if (body && plates) try { mats.push(addReactors(body)); } catch (e) { console.error('reactors:', e); } // (without them: the plates stay closed)
  rig.root.parent!.add(model);
  // The check (check.ts) shows him from close by with every plate open: a model of its own, on the same bones, only for that time.
  const light: THREE.Object3D[] = []; model.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) light.push(o); });
  let fine: Detail | null = null, coming: Promise<Detail> | null = null;
  if (body) rig.detail = () => (coming ??= (async () => {
    const [raw, b, w2, k2] = await Promise.all([fetch(`${import.meta.env.BASE_URL}models/suit-check.glb.gz`).then((r) => { if (!r.ok) throw new Error(`suit-check: ${r.status}`); return r.arrayBuffer(); }), loadPlates('suit-check-parts'), loadWear('suit-check-wear.webp'), loadWorks('-check')]);
    let u: Uint8Array = new Uint8Array(raw); if (u[0] === 31 && u[1] === 139) u = gunzipSync(u); const g = await new GLTFLoader().parseAsync(u.slice().buffer as ArrayBuffer, ''), group = new THREE.Group(), sk = body!.skeleton, list: THREE.SkinnedMesh[] = []; g.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) list.push(o as THREE.SkinnedMesh); });
    group.visible = false; group.position.copy(body!.position); group.quaternion.copy(body!.quaternion); group.scale.copy(body!.scale); let suit: THREE.SkinnedMesh | null = null;
    for (const m of list) {
      const o = new THREE.SkinnedMesh(m.geometry, m.material), mat = o.material as THREE.MeshStandardMaterial; o.name = `check ${mat.name}`; o.frustumCulled = false; o.bind(sk, body!.bindMatrix); mat.alphaHash = true; mats.push(mat); group.add(o);
      if (mat.name === 'Suit') { suit = o; const ix = o.geometry.getAttribute('skinIndex'), wt = o.geometry.getAttribute('skinWeight'); for (const [name, side, rs] of g.scene.userData.jets as [string, number, number[][]][]) { const n = rig.jets.find((q) => q.name === name && q.side === side)!.joint; for (const [a, c] of rs) for (let i = a; i < a + c; i++) { ix.setXYZW(i, n, n, n, n); wt.setXYZW(i, 1, 0, 0, 0); } } paintSuit(o, b, w2, k2); mats.push(addReactors(o)); }
      else ageMetal(mat, mat.name === 'Lining', k2, true);
    }
    for (const o of group.children) { const m = o as THREE.SkinnedMesh; m.castShadow = body!.castShadow; m.receiveShadow = body!.receiveShadow; if (m.castShadow) plainShadow(m, 0.02); }
    body!.parent!.add(group); return (fine = { group, body: suit!, plates: b });
  })());
  rig.swap = (on) => {
    for (const o of light) o.visible = !(on && fine); if (fine) fine.group.visible = on;
    if (!on && fine) { fine.group.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); const t = m.material as THREE.MeshStandardMaterial; for (const q of [t.map, t.normalMap, t.roughnessMap]) q?.dispose(); t.dispose(); const i = mats.indexOf(t); if (i >= 0) mats.splice(i, 1); }); fine.group.removeFromParent(); fine = coming = null; }
  };
}
