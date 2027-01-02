// The way home after the last mission: the clouds come up, then the land under them at daybreak with a city and a runway, and the airliner's wheels. Picture only; scenes.ts has the times (`descent`).
import * as THREE from 'three';
import { BASE } from './craft';
import * as S from './shaders';

/** Soles of the wheels under the middle of the airliner (m). */
export const WHEELS = 7.7;
const RUN = [-320, 3100] as const, HALF = 30;
export class Landing {
  readonly root = new THREE.Group(); readonly below: THREE.Mesh; private gear = new THREE.Group(); private puffs: THREE.Sprite[] = []; private u = { uT: { value: 0 }, uY: { value: 0 }, uPx: { value: 1 } }; private dead: { dispose(): void }[] = []; private puff = 9;
  /** y of the ground now, or null. */ floor: number | null = null;
  constructor(U: Record<string, THREE.IUniform>, tri: THREE.BufferGeometry, craft: THREE.Group) {
    const keep = <T extends { dispose(): void }>(x: T) => { this.dead.push(x); return x; };
    // under the clouds: their grey bellies, the light of the morning along the horizon
    const domeM = keep(new THREE.ShaderMaterial({ name: 'sky-below', vertexShader: S.DOME_VERT, uniforms: { ...U, uInv: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() } }, depthTest: false, depthWrite: false, fragmentShader: `#include <common>
${S.AIR}
uniform sampler2D uClouds; uniform vec3 uShift; uniform mat4 uInv, uWorld; varying vec2 vUv;
void main() { vec4 q = uInv * vec4(vUv, 1.0, 1.0); vec3 d = normalize((uWorld * vec4(q.xyz / q.w, 0.0)).xyz), c = heaven(vec3(d.x, max(d.y, 0.0), d.z)); float k = smoothstep(0.015, 0.11, d.y); vec2 p = d.xz / max(d.y, 0.02) * 900.0 + uShift.xz * 0.3;
  float n = texture2D(uClouds, p / 5200.0).r * 0.65 + texture2D(uClouds, p / 1700.0).r * 0.35, m = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(SUN.x, 0.0, SUN.z))), 0.0); vec3 g = mix(hMid * 0.42, hLow * 0.6 + hGlow * 0.3 * m * m, smoothstep(0.35, 0.75, n) * (1.0 - 0.75 * smoothstep(0.05, 0.6, d.y)));
  gl_FragColor = vec4(mix(c, g, k * (0.75 + 0.25 * n)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })); this.below = new THREE.Mesh(tri, domeM); this.below.frustumCulled = false; this.below.renderOrder = -999; this.below.onBeforeRender = (_r, _s, c) => { domeM.uniforms.uInv.value.copy((c as THREE.PerspectiveCamera).projectionMatrixInverse); domeM.uniforms.uWorld.value.copy(c.matrixWorld); domeM.uniformsNeedUpdate = true; };
    const LOG = ['#include <logdepthbuf_pars_vertex>', '#include <logdepthbuf_vertex>'];
    const groundM = keep(new THREE.ShaderMaterial({ name: 'sky-ground', uniforms: { ...U, ...this.u }, vertexShader: `#include <common>
${LOG[0]}
uniform float uY; varying vec3 vP; void main() { vec3 p = vec3(position.x + cameraPosition.x * 0.0, uY, position.z); vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
${LOG[1]}
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
${S.AIR}
uniform sampler2D uClouds; uniform float uT; varying vec3 vP;
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bar(float x, float a, float b, float e) { return smoothstep(a - e, a + e, x) * (1.0 - smoothstep(b - e, b + e, x)); }
void main() {
#include <logdepthbuf_fragment>
  vec2 p = vec2(vP.x, vP.z + uT); float s = length(vP - cameraPosition), e = max(0.04, s * 0.0012), big = texture2D(uClouds, p / 7000.0).r, mid = texture2D(uClouds, p / 900.0).r, fine = texture2D(uClouds, p / 60.0).r;
  float town = smoothstep(0.42, 0.56, big) * smoothstep(420.0, 900.0, abs(p.x)); vec2 f = p / vec2(210.0, 320.0), id = floor(f + vec2(0.0, mod(floor(f.x), 2.0) * 0.5)); float r = h1(id);
  vec3 field = mix(vec3(0.045, 0.075, 0.032), mix(vec3(0.12, 0.105, 0.055), vec3(0.075, 0.1, 0.04), h1(id + 7.0)), step(0.45, r)) * (0.75 + 0.5 * mid); vec2 b = fract(p / vec2(92.0, 74.0)); float road = 1.0 - min(bar(b.x, 0.07, 0.93, e / 92.0 + 0.01), bar(b.y, 0.09, 0.91, e / 74.0 + 0.01)); vec3 city = mix(mix(vec3(0.085, 0.08, 0.078), vec3(0.17, 0.155, 0.145), h1(floor(b * 4.0) + floor(p / vec2(92.0, 74.0)) * 9.0)), vec3(0.05), road);
  vec3 c = mix(field, city, town); float air = (1.0 - smoothstep(330.0, 420.0, abs(p.x))) * bar(p.y, -1500.0, 3900.0, 90.0); c = mix(c, vec3(0.05, 0.078, 0.034) * (0.8 + 0.4 * fine), air);
  float rw = bar(p.x, -${HALF}.0, ${HALF}.0, e) * bar(p.y, ${RUN[0]}.0, ${RUN[1]}.0, e), tw = max(bar(p.x, 150.0, 173.0, e) * bar(p.y, ${RUN[0]}.0, ${RUN[1]}.0, e), bar(p.x, ${HALF}.0, 151.0, e) * step(fract((p.y + 300.0) / 800.0), 0.035)); c = mix(c, vec3(0.062, 0.063, 0.066) * (0.85 + 0.3 * fine), max(rw, tw));
  float y = p.y - ${RUN[0]}.0, x = abs(p.x), w = bar(p.x, -0.5, 0.5, e) * step(fract(y / 60.0), 0.55) * step(90.0, y); w = max(w, bar(y, 8.0, 40.0, e) * bar(x, 3.0, 27.0, e) * step(fract(x / 3.6), 0.5)); w = max(w, bar(x, 27.4, 28.4, e)); w = max(w, bar(y, 300.0, 345.0, e) * bar(x, 9.0, 18.0, e)); w = max(w, max(bar(y, 150.0, 172.0, e), bar(y, 450.0, 472.0, e)) * bar(x, 8.0, 17.0, e) * step(fract(x / 3.0), 0.6));
  float rub = bar(x, 1.0, 8.0, 2.0) * smoothstep(200.0, 380.0, y) * (1.0 - smoothstep(600.0, 1000.0, y)); c = mix(c, c * 0.5, rub * 0.6 * rw); c = mix(c, vec3(0.62), w * rw * 0.85);
  float lamp = rw * (exp(-pow((x - 29.0) / 3.5, 2.0)) * exp(-pow((fract(y / 60.0) - 0.5) * 60.0 / 5.0, 2.0))); c = c * (SKYLIGHT * 1.9 + SUNLIGHT * 0.5 * (0.12 + SUN.y) + 0.05) + vec3(1.0, 0.85, 0.6) * (0.16 * lamp + town * road * 0.05 * (0.5 + r));
  gl_FragColor = vec4(far(c, normalize(vP - cameraPosition), s * 3.2), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })), g = keep(new THREE.PlaneGeometry(44000, 44000).rotateX(-Math.PI / 2)), land = new THREE.Mesh(g, groundM); land.frustumCulled = false; land.renderOrder = -5;
    // lamps: the city's, the runway's
    const a: number[] = [], k: number[] = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, put = (x: number, y: number, z: number, c: number, size: number, still: number) => { a.push(x, y, z); k.push(c, size, still); };
    const towns = Array.from({ length: 16 }, () => [(rnd() - 0.5) * 12000, (rnd() - 0.5) * 16000, 500 + rnd() * 1500]); for (let i = 0; i < 6500; i++) { const t = towns[Math.floor(rnd() * towns.length)], q = Math.sqrt(-2 * Math.log(rnd() + 1e-9)), w = rnd() * 6.283; let x = t[0] + Math.cos(w) * q * t[2], z = t[1] + Math.sin(w) * q * t[2]; if (rnd() < 0.72) { if (rnd() < 0.5) x = Math.round(x / 92) * 92; else z = Math.round(z / 74) * 74; } put(x, 6 + rnd() * rnd() * 30, z, rnd() < 0.68 ? 0 : rnd() < 0.8 ? 1 : 2, 0.7 + rnd() * 0.8, 0); }
    for (let z = RUN[0]; z <= RUN[1]; z += 60) for (const s of [-1, 1]) put(s * (HALF + 1), 0.4, z, z > RUN[1] - 600 ? 0 : 1, 1, 1); for (let z = RUN[0]; z < RUN[1]; z += 30) put(0, 0.15, z, 1, 0.55, 1); for (let x = -HALF; x <= HALF; x += 4) { put(x, 0.3, RUN[0] - 2, 3, 1, 1); put(x, 0.3, RUN[1] + 2, 2, 1, 1); } for (let z = RUN[0] - 30; z > RUN[0] - 900; z -= 30) for (let x = -2; x <= 2; x++) put(x * 2.2, 1.2, z, 1, 1.15, 1); for (const s of [-1, 1]) for (let x = 0; x < 6; x++) put(s * (6 + x * 2.2), 1.2, RUN[0] - 300, 1, 1.15, 1); for (let x = 0; x < 4; x++) put(-HALF - 15 - x * 9, 0.6, 0, x < 2 ? 2 : 1, 1.6, 1); for (let z = RUN[0]; z < RUN[1]; z += 45) put(162, 0.3, z, 4, 0.8, 1);
    const pg = keep(new THREE.BufferGeometry()); pg.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); pg.setAttribute('aK', new THREE.Float32BufferAttribute(k, 3));
    const lampM = keep(new THREE.ShaderMaterial({ name: 'sky-lamps', uniforms: { ...U, ...this.u }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `#include <common>
${LOG[0]}
attribute vec3 aK; uniform float uT, uY, uPx; varying vec4 vC; void main() { vec3 p = position; p.y += uY; p.z -= uT; if (aK.z < 0.5) { p.z = mod(p.z - cameraPosition.z + 8000.0, 16000.0) - 8000.0 + cameraPosition.z; float G = p.z + uT; if (abs(p.x) < 430.0 && G > -2600.0 && G < 4200.0) p.y = -1e5; }
  vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float d = max(1.0, -v.z), real = aK.y * 1.1 * uPx / d; gl_PointSize = clamp(real, 1.6 * max(1.0, uPx / 1100.0), 26.0) * (aK.y > 0.9 ? 1.25 : 1.0); float k = aK.x; vC.rgb = k < 0.5 ? vec3(1.0, 0.62, 0.26) : k < 1.5 ? vec3(1.0, 0.93, 0.8) : k < 2.5 ? vec3(1.0, 0.13, 0.08) : k < 3.5 ? vec3(0.15, 1.0, 0.45) : vec3(0.2, 0.42, 1.0); vC.a = exp(-d / (aK.z > 0.5 ? 9000.0 : 4200.0)) * (aK.z > 0.5 ? 1.0 : 0.72);
${LOG[1]}
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vC; void main() {
#include <logdepthbuf_fragment>
  float r = length(gl_PointCoord - 0.5) * 2.0, a = smoothstep(1.0, 0.1, r) * vC.a; gl_FragColor = vec4(vC.rgb * a * 1.5, a * 0.5);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` })), lamps = new THREE.Points(pg, lampM); lamps.frustumCulled = false; lamps.renderOrder = 4; this.root.add(this.below, land, lamps); this.root.visible = false;
    // wheels: one leg under the nose, four with two axles each under the middle
    const steel = keep(new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: 0.45, metalness: 0.5 })), rubber = keep(new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: 0.9 })), leg = keep(new THREE.CylinderGeometry(0.16, 0.2, 4.4, 10)), tyre = keep(new THREE.CylinderGeometry(0.62, 0.62, 0.42, 18).rotateZ(Math.PI / 2));
    for (const [x, z, two] of [[0, 23.6, 0], [1.9, -6.4, 1], [-1.9, -6.4, 1], [5.5, -3.2, 1], [-5.5, -3.2, 1]]) { const l = new THREE.Mesh(leg, steel); l.position.set(x, -4.9, z); this.gear.add(l); for (const dz of two ? [-0.75, 0.75] : [0]) for (const s of [-1, 1]) { const w = new THREE.Mesh(tyre, rubber); w.position.set(x + s * 0.55, -WHEELS + 0.62, z + dz); this.gear.add(w); } }
    this.gear.visible = false; craft.add(this.gear);
    const c = document.createElement('canvas'); c.width = c.height = 64; const q = c.getContext('2d')!, l = q.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, 'rgba(225,228,232,.7)'); l.addColorStop(1, 'rgba(225,228,232,0)'); q.fillStyle = l; q.fillRect(0, 0, 64, 64); const map = keep(new THREE.CanvasTexture(c)); for (const x of [-5.5, -1.9, 1.9, 5.5]) for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(keep(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: 0 }))); s.userData = { x, i }; s.visible = false; this.puffs.push(s); this.root.add(s); }
  }
  /** alt: wheels over the ground (null: none yet), far: m to the touch-down, wheels: 0..1; px: points of the screen's height. */
  update(dt: number, alt: number | null, far: number, wheels: number, px: number) {
    this.root.visible = alt !== null; this.floor = alt === null ? null : BASE - WHEELS - alt; this.gear.visible = wheels > 0.01; this.gear.position.y = (1 - wheels) * 4.6; if (alt === null) { this.puff = 9; return; }
    this.u.uT.value = -far; this.u.uY.value = this.floor!; this.u.uPx.value = px; this.puff = far > 0 ? 0 : this.puff + dt; for (const s of this.puffs) { const k = this.puff - s.userData.i * 0.12; s.visible = far <= 0 && k > 0 && k < 2.6; s.position.set(s.userData.x, this.floor! + 0.8 + k * 0.9, -6 - s.userData.i * 5 + far * 0.93 + 0); s.scale.setScalar(2 + k * 7); (s.material as THREE.SpriteMaterial).opacity = 0.65 * Math.max(0, 1 - k / 2.6); }
  }
  dispose() { this.dead.forEach((d) => d.dispose()); }
}
