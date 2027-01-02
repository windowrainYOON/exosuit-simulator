// Ten kilometres up: a sea of clouds that runs under everything at 900 km/h, and a jumbo that stands still in it as seen from the suit.
import * as THREE from 'three';
import { People } from './people';
import type { Place, Quality } from '../canyon/canyon';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { BASE, ENGINES, FLOW, type Jet, jets, TIPS } from './craft';
import * as S from './shaders';
import { Landing } from './landing';
import { moodOf, setMood } from '../moods';
import type { Hour } from '../city/times';
const url = (f: string) => `${import.meta.env.BASE_URL}sky/${f}`;
/** What of the jumbo is drawn near and far away; how fine the clouds are: steps of the eye's ray, share of the screen's points. */
const LEVEL = { high: { near: 0, far: 1, steps: 56, px: 0.6, sea: 2048 }, low: { near: 1, far: 2, steps: 30, px: 0.5, sea: 1024 }, lite: { near: 1, far: 2, steps: 24, px: 0.42, sea: 1024 } } as const;
/** What this map has more than the others. */
export interface Sky extends Place { people: People; hot(camera: THREE.Camera): THREE.Vector4[]; /** The cabin's lights, 0..1. */ cabin(k: number): void; /** The way down (scenes.ts descent); null: back above the clouds. Gives the ground's height once there is one. */ fall(dt: number, d: { sink: number; alt: number | null; wheels: number; far: number } | null): number | null }
export async function createSky(renderer: THREE.WebGLRenderer, scene: THREE.Scene, quality: Quality, hour: Hour): Promise<Sky> {
  let Q: (typeof LEVEL)[Quality] = LEVEL[quality]; const dead: (() => void)[] = [], root = new THREE.Group(), L = new THREE.TextureLoader(), tex = async (f: string, rep = false) => { const t = await L.loadAsync(url(f)); t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; dead.push(() => t.dispose()); return t; };
  const clouds = await tex('clouds.webp', true), U: Record<string, { value: any }> = { uClouds: { value: clouds }, uShift: { value: new THREE.Vector3() }, uBase: { value: BASE }, uTime: { value: 0 }, uFlow: { value: FLOW }, uSky: { value: null } };
  let mood = moodOf('sky', hour, 'clear'); setMood(U, mood);
  // ---- sky
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const domeM = new THREE.ShaderMaterial({ name: 'sky-dome', vertexShader: S.DOME_VERT, fragmentShader: S.DOME_FRAG(Q.steps, S.TILE / Q.sea), uniforms: { ...U, uSea: { value: null }, uTower: { value: null }, uWide: { value: 0.004 }, uInv: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() } }, depthTest: false, depthWrite: false });
  // the clouds, made once for each light
    const heaps = await tex('heaps.webp'); heaps.generateMipmaps = false; heaps.minFilter = heaps.magFilter = THREE.NearestFilter; heaps.flipY = false; heaps.anisotropy = 1; heaps.needsUpdate = true;
    const make = (n: number, frag: string, uniforms: Record<string, THREE.IUniform>) => { const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }), m = new THREE.ShaderMaterial({ name: 'sky-bake', vertexShader: S.DOME_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false }), q = new THREE.Mesh(tri, m), was = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; q.frustumCulled = false; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.render(q, new THREE.Camera()); renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = auto; m.dispose(); return rt; };
    let sea: THREE.WebGLRenderTarget | null = null, towers: THREE.WebGLRenderTarget | null = null; dead.push(() => { sea?.dispose(); towers?.dispose(); });
    function heapUp() { const bare = make(Q.sea, S.BAKE_FRAG, { uHeaps: { value: heaps } }); sea?.dispose(); sea = make(Q.sea, S.SHADE_FRAG, { ...U, uH: { value: bare.texture } }); towers ??= make(256, S.TOWER_FRAG, { uHeaps: { value: heaps } }); bare.dispose(); domeM.uniforms.uSea.value = sea.texture; domeM.uniforms.uTower.value = towers.texture; }
    heapUp();
  const dome = new THREE.Mesh(tri, domeM); dome.frustumCulled = false;  dome.onBeforeRender = (_r, _s, c) => { domeM.uniforms.uInv.value.copy((c as THREE.PerspectiveCamera).projectionMatrixInverse); domeM.uniforms.uWorld.value.copy(c.matrixWorld); domeM.uniformsNeedUpdate = true; }; const cubeRT = new THREE.WebGLCubeRenderTarget(256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cube = new THREE.CubeCamera(1, 1e5, cubeRT), alone = new THREE.Scene(); alone.add(dome); cube.position.y = BASE; cube.updateMatrixWorld(true); let envRT: THREE.WebGLRenderTarget | null = null;
  function around() { const tm = renderer.toneMapping, rt = renderer.getRenderTarget(); renderer.toneMapping = THREE.NoToneMapping; cube.update(renderer, alone); const pm = new THREE.PMREMGenerator(renderer), old = envRT; envRT = pm.fromCubemap(cubeRT.texture); renderer.toneMapping = tm; renderer.setRenderTarget(rt); pm.dispose(); old?.dispose(); }
  around(); dead.push(() => { cubeRT.dispose(); envRT?.dispose(); tri.dispose(); domeM.dispose(); }); U.uSky.value = cubeRT.texture;
  // The clouds are drawn small into a picture of their own and laid behind everything: a ray for every point of the screen would be too much.
  const soft = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }), backM = new THREE.ShaderMaterial({ name: 'sky-back', vertexShader: S.DOME_VERT, fragmentShader: S.BACK_FRAG, uniforms: { uT: { value: soft.texture } }, depthTest: false, depthWrite: false }), back = new THREE.Mesh(tri, backM), wh = new THREE.Vector2(); back.frustumCulled = false; back.renderOrder = -1000; root.add(back); dead.push(() => { soft.dispose(); backM.dispose(); });
  // ---- the jumbo
  const got: ArrayBuffer = await fetch(url('jumbo.bin.gz')).then((r) => { if (!r.ok) throw new Error(`jumbo: ${r.status}`); return r.arrayBuffer(); }), zip = new Uint8Array(got), raw = (zip[0] === 0x1f && zip[1] === 0x8b ? (gunzipSync(zip) as Uint8Array).slice() : zip.slice()).buffer as ArrayBuffer; // some servers unpack it on the way
  const hn = new DataView(raw).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, hn))) as { nv: number; k: number; u: [number, number]; lod: number[] }, pad = (n: number) => (n + 3) & ~3; let o = 4 + hn;
  const parts = { position: new THREE.BufferAttribute(new Int16Array(raw, o, h.nv * 4), 4), aN: new THREE.BufferAttribute(new Int8Array(raw, (o += h.nv * 8), h.nv * 4), 4, true), aUv: new THREE.BufferAttribute(new Uint16Array(raw, (o += h.nv * 4), h.nv * 2), 2, true), aLit: new THREE.BufferAttribute(new Uint8Array(raw, (o += h.nv * 4), h.nv * 4), 4, true) }; o += h.nv * 4;
  const lods = h.lod.map((n) => { const g = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(parts)) g.setAttribute(k, v); g.setIndex(new THREE.BufferAttribute(new Uint32Array(raw, o, n), 1)); o += n * 4; dead.push(() => g.dispose()); return g; });
  const skinM = new THREE.ShaderMaterial({ name: 'sky-jumbo', vertexShader: S.SKIN_VERT, fragmentShader: S.SKIN_FRAG, side: THREE.DoubleSide, uniforms: { ...U, uCabin: { value: 1 }, uHot: { value: 0 }, uBody: { value: null }, uWing: { value: null }, uFan: { value: null }, uBodyN: { value: await tex('jumbo-body-n.webp') }, uWingN: { value: await tex('jumbo-wing-n.webp') }, uFanN: { value: await tex('jumbo-fan-n.webp') } } });
  const craft = new THREE.Group(), hull = new THREE.Mesh(lods[Q.near], skinM); craft.position.set(0, BASE, 0); hull.scale.setScalar(h.k); hull.frustumCulled = false; craft.add(hull); dead.push(() => skinM.dispose()); root.add(craft);
  for (const [u, f] of [['uBody', 'body'], ['uWing', 'wing'], ['uFan', 'fan']]) skinM.uniforms[u].value = await tex(`jumbo-${f}-wave.webp`);
  let landing: Landing | null = null, sunk = false; const landed = () => (landing ??= (() => { const l = new Landing(U, tri, craft); root.add(l.root); dead.push(() => l.dispose()); return l; })());
  const disc = new THREE.CircleGeometry(1, 48), discM = new THREE.ShaderMaterial({ name: 'sky-fan', vertexShader: S.DISC_VERT, fragmentShader: S.DISC_FRAG, uniforms: U }); for (const [x, y, z] of ENGINES) { const m = new THREE.Mesh(disc, discM); m.scale.setScalar(1.44); m.position.set(x, y, z + 0.1); craft.add(m); }
  // ---- trails
  const tg = new THREE.BufferGeometry(), a: number[] = [], ix: number[] = [], NZ = 110; for (let s = 0; s < 6; s++) for (let i = 0; i <= NZ; i++) { const z = 6000 * (i / NZ) ** 2.6 + i * 0.35; for (const e of [-1, 1]) a.push(z, e, s); if (i < NZ) { const k = (s * (NZ + 1) + i) * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  tg.setAttribute('aTrail', new THREE.BufferAttribute(new Float32Array(a), 3)); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(a), 3)); tg.setIndex(ix);
  const trailM = new THREE.ShaderMaterial({ name: 'sky-trail', vertexShader: S.TRAIL_VERT, fragmentShader: S.TRAIL_FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...U, uCraft: { value: craft.matrixWorld }, uSrc: { value: [...ENGINES.map(([x, y, z]) => new THREE.Vector4(x, y, z - 7, 0)), ...TIPS.map(([x, y, z]) => new THREE.Vector4(x, y, z, 1))] } } }), trail = new THREE.Mesh(tg, trailM); trail.frustumCulled = false; trail.renderOrder = 3; root.add(trail);
  // ---- jet drones
  const jr = await fetch(url('jets.bin')).then((r) => r.arrayBuffer()), jn = new DataView(jr).getUint32(0, true), JJ = JSON.parse(new TextDecoder().decode(new Uint8Array(jr, 4, jn))) as Record<string, [number, number, number]>, shapes: Record<string, THREE.BufferGeometry> = {};
  for (const [n, [at, nv, ni]] of Object.entries(JJ)) { const q = new THREE.BufferGeometry(); let p = 4 + jn + at; q.setAttribute('position', new THREE.BufferAttribute(new Int16Array(jr, p, nv * 4), 4)); p += nv * 8; q.setAttribute('aN', new THREE.BufferAttribute(new Int8Array(jr, p, nv * 4), 4, true)); p += nv * 4; q.setAttribute('aC', new THREE.BufferAttribute(new Uint8Array(jr, p, nv * 4), 4, true)); p += nv * 4; q.setAttribute('aK', new THREE.BufferAttribute(new Uint8Array(jr, p, nv * 2), 2, true)); p += pad(nv * 2); q.setIndex(new THREE.BufferAttribute(new Uint16Array(jr, p, ni), 1)); shapes[n] = q; dead.push(() => q.dispose()); }
  const jetM = new THREE.ShaderMaterial({ name: 'sky-jet', uniforms: U, vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aN, aC; attribute vec2 aK; varying vec3 vP, vN, vC; varying vec3 vK; void main() { vec3 p = position * 0.001 - vec3(0.0, 8.0, 0.0); p = vec3(-p.z, p.y, p.x); vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * vec3(-aN.z, aN.y, aN.x); vC = pow(aC.rgb, vec3(2.2)); vK = vec3(aK, aN.w); gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`, fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
${S.AIR}${S.LIGHT}
varying vec3 vP, vN, vC, vK; void main() {
#include <logdepthbuf_fragment>
  vec3 V = normalize(cameraPosition - vP), N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 c = shade(vC, 0.0, mix(0.6, 0.12, vK.y), N, V, max(vK.x, 0.25), 1.0) + vK.z * vec3(3.0, 2.6, 2.0); gl_FragColor = vec4(far(c, -V, length(cameraPosition - vP)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`, side: THREE.DoubleSide });
  const flock = jets.map(() => { const m = new THREE.Mesh(shapes.racer, jetM); m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; root.add(m); return m; }), left = new THREE.Vector3(), upw = new THREE.Vector3(); dead.push(() => jetM.dispose());
  function fly(j: Jet, m: THREE.Mesh) { m.visible = j.on; if (!j.on) return; m.geometry = shapes[j.kind]; left.crossVectors(j.up, j.dir).normalize(); upw.crossVectors(j.dir, left); m.matrix.makeBasis(left, upw, j.dir).setPosition(j.pos); m.matrixWorldNeedsUpdate = true; }
  // ---- the passengers of the rescue
  const people = new People(); root.add(people.root); void people.load().catch((e) => console.warn(e)); dead.push(() => people.dispose());
  scene.add(root); const sunDirV = new THREE.Vector3(...mood.sun), horizon = new THREE.Color(...mood.low), back0 = new THREE.Color(...mood.mid);
  const seen = () => ({ wet: 0, expose: mood.expose, bright: mood.bright, environment: envRT!.texture, suit: mood.suit, haze: mood.haze });
  const heat = ENGINES.map(() => new THREE.Vector4()), v4 = new THREE.Vector3();
  const me = {
    feet: [new THREE.Vector4(), new THREE.Vector4()], lampAt: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9999, 0, 0)), weather() {}, looked() {}, ...seen(), foggy: false,
    async mood(h: Hour) { const m = moodOf('sky', h, 'clear'); if (m === mood) return; mood = m; setMood(U, mood); sunDirV.set(...mood.sun); horizon.setRGB(...mood.low); back0.setRGB(...mood.mid); heapUp(); around(); Object.assign(me, seen()); }, sunAt: () => 1,
    /** Before the picture: the clouds. */
    look(camera: THREE.PerspectiveCamera) {
      renderer.getDrawingBufferSize(wh); const w = Math.max(8, Math.round(wh.x * Q.px)), hh = Math.max(8, Math.round(wh.y * Q.px)); if (soft.width !== w || soft.height !== hh) soft.setSize(w, hh); domeM.uniforms.uWide.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / camera.zoom / hh;
      const tone = renderer.toneMapping, rt = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(soft); renderer.render(alone, camera); renderer.setRenderTarget(rt); renderer.toneMapping = tone; renderer.shadowMap.autoUpdate = auto;
      hull.geometry = lods[camera.position.distanceTo(craft.position) > 260 ? Q.far : Q.near];
    },
    lite() { Q = LEVEL.lite; hull.geometry = lods[Q.near]; },
    background: back0 as unknown as THREE.Texture, horizon, sunDir: sunDirV, step: () => 0, drawn: () => false, walls() {}, stats: () => ({ share: 1, pieces: 1 }),
people,
    cabin(k: number) { skinM.uniforms.uCabin.value = k; },
    fall(dt: number, d: { sink: number; alt: number | null; wheels: number; far: number } | null) {
      if (!d) { if (sunk) { sunk = false; landing!.update(0, null, 1, 0, 1); U.uBase.value = BASE; back.visible = trail.visible = true; } return null; } sunk = true; const l = landed(); renderer.getDrawingBufferSize(wh); U.uBase.value = BASE + d.sink * 1330; l.update(dt, d.alt, d.far, d.wheels, wh.y); back.visible = trail.visible = d.alt === null; return l.floor;
    },
    /** The hot air behind the engines on the screen: where it begins (view, m), how strong. */
    hot(camera: THREE.Camera) { ENGINES.forEach(([x, y, z], i) => { v4.set(x, y + BASE, z - 9).applyMatrix4(camera.matrixWorldInverse); heat[i].set(v4.x, v4.y, v4.z, 1 - THREE.MathUtils.smoothstep(v4.length(), 60, 130)); }); return heat; },
    update(dt: number) { U.uTime.value = (U.uTime.value + dt) % 600; U.uShift.value.z = (U.uShift.value.z + FLOW * dt) % S.TILE; jets.forEach((j, i) => fly(j, flock[i])); }, dispose() { scene.remove(root); dead.forEach((d) => d()); },
  };
  return me as unknown as Sky;
}
