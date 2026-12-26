// Bake the suit's motion clips (motion/suit_motions_all.glb: retargeted from Quaternius' Universal Animation Library,
// CC0) into public/models/anims.json. The clips use the suit's own bone names. Per frame: limb directions in the
// body frame (+Y up, +Z forward, +X left, as the sim), ankle pitch (+ = toes down, 0 = model rest), pelvis / chest
// rotation, the mean finger joint angle per hand (rad), the forearm cover (weapon bay lid) opening per arm (rad), and
// per hand the finger direction (wrist -> middle knuckle) and palm normal ((index - pinky knuckle) x finger direction). Airborne clips carry the body attitude in the hips
// rotation; the sim's physics sets the attitude, so for them the hips rotation is taken out (limbs in the hips frame).
// Also the fist pose: per finger joint, its local rotation at the most curled frame.
// Usage: node scripts/anim2json.mjs motion/suit_motions_all.glb public/models/anims.json
import fs from 'fs';
import * as THREE from 'three';
import { load } from './gltfclip.mjs';
const [SRC, OUT] = process.argv.slice(2);
const L = load(SRC);
// Every clip in the file is baked (the motion folder is the source of truth for the suit's motion).
// Clips that keep their pelvis rotation (feet on the ground, or a lean that is part of the pose).
const KEEP_HIPS = new Set(['Jump_Start', 'Jump_Air', 'Jump_Land', 'Idle', 'Walk', 'Jog', 'Run', 'Turn_L', 'Turn_R', 'Launch_Charge', 'Launch', 'Land_Soft', 'Land_Hard',
  'Brace', 'Stagger', 'Slam', 'Chest_Charge_Ground', 'Chest_Hold_Ground', 'Chest_Fire_Ground',
  'Takeoff_Soft', 'Run_Takeoff_Hover', 'Recoil_Control_Hover_L', 'Recoil_Control_Hover_R']);
const LOCO = ['Walk', 'Jog', 'Run'];
const FPS = 20;
const P = (W, n) => new THREE.Vector3().setFromMatrixPosition(W[L.id[n]]);
const Q = (W, n) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(W[L.id[n]]));
const dir = (W, a, b) => P(W, b).sub(P(W, a)).normalize();
const FINGERS = { l: [], r: [] };
for (const s of ['l', 'r']) for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (const k of [1, 2, 3]) FINGERS[s].push(`${f}_${k}_${s}`);
const curl = (W, s) => {
  let sum = 0;
  for (const n of FINGERS[s]) {
    const par = L.g.nodes.findIndex((x) => x.children?.includes(L.id[n]));
    const q = Q(W, L.g.nodes[par].name).invert().multiply(Q(W, n));
    sum += 2 * Math.acos(Math.min(1, Math.abs(q.w)));
  }
  return sum / FINGERS[s].length;
};
const ankle = (W, s) => { // twist of the foot about its X axis in the shin frame
  const q = Q(W, 'shin_' + s).invert().multiply(Q(W, 'foot_' + s));
  const sg = q.w < 0 ? -1 : 1;
  return 2 * Math.atan2(sg * q.x, sg * q.w);
};
const R0 = L.pose('Idle', 0);
// Fist pose per hand: each finger joint's local rotation at the frame with the most curl (the sim scales it by curl).
const fist = {};
for (const s of ['l', 'r']) {
  let best = -1, BW = null;
  for (const name of Object.keys(L.clips)) for (let k = 0; k <= 10; k++) { const W = L.pose(name, (k / 10) * L.dur(name)), c = curl(W, s); if (c > best) { best = c; BW = W; } }
  for (const n of FINGERS[s]) {
    const par = L.g.nodes.findIndex((x) => x.children?.includes(L.id[n]));
    fist[n] = Q(BW, L.g.nodes[par].name).invert().multiply(Q(BW, n)).toArray().map((v) => +v.toFixed(4));
  }
}
const legLen = P(R0, 'thigh_l').distanceTo(P(R0, 'shin_l')) + P(R0, 'shin_l').distanceTo(P(R0, 'foot_l'));
const r3 = (v) => +v.toFixed(3);
const out = { source: 'suit motion clips, retargeted from Quaternius Universal Animation Library (CC0)', legLen: r3(legLen), fist, clips: {} };
for (const name of Object.keys(L.clips)) {
  const dur = L.dur(name), n = Math.max(2, Math.round(dur * FPS)), frames = [];
  for (let k = 0; k < n; k++) {
    const W = L.pose(name, (k / n) * dur);
    const hipsW = Q(W, 'hips'), att = KEEP_HIPS.has(name) ? new THREE.Quaternion() : hipsW.clone().invert();
    const hips = att.clone().multiply(hipsW), chest = hipsW.clone().invert().multiply(Q(W, 'chest'));
    const b = (v) => v.applyQuaternion(att).toArray();
    const f = [];
    for (const s of ['l', 'r']) f.push(...b(dir(W, 'upper_arm_' + s, 'forearm_' + s)), ...b(dir(W, 'forearm_' + s, 'hand_' + s)));
    for (const s of ['l', 'r']) f.push(...b(dir(W, 'thigh_' + s, 'shin_' + s)), ...b(dir(W, 'shin_' + s, 'foot_' + s)), ankle(W, s));
    const cover = (s) => { const q = Q(W, 'forearm_' + s).invert().multiply(Q(W, 'forearm_cover_' + s)); return 2 * Math.acos(Math.min(1, Math.abs(q.w))); };
    f.push(...hips.toArray(), ...chest.toArray(), curl(W, 'l'), curl(W, 'r'), cover('l'), cover('r'));
    for (const s of ['l', 'r']) {
      const fd = dir(W, 'hand_' + s, 'middle_1_' + s), pn = P(W, 'index_1_' + s).sub(P(W, 'pinky_1_' + s)).cross(fd).normalize();
      f.push(...b(fd), ...b(pn));
    }
    frames.push(f.map(r3));
  }
  // Loops: phase 0 = left foot furthest forward; natural ground speed = 2 x the foot's travel under the hips per cycle.
  let v = 0;
  if (LOCO.includes(name)) {
    let best = -1e9, mn = 1e9, off = 0;
    for (let k = 0; k < n; k++) {
      const W = L.pose(name, (k / n) * dur), z = P(W, 'foot_l').z - P(W, 'hips').z;
      if (z > best) { best = z; off = k; }
      mn = Math.min(mn, z);
    }
    v = (2 * (best - mn)) / dur;
    frames.push(...frames.splice(0, off));
  }
  out.clips[name] = { dur: r3(dur), speed: r3(v), frames };
  console.log(name.padEnd(20), 'dur', dur.toFixed(2), 'frames', n, v ? `speed ${v.toFixed(2)} m/s` : '');
}
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('clips', Object.keys(out.clips).length, 'legLen', legLen.toFixed(3), 'bytes', fs.statSync(OUT).size);
