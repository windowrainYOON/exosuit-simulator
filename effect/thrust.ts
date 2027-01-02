// Thruster exhaust: a small raymarched volume (from src/plume.ts of the thrust-plume branch). The flame runs along the group's local -Y from the
// nozzle at its origin. White core, blue sheath torn by noise that streams downstream, standing shock diamonds at high
// thrust. It is bent by the relative wind, cut by the floor, and spreads over it (`Splash`).
import * as THREE from 'three';
import { acquireTextures, fragHead, fragTop, premultiplied, releaseTextures, rng, step, vertHead, vertTail, type Fx, type FxOptions } from './common';

const vert = /* glsl */ `
  ${vertHead}
  uniform vec3 uHalf; uniform float uLen; uniform vec2 uBend;
  varying vec3 vP;
  void main() {
    // Unit hull (y 0..-1) wrapped round the bent plume.
    float t = -position.y;
    vP = vec3(position.x * uHalf.x + uBend.x * t * t, -t * uLen * 1.02 + 0.01, position.z * uHalf.z + uBend.y * t * t);
    vec4 mvPosition = modelViewMatrix * vec4(vP, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    ${vertTail}
  }`;

const frag = /* glsl */ `
  ${fragHead}
  uniform vec3 uHalf, uCam, uFloorN; // camera and floor plane in plume space
  uniform vec3 uCool, uBright, uCore; uniform float uFloorD, uLen, uR, uPow, uTime, uSeed, uFlash, uFlare;
  uniform vec2 uBend;
  varying vec3 vP;
  void main() {
    ${fragTop}
    vec3 rd = normalize(vP - uCam);
    // Slab box round the straight axis plus the bend: cheap entry / exit.
    vec3 lo = vec3(-uHalf.x + min(uBend.x, 0.0), -uLen * 1.02, -uHalf.z + min(uBend.y, 0.0));
    vec3 hi = vec3(uHalf.x + max(uBend.x, 0.0), 0.01, uHalf.z + max(uBend.y, 0.0));
    vec3 inv = 1.0 / (rd + vec3(1e-6)), a = (lo - uCam) * inv, b = (hi - uCam) * inv, mn = min(a, b), mx = max(a, b);
    float t0 = max(max(max(mn.x, mn.y), mn.z), 0.0), t1 = min(min(mx.x, mx.y), mx.z);
    // Tighten the box twice to the stretch of the bend this ray really passes: the samples go where the flame is.
    for (int j = 0; j < 2; j++) {
      if (t1 <= t0) discard;
      float ka = clamp(-(uCam.y + rd.y * t0) / uLen, 0.0, 1.0), kb = clamp(-(uCam.y + rd.y * t1) / uLen, 0.0, 1.0);
      vec2 oa = uBend * ka * ka, ob = uBend * kb * kb;
      vec2 l2 = (min(oa, ob) - uHalf.xz - uCam.xz) * inv.xz, h2 = (max(oa, ob) + uHalf.xz - uCam.xz) * inv.xz, m2 = min(l2, h2), x2 = max(l2, h2);
      t0 = max(t0, max(m2.x, m2.y)); t1 = min(t1, min(x2.x, x2.y));
    }
    // The floor cuts the plume (uFloorN . p + uFloorD >= 0 is above it).
    float dn = dot(uFloorN, rd), d0 = dot(uFloorN, uCam) + uFloorD;
    if (dn < -1e-5) t1 = min(t1, -d0 / dn); else if (d0 < 0.0) t0 = max(t0, dn > 1e-5 ? -d0 / dn : t1);
    if (t1 <= t0) discard;
    float dt = (t1 - t0) / float(STEPS), t = t0 + dt * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)) + uSeed));
    vec3 col = vec3(0.0); float tr = 1.0;
    float cell = uR * (2.0 + 1.6 * uPow), dia = smoothstep(0.35, 0.8, uPow);
    for (int i = 0; i < STEPS; i++, t += dt) {
      vec3 p = uCam + rd * t;
      float s = max(-p.y, 0.0), k = s / uLen;
      vec2 q = p.xz - uBend * k * k;
      float r = length(q);
      // Outline: leaves the nozzle at uR, swells a little, then tapers to a tip.
      float wide = 1.0 + uFlare * k, R = uR * (1.0 + 0.8 * smoothstep(0.0, 0.2, k)) * wide * pow(max(1.0 - k, 0.0), 0.45 / wide) + 1e-4, thin = uFlare > 0.0 ? smoothstep(1.0, 0.15, k) / wide : 1.0; // flare: it opens like a bell and thins out
      float x = r / R;
      if (x > 1.7 || k > 1.0) continue;
      // Turbulence streams away from the nozzle and eats the edge, more so downstream.
      vec3 np = vec3(q / uR * 1.1, s / uR * 0.42 + uTime * (9.0 + 8.0 * uPow) + uSeed * 17.0);
      float n = n3(np) * 0.65 + n3(np * 2.3 + 7.0) * 0.35;
      float edge = x + (n - 0.42) * (0.35 + 1.7 * k);
      float sheath = pow(smoothstep(1.15, 0.0, edge), 1.6) * (1.0 - 0.75 * k);
      float core = exp(-pow(r / (R * 0.36), 2.0)) * smoothstep(1.0, 0.1, k * (1.0 + 0.35 * min(uFlare, 2.0)) + (n - 0.5) * 0.3); core *= thin; sheath *= sqrt(thin);
      // Shock diamonds stand still: bright lens, pinched waist, fading downstream.
      float ph = s / cell, d = pow(0.5 + 0.5 * cos(6.2832 * (ph - 0.55)), 5.0) * exp(-ph * 0.33) * step(0.12, ph);
      core *= 1.0 + dia * (5.5 * d * exp(-pow(r / (R * 0.34), 2.0)) - 0.3);
      float hot = exp(-s / (uR * 1.6)) * smoothstep(1.0, 0.2, x); // white at the throat
      vec3 e = uCool * sheath * 2.4 + uBright * sheath * sheath * 2.2
             + uCore * (core * mix(9.5, 6.0, dia) + hot * (2.5 + 5.0 * uFlash));
      float den = (sheath * 1.5 + core * 5.0 + hot * 3.0) / uR;
      float a1 = 1.0 - exp(-den * dt * 0.55);
      col += tr * e * dt / uR * 0.62;
      tr *= 1.0 - a1;
    }
    float g = uPow * 0.35 + 0.75 + uFlash * 0.6;
    col = 1.0 - exp(-col * g);
    float al = min((1.0 - tr) * 0.9, 1.0);
    gl_FragColor = vec4(col, al); // premultiplied: glows, and still reads against a bright sky
  }`;

/** The colours of every flame: cool outside, bright inside, hot middle. One set for all, so a change shows at once. */
export const FLAME = { uCool: { value: new THREE.Vector3(0.1, 0.34, 1) }, uBright: { value: new THREE.Vector3(0.2, 0.68, 1) }, uCore: { value: new THREE.Vector3(0.85, 0.96, 1) } };
const splashFrag = /* glsl */ `
  ${fragHead}
  uniform vec3 uCool, uCore; uniform float uTime, uPow, uSeed;
  varying vec2 vUv;
  void main() {
    ${fragTop}
    vec2 q = vUv * 2.0 - 1.0; float r = length(q);
    if (r > 1.0) discard;
    vec2 w = q / max(r, 1e-3);
    // Flame runs out along the floor in tongues; light pools under it.
    // (noise in floor space with the radius stretched out: swirling sheets, no star)
    vec2 sw = w * (1.2 + r * 1.6) + 0.35 * vec2(n3(vec3(q * 3.0, uTime * 2.0 + uSeed)), n3(vec3(q * 3.0 + 9.0, uTime * 2.0)));
    float n = n3(vec3(sw * 1.3, r * 2.2 - uTime * 5.0 + uSeed)) * 0.65 + n3(vec3(sw * 2.6, r * 4.5 - uTime * 8.0)) * 0.35;
    float tongue = smoothstep(0.85, 0.0, r + (n - 0.45) * 0.6) * smoothstep(1.0, 0.7, r), pool = pow(1.0 - r, 2.5);
    vec3 c = uCool * 1.12 * (tongue * 1.2 + pool * 0.6) + uCore * 0.97 * (pow(tongue, 3.0) * 0.6 + pow(pool, 2.5) * 0.9);
    c = 1.0 - exp(-c * 1.5);
    gl_FragColor = vec4(c * uPow * 0.6, tongue * 0.42 * uPow);
  }`;

const flameHull = () => new THREE.CylinderGeometry(1, 1, 1, 12, 6).translate(0, -0.5, 0);
const floorQuad = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const splashVert = /* glsl */ `
  varying vec2 vUv;
  ${vertHead}
  void main() { vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
    ${vertTail}
  }`;
const M = new THREE.Matrix4(), N = new THREE.Matrix3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion();

/** Flame length in nozzle radii per flight state: multiply by the radius (foot 0.075 m, palm 0.05 m). */
export const THRUST = { off: 0, idle: 3.5, hover: 10, climb: 19, cruise: 15, boost: 32 } as const;
export type NozzleOptions = { /** Nozzle radius (m). */ radius?: number; /** How much wider it gets toward its end (0 = a dart, 3 = a bell). */ flare?: number; /** Seconds to grow / to die down. */ rise?: number; fall?: number };

/** One nozzle: the flame leaves the parent's local -Y (turn `group` for another direction). */
export class Nozzle implements Fx {
  readonly group = new THREE.Group();
  readonly flame: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly splash: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Air velocity relative to the suit (world, m/s) and ground height under it. */
  readonly wind = new THREE.Vector3();
  floorY = -1e5;
  get flare() { return this.u.uFlare.value; } set flare(v: number) { this.u.uFlare.value = v; }
  /** Eased flame length (m), 0 = out. */
  length = 0;
  private want = 0;
  private flash = 0;
  private time = 0;
  private bend = new THREE.Vector2();
  private r: number; private rise: number; private fall: number;
  private u;

  constructor(parent: THREE.Object3D, scene: THREE.Object3D, o: NozzleOptions & FxOptions = {}) {
    const seed = rng(o.seed ?? 5)() * 10, noise = acquireTextures().noise;
    this.r = o.radius ?? 0.075; this.rise = o.rise ?? 0.08; this.fall = o.fall ?? 0.16;
    this.u = {
      ...FLAME, uHalf: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uFloorN: { value: new THREE.Vector3(0, 1, 0) }, uFloorD: { value: 1e3 },
      uLen: { value: 1 }, uR: { value: this.r }, uPow: { value: 0 }, uTime: { value: 0 }, uSeed: { value: seed }, uFlash: { value: 0 }, uFlare: { value: o.flare ?? 0 }, uBend: { value: this.bend }, uNoise: { value: noise },
    };
    this.flame = new THREE.Mesh(flameHull(), new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.u, defines: { STEPS: o.quality === 'low' ? 11 : 20 }, ...premultiplied }));
    this.flame.frustumCulled = false; this.flame.visible = false; this.flame.renderOrder = 8;
    this.group.add(this.flame); parent.add(this.group);
    this.splash = new THREE.Mesh(floorQuad(), new THREE.ShaderMaterial({ vertexShader: splashVert, fragmentShader: splashFrag, uniforms: { ...FLAME, uTime: { value: 0 }, uPow: { value: 0 }, uSeed: { value: seed }, uNoise: { value: noise } }, ...premultiplied }));
    this.splash.visible = false; this.splash.renderOrder = 7;
    scene.add(this.splash);
  }

  /** Flame length in metres; 0 = off. */
  set(length: number) { this.want = Math.max(0, length); }

  /** Flash at the throat, as at ignition (0..1). */
  kick(k = 1) { this.flash = Math.max(this.flash, Math.min(k, 1)); }

  update(dt: number, camera: THREE.Camera) {
    const { u, r } = this, h = step(dt), lit = this.length > 0.06;
    this.time = (this.time + h) % 1000;
    if (!lit && this.want > 0.08 && h > 0) this.flash = 1; // ignition
    this.flash *= Math.exp(-h / 0.09);
    this.length += (this.want - this.length) * (1 - Math.exp(-h / (this.want > this.length ? this.rise : this.fall)));
    this.flame.visible = this.length > 0.03;
    if (!this.flame.visible) { this.splash.visible = false; return; }
    // Slow breathing plus a fast flutter: a steady burn, not a per-frame jitter.
    const s = u.uSeed.value, t = this.time, L = this.length * (1 + 0.05 * Math.sin(t * 11 + s * 9) + 0.035 * Math.sin(t * 37 + s * 5) + 0.35 * this.flash);
    const p = Math.min(this.length / (r * 25), 1);
    this.group.updateWorldMatrix(true, false);
    M.copy(this.group.matrixWorld).invert();
    this.group.getWorldQuaternion(Q).invert();
    A.copy(this.wind).applyQuaternion(Q); // the wind bends the slow tail
    const k = Math.min(1, h * 14), cap = 0.3 * L, bx = A.x * L * 0.011, bz = A.z * L * 0.011, bl = Math.max(1, Math.hypot(bx, bz) / cap);
    this.bend.x += (bx / bl - this.bend.x) * k; this.bend.y += (bz / bl - this.bend.y) * k;
    u.uCam.value.copy(camera.getWorldPosition(A)).applyMatrix4(M);
    N.setFromMatrix4(M);
    u.uFloorN.value.set(0, 1, 0).applyMatrix3(N).normalize();
    u.uFloorD.value = this.group.getWorldPosition(A).y - this.floorY;
    u.uLen.value = L; u.uPow.value = p; u.uTime.value = t; u.uFlash.value = this.flash;
    const fl = u.uFlare.value, w = r * 2.3 * (1 + 0.85 * fl);
    u.uHalf.value.set(w, 1, w);
    const c = u.uCam.value, inside = Math.abs(c.x) < w + cap + 0.15 && Math.abs(c.z) < w + cap + 0.15 && c.y < 0.2 && c.y > -L - 0.15;
    this.flame.material.side = inside ? THREE.BackSide : THREE.FrontSide;
    this.flame.material.depthTest = !inside;

    // Where the axis meets the floor the flame spreads out over it.
    B.set(0, -1, 0).applyQuaternion(Q.invert());
    const up = A.y - this.floorY, hit = B.y < -0.2 ? up / -B.y : 1e9, f = 1 - hit / (L * 1.9);
    this.splash.visible = f > 0.02 && up > -0.1;
    if (this.splash.visible) {
      this.splash.position.copy(A).addScaledVector(B, Math.max(hit, 0)).setY(this.floorY + 0.03);
      this.splash.scale.setScalar(r * (12 + 24 * p) * (0.6 + 0.6 * f));
      const su = this.splash.material.uniforms;
      su.uTime.value = t; su.uPow.value = Math.min(1, f * 1.6) * Math.min(1, 0.35 + p);
    }
  }
  shift(o: THREE.Vector3) { this.splash.position.add(o); this.floorY += o.y; }
  dispose() { for (const m of [this.flame, this.splash]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.group.removeFromParent(); releaseTextures(); }
}
