// Vapour cone near the speed of sound: a thin shell of condensed air round the shoulders, apex ahead, dense at its rim and
// torn off behind. With it a pressure ring runs out across the flight path. Graphics only, one draw call.
import * as THREE from 'three';
import { acquireTextures, fragHead, fragTop, premultiplied, readFog, releaseTextures, step, vertHead, vertTail, type Fx, type FxOptions } from './common';
import { Kind, Particles } from './particles';

const R = 1.5, L = 1.5, WHITE = new THREE.Color(0.95, 0.975, 1); // m
const vert = /* glsl */ `
  uniform float uTime; uniform vec2 uFog; varying vec2 vUv; varying float vRim, vF;
  ${vertHead}
  void main() {
    // x: angle, y: 0 at the apex .. 1 at the rim. A bell, not a straight cone; the rim breathes a little.
    float a = position.x, t = position.y, r = ${R.toFixed(2)} * pow(t, 0.62) * (1.0 + 0.05 * sin(a * 3.0 + uTime * 9.0) * t);
    vec3 p = vec3(cos(a) * r, sin(a) * r, -${L.toFixed(2)} * t), n = normalize(vec3(cos(a), sin(a), 0.75));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vRim = 1.0 - abs(dot(normalize(normalMatrix * n), normalize(mv.xyz)));
    vUv = vec2(a / 6.2832, t); vF = smoothstep(0.4, 1.6, -mv.z);
    if (uFog.y > 0.0) vF *= 1.0 - smoothstep(uFog.x, uFog.y, -mv.z);
    gl_Position = projectionMatrix * mv;
    ${vertTail}
  }`;
const frag = /* glsl */ `
  uniform vec3 uCol; uniform float uK, uTime; varying vec2 vUv; varying float vRim, vF;
  ${fragHead}
  void main() {
    ${fragTop}
    float t = vUv.y, n = n2(vec2(vUv.x * 2.0, t * 0.35 - uTime * 1.6)), m = n2(vec2(vUv.x * 5.0 + 0.3, t * 0.8 - uTime * 2.7));
    float tear = smoothstep(0.0, 0.3, 1.0 - t + (n - 0.5) * 0.45);                       // ragged end
    float a = smoothstep(0.08, 0.75, t) * tear * (0.55 + 0.45 * vRim * vRim) * (0.35 + 1.0 * (0.6 * n + 0.4 * m));
    a = clamp(a * uK * vF * 1.5, 0.0, 0.88);
    gl_FragColor = vec4(uCol * a, a);
  }`;

export class VapourCone implements Fx {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private time = 0; private k = 0; private want = 0;
  constructor(private scene: THREE.Object3D, private p: Particles, o: FxOptions = {}) {
    const A = o.quality === 'low' ? 28 : 44, B = 8, pos: number[] = [], idx: number[] = [], w = A + 1;
    for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) { pos.push((i / A) * Math.PI * 2, j / B, 0); if (i < A && j < B) { const q = j * w + i; idx.push(q, q + 1, q + w, q + 1, q + w + 1, q + w); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, ...premultiplied, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uK: { value: 0 }, uFog: { value: new THREE.Vector2() }, uCol: { value: WHITE }, uNoise: { value: acquireTextures().noise } } }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 9; scene.add(this.mesh);
  }
  get strength() { return this.k; }
  /** Every frame: where the body is, the unit flight direction, and whether the air condenses now. */
  set(at: THREE.Vector3, dir: THREE.Vector3, on: boolean) {
    this.mesh.position.copy(at).addScaledVector(dir, 0.75); this.mesh.lookAt(dir.x + this.mesh.position.x, dir.y + this.mesh.position.y, dir.z + this.mesh.position.z);
    this.want = on ? 1 : 0;
  }
  /** The pressure ring that breaks off as the cone forms. */
  ring(at: THREE.Vector3, dir: THREE.Vector3) {
    this.p.emit(Kind.ring, at.x, at.y, at.z, dir.x, dir.y, dir.z, 1, 1.5, 46, 0.9, 0, 0.3, WHITE, 0.4, 0, -1e5, 0.85);
  }
  update(dt: number) {
    const h = step(dt), u = this.mesh.material.uniforms; this.time = (this.time + h) % 100;
    this.k += (this.want - this.k) * Math.min(1, h * (this.want ? 12 : 5));
    u.uTime.value = this.time; u.uK.value = this.k; this.mesh.visible = this.k > 0.02;
    if (this.mesh.visible) readFog(this.scene, u.uFog.value);
  }
  shift(o: THREE.Vector3) { this.mesh.position.add(o); }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); releaseTextures(); }
}
