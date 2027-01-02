// The city around the suit: buildings, streets, water, trees and cars, sky and light. Looks only: collision, targets and
// line of sight stay with main.ts, which owns the same boxes.
//   far   every building as one instanced box with a window-grid shader (one mesh per km tile, small ones left out far off)
//   near  256 m tiles meshed in workers around the flight path; they fade in while their far boxes fade out
// See CLAUDE.md (City) and THIRD_PARTY_NOTICES.md for what comes from Procedural New York.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Solid } from '../camwall';
import { LAMP_SCALE, TILE, TILE_SPAN, tileSlot, WALK_H } from './constants';
import { inside, tileKey, tileOf, type BuildingMesh } from './mesh';
import * as S from './shaders';
import { HOURS, type Hour } from './times';
import { createSquare, type Square } from './square';
import { finishOf, jitter, type Source } from './source';
import type { RoadMesh } from './streets';
import { GLOWING } from './post';
import { Mirror, Rain, under as skies, WEATHER, type Weather } from './weather';
import { cardName, Hidden } from './hidden';
import { nightLights } from './nightlights';
import { CLOSEUP, Guard, nearTrees, radii, wanted } from './closeup';
import { Copies, loadModels, Seen } from './things';
import { MODELS, Traffic, type Way } from './traffic';

export type Quality = 'low' | 'high';
interface Level { near: number; park: number; far: number; detail: 1 | 2; shade: number; cell: number; sky: number; env: number; surf: number; cars: number; trees: number; workers: number; lod: number[] }
const LEVEL: Record<Quality, Level> = {
  low: { near: 420, park: 820, far: 3600, detail: 2, shade: 640, cell: 4, sky: 512, env: 256, surf: 256, cars: 180, trees: 900, workers: 1, lod: [100, 450, 950, 1700] },
  high: { near: 780, park: 1250, far: 4600, detail: 2, shade: 768, cell: 3.5, sky: 1024, env: 256, surf: 512, cars: 300, trees: 1250, workers: 2, lod: [450, 1200, 2100, 3100] },
};

/** Colors up to 0.72 stay as they are, brighter ones roll off and fade to white (three's Neutral without its darker darks). */
export function softToneMapping(renderer: THREE.WebGLRenderer) {
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
    vec3 CustomToneMapping( vec3 color ) {
      color *= toneMappingExposure;
      float peak = max( color.r, max( color.g, color.b ) ); const float start = 0.72, d = 1.0 - start;
      if ( peak < start ) return color;
      float to = 1.0 - d * d / ( peak + d - start );
      return mix( color * to / peak, vec3( to ), 1.0 - 1.0 / ( 0.15 * ( peak - to ) + 1.0 ) );
    }`);
  renderer.toneMapping = THREE.CustomToneMapping;
}

export interface CityInput {
  /** All boxes (readCity: those with facts first), and the tiles that hold their exact outlines (x, z pairs). */
  buildings: Source[]; tiles: Int16Array;
  nodeX: Float32Array; nodeZ: Float32Array; edges: Uint32Array;
  /** The map picture (land, parks, water, roads) and its rectangle: min x, min z, size x, size z. */
  image: THREE.Texture; rect: [number, number, number, number];
  /** The same as classes, for the workers: bit 0 park, bit 1 water. */
  mask: Uint8Array; mw: number; mh: number;
}
interface NearTile { group: THREE.Mesh[]; fade: number; trees: Float32Array; cars: Float32Array; lamps: Float32Array; things: Float32Array; walks: { r: Float32Array[]; b: number[] }[]; tris: number; walls: Solid[] }
const MOVING = 110; // cars under way at most, per model
const CARS_SEEN = 420; // cars of one model in the picture at most
interface FarTile { m: THREE.Mesh<THREE.InstancedBufferGeometry>; x: number; z: number; counts: number[] }

export async function createCity(renderer: THREE.WebGLRenderer, scene: THREE.Scene, input: CityInput, quality: Quality, hour: Hour) {
  const root = new THREE.Group(), undo: (() => void)[] = []; root.matrixAutoUpdate = false;
  const dispose = () => {
    scene.remove(root); undo.forEach((f) => f());
    root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); if (m.material) (m.material as THREE.Material).dispose(); });
  };
  scene.add(root);
  try { return Object.assign(await build(renderer, scene, root, undo, input, quality, hour), { dispose }); } catch (e) { renderer.setRenderTarget(null); dispose(); throw e; }
}
async function build(renderer: THREE.WebGLRenderer, scene: THREE.Scene, root: THREE.Group, undo: (() => void)[], input: CityInput, quality: Quality, hour: Hour) {
  const L = { ...LEVEL[quality] }, base = `${import.meta.env.BASE_URL}city/`, sunDir = new THREE.Vector3(); let weather: Weather = 'clear', T = skies(HOURS[hour], weather);
  const img = async (n: string) => { const r = await fetch(base + n); if (!r.ok) throw new Error(`${n}: ${r.status}`); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none' }); };
  const tail = quality === 'low' ? '-low.webp' : '.webp', [surfImg, treeImg, treeNImg, facImg, facNImg, gaImg, gbImg, treeTexImg, paImg, pbImg] = await Promise.all([`surfaces${tail}`, 'tree-color.webp', 'tree-normal.webp', `facade${tail}`, `facade-n${tail}`, `ground-a${tail}`, `ground-b${tail}`, 'tree-near.webp', `paving-a${tail}`, `paving-b${tail}`].map(img));

  // ---------------------------------------------------------------- textures
  const tilesData = new Uint8Array(TILE_SPAN * TILE_SPAN), tilesTex = new THREE.DataTexture(tilesData, TILE_SPAN, TILE_SPAN, THREE.RedFormat);
  tilesTex.needsUpdate = true;
  const shadeTex = (n: number) => { const t = new THREE.DataTexture(new Uint16Array(n * n * 2), n, n, THREE.RGFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
  const shade = shadeTex(L.shade);
  // Surfaces: grey tiles of normal x, normal y, detail -> RGBA layers.
  const surf = (() => {
    const N = L.surf, layers = 10, c = new OffscreenCanvas(N * 3, N * layers), g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(surfImg, 0, 0, N * 3, N * layers);
    const px = g.getImageData(0, 0, N * 3, N * layers).data, d = new Uint8Array(N * N * 4 * layers);
    for (let y = 0; y < N * layers; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4, i = (y * N * 3 + x) * 4;
      d[o] = px[i]; d[o + 1] = px[i + N * 4]; d[o + 2] = px[i + N * 8]; d[o + 3] = 255;
    }
    const t = new THREE.DataArrayTexture(d, N, N, layers);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.anisotropy = Math.min(quality === 'high' ? 8 : 2, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true;
    t.onUpdate = () => { t.image.data = null as unknown as Uint8Array; }; // on the graphics card now
    return t;
  })();
  // Facades: walls with their windows, uCells bays x storeys per layer (scripts/city/facades.py). a = colour, glass; b = normal x, y.
  const facades = (() => {
    const N = facImg.width, layers = 6, n = N * N * layers, A = new Uint8Array(n * 4), B = new Uint8Array(n * 2);
    const read = (p: ImageBitmap) => { const c = new OffscreenCanvas(N, N * layers), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(p, 0, 0, N, N * layers); return g.getImageData(0, 0, N, N * layers).data; };
    const pa = read(facImg), pb = read(facNImg);
    for (let i = 0; i < n; i++) { A[i * 4] = pa[i * 4]; A[i * 4 + 1] = pa[i * 4 + 1]; A[i * 4 + 2] = pa[i * 4 + 2]; A[i * 4 + 3] = pb[i * 4 + 2]; B[i * 2] = pb[i * 4]; B[i * 2 + 1] = pb[i * 4 + 1]; }
    const tex = (d: Uint8Array<ArrayBuffer>, f: THREE.PixelFormat) => {
      const t = new THREE.DataArrayTexture(d, N, N, layers); t.format = f; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
      t.anisotropy = Math.min(quality === 'high' ? 8 : 4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; t.onUpdate = () => { t.image.data = null as unknown as Uint8Array; }; return t;
    };
    return { a: tex(A, THREE.RGBAFormat), b: tex(B, THREE.RGFormat) };
  })();
  // The ground from close by (scripts/city/ground.py): colour; normal x, normal y, roughness.
  // `m`: a grey picture for the alpha. Never keep data in a picture's own alpha: Safari gives it back as 1 from a canvas.
  const stack = (p: ImageBitmap, layers: number, m?: ImageBitmap) => {
    const N = p.width, c = new OffscreenCanvas(N, N * layers), g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(p, 0, 0, N, N * layers);
    const px = new Uint8Array(g.getImageData(0, 0, N, N * layers).data.buffer); if (m) { g.drawImage(m, 0, 0, N, N * layers); const q = g.getImageData(0, 0, N, N * layers).data; for (let i = 0; i < q.length; i += 4) px[i + 3] = q[i]; }
    const t = new THREE.DataArrayTexture(px, N, N, layers); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.anisotropy = Math.min(quality === 'high' ? 8 : 4, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; t.onUpdate = () => { t.image.data = null as unknown as Uint8Array<ArrayBuffer>; }; return t;
  };
  const groundA = stack(gaImg, 6), groundB = stack(gbImg, 6), paveA = stack(paImg, 2), paveB = stack(pbImg, 2);
  const pic = (b: ImageBitmap) => { const t = new THREE.Texture(b); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  const treeTex = pic(treeImg), treeNTex = pic(treeNImg), treeNearTex = pic(treeTexImg); treeNearTex.anisotropy = 4;
  // Map picture -> classes (park, water, road), so that they can be blended and mipmapped.
  const maskRT = new THREE.WebGLRenderTarget(2048, 4096, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  maskRT.texture.anisotropy = 4;
  input.image.colorSpace = THREE.NoColorSpace; input.image.needsUpdate = true;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: input.image } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; varying vec2 v; void main() { vec3 c = texture2D(t, v).rgb * 255.0;
      gl_FragColor = vec4(step(15.0, c.g - c.r) * step(20.0, c.g - c.b), step(30.0, c.b - c.r), step(abs(c.r - 58.0) + abs(c.g - 60.0), 12.0), 1.0); }`,
  }));
  quad.frustumCulled = false;
  renderer.setRenderTarget(maskRT); renderer.render(quad, new THREE.Camera()); renderer.setRenderTarget(null);
  quad.geometry.dispose(); quad.material.dispose(); input.image.dispose();

  // ---------------------------------------------------------------- sky: drawn into a cube for every hour (paintSky)
  const v3 = (a: readonly number[]) => new THREE.Vector3(a[0], a[1], a[2]);
  const grade = { uGain: { value: new THREE.Vector3(1, 1, 1) }, uTone: { value: new THREE.Vector2(1, 1) } };
  const cube = (n: number) => new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const skyRT = cube(L.sky), envRT = cube(L.env), horizon = new THREE.Color();
  function paintSky() {
    const skyScene = new THREE.Scene(), k = T.sky; let done: () => void;
    if ('gain' in k) { // three's own, with its clouds
      const sky = new Sky(), su = sky.material.uniforms; sky.scale.setScalar(1000);
      su.rayleigh.value = k.rayleigh; su.mieCoefficient.value = k.mie; su.mieDirectionalG.value = 0.82; su.sunPosition.value.copy(sunDir); su.showSunDisc.value = 0;
      su.cloudCoverage.value = k.clouds; su.cloudDensity.value = 0.45; su.cloudElevation.value = 0.55; su.time.value = 400; Object.assign(su, grade);
      const f = sky.material.fragmentShader, main = f.lastIndexOf('void main');
      sky.material.fragmentShader = f.slice(0, main) + S.GRADE + f.slice(main).replace('gl_FragColor = vec4( texColor, 1.0 )', `gl_FragColor = vec4( grade( texColor * ${k.gain.toFixed(3)} ), 1.0 )`);
      skyScene.add(sky); done = () => sky.dispose();
    } else {
      const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: S.SKY_VERT, fragmentShader: S.skyFrag(), uniforms: { ...grade, uTop: { value: v3(k.top) }, uMid: { value: v3(k.mid) }, uLow: { value: v3(k.low) }, uGlow: { value: v3(k.glow) }, uCloud: { value: v3(k.cloud) }, uAt: { value: sunDir }, uStuff: { value: new THREE.Vector2(k.clouds, k.stars) } } });
      const box = new THREE.Mesh(new THREE.BoxGeometry(1000, 1000, 1000), m); skyScene.add(box); done = () => { box.geometry.dispose(); m.dispose(); };
    }
    const tone = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
    new THREE.CubeCamera(0.1, 2000, skyRT).update(renderer, skyScene); renderer.toneMapping = tone; done();
    // colour of the air at the horizon, all round, for things that only know one fog colour
    const buf = new Uint16Array(L.sky * 4), row = Math.floor(L.sky * 0.47); let n = 0; horizon.setRGB(0, 0, 0);
    for (const f of [0, 1, 4, 5]) {
      renderer.readRenderTargetPixels(skyRT, 0, row, L.sky, 1, buf, f);
      for (let i = 0; i < buf.length; i += 32) { horizon.r += THREE.DataUtils.fromHalfFloat(buf[i]); horizon.g += THREE.DataUtils.fromHalfFloat(buf[i + 1]); horizon.b += THREE.DataUtils.fromHalfFloat(buf[i + 2]); n++; }
    }
    horizon.multiplyScalar(1 / n);
  }

  // ---------------------------------------------------------------- materials
  const suitCam = new THREE.OrthographicCamera(-2.4, 2.4, 2.4, -2.4, 0.1, 40);
  const suitRT = new THREE.WebGLRenderTarget(256, 256, { generateMipmaps: false }), feet = [new THREE.Vector4(0, -99, 0, 0), new THREE.Vector4(0, -99, 0, 0)], lampAt = Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0));
  const U = {
    uSun: { value: sunDir }, uSunCol: { value: new THREE.Vector3() }, uSkyCol: { value: new THREE.Vector3() }, uBounce: { value: new THREE.Vector3() }, uLamp: { value: new THREE.Vector3() }, uLights: { value: 0 }, ...grade,
    uEnv: { value: skyRT.texture as THREE.Texture }, uSky: { value: skyRT.texture as THREE.Texture }, uShade: { value: shade as THREE.Texture }, uShadeRect: { value: new THREE.Vector4(0, 0, 1, 0) },
    uHaze: { value: 0 }, uTiles: { value: tilesTex }, uTime: { value: 0 }, uSurf: { value: surf }, uFac: { value: facades.a }, uFacN: { value: facades.b }, uCells: { value: quality === 'low' ? 3 : 6 },
    uSuitMap: { value: suitRT.texture }, uFeet: { value: feet }, uLampAt: { value: lampAt }, uAirTop: { value: 1100 }, uWet: { value: 0 }, uRain: { value: 0 }, uRainT: { value: 0 }, uAir: { value: horizon }, uMirror: { value: null as THREE.Texture | null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uSuitMat: { value: new THREE.Matrix4() }, uSuit: { value: new THREE.Vector4(0, 0, 0, 0) },
    uMask: { value: maskRT.texture }, uMaskRect: { value: new THREE.Vector4(...input.rect) },
    uTree: { value: treeTex }, uTreeN: { value: treeNTex }, uTreeFar: { value: new THREE.Vector2(L.trees * 0.8, L.trees) }, uCarFar: { value: L.cars }, uCarNear: { value: 0 }, uThings: { value: 0 }, uCarTex: { value: null as THREE.Texture | null }, uThingA: { value: null as THREE.Texture | null }, uThingB: { value: null as THREE.Texture | null }, uTreeNear: { value: new THREE.Vector2() }, uClose: { value: 0 }, uGA: { value: groundA }, uGB: { value: groundB }, uPA: { value: paveA }, uPB: { value: paveB }, uTreeTex: { value: treeNearTex },
    uPaint: { value: PAINT.map((c) => new THREE.Color(c)) },
  };
  const hid = new Hidden(S.FAR_VERT, { uTiles: U.uTiles }, renderer.capabilities.reversedDepthBuffer && /apple/i.test(cardName(renderer))); Object.assign(U, hid.uniforms); undo.push(() => hid.dispose());
  const mat = (name: string, vertexShader: string, fragmentShader: string, extra: THREE.ShaderMaterialParameters = {}) =>
    new THREE.ShaderMaterial({ name, uniforms: { ...U, uFade: { value: 1 } }, vertexShader, fragmentShader, ...extra });
  const farMat = mat('city-far', S.FAR_VERT, S.facadeFrag(0), { side: THREE.DoubleSide }), nearMat = mat('city-near', S.NEAR_VERT, S.facadeFrag(L.detail));
  const groundMat = mat('city-ground', S.GROUND_VERT, S.groundFrag(quality === 'high'));
  const roadMat = mat('city-road', S.ROAD_VERT, S.ROAD_FRAG), mappedMat = mat('city-streets', S.ROAD_VERT, S.ROAD_FRAG, { defines: { MAPPED: 1 } }), treeMat = mat('city-trees', S.TREE_VERT, S.TREE_FRAG, { side: THREE.DoubleSide });
  const carMat = (axle: [number, number, number], close: boolean) => { const m = mat('city-cars', S.CAR_VERT, S.CAR_FRAG, { side: THREE.DoubleSide, ...(close ? { defines: { NEAR: 1 } } : {}) }); Object.assign(m.uniforms, { uAxle: { value: new THREE.Vector3(...axle) } }); return m; };

  // ---------------------------------------------------------------- ground and far buildings
  const ground = new THREE.Mesh(fan(), groundMat);
  ground.renderOrder = 4; ground.frustumCulled = false; // after everything that hides most of it
  root.add(ground);
  const boxGeo = new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0), idx: number[] = [];
  boxGeo.groups.forEach((g) => { if ([0, 2, 4].includes(g.materialIndex!)) for (let i = g.start; i < g.start + g.count; i++) idx.push(boxGeo.index!.getX(i)); }); // roof and two walls: the shader turns them to the camera
  const far: FarTile[] = [], byKm = new Map<number, Source[]>();
  for (const b of input.buildings) { const k = tileKey(Math.floor(b.x / 1000), Math.floor(b.z / 1000)), l = byKm.get(k); if (l) l.push(b); else byKm.set(k, [b]); }
  // Further and further off (LEVEL.lod, m) only boxes that stand out this much: height, less for slivers of an outline.
  const LOD = [0, 7, 15, 27, 42], out = (b: Source) => b.h * Math.min(1, (4 * b.hx * b.hz) / 90);
  for (const l of byKm.values()) {
    l.sort((a, b) => out(b) - out(a));
    const high = l.reduce((m, b) => Math.max(m, b.h), 0), n = l.length, box = new Float32Array(n * 4), top = new Float32Array(n * 2), wall = new Uint8Array(n * 4), roof = new Uint8Array(n * 4), info = new Uint8Array(n * 4);
    l.forEach((b, i) => {
      const f = finishOf(b), j = jitter(b), e = (c: number) => Math.round(Math.sqrt(c) * 255);
      box.set([b.x, b.z, j.hx, j.hz], i * 4); top.set([j.h, b.facts?.tile ?? tileSlot(tileOf(b.x), tileOf(b.z))], i * 2);
      wall.set([e(f.wall[0]), e(f.wall[1]), e(f.wall[2]), f.layer], i * 4); roof.set([e(f.roof[0]), e(f.roof[1]), e(f.roof[2]), 0], i * 4);
      info.set([f.cat + (f.old ? 8 : 0), Math.min(255, f.storeys), f.seed & 255, f.seed >> 8], i * 4);
    });
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(idx); g.setAttribute('position', boxGeo.attributes.position); g.setAttribute('normal', boxGeo.attributes.normal);
    const add = (name: string, a: Float32Array | Uint8Array, size: number, norm = false) => g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size, norm));
    add('iBox', box, 4); add('iTop', top, 2); add('iWall', wall, 4, true); add('iRoof', roof, 4, true); add('iInfo', info, 4);
    g.instanceCount = n;
    const x = (Math.floor(l[0].x / 1000) + 0.5) * 1000, z = (Math.floor(l[0].z / 1000) + 0.5) * 1000;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, high / 2, z), Math.hypot(760, high / 2) + 60);
    const m = new THREE.Mesh(g, farMat);
    m.matrixAutoUpdate = false; m.renderOrder = 1; // after the near ones, which hide many
    root.add(m); hid.add(m, true);
    far.push({ m, x, z, counts: LOD.map((h) => { const k = l.findIndex((b) => out(b) < h); return k < 0 ? n : k; }) });
  }
  // the sun itself, or the moon
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshBasicMaterial({ map: sunTexture(), blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, ...GLOWING, transparent: true, depthWrite: false, fog: false }));
  disc.renderOrder = 1; disc.frustumCulled = false; root.add(disc);
  // ---------------------------------------------------------------- the hour: light, sky, and what glass and metal mirror
  let pmRT: THREE.WebGLRenderTarget | null = null, redoShade = () => {};
  let now = hour;
  function setHour(h: Hour) {
    now = h; T = skies(HOURS[h], weather); U.uAirTop.value = T.airTop; U.uWet.value = WEATHER[weather].wet; U.uRain.value = WEATHER[weather].rain; sunDir.set(...T.sun);
    U.uSunCol.value.set(...T.sunCol); U.uSkyCol.value.set(...T.skyCol); U.uBounce.value.set(...T.bounce); U.uLamp.value.set(...T.lamp); U.uLights.value = T.lights; U.uHaze.value = T.haze;
    grade.uGain.value.set(...T.gain); grade.uTone.value.set(T.contrast, T.sat); paintSky(); U.uEnv.value = skyRT.texture;
    disc.visible = T.disc.size > 0; disc.scale.setScalar(Math.max(T.disc.size, 0.01)); disc.material.color.setRGB(...T.disc.col);
    // the city itself, seen once from 60 m over 57th Street, sky above; graded when it is mirrored, not here
    const cam = new THREE.CubeCamera(1, 5000, envRT); cam.position.set(-420, 70, 620);
    const hidden = [...scene.children, ...root.children].filter((o) => o.visible && o !== root && o !== ground && !far.some((t) => t.m === o)), back = scene.background; hidden.forEach((o) => { o.visible = false; });
    const drawn = far.map((t) => [t.m.visible, t.m.geometry.instanceCount] as const); far.forEach((t) => { t.m.visible = true; t.m.geometry.instanceCount = t.counts[0]; });
    const real = tilesData.slice(); tilesData.fill(0); tilesTex.needsUpdate = true; scene.background = skyRT.texture;
    grade.uGain.value.set(1, 1, 1); grade.uTone.value.set(1, 1); cam.updateMatrixWorld(); cam.update(renderer, scene); grade.uGain.value.set(...T.gain); grade.uTone.value.set(T.contrast, T.sat);
    tilesData.set(real); tilesTex.needsUpdate = true; scene.background = back; far.forEach((t, i) => { [t.m.visible, t.m.geometry.instanceCount] = drawn[i]; });
    hidden.forEach((o) => { o.visible = true; }); U.uEnv.value = envRT.texture;
    const pm = new THREE.PMREMGenerator(renderer), was = pmRT; pmRT = pm.fromCubemap(envRT.texture as THREE.CubeTexture); pm.dispose(); was?.dispose();
    redoShade();
  }
  setHour(hour);

  // ---------------------------------------------------------------- pools: trees and cars of all near tiles in one mesh per model
  const castMat = (tree: boolean) => mat('city-cast', S.CAST_VERT, S.CAST_FRAG, { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, ...(tree ? { defines: { TREE: 1 } } : {}) });
  const pool = (geo: THREE.BufferGeometry, m: THREE.Material, name: string, extras: { m: THREE.Material; order: number; when?: () => boolean }[], lead = 0) => {
    const g = new THREE.InstancedBufferGeometry();
    if (geo.index) g.setIndex(geo.index);
    for (const [k, a] of Object.entries(geo.attributes)) g.setAttribute(k, a);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; root.add(mesh);
    const more = extras.map(({ m, order, when }) => { // flat things at the same places: shadows, light
      const eg = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2); eg.setIndex(quad.index); eg.setAttribute('position', quad.attributes.position); eg.instanceCount = 0;
      const e = new THREE.Mesh(eg, m); e.frustumCulled = false; e.visible = false; e.renderOrder = order; e.userData.flat = order < 7; root.add(e); return { e, eg, when };
    });
    let room = 0, data = new Float32Array(0);
    return {
      mesh,
      lights() { more.forEach(({ e, eg, when }) => { e.visible = (eg.instanceCount as number) > 0 && (!when || when()); }); },
      /** Refills from the tiles' lists of 4 numbers each (`pick`: which of them, changed in place). */
      fill(lists: Iterable<Float32Array>, total: number, pick?: (v: Float32Array, o: number) => boolean) {
        if ((total + lead) * 4 > room) {
          room = Math.ceil(total * 1.5 + lead) * 4; data = new Float32Array(room);
          g.deleteAttribute(name); g.dispose(); g.setAttribute(name, new THREE.InstancedBufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage));
          more.forEach(({ eg }) => { eg.deleteAttribute(name); eg.dispose(); eg.setAttribute(name, g.getAttribute(name)); });
        }
        for (let i = 0; i < lead; i++) data[i * 4] = 1e7;
        let o = lead * 4;
        for (const a of lists) for (let i = 0; i < a.length && o < room; i += 4) { data[o] = a[i]; data[o + 1] = a[i + 1]; data[o + 2] = a[i + 2]; data[o + 3] = a[i + 3]; if (!pick || pick(data, o)) o += 4; }
        g.instanceCount = o / 4; mesh.visible = o > 0; more.forEach(({ eg }) => { eg.instanceCount = o / 4; }); this.lights();
        const at = g.getAttribute(name) as THREE.InstancedBufferAttribute | undefined;
        if (at) { at.clearUpdateRanges(); at.addUpdateRange(0, o); at.needsUpdate = true; }
      },
      /** The first `lead` places, changed every frame. */
      move(list: Float32Array, n: number) {
        const at = g.getAttribute(name) as THREE.InstancedBufferAttribute | undefined; if (!at) return;
        data.set(list.subarray(0, n * 4)); for (let i = n; i < lead; i++) data[i * 4] = 1e7; at.addUpdateRange(0, lead * 4); at.needsUpdate = true;
      },
    };
  };
  const trees = pool(new THREE.PlaneGeometry(2, 2), treeMat, 'iTree', [{ m: castMat(true), order: 5 }]);
  const lit = () => T.lights > 0.3, glow = (d: string) => mat('city-glow', S.GLOW_VERT, S.GLOW_FRAG, { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: d === 'GLARE' ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor, defines: { [d]: 1 } });
  // Cars: one mesh per model, and one for the shadows and the light in front of all of them. They come when their models are there.
  const carFlat = pool(new THREE.PlaneGeometry(2, 2), castMat(false), 'iCar', [{ m: glow('HEADLAMP'), order: 6, when: lit }], MOVING * 2); carFlat.mesh.renderOrder = 5; carFlat.mesh.userData.flat = true;
  const carFar: Copies[] = [], parkedAll: Float32Array[] = [], carNear: Copies[] = [], stands: Copies[] = []; let standFlat: Copies | null = null;
  const img2 = async (n: string) => createImageBitmap(await (await fetch(base + n)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  Promise.all([loadModels(`${base}things.bin`), img2('cars.webp'), img2('things-a.webp'), img2('things-b.webp'), img2('cars-m.webp'), img2('things-m.webp')]).then(([models, c, a, b, cm, am]) => {
    U.uCarTex.value = stack(c, 7, cm); U.uThingA.value = stack(a, 6, am); U.uThingB.value = stack(b, 6); undo.push(() => [U.uCarTex, U.uThingA, U.uThingB].forEach((u) => u.value?.dispose()));
    for (const m of models) {
      if (m.level === 1) { const k = new Copies(m.geo, carMat(m.axle, false), ['iCar'], CARS_SEEN); carFar.push(k); root.add(k.mesh); }
      else if (m.level === 0) { const k = new Copies(m.geo, carMat(m.axle, true), ['iCar', 'iMove'], 40); carNear.push(k); root.add(k.mesh); }
      else { const k = new Copies(m.geo, mat('city-things', S.THING_VERT, S.THING_FRAG, { side: THREE.DoubleSide }), ['iThing'], 64); stands.push(k); root.add(k.mesh); }
    }
    standFlat = new Copies(new THREE.PlaneGeometry(2, 2), mat('city-cast', S.CAST_VERT, S.CAST_FRAG, { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, defines: { THING: 1 } }), ['iThing'], 200, 5); root.add(standFlat.mesh);
    carX = 1e9;
  }).catch((e) => console.error('cars:', e));
  // ---- the lights of all streets from afar, made when it first gets dark
  /** Lamps along the ways of the parks, about one every 45 m, wherever the map is green. */
  function parkLamps() {
    const out: number[] = [], [x0, z0, sx, sz] = input.rect, d = 45;
    for (let x = x0; x < x0 + sx; x += d) for (let z = z0; z < z0 + sz; z += d) { const px = x + Math.random() * d, pz = z + Math.random() * d, i = Math.floor(((px - x0) / sx) * input.mw), j = Math.floor(((pz - z0) / sz) * input.mh); if (i >= 0 && j >= 0 && i < input.mw && j < input.mh && (input.mask[j * input.mw + i] & 3) === 1) out.push(px, pz); }
    return Float32Array.from(out);
  }
  let night: ReturnType<typeof nightLights> | null = null;
  function nightOn() { const on = lit(); if (on && !night) { night = nightLights({ x: input.nodeX, z: input.nodeZ, edges: input.edges }, U, quality === 'low' ? 100000 : 160000, parkLamps()); night.points.userData.flat = true; root.add(night.points); } if (night) night.points.visible = on; }
  // How far the pavement lifts what stands at (x, z); eased, as one steps up a kerb.
  let lift = 0;
  function step(x: number, z: number, dt: number) {
    let up = 0; const t = near.get(tileKey(tileOf(x), tileOf(z)));
    if (t) for (const w of t.walks) if (x > w.b[0] && x < w.b[1] && z > w.b[2] && z < w.b[3] && inside(x, z, w.r)) { up = WALK_H; break; }
    lift += (up - lift) * Math.min(1, dt * 12); return lift;
  }
  const lamps = pool(lampPost(), mat('city-lamps', S.LAMP_VERT, S.LAMP_FRAG), 'iLamp', [{ m: glow('POOL'), order: 6, when: lit }, { m: glow('GLARE'), order: 7, when: lit }]);

  // ---------------------------------------------------------------- near tiles
  const near = new Map<number, NearTile>(), asked = new Set<number>(), ready: { tx: number; tz: number; mapped: boolean; buildings: BuildingMesh; roads: RoadMesh; trees: Float32Array; cars: Float32Array; lamps: Float32Array; things: Float32Array; skirt: Float32Array; walks: Float32Array[][]; walls: Solid[]; ways: Way[] }[] = [];
  const workers: { w: Worker; jobs: number; ready: boolean }[] = []; undo.push(() => workers.forEach((s) => s.w.terminate()));
  workers.push(...Array.from({ length: Math.min(L.workers, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) }, () => ({ w: new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }), jobs: 0, ready: false })));
  let carX = 1e9, carZ = 1e9, shadeBusy = false, shadeAt: [number, number] | null = null, shadeData: Uint16Array | null = null, poolsStale = false, err = '';
  const parkCells = new Map<number, boolean>();
  const isPark = (tx: number, tz: number) => {
    const k = tileKey(tx, tz); let v = parkCells.get(k);
    if (v === undefined) {
      let n = 0;
      for (let i = 0; i < 16; i++) {
        const x = (tx + ((i % 4) + 0.5) / 4) * TILE, z = (tz + (Math.floor(i / 4) + 0.5) / 4) * TILE, c = Math.floor(((x - input.rect[0]) / input.rect[2]) * input.mw), r = Math.floor(((z - input.rect[1]) / input.rect[3]) * input.mh);
        if (c >= 0 && r >= 0 && c < input.mw && r < input.mh && (input.mask[r * input.mw + c] & 3) === 1) n++;
      }
      parkCells.set(k, (v = n > 3));
    }
    return v;
  };
  const boxes = new Float32Array(input.buildings.length * 5), mapped = input.buildings.findIndex((b) => !b.facts);
  input.buildings.forEach((b, i) => { const o = i * 5; boxes[o] = b.x; boxes[o + 1] = b.z; boxes[o + 2] = b.hx; boxes[o + 3] = b.hz; boxes[o + 4] = b.h; });
  for (const s of workers) {
    // A broken worker is left out; with none left the far boxes stay, which are the whole city already.
    s.w.onerror = (e) => { err = e.message || 'worker failed'; console.error('city worker:', err); s.ready = false; asked.clear(); if (s === workers[0]) shadeBusy = true; };
    s.w.onmessage = ({ data }) => {
      if (data.type === 'ready') { s.ready = true; return; }
      s.jobs--;
      if (data.type === 'shade') {
        if (data.sun[0] !== T.sun[0] || data.sun[1] !== T.sun[1]) { shadeBusy = false; return; } // the hour has changed meanwhile
        shadeData = data.data; shadeAt = [data.cx, data.cz]; shadeBusy = false;
        shade.image.data = data.data; shade.needsUpdate = true;
        const w = L.shade * data.cell; U.uShadeRect.value.set(data.cx - w / 2, data.cz - w / 2, 1 / w, U.uShadeRect.value.w);
      } else if (data.type === 'failed') setTimeout(() => asked.delete(tileKey(data.tx, data.tz)), 5000);
      else ready.push(data);
    };
    s.w.postMessage({ type: 'init', boxes, mapped: mapped < 0 ? input.buildings.length : mapped, url: new URL(base, location.href).href, list: input.tiles, nodeX: input.nodeX, nodeZ: input.nodeZ, edges: input.edges, mask: input.mask, mw: input.mw, mh: input.mh, rect: input.rect });
  }
  const attr = (g: THREE.BufferGeometry, n: string, a: THREE.TypedArray, size: number, norm = false) => {
    const b = new THREE.BufferAttribute(a, size, norm);
    b.onUploadCallback = function (this: THREE.BufferAttribute) { (this as { array: unknown }).array = new (a.constructor as new (n: number) => THREE.TypedArray)(0); }; // kept by the graphics card only
    g.setAttribute(n, b);
  };
  const skirtMat = mat('city-cast', S.CAST_VERT, S.CAST_FRAG, { transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, defines: { SKIRT: 1 } });
  function install(d: (typeof ready)[number]) {
    const k = tileKey(d.tx, d.tz), t: NearTile = { group: [], fade: 0, trees: d.trees, cars: d.cars, lamps: d.lamps, things: d.things, walks: d.walks.map((r) => { const o = r[0], b = [Infinity, -Infinity, Infinity, -Infinity]; for (let i = 0; i < o.length; i += 2) { b[0] = Math.min(b[0], o[i]); b[1] = Math.max(b[1], o[i]); b[2] = Math.min(b[2], o[i + 1]); b[3] = Math.max(b[3], o[i + 1]); } return { r, b }; }), tris: 0, walls: d.walls }, c = new THREE.Vector3((d.tx + 0.5) * TILE, 0, (d.tz + 0.5) * TILE);
    asked.delete(k);
    const add = (g: THREE.BufferGeometry, m: THREE.ShaderMaterial, index: Uint32Array, order: number) => {
      const small = g.attributes.position.count < 65536, ib = new THREE.BufferAttribute(small ? Uint16Array.from(index) : index, 1);
      g.setIndex(ib); t.tris += index.length / 3;
      const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.renderOrder = order;
      mesh.onBeforeRender = () => { if (m.uniforms.uFade.value !== t.fade) { m.uniforms.uFade.value = t.fade; m.uniformsNeedUpdate = true; } };
      mesh.userData.flat = order >= 3; root.add(mesh); t.group.push(mesh);
    };
    const b = d.buildings;
    if (b.index.length) {
      const g = new THREE.BufferGeometry(); let r = 0, h = 0; const p = b.position;
      for (let i = 0; i < p.length; i += 3) { r = Math.max(r, Math.abs(p[i] - c.x), Math.abs(p[i + 2] - c.z)); h = Math.max(h, p[i + 1]); }
      g.boundingSphere = new THREE.Sphere(c.clone().setY(h / 2), Math.hypot(r, r, h / 2));
      attr(g, 'position', b.position, 3); attr(g, 'aN', b.normal, 4, true); attr(g, 'aCol', b.color, 4, true); attr(g, 'aUv', b.uv, 2); attr(g, 'aDims', b.dims, 4); attr(g, 'aCode', b.code, 4);
      add(g, nearMat, b.index, 0); hid.add(t.group[t.group.length - 1], false);
    }
    if (d.roads.index.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.roads.position, 3)); g.computeBoundingSphere();
      attr(g, 'aUv', d.roads.uv, 2); attr(g, 'aWay', d.roads.way, 2);
      add(g, d.mapped ? mappedMat : roadMat, d.roads.index, 3);
    }
    if (d.skirt.length) { // the dark at the foot of the walls
      const n = d.skirt.length / 3, g = new THREE.BufferGeometry(); attr(g, 'position', d.skirt, 3); g.boundingSphere = new THREE.Sphere(c.clone(), TILE); add(g, skirtMat, Uint32Array.from({ length: n }, (_, i) => i), 5);
    }
    near.set(k, t); poolsStale = true; traffic.add(k, d.ways);
  }
  redoShade = () => { shadeAt = null; shadeData = null; U.uShadeRect.value.w = 0; };
  const lead = new THREE.Vector3(), q = new THREE.Matrix4(), order: { tx: number; tz: number; d: number }[] = [];
  const keyXZ = (k: number): [number, number] => [Math.floor(k / 1024) - 512, (k % 1024) - 512];
  let scanT = 0;
  const dist = (tx: number, tz: number, x: number, z: number) => Math.hypot(Math.max(0, Math.abs((tx + 0.5) * TILE - x) - TILE / 2), Math.max(0, Math.abs((tz + 0.5) * TILE - z) - TILE / 2));
  const reach = (tx: number, tz: number) => (isPark(tx, tz) ? L.park : L.near) - TILE * 0.35;

  /** Is a point in the sun (1) or in a building's shadow (0)? */
  function sunAt(p: THREE.Vector3) {
    if (!shadeData || !shadeAt) return 1;
    const n = L.shade, i = Math.floor((p.x - shadeAt[0]) / L.cell + n / 2), j = Math.floor((p.z - shadeAt[1]) / L.cell + n / 2);
    if (i < 0 || j < 0 || i >= n || j >= n) return 1;
    return THREE.MathUtils.clamp((p.y - THREE.DataUtils.fromHalfFloat(shadeData[(j * n + i) * 2])) / 2 + 0.5, 0, 1);
  }

  // ---------------------------------------------------------------- cars under way, and the detail close to the suit
  const traffic = new Traffic(), underAll = new Float32Array(MOVING * 8), guard = new Guard(); let on = false, gate = 0, forest: Awaited<ReturnType<typeof nearTrees>> | null = null, last = 0, lookT = 0, share = 1;
  nearTrees(base, (level, tint, leaf) => { const m = mat('city-tree-near', S.NEARTREE_VERT, S.NEARTREE_FRAG, { side: THREE.DoubleSide }); Object.assign(m.uniforms, { uLevel: { value: level }, uLeafTint: { value: tint }, uLeafKind: { value: leaf } }); return m; })
    .then((f) => { forest = f; root.add(f.root); }).catch((e) => console.error('trees:', e)); // the pictures stay
  const goal = [0, 0], N0 = quality === 'low' ? CLOSEUP.low : CLOSEUP.high_, close: { d: number; t: Float32Array }[] = [];
  function drive(dt: number, x: number, z: number, walker: { x: number; z: number } | null) {
    const R = L.cars + 55; if (dt > 0) for (let left = Math.min(dt, 0.1); left > 1e-4; left -= 1 / 30) traffic.step(Math.min(left, 1 / 30), x, z, R, walker);
    let all = 0; for (const c of traffic.cars) if (all < MOVING * 2 && (c.x - x) ** 2 + (c.z - z) ** 2 < (L.cars + 12) ** 2) { const o = all++ * 4; underAll[o] = c.x; underAll[o + 1] = c.z; underAll[o + 2] = c.h; underAll[o + 3] = c.paint + (c.brake ? 0.5 : 0.3); }
    carFlat.move(underAll, all);
  }
  /** Which cars are in the picture: only those the camera sees go to the graphics card, each in the one shape it is drawn in (in two while one fades into the other). */
  const seen = new Seen();
  function drawCars(camera: THREE.PerspectiveCamera) {
    if (!carFar.length) return; seen.from(camera); const { x, z } = camera.position, near = U.uCarNear.value, in2 = WEATHER[weather].wet > 0.5 ? 0 : Math.max(0, near - 5) ** 2, near2 = (near + 1) ** 2, out2 = (L.cars + 1) ** 2; // (the mirror in wet streets draws the simple shape of all)
    for (const k of carNear) k.begin(); for (const k of carFar) k.begin();
    const put = (kind: number, cx: number, cz: number, h: number, w: number, run: number, steer: number, dip: number) => { const d = (cx - x) ** 2 + (cz - z) ** 2; if (d > out2 || !seen.ball(cx, 0.8, cz, 3.4)) return; if (near > 0 && d < near2) carNear[kind].add(cx, cz, h, w, run, steer, dip); if (d >= in2) carFar[kind].add(cx, cz, h, w); };
    for (const c of traffic.cars) put(c.kind, c.x, c.z, c.h, c.paint + (c.brake ? 0.5 : 0.3), c.run, c.steer, c.dip);
    parkedAll.forEach((a, kind) => { for (let i = 0; i < a.length; i += 4) put(kind, a[i], a[i + 1], a[i + 2], a[i + 3], 0, Math.sin(a[i] * 7) * 0.25, 0); });
    for (const k of carNear) k.end(); for (const k of carFar) k.end();
  }
  let aroundT = 0; const carGoal = [0], stand: Float32Array[] = [];
  /** Detailed cars and the things on the pavement around the camera. */
  function around(real: number, camera: THREE.Camera) {
    const cx = camera.position.x, cz = camera.position.z, go = (v: number, to: number) => (Math.abs(to - v) < 0.05 ? to : v + THREE.MathUtils.clamp(to - v, -45 * real, 28 * real));
    if ((aroundT -= real) <= 0 && standFlat && (on || U.uThings.value > 0)) {
      aroundT = 0.2; stand.length = 0; const R = N0.carReach + 6, S2 = (N0.things + 5) ** 2, d: number[] = [];
      for (const t of near.values()) {
        for (let i = 0; i < t.cars.length; i += 4) { const q = Math.hypot(t.cars[i] - cx, t.cars[i + 1] - cz); if (q < R) d.push(q); }
        for (let i = 0; i < t.things.length; i += 4) if ((t.things[i] - cx) ** 2 + (t.things[i + 1] - cz) ** 2 < S2) stand.push(t.things.subarray(i, i + 4));
        for (let i = 0; i < t.lamps.length; i += 4) if ((t.lamps[i] - cx) ** 2 + (t.lamps[i + 1] - cz) ** 2 < S2) stand.push(Float32Array.of(t.lamps[i], t.lamps[i + 1], t.lamps[i + 2], 5 + t.lamps[i + 3] * 0.98));
      }
      for (const c of traffic.cars) { const q = Math.hypot(c.x - cx, c.z - cz); if (q < R) d.push(q); }
      d.sort((a, b) => a - b); carGoal[0] = radii(d, 0, Math.max(8, Math.round(N0.cars * share)), N0.carReach)[1];
      for (const k of [...stands, standFlat]) k.begin(); for (const s of stand) { stands[Math.floor(s[3]) % 8].add(s[0], s[1], s[2], s[3]); standFlat.add(s[0], s[1], s[2], s[3]); } for (const k of [...stands, standFlat]) k.end();
    }
    U.uCarNear.value = go(U.uCarNear.value, on ? carGoal[0] : 0); U.uThings.value = go(U.uThings.value, on ? N0.things : 0);
    if (!on && U.uThings.value === 0 && standFlat && standFlat.count) for (const k of [...stands, standFlat]) { k.begin(); k.end(); }
  }
  /** The street lamps next to the suit light what is around them; the furthest fades out before another takes its place. */
  let lead2: THREE.Object3D | null = null, lampT = 0; const lampBy: { d: number; x: number; z: number }[] = [];
  function lampsBy(real: number, x: number, z: number) {
    if (T.lights < 0.3) { for (const v of lampAt) v.w = 0; return; }
    if ((lampT -= real) <= 0) { lampT = 0.1; lampBy.length = 0; for (const t of near.values()) for (let i = 0; i < t.lamps.length; i += 4) if (t.lamps[i + 3] > 0.03) { const d = Math.hypot(t.lamps[i] - x, t.lamps[i + 1] - z); if (d < 70) lampBy.push({ d, x: t.lamps[i], z: t.lamps[i + 1] }); } lampBy.sort((a, b) => a.d - b.d); }
    const out = lampBy[lampAt.length] ? lampBy[lampAt.length].d : 70;
    lampAt.forEach((v, i) => { const l = lampBy[i]; if (l) v.set(l.x, 0.1 + 3.33 * LAMP_SCALE, l.z, T.lights * THREE.MathUtils.smoothstep(out - l.d, 0, 9)); else v.w = 0; });
  }
  // ---------------------------------------------------------------- weather
  let rain: Rain | null = null, mirror: Mirror | null = null; undo.push(() => { rain?.dispose(); mirror?.dispose(); });
  function rainOn(dt: number, camera: THREE.PerspectiveCamera, model?: THREE.Object3D | null) {
    const wet = WEATHER[weather]; U.uRainT.value = (U.uRainT.value + dt) % 600;
    if (wet.rain && !rain) { rain = new Rain(U, quality === 'low' ? 8000 : 14000, quality === 'low' ? 900 : 1600); root.add(rain.root); }
    if (rain) { rain.root.visible = wet.rain > 0; if (wet.rain) rain.update(dt, camera, renderer.domElement.height); }
    const on = wet.wet > 0.5 && camera.position.y < 90 && camera.position.y > 0.3 && share > 0.3; U.uMirrorOn.value = on ? 1 : 0; if (!on) return;
    if (!mirror) { mirror = new Mirror(); U.uMirror.value = mirror.rt.texture; U.uMirrorMat.value = mirror.mat; }
    // from below: no ground, no rain, the simple trees, cars and lamps all the way
    const hidden = [...scene.children.filter((o) => o !== root && o !== model && !(o as THREE.Light).isLight), ...root.children.filter((o) => o.userData.flat || o === ground || o === rain?.root || o === forest?.root || o === standFlat?.mesh || carNear.some((k) => k.mesh === o) || stands.some((k) => k.mesh === o))].filter((o) => o.visible);
    const tn = U.uTreeNear.value, x = tn.x, y = tn.y, c = U.uCarNear.value, t = U.uThings.value; hidden.forEach((o) => { o.visible = false; }); tn.set(0, 0); U.uCarNear.value = 0; U.uThings.value = 0; U.uMirrorOn.value = 0;
    mirror.render(renderer, scene, camera, quality === 'low' ? 0.4 : 0.5);
    hidden.forEach((o) => { o.visible = true; }); tn.set(x, y); U.uCarNear.value = c; U.uThings.value = t; U.uMirrorOn.value = 1;
  }
  function closeup(dt: number, real: number, camera: THREE.Camera, speed: number, height: number) {
    on = wanted(on, speed, height); gate = THREE.MathUtils.clamp(gate + (on ? real : -real) * 1.4, 0, 1); U.uClose.value = gate * gate * (3 - 2 * gate);
    if (on && gate === 1) { guard.add(real * 1000); share = Math.min(share, guard.share); } else guard.rest();
    around(real, camera);
    if (!forest) return; const near2 = U.uTreeNear.value, cx = camera.position.x, cz = camera.position.z;
    if ((lookT -= real) <= 0 && (on || near2.y > 0)) {
      lookT = 0.2; close.length = 0; const reach = Math.max(N0.reach, near2.y) + 8;
      for (const t of near.values()) for (let i = 0; i < t.trees.length; i += 4) { const x = t.trees[i] - cx, z = t.trees[i + 1] - cz; if (Math.abs(x) < reach && Math.abs(z) < reach) { const d = Math.hypot(x, z); if (d < reach) close.push({ d, t: t.trees.subarray(i, i + 4) }); } }
      close.sort((a, b) => a.d - b.d); const r = radii(close.map((c) => c.d), Math.round(N0.a * share), Math.round(N0.b * share), N0.reach); goal[0] = on ? r[0] : 0; goal[1] = on ? r[1] : 0;
      const a = Math.max(near2.x, goal[0]) + 4, b0 = Math.min(near2.x, goal[0]) - 9, b = Math.max(near2.y, goal[1]) + 4;
      forest.fill(0, near2.x || goal[0] ? close.filter((c) => c.d < a).map((c) => c.t) : []); forest.fill(1, near2.y || goal[1] ? close.filter((c) => c.d > b0 && c.d < b).map((c) => c.t) : []);
    }
    const ease = (v: number, to: number) => (Math.abs(to - v) < 0.05 ? to : v + THREE.MathUtils.clamp(to - v, -45 * real, 28 * real)); near2.set(ease(near2.x, goal[0]), ease(near2.y, goal[1]));
    if (!on && near2.y === 0 && forest.tris() > 0) { forest.fill(0, []); forest.fill(1, []); }
  }

  function update(dt: number, camera: THREE.PerspectiveCamera, suit: { pos: THREE.Vector3; vel: THREE.Vector3 }, above: number, model?: THREE.Object3D | null) {
    U.uTime.value += dt; const now = performance.now(), real = Math.min((now - last) / 1000, 0.5); last = now;
    if (L.cars > 0) drive(dt, camera.position.x, camera.position.z, suit.pos.y < 3.5 ? suit.pos : null);
    if (night?.points.visible) night.high(renderer.domElement.height); lampsBy(real, suit.pos.x, suit.pos.z); lead2 = model ?? null; closeup(dt, real, camera, suit.vel.length(), suit.pos.y);
    square?.update(dt, camera.position);
    disc.position.copy(camera.position).addScaledVector(sunDir, 5400); disc.quaternion.copy(camera.quaternion);
    const cx = camera.position.x, cz = camera.position.z, cy = Math.max(0, camera.position.y - 150);
    for (const t of far) {
      const d = Math.hypot(Math.max(0, Math.abs(t.x - cx) - 500), Math.max(0, Math.abs(t.z - cz) - 500)), i = L.lod.findIndex((r) => d < r + cy * 0.5), n = t.counts[i < 0 ? 4 : i];
      t.m.visible = d < L.far && n > 0; t.m.geometry.instanceCount = n;
    }
    // ---- streaming
    lead.copy(suit.pos).addScaledVector(suit.vel, 1.4);
    if (ready.length) install(ready.shift()!); // one a frame
    else if (poolsStale) {
      poolsStale = false;
      let n = 0; for (const t of near.values()) n += t.trees.length / 4;
      trees.fill(treesOf(), n); carX = 1e9;
      n = 0; for (const t of near.values()) n += t.lamps.length / 4;
      lamps.fill(lampsOf(), n);
    } else if (Math.hypot(carX - lead.x, carZ - lead.z) > 60) {
      carX = lead.x; carZ = lead.z;
      const R = (L.cars + 80) ** 2; let m = 0;
      for (const t of near.values()) for (let i = 0; i < t.cars.length; i += 4) if ((t.cars[i] - carX) ** 2 + (t.cars[i + 1] - carZ) ** 2 < R) m++;
      carFlat.fill(carsOf(), m, (v, o) => { v[o + 3] %= 16; return (v[o] - carX) ** 2 + (v[o + 1] - carZ) ** 2 < R; });
const by: number[][] = Array.from({ length: MODELS }, () => []); for (const a of carsOf()) for (let i = 0; i < a.length; i += 4) if ((a[i] - carX) ** 2 + (a[i + 1] - carZ) ** 2 < R) by[Math.floor(a[i + 3] / 16)]?.push(a[i], a[i + 1], a[i + 2], a[i + 3] % 16);
      by.forEach((l, i) => { parkedAll[i] = Float32Array.from(l); });
    }
    if ((scanT -= dt) <= 0) {
      scanT = 0.1; order.length = 0;
      const R = Math.max(L.near, L.park), t0 = tileOf(lead.x - R), t1 = tileOf(lead.x + R), u0 = tileOf(lead.z - R), u1 = tileOf(lead.z + R);
      for (let tx = t0; tx <= t1; tx++) for (let tz = u0; tz <= u1; tz++) {
        const d = Math.min(dist(tx, tz, lead.x, lead.z), dist(tx, tz, suit.pos.x, suit.pos.z)), k = tileKey(tx, tz);
        if (d < reach(tx, tz) && !near.has(k) && !asked.has(k) && Math.abs(tx) < 62 && Math.abs(tz) < 62) order.push({ tx, tz, d });
      }
      for (const [k, t] of near) {
        const [tx, tz] = keyXZ(k);
        if (Math.min(dist(tx, tz, lead.x, lead.z), dist(tx, tz, suit.pos.x, suit.pos.z)) > reach(tx, tz) + 200) {
          for (const m of t.group) { root.remove(m); hid.remove(m); (m.geometry as THREE.BufferGeometry).dispose(); }
          near.delete(k); traffic.remove(k); tilesData[tileSlot(tx, tz)] = 0; tilesTex.needsUpdate = true; poolsStale = true;
        }
      }
      order.sort((a, b) => a.d - b.d);
    }
    if (!shadeBusy && workers[0].ready && (!shadeAt || Math.hypot(shadeAt[0] - lead.x, shadeAt[1] - lead.z) > L.shade * L.cell * 0.14)) {
      shadeBusy = true; workers[0].jobs++;
      workers[0].w.postMessage({ type: 'shade', cx: Math.round(lead.x / L.cell) * L.cell, cz: Math.round(lead.z / L.cell) * L.cell, cell: L.cell, n: L.shade, sun: T.sun });
    }
    for (const s of workers) while (s.ready && s.jobs < 2 && order.length && ready.length < 4) {
      const o = order.shift()!; asked.add(tileKey(o.tx, o.tz)); s.jobs++;
      s.w.postMessage({ type: 'tile', tx: o.tx, tz: o.tz, cars: L.cars > 0, rich: quality === 'high' });
    }
    // ---- fades
    for (const [k, t] of near) if (t.fade < 1) {
      t.fade = Math.min(1, t.fade + dt / 0.5 + 0.004);
      const [tx, tz] = keyXZ(k); tilesData[tileSlot(tx, tz)] = Math.round(t.fade * 255); tilesTex.needsUpdate = true;
    }
    if (shadeAt) U.uShadeRect.value.w = Math.min(1, U.uShadeRect.value.w + dt * 1.5);
    // ---- the suit's own shadow, near the ground or a roof
    const s = THREE.MathUtils.clamp(1.4 - above / 40, 0, 1) * 0.92;
    U.uSuit.value.set(suit.pos.x, suit.pos.y - 0.7, suit.pos.z, s);
    if (s > 0) {
      suitCam.position.set(suit.pos.x, suit.pos.y - 0.6, suit.pos.z).addScaledVector(sunDir, 15); suitCam.up.set(0, 1, 0); suitCam.lookAt(suit.pos.x, suit.pos.y - 0.6, suit.pos.z); suitCam.updateMatrixWorld();
      if (model) {
        const old = renderer.getRenderTarget(), a = renderer.getClearAlpha(); renderer.getClearColor(clear);
        renderer.setRenderTarget(suitRT); renderer.setClearColor(0, 0); renderer.clear();
        const swaps: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
        model.traverseVisible((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) { swaps.push([o as THREE.Mesh, (o as THREE.Mesh).material]); (o as THREE.Mesh).material = flat; } });
        const auto = renderer.autoClear; renderer.autoClear = false; // the suit is several meshes: one must not wipe out the last
        for (const [m] of swaps) renderer.render(m, suitCam);
        renderer.autoClear = auto;
        for (const [m, o] of swaps) m.material = o;
        renderer.setRenderTarget(old); renderer.setClearColor(clear, a);
      }
      U.uSuitMat.value.copy(q.multiplyMatrices(suitCam.projectionMatrix, suitCam.matrixWorldInverse));
    }
  }
  const whole = new Set<THREE.Mesh>(), clear = new THREE.Color(), flat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  function* treesOf() { for (const t of near.values()) yield t.trees; }
  function* lampsOf() { for (const t of near.values()) yield t.lamps; }
  function* carsOf() { for (const t of near.values()) yield t.cars; }
  undo.push(() => { [tilesTex, shade, surf, facades.a, facades.b, treeTex, treeNTex, treeNearTex, groundA, groundB, paveA, paveB, maskRT, skyRT, envRT, suitRT].forEach((t) => t?.dispose()); flat.dispose(); pmRT?.dispose(); });
  /** Last resort before the old look: a short reach, few trees and cars, little detail close by. */
  function lite() {
    Object.assign(L, { near: 190, park: 260, far: 2600, trees: 260, cars: 60, lod: [0, 250, 600, 1200] });
    nearMat.fragmentShader = S.facadeFrag(1); nearMat.needsUpdate = true; // no rooms behind the windows
    U.uTreeFar.value.set(L.trees * 0.8, L.trees); U.uCarFar.value = L.cars; carX = 1e9; share = Math.min(share, 0.25);
  }
  let square: Square | null = null, gone = false; undo.push(() => { gone = true; square?.dispose(); });
  createSquare(base, quality === 'low', mat, Math.min(quality === 'high' ? 8 : 4, renderer.capabilities.getMaxAnisotropy())).then((s) => { if (gone) { s.dispose(); return; } square = s; root.add(s.root); }).catch((e) => console.error('square:', e));
  nightOn();
  return {
    /** Times Square: the ball of the mission. */
    get square() { return square; },
    /** Where the soles of the suit are, for the dark under them. */
    feet, lampAt,
    /** Last thing before the picture is drawn: rain, and the street mirrored in the wet ground. */
    weather(dt: number, camera: THREE.PerspectiveCamera) { drawCars(camera); rainOn(dt, camera, lead2); },
    /** Around the drawing of the picture: what is behind walls is left out. */
    look(camera: THREE.PerspectiveCamera) { whole.clear(); for (const t of near.values()) if (t.fade >= 1) whole.add(t.group[0]); hid.look(renderer, camera, (m) => m.renderOrder === 1 || whole.has(m)); }, looked() { hid.done(); },
    setWeather(w: Weather) { weather = w; setHour(now); nightOn(); trees.lights(); lamps.lights(); carFlat.lights(); },
    get foggy() { return weather === 'fog'; }, get wet() { return WEATHER[weather].wet; },
    /** How bright the sun and the shade are now, for the eye. */
    get expose() { return T.expose; },
    get bright() { return [(T.sunCol[0] * 0.21 + T.sunCol[1] * 0.72 + T.sunCol[2] * 0.07) * Math.max(T.sun[1], 0.3), (T.skyCol[0] * 0.21 + T.skyCol[1] * 0.72 + T.skyCol[2] * 0.07) * 0.8 + T.lamp[1]] as const; },
    lite, update, sunAt, background: skyRT.texture as THREE.Texture, horizon, sunDir,
    get environment() { return pmRT!.texture; }, get suit() { return T.suit; },
    step,
    setHour(h: Hour) { setHour(h); nightOn(); trees.lights(); lamps.lights(); carFlat.lights(); },
    parkedNear: (x: number, z: number) => [...carsOf()].flatMap((a) => Array.from({ length: a.length / 4 }, (_, i) => [...a.subarray(i * 4, i * 4 + 4)])).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z)).slice(0, 5),
    /** For tests and the tuning panel. */
    stats: () => ({ cars: carFar.map((k) => k.count), far: far.reduce((a, t) => a + (t.m.visible ? t.m.geometry.instanceCount * 6 : 0), 0), farMeshes: far.filter((t) => t.m.visible).length, near: near.size, moving: traffic.cars.length, close: gate, share, closeTris: forest?.tris() ?? 0, treeR: U.uTreeNear.value.toArray(), carNear: carNear.map((k) => k.count), carR: U.uCarNear.value, things: stands.map((k) => k.count), asked: asked.size, queued: ready.length, tris: [...near.values()].reduce((a, t) => a + t.tris, 0), trees: trees.mesh.geometry.instanceCount, error: err }),
    /** Is the tile at (x, z) drawn in detail? (tests) */
    has: (x: number, z: number) => near.has(tileKey(tileOf(x), tileOf(z))),
    uniforms: U,
    /** Is the tile with this slot (Facts.tile) drawn from its outlines? */
    drawn: (slot: number) => tilesData[slot] > 0,
    /** Outlines within r of (x, z), for the camera. */
    walls(x: number, z: number, r: number, out: Solid[]) {
      for (let i = tileOf(x) - 1; i <= tileOf(x) + 1; i++) for (let j = tileOf(z) - 1; j <= tileOf(z) + 1; j++) {
        const t = near.get(tileKey(i, j)); if (!t || !t.fade) continue;
        for (const w of t.walls) if (w.x0 < x + r && w.x1 > x - r && w.z0 < z + r && w.z1 > z - r) out.push(w);
      }
    },
  };
}

/** Ground around the camera: rings that grow with the distance, so that their depth can be worked out per vertex. */
function fan() {
  const N = 48, pos = [0, 0, 0], idx: number[] = [];
  let r = 0.5, k = 0;
  for (; r < 30000; r *= 1.16, k++) for (let i = 0; i < N; i++) {
    const a = ((i + (k % 2) / 2) / N) * Math.PI * 2, c = 1 + k * N + i, d = 1 + k * N + ((i + 1) % N), e = c - N, f = d - N;
    pos.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    if (!k) idx.push(0, c, d); else if (k % 2) idx.push(e, c, f, f, c, d); else idx.push(e, c, d, e, d, f);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

// ---------------------------------------------------------------- small textures
function radial(stops: [number, string][], n = 128, sy = 1) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!, r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  stops.forEach(([a, s]) => r.addColorStop(a, s)); g.translate(0, (n / 2) * (1 - sy)); g.scale(1, sy); g.fillStyle = r; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c); return t;
}
const sunTexture = () => radial([[0, 'rgba(255,255,255,1)'], [0.045, 'rgba(255,255,255,1)'], [0.075, 'rgba(255,240,220,.45)'], [0.25, 'rgba(255,220,180,.13)'], [0.6, 'rgba(255,200,150,.035)'], [1, 'rgba(255,190,140,0)']], 256);

// ---------------------------------------------------------------- colours of the cars
const PAINT = [0xc9c9c5, 0xc9c9c5, 0x141518, 0x141518, 0x9a9da1, 0x9a9da1, 0x63686e, 0x1f3a6e, 0x7c1a1a, 0xb0a27c, 0xe0a010];
/** A lamp post from further off, at the size of the model (3.87 m): foot, post, crossbar, lantern, cap. */
function lampPost() {
  const rod = (r0: number, r1: number, y0: number, y1: number, n = 6) => new THREE.CylinderGeometry(r1, r0, y1 - y0, n, 1, true).translate(0, (y0 + y1) / 2, 0);
  return mergeGeometries([rod(0.13, 0.09, 0, 0.75), rod(0.05, 0.04, 0.75, 3.12), new THREE.BoxGeometry(0.68, 0.03, 0.03).translate(0, 2.72, 0), rod(0.09, 0.19, 3.13, 3.5, 4), rod(0.23, 0.05, 3.52, 3.68, 4), rod(0.05, 0.02, 3.68, 3.87, 5)].map((g) => { g.deleteAttribute('uv'); return g; }));
}
