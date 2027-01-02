// Weather over the hours of the day: what it does to the light (`under`), rain that falls through the world while one flies through it, splashes,
// and the street seen upside down for its reflection on wet ground (`Mirror`).
import * as THREE from 'three';
import type { Light } from './times';
import * as S from './shaders';

export type Weather = 'clear' | 'rain' | 'fog';
export const WEATHER: Record<Weather, { name: string; wet: number; rain: number }> = { clear: { name: '맑음', wet: 0, rain: 0 }, rain: { name: '비', wet: 1, rain: 1 }, fog: { name: '안개', wet: 0.25, rain: 0 } };
export const SKIES: Weather[] = ['clear', 'rain', 'fog'];
export const isWeather = (v: unknown): v is Weather => typeof v === 'string' && Object.hasOwn(WEATHER, v);
type RGB = readonly [number, number, number];
const mul = (a: RGB, k: number, t: RGB = [1, 1, 1]): RGB => [a[0] * k * t[0], a[1] * k * t[1], a[2] * k * t[2]], mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** The hour's light under a closed cover of cloud: hardly any sun, its light spread over a grey sky, lamps on earlier. */
export function under(l: Light, w: Weather): Light & { airTop: number } {
  if (w === 'clear') return { ...l, airTop: 1100 };
  const day = 1 - l.lights, fog = w === 'fog', sum = (c: RGB) => (c[0] + c[1] + c[2]) / 3, amb = sum(l.skyCol) * (fog ? 1.25 : 0.95) + sum(l.sunCol) * 0.07 * l.sun[1];
  const grey: RGB = mix([0.94, 1, 1.07], [1.06, 1, 0.92], l.lights * (l.disc.size > 0.5 ? 1 : 0.35)), sky = mul(grey, amb * (fog ? 1.15 : 0.85)), glow = mul(l.lamp, fog ? 0.13 : 0.08), low: RGB = [sky[0] + glow[0], sky[1] + glow[1], sky[2] + glow[2]];
  const lights = Math.max(l.lights, fog ? 0.25 : 0.42);
  return {
    ...l, airTop: fog ? 190 : 700, haze: fog ? 1 / 420 : Math.max(l.haze, 1 / 1700), sunCol: mul(l.sunCol, 0.035), skyCol: mul(grey, amb), bounce: mul(l.bounce, 0.8), lights, lamp: l.lamp[0] > 0 ? l.lamp : [0.05 * lights, 0.042 * lights, 0.032 * lights],
    contrast: l.contrast * (fog ? 0.96 : 1.02), sat: l.sat * (fog ? 0.8 : 0.9), expose: l.expose * (fog ? 1.05 : 1.12), disc: { col: [0, 0, 0], size: 0 },
    sky: { top: mul(low, fog ? 1 : 0.72), mid: mul(low, fog ? 1 : 0.88), low, glow: mul(low, 1.04), cloud: mul(low, fog ? 1 : 0.62), clouds: fog ? 0.1 : 0.85, stars: 0 },
    suit: { ...l.suit, sunAdd: l.suit.sunAdd * 0.06, sunMin: l.suit.sunMin * 0.6, sky: mix(l.suit.sky, [0.8, 0.86, 0.92], 0.6), hemiMin: l.suit.hemiMin * (1 + 0.25 * day), hemiAdd: 0 },
  };
}

const RAIN_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${S.LIGHT_PARS}
attribute vec4 iDrop; uniform vec3 uShift, uBox, uAhead, uStreak; uniform float uPxW;
varying vec2 vQ; varying vec4 vC;
void main() {
  vec3 p = cameraPosition + uAhead + (fract(iDrop.xyz + uShift) - 0.5) * uBox, s = uStreak * (0.75 + 0.5 * iDrop.w), to = p - cameraPosition; float d = length(to);
  vec3 side = cross(s, to); side = side / max(length(side), 1e-4) * max(0.0022 + 0.0016 * iDrop.w, d * uPxW);
  vec3 w = p + s * position.y * 0.5 + side * position.x; vQ = position.xy;
  vec3 e = abs((fract(iDrop.xyz + uShift) - 0.5) * 2.0); float edge = 1.0 - smoothstep(0.7, 1.0, max(e.x, max(e.y, e.z)));
  float thin = min(1.0, 0.0034 / max(d * uPxW, 0.0022)); // thinner than a pixel: fainter instead
  vC = vec4((uAir * 1.5 + 0.02 + lampLight(p, vec3(0.0, 1.0, 0.0)) * 1.2), edge * smoothstep(0.35, 1.1, d) * (0.3 + 0.5 * thin) * mix(1.0, 0.45, smoothstep(0.3, 1.6, length(uStreak))) * step(0.0, w.y));
  if (vC.a < 0.003) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  #include <logdepthbuf_vertex>
}`;
const RAIN_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying vec4 vC;
void main() {
  #include <logdepthbuf_fragment>
  float a = vC.a * (1.0 - vQ.x * vQ.x) * (1.0 - vQ.y * vQ.y); gl_FragColor = vec4(vC.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SPLASH_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${S.LIGHT_PARS}
attribute vec2 iCell; uniform float uTime, uReach; varying vec2 vQ; varying vec4 vC; varying float vT;
float h1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 g = floor(cameraPosition.xz / 0.8) + iCell, m = mod(g, 512.0); float ph = h1(m), t = uTime * 2.6 + ph * 7.0, n = floor(t); vT = fract(t);
  vec2 at = (g + vec2(h1(m + n * 1.7), h1(m + n * 2.9 + 5.0))) * 0.8; float d = distance(at, cameraPosition.xz), big = 0.6 + 0.8 * h1(m + n + 9.0);
  float r = (0.01 + 0.035 * vT) * big, h = 0.05 * big * vT * (1.0 - vT) * 4.0 + 0.004; vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 w = vec3(at.x, 0.03, at.y) + right * position.x * r + vec3(0.0, (position.y * 0.5 + 0.5) * h, 0.0); vQ = position.xy;
  vC = vec4(uAir * 1.6 + 0.02 + lampLight(w, vec3(0.0, 1.0, 0.0)) * 1.4, 0.55 * (1.0 - vT) * (1.0 - smoothstep(uReach * 0.55, uReach, d)));
  if (vC.a < 0.01 || cameraPosition.y > 25.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  #include <logdepthbuf_vertex>
  ${S.NEARER('clamp((cameraPosition.y - 0.23) / max(cameraPosition.y - 0.05, 0.01), 0.3, 1.0)')}
}`;
const SPLASH_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying vec4 vC; varying float vT;
void main() {
  #include <logdepthbuf_fragment>
  float y = vQ.y * 0.5 + 0.5, a = 0.0; // a few droplets thrown up, and the foot of the crown
  for (int i = 0; i < 5; i++) { float f = float(i) - 2.0; vec2 q = vec2(vQ.x - f * 0.4 * (0.4 + 0.6 * vT), y - (0.85 - 0.13 * f * f)); a += smoothstep(0.17, 0.03, length(q * vec2(1.0, 0.8))); }
  a = vC.a * min(a + 0.6 * smoothstep(0.35, 0.0, y) * (1.0 - vQ.x * vQ.x), 1.0); if (a < 0.01) discard; gl_FragColor = vec4(vC.rgb, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Rain {
  root = new THREE.Group(); private u: Record<string, THREE.IUniform>; private off = new THREE.Vector3(); private last = new THREE.Vector3(); private vel = new THREE.Vector3(); private fresh = true; private f = new THREE.Vector3();
  constructor(U: Record<string, THREE.IUniform>, drops: number, splashes: number) {
    const box = new THREE.Vector3(26, 18, 26), quad = new THREE.PlaneGeometry(2, 2), blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
    this.u = { ...U, uShift: { value: new THREE.Vector3() }, uBox: { value: box }, uAhead: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3(0, -0.2, 0) }, uPxW: { value: 0.001 }, uReach: { value: 13 } };
    const make = (n: number, name: string, size: number, fill: (a: Float32Array) => void, vert: string, frag: string) => {
      const g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * size); g.setIndex(quad.index); g.setAttribute('position', quad.attributes.position); fill(a); g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size)); g.instanceCount = n;
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'city-rain', vertexShader: vert, fragmentShader: frag, uniforms: this.u, ...blend })); m.frustumCulled = false; m.renderOrder = 8; this.root.add(m);
    };
    make(drops, 'iDrop', 4, (a) => { for (let i = 0; i < a.length; i++) a[i] = Math.random(); }, RAIN_VERT, RAIN_FRAG);
    const side = Math.ceil(Math.sqrt(splashes)); make(side * side, 'iCell', 2, (a) => { for (let i = 0; i < a.length / 2; i++) { a[i * 2] = (i % side) - side / 2; a[i * 2 + 1] = Math.floor(i / side) - side / 2; } }, SPLASH_VERT, SPLASH_FRAG);
    this.u.uReach.value = side * 0.4;
  }
  /** The drops hang in the world and fall there; what one sees is their way relative to the camera: straight down when standing, towards one's face in flight. */
  update(dt: number, camera: THREE.PerspectiveCamera, height: number) {
    const u = this.u, t = u.uTime.value as number, wind = this.f.set(1.7 + 0.9 * Math.sin(t * 0.31), -8.8, 1.0 + 0.8 * Math.sin(t * 0.23 + 2)), box = u.uBox.value as THREE.Vector3;
    if (dt > 0) { const v = this.v.copy(camera.position).sub(this.last).divideScalar(dt); if (this.fresh || v.length() > 700) v.set(0, 0, 0); this.vel.lerp(v, 1 - Math.exp(-dt * 14)); this.off.addScaledVector(wind, dt); this.last.copy(camera.position); this.fresh = false; }
    const m = (a: number, b: number) => ((a / b) % 1 + 1) % 1, ahead = camera.getWorldDirection(u.uAhead.value as THREE.Vector3).multiplyScalar(box.x * 0.36);
    (u.uShift.value as THREE.Vector3).set(m(this.off.x - camera.position.x - ahead.x, box.x), m(this.off.y - camera.position.y - ahead.y, box.y), m(this.off.z - camera.position.z - ahead.z, box.z));
    const s = (u.uStreak.value as THREE.Vector3).copy(wind).sub(this.vel).multiplyScalar(1 / 42), l = s.length(); s.multiplyScalar(Math.min(l, 3.4) / Math.max(l, 1e-4));
    u.uPxW.value = (Math.tan((camera.fov * Math.PI) / 360) / height) * 0.9;
  }
  private v = new THREE.Vector3();
  dispose() { this.root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material)?.dispose(); }); }
}

/** The street from under the ground: what the wet ground mirrors. Drawn small, without the finest detail. */
export class Mirror {
  rt: THREE.WebGLRenderTarget; mat = new THREE.Matrix4(); private cam = new THREE.PerspectiveCamera(); private m = new THREE.Matrix4(); private a = new THREE.Vector3(); private b = new THREE.Vector3();
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthTexture: new THREE.DepthTexture(4, 4, THREE.FloatType) });
    (this.rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true; this.rt.texture.colorSpace = THREE.SRGBColorSpace; this.rt.texture.internalFormat = 'RGBA8';
  }
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, share: number) {
    const s = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(16, Math.round(s.x * share)), h = Math.max(16, Math.round(s.y * share)); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const c = this.cam, y = 0.05; camera.updateMatrixWorld(); this.a.setFromMatrixPosition(camera.matrixWorld); this.b.set(0, 0, -1).transformDirection(camera.matrixWorld);
    c.position.set(this.a.x, 2 * y - this.a.y, this.a.z); // (as three's Reflector)
    c.up.set(0, 1, 0).transformDirection(camera.matrixWorld); c.up.y *= -1; c.lookAt(c.position.x + this.b.x, c.position.y - this.b.y, c.position.z + this.b.z);
    (c as unknown as { _reversedDepth: boolean })._reversedDepth = camera.reversedDepth; // else three makes the matrix anew
    c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse); c.near = camera.near; c.far = camera.far; c.updateMatrixWorld();
    this.mat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(this.m.copy(c.matrixWorldInverse));
    const auto = renderer.shadowMap.autoUpdate, was = renderer.getRenderTarget(); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.rt); renderer.render(scene, c); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto;
  }
  dispose() { this.rt.depthTexture?.dispose(); this.rt.dispose(); }
}
