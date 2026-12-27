// Light beam: charge glow with light drawn in, release flash, sustained beam, impact glow and sparks, fade.
// The beam is a tube whose glow is worked out from the distance between the view ray and the beam axis (no texture
// strip, so it looks right from the side and from behind the shoulder).
import * as THREE from 'three';
import { acquireTextures, fragHead, fragTop, premultiplied, releaseTextures, rng, step, vertHead, vertTail, type Fx, type FxOptions } from './common';
import { Kind, Particles } from './particles';

export type BeamOptions = { /** Core radius (m): palm 0.035, chest 0.075. */ radius?: number; /** Screen colour of the sheath. */ color?: THREE.Color };

const bodyVert = /* glsl */ `
  uniform float uLen, uW; varying vec3 vP;
  ${vertHead}
  void main() {
    vP = vec3(position.xy * uW, position.z * (uLen + uW * 2.0) - uW); // axis = local +Z
    vec4 mvPosition = modelViewMatrix * vec4(vP, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    ${vertTail}
  }`;
const bodyFrag = /* glsl */ `
  uniform vec3 uCam, uCol; uniform float uLen, uW, uR, uTime, uPow, uFade, uSeed; varying vec3 vP;
  ${fragHead}
  void main() {
    ${fragTop}
    vec3 rd = normalize(vP - uCam);
    float dd = max(dot(rd.xy, rd.xy), 1e-5), s = max(-dot(uCam.xy, rd.xy) / dd, 0.0), z = uCam.z + rd.z * s;
    float zc = clamp(z, 0.0, uLen);
    if (z != zc && abs(rd.z) > 1e-4) { s = max((zc - uCam.z) / rd.z, 0.0); z = zc; }
    vec3 p = uCam + rd * s; float r = length(p.xy), far = max(uR, s * 0.0011); // never thinner than a pixel or so
    float along = min(1.0 / sqrt(dd), 3.0); // looking down the beam passes through more light
    float ang = atan(p.y, p.x) / 6.2832, fl = z / uR * 0.012 - uTime * 3.2;
    float n = n2(vec2(ang + z * 0.35 / (uR * 40.0) - uTime * 0.6, fl + uSeed)), m = n2(vec2(-ang * 2.0 + uTime * 0.9, fl * 2.3 + 0.37));
    float x = r / far, thin = mix(0.25, 1.0, uFade);
    float core = exp(-pow(x / (0.85 * thin), 2.0) * (1.0 + 0.6 * m));
    float sheath = exp(-x * x * 0.24 / thin) * (0.35 + 1.1 * n * n);
    float strand = pow(max(0.0, 1.0 - abs(x - 1.75 - 0.9 * (m - 0.5)) * 1.1), 3.0) * smoothstep(0.42, 0.8, n); // loose filaments round the core
    float halo = exp(-x * 0.62) * 0.34;
    float k = uPow * uFade * along, ends = smoothstep(uW, 0.0, max(-p.z, p.z - uLen)) * smoothstep(uW, uW * 0.55, r);
    vec3 c = vec3(1.0) * core * 2.6 * uFade + uCol * (sheath * 1.7 + strand * 1.5 + halo);
    c = (1.0 - exp(-c * k)) * ends;
    gl_FragColor = vec4(c, max(c.g, c.b) * 0.55);
  }`;
const spotVert = /* glsl */ `
  uniform float uSize, uLift; varying vec2 vUv;
  ${vertHead}
  void main() {
    vUv = position.xy;
    vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    mvPosition.xyz += vec3(position.xy * uSize, 0.0) - normalize(mvPosition.xyz) * min(uSize * uLift, -mvPosition.z * 0.4); // pulled forward: not cut by the hand
    gl_Position = projectionMatrix * mvPosition;
    ${vertTail}
  }`;
const spotFrag = /* glsl */ `
  uniform vec3 uCol; uniform float uK, uFlash, uHit, uTime, uSeed; varying vec2 vUv;
  ${fragHead}
  float hash1(float x) { return fract(sin(x * 91.345 + uSeed) * 4753.5453); }
  void main() {
    ${fragTop}
    float r = length(vUv); if (r > 1.0) discard;
    float a = atan(vUv.y, vUv.x) / 6.2832 + 0.5, edge = smoothstep(1.0, 0.6, r), motes = 0.0;
    // Charge: light drawn in along curved paths, two layers.
    if (uHit < 0.1 && uK > 0.0) for (int l = 0; l < 2; l++) {
      float cells = l == 0 ? 11.0 : 17.0, b = a + float(l) * 0.37 + 0.12 * r + uTime * (l == 0 ? 0.05 : -0.04), id = mod(floor(fract(b) * cells), cells) + float(l) * 31.0;
      float ph = uTime * (1.3 + 0.9 * hash1(id)) + hash1(id + 7.0), at = pow(1.0 - fract(ph), 1.6) * 0.95, across = (fract(b * cells) - 0.5) / cells * 6.2832 * r;
      float dr = r - at, tail = smoothstep(0.24, 0.0, dr) * smoothstep(-0.012, 0.004, dr);
      motes += tail * exp(-pow(across / 0.013, 2.0)) * smoothstep(0.0, 0.25, fract(ph)) * step(hash1(id + floor(ph) * 3.0), 0.8);
    }
    float swirl = n2(vec2(a * 2.0 + r * 1.2 - uTime * 0.5, r * 0.8 + uTime * 0.9));
    float R = uHit > 0.5 ? 0.13 : 0.05 + 0.1 * uK;
    float core = exp(-pow(r / R, 2.0)) * (uK * 2.4 + uFlash * 3.0), halo = exp(-r / (R * 1.7)) * (0.35 + 0.8 * swirl) * (uK + uFlash * 1.6);
    float rays = pow(n2(vec2(a * 3.0 + uSeed, uTime * 0.35 + uSeed)), 3.0) * exp(-r * 3.6) * (uFlash * 5.0 + uHit * uK * 3.2); // flash and impact throw rays
    vec3 c = vec3(1.0) * (core + rays * 0.5) + uCol * (halo * 1.5 + rays * 1.4 + motes * uK * 2.2) + vec3(0.7) * motes * uK;
    c = (1.0 - exp(-c * 1.25)) * edge;
    gl_FragColor = vec4(c, max(c.g, c.b) * 0.5);
  }`;

const quad = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const Z = new THREE.Vector3(0, 0, 1), A = new THREE.Vector3(), D = new THREE.Vector3(), T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), SPARK = new THREE.Color(0.62, 0.9, 1), MIST = new THREE.Color(0.86, 0.9, 0.94);

/** One beam (one hand or the chest). Every frame: `aim(from, to, hit)`, then `update`. */
export class Beam implements Fx {
  readonly body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly muzzle: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly impact: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** idle, charge, fire or fade. */
  state: 'idle' | 'charge' | 'fire' | 'fade' = 'idle';
  /** 0..1: seen from right behind the source (body cam): a smaller glow and a slimmer beam, not drawn over the hand. */
  close = 0;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3(0, 0, 1);
  private normal = new THREE.Vector3();
  private hit = false;
  private want = 0;
  private k = 0;
  private t = 0;
  private left = 0;
  private flash = 0;
  private due = 0;
  private struck = false;
  private time = 0;
  private r: () => number;
  private u; private radius: number; private col: THREE.Color;

  constructor(scene: THREE.Object3D, private p: Particles, o: BeamOptions & FxOptions = {}) {
    const seed = o.seed ?? 3, noise = acquireTextures().noise;
    this.r = rng(seed); this.radius = o.radius ?? 0.035; this.col = o.color?.clone() ?? new THREE.Color(0.16, 0.62, 1);
    const R = this.radius, sd = this.r() * 10;
    this.u = { uCam: { value: new THREE.Vector3() }, uCol: { value: this.col }, uLen: { value: 1 }, uW: { value: R * 5.5 }, uR: { value: R }, uTime: { value: 0 }, uPow: { value: 1 }, uFade: { value: 1 }, uSeed: { value: sd }, uNoise: { value: noise } };
    this.body = new THREE.Mesh(new THREE.CylinderGeometry(1.09, 1.09, 1, 8, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.ShaderMaterial({ vertexShader: bodyVert, fragmentShader: bodyFrag, uniforms: this.u, ...premultiplied }));
    const spot = (hit: number) => new THREE.Mesh(quad(), new THREE.ShaderMaterial({ vertexShader: spotVert, fragmentShader: spotFrag, ...premultiplied,
      uniforms: { uSize: { value: 1 }, uLift: { value: 0.3 }, uCol: { value: this.col }, uK: { value: 0 }, uFlash: { value: 0 }, uHit: { value: hit }, uTime: { value: 0 }, uSeed: { value: sd + hit * 3 }, uNoise: { value: noise } } }));
    this.muzzle = spot(0); this.impact = spot(1);
    for (const m of [this.body, this.muzzle, this.impact]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 11; scene.add(m); }
  }
  /** World points of the source and the end. `hit` = something is there (impact glow and sparks); `normal` = its surface. */
  aim(from: THREE.Vector3, to: THREE.Vector3, hit = false, normal?: THREE.Vector3) {
    this.from.copy(from); this.to.copy(to); this.hit = hit;
    if (normal) this.normal.copy(normal); else this.normal.copy(from).sub(to).normalize();
  }
  /** Charge 0..1; call it while charging. 0 lets the glow die. */
  charge(k: number) {
    this.want = Math.max(0, Math.min(1, k));
    if (this.want > 0 && this.state !== 'fire') this.state = 'charge';
  }
  /** Releases the beam for `seconds` (Infinity = until `stop`). */
  fire(seconds = 0.25) {
    this.state = 'fire'; this.left = seconds; this.t = 0; this.flash = 1; this.want = 0; this.due = 0; this.struck = false;
    D.copy(this.to).sub(this.from).normalize();
    const R = this.radius, f = this.from;
    this.p.emit(Kind.ring, f.x + D.x * R * 3, f.y + D.y * R * 3, f.z + D.z * R * 3, D.x, D.y, D.z, 1, R * 2, R * 15, 0.22, 0, this.r(), this.col, 0.9, 0, -1e5, 1);
  }
  stop() { if (this.state === 'fire') { this.state = 'fade'; this.t = 0; } else { this.want = 0; } }

  update(dt: number, camera: THREE.Camera) {
    if (this.state === 'idle') { this.body.visible = this.muzzle.visible = this.impact.visible = false; return; }
    const h = step(dt), R = this.radius, u = this.u, firing = this.state === 'fire';
    this.time = (this.time + h) % 1000; this.t += h; this.flash *= Math.exp(-h / 0.055);
    this.k += (this.want - this.k) * (1 - Math.exp(-h / (this.want > this.k ? 0.05 : 0.09)));
    if (firing && (this.left -= h) <= 0) { this.state = 'fade'; this.t = 0; }
    const fade = this.state === 'fade' ? Math.max(0, 1 - this.t / 0.28) : 1, on = this.state === 'fire' || this.state === 'fade';
    if ((this.state === 'fade' && fade <= 0) || (this.state === 'charge' && this.want === 0 && this.k < 0.01)) {
      this.state = this.want > 0 ? 'charge' : 'idle'; this.body.visible = this.impact.visible = false; if (this.state === 'idle') this.muzzle.visible = false;
      return;
    }
    D.copy(this.to).sub(this.from); const full = Math.max(D.length(), 0.01); D.divideScalar(full);
    const reach = this.state === 'fire' && this.t < 0.07 ? full * Math.min(1, this.t / 0.07 + 0.15) : full; // the head runs out in 0.07 s
    this.body.visible = on;
    camera.getWorldPosition(A);
    if (on) {
      const b = this.body, w = R * 5.5 * (1 - 0.45 * this.close) + A.distanceTo(this.from) * 0.004;
      b.position.copy(this.from); b.quaternion.setFromUnitVectors(Z, D); b.updateMatrixWorld();
      u.uW.value = w; u.uLen.value = reach; u.uTime.value = this.time; u.uFade.value = fade * fade;
      u.uPow.value = 1 + 0.12 * Math.sin(this.time * 47) + 0.08 * Math.sin(this.time * 83) + this.flash;
      const c = b.worldToLocal(u.uCam.value.copy(A)), inside = Math.hypot(c.x, c.y) < w * 1.1 + 0.12 && c.z > -w - 0.15 && c.z < reach + w + 0.15;
      b.material.side = inside ? THREE.BackSide : THREE.FrontSide;
    }
    const m = this.muzzle.material.uniforms, burn = firing ? 0.75 : this.state === 'fade' ? 0.75 * fade : 0;
    this.muzzle.visible = true; this.muzzle.position.copy(this.from).addScaledVector(D, R * 0.6);
    m.uSize.value = R * (13 + 7 * this.flash) * (1 - 0.35 * this.close); m.uLift.value = 0.3 * (1 - this.close); m.uK.value = Math.max(this.k * (1 + 0.1 * Math.sin(this.time * 39)), burn); m.uFlash.value = this.flash; m.uHit.value = on ? 0.2 : 0; m.uTime.value = this.time;
    const striking = on && this.hit && reach >= full;
    this.impact.visible = striking;
    if (striking) {
      const i = this.impact.material.uniforms, n = this.normal, q = this.to;
      this.impact.position.copy(q).addScaledVector(n, R * 0.8);
      i.uSize.value = R * 17 * (0.9 + 0.12 * Math.sin(this.time * 53)) + A.distanceTo(q) * 0.006; i.uK.value = fade; i.uTime.value = this.time; i.uFlash.value = this.flash * 0.7;
      if (firing) {
        if (!this.struck) {
          this.struck = true; this.due = 10;
          this.p.emit(Kind.ring, q.x + n.x * 0.03, q.y + n.y * 0.03, q.z + n.z * 0.03, n.x, n.y, n.z, 1, R * 3, R * 26, 0.35, 0, this.r(), this.col, 0.9, 0, -1e5, 1);
        }
        this.due += h * 90;
        T1.set(n.y, n.z, n.x).cross(n).normalize(); T2.crossVectors(n, T1);
        for (let j = Math.min(this.p.count(Math.floor(this.due)), 14); this.due >= 1 && j > 0; j--) {
          const a = this.r() * 6.2832, o = 0.3 + 1.1 * this.r(), v = (45 + 110 * this.r()) * R, x = Math.cos(a) * o, y = Math.sin(a) * o;
          this.p.emit(Kind.spark, q.x, q.y, q.z, (n.x + T1.x * x + T2.x * y) * v, (n.y + T1.y * x + T2.y * y) * v, (n.z + T1.z * x + T2.z * y) * v, 1.6, R * 0.2, R * 0.06, 0.22 + 0.35 * this.r(), 0, this.r(), SPARK, 1.2, 9.8, -1e5, 0.035);
          if (j % 7 === 1) this.p.emit(Kind.puff, q.x, q.y, q.z, n.x * 1.2, n.y * 1.2 + 0.4, n.z * 1.2, 1.5, R * 3, R * 13, 0.6, 0, this.r(), MIST, 0.15, -0.4, -1e5, 1);
        }
        this.due -= Math.floor(this.due);
      }
    }
  }
  shift(o: THREE.Vector3) { this.from.add(o); this.to.add(o); for (const m of [this.body, this.muzzle, this.impact]) m.position.add(o); }
  dispose() { for (const m of [this.body, this.muzzle, this.impact]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } releaseTextures(); }
}
