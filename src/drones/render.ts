// Draws every drone: one BatchedMesh for all bodies (all kinds, near and far versions), one for the blurred rotor discs, one
// point cloud for lamps glowing in the distance and the far markers. Three draw calls whatever flies.
import * as THREE from 'three';
import { droneTexture } from './textures';
import type { Model, ModelName } from './models';

export const NEAR = { high: 110, low: 55 }, FAR = 1100, MARK = [200, 330] as const; // m: detailed up to, light version up to, marker fades in
/** What one drone hands to the renderer each frame. */
export interface Look { model: ModelName; pos: THREE.Vector3; quat: THREE.Quaternion; paint: THREE.Color; /** 1 = in the sun. */ sun: number; /** m driven (wheels) */ roll: number; steer: number; /** 0 fresh .. 1 burnt */ char: number; /** Rotor clock, s: stands still when the rotors do. */ clock: number; /** Rotor speed 0..1 for the discs. */ spin: number; mark: THREE.Color | null }

const PARS = /* glsl */ `
  attribute vec4 surf, pivot; attribute vec3 axis;
  uniform highp sampler2D uInst; uniform float uNow;
  varying vec4 vPaint; varying vec4 vSurf; varying vec2 vTile; varying vec3 vState; varying vec3 vObj; flat varying float vLayer;
  mat3 turnAbout(vec3 a, float r) { float c = cos(r), s = sin(r), d = 1.0 - c; return mat3(d*a.x*a.x+c, d*a.x*a.y+s*a.z, d*a.x*a.z-s*a.y, d*a.x*a.y-s*a.z, d*a.y*a.y+c, d*a.y*a.z+s*a.x, d*a.x*a.z+s*a.y, d*a.y*a.z-s*a.x, d*a.z*a.z+c); }`;
const TURN = /* glsl */ `
  int dId = int(getIndirectIndex(gl_DrawID)); vec4 iA = texelFetch(uInst, ivec2(0, dId), 0), iB = texelFetch(uInst, ivec2(1, dId), 0);
  mat3 dTurn = mat3(1.0); bool dWheel = abs(axis.x) > 0.9;
  if (pivot.w != 0.0) { dTurn = turnAbout(axis, dWheel ? iB.x * pivot.w : iB.w * pivot.w); if (dWheel && pivot.z > 1.5) dTurn = turnAbout(vec3(0.0, 1.0, 0.0), iB.y) * dTurn; }`;

export class DroneRenderer {
  private body: THREE.BatchedMesh; private discs: THREE.InstancedMesh; private dots: THREE.Points; private inst: THREE.DataTexture; private data: Float32Array;
  private geo = new Map<ModelName, [number, number]>(); private tex: THREE.DataArrayTexture; private dotA: Float32Array; private u = { uNow: { value: 0 }, uSunK: { value: 1 }, uPx: { value: 1 } };
  private m = new THREE.Matrix4(); private m2 = new THREE.Matrix4(); private v = new THREE.Vector3(); private q = new THREE.Quaternion(); private one = new THREE.Vector3(1, 1, 1); private near: number; private c = new THREE.Color(); private cam = new THREE.Vector3(); private np = 0;
  readonly stats = { near: 0, far: 0, tris: 0 };
  constructor(private scene: THREE.Object3D, readonly models: Map<ModelName, Model>, readonly capacity = 80, private quality: 'low' | 'high' = 'high') {
    this.near = NEAR[quality]; this.tex = droneTexture(quality === 'low' ? 256 : 512);
    let nv = 0, ni = 0; for (const m of models.values()) for (const g of [m.near, m.far]) { nv += g.getAttribute('position').count; ni += g.index!.count; }
    this.data = new Float32Array(capacity * 8); this.inst = new THREE.DataTexture(this.data, 2, capacity, THREE.RGBAFormat, THREE.FloatType);
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }), u = this.u;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u, { uInst: { value: this.inst }, uSurf: { value: this.tex } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${PARS}\nattribute vec4 color; attribute vec2 uv;`.replace('attribute vec2 uv;', ''))
        .replace('#include <beginnormal_vertex>', `${TURN}\nvec3 objectNormal = dTurn * normal;`)
        .replace('#include <begin_vertex>', `vec3 transformed = pivot.w != 0.0 ? pivot.xyz + dTurn * (position - pivot.xyz) : position;
          vPaint = vec4(mix(color.rgb, color.rgb * iA.rgb, color.a), iA.a); vSurf = vec4(surf.yz / 255.0, surf.w / 100.0, 1.0); vTile = uv; vLayer = surf.x; vState = vec3(iB.z, dState(normal), 0.0); vObj = position;`)
        .replace('void main() {', 'attribute float open;\nfloat dState(vec3 n) { return open; }\nvoid main() {');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        uniform mediump sampler2DArray uSurf; uniform float uNow, uSunK; varying vec4 vPaint; varying vec4 vSurf; varying vec2 vTile; varying vec3 vState; varying vec3 vObj; flat varying float vLayer;
        vec4 dTex; float dGlow;`)
        .replace('#include <color_fragment>', `
          dTex = texture(uSurf, vec3(vTile, vLayer)); vec3 dCol = vPaint.rgb;
          if (vLayer > 4.5 && vLayer < 5.5) { if (dTex.r < 0.35) discard; dTex = vec4(1.0, 0.5, 0.5, 0.5); }
          dCol *= mix(1.0, dTex.r, 0.95);
          float soot = vState.x * smoothstep(0.15, 0.75, 0.5 + 0.5 * sin(vObj.x * 3.1 + vObj.z * 1.7) * sin(vObj.z * 2.3 - vObj.y * 4.0) + vState.x * 0.45);
          dCol = mix(dCol * (1.0 - 0.75 * vState.x), vec3(0.022, 0.02, 0.019), soot * 0.93);
          dGlow = vSurf.z; if (dGlow > 1.5) dGlow *= step(0.72, fract(uNow * 0.9)); dGlow *= 1.0 - step(0.05, vState.x);
          diffuseColor.rgb = dCol;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x + (dTex.a - 0.5) * 0.35 + soot * 0.4, 0.04, 1.0);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y * (1.0 - soot);')
        .replace('#include <normal_fragment_maps>', `{ // slope of the surface texture along the tile axes
          vec3 e1 = dFdx(vViewPosition), e2 = dFdy(vViewPosition); vec2 a = dFdx(vTile), b = dFdy(vTile); float det = a.x * b.y - a.y * b.x;
          if (abs(det) > 1e-12) { vec3 T = -(e1 * b.y - e2 * a.y) / det, B = -(e2 * a.x - e1 * b.x) / det; vec2 s = (dTex.yz - 0.5) * 2.0; normal = normalize(normal + (normalize(T) * s.x + normalize(B) * s.y) * 0.9); } }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vPaint.rgb * dGlow * 2.2;')
        .replace('#include <aomap_fragment>', `float dOpen = vState.y; reflectedLight.indirectDiffuse *= mix(0.25, 1.0, dOpen); reflectedLight.indirectSpecular *= mix(0.15, 1.0, dOpen * dOpen);
          float dSun = vPaint.a * mix(0.55, 1.0, smoothstep(0.1, 0.6, dOpen)) * uSunK; reflectedLight.directDiffuse *= dSun; reflectedLight.directSpecular *= dSun;`);
    };
    this.body = new THREE.BatchedMesh(capacity, nv, ni, mat); this.body.frustumCulled = false; this.body.perObjectFrustumCulled = true; this.body.sortObjects = false; this.body.name = 'drones';
    for (const m of models.values()) this.geo.set(m.name, [this.body.addGeometry(ready(m.near)), this.body.addGeometry(ready(m.far))]);
    const first = this.geo.values().next().value![1]; for (let i = 0; i < capacity; i++) { this.body.addInstance(first); this.body.setVisibleAt(i, false); }
    // Rotor blur
    const disc = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), dm = new THREE.MeshBasicMaterial({ color: 0x1a1c20, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    dm.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvD = vec3(position.xz, length(instanceMatrix[1].xyz));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vD;').replace('#include <color_fragment>', `float r = length(vD.xy), an = atan(vD.y, vD.x); if (r > 1.0) discard; diffuseColor.a = vD.z * (0.2 + 0.1 * sin(an * 2.0 + r * 1.5) + 0.04 * smoothstep(0.86, 0.98, r)) * smoothstep(0.08, 0.2, r) * smoothstep(1.0, 0.985, r); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.5, 0.12), smoothstep(0.86, 0.9, r) * 0.45);`); };
    this.discs = new THREE.InstancedMesh(disc, dm, capacity * 8); this.discs.frustumCulled = false; this.discs.count = 0; this.discs.renderOrder = 4;
    // Lamps and markers
    this.dotA = new Float32Array(capacity * 2 * 8); const ib = new THREE.InterleavedBuffer(this.dotA, 8), dg = new THREE.BufferGeometry(); ib.setUsage(THREE.DynamicDrawUsage);
    dg.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0)); dg.setAttribute('aCol', new THREE.InterleavedBufferAttribute(ib, 4, 3)); dg.setAttribute('aSize', new THREE.InterleavedBufferAttribute(ib, 1, 7));
    this.dots = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uPx: u.uPx },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec4 aCol; attribute float aSize; uniform float uPx; varying vec4 vC; varying float vGlow; void main() { vC = aCol; vGlow = aSize < 0.0 ? 1.0 : 0.0; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); gl_PointSize = abs(aSize) * uPx; ${'\n#include <logdepthbuf_vertex>\n'} }`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec4 vC; varying float vGlow; void main() { ${'\n#include <logdepthbuf_fragment>\n'} vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (vGlow > 0.5) { float g = max(0.0, 1.0 - r); g = g * g; gl_FragColor = vec4((vC.rgb + g * 0.6) * g * vC.a, g * vC.a * 0.3); } else { vec2 q = abs(p); float e = max(q.x, q.y), a = vC.a * (1.0 - smoothstep(0.8, 1.0, e)); gl_FragColor = vec4(mix(vC.rgb, vC.rgb * 0.25, smoothstep(0.52, 0.62, e)) * a, a); } \n#include <colorspace_fragment>\n }` }));
    this.dots.frustumCulled = false; this.dots.renderOrder = 6;
    scene.add(this.body, this.discs, this.dots);
  }
  /** Puts this frame's drones on screen. sunK = how far the scene's own sun light is dimmed right now (it follows the player). */
  draw(list: (Look | null)[], camera: THREE.PerspectiveCamera, now: number, height: number, sunK = 1) {
    this.u.uNow.value = now; this.u.uSunK.value = 1 / Math.max(sunK, 0.1); this.u.uPx.value = Math.max(1, height / 720);
    const cam = camera.getWorldPosition(this.cam), zoom = Math.tan((camera.fov * Math.PI) / 360) / Math.tan(Math.PI / 6); let nd = 0; this.np = 0; this.stats.near = this.stats.far = this.stats.tris = 0;
    for (let i = 0; i < this.capacity; i++) {
      const L = list[i]; if (!L) { this.body.setVisibleAt(i, false); continue; }
      const d = cam.distanceTo(L.pos) * zoom, g = this.geo.get(L.model)!, near = d < this.near, show = d < FAR; this.body.setVisibleAt(i, show);
      if (show) {
        this.body.setGeometryIdAt(i, g[near ? 0 : 1]); this.body.setMatrixAt(i, this.m.compose(L.pos, L.quat, this.one));
        const o = i * 8, D = this.data; D[o] = L.paint.r; D[o + 1] = L.paint.g; D[o + 2] = L.paint.b; D[o + 3] = L.sun; D[o + 4] = L.roll % 1e4; D[o + 5] = L.steer; D[o + 6] = L.char; D[o + 7] = L.clock;
        const M = this.models.get(L.model)!; near ? this.stats.near++ : this.stats.far++; this.stats.tris += (near ? M.near : M.far).index!.count / 3;
        if (d < 260 && L.spin > 0.05) for (const w of M.rotors) {
          this.q.setFromUnitVectors(Y, this.v.set(w[4], w[5], w[6])); this.m2.makeRotationFromQuaternion(this.q).setPosition(w[0], w[1], w[2]).scale(this.v.set(w[3], L.spin * (1 - Math.max(0, d - 180) / 80), w[3])); this.discs.setMatrixAt(nd++, this.m2.premultiply(this.m));
        }
      }
      if (L.mark) { const a = Math.min(1, Math.max(0, (d - MARK[0]) / (MARK[1] - MARK[0]))); if (a > 0) this.dot(L.pos.x, L.pos.y, L.pos.z, L.mark, a, 9); if (d < 700 && now * 0.9 % 1 > 0.72) this.dot(L.pos.x, L.pos.y + 0.6, L.pos.z, this.c.set(L.model === 'pod' || L.model === 'hauler' ? 0xffa010 : 0xff3020), 0.95, -Math.max(12, 900 / Math.max(d, 10))); }
    }
    this.inst.needsUpdate = true; this.discs.count = nd; this.discs.instanceMatrix.needsUpdate = nd > 0; this.discs.visible = nd > 0;
    const A = this.dots.geometry.getAttribute('position') as THREE.InterleavedBufferAttribute; A.data.needsUpdate = true; this.dots.geometry.setDrawRange(0, this.np); this.dots.visible = this.np > 0;
  }
  private dot(x: number, y: number, z: number, c: THREE.Color, a: number, s: number) { const o = this.np++ * 8, D = this.dotA; D[o] = x; D[o + 1] = y; D[o + 2] = z; D[o + 3] = c.r; D[o + 4] = c.g; D[o + 5] = c.b; D[o + 6] = a; D[o + 7] = s; }
  dispose() { for (const o of [this.body, this.discs, this.dots]) { this.scene.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); } this.body.dispose(); this.discs.dispose(); this.inst.dispose(); this.tex.dispose(); }
}
const Y = new THREE.Vector3(0, 1, 0);
/** BatchedMesh wants the same attributes everywhere; the openness (4th normal byte) becomes its own one. */
function ready(g: THREE.BufferGeometry) {
  const o = new THREE.BufferGeometry(), n = g.getAttribute('normal'), c = n.count, N = new Int8Array(c * 3), op = new Uint8Array(c), src = n.array as Int8Array;
  for (let i = 0; i < c; i++) { N[i * 3] = src[i * 4]; N[i * 3 + 1] = src[i * 4 + 1]; N[i * 3 + 2] = src[i * 4 + 2]; op[i] = src[i * 4 + 3] * 2; }
  for (const k of ['position', 'uv', 'color', 'surf', 'pivot', 'axis']) o.setAttribute(k, g.getAttribute(k));
  o.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); o.setAttribute('open', new THREE.BufferAttribute(op, 1, true)); o.setIndex(g.index); return o;
}
