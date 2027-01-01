// The picture of the cave base (cave.ts): rock, what stands in it, the lamp of the suit. The light of the few lamps that still burn is baked into the points (scripts/canyon/cave/pack.py); looks only.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { Cave, den, inward, MOUTH, readCave } from './cave';
import { AIR, GROUND } from './shaders';

type File = ReturnType<typeof readCave>;
let kept: Promise<File | null> | null = null;
/** The cave, fetched once; without it the canyon is as before, with a closed gate. */
export const loadCave = () => (kept ??= fetch(`${import.meta.env.BASE_URL}canyon/cave.bin.gz`).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); let b = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = gunzipSync(b); const f = readCave(b); den.now = new Cave(f.walk); return f; }).catch(() => null));

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aLight, aCol; varying vec3 vP, vN; varying vec4 vL, vC; varying float vU;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * normal; vL = vec4(aLight.rgb * aLight.rgb * 4.0, aLight.a); vC = vec4(pow(aCol.rgb, vec3(2.2)), aCol.a); vU = position.x; gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`;
const frag = (rock: boolean, rich: boolean) => /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}${GROUND}
uniform sampler2DArray uRockA, uRockB; uniform vec4 uLampP; uniform vec3 uLampD; uniform vec2 uPulse; varying vec3 vP, vN; varying vec4 vL, vC; varying float vU;
vec3 A(vec2 p, float l) { return texture(uRockA, vec3(p, l)).rgb * 4.0; }
vec3 B(vec2 p, float l) { return texture(uRockB, vec3(p, l)).rgb; }
void main() {
#include <logdepthbuf_fragment>
  vec3 N = normalize(vN), P = vP, V = P - cameraPosition; float d = length(V); V /= d; vec3 col; float gloss = 0.0, glow = 0.0;
${rock ? `  float flat_ = smoothstep(0.75, 0.93, N.y); vec2 c = abs(N.x) > abs(N.z) ? P.zy : P.xy; vec3 T = abs(N.x) > abs(N.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); if (abs(N.y) > 0.72) { c = P.xz; T = vec3(1.0, 0.0, 0.0); } vec3 K = cross(T, N);
  vec3 a = mix(A(c / 6.3, 0.0), A(P.xz / 2.9, 2.0), flat_), b = mix(B(c / 6.3, 0.0), B(P.xz / 2.9, 2.0), flat_), q = A(c / 1.9, 1.0); a *= mix(1.0, dot(q, vec3(0.333)), ${rich ? '0.6' : '0.35'}); col = mix(vec3(0.33, 0.215, 0.15), vec3(0.30, 0.22, 0.165), flat_) * mix(vec3(dot(a, vec3(0.333))), a, 0.4) * mix(0.55, 1.0, b.z); vec2 n = b.xy * 2.0 - 1.0; N = normalize(N + (T * n.x + K * n.y) * 0.9);`
: `  float grime = A(P.xz / 1.7 + P.y * 0.6, 1.0).g; col = vC.rgb * mix(1.0, grime, 0.45) + 0.004; gloss = 0.35; glow = vC.a;`}
  // what still burns; the red ones swell and fade, the screens flicker
  vec3 L = vL.rgb; float red = max(0.0, L.r - 1.7 * max(L.g, L.b)); L.r -= red * (1.0 - uPulse.x); L.b *= uPulse.y; vec3 o = col * L * 1.5;
  // the suit's lamp: a wide cone with a bright middle, and a little of it thrown back by the walls
  vec3 l = uLampP.xyz - P; float r = length(l); l /= max(r, 0.01); float k = dot(-l, uLampD), cone = smoothstep(0.72, 0.86, k) * 0.35 + smoothstep(0.86, 0.975, k), fall = uLampP.w / (1.0 + 0.02 * r * r), lam = max(dot(N, l), 0.0);
  o += col * vec3(0.93, 0.97, 1.0) * fall * (cone * lam * 3.0 + vL.a * 0.075 * (0.55 + 0.45 * lam)); o += vec3(0.9, 0.96, 1.0) * gloss * fall * cone * pow(max(dot(N, normalize(l - V)), 0.0), 38.0) * 0.5; o += col * vL.a * vec3(0.010, 0.012, 0.016);
  // day at the mouth
  float day = smoothstep(9.0, 3.5, vU); if (day > 0.0) { vec4 G = place(P.xz); float open_ = smoothstep(7.0, 3.0, vU), shade = suitShade(P), sun = max(dot(N, SUN), 0.0) * G.z * shade * open_; o += col * day * vL.a * (sun * SUNLIGHT + (0.2 + 0.8 * open_) * (SKYLIGHT * (0.6 + 0.4 * N.y) * (0.75 + 0.25 * shade) + BOUNCE * (1.0 - 0.6 * N.y))); }
  if (glow > 0.0) { float red2 = step(vC.g * 4.0, vC.r), blue = step(vC.r * 2.0, vC.b) * step(0.5, abs(N.y) < 0.3 ? 1.0 : 0.0); vec2 e = vec2((P.x + P.z) * 9.0, P.y * 15.0), h = floor(e); float line = step(0.42, fract(e.y)) * step(fract(sin(h.y * 12.9) * 437.5) * 5.0, 3.4) * step(0.25, fract(sin(dot(h, vec2(12.99, 78.2))) * 4375.5)); o = mix(o, vC.rgb * (0.5 + 7.0 * glow * glow) * mix(1.0, uPulse.x, red2) * mix(1.0, 0.14 + 0.95 * line * uPulse.y, blue), 0.95); }
  o = mix(o, vec3(0.004, 0.005, 0.007), (1.0 - exp(-d * 0.011)) * (1.0 - day)); gl_FragColor = vec4(mix(o, air(o, P, cameraPosition), day), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** The place of the mouth for the land's shader (a hole there); up = 0: no cave. */
export const HOLE = { uMouth: { value: new THREE.Vector4(MOUTH.x, MOUTH.z, Math.sin(MOUTH.a), Math.cos(MOUTH.a)) }, uMouthY: { value: new THREE.Vector4(MOUTH.y, 3.5, 16, 0) } };

export class CavePicture {
  readonly root = new THREE.Group(); /** Is the land outside to be seen? */ outside = true; /** 0..1: how far he is out of daylight. */ deep = 0;
  private U: Record<string, { value: any }>; private parts: { m: THREE.Mesh; near: THREE.Vector2; out: boolean }[] = []; private t = 0; private look = 0; private dir = new THREE.Vector3(); private mats: THREE.Material[]; private geos: THREE.BufferGeometry[] = [];
  constructor(f: File, shared: Record<string, { value: any }>, rich: boolean) {
    this.U = { ...shared, uLampP: { value: new THREE.Vector4(0, -99, 0, 0) }, uLampD: { value: new THREE.Vector3(0, 0, 1) }, uPulse: { value: new THREE.Vector2(1, 1) } }; HOLE.uMouthY.value.w = 1;
    this.mats = [true, false].map((rock) => new THREE.ShaderMaterial({ name: rock ? 'cave-rock' : 'cave-things', vertexShader: VERT, fragmentShader: frag(rock, rich), uniforms: this.U, side: rock ? THREE.FrontSide : THREE.DoubleSide }));
    this.root.position.set(MOUTH.x, MOUTH.y, MOUTH.z); this.root.rotation.y = MOUTH.a - Math.PI / 2;
    (['rock', 'things'] as const).forEach((name, i) => {
      const h = f.head[name], src = f.block(Int16Array, h.pos), pos = new Float32Array(src.length / 4 * 3); for (let k = 0, o = 0; k < src.length; k += 4) { pos[o++] = src[k] / 200; pos[o++] = src[k + 1] / 200; pos[o++] = src[k + 2] / 200; }
      const A: [string, THREE.BufferAttribute][] = [['position', new THREE.BufferAttribute(pos, 3)], ['normal', new THREE.BufferAttribute(f.block(Int8Array, h.nor), 4, true)], ['aLight', new THREE.BufferAttribute(f.block(Uint8Array, h.light), 4, true)]]; if (h.col) A.push(['aCol', new THREE.BufferAttribute(f.block(Uint8Array, h.col), 4, true)]);
      const ix = f.block(Uint32Array, h.index); let at = 0; for (const n of h.parts as number[]) {
        const g = new THREE.BufferGeometry(), part = ix.subarray(at, at + n), box = new THREE.Box3(), p = new THREE.Vector3(); at += n; for (const [k, a] of A) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(part, 1)); for (const k of part) box.expandByPoint(p.set(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
        const m = new THREE.Mesh(g, this.mats[i]); this.root.add(m); this.geos.push(g); const c = box.getCenter(new THREE.Vector3()); this.parts.push({ m, near: new THREE.Vector2(c.x, c.z), out: name === 'things' && box.min.x < 2 });
      }
    });
  }
  /** lamp: where on the suit, where it looks. Once per frame, before the land is drawn. */
  update(dt: number, camera: THREE.Camera, pos: THREE.Vector3, indoors: boolean, chest: THREE.Vector3) {
    this.t += dt; const [u, v] = inward(camera.position.x, camera.position.z), [su] = inward(pos.x, pos.z), far = Math.hypot(u, v), cave = den.now!, t = this.t; this.deep = indoors ? THREE.MathUtils.smoothstep(su, 5, 26) : 0;
    this.outside = !indoors || cave.open(u, v); if (this.outside) this.look = 0.25; else if ((this.look -= dt) > 0) this.outside = true; // (a moment longer: no flicker at a corner)
    for (const p of this.parts) p.m.visible = p.out ? this.outside && far < 900 : indoors ? true : far < 70 && p.near.x < 62 && u < 30;
    const P = this.U.uLampP.value as THREE.Vector4, D = this.U.uLampD.value as THREE.Vector3; P.set(chest.x, chest.y, chest.z, (indoors ? 1 : 0) * THREE.MathUtils.smoothstep(su, 4, 14)); camera.getWorldDirection(this.dir); this.dir.y = this.dir.y * 0.8 + 0.06; this.dir.normalize(); if (D.dot(this.dir) < -0.2) D.copy(this.dir); else D.lerp(this.dir, 1 - Math.exp(-dt * 9)).normalize();
    (this.U.uPulse.value as THREE.Vector2).set(0.62 + 0.38 * Math.sin(t * 2.3), 0.88 + 0.12 * Math.sin(t * 23) * Math.sin(t * 3.1));
  }
  dispose() { this.geos.forEach((g) => g.dispose()); this.mats.forEach((m) => m.dispose()); HOLE.uMouthY.value.w = 0; }
}
