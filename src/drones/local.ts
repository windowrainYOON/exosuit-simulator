// The drones that belong to one map (scripts/drones/local.py) instead of the town's: their picture, and how they carry themselves in a mission.
import * as THREE from 'three';
import type { Drone } from './fly';

export type Home = 'canyon' | 'ruins';
/** kinds: every second is the other one. easy: share of the usual speed on their round; ring: m round the place; wear: how rusty. */
export const HOME: Record<Home, { kinds: [string, string]; easy: number; ring: number; wear: number; rust: number }> = {
  canyon: { kinds: ['mapper', 'soarer'], easy: 0.5, ring: 40, wear: 0.32, rust: 0xb98a5c }, // dust of the rock
  ruins: { kinds: ['orb', 'strider'], easy: 0.3, ring: 24, wear: 0.40, rust: 0x4a2412 },
};
export const kindOf = (h: Home, i: number) => HOME[h].kinds[i % 2];
/** How a drone goes round its place (x, y, z): over the canyon in wide sweeps up and down like birds; in the dead town by fits and starts, it stops, trembles, darts off. `t` s, `i` which one. */
export function manner(h: Home, d: Drone, i: number, g: { x: number; y: number; z: number }, t: number, dt: number) {
  const H = HOME[h], x = d.pos.x - g.x, z = d.pos.z - g.z, r = Math.hypot(x, z) || 1, ring = H.ring * (1 + 0.18 * Math.sin(i * 2.1)), dir = i % 2 && h === 'canyon' ? -1 : 1, off = Math.max(-1, Math.min(1, (r - ring) / 12));
  d.face = Math.atan2(x, z) + dir * (Math.PI / 2 + off); let up = g.y + (i % 2 ? 5 : -3);
  if (h === 'canyon') { d.easy = H.easy * (1 + 0.25 * Math.sin(t * 0.7 + i)); up += 11 * Math.sin(t * 0.55 + i * 1.9); }
  else { const c = (t * 0.42 + i * 0.37) % 1, go = c > 0.45 && c < 0.8; d.easy = go ? H.easy * 1.9 : 0.02; if (!go) d.face += 0.5 * Math.sin(t * 9 + i * 3); up += 2.5 * Math.sin(t * 1.3 + i) + (go ? 0 : 0.35 * Math.sin(t * 21 + i)); }
  d.pos.y += (up - d.pos.y) * Math.min(1, dt * 1.6);
}
interface Shape { geo: THREE.BufferGeometry; rotors: number[][] }
interface One { root: THREE.Group; spin: THREE.Object3D[]; kind: string }
export class LocalDrones {
  private shapes = new Map<string, Shape>(); private all: One[] = []; private mat: THREE.MeshStandardMaterial; private blade = new THREE.BoxGeometry(2, 0.012, 0.09); private dark = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.6 }); private blur = new THREE.MeshBasicMaterial({ color: 0x9a9a9a, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }); private disc = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2); private t = 0;
  constructor(private scene: THREE.Object3D, readonly home: Home) {
    const H = HOME[home]; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (s) => { // paint worn off in patches, dust or rust
      s.uniforms.uWear = { value: H.wear }; s.uniforms.uRust = { value: new THREE.Color(H.rust) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vAt; uniform float uWear; uniform vec3 uRust; float h3(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + 1.0), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float worn = n3(vAt * 3.1) * 0.55 + n3(vAt * 8.7) * 0.3 + n3(vAt * 27.0) * 0.15; worn = smoothstep(1.0 - uWear - 0.12, 1.0 - uWear + 0.10, worn + 0.18); if (max(vColor.r, max(vColor.g, vColor.b)) < 0.075) worn = 0.0; diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.28 * n3(vAt * 14.0)), uRust * (0.6 + 0.8 * n3(vAt * 40.0)), worn);`);
    };
  }
  async load(url: string) {
    const b = await fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.arrayBuffer(); }), n = new DataView(b).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Record<string, { at: number; nv: number; ni: number; rotors: number[][] }>;
    for (const k of HOME[this.home].kinds) {
      const { at, nv, ni, rotors } = J[k]; let o = 4 + n + at; const P = new Int16Array(b, o, nv * 4); o += nv * 8; const N = new Int8Array(b, o, nv * 4); o += nv * 4; const C = new Uint8Array(b, o, nv * 4); o += nv * 4; const K = new Uint8Array(b, o, nv * 2); o += (nv * 2 + 3) & ~3; const geo = new THREE.BufferGeometry(), p = new Float32Array(nv * 3), q = new Float32Array(nv * 3), c = new Float32Array(nv * 3);
      for (let i = 0; i < nv; i++) { p[i * 3] = -P[i * 4 + 2] / 1000; p[i * 3 + 1] = P[i * 4 + 1] / 1000 - 8; p[i * 3 + 2] = P[i * 4] / 1000; q[i * 3] = -N[i * 4 + 2] / 127; q[i * 3 + 1] = N[i * 4 + 1] / 127; q[i * 3 + 2] = N[i * 4] / 127; const l = N[i * 4 + 3] > 0 ? 6 : 0.4 + (0.6 * K[i * 2]) / 255; for (let j = 0; j < 3; j++) c[i * 3 + j] = (C[i * 4 + j] / 255) ** 2.2 * l; }
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(q, 3)); geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o, ni), 1)); this.shapes.set(k, { geo, rotors });
    }
  }
  get ready() { return this.shapes.size > 0; }
  /** m to its edge. */
  reach = (i: number) => (kindOf(this.home, i) === 'soarer' ? 3.1 : kindOf(this.home, i) === 'mapper' ? 2.4 : 1.6);
  private make(i: number): One {
    const kind = kindOf(this.home, i), s = this.shapes.get(kind)!, root = new THREE.Group(), body = new THREE.Mesh(s.geo, this.mat), spin: THREE.Object3D[] = []; root.add(body);
    for (const [x, y, z, r, aft] of s.rotors) { const hub = new THREE.Group(), turn = new THREE.Group(), a = new THREE.Mesh(this.blade, this.dark), d = new THREE.Mesh(this.disc, this.blur); hub.position.set(-z, y, x); hub.scale.set(r, 1, r); if (aft) { hub.rotation.x = Math.PI / 2; } const q = a.clone(); q.rotation.y = Math.PI / 2; turn.add(a, q); hub.add(turn, d); root.add(hub); spin.push(turn); }
    root.visible = false; this.scene.add(root); return { root, spin, kind };
  }
  draw(list: Drone[], alive: (i: number) => boolean, dt: number) {
    if (!this.ready) return; this.t += dt; for (let i = 0; i < list.length; i++) { const on = alive(i); if (!on && !this.all[i]) continue; const o = (this.all[i] ??= this.make(i)); o.root.visible = on; if (!on) continue; o.root.position.copy(list[i].pos); o.root.quaternion.copy(list[i].quat); o.spin.forEach((r, k) => (r.rotation.y = this.t * (k % 2 ? -31 : 33) + k)); }
  }
}
