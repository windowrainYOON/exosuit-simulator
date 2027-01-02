// The patrols' lights and the relay tower of the missions (twists.ts), drawn: a small craft with a lamp, the cone of its light, the spot on the ground; over the tower a lamp that says whether it still sends.
import * as THREE from 'three';
import type { Run } from './race';
import { headOf, spotOf } from './twists';

const WARM = new THREE.Color(1, 0.86, 0.55), RED = new THREE.Color(1, 0.18, 0.1);
export class TwistView {
  private root = new THREE.Group(); private of: Run | null = null; private t = 0; private heads: THREE.Group[] = []; private cones: THREE.Mesh[] = []; private spots: THREE.Mesh[] = []; private beacon: THREE.Sprite; private tone = new THREE.Color();
  private coneM = new THREE.ShaderMaterial({ name: 'patrol-light', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uC: { value: new THREE.Color() } },
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying float vU; varying vec3 vN, vV; void main() { vU = uv.y; vec4 w = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-w.xyz); gl_Position = projectionMatrix * w;
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uC; varying float vU; varying vec3 vN, vV; void main() {
#include <logdepthbuf_fragment>
  float e = pow(abs(dot(normalize(vN), normalize(vV))), 1.6), a = e * mix(0.10, 0.42, vU * vU); gl_FragColor = vec4(uC * a, a * 0.35); }` }); // vU: 1 at the lamp; its rim melts away
  private spotM: THREE.MeshBasicMaterial; private geo = new THREE.CylinderGeometry(0.06, 1, 1, 40, 1, true).translate(0, 0.5, 0); private disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  constructor(scene: THREE.Object3D) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, '#fff'); l.addColorStop(0.7, 'rgba(255,255,255,.75)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); const map = new THREE.CanvasTexture(c);
    this.spotM = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.5, depthWrite: false, fog: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
    this.beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xff7a2e, transparent: true, depthWrite: false, fog: false, toneMapped: false })); this.beacon.visible = false; this.root.add(this.beacon); this.root.renderOrder = 7; scene.add(this.root);
  }
  private craft() { const g = new THREE.Group(), m = (k: number, e = 0) => new THREE.MeshStandardMaterial({ color: k, roughness: 0.5, metalness: 0.3, emissive: k, emissiveIntensity: e }), b = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), m(0xdfe3e6, 0.1)); b.scale.y = 0.45; const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), m(0xffe0a0, 3)); lamp.position.y = -0.4; g.add(b, lamp); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2, r = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 18), m(0x30343a)); r.rotation.x = Math.PI / 2; r.position.set(Math.cos(a) * 1.5, 0.12, Math.sin(a) * 1.5); g.add(r); } return g; }
  private clear() { for (const o of [...this.heads, ...this.cones, ...this.spots]) this.root.remove(o); this.heads = []; this.cones = []; this.spots = []; }
  update(dt: number, r: Run | null) {
    if (r && (r.done || r.failed)) r = null; if (r !== this.of) { this.of = r; this.clear(); for (const _ of r?.watch?.lamps ?? []) { const h = this.craft(), c = new THREE.Mesh(this.geo, this.coneM), s = new THREE.Mesh(this.disc, this.spotM); c.frustumCulled = s.frustumCulled = false; this.heads.push(h); this.cones.push(c); this.spots.push(s); this.root.add(h, c, s); } } this.t += dt;
    if (r?.watch) { const w = r.watch; this.tone.copy(WARM).lerp(RED, Math.min(1, r.seen * 1.4)); this.coneM.uniforms.uC.value.copy(this.tone); this.spotM.color.copy(this.tone);
      w.lamps.forEach((l, i) => { const h = headOf(l, w.t), s = spotOf(l, w.t), a = new THREE.Vector3(...h), b = new THREE.Vector3(s[0], l.y, s[1]), d = a.clone().sub(b), L = d.length(); this.heads[i].position.copy(a); this.heads[i].rotation.y = w.t * 0.2 + i; this.cones[i].position.copy(b); this.cones[i].scale.set(l.r, L, l.r); this.cones[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L)); this.spots[i].position.copy(b).setY(l.y + 0.25); this.spots[i].scale.setScalar(l.r * 1.1); }); }
    const t = r?.tower; this.beacon.visible = !!t; if (t) { const [x, y, z] = r!.c.tower!; this.beacon.position.set(x, y, z); const k = t.on ? 0.5 + 0.5 * Math.sin(this.t * 7) : 1; this.beacon.scale.setScalar(t.on ? 7 + 6 * k : 5); this.beacon.material.color.set(t.on ? 0xff7a2e : 0x5dffa0); this.beacon.material.opacity = t.on ? 0.35 + 0.65 * k : 0.4; }
  }
}
