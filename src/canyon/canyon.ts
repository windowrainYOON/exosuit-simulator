// The canyon around the suit: land in squares that get finer close by, loose rock, bushes, the river, an evening sky. Looks only, except `solids`.
// It answers to the same calls as the city (src/city/city.ts), so main.ts treats both alike.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import type { createCity } from '../city/city';
import type { Suit } from '../flight';
import { type CanyonLand, loadLand, ORIGIN } from './land';
import { CELL, type Cell, fillCell, KINDS, type Stone, TALL, WIDE } from './scatter';
import * as S from './shaders';
import { Squares } from '../terrain';
import { layRail } from './line';
import { createRail } from './rail';
import { solids as railway } from './train';
import { sunMap } from './shade';
import { CavePicture, HOLE, loadCave } from './cavepicture';
import { type Mood, moodOf, setMood } from '../moods';
import { Rain } from '../city/weather';
import type { Hour } from '../city/times';
import type { Weather } from '../city/weather';

type Full = Awaited<ReturnType<typeof createCity>>;
/** What main.ts needs of a place to fly in. */
export type Place = Pick<Full, 'feet' | 'lampAt' | 'weather' | 'look' | 'looked' | 'foggy' | 'wet' | 'expose' | 'bright' | 'lite' | 'update' | 'sunAt' | 'background' | 'horizon' | 'sunDir' | 'environment' | 'suit' | 'step' | 'drawn' | 'walls' | 'dispose'> & { /** 0..1: how deep in the cave. */ deep?: number; haze?: readonly [number, number]; stats: () => { share: number }; /** Both at once (Manhattan). */ setHour?(h: Hour): void; setWeather?(w: Weather): void; /** Another hour and weather (the other maps). */ mood?(h: Hour, w: Weather): Promise<void> };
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

let kept: Promise<CanyonLand> | null = null;
/** The land alone (for the flight), fetched once. */
export const canyonLand = () => (kept ??= loadLand(url('height.bin.gz'), gunzipSync).then((l) => { layRail(l); return l; }));

export async function createCanyon(renderer: THREE.WebGLRenderer, scene: THREE.Scene, quality: Quality, hour: Hour, weather: Weather): Promise<Place & { rocks: (l: { x: number; y: number; z: number; size: number; yaw: number; roll: number }[]) => void; solids: (x: number, z: number, r: number, y: number) => { x: number; z: number; hx: number; hz: number; h: number; y0?: number }[] }> {
  let mood: Mood = moodOf('canyon', hour, weather); const Q = { ...LEVEL[quality] }, low = quality !== 'high', tail = low ? '-low' : '', root = new THREE.Group(), dead: (() => void)[] = [];
  const [caveFile, land, light, rockA, rockB, stoneA, stoneB, bushA, stoneBin] = await Promise.all([loadCave(), canyonLand(), picture(`light${tail}.webp`), layers(`rock-a${tail}.webp`, Q.rock, true), layers(`rock-b${tail}.webp`, Q.rock, false), flat('stones-a.webp', true), flat('stones-b.webp', false), flat(`shrubs${tail}.webp`, true), fetch(url('stones.bin')).then((r) => r.arrayBuffer())]);
  // ---------------------------------------------------------------- light and river, seen from above
  const M = light.naturalWidth, step = land.n / M, sunB = bytes(light, 0, M), skyB = bytes(light, M, M), wetB = bytes(light, M * 2, M), map = new Uint8Array(M * M * 4), wet = new Uint8Array(M * M);
  for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) {
    const x = Math.min(i * step, land.n - 1) | 0, z = Math.min(j * step, land.n - 1) | 0, n = land.n, h = land.h, gx = (h[z * n + Math.min(x + step, n - 1)] - h[z * n + Math.max(x - step, 0)]) / (2 * step * land.cell), gz = (h[Math.min(z + step, n - 1) * n + x] - h[Math.max(z - step, 0) * n + x]) / (2 * step * land.cell), l = 1 / Math.hypot(gx, 1, gz);
    map[k * 4] = 127.5 - gx * l * 127.5; map[k * 4 + 1] = 127.5 - gz * l * 127.5; map[k * 4 + 2] = sunB[k * 4]; map[k * 4 + 3] = skyB[k * 4]; wet[k] = wetB[k * 4];
  }
  if (!land.wet) { if (step === 1) land.wet = wet; else { const w = (land.wet = new Uint8Array(land.n * land.n)); for (let j = 0, k = 0; j < land.n; j++) for (let i = 0; i < land.n; i++, k++) w[k] = wet[((j / step) | 0) * M + ((i / step) | 0)]; } }
  const mirror = (t: THREE.DataTexture) => { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const landT = mirror(new THREE.DataTexture(map, M, M)), wetT = mirror(new THREE.DataTexture(wet, M, M, THREE.RedFormat)), strataT = strata();
  /** Which places the light of the hour gets to: as baked (the evening), or walked out over the heights. */
  function shine() { if (mood.baked) for (let k = 0; k < M * M; k++) map[k * 4 + 2] = sunB[k * 4]; else { const s = sunMap(land.h, land.n, land.cell, step, mood.sun); if (s.length === M * M) for (let k = 0; k < M * M; k++) map[k * 4 + 2] = s[k]; } landT.needsUpdate = true; }
  const U: Record<string, { value: any }> = {}, U0 = { uTime: { value: 0 } }; let gone = false; setMood(U, mood); U.uBeamP = { value: new THREE.Vector4(0, 0, 0, 0) }; U.uBeamD = { value: new THREE.Vector3(0, 0, 1) };
  // ---------------------------------------------------------------- sky
  const sunDir = new THREE.Vector3(...mood.sun).normalize(), horizon = new THREE.Color();
  const skyRT = new THREE.WebGLCubeRenderTarget(Q.sky, { type: THREE.HalfFloatType, generateMipmaps: false }), dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: S.SKY_FRAG, uniforms: U }));
  const stage = new THREE.Scene(); stage.add(dome);
  const under = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12, 0, Math.PI * 2, Math.PI * 0.49, Math.PI * 0.51), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.15, 0.09), side: THREE.BackSide, toneMapped: false })); stage.add(under);
  let envRT: THREE.WebGLRenderTarget | null = null;
  function sky() {
    const tone = renderer.toneMapping, rt = renderer.getRenderTarget(); renderer.toneMapping = THREE.NoToneMapping; under.visible = false; new THREE.CubeCamera(0.1, 100, skyRT).update(renderer, stage); under.visible = true; const b = mood.light.map((v, i) => (v * 0.22 * Math.max(mood.sun[1], 0.12) + mood.sky[i] * 0.5) * [0.36, 0.23, 0.15][i]); (under.material as THREE.MeshBasicMaterial).color.setRGB(b[0], b[1], b[2]);
    const pm = new THREE.PMREMGenerator(renderer), old = envRT; envRT = pm.fromScene(stage, 0.01, 0.1, 100); pm.dispose(); old?.dispose(); renderer.toneMapping = tone; renderer.setRenderTarget(rt); horizon.setRGB(mood.low[0], mood.low[1] * 1.05, mood.low[2] * 1.17);
  }
  dead.push(() => { for (const m of [dome, under]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } envRT?.dispose(); [skyRT, landT, wetT, strataT, rockA, rockB, stoneA, stoneB, bushA].forEach((t) => t.dispose()); });
  // ---------------------------------------------------------------- materials
  Object.assign(U, HOLE, { uCast: { value: null }, uCastM: { value: new THREE.Matrix4() }, uCastS: { value: new THREE.Vector2(1 / 4096, 0.05) }, uLand: { value: landT }, uWet: { value: wetT }, uStrata: { value: strataT }, uMap: { value: new THREE.Vector4(1 / land.size, (ORIGIN[0] + 0.5) / land.n, (ORIGIN[1] + 0.5) / land.n, 0) }, uSuit: { value: new THREE.Vector4(0, -99, 0, 0) }, uHead: { value: new THREE.Vector4(0, -99, 0, 0) }, uTime: U0.uTime, uSky: { value: skyRT.texture }, uRockA: { value: rockA }, uRockB: { value: rockB } });
  sky(); shine();
  const landM = new THREE.ShaderMaterial({ name: 'canyon', vertexShader: S.LAND_VERT, fragmentShader: S.landFrag(!low), uniforms: U }); dead.push(() => landM.dispose());
  const cave = caveFile ? new CavePicture(caveFile, U, !low) : null; if (cave) { scene.add(cave.root); dead.push(() => { scene.remove(cave.root); cave.dispose(); }); }
  // ---------------------------------------------------------------- the land in squares
  const squares = new Squares(root, land, landM, Q), ground = squares.look;
  // ---------------------------------------------------------------- loose rock and bushes
  let tick = 0; const cells = new Map<string, Cell & { used: number }>(), MAX = [900, 3000], parts: { m: THREE.Mesh; at: THREE.InstancedBufferAttribute; turn: THREE.InstancedBufferAttribute }[] = [];
  { const v = new DataView(stoneBin); let o = 0; for (let k = 0; k < KINDS; k++) for (let l = 0; l < 2; l++) {
    const nv = v.getUint32(o, true), ni = v.getUint32(o + 4, true), f = new Float32Array(stoneBin, o + 8, nv * 8), ix = new Uint32Array(stoneBin, o + 8 + nv * 32, ni); o += 8 + nv * 32 + ni * 4; const q = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(f, 8);
    q.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0)); q.setAttribute('normal', new THREE.InterleavedBufferAttribute(b, 3, 3)); q.setAttribute('uv', new THREE.InterleavedBufferAttribute(b, 2, 6)); q.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1));
    const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX[l] * 4), 4), turn = new THREE.InstancedBufferAttribute(new Float32Array(MAX[l] * 4), 4); at.setUsage(THREE.DynamicDrawUsage); turn.setUsage(THREE.DynamicDrawUsage); q.setAttribute('aAt', at); q.setAttribute('aTurn', turn); q.instanceCount = 0;
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ name: 'canyon-stone', vertexShader: S.STONE_VERT, fragmentShader: S.STONE_FRAG, uniforms: { ...U, uA: { value: stoneA }, uB: { value: stoneB }, uPart: { value: new THREE.Vector2((k % 2) * 0.5, (k >> 1) * 0.5) }, uFar: { value: Q.loose } } })); m.frustumCulled = false; root.add(m); parts.push({ m, at, turn });
  } }
  // the boulders of a mission: the same stones, seen from afar, one mesh each
  const big = parts.filter((_, i) => i % 2 === 0).map((p) => {
    const g = new THREE.InstancedBufferGeometry(), from = p.m.geometry; for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, from.getAttribute(k)); g.setIndex(from.index); const at = new THREE.InstancedBufferAttribute(new Float32Array(4), 4), turn = new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, 1]), 4); at.setUsage(THREE.DynamicDrawUsage); turn.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aAt', at); g.setAttribute('aTurn', turn); g.instanceCount = 1;
    const old = p.m.material as THREE.ShaderMaterial, mat = new THREE.ShaderMaterial({ name: 'canyon-boulder', vertexShader: S.STONE_VERT, fragmentShader: S.STONE_FRAG, uniforms: { ...U, uA: { value: stoneA }, uB: { value: stoneB }, uPart: old.uniforms.uPart, uFar: { value: 6000 } } }), m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.visible = false; root.add(m); dead.push(() => { g.dispose(); mat.dispose(); }); return { m, at, turn };
  });
  const bushG = new THREE.InstancedBufferGeometry(), bushMax = 7000; { const pos: number[] = [], uv: number[] = [], ix: number[] = []; for (const [a, v] of [[0, 0], [Math.PI / 2, 0.5]] as const) { const o = pos.length / 3; for (const [x, y] of [[-0.515, 0], [0.515, 0], [0.515, 1.03], [-0.515, 1.03]]) { pos.push(Math.cos(a) * x, y - 0.015, -Math.sin(a) * x); uv.push(x / 1.03 + 0.5, v + 0.5 * (1 - y / 1.03)); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); } bushG.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bushG.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); bushG.setIndex(ix); }
  const bushAt = new THREE.InstancedBufferAttribute(new Float32Array(bushMax * 4), 4), bushKind = new THREE.InstancedBufferAttribute(new Float32Array(bushMax * 2), 2); bushG.setAttribute('aAt', bushAt); bushG.setAttribute('aKind', bushKind); bushG.instanceCount = 0;
  const bush = new THREE.Mesh(bushG, new THREE.ShaderMaterial({ name: 'canyon-bush', side: THREE.DoubleSide, vertexShader: S.BUSH_VERT, fragmentShader: S.BUSH_FRAG, uniforms: { ...U, uA: { value: bushA }, uFar: { value: Q.bush } } })); bush.frustumCulled = false; root.add(bush);
  dead.push(() => { for (const p of [...parts.map((q) => q.m), bush]) { p.geometry.dispose(); (p.material as THREE.Material).dispose(); } squares.dispose(); });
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
  let rail: Awaited<ReturnType<typeof createRail>> | null = await createRail(renderer, root, land, U, (x, y, z) => sunAt({ x, y, z }), quality), asked = 0, rain: Rain | null = null, jumped = false;
  scene.add(root); let first = true; const head = new THREE.Vector3(), eye = new THREE.Vector3();
  /** 0..1: does the sun get to this point? */
  function sunAt(p: { x: number; y: number; z: number }) { let k = 1; for (let t = 9, s = 9; t < 5200; t += s, s = Math.min(s * 1.13, 130)) { const y = p.y + 1 + mood.sun[1] * t; if (y > 1620) break; k = Math.min(k, (y - land.raw(p.x + mood.sun[0] * t, p.z + mood.sun[2] * t)) / (t * 0.012) + 0.4); if (k <= 0) return 0; } return k; }
  const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
  /** What of it main.ts reads. */
  const seen = () => ({ foggy: false, wet: mood.wet, expose: mood.expose, bright: mood.bright, environment: envRT!.texture as THREE.Texture, suit: mood.suit, haze: mood.haze });
  const me = {
    feet: [new THREE.Vector4(), new THREE.Vector4()], deep: 0, lampAt: Array.from({ length: 6 }, () => new THREE.Vector4(0, -9999, 0, 0)), weather() {}, look() {}, looked() {}, ...seen(),
    /** The sand in the wind lets him see for a while (0 thick .. 1). */ clearing(k: number) { U.uAirK.value[0] = mood.thick * (1 - 0.78 * k); },
    async mood(h: Hour, w: Weather) {
      const was = mood; mood = moodOf('canyon', h, w); if (mood === was) return; setMood(U, mood); sunDir.set(...mood.sun).normalize(); sky(); Object.assign(me, seen()); if (mood.sun.every((v, i) => v === was.sun[i])) return;
      shine(); const n = ++asked; rail?.dispose(); rail = null; U.uCast.value = blank; const made = await createRail(renderer, root, land, U, (x, y, z) => sunAt({ x, y, z }), quality); if (n !== asked || gone) { made.dispose(); return; } rail = made; jumped = true; // (the light is baked into its shapes)
    },
    lite() { Object.assign(Q, { near: 1.25, loose: 80, bush: 110, fine: 0 }); last.x = 1e9; for (const p of parts) (p.m.material as THREE.ShaderMaterial).uniforms.uFar.value = Q.loose; (bush.material as THREE.ShaderMaterial).uniforms.uFar.value = Q.bush; },
    sunAt, background: skyRT.texture, horizon, sunDir, step: () => 0, drawn: () => false, walls() {}, stats: () => ({ share: 1, pieces: squares.pieces, shown: root.children.filter((m) => m.visible).length, stones: parts.map((p) => (p.m.geometry as THREE.InstancedBufferGeometry).instanceCount), bushes: bushG.instanceCount }),
    update(dt: number, camera: THREE.PerspectiveCamera, suit: { pos: THREE.Vector3; vel: THREE.Vector3 }) {
      U.uTime.value = (U.uTime.value + dt) % 3600; const s = suit as Suit; if (s.q) { head.set(0, 0.2, 0).applyQuaternion(s.q).add(s.pos); U.uHead.value.set(head.x, head.y, head.z, 0); head.set(0, -1.35, 0).applyQuaternion(s.q).add(s.pos); U.uSuit.value.set(head.x, head.y, head.z, 0); }
      if (cave && s.q) { head.set(0, 0.12, 0.3).applyQuaternion(s.q).add(s.pos); cave.update(dt, camera, s.pos, s.indoors, head); root.visible = cave.outside; me.deep = cave.deep; camera.getWorldDirection(head); me.lampAt[0].set(s.pos.x - head.x * 1.5, s.pos.y + 1.3, s.pos.z - head.z * 1.5, 0.22 * cave.deep); if (!cave.outside) return; }
      eye.copy(camera.position).addScaledVector(suit.vel, first ? 0 : 0.5); const jump = first || eye.distanceTo(last) > 400 && last.x < 1e8 && suit.vel.length() < 5; ground(eye, jump ? Infinity : low ? 4 : 5); if (last.distanceTo(eye) > (low ? 9 : 12)) scatter(eye, jump ? 1e9 : low ? 2 : 4); first = false; rail?.update(dt, camera, jump || jumped); jumped = false;
      if (mood.rain && !rain) { rain = new Rain({ ...U, uAir: { value: horizon }, uLights: { value: 0 }, uLampAt: { value: me.lampAt } }, low ? 6000 : 12000, 0); root.add(rain.root); } if (rain) { rain.root.visible = mood.rain > 0; if (mood.rain) rain.update(dt, camera, renderer.domElement.height); }
    },
    /** Boulders that a mission lays down: their foot, size and turn; one of each kind. */
    rocks(l: { x: number; y: number; z: number; size: number; yaw: number; roll: number }[]) { big.forEach((b, i) => { const s = l[i]; b.m.visible = !!s; if (!s) return; b.at.setXYZW(0, s.x, s.y, s.z, s.size); q.setFromEuler(e.set(s.roll, s.yaw, s.roll * 0.6)); b.turn.setXYZW(0, q.x, q.y, q.z, q.w); b.at.needsUpdate = b.turn.needsUpdate = true; }); },
    /** Boulders big enough to stand on or fly into, as boxes. */
    solids(x: number, z: number, r: number, y: number) { const out: { x: number; z: number; hx: number; hz: number; h: number; y0?: number }[] = [], add = (s: Stone) => { if (s.size > 1.5 && Math.abs(s.x - x) < r && Math.abs(s.z - z) < r) out.push({ x: s.x, z: s.z, hx: s.size * WIDE[s.kind] * 0.85, hz: s.size * WIDE[s.kind] * 0.85, h: s.y + s.size * TALL[s.kind] * 0.9 }); }; for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) cell(i, j).stones.forEach(add); out.push(...railway(x, y, z, r)); return out; },
    dispose() { gone = true; scene.remove(root); rail?.dispose(); rain?.dispose(); dead.forEach((d) => d()); landM.dispose(); },
  };
  return me;
}
