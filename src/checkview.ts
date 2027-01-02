// Moves the model through the check of check.ts: joints on top of his pose, the plates in the vertex shader (paint.ts), a dark lining with lit lines under each open plate.
import * as THREE from 'three';
import { CHECK, CLACKS, MOTORS, OPEN_GLSL, packed, type Panel, panels, type Pose, poseAt } from './check';
import { LIGHT } from './reactors';
import { loadPlates } from './paint';
import { fullFaces } from './plainshape';
import type { buildRig } from './suitModel';

type Rig = ReturnType<typeof buildRig>; const E = new THREE.Euler(), Q = new THREE.Quaternion(), add = (o: THREE.Object3D, x: number, y: number, z: number) => { if (x || y || z) o.quaternion.multiply(Q.setFromEuler(E.set(x, y, z))); };
/** Thin parts, where a lining would come out on the other side. */
const BARE = /^(toe|heel|instep|hand|disc|neck)$/;
export class CheckView {
  now: Pose | null = null; private list: Panel[] = []; private bed: THREE.SkinnedMesh | null = null; private made = false; private was = 0;
  constructor(private suit: THREE.Object3D, private play: (what: 'servo' | 'flaps', g: number, r: number) => void) {}
  /** Finds the plates: once, when the first check begins. */
  async make() {
    if (this.made) return; this.made = true; let mesh: THREE.SkinnedMesh | null = null; this.suit.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh && (m.material as THREE.Material).name === 'Suit') mesh = m; }); if (!mesh) { this.made = false; return; } const m = mesh as THREE.SkinnedMesh, g = m.geometry, b = await loadPlates(), pos = g.getAttribute('position'), n = pos.count, P = new Float32Array(n * 3), k = new Uint8Array(n);
    for (let i = 0; i < n; i++) { P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i); if (i * 2 < b.length) k[i] = b[i * 2]; } const all = fullFaces(g); const skin = g.getAttribute('skinIndex'), own = /^(jet_|airbrake|forearm_cover)/; this.list = panels(P, all, k).filter((p) => !own.test(m.skeleton.bones[skin.getX(p.verts[0])].name)); // (those turn on hinges of their own)
    if (this.list.length < 40) console.warn('check: only', this.list.length, 'plates');
    const a = new Float32Array(n * 4), mine = new Uint8Array(n); this.list.forEach((p) => { const w = packed(p.t, p.hold, p.y); p.verts.forEach((v, q) => { a[v * 4] = p.move[q * 3]; a[v * 4 + 1] = p.move[q * 3 + 1]; a[v * 4 + 2] = p.move[q * 3 + 2]; a[v * 4 + 3] = w; mine[v] = BARE.test(p.kind) ? 3 : 1; }); }); g.setAttribute('aLift', new THREE.BufferAttribute(a, 4));
    // the lining under them: the outer faces again, a little deeper than a plate is thick; not their walls and inner faces (number 0, and what touches those)
    const key = (i: number) => `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`, deep = new Set<string>(); for (let i = 0; i < n; i++) if (mine[i] && !k[i]) deep.add(key(i)); for (let i = 0; i < n; i++) if (mine[i] && deep.has(key(i))) mine[i] = 2;
    const ix: number[] = []; for (let i = 0; i < all.length; i += 3) if (mine[all[i]] === 1 && mine[all[i + 1]] === 1 && mine[all[i + 2]] === 1) ix.push(all[i], all[i + 1], all[i + 2]); const bg = new THREE.BufferGeometry(); for (const q of ['position', 'normal', 'skinIndex', 'skinWeight', 'aLift']) bg.setAttribute(q, g.getAttribute(q)); bg.setIndex(ix);
    const mat = new THREE.MeshStandardMaterial({ color: 0x1b1f25, roughness: 0.5, metalness: 0.75, side: THREE.DoubleSide }); mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, LIGHT); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLift; uniform float uCheck; varying vec3 vRest; varying float vOpen;\n' + OPEN_GLSL).replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; transformed -= normalize(normal) * 0.0054; vOpen = plateOpen(uCheck, aLift.w);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; varying float vOpen; uniform vec3 uReactor;').replace('#include <color_fragment>', '#include <color_fragment>\nif (vOpen < 0.04) discard; float rib = abs(fract(vRest.y * 62.0) - 0.5) * 2.0, box = step(0.5, fract(sin(floor(vRest.y * 31.0) * 12.9 + floor((vRest.x + vRest.z) * 40.0) * 78.2) * 43758.5)); diffuseColor.rgb *= 0.45 + 0.75 * smoothstep(0.25, 0.5, rib) + 0.5 * box;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uReactor * (1.9 * smoothstep(0.13, 0.03, abs(fract(vRest.y * 15.5) - 0.5)) + 0.05);'); };
    const bed = new THREE.SkinnedMesh(bg, mat); bed.bind(m.skeleton, m.bindMatrix); bed.frustumCulled = false; bed.visible = false; bed.position.copy(m.position); bed.quaternion.copy(m.quaternion); bed.scale.copy(m.scale); m.parent!.add(bed); this.bed = bed;
  }
  /** After his own pose: the joints. t: s of the check; null: none. */
  joints(rig: Rig, t: number | null) {
    const p = (this.now = t === null ? null : poseAt(t)); if (!p) { if (this.was) { LIGHT.uCheck.value = 0; if (this.bed) this.bed.visible = false; this.was = 0; } return; }
    if (!this.made) void this.make(); LIGHT.uCheck.value = t!; if (this.bed) this.bed.visible = t! > CHECK.feet;
    for (const i of [0, 1]) { const s = i ? -1 : 1; add(rig.hips[i], p.hip[i], 0, 0); add(rig.knees[i], p.knee[i], 0, 0); add(rig.ankles[i], p.ankle[i], 0, p.roll[i]); add(rig.kneecaps[i], p.hip[i] + p.knee[i] / 2, 0, 0);
      if (p.arm > 0 || p.spread) { rig.pivots[i].quaternion.slerp(Q.setFromEuler(E.set(-0.12 * p.arm, 0, s * (0.16 * p.arm + p.spread * 1.2))), Math.max(p.arm, Math.min(1, p.spread * 2.4))); rig.elbows[i].quaternion.slerp(Q.setFromEuler(E.set(-p.elbow[i], s * -0.12, 0)), p.arm); rig.hands[i].quaternion.slerp(Q.setFromEuler(E.set(-p.bend[i], s * (p.wrist[i] + 0.2), 0)), p.arm); }
      if (p.lid[i]) rig.covers[i].quaternion.setFromAxisAngle(rig.hingeAxes[i], -s * 1.5 * p.lid[i]); }
    add(rig.waist, 0, p.waist, 0); add(rig.chest, 0, p.waist * 1.7, 0); // (not the head: it looks ahead by itself)
    if (p.fingers > 0.01) for (const f of rig.fingers) { const i = ['thumb', 'index', 'middle', 'ring', 'pinky'].findIndex((n) => f.name.startsWith(n)), c = p.finger(f.side > 0 ? 0 : 1, i) * f.fist; f.bone.quaternion.slerp(Q.setFromAxisAngle(f.axis, c), p.fingers); }
    const from = this.was, hear = (a: number) => a > from && a <= t! && t! - from < 0.5; for (const [a, r] of MOTORS) if (hear(a)) this.play('servo', 0.5, r); for (const a of CLACKS) if (hear(a)) this.play('flaps', 0.5, 1.15); this.was = Math.max(t!, 1e-3); LIGHT.uPower.value = 0.1 + 1.5 * p.light;
  }
}
export { CHECK };
