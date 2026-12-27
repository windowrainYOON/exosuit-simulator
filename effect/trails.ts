// Vapour trails of fast flight and hard turns: from each hand or foot two thin strands that wind round each other,
// spread and fade in the air they were left in. All trails are one draw call.
import * as THREE from 'three';
import { acquireTextures, fragHead, fragTop, premultiplied, readFog, releaseTextures, rng, step, vertHead, vertTail, type Fx, type FxOptions } from './common';

const vert = /* glsl */ `
  attribute vec4 aA, aB, aTA, aTB; attribute vec2 aSeed; // ends (pos + birth), their directions + strength, seed + distance flown
  uniform float uTime, uLife, uTwist, uWide; uniform vec2 uFog;
  varying vec2 vUv; varying float vA, vN, vD;
  ${vertHead}
  void main() {
    float t = position.x, side = position.y, strand = position.z;
    vec3 a = aA.xyz, b = aB.xyz; float len = distance(a, b);
    vec3 ta = aTA.xyz * len, tb = aTB.xyz * len; float t2 = t * t, t3 = t2 * t;
    vec3 c = a * (2.0 * t3 - 3.0 * t2 + 1.0) + ta * (t3 - 2.0 * t2 + t) + b * (3.0 * t2 - 2.0 * t3) + tb * (t3 - t2);
    vec3 dir = normalize(mix(aTA.xyz, aTB.xyz, t) + vec3(1e-5));
    float age = uTime - mix(aA.w, aB.w, t), n = clamp(age / uLife, 0.0, 1.0), k = mix(aTA.w, aTB.w, t);
    vN = n; vUv = vec2(aSeed.y + len * t, side); vA = k; vD = strand;
    if (k <= 0.001 || len < 1e-4 || aB.w < 0.0 || uTime - aB.w > uLife) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    // Two strands wound round the path; the winding opens with age.
    vec3 u = normalize(cross(dir, vec3(0.31, 0.94, 0.11))), v = cross(dir, u);
    // By age, not by place: the braid stands still behind the suit and only turns slowly (by place it would flicker at speed).
    float ph = age * uTwist + uTime * 5.0 + strand * 3.14159 + aSeed.x * 6.28, rad = (0.03 + 0.24 * sqrt(n) * (0.6 + 0.5 * k)) / uWide; // a thick trail: the strands merge into one
    c += (u * cos(ph) + v * sin(ph)) * rad;
    c += vec3(sin(vUv.x * 0.31 + aSeed.x * 9.0), sin(vUv.x * 0.43 + aSeed.x * 5.0), cos(vUv.x * 0.37)) * 0.22 * n * n; // the air drifts
    vec4 mv = viewMatrix * vec4(c, 1.0); vec3 dv = (viewMatrix * vec4(dir, 0.0)).xyz, sd = normalize(cross(dv, mv.xyz) + vec3(1e-6, 0.0, 0.0));
    float w = (0.01 + (0.03 + 0.13 * sqrt(n) + 0.12 * n) * (0.55 + 0.6 * k)) * uWide, px = -mv.z * 0.0016;
    vA *= min(1.0, w / px) * smoothstep(0.25, 1.2, -mv.z); w = max(w, px);
    if (uFog.y > 0.0) vA *= 1.0 - smoothstep(uFog.x, uFog.y, -mv.z);
    mv.xyz += sd * side * w;
    gl_Position = projectionMatrix * mv;
    ${vertTail}
  }`;
const frag = /* glsl */ `
  uniform vec3 uCol; uniform float uTime; varying vec2 vUv; varying float vA, vN, vD;
  ${fragHead}
  void main() {
    ${fragTop}
    float w = 1.0 - vUv.y * vUv.y, n = n2(vec2(vUv.x * 0.045 + vD * 0.37, vUv.y * 0.11 + vD * 0.5)), m = n2(vec2(vUv.x * 0.17, vUv.y * 0.2 + 0.3 + vD * 0.21));
    float a = w * w * smoothstep(0.12 + 0.5 * vN, 0.62 + 0.42 * vN, n * 0.65 + m * 0.35 + 0.3 * (1.0 - vN)); // wisps tear as they age
    a *= vA * smoothstep(0.0, 0.012, vN) * pow(1.0 - vN, 1.4) * 0.8;
    vec3 c = uCol * (0.86 + 0.14 * vUv.y);
    gl_FragColor = vec4(c * a, a);
  }`;

/** Trail strength 0..1 from the speed (m/s) and the load (g, 1 = straight flight). */
export const vapourStrength = (speed: number, g: number) => {
  const v = Math.max(0, Math.min(1, (speed - 45) / 75)), l = Math.max(0, Math.min(1, (g - 1.6) / 4.5));
  return v <= 0 ? 0 : Math.min(1, v * 0.3 + Math.sqrt(v) * l);
};

const STRIDE = 18;
export class VapourTrails implements Fx {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  readonly segments: number;
  private buf: THREE.InstancedInterleavedBuffer;
  private head: Int32Array; private lastT: Float32Array; private dist: Float32Array; private live: Uint8Array; private seed: Float32Array; private prev: Float32Array; private want: Float32Array; private tip: Float32Array; private dir: Float32Array;
  private time = 0;
  private quietAt = 0;
  /** `count` = number of sources (hands and feet: 4). `life` = seconds a trail stays, `wide` = times as thick, `jump` = m in one frame that count as a teleport. */
  constructor(private scene: THREE.Object3D, readonly count = 4, private o: FxOptions & { life?: number; color?: THREE.Color; wide?: number; jump?: number; twist?: number } = {}) {
    const low = o.quality === 'low', N = (this.segments = low ? 26 : 44), r = rng(o.seed ?? 4), sub = low ? 4 : 6, life = o.life ?? 1.3;
    const g = new THREE.InstancedBufferGeometry(), pos: number[] = [], idx: number[] = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i <= sub; i++) { const b = pos.length / 3; pos.push(i / sub, -1, s, i / sub, 1, s); if (i < sub) idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(N * count * STRIDE), STRIDE, 1); this.buf.setUsage(THREE.DynamicDrawUsage);
    ['aA', 'aB', 'aTA', 'aTB', 'aSeed'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, i < 4 ? 4 : 2, i * 4)));
    g.instanceCount = N * count;
    const c = o.color?.clone() ?? new THREE.Color(0.95, 0.975, 1);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, ...premultiplied, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uLife: { value: life }, uTwist: { value: o.twist ?? (low ? 60 : 105) }, uWide: { value: o.wide ?? 1 }, uFog: { value: new THREE.Vector2() }, uCol: { value: c }, uNoise: { value: acquireTextures().noise } } }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 9; scene.add(this.mesh);
    this.head = new Int32Array(count); this.lastT = new Float32Array(count); this.dist = new Float32Array(count); this.live = new Uint8Array(count);
    this.seed = Float32Array.from({ length: count }, r); this.prev = new Float32Array(count * 7); this.want = new Float32Array(count); this.tip = new Float32Array(count * 3); this.dir = new Float32Array(count * 3);
    this.clear();
  }
  /** Source `i` is at `p` (world) and leaves a trail of `strength` 0..1 (see `vapourStrength`). Every frame, before `update`. */
  set(i: number, p: THREE.Vector3, strength: number) { this.tip[i * 3] = p.x; this.tip[i * 3 + 1] = p.y; this.tip[i * 3 + 2] = p.z; this.want[i] = Math.max(0, Math.min(1, strength)); }
  /** Source `i` starts anew somewhere else; what it left stays in the air. */
  cut(i: number) { this.live[i] = 0; }
  /** After a teleport or respawn: drops all trails. */
  clear() { this.live.fill(0); const a = this.buf.array; for (let i = 0; i < a.length; i += STRIDE) { a[i + 3] = a[i + 7] = -1e6; a[i + 11] = a[i + 15] = 0; } this.quietAt = 0; this.all(); this.mesh.visible = false; }
  private all() { this.buf.clearUpdateRanges(); this.buf.needsUpdate = true; }

  update(dt: number) {
    const h = step(dt), u = this.mesh.material.uniforms, a = this.buf.array as Float32Array, N = this.segments, P = this.prev, T = this.tip, D = this.dir, life = u.uLife.value as number;
    if (h > 0) {
      this.time += h;
      const every = life / (N - 2); let wrote = false;
      for (let i = 0; i < this.count; i++) {
        const j = i * 3, q = i * 7, k = this.want[i];
        if (!this.live[i]) {
          if (k <= 0.001) continue;
          this.live[i] = 1; P[q] = T[j]; P[q + 1] = T[j + 1]; P[q + 2] = T[j + 2]; P[q + 3] = P[q + 4] = P[q + 5] = 0; P[q + 6] = 0; this.lastT[i] = this.time; this.dist[i] = 0; continue;
        }
        const dx = T[j] - P[q], dy = T[j + 1] - P[q + 1], dz = T[j + 2] - P[q + 2], d = Math.hypot(dx, dy, dz);
        if (d < 1e-3) continue;
        if (d > (this.o.jump ?? 60)) { this.live[i] = 0; continue; } // a jump: not one long line across the sky
        // Direction at the tip: eased a little so the joints stay smooth.
        const fresh = P[q + 3] === 0 && P[q + 4] === 0 && P[q + 5] === 0;
        const o = (i * N + this.head[i]) * STRIDE;
        D[j] = dx / d; D[j + 1] = dy / d; D[j + 2] = dz / d;
        a[o] = P[q]; a[o + 1] = P[q + 1]; a[o + 2] = P[q + 2]; a[o + 3] = this.lastT[i];
        a[o + 4] = T[j]; a[o + 5] = T[j + 1]; a[o + 6] = T[j + 2]; a[o + 7] = this.time;
        a[o + 8] = fresh ? D[j] : P[q + 3]; a[o + 9] = fresh ? D[j + 1] : P[q + 4]; a[o + 10] = fresh ? D[j + 2] : P[q + 5]; a[o + 11] = P[q + 6];
        a[o + 12] = D[j]; a[o + 13] = D[j + 1]; a[o + 14] = D[j + 2]; a[o + 15] = k;
        a[o + 16] = this.seed[i]; a[o + 17] = this.dist[i];
        wrote = true;
        if (this.time - this.lastT[i] >= every) { // this piece is done: the next one starts here
          this.head[i] = (this.head[i] + 1) % N; this.dist[i] += d; this.lastT[i] = this.time;
          P[q] = T[j]; P[q + 1] = T[j + 1]; P[q + 2] = T[j + 2]; P[q + 3] = D[j]; P[q + 4] = D[j + 1]; P[q + 5] = D[j + 2];
          if (k <= 0.001 && P[q + 6] <= 0.001) this.live[i] = 0;
          P[q + 6] = k;
        }
        if (k > 0.001 || P[q + 6] > 0.001) this.quietAt = this.time + life;
      }
      if (wrote) this.all();
      this.mesh.visible = this.time < this.quietAt;
      if (!this.mesh.visible && this.time > 600) { this.time = 0; this.clear(); }
    }
    u.uTime.value = this.time;
    readFog(this.scene, u.uFog.value);
  }
  shift(o: THREE.Vector3) {
    const a = this.buf.array, P = this.prev, T = this.tip;
    for (let i = 0; i < a.length; i += STRIDE) { a[i] += o.x; a[i + 1] += o.y; a[i + 2] += o.z; a[i + 4] += o.x; a[i + 5] += o.y; a[i + 6] += o.z; }
    for (let i = 0; i < this.count; i++) { P[i * 7] += o.x; P[i * 7 + 1] += o.y; P[i * 7 + 2] += o.z; T[i * 3] += o.x; T[i * 3 + 1] += o.y; T[i * 3 + 2] += o.z; }
    this.all();
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); releaseTextures(); }
}
