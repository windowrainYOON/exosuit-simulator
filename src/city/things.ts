// Models of the cars (two levels) and of what stands on the pavement (scripts/city/street-things.mjs): one file, drawn as instances.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

interface Head { name: string; level: number; n: number; i: number; axle?: [number, number, number]; p: number; a: number; u: number; x: number }
export interface Model { name: string; level: number; tris: number; axle: [number, number, number]; geo: THREE.BufferGeometry }
export async function loadModels(url: string): Promise<Model[]> {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`);
  let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = gunzipSync(b);
  const n = new DataView(b.buffer, b.byteOffset).getUint32(0, true), at = b.byteOffset + 4 + n;
  return (JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Head[]).map((h) => {
    const geo = new THREE.BufferGeometry(), put = (name: string, a: THREE.TypedArray, size: number) => geo.setAttribute(name, new THREE.BufferAttribute(a, size, true));
    put('aP', new Int16Array(b.buffer, at + h.p, h.n * 4), 4); put('aN', new Int8Array(b.buffer, at + h.a, h.n * 4), 4); put('aU', new Uint16Array(b.buffer, at + h.u, h.n * 2), 2);
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(b.buffer, at + h.x, h.i), 1)); return { name: h.name, level: h.level, tris: h.i / 3, axle: h.axle ?? [0, 0, 0], geo };
  });
}
/** Copies of one shape, set anew now and then or every frame. `names`: instance attributes of 4 numbers each. Starts with one far away, so that it is in the graphics card before it is seen. */
export class Copies {
  readonly mesh: THREE.Mesh; count = 0; private g = new THREE.InstancedBufferGeometry(); private at: THREE.InstancedBufferAttribute[];
  constructor(geo: THREE.BufferGeometry, material: THREE.Material, names: string[], readonly room: number, order = 0) {
    if (geo.index) this.g.setIndex(geo.index); for (const [k, a] of Object.entries(geo.attributes)) this.g.setAttribute(k, a);
    this.at = names.map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4).setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(n, a); return a; });
    this.at[0].setXYZW(0, 1e6, 1e6, 0, 0); this.g.instanceCount = 1; this.mesh = new THREE.Mesh(this.g, material); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  begin() { this.count = 0; }
  add(x: number, z: number, h: number, w: number, a = 0, b = 0, c = 0) { if (this.count >= this.room) return; this.at[0].setXYZW(this.count, x, z, h, w); this.at[1]?.setXYZW(this.count, a, b, c, 0); this.count++; }
  end() { this.g.instanceCount = this.count; this.mesh.visible = this.count > 0; for (const a of this.at) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * 4); a.needsUpdate = true; } }
}
/** What the camera sees, for things that are put into the picture one by one. */
export class Seen {
  private f = new THREE.Frustum(); private m = new THREE.Matrix4(); private s = new THREE.Sphere();
  from(camera: THREE.Camera) { camera.updateMatrixWorld(); this.f.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), THREE.WebGLCoordinateSystem, camera.reversedDepth); return this; }
  ball(x: number, y: number, z: number, r: number) { this.s.center.set(x, y, z); this.s.radius = r; return this.f.intersectsSphere(this.s); }
}
