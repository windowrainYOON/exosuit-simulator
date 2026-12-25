// Suit model: the user's own armor design (3D Builds artifact "도면 재현 장갑 슈트"), converted by
// scripts/suit2bin.mjs into public/models/suit.bin: rigid parts per bone, limbs straightened to hang along -Y
// (the sim's rest pose), shoulders at y 0, soles at -1.44 (cfg.comHeight), 1.80 m tall. Not a copy of any film suit.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/** Rest-pose rig sizes (m) printed by scripts/suit2bin.mjs. */
export const RIG = {
  shoulder: [0.217, 0, -0.019], // left (+X); right mirrors x
  upperArm: 0.2785, // shoulder -> elbow
  forearm: 0.2631, // elbow -> wrist
  hip: [0.122, -0.521, -0.002],
  thigh: 0.4073, // hip -> knee
  shin: 0.5151, // knee -> sole
  head: [0, 0.166, -0.008],
  hinge: [0.0284, -0.124, -0.0333], // forearm cover hinge (left), elbow-local
  hingeAxis: [0.1225, 0.9923, -0.0156],
  waist: [0, -0.429, 0.008], // spine ball joint (pelvis -> waist)
  chest: [0, -0.224, 0], // chest ball joint (waist -> chest); shoulders and head hang on the chest
  ankle: 0.4144, // knee -> ankle
};

/** Bones are plain objects: parts hang on them rigidly. Left = index 0 (+X), right = 1 (-X). */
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
  // Finger bones arrive with the model (loadSuit): curl 0..1 = setFromAxisAngle(axis, curl * fist).
  const fingers: { bone: THREE.Object3D; axis: THREE.Vector3; fist: number; side: number; name: string }[] = [];
  // Forearm covers (weapon bay lids) turn on their hinge: quaternion from hingeAxes[i] and an angle.
  const covers = [1, -1].map((sg, i) => B(m(RIG.hinge, sg), elbows[i]));
  const hingeAxes = [1, -1].map((sg) => new THREE.Vector3(sg * RIG.hingeAxis[0], RIG.hingeAxis[1], RIG.hingeAxis[2]));
  return { root, waist, chest, head, pivots, elbows, hands, hips, knees, ankles, kneecaps, covers, hingeAxes, fingers };
}
type Rig = ReturnType<typeof buildRig>;

const mats = {
  silver: new THREE.MeshStandardMaterial({ color: 0xc3c6ca, metalness: 0.8, roughness: 0.3 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x6f7379, metalness: 0.6, roughness: 0.5 }),
};

/** Loads suit.bin and hangs each part group on its bone. The suit is invisible until it arrives. */
export async function loadSuit(rig: Rig) {
  const buf = await (await fetch(`${import.meta.env.BASE_URL}models/suit.bin`)).arrayBuffer();
  const hl = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const base = 4 + hl;
  const bones: Record<string, THREE.Object3D> = {
    root: rig.root, waist: rig.waist, chest: rig.chest, head: rig.head, shL: rig.pivots[0], shR: rig.pivots[1],
    elL: rig.elbows[0], elR: rig.elbows[1], handL: rig.hands[0], handR: rig.hands[1], hipL: rig.hips[0], hipR: rig.hips[1],
    knL: rig.knees[0], knR: rig.knees[1], anL: rig.ankles[0], anR: rig.ankles[1], kcL: rig.kneecaps[0], kcR: rig.kneecaps[1],
    coverL: rig.covers[0], coverR: rig.covers[1],
  };
  for (const f of header.rig as { name: string; parent: string; pos: number[]; axis: number[]; fist: number }[]) {
    const b = new THREE.Object3D();
    b.position.fromArray(f.pos);
    bones[f.parent].add(b);
    bones[f.name] = b;
    rig.fingers.push({ bone: b, axis: new THREE.Vector3().fromArray(f.axis), fist: f.fist, side: f.name.endsWith('L') ? 1 : -1, name: f.name });
  }
  for (const g of header.groups as { bone: string; mat: 'silver' | 'dark'; v: number; i: number; big: boolean; min: number[]; max: number[]; offset: number }[]) {
    const q = new Int16Array(buf, base + g.offset, g.v * 3);
    const pos = new Float32Array(g.v * 3);
    for (let i = 0; i < pos.length; i++) { const k = i % 3; pos[i] = g.min[k] + ((q[i] + 32767) / 65534) * (g.max[k] - g.min[k]); }
    const ib = base + g.offset + Math.ceil((g.v * 6) / 4) * 4;
    const idx = g.big ? new Uint32Array(buf, ib, g.i) : new Uint16Array(buf, ib, g.i);
    let geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const bone = bones[g.bone];
    if (g.bone.startsWith('cover')) geo.translate(-bone.position.x, -bone.position.y, -bone.position.z); // hinge-local
    geo = toCreasedNormals(geo, (40 * Math.PI) / 180); // smooth curves, sharp panel edges
    bone.add(new THREE.Mesh(geo, mats[g.mat]));
  }
}
