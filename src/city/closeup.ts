// More detail close to the suit, only while it stands, walks, hovers or flies slowly and low: real trees in place of pictures of them, and ground
// textures (the shaders' uClose). Everything stays in memory; only what stands where changes, so nothing has to load on the way.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

export const CLOSEUP = {
  fast: [15, 23], high: [55, 80], // m/s and m above the ground: on below the first, off above the second
  low: { a: 12, b: 40, reach: 80, cars: 22, carReach: 60, things: 70 }, high_: { a: 18, b: 70, reach: 95, cars: 36, carReach: 80, things: 85 }, // trees with all their leaves, simpler ones, how far (m); detailed cars and how far; how far things on the pavement
};
/** Should the detail be on? Keeps its state between the two limits. */
export const wanted = (on: boolean, speed: number, height: number) => (on ? speed < CLOSEUP.fast[1] && height < CLOSEUP.high[1] : speed < CLOSEUP.fast[0] && height < CLOSEUP.high[0]);
/** Radii of the two levels: as many trees as may be, nearest first. d: distances in rising order. */
export function radii(d: ArrayLike<number>, a: number, b: number, reach: number): [number, number] {
  const at = (n: number, max: number) => (n <= 0 ? 0 : d.length > n ? Math.min(max, d[n]) : max), B = at(a + b, reach); return [Math.min(B, at(a, reach * 0.5)), B];
}
/** Watches the frame rate while the detail is on and takes trees and cars away when they cost too much. The ground, the things on the pavement and the nearest few always stay. */
export class Guard {
  share = 1; private t: number[] = []; private wait = 90;
  add(ms: number) {
    if (this.wait > 0) { this.wait--; return; } if (ms > 400) { this.wait = 60; return; }
    this.t.push(ms); if (this.t.length < 100) return;
    const s = this.t.sort((a, b) => a - b), mid = s[50]; this.t = [];
    if (mid > 21 && !(Math.abs(mid - 33.4) < 1.5 && s[90] < 38)) { this.share = this.share > 0.6 ? 0.5 : 0.25; this.wait = 120; } // (a steady 30 is a phone saving power)
  }
  rest() { this.t.length = 0; this.wait = 90; }
}

interface Head { kind: number; level: number; tint: number; leaf: string; n: number; i: number; p: number; a: number; u: number; x: number }
export interface NearMat { (level: number, tint: THREE.Color, leafKind: number): THREE.ShaderMaterial }
export async function nearTrees(base: string, material: NearMat) {
  const r = await fetch(`${base}trees.bin`); if (!r.ok) throw new Error(`trees.bin: ${r.status}`);
  let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = gunzipSync(b); // (a server may have unpacked it already)
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), heads = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Head[], at = b.byteOffset + 4 + n, root = new THREE.Group(); root.matrixAutoUpdate = false;
  const sets = heads.map((h) => {
    const g = new THREE.InstancedBufferGeometry(), put = (name: string, a: THREE.TypedArray, size: number) => g.setAttribute(name, new THREE.BufferAttribute(a, size, true));
    put('aP', new Int16Array(b.buffer, at + h.p, h.n * 4), 4); put('aN', new Int8Array(b.buffer, at + h.a, h.n * 4), 4); put('aU', new Uint16Array(b.buffer, at + h.u, h.n * 2), 2);
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.buffer, at + h.x, h.i), 1));
    const room = 64, spots = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTree', spots); g.instanceCount = 1; spots.setXYZW(0, 1e6, 1e6, 1, h.kind); // one far away: into the graphics card now, not when first seen
    const m = new THREE.Mesh(g, material(h.level, new THREE.Color(h.tint), h.leaf === 'ash' ? 1 : 0)); m.frustumCulled = false; root.add(m); return { ...h, g, m, spots, room };
  });
  return {
    root, tris: () => sets.reduce((s, o) => s + (o.g.instanceCount * o.i) / 3, 0),
    /** Trees (x, z, height, kind + turn) for each level. */
    fill(level: number, list: ArrayLike<number>[]) {
      for (const s of sets) if (s.level === level) {
        let n = 0; for (const t of list) if (Math.floor(t[3]) === s.kind && n < s.room) s.spots.setXYZW(n++, t[0], t[1], t[2], t[3]);
        s.g.instanceCount = n; s.m.visible = n > 0; s.spots.needsUpdate = true;
      }
    },
  };
}
