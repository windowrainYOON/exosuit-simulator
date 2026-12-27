// The drone models as data: public/models/drones.bin, made by scripts/drones/bake.mjs.
import * as THREE from 'three';
export type ModelName = 'quad' | 'taxi' | 'courier' | 'lifter' | 'film' | 'filmHead' | 'pod' | 'hauler';
export interface Model { name: ModelName; near: THREE.BufferGeometry; far: THREE.BufferGeometry; box: THREE.Box3; /** Rotors: x, y, z, radius, turning axis (for the blurred discs). */ rotors: number[][] }
interface Head { name: ModelName; far: boolean; n: number; idx: number; scale: number; pos: number; nor: number; uv: number; col: number; srf: number; pi: number; i: number; piv: number[][]; box: number[] }
export function readModels(buf: ArrayBuffer): Map<ModelName, Model> {
  const len = new DataView(buf).getUint32(0, true), heads = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as Head[], B = 4 + len, out = new Map<ModelName, Model>();
  const lin = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  for (const h of heads) {
    const g = new THREE.BufferGeometry(), pos = new Float32Array(h.n * 3), nor = new Int8Array(h.n * 4), uv = new Float32Array(h.n * 2), col = new Float32Array(h.n * 4), piv = new Float32Array(h.n * 4), ax = new Float32Array(h.n * 3);
    const p = new Int16Array(buf, B + h.pos, h.n * 3), u = new Int16Array(buf, B + h.uv, h.n * 2), c = new Uint8Array(buf, B + h.col, h.n * 4), pi = new Uint8Array(buf, B + h.pi, h.n), r = h.piv.map(() => 0);
    nor.set(new Int8Array(buf, B + h.nor, h.n * 4));
    for (let i = 0; i < h.n; i++) {
      const w = h.piv[pi[i]];
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = (p[i * 3 + k] / 32767) * h.scale; col[i * 4 + k] = lin[c[i * 4 + k]]; ax[i * 3 + k] = w[4 + k]; }
      col[i * 4 + 3] = c[i * 4 + 3] / 255; uv[i * 2] = u[i * 2] / 2048; uv[i * 2 + 1] = u[i * 2 + 1] / 2048; piv.set(w.slice(0, 4), i * 4);
      if (w[3]) r[pi[i]] = Math.max(r[pi[i]], Math.hypot(pos[i * 3] - w[0], pos[i * 3 + 1] - w[1], pos[i * 3 + 2] - w[2]));
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); // w = open sky seen
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('surf', new THREE.BufferAttribute(new Uint8Array(buf, B + h.srf, h.n * 4).slice(), 4));
    g.setAttribute('pivot', new THREE.BufferAttribute(piv, 4)); g.setAttribute('axis', new THREE.BufferAttribute(ax, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, B + h.i, h.idx).slice(), 1));
    const m = out.get(h.name) ?? ({ name: h.name } as Model); out.set(h.name, m);
    if (h.far) m.far = g; else { m.near = g; m.box = new THREE.Box3(new THREE.Vector3(...h.box.slice(0, 3)), new THREE.Vector3(...h.box.slice(3))); m.rotors = h.piv.map((w, k) => [w[0], w[1], w[2], r[k], w[4], w[5], w[6]]).filter((w, k) => h.piv[k][3] && Math.abs(w[4]) < 0.5); }
  }
  return out;
}
