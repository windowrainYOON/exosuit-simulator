// The ruined city around the suit: worn-out houses, the works with the open core, the wood that has come in, a grey sky. Looks only; what is solid: layout.ts.
// It answers to the same calls as the city (src/city/city.ts), so main.ts treats both alike.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { Place, Quality } from '../canyon/canyon';
import type { Suit } from '../flight';
import { type Box, boxes, type Layout, type Prop, type Wreck, wreck } from './layout';
import { HillLand } from './land';
import { BIG, SITES, solidAt, survey } from './sites';
import { random } from '../canyon/land';
import { Squares } from '../terrain';
import * as S from './shaders';
import { moodOf, setMood } from '../moods';
import { Rain, type Weather } from '../city/weather';
import type { Hour } from '../city/times';

/** small, big: m to the last small thing, to the last house (landmarks are seen from everywhere); tree: m to the last tree, how many at most. */
const LEVEL = { high: { surf: 1024, sky: 512, small: 420, big: 2600, tree: 620, trees: 7500, under: 230, scrub: 4200, grid: 48, leaf: 72, near: 1.9 }, low: { surf: 512, sky: 256, small: 210, big: 1500, tree: 320, trees: 1450, under: 115, scrub: 950, grid: 32, leaf: 96, near: 1.4 }, lite: { surf: 512, sky: 256, small: 130, big: 1050, tree: 180, trees: 480, under: 65, scrub: 320, grid: 24, leaf: 96, near: 1.2 } };
const FAR = 2600, url = (f: string) => `${import.meta.env.BASE_URL}ruins/${f}`, cityUrl = (f: string) => `${import.meta.env.BASE_URL}city/${f}`;
async function get(u: string) { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r; }
async function picture(u: string) { const im = new Image(); im.src = u; await im.decode(); return im; }
let kept: Promise<{ props: Prop[]; layout: Layout; solid: Box[]; marks: Box[][]; land: HillLand }> | null = null;
/** The plan alone (for the flight), fetched once. */
export const ruinsPlan = () => (kept ??= Promise.all([get(url('props.json')).then((r) => r.json() as Promise<Prop[]>), get(url('layout.json')).then((r) => r.json() as Promise<Layout>), get(url('height.bin.gz')).then((r) => r.arrayBuffer())]).then(([props, layout, h]) => {
  const raw = new Uint8Array(h), b = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw; // some servers unpack it on the way
  return { props, layout, solid: boxes(props, layout), marks: solidAt(props), land: new HillLand(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, layout.origin) };
}));
/** Square pictures one under the other in some files, as one stack. */
async function stack(files: string[], srgb: boolean) {
  let all: Uint8Array | null = null, n = 0, at = 0;
  for (const u of files) { const im = await picture(u), c = document.createElement('canvas'); n = c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, n, c.height).data; all ??= new Uint8Array(d.length * files.length); all.set(d, at); at += d.length; c.width = c.height = 0; }
  const t = new THREE.DataArrayTexture(all!, n, n, at / (n * n * 4)); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
interface Kind { p: Prop; m: THREE.Mesh; at: THREE.InstancedBufferAttribute; turn: THREE.InstancedBufferAttribute; list: Layout['things']; plain?: { m: THREE.Mesh; at: THREE.InstancedBufferAttribute; turn: THREE.InstancedBufferAttribute }; /** seen from everywhere */ far?: boolean }

export async function createRuins(renderer: THREE.WebGLRenderer, scene: THREE.Scene, quality: Quality, hour: Hour, weather: Weather): Promise<Place> {
  const Q = { ...LEVEL[quality] }, low = quality !== 'high', tail = low ? '-low' : '', root = new THREE.Group(), dead: (() => void)[] = [];
  const [{ props, layout, land }, zip, trees, surf, ground, plan, leafIm, wreckT, wreckJ, wreckZ] = await Promise.all([ruinsPlan(), get(url('props.bin.gz')).then((r) => r.arrayBuffer()), get(url('trees.bin')).then((r) => r.arrayBuffer()), stack([0, 1, 2].map((i) => url(`surf-${i}${tail}.webp`)), true), stack([cityUrl(`ground-a${tail}.webp`)], false), picture(url(`ground${tail}.webp`)), picture(cityUrl('tree-near.webp')), stack([url(`wrecks${tail}.webp`)], true), get(url('wrecks.json')).then((r) => r.json() as Promise<Wreck[]>), get(url('wrecks.bin.gz')).then((r) => r.arrayBuffer())]);
  const raw = new Uint8Array(zip), blob = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw, bin = blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength) as ArrayBuffer; // some servers unpack it on the way
  const planT = new THREE.Texture(plan); planT.flipY = false; planT.anisotropy = 4; planT.needsUpdate = true; const leafT = new THREE.Texture(leafIm); leafT.flipY = false; leafT.anisotropy = 2; leafT.needsUpdate = true;
  // ---------------------------------------------------------------- sky
  let mood = moodOf('ruins', hour, weather); const M: Record<string, { value: any }> = {}; setMood(M, mood); const sunDir = new THREE.Vector3(...mood.sun).normalize(), horizon = new THREE.Color(), core = new THREE.Vector4(...layout.core, 1), time = { value: 0 };
  const skyRT = new THREE.WebGLCubeRenderTarget(Q.sky, { type: THREE.HalfFloatType, generateMipmaps: false }), dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, uniforms: { ...M, uTime: time, uCore: { value: core } }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: S.SKY_FRAG }));
  const stage = new THREE.Scene(); stage.add(dome);
  const under = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12, 0, Math.PI * 2, Math.PI * 0.49, Math.PI * 0.51), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.1, 0.08), side: THREE.BackSide, toneMapped: false })); stage.add(under);
  let envRT: THREE.WebGLRenderTarget | null = null, rain: Rain | null = null;
  function sky() {
    const tone = renderer.toneMapping, rt = renderer.getRenderTarget(); renderer.toneMapping = THREE.NoToneMapping; under.visible = false; new THREE.CubeCamera(0.1, 100, skyRT).update(renderer, stage); under.visible = true; const l = (mood.light[1] * 0.3 + mood.sky[1]) / 1.6; (under.material as THREE.MeshBasicMaterial).color.setRGB(0.1 * l, 0.1 * l, 0.08 * l);
    const pm = new THREE.PMREMGenerator(renderer), old = envRT; envRT = pm.fromScene(stage, 0.01, 0.1, 100); pm.dispose(); old?.dispose(); renderer.toneMapping = tone; renderer.setRenderTarget(rt); horizon.setRGB(...mood.low);
  }
  sky(); dead.push(() => { for (const m of [dome, under]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } envRT?.dispose(); rain?.dispose(); });
  dead.push(() => [skyRT, wreckT, surf, ground, planT, leafT].forEach((t) => t.dispose()));
  // ---------------------------------------------------------------- ground
  const U = { ...M, uTime: time, uCore: { value: core }, uSurf: { value: surf }, uSuit: { value: new THREE.Vector4(0, 999, 0, 0) } }, far = { value: Q.tree as number };
  const groundM = new THREE.ShaderMaterial({ name: 'ruins-ground', vertexShader: S.GROUND_VERT, fragmentShader: S.GROUND_FRAG, uniforms: { ...U, uGround: { value: ground }, uPlan: { value: planT }, uRect: { value: new THREE.Vector3(...layout.rect) }, uTrees: far } });
  const squares = new Squares(root, { at: (x, z) => land.bed(x, z), raw: (x, z) => land.raw(x, z) }, groundM, Q, 340); dead.push(() => { squares.dispose(); groundM.dispose(); });
  const river = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000, 32, 32).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ name: 'ruins-river', vertexShader: S.GROUND_VERT, fragmentShader: S.WATER_FRAG, uniforms: { ...U, uGround: { value: ground } } })); river.frustumCulled = false; river.renderOrder = 1; root.add(river); dead.push(() => { river.geometry.dispose(); river.material.dispose(); });
  // ---------------------------------------------------------------- things
  function shape(p: Prop, max: number, vert: string, frag: string, more: Record<string, THREE.IUniform>, side: THREE.Side) {
    const g = new THREE.InstancedBufferGeometry(); let o = p.at; const pos = new Int16Array(bin, o, p.v * 4); o += p.v * 8; const nor = new Int8Array(bin, o, p.v * 4); o += p.v * 4; const uv = new Uint16Array(bin, o, p.v * 2); o += p.v * 4;
    g.setAttribute('position4', new THREE.BufferAttribute(pos, 4)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(p.wide ? new Uint32Array(bin, o, p.i) : new Uint16Array(bin, o, p.i), 1));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage), turn = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', at); g.setAttribute('aTurn', turn); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: `ruins-${p.name}`, vertexShader: vert, fragmentShader: frag, side, uniforms: { ...U, uK: { value: p.k }, ...more } })); m.frustumCulled = false; root.add(m); dead.push(() => { g.dispose(); (m.material as THREE.Material).dispose(); }); return { p, m, at, turn };
  }
  /** Far away only the big faces are drawn (walls and roofs): `share` of the surface. */
  const PLAIN: Record<string, number> = { panel: 0.945, tall: 0.93, tank: 0.8, hangar: 0.9, shell4: 0.93, shell5: 0.93, shell7: 0.93, lorry: 0.87 }, FARTHER = low ? 130 : 260;
  function big(p: Prop, share: number) {
    const v = new Int16Array(bin, p.at, p.v * 4), o = p.at + p.v * 16, ix = p.wide ? new Uint32Array(bin, o, p.i) : new Uint16Array(bin, o, p.i), n = p.i / 3, A = new Float64Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let all = 0, sum = 0;
    for (let t = 0; t < n; t++) { a.fromArray(v, ix[t * 3] * 4); b.fromArray(v, ix[t * 3 + 1] * 4).sub(a); c.fromArray(v, ix[t * 3 + 2] * 4).sub(a); all += A[t] = b.cross(c).length(); }
    const order = Array.from(A.keys()).sort((q, r) => A[r] - A[q]), out: number[] = []; for (const t of order) { if (sum > share * all) break; sum += A[t]; out.push(ix[t * 3], ix[t * 3 + 1], ix[t * 3 + 2]); } return p.wide ? new Uint32Array(out) : new Uint16Array(out);
  }
  const TREES = ['tree0', 'tree1', 'tree2', 'dead', 'gnarlA', 'gnarlB', 'gnarlC', 'bushA', 'bushB', 'scrub', 'fallen'], LOW = 7, brush = { value: Q.under as number }, frag = S.thingFrag(!low), kinds: Kind[] = [];
  props.forEach((p) => { const n = layout.names.indexOf(p.name); if (n < 0 || p.name === 'car') return; const list = layout.things.filter((t) => t[0] === n), make = () => shape(p, list.length, S.THING_VERT, frag, { uLift: { value: p.name.startsWith('span') ? 20 : 0 } }, THREE.DoubleSide), k: Kind = { ...make(), list }; kinds.push(k); if (PLAIN[p.name]) { const f = make(); f.m.geometry.setIndex(new THREE.BufferAttribute(big(p, PLAIN[p.name]), 1)); k.plain = f; } });
  const marks = [...new Set(SITES.map((q) => q.mark))].map((n) => { const p = props.find((q) => q.name === n)!; const k: Kind = { ...shape(p, SITES.length, S.THING_VERT, frag, { uLift: { value: 0 } }, THREE.DoubleSide), list: [], far: true }; kinds.push(k); return { n, k }; }); let marked = -1;
  const wood = TREES.map((n, i) => shape(props.find((p) => p.name === n)!, i < LOW ? Q.trees : Q.scrub, S.TREE_VERT, S.TREE_FRAG, { uLeaf: { value: leafT }, uFar: i < LOW ? far : brush, uDead: { value: /dead|gnarl|scrub|fallen/.test(n) ? 1 : n === 'bushB' ? 0.6 : 0 } }, THREE.DoubleSide));
  // the trees by squares of 60 m: those of the town from the file, the wood on the hills grown on the spot. Five numbers each: x, y, z, kind, size
  const T16 = new Int16Array(trees), T8 = new Uint8Array(trees), count = trees.byteLength / 6, CELL = 60, sown = new Map<number, number[]>(), cells = new Map<number, Float32Array>(), key = (i: number, j: number) => i * 4096 + j + 2048, [X0, Z0, W] = layout.rect;
  for (let i = 0; i < count; i++) { const k = key(Math.floor(T16[i * 3] / 2 / CELL), Math.floor(T16[i * 3 + 1] / 2 / CELL)); (sown.get(k) ?? sown.set(k, []).get(k)!).push(i); }
  const filed = (v: number, a: number) => v > (a - 300) / CELL && v + 1 < (a + W + 300) / CELL;
  function cell(i: number, j: number) {
    const k = key(i, j); let c = cells.get(k); if (c) return c; const o: number[] = [];
    if (filed(i, X0) && filed(j, Z0)) for (const t of sown.get(k) ?? []) { const x = T16[t * 3] / 2, z = T16[t * 3 + 1] / 2; o.push(x, land.bed(x, z), z, T8[t * 6 + 4], T8[t * 6 + 5] / 180); }
    else for (let q = 0; q < 25; q++) { const x = (i + ((q % 5) + random(i * 25 + q, j, 1)) / 5) * CELL, z = (j + (Math.floor(q / 5) + random(i * 25 + q, j, 2)) / 5) * CELL, y = land.bed(x, z); if (y < 0.7 || random(i * 25 + q, j, 3) > 0.94) continue; o.push(x, y, z, random(i * 25 + q, j, 4) < 0.36 ? 3 + Math.floor(random(i * 25 + q, j, 5) * 3.999) : Math.floor(random(i * 25 + q, j, 5) * 2.999), 1.05 + 0.75 * random(i * 25 + q, j, 6)); }
    if (!(filed(i, X0) && filed(j, Z0))) for (let q = 0; q < 36; q++) { const x = (i + ((q % 6) + random(i * 36 + q, j, 7)) / 6) * CELL, z = (j + (Math.floor(q / 6) + random(i * 36 + q, j, 8)) / 6) * CELL, y = land.bed(x, z); if (y > 0.7 && random(i * 36 + q, j, 9) < 0.6) o.push(x, y, z, 7 + Math.floor(random(i * 36 + q, j, 10) * 3.4), 0.7 + 0.6 * random(i * 36 + q, j, 11)); }
    cells.set(k, (c = new Float32Array(o))); return c;
  }
  const last = new THREE.Vector3(1e9, 0, 0);
  function plant(c: THREE.Vector3) {
    if (cells.size > 3000) cells.clear();
    const n = TREES.map(() => 0), R = Q.tree, near: [number, number, number][] = []; for (let i = Math.floor((c.x - R) / CELL); i <= (c.x + R) / CELL; i++) for (let j = Math.floor((c.z - R) / CELL); j <= (c.z + R) / CELL; j++) { const d = Math.hypot((i + 0.5) * CELL - c.x, (j + 0.5) * CELL - c.z); if (d < R + CELL * 0.71) near.push([d, i, j]); }
    near.sort((a, b) => a[0] - b[0]); let all = 0, low = 0;
    for (const [, i, j] of near) { const T = cell(i, j); for (let t = 0; t < T.length; t += 5) {
      const x = T[t], z = T[t + 2], d = Math.hypot(x - c.x, z - c.z); if (SITES.some((q) => Math.abs(q.x - x) < 9 && Math.abs(q.z - z) < 9)) continue; if (T[t + 3] >= LOW) { if (d > Q.under || low++ >= Q.scrub) continue; } else if (d > R || all++ >= Q.trees) continue; const q = T[t + 3], o = n[q]++, w = wood[q], A = w.at.array as Float32Array, B = w.turn.array as Float32Array;
      A[o * 4] = x; A[o * 4 + 1] = T[t + 1] - 0.15; A[o * 4 + 2] = z; A[o * 4 + 3] = T[t + 4] * (q < LOW ? 1.32 : 1.45); B[o * 2] = (((x * 7.13 + z * 3.71) % 6.283) + 6.283) % 6.283; B[o * 2 + 1] = ((((x * 0.71 + z * 1.37) % 1) + 1) % 1);
    } }
    far.value = all > Q.trees ? Math.min(R, Math.sqrt(Q.trees / all) * R) : R; wood.forEach((w, i) => { (w.m.geometry as THREE.InstancedBufferGeometry).instanceCount = n[i]; w.m.visible = n[i] > 0; for (const [a, z] of [[w.at, 4], [w.turn, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i] * z); a.needsUpdate = true; } }); last.copy(c);
  }
  /** Only what can be seen is drawn. */
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), ball = new THREE.Sphere();
  function show(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld(); fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), THREE.WebGLCoordinateSystem, cam.reversedDepth);
    if (marked !== survey.changed) { marked = survey.changed; for (const { n, k } of marks) k.list = survey.now.filter((i) => SITES[i].mark === n).map((i) => { const q = SITES[i]; return [0, q.x, q.z, q.turn, (i * 37) % 256, BIG[q.mark], q.y]; }); }
    for (const k of kinds) {
      let n = 0, f = 0; const A = k.at.array as Float32Array, B = k.turn.array as Float32Array, q = k.plain, F = q?.at.array as Float32Array, G = q?.turn.array as Float32Array, reach = k.p.r < 12 && !k.far ? Q.small : k.p.r < 45 && !k.far ? Q.big : FAR;
      for (const [, x, z, turn, seed, s, y] of k.list) {
        const r = k.p.r * s, d = Math.hypot(x - cam.position.x, z - cam.position.z); if (d > reach + r) continue; ball.center.set(x, y, z); ball.radius = r; if (!fr.intersectsSphere(ball)) continue;
        if (q && d > FARTHER + r) { F[f * 4] = x; F[f * 4 + 1] = y; F[f * 4 + 2] = z; F[f * 4 + 3] = s; G[f * 2] = turn; G[f * 2 + 1] = seed / 256; f++; } else { A[n * 4] = x; A[n * 4 + 1] = y; A[n * 4 + 2] = z; A[n * 4 + 3] = s; B[n * 2] = turn; B[n * 2 + 1] = seed / 256; n++; }
      }
      for (const [w, m] of [[k, n], [q, f]] as const) { if (!w) continue; (w.m.geometry as THREE.InstancedBufferGeometry).instanceCount = m; w.m.visible = m > 0; for (const [a, z] of [[w.at, 4], [w.turn, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, m * z); a.needsUpdate = true; } }
    }
  }
  // the abandoned cars: eight kinds, each in three shapes, which one is told by its seed (layout.ts: `wreck`)
  const wz = new Uint8Array(wreckZ), wb = wz[0] === 0x1f && wz[1] === 0x8b ? gunzipSync(wz) : wz, wbin = wb.buffer.slice(wb.byteOffset, wb.byteOffset + wb.byteLength) as ArrayBuffer, carN = layout.names.indexOf('car'), REACH = low ? [13, 48] : [38, 130];
  const cars = wreckJ.map((w, layer) => { const list = layout.things.filter((t) => t[0] === carN && wreck(t[4]) === layer), lod = w.lod.map((l) => {
    const g = new THREE.InstancedBufferGeometry(); let o = l.at; g.setAttribute('position4', new THREE.BufferAttribute(new Int16Array(wbin, o, l.v * 4), 4)); o += l.v * 8; g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(wbin, o, l.v * 4), 4, true)); o += l.v * 4; g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(wbin, o, l.v * 2), 2, true)); o += l.v * 4; g.setIndex(new THREE.BufferAttribute(new Uint16Array(wbin, o, l.i), 1));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4).setUsage(THREE.DynamicDrawUsage), turn = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', at); g.setAttribute('aTurn', turn); g.instanceCount = 0;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'ruins-wreck', vertexShader: S.WRECK_VERT, fragmentShader: S.wreckFrag(!low), side: THREE.DoubleSide, uniforms: { ...U, uK: { value: l.k }, uWreck: { value: wreckT }, uLayer: { value: layer } } })); m.frustumCulled = false; root.add(m); dead.push(() => { g.dispose(); (m.material as THREE.Material).dispose(); }); return { m, g, at, turn };
  }); return { list, lod }; });
  /** Which of them are seen, and in which shape. */
  function park(cam: THREE.PerspectiveCamera) {
    for (const { list, lod } of cars) {
      const n = [0, 0, 0]; for (const [, x, z, turn, seed, s, y] of list) { const d = Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z); if (d > Q.small + 3) continue; ball.center.set(x, y + 0.8, z); ball.radius = 3.2 * s; if (!fr.intersectsSphere(ball)) continue; const k = d < REACH[0] ? 0 : d < REACH[1] ? 1 : 2, o = n[k]++, A = lod[k].at.array as Float32Array, B = lod[k].turn.array as Float32Array; A[o * 4] = x; A[o * 4 + 1] = y; A[o * 4 + 2] = z; A[o * 4 + 3] = s; B[o * 2] = turn; B[o * 2 + 1] = seed / 256; }
      lod.forEach((l, i) => { l.g.instanceCount = n[i]; l.m.visible = n[i] > 0; for (const [a, w] of [[l.at, 4], [l.turn, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i] * w); a.needsUpdate = true; } });
    }
  }
  scene.add(root); const foot = new THREE.Vector3(), eye = new THREE.Vector3(); let first = true;
  /** What of it main.ts reads. */
  const seen = () => ({ foggy: false, wet: mood.wet, expose: mood.expose, bright: mood.bright, environment: envRT!.texture as THREE.Texture, suit: mood.suit, haze: mood.haze });
  const me = {
    feet: [new THREE.Vector4(), new THREE.Vector4()], lampAt: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9999, 0, 0)), weather() {}, look() {}, looked() {}, ...seen(),
    async mood(h: Hour, w: Weather) { const m = moodOf('ruins', h, w); if (m === mood) return; mood = m; setMood(M, mood); sunDir.set(...mood.sun).normalize(); sky(); Object.assign(me, seen()); },
    lite() { brush.value = 65; Object.assign(Q, { small: 130, big: 1050, tree: 180, trees: 480, under: 65, scrub: 320, near: 1.2 }); last.x = 1e9; }, sunAt: () => 1, background: skyRT.texture, horizon, sunDir, step: () => 0, drawn: () => false, walls() {},
    stats: () => ({ share: 1, pieces: squares.pieces, trees: wood.map((w) => (w.m.geometry as THREE.InstancedBufferGeometry).instanceCount), things: kinds.reduce((s, k) => s + (k.m.geometry as THREE.InstancedBufferGeometry).instanceCount, 0) }),
    update(dt: number, camera: THREE.PerspectiveCamera, suit: { pos: THREE.Vector3; vel: THREE.Vector3 }) {
      time.value = (time.value + dt) % 3600; core.w = (0.85 + 0.15 * Math.sin(time.value * 1.7) * Math.sin(time.value * 0.6)) * (1 - 0.45 * mood.night); const s = suit as Suit; if (s.q) { foot.set(0, -1.35, 0).applyQuaternion(s.q).add(s.pos); U.uSuit.value.set(foot.x, foot.y, foot.z, 0); }
      river.position.set(Math.round(camera.position.x / 500) * 500, 0, Math.round(camera.position.z / 500) * 500); squares.look(camera.position, first || eye.distanceTo(camera.position) > 400 ? Infinity : low ? 4 : 5); eye.copy(camera.position); first = false; if (last.distanceTo(camera.position) > 14) plant(camera.position); show(camera); park(camera);
      if (mood.rain && !rain) { rain = new Rain({ ...U, uAir: { value: horizon }, uLights: { value: 0 }, uLampAt: { value: me.lampAt } }, low ? 6000 : 12000, 0); root.add(rain.root); } if (rain) { rain.root.visible = mood.rain > 0; if (mood.rain) rain.update(dt, camera, renderer.domElement.height); }
    },
    dispose() { scene.remove(root); dead.forEach((d) => d()); },
  };
  return me;
}
