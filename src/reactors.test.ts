import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cutOut, DEEP, place, reactorShape, W } from './reactors';

/** The body (first part) of suit.glb as plain numbers. */
function body() {
  const u = readFileSync('public/models/suit.glb'), b = new DataView(u.buffer, u.byteOffset, u.byteLength), n = b.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(u.subarray(20, 20 + n))), at = 28 + n, p = j.meshes[0].primitives[0];
  const read = (i: number, k: number) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], o = at + (v.byteOffset ?? 0) + (a.byteOffset ?? 0), s = a.componentType === 5123 ? 2 : 4, st = v.byteStride ?? s * k; return Array.from({ length: a.count * k }, (_, c) => { const q = o + Math.floor(c / k) * st + (c % k) * s; return a.componentType === 5126 ? b.getFloat32(q, true) : s === 2 ? b.getUint16(q, true) : b.getUint32(q, true); }); };
  return { P: read(p.attributes.POSITION, 3), I: read(p.indices, 1) };
}
describe('small reactors between the plates', () => {
  const { P, I } = body(), list = place(P, I), cuts = list.filter((s) => s.kind === 'cut');
  it('each finds its plates, left and right alike', () => {
    for (const s of list) { const o = list.find((q) => q !== s && q.name === s.name); if (!o) { expect(Math.abs(s.c.x), s.name).toBeLessThan(0.002); continue; } expect(o.c.distanceTo(new THREE.Vector3(-s.c.x, s.c.y, s.c.z)), s.name).toBeLessThan(0.004); }
    for (const s of cuts) for (const h of s.top) expect(Math.abs(h), s.name).toBeLessThan(0.008); // the slot lies along the surface, not across a step
  });
  it('no two slots share a triangle, and every slot opens something', () => { const r = cutOut(P, I, list); expect(r.twice).toBe(0); expect(r.idx.length).toBe(I.length); for (const s of cuts) expect(cutOut(P, I, [s]).from.length, s.name).toBeGreaterThan(0); });
  it('the light lies below the plates', () => { for (const s of cuts) { const g = reactorShape([s]).attributes, d = new THREE.Vector3(); let top = -1; for (let i = 0; i < g.position.count; i++) if (g.aGlow.getX(i) > 0.5) { d.fromBufferAttribute(g.position as THREE.BufferAttribute, i).sub(s.c); top = Math.max(top, d.dot(s.n)); } expect(top, s.name).toBeLessThan(Math.max(...s.top) - 0.003); } expect(W).toBeLessThan(DEEP); });
});
