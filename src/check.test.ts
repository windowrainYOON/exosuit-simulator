import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHECK, CLACKS, LIFT, MOTORS, openAt, panels, poseAt } from './check';
import { LIFTS } from './paint';
import * as THREE from 'three';
import { fullFaces, plainShadow } from './plainshape';
/** Positions and triangles of the body, as they lie in the file. */
function body() {
  const b = new Uint8Array(readFileSync('public/models/suit.glb')), d = new DataView(b.buffer, b.byteOffset), n = d.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + n))), B = 28 + n, p = g.meshes[0].primitives[0], acc = (i: number) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView], c = a.type === 'VEC3' ? 3 : 1, size = ({ 5122: 2, 5123: 2, 5125: 4, 5126: 4 } as Record<number, number>)[a.componentType], st = v.byteStride ?? size * c, o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float64Array(a.count * c); for (let k = 0; k < a.count; k++) for (let j = 0; j < c; j++) { const q = B + o + k * st + j * size; out[k * c + j] = a.componentType === 5126 ? d.getFloat32(q, true) : a.componentType === 5125 ? d.getUint32(q, true) : a.componentType === 5123 ? d.getUint16(q, true) : d.getInt16(q, true) / (a.normalized ? 32767 : 1); } return out; };
  return { P: Float32Array.from(acc(p.attributes.POSITION)), I: acc(p.indices), k: (gunzipSync(new Uint8Array(readFileSync('public/models/suit-parts.bin.gz'))) as Uint8Array).filter((_: number, i: number) => i % 2 === 0) };
}
describe('the check of the suit', () => {
  it('many plates, on both sides alike, every kind of the list among them, none goes far, all shut at both ends', () => {
    const { P, I, k } = body(), l = panels(P, I, k); expect(l.length).toBeGreaterThan(50); expect(l.length).toBeLessThanOrEqual(LIFTS); expect([...new Set(l.map((p) => p.kind))].sort()).toEqual(Object.keys(LIFT).sort());
    for (const p of l) { let far = 0; for (let i = 0; i < p.move.length; i += 3) far = Math.max(far, Math.hypot(p.move[i], p.move[i + 1], p.move[i + 2])); expect([p.kind, far > 0.005 && far < 0.13]).toEqual([p.kind, true]); expect(p.t).toBeGreaterThan(CHECK.feet); expect([p.kind, p.t + p.hold + 0.6 < CHECK.end]).toEqual([p.kind, true]); }
    for (const kind of ['calf', 'knee', 'thighfront', 'pec', 'shoulderpl', 'forepl']) { const s = [1, -1].map((d) => l.filter((p) => p.kind === kind && Math.sign(P[p.verts[0] * 3]) === d).length); expect([kind, s[0] === s[1] && s[0] > 0]).toEqual([kind, true]); }
  });
  it('the triangles of the shadow, which lie behind in the same index, do not join the plates', () => { const { P, I, k } = body(), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1)); expect(plainShadow(new THREE.Mesh(g), 0.02)).toBeGreaterThan(1000); expect(fullFaces(g).length).toBe(I.length); expect(panels(P, fullFaces(g), k).length).toBe(panels(P, I, k).length); });
  it('something moves all the time, and nothing jumps', () => { const flat = (t: number) => { const p = poseAt(t); return [...p.hip, ...p.knee, ...p.ankle, ...p.elbow, ...p.wrist, ...p.lid, ...p.ribs, ...p.flaps, p.hatch, p.calf, p.waist, ...p.head, p.spread, p.finger(0, 2) * p.fingers]; }; let was = flat(0), still = 0; for (let t = 0; t < CHECK.end; t += 1 / 60) { const q = flat(t), d = Math.max(...q.map((v, i) => Math.abs(v - was[i]))); expect([t.toFixed(2), d < 0.16]).toEqual([t.toFixed(2), true]); still = d > 1e-4 || t < CHECK.feet ? 0 : still + 1 / 60; expect(still).toBeLessThan(1.6); was = q; } });
  it('opens and shuts', () => { expect([openAt(1, 1), openAt(1.4, 1) > 0.9, openAt(3, 1)]).toEqual([0, true, 0]); for (const t of [...MOTORS.map((m) => m[0]), ...CLACKS]) expect(t).toBeLessThan(CHECK.end); });
});
