// The ruined city around the suit: worn-out houses, the works with the open core, the wood that has come in, a grey sky. Looks only; what is solid: layout.ts.
// It answers to the same calls as the city (src/city/city.ts), so main.ts treats both alike.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { Place, Quality } from '../canyon/canyon';
import type { Suit } from '../flight';
import { type Box, boxes, CORE, type Layout, type Prop } from './layout';
import * as S from './shaders';

/** small: m to the last small thing; tree: m to the last tree, how many at most. */
const LEVEL = { high: { surf: 1024, sky: 512, small: 420, tree: 620, trees: 4200 }, low: { surf: 512, sky: 256, small: 240, tree: 330, trees: 1500 }, lite: { surf: 512, sky: 256, small: 150, tree: 190, trees: 550 } };
const FAR = 2600, url = (f: string) => `${import.meta.env.BASE_URL}ruins/${f}`, cityUrl = (f: string) => `${import.meta.env.BASE_URL}city/${f}`;
async function get(u: string) { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r; }
async function picture(u: string) { const im = new Image(); im.src = u; await im.decode(); return im; }
let kept: Promise<{ props: Prop[]; layout: Layout; solid: Box[] }> | null = null;
/** The plan alone (for the flight), fetched once. */
export const ruinsPlan = () => (kept ??= Promise.all([get(url('props.json')).then((r) => r.json() as Promise<Prop[]>), get(url('layout.json')).then((r) => r.json() as Promise<Layout>)]).then(([props, layout]) => ({ props, layout, solid: boxes(props, layout) })));
/** Square pictures one under the other in some files, as one stack. */
async function stack(files: string[], srgb: boolean) {
  let all: Uint8Array | null = null, n = 0, at = 0;
  for (const u of files) { const im = await picture(u), c = document.createElement('canvas'); n = c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, n, c.height).data; all ??= new Uint8Array(d.length * files.length); all.set(d, at); at += d.length; c.width = c.height = 0; }
  const t = new THREE.DataArrayTexture(all!, n, n, at / (n * n * 4)); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
interface Kind { p: Prop; m: THREE.Mesh; at: THREE.InstancedBufferAttribute; turn: THREE.InstancedBufferAttribute; list: Layout['things'] }

export async function createRuins(renderer: THREE.WebGLRenderer, scene: THREE.Scene, quality: Quality): Promise<Place> {
  const Q = { ...LEVEL[quality] }, low = quality !== 'high', tail = low ? '-low' : '', root = new THREE.Group(), dead: (() => void)[] = [];
  const [{ props, layout }, zip, trees, surf, ground, plan, leafIm] = await Promise.all([ruinsPlan(), get(url('props.bin.gz')).then((r) => r.arrayBuffer()), get(url('trees.bin')).then((r) => r.arrayBuffer()), stack([0, 1, 2].map((i) => url(`surf-${i}${tail}.webp`)), true), stack([cityUrl(`ground-a${tail}.webp`)], false), picture(url(`ground${tail}.webp`)), picture(cityUrl('tree-near.webp'))]);
  const raw = new Uint8Array(zip), blob = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw, bin = blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength) as ArrayBuffer; // some servers unpack it on the way
  const planT = new THREE.Texture(plan); planT.flipY = false; planT.anisotropy = 4; planT.needsUpdate = true; const leafT = new THREE.Texture(leafIm); leafT.flipY = false; leafT.anisotropy = 2; leafT.needsUpdate = true;
  // ---------------------------------------------------------------- sky
  const sunDir = new THREE.Vector3(...S.SUN).normalize(), horizon = new THREE.Color(0.5, 0.535, 0.535), core = new THREE.Vector4(...CORE, 1), time = { value: 0 };
  const skyRT = new THREE.WebGLCubeRenderTarget(Q.sky, { type: THREE.HalfFloatType, generateMipmaps: false }), dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { uTime: time, uCore: { value: core } }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: S.SKY_FRAG }));
  const stage = new THREE.Scene(); stage.add(dome); const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; new THREE.CubeCamera(0.1, 100, skyRT).update(renderer, stage);
  const under = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12, 0, Math.PI * 2, Math.PI * 0.49, Math.PI * 0.51), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.1, 0.08), side: THREE.BackSide, toneMapped: false })); stage.add(under);
  const pm = new THREE.PMREMGenerator(renderer), envRT = pm.fromScene(stage, 0.01, 0.1, 100); pm.dispose(); renderer.toneMapping = tone; for (const m of [dome, under]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  dead.push(() => [skyRT, envRT, surf, ground, planT, leafT].forEach((t) => t.dispose()));
  // ---------------------------------------------------------------- ground
  const U = { uTime: time, uCore: { value: core }, uSurf: { value: surf }, uSuit: { value: new THREE.Vector4(0, 99, 0, 0) } };
  const groundM = new THREE.ShaderMaterial({ name: 'ruins-ground', vertexShader: S.GROUND_VERT, fragmentShader: S.GROUND_FRAG, uniforms: { ...U, uGround: { value: ground }, uPlan: { value: planT }, uRect: { value: new THREE.Vector3(...layout.rect) } } });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 24, 24).rotateX(-Math.PI / 2), groundM); floor.frustumCulled = false; root.add(floor); dead.push(() => { floor.geometry.dispose(); groundM.dispose(); });
  // ---------------------------------------------------------------- things
  function shape(p: Prop, max: number, vert: string, frag: string, more: Record<string, THREE.IUniform>, side: THREE.Side) {
    const g = new THREE.InstancedBufferGeometry(); let o = p.at; const pos = new Int16Array(bin, o, p.v * 4); o += p.v * 8; const nor = new Int8Array(bin, o, p.v * 4); o += p.v * 4; const uv = new Uint16Array(bin, o, p.v * 2); o += p.v * 4;
    g.setAttribute('position4', new THREE.BufferAttribute(pos, 4)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(p.wide ? new Uint32Array(bin, o, p.i) : new Uint16Array(bin, o, p.i), 1));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), turn = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', at); g.setAttribute('aTurn', turn); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: `ruins-${p.name}`, vertexShader: vert, fragmentShader: frag, side, uniforms: { ...U, uK: { value: p.k }, ...more } })); m.frustumCulled = false; root.add(m); dead.push(() => { g.dispose(); (m.material as THREE.Material).dispose(); }); return { p, m, at, turn };
  }
  const TREES = ['tree0', 'tree1', 'tree2', 'dead'], frag = S.thingFrag(!low), kinds: Kind[] = [];
  props.forEach((p) => { const n = layout.names.indexOf(p.name); if (n < 0) return; const list = layout.things.filter((t) => t[0] === n); kinds.push({ ...shape(p, list.length, S.THING_VERT, frag, {}, THREE.DoubleSide), list }); });
  const far = { value: Q.tree }, wood = TREES.map((n) => shape(props.find((p) => p.name === n)!, Q.trees, S.TREE_VERT, S.TREE_FRAG, { uLeaf: { value: leafT }, uFar: far, uDead: { value: n === 'dead' ? 1 : 0 } }, THREE.DoubleSide));
  // the trees by squares of 60 m
  const T16 = new Int16Array(trees), T8 = new Uint8Array(trees), count = trees.byteLength / 6, CELL = 60, cells = new Map<number, number[]>(), key = (i: number, j: number) => i * 4096 + j + 2048; for (let i = 0; i < count; i++) { const k = key(Math.floor(T16[i * 3] / 2 / CELL), Math.floor(T16[i * 3 + 1] / 2 / CELL)); (cells.get(k) ?? cells.set(k, []).get(k)!).push(i); }
  const last = new THREE.Vector3(1e9, 0, 0);
  function plant(c: THREE.Vector3) {
    const n = [0, 0, 0, 0], R = Q.tree, near: [number, number][] = []; for (let i = Math.floor((c.x - R) / CELL); i <= (c.x + R) / CELL; i++) for (let j = Math.floor((c.z - R) / CELL); j <= (c.z + R) / CELL; j++) { const d = Math.hypot((i + 0.5) * CELL - c.x, (j + 0.5) * CELL - c.z); if (d < R + CELL * 0.71 && cells.has(key(i, j))) near.push([d, key(i, j)]); }
    near.sort((a, b) => a[0] - b[0]); let all = 0;
    out: for (const [, k] of near) for (const i of cells.get(k)!) {
      const x = T16[i * 3] / 2, z = T16[i * 3 + 1] / 2; if (Math.hypot(x - c.x, z - c.z) > R) continue; if (all++ >= Q.trees) break out; const q = T8[i * 6 + 4], o = n[q]++, w = wood[q], A = w.at.array as Float32Array, B = w.turn.array as Float32Array, s = ((i * 7919) % 997) / 997;
      A[o * 4] = x; A[o * 4 + 1] = -0.1; A[o * 4 + 2] = z; A[o * 4 + 3] = T8[i * 6 + 5] / 180; B[o * 2] = s * 6.283; B[o * 2 + 1] = ((i * 104729) % 1009) / 1009;
    }
    far.value = all > Q.trees && near.length ? Math.min(R, Math.sqrt((Q.trees / all) * R * R)) : R; wood.forEach((w, i) => { (w.m.geometry as THREE.InstancedBufferGeometry).instanceCount = n[i]; w.m.visible = n[i] > 0; for (const [a, z] of [[w.at, 4], [w.turn, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i] * z); a.needsUpdate = true; } }); last.copy(c);
  }
  /** Only what can be seen is drawn. */
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  function show(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld(); fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const k of kinds) {
      let n = 0; const A = k.at.array as Float32Array, B = k.turn.array as Float32Array, reach = k.p.r < 12 ? Q.small : low ? 1750 : FAR;
      for (const [, x, z, turn, seed, s] of k.list) { const r = k.p.r * s; ball.center.set(x, 0, z); ball.radius = r; if (Math.hypot(x - cam.position.x, z - cam.position.z) > reach + r || !fr.intersectsSphere(ball)) continue; A[n * 4] = x; A[n * 4 + 1] = 0; A[n * 4 + 2] = z; A[n * 4 + 3] = s; B[n * 2] = turn; B[n * 2 + 1] = seed / 256; n++; }
      (k.m.geometry as THREE.InstancedBufferGeometry).instanceCount = n; k.m.visible = n > 0; for (const [a, w] of [[k.at, 4], [k.turn, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n * w); a.needsUpdate = true; }
    }
  }
  scene.add(root); const foot = new THREE.Vector3();
  const light = { sun: [1, 0.93, 0.8] as [number, number, number], sunMin: 0.9, sunAdd: 0.3, sky: [0.88, 0.97, 1] as [number, number, number], ground: [0.42, 0.42, 0.34] as [number, number, number], hemiMin: 1.25, hemiAdd: 0.1, env: 0.95 };
  return {
    feet: [new THREE.Vector4(), new THREE.Vector4()], lampAt: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9999, 0, 0)), weather() {}, look() {}, looked() {}, setWeather() {}, setHour() {}, foggy: true, wet: 0.25, expose: 0.8, bright: [1.0, 0.8] as const,
    lite() { Object.assign(Q, { small: 150, tree: 190, trees: 550 }); last.x = 1e9; }, sunAt: () => 1, background: skyRT.texture, horizon, sunDir, environment: envRT.texture, suit: light, step: () => 0, drawn: () => false, walls() {},
    stats: () => ({ share: 1, trees: wood.map((w) => (w.m.geometry as THREE.InstancedBufferGeometry).instanceCount), things: kinds.reduce((s, k) => s + (k.m.geometry as THREE.InstancedBufferGeometry).instanceCount, 0) }),
    update(dt: number, camera: THREE.PerspectiveCamera, suit: { pos: THREE.Vector3; vel: THREE.Vector3 }) {
      time.value = (time.value + dt) % 3600; core.w = 0.85 + 0.15 * Math.sin(time.value * 1.7) * Math.sin(time.value * 0.6); const s = suit as Suit; if (s.q) { foot.set(0, -1.35, 0).applyQuaternion(s.q).add(s.pos); U.uSuit.value.set(foot.x, Math.max(foot.y, 0), foot.z, 0); }
      floor.position.set(Math.round(camera.position.x / 50) * 50, 0, Math.round(camera.position.z / 50) * 50); if (last.distanceTo(camera.position) > 14) plant(camera.position); show(camera);
    },
    dispose() { scene.remove(root); dead.forEach((d) => d()); },
  };
}
