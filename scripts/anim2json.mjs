// Bake clips from Quaternius' Universal Animation Library (CC0; github.com/J-Ponzo/gltf-universal-animation-library)
// into public/models/anims.json for the suit rig: per frame, limb directions in the body frame (+Y up, +Z forward,
// +X left, as the sim), ankle pitch (+ = toes down, 0 = flat), and pelvis / chest rotation deltas from the idle stance.
// Usage: node scripts/anim2json.mjs <AnimationLibrary_Godot_Standard.gltf> public/models/anims.json
import fs from 'fs';
import * as THREE from 'three';
import { load } from './gltfclip.mjs';
const [SRC, OUT] = process.argv.slice(2);
const L = load(SRC);
const CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Land', 'Crouch_Idle_Loop'];
const FPS = 30, X = new THREE.Vector3(1, 0, 0);
const P = (W, n) => new THREE.Vector3().setFromMatrixPosition(W[L.id['DEF-' + n]]);
const Q = (W, n) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(W[L.id['DEF-' + n]]));
const dir = (W, a, b) => P(W, b).sub(P(W, a)).normalize();
/** Toes-down angle of the foot in the shin's frame (0 = foot at right angles to the shin). */
const ankleRaw = (W, s) => {
  const sh = dir(W, 'shin.' + s, 'foot.' + s), f = dir(W, 'foot.' + s, 'toe.' + s), fwd = sh.clone().cross(X).normalize();
  return Math.atan2(f.dot(sh), f.dot(fwd));
};
const T0 = L.pose('A_TPose', 0);
const ank0 = { L: ankleRaw(T0, 'L'), R: ankleRaw(T0, 'R') };
const I0 = L.pose('Idle_Loop', 0); // spine rest = upright idle (the T-pose arches the chest back)
const hipsQ0 = Q(I0, 'hips'), chestQ0 = Q(I0, 'spine.003');
const legLen = P(T0, 'thigh.L').distanceTo(P(T0, 'shin.L')) + P(T0, 'shin.L').distanceTo(P(T0, 'foot.L'));
const r3 = (v) => +v.toFixed(3);
const out = { source: 'Quaternius Universal Animation Library (CC0)', legLen: r3(legLen), clips: {} };
for (const name of CLIPS) {
  const dur = L.dur(name), n = Math.max(2, Math.round(dur * FPS)), frames = [];
  for (let k = 0; k < n; k++) {
    const W = L.pose(name, (k / n) * dur);
    const hips = Q(W, 'hips').multiply(hipsQ0.clone().invert());
    const chest = hips.clone().invert().multiply(Q(W, 'spine.003').multiply(chestQ0.clone().invert()));
    const f = [];
    for (const s of ['L', 'R']) f.push(...dir(W, 'upper_arm.' + s, 'forearm.' + s).toArray(), ...dir(W, 'forearm.' + s, 'hand.' + s).toArray());
    for (const s of ['L', 'R']) f.push(...dir(W, 'thigh.' + s, 'shin.' + s).toArray(), ...dir(W, 'shin.' + s, 'foot.' + s).toArray(), ankleRaw(W, s) - ank0[s]);
    f.push(...hips.toArray(), ...chest.toArray());
    frames.push(f.map(r3));
  }
  // Loops: phase 0 = left foot furthest forward; natural ground speed = 2 x the foot's travel under the hips per cycle.
  let off = 0, v = 0;
  if (['Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop'].includes(name)) {
    let best = -1e9, mn = 1e9;
    for (let k = 0; k < n; k++) {
      const W = L.pose(name, (k / n) * dur), z = P(W, 'foot.L').z - P(W, 'hips').z;
      if (z > best) { best = z; off = k; }
      mn = Math.min(mn, z);
    }
    v = (2 * (best - mn)) / dur;
    frames.push(...frames.splice(0, off)); // rotate so frame 0 is the phase origin
  }
  out.clips[name] = { dur: r3(dur), speed: r3(v), frames };
  console.log(name, 'dur', dur.toFixed(2), 'frames', n, 'speed', v.toFixed(2), 'm/s (source scale)');
}
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('legLen', legLen.toFixed(3), 'bytes', fs.statSync(OUT).size);
