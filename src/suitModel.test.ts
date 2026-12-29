// The suit model's helper bones (armHelpers) follow the same rules as its baked clips, and RIG matches suit.glb.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
// @ts-ignore: plain .mjs node helper
import { load } from '../scripts/gltfclip.mjs';
import { armHelpers, RIG, SHIFT } from './suitModel';

const L = load('motion/suit_motions_all.glb');
const par: number[] = [];
L.g.nodes.forEach((n: { children?: number[] }, i: number) => (n.children || []).forEach((c) => (par[c] = i)));
const local = (Wm: THREE.Matrix4[], n: string) => {
  const i = L.id[n], p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  new THREE.Matrix4().copy(Wm[par[i]]).invert().multiply(Wm[i]).decompose(p, q, s);
  return { p, q };
};
const restT = (n: string) => new THREE.Vector3().fromArray(L.g.nodes[L.id[n]].translation || [0, 0, 0]);

describe('suit model', () => {
  it('arm helper bones match the clips', () => {
    let qErr = 0, pErr = 0;
    for (const name of Object.keys(L.clips)) for (let k = 0; k < 4; k++) {
      const Wm = L.pose(name, (k / 4) * L.dur(name));
      for (const [side, x] of [[1, 'l'], [-1, 'r']] as const) {
        const T = local(Wm, 'shoulder_' + x).q.multiply(local(Wm, 'upper_arm_' + x).q), F = local(Wm, 'forearm_' + x).q;
        const h = armHelpers(side, T, F), pa = local(Wm, 'pauldron_' + x);
        qErr = Math.max(qErr, h.pq.angleTo(pa.q));
        pErr = Math.max(pErr, h.pp.distanceTo(pa.p.sub(restT('pauldron_' + x))),
          h.lip.distanceTo(local(Wm, 'lip_up_' + x).p.sub(restT('lip_up_' + x))),
          h.sld.distanceTo(local(Wm, 'slide_fore_' + x).p.sub(restT('slide_fore_' + x))));
      }
    }
    expect(qErr).toBeLessThan(0.02); // rad
    expect(pErr).toBeLessThan(0.002); // m
  });
  it('RIG matches the model skeleton', () => {
    const M = load('public/models/suit.glb'), mp: number[] = [];
    M.g.nodes.forEach((n: { children?: number[] }, i: number) => (n.children || []).forEach((c) => (mp[c] = i)));
    const P = (n: string) => { const p = new THREE.Vector3(); for (let i = M.id[n]; i !== undefined; i = mp[i]) p.add(new THREE.Vector3().fromArray(M.g.nodes[i].translation || [0, 0, 0])); return p.y -= SHIFT, p; };
    expect(P('upper_arm_l').distanceTo(new THREE.Vector3().fromArray(RIG.shoulder))).toBeLessThan(0.002);
    expect(P('thigh_l').distanceTo(new THREE.Vector3().fromArray(RIG.hip))).toBeLessThan(0.002);
    expect(Math.abs(P('forearm_l').distanceTo(P('upper_arm_l')) - RIG.upperArm)).toBeLessThan(0.002);
    expect(Math.abs(P('hand_l').distanceTo(P('forearm_l')) - RIG.forearm)).toBeLessThan(0.002);
  });
  it('every piston has both its pins, on different limbs', () => {
    const M = load('public/models/suit.glb'), names: string[] = M.g.nodes.map((n: { name?: string }) => n.name ?? ''), par = (n: string) => M.g.nodes.find((q: { children?: number[] }) => q.children?.includes(names.indexOf(n)))?.name;
    const a = names.filter((n) => n.startsWith('pin_a_')); expect(a.length).toBe(20);
    for (const n of a) { const b = 'pin_b_' + n.slice(6); expect(names).toContain(b); expect(par(n)).not.toBe(par(b)); expect(par(b)).toBeTruthy(); }
  });
});
