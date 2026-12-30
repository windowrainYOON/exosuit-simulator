// The canyon around the suit: land in squares that get finer close by, loose rock, bushes, the river, an evening sky. Looks only, except `solids`.
// It answers to the same calls as the city (src/city/city.ts), so main.ts treats both alike.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { createCity } from '../city/city';
import type { Suit } from '../flight';
import { type CanyonLand, loadLand, ORIGIN } from './land';
import { CELL, type Cell, fillCell, KINDS, type Stone, TALL, WIDE } from './scatter';
import * as S from './shaders';

type Full = Awaited<ReturnType<typeof createCity>>;
/** What main.ts needs of a place to fly in. */
export type Place = Pick<Full, 'feet' | 'lampAt' | 'weather' | 'look' | 'looked' | 'setWeather' | 'foggy' | 'wet' | 'expose' | 'bright' | 'lite' | 'update' | 'sunAt' | 'background' | 'horizon' | 'sunDir' | 'environment' | 'suit' | 'step' | 'setHour' | 'drawn' | 'walls' | 'dispose'> & { stats: () => { share: number } };
export type Quality = 'high' | 'low' | 'lite';
/** grid: squares a side of a piece; leaf: m, the smallest piece; near: a piece is split closer than this many times its size; loose: m to the last stone, to the last bush; fine: m to the last fully shaped stone. */
const LEVEL = {
  high: { grid: 48, leaf: 72, near: 2.1, loose: 240, bush: 330, fine: 60, rock: 1024, sky: 1024 },
  low: { grid: 32, leaf: 96, near: 1.5, loose: 130, bush: 190, fine: 30, rock: 512, sky: 512 },
  lite: { grid: 24, leaf: 96, near: 1.25, loose: 80, bush: 110, fine: 0, rock: 512, sky: 512 },
};
const url = (f: string) => `${import.meta.env.BASE_URL}canyon/${f}`;
async function picture(f: string) { const im = new Image(); im.src = url(f); await im.decode(); return im; }
/** The bytes of a picture (its alpha is not used: iPhones lose it on the way through a canvas). */
function bytes(im: HTMLImageElement, y = 0, h = im.naturalHeight) { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(im, 0, -y); const d = g.getImageData(0, 0, c.width, h).data; c.width = c.height = 0; return d; }
async function layers(f: string, size: number, srgb: boolean) {
  const im = await picture(f), n = im.naturalHeight / size, t = new THREE.DataArrayTexture(new Uint8Array(bytes(im).buffer), size, size, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
async function flat(f: string, srgb: boolean) { const t = new THREE.Texture(await picture(f)); t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
/** Rock by height above the river: dark gorge, green-grey benches, red cliffs, pale rim, with finer bands in between. */
function strata() {
  const L: [number, number, number, number][] = [[-30, 70, 58, 54], [200, 84, 66, 58], [280, 122, 92, 68], [330, 140, 118, 86], [440, 133, 124, 92], [500, 160, 118, 84], [560, 166, 102, 74], [690, 172, 100, 72], [750, 154, 88, 64], [910, 168, 98, 70], [970, 148, 80, 58], [1020, 205, 172, 130], [1120, 222, 196, 156], [1160, 186, 156, 120], [1230, 204, 184, 152], [1700, 196, 180, 152]];
  const n = 1024, d = new Uint8Array(n * 4); let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5; let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const y = ((i + 0.5) / n - 0.02) * 1700; let k = 0; while (k < L.length - 2 && L[k + 1][0] < y) k++; const t = Math.min(1, Math.max(0, (y - L[k][0]) / (L[k + 1][0] - L[k][0]))); a += (rnd() - a) * 0.55; b += (rnd() - b) * 0.12;
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, Math.max(0, (L[k][c + 1] * (1 - t) + L[k + 1][c + 1] * t) * (1 + a * 0.5 + b * 1.3))); d[i * 4 + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, 1); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

interface Piece { key: string; x: number; z: number; size: number; mesh: THREE.Mesh | null; kids: Piece[] | null; used: number; lo: number; hi: number }
let kept: Promise<CanyonLand> | null = null;
/** The land alone (for the flight), fetched once. */
export const canyonLand = () => (kept ??= loadLand(url('height.bin.gz'), gunzipSync));

export async function createCanyon(renderer: THREE.WebGLRenderer, scene: THREE.Scene, quality: Quality): Promise<Place & { solids: (x: number, z: number, r: number) => { x: number; z: number; hx: number; hz: number; h: number }[] }> {
  const Q = { ...LEVEL[quality] }, low = quality !== 'high', tail = low ? '-low' : '', root = new THREE.Group(), dead: (() => void)[] = [];
  const [land, light, rockA, rockB, stoneA, stoneB, bushA, stoneBin] = await Promise.all([canyonLand(), picture(`light${tail}.webp`), layers(`rock-a${tail}.webp`, Q.rock, true), layers(`rock-b${tail}.webp`, Q.rock, false), flat('stones-a.webp', true), flat('stones-b.webp', false), flat(`shrubs${tail}.webp`, true), fetch(url('stones.bin')).then((r) => r.arrayBuffer())]);
  // ---------------------------------------------------------------- light and river, seen from above
  const M = light.naturalWidth, step = land.n / M, sunB = bytes(light, 0, M), skyB = bytes(light, M, M), wetB = bytes(light, M * 2, M), map = new Uint8Array(M * M * 4), wet = new Uint8Array(M * M);
  for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) {
    const x = Math.min(i * step, land.n - 1) | 0, z = Math.min(j * step, land.n - 1) | 0, n = land.n, h = land.h, gx = (h[z * n + Math.min(x + step, n - 1)] - h[z * n + Math.max(x - step, 0)]) / (2 * step * land.cell), gz = (h[Math.min(z + step, n - 1) * n + x] - h[Math.max(z - step, 0) * n + x]) / (2 * step * land.cell), l = 1 / Math.hypot(gx, 1, gz);
    map[k * 4] = 127.5 - gx * l * 127.5; map[k * 4 + 1] = 127.5 - gz * l * 127.5; map[k * 4 + 2] = sunB[k * 4]; map[k * 4 + 3] = skyB[k * 4]; wet[k] = wetB[k * 4];
  }
  if (!land.wet) { if (step === 1) land.wet = wet; else { const w = (land.wet = new Uint8Array(land.n * land.n)); for (let j = 0, k = 0; j < land.n; j++) for (let i = 0; i < land.n; i++, k++) w[k] = wet[((j / step) | 0) * M + ((i / step) | 0)]; } }
  const mirror = (t: THREE.DataTexture) => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const landT = mirror(new THREE.DataTexture(map, M, M)), wetT = mirror(new THREE.DataTexture(wet, M, M, THREE.RedFormat)), strataT = strata();
  // ---------------------------------------------------------------- sky
  const sunDir = new THREE.Vector3(...S.SUN).normalize(), horizon = new THREE.Color(0.72, 0.42, 0.27);
  const skyRT = new THREE.WebGLCubeRenderTarget(Q.sky, { type: THREE.HalfFloatType, generateMipmaps: false }), dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: S.SKY_FRAG }));
  const stage = new THREE.Scene(); stage.add(dome); const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; new THREE.CubeCamera(0.1, 100, skyRT).update(renderer, stage);
  const under = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12, 0, Math.PI * 2, Math.PI * 0.49, Math.PI * 0.51), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.15, 0.09), side: THREE.BackSide, toneMapped: false })); stage.add(under);
  const pm = new THREE.PMREMGenerator(renderer), envRT = pm.fromScene(stage, 0.01, 0.1, 100); pm.dispose(); renderer.toneMapping = tone; dome.geometry.dispose(); (dome.material as THREE.Material).dispose(); under.geometry.dispose(); (under.material as THREE.Material).dispose();
  dead.push(() => { [skyRT, envRT, landT, wetT, strataT, rockA, rockB, stoneA, stoneB, bushA].forEach((t) => t.dispose()); });
  // ---------------------------------------------------------------- materials
  const U = { uLand: { value: landT }, uWet: { value: wetT }, uStrata: { value: strataT }, uMap: { value: new THREE.Vector4(1 / land.size, (ORIGIN[0] + 0.5) / land.n, (ORIGIN[1] + 0.5) / land.n, 0) }, uSuit: { value: new THREE.Vector4(0, -99, 0, 0) }, uHead: { value: new THREE.Vector4(0, -99, 0, 0) }, uTime: { value: 0 }, uRockA: { value: rockA }, uRockB: { value: rockB }, uSky: { value: skyRT.texture } };
  const landM = new THREE.ShaderMaterial({ name: 'canyon', vertexShader: S.LAND_VERT, fragmentShader: S.landFrag(!low), uniforms: U }); dead.push(() => landM.dispose());
  // ---------------------------------------------------------------- the land in squares, each with a hem against gaps to its neighbours
  const g = () => Q.grid; let index = hem(g());
  function hem(n: number) {
    const w = n + 1, ix: number[] = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ((i + j) & 1) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
    const edge = [(i: number) => i, (i: number) => i * w + n, (i: number) => n * w + n - i, (i: number) => (n - i) * w]; edge.forEach((e, s) => { const o = w * w + s * w; for (let i = 0; i < n; i++) ix.push(e(i), e(i + 1), o + i, e(i + 1), o + i + 1, o + i); }); return new THREE.BufferAttribute(new Uint16Array(ix), 1);
  }
  const free: THREE.Mesh[] = []; let pieces = 0;
  function build(p: Piece) {
    const n = g(), w = n + 1, c = p.size / n, H = new Float32Array((n + 3) ** 2), fine = c < 4.5; let k = 0;
    for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) H[k++] = fine ? land.at(p.x + i * c, p.z + j * c) : land.raw(p.x + i * c, p.z + j * c);
    let m = free.pop(); if (!m) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array((w * w + 4 * w) * 3), 3)); q.setAttribute('normal', new THREE.BufferAttribute(new Int8Array((w * w + 4 * w) * 4), 4, true)); q.setIndex(index); q.boundingSphere = new THREE.Sphere(); m = new THREE.Mesh(q, landM); m.matrixAutoUpdate = false; root.add(m); pieces++; }
    const q = m.geometry, P = (q.attributes.position as THREE.BufferAttribute).array as Float32Array, N = (q.attributes.normal as THREE.BufferAttribute).array as Int8Array; p.lo = Infinity; p.hi = -Infinity; k = 0;
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++, k++) {
      const o = (j + 1) * (n + 3) + i + 1, y = H[o], gx = (H[o + 1] - H[o - 1]) / (2 * c), gz = (H[o + n + 3] - H[o - n - 3]) / (2 * c), l = 127 / Math.hypot(gx, 1, gz); P[k * 3] = i * c; P[k * 3 + 1] = y; P[k * 3 + 2] = j * c; N[k * 4] = -gx * l; N[k * 4 + 1] = l; N[k * 4 + 2] = -gz * l; if (y < p.lo) p.lo = y; if (y > p.hi) p.hi = y;
    }
    const drop = c * 2.5 + 1, at = [(i: number) => i, (i: number) => i * w + n, (i: number) => n * w + n - i, (i: number) => (n - i) * w]; for (const e of at) for (let i = 0; i < w; i++, k++) { const o = e(i); P[k * 3] = P[o * 3]; P[k * 3 + 1] = P[o * 3 + 1] - drop; P[k * 3 + 2] = P[o * 3 + 2]; N[k * 4] = N[o * 4]; N[k * 4 + 1] = N[o * 4 + 1]; N[k * 4 + 2] = N[o * 4 + 2]; }
    q.attributes.position.needsUpdate = q.attributes.normal.needsUpdate = true; q.boundingSphere!.center.set(p.size / 2, (p.lo + p.hi) / 2, p.size / 2); q.boundingSphere!.radius = Math.hypot(p.size * 0.7072, (p.hi - p.lo) / 2 + drop); m.position.set(p.x, 0, p.z); m.updateMatrix(); m.visible = false; p.mesh = m;
  }
  const ROOT = Q.leaf * 128, tops = new Map<string, Piece>(), piece = (x: number, z: number, size: number): Piece => ({ key: '', x, z, size, mesh: null, kids: null, used: 0, lo: 0, hi: 1600 });
  let tick = 0, waiting: { p: Piece; d: number }[] = [];
  const away = (p: Piece, c: THREE.Vector3) => { const dx = Math.max(p.x - c.x, 0, c.x - p.x - p.size), dz = Math.max(p.z - c.z, 0, c.z - p.z - p.size), dy = p.mesh ? Math.max(c.y - p.hi, 0, p.lo - c.y) : 0; return Math.hypot(dx, dy, dz); };
  const drop = (p: Piece) => { if (p.kids) p.kids.forEach(drop); p.kids = null; if (p.mesh) { p.mesh.visible = false; free.push(p.mesh); p.mesh = null; } };
  /** Shows p, or its quarters where they are closer and ready. */
  function show(p: Piece, c: THREE.Vector3) {
    p.used = tick; const d = away(p, c); if (!p.mesh) { waiting.push({ p, d: d / p.size }); return; }
    if (p.size > Q.leaf && d < Q.near * p.size) {
      const s = p.size / 2; p.kids ??= [piece(p.x, p.z, s), piece(p.x + s, p.z, s), piece(p.x, p.z + s, s), piece(p.x + s, p.z + s, s)]; let ready = true;
      for (const k of p.kids) if (!k.mesh) { ready = false; waiting.push({ p: k, d: away(k, c) / k.size }); } if (ready) { p.mesh.visible = false; for (const k of p.kids) show(k, c); return; } p.kids.forEach((k) => hide(k));
    } else if (p.kids && d > Q.near * p.size * 1.25) { p.kids.forEach(drop); p.kids = null; } else p.kids?.forEach((k) => hide(k));
    p.mesh.visible = true;
  }
  const hide = (p: Piece) => { if (p.mesh) p.mesh.visible = false; p.kids?.forEach(hide); };
  function ground(c: THREE.Vector3, budget: number) {
    const go = () => { tick++; waiting = []; const i = Math.floor(c.x / ROOT), j = Math.floor(c.z / ROOT); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = `${i + a},${j + b}`; let p = tops.get(k); if (!p) tops.set(k, (p = piece((i + a) * ROOT, (j + b) * ROOT, ROOT))); show(p, c); } for (const [k, p] of tops) if (p.used !== tick) { drop(p); tops.delete(k); } };
    go(); if (!waiting.length) return; const t0 = performance.now(); waiting.sort((a, b) => a.d - b.d);
    if (budget === Infinity) { for (let r = 0; r < 14 && waiting.length; r++) { for (const w of waiting) if (!w.p.mesh) build(w.p); go(); } return; }
    for (const w of waiting) { if (!w.p.mesh) build(w.p); if (performance.now() - t0 > budget) break; }
  }
  // ---------------------------------------------------------------- loose rock and bushes
  const cells = new Map<string, Cell & { used: number }>(), MAX = [900, 3000], parts: { m: THREE.Mesh; at: THREE.InstancedBufferAttribute; turn: THREE.InstancedBufferAttribute }[] = [];
  { const v = new DataView(stoneBin); let o = 0; for (let k = 0; k < KINDS; k++) for (let l = 0; l < 2; l++) {
    const nv = v.getUint32(o, true), ni = v.getUint32(o + 4, true), f = new Float32Array(stoneBin, o + 8, nv * 8), ix = new Uint32Array(stoneBin, o + 8 + nv * 32, ni); o += 8 + nv * 32 + ni * 4; const q = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(f, 8);
    q.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); q.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 3)); q.setAttribute('uv', new THREE.InterleavedBufferAttribute(b, 2, 6)); q.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX[l] * 4), 4), turn = new THREE.InstancedBufferAttribute(new Float32Array(MAX[l] * 4), 4); at.setUsage(THREE.DynamicDrawUsage); turn.setUsage(THREE.DynamicDrawUsage); q.setAttribute('aAt', at); q.setAttribute('aTurn', turn); q.instanceCount = 0;
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ name: 'canyon-stone', vertexShader: S.STONE_VERT, fragmentShader: S.STONE_FRAG, uniforms: { ...U, uA: { value: stoneA }, uB: { value: stoneB }, uPart: { value: new THREE.Vector2((k % 2) * 0.5, (k >> 1) * 0.5) }, uFar: { value: Q.loose } } })); m.frustumCulled = false; root.add(m); parts.push({ m, at, turn });
  } }
  const bushG = new THREE.InstancedBufferGeometry(), bushMax = 7000; { const pos: number[] = [], uv: number[] = [], ix: number[] = []; for (const [a, v] of [[0, 0], [Math.PI / 2, 0.5]] as const) { const o = pos.length / 3; for (const [x, y] of [[-0.515, 0], [0.515, 0], [0.515, 1.03], [-0.515, 1.03]]) { pos.push(Math.cos(a) * x, y - 0.015, -Math.sin(a) * x); uv.push(x / 1.03 + 0.5, v + 0.5 * (1 - y / 1.03)); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); } bushG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bushG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bushG.setIndex(ix); }
  const bushAt = new THREE.InstancedBufferAttribute(new Float32Array(bushMax * 4), 4), bushKind = new THREE.InstancedBufferAttribute(new Float32Array(bushMax * 2), 2); bushG.setAttribute('aAt', bushAt); bushG.setAttribute('aKind', bushKind); bushG.instanceCount = 0;
  const bush = new THREE.Mesh(bushG, new THREE.ShaderMaterial({ name: 'canyon-bush', side: THREE.DoubleSide, vertexShader: S.BUSH_VERT, fragmentShader: S.BUSH_FRAG, uniforms: { ...U, uA: { value: bushA }, uFar: { value: Q.bush } } })); bush.frustumCulled = false; root.add(bush);
  dead.push(() => { for (const p of [...parts.map((q) => q.m), bush]) { p.geometry.dispose(); (p.material as THREE.Material).dispose(); } for (const m of [...free, ...root.children]) (m as THREE.Mesh).geometry?.dispose(); });
  const cell = (i: number, j: number) => { const k = `${i},${j}`; let c = cells.get(k); if (!c) cells.set(k, (c = { ...fillCell(land, i, j), used: 0 })); return c; };
  const last = new THREE.Vector3(1e9, 0, 0), q = new THREE.Quaternion(), e = new THREE.Euler();
  /** Lays out what lies around c again. budget: new cells at once. */
  function scatter(c: THREE.Vector3, budget: number) {
    const R = Math.max(Q.loose, Q.bush), i0 = Math.floor((c.x - R) / CELL), i1 = Math.floor((c.x + R) / CELL), j0 = Math.floor((c.z - R) / CELL), j1 = Math.floor((c.z + R) / CELL), near: [number, Cell & { used: number }][] = []; let made = 0, short = false; tick++;
    const order: [number, number, number][] = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) order.push([i, j, Math.hypot((i + 0.5) * CELL - c.x, (j + 0.5) * CELL - c.z)]); order.sort((a, b) => a[2] - b[2]);
    for (const [i, j, d] of order) { if (d > R + CELL * 0.71) continue; if (!cells.has(`${i},${j}`) && ++made > budget) { short = true; break; } const k = cell(i, j); k.used = tick; near.push([d, k]); }
    const n = parts.map(() => 0); let b = 0;
    for (const [d, k] of near) {
      if (d < Q.loose + CELL * 0.71) for (const s of k.stones) {
        const r = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z); if (r > Q.loose || (r > Q.loose * 0.55 && s.size < 0.6)) continue; const l = r < Q.fine * Math.max(1, s.size * 0.6) ? 0 : 1, p = s.kind * 2 + l; if (n[p] >= MAX[l]) continue; const o = n[p]++ * 4, A = parts[p].at.array as Float32Array, T = parts[p].turn.array as Float32Array;
        q.setFromEuler(e.set(s.tilt[0], s.yaw, s.tilt[1])); A[o] = s.x; A[o + 1] = s.y; A[o + 2] = s.z; A[o + 3] = s.size; T[o] = q.x; T[o + 1] = q.y; T[o + 2] = q.z; T[o + 3] = q.w;
      }
      for (const s of k.bushes) { const r = Math.hypot(s.x - c.x, s.y - c.y, s.z - c.z); if (r > Q.bush || b >= bushMax || (r > Q.bush * 0.6 && s.size < 0.8)) continue; const A = bushAt.array as Float32Array, K = bushKind.array as Float32Array; A[b * 4] = s.x; A[b * 4 + 1] = s.y; A[b * 4 + 2] = s.z; A[b * 4 + 3] = s.size; K[b * 2] = s.kind; K[b * 2 + 1] = s.yaw; b++; }
    }
    parts.forEach((p, i) => { (p.m.geometry as THREE.InstancedBufferGeometry).instanceCount = n[i]; p.m.visible = n[i] > 0; for (const a of [p.at, p.turn]) { a.clearUpdateRanges(); a.addUpdateRange(0, n[i] * 4); a.needsUpdate = true; } });
    bushG.instanceCount = b; for (const [a, w] of [[bushAt, 4], [bushKind, 2]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, b * w); a.needsUpdate = true; }
    if (cells.size > 500) for (const [k, v] of cells) if (tick - v.used > 400) cells.delete(k);
    if (!short) last.copy(c);
  }
  scene.add(root); let first = true; const head = new THREE.Vector3(), eye = new THREE.Vector3();
  const light0 = { sun: [1, 0.72, 0.47] as [number, number, number], sunMin: 0.12, sunAdd: 3.3, sky: [0.6, 0.72, 1] as [number, number, number], ground: [0.62, 0.36, 0.24] as [number, number, number], hemiMin: 0.75, hemiAdd: 0.25, env: 0.95 };
  /** 0..1: does the sun get to this point? */
  function sunAt(p: { x: number; y: number; z: number }) { let k = 1; for (let t = 9, s = 9; t < 5200; t += s, s = Math.min(s * 1.13, 130)) { const y = p.y + 1 + S.SUN[1] * t; if (y > 1620) break; k = Math.min(k, (y - land.raw(p.x + S.SUN[0] * t, p.z + S.SUN[2] * t)) / (t * 0.012) + 0.4); if (k <= 0) return 0; } return k; }
  return {
    feet: [new THREE.Vector4(), new THREE.Vector4()], lampAt: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9999, 0, 0)), weather() {}, look() {}, looked() {}, setWeather() {}, setHour() {}, foggy: false, wet: 0, expose: 0.76, bright: [1.1, 0.62] as const,
    lite() { Object.assign(Q, { near: 1.25, loose: 80, bush: 110, fine: 0 }); last.x = 1e9; for (const p of parts) (p.m.material as THREE.ShaderMaterial).uniforms.uFar.value = Q.loose; (bush.material as THREE.ShaderMaterial).uniforms.uFar.value = Q.bush; },
    sunAt, background: skyRT.texture, horizon, sunDir, environment: envRT.texture, suit: light0, step: () => 0, drawn: () => false, walls() {}, stats: () => ({ share: 1, pieces, shown: root.children.filter((m) => m.visible).length, stones: parts.map((p) => (p.m.geometry as THREE.InstancedBufferGeometry).instanceCount), bushes: bushG.instanceCount }),
    update(dt: number, camera: THREE.PerspectiveCamera, suit: { pos: THREE.Vector3; vel: THREE.Vector3 }) {
      U.uTime.value = (U.uTime.value + dt) % 3600; const s = suit as Suit; if (s.q) { head.set(0, 0.2, 0).applyQuaternion(s.q).add(s.pos); U.uHead.value.set(head.x, head.y, head.z, 0); head.set(0, -1.35, 0).applyQuaternion(s.q).add(s.pos); U.uSuit.value.set(head.x, head.y, head.z, 0); }
      eye.copy(camera.position).addScaledVector(suit.vel, first ? 0 : 0.5); const jump = first || eye.distanceTo(last) > 400 && last.x < 1e8 && suit.vel.length() < 5; ground(eye, jump ? Infinity : low ? 4 : 5); if (last.distanceTo(eye) > (low ? 9 : 12)) scatter(eye, jump ? 1e9 : low ? 2 : 4); first = false;
    },
    /** Boulders big enough to stand on or fly into, as boxes. */
    solids(x, z, r) { const out: { x: number; z: number; hx: number; hz: number; h: number }[] = [], add = (s: Stone) => { if (s.size > 1.5 && Math.abs(s.x - x) < r && Math.abs(s.z - z) < r) out.push({ x: s.x, z: s.z, hx: s.size * WIDE[s.kind] * 0.85, hz: s.size * WIDE[s.kind] * 0.85, h: s.y + s.size * TALL[s.kind] * 0.9 }); }; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) cell(i, j).stones.forEach(add); return out; },
    dispose() { scene.remove(root); dead.forEach((d) => d()); landM.dispose(); index = null!; },
  };
}
