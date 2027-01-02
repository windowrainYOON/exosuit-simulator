// The colours of the suit: one main colour, one accent, chosen by the player. Which plate wears which is fixed here (PLACE, the user's choice).
// public/models/suit-parts.bin.gz (modeling/paint/): two bytes per vertex of the body, the number of its plate (place in PLATES + 1, 0 = what
// lies between the plates: stays dark grey) and how bright that plate usually is in the baked picture (square root).
// The baked picture keeps its grooves, dirt and scratches: only its tone is replaced.
import * as THREE from 'three';
import { OPEN_GLSL } from './check';
import { LIGHT, REACH, W } from './reactors';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

export const PLATES = ['helm', 'helmback', 'ear', 'crest', 'neck', 'collar', 'chest', 'pec', 'pecin', 'chestside', 'rib', 'belly', 'backup', 'backlow', 'spine', 'shoulder', 'shoulderpl', 'upper', 'upperfront', 'upperside', 'elbow',
  'fore', 'foretop', 'forepl', 'hand', 'pelvis', 'hip', 'butt', 'thigh', 'thighfront', 'thighside', 'thighback', 'knee', 'shin', 'shinfront', 'calf', 'instep', 'toe', 'heel', 'disc'] as const;
type Plate = (typeof PLATES)[number];
const ACCENT: Plate[] = ['helm', 'backup', 'backlow', 'upper', 'thigh', 'thighfront'], GREY: Plate[] = ['disc'];
/** 0 as it is (dark grey), 1 the main colour, 2 the accent. */
export const PLACE = Object.fromEntries(PLATES.map((p) => [p, ACCENT.includes(p) ? 2 : GREY.includes(p) ? 0 : 1])) as Record<Plate, 0 | 1 | 2>;
export type Which = 'main' | 'accent';
export const FIRST: Record<Which, string> = { main: '#a3141c', accent: '#a9afb4' };
export const isColour = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

const f = (v: number) => v.toFixed(4), U = { uMain: { value: new THREE.Color(FIRST.main) }, uAccent: { value: new THREE.Color(FIRST.accent) }, uPolish: { value: new THREE.Vector2(0, 0) } };
export function setPaint(w: Which, c: string) { U[w === 'main' ? 'uMain' : 'uAccent'].value.set(c); }
/** The surface: matt paint, or polished: a soft mirror of the city (scene.environment), not a chrome one (the user's wish). */
export function setPolish(w: Which, on: boolean) { U.uPolish.value[w === 'main' ? 'x' : 'y'] = on ? 1 : 0; }

/** Two bytes per vertex -> per vertex: colour (0..2), usual brightness, 1 on the helmet. */
export function plateData(b: Uint8Array) {
  const n = b.length / 2, out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { const p = PLATES[b[i * 2] - 1]; if (!p) continue; out[i * 4] = PLACE[p]; out[i * 4 + 1] = b[i * 2 + 1]; out[i * 4 + 2] = p === 'helm' ? 1 : 0; }
  return out;
}
export async function loadPlates(file = 'suit-parts') {
  const r = await fetch(`${import.meta.env.BASE_URL}models/${file}.bin.gz`); if (!r.ok) throw new Error(`suit-parts: ${r.status}`);
  let b: Uint8Array = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = gunzipSync(b); // (a server may have unpacked it already)
  return b;
}
/** The wear of the paint (modeling/v7/bake.py), on its own unwrapping (uv1): R bare metal at the edges, primer, scratches; G dirt and soot; B dust. */
export async function loadWear(file: string) {
  const t = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}models/${file}`); t.flipY = false; t.anisotropy = 4; return t;
}
const NOISE = `float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); vec4 h = vec4(0.0, 1.0, 57.0, 58.0) + dot(i, vec3(1.0, 57.0, 113.0)); vec4 a = fract(sin(h) * 43758.547), b = fract(sin(h + 113.0) * 43758.547); a = mix(a, b, f.z); a.xy = mix(a.xz, a.yw, f.x); return mix(a.x, a.y, f.y); }`;
/** The machinery under the plates (modeling/v7/works.py): frames, pierced sheets, wires, bolts; one tile laid round the body from where each point lies. */
export type Works = { uWorks: { value: THREE.Texture }; uWorksN: { value: THREE.Texture }; uWorksM: { value: THREE.Texture } };
export async function loadWorks(tag = ''): Promise<Works> {
  const [a, n, m] = await Promise.all(['works', 'works-n', 'works-m'].map((f) => new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}models/${f}${tag}.webp`)));
  for (const t of [a, n, m]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 4; } a.colorSpace = THREE.SRGBColorSpace; return { uWorks: { value: a }, uWorksN: { value: n }, uWorksM: { value: m } };
}
/** m of the tile; how deep it reaches. */
const TILE = 0.17, DEPTH = 0.0095;
/** deep: looked into at an angle the near parts cover the far ones (for the check, where the plates stand open before the camera). */
const WORKS = (deep: boolean) => `uniform sampler2D uWorks, uWorksN, uWorksM; varying vec3 vRestN; vec3 wCol, wOrm, wNor; 
void works(vec3 p, vec3 n, vec3 nv, vec3 vp) {
  vec3 a = abs(n); vec2 uv = a.x > a.z ? vec2(p.z * sign(n.x) * -1.0, -p.y) : vec2(p.x * sign(n.z), -p.y); if (a.y > 0.85) uv = vec2(p.x, p.z); uv /= ${TILE.toFixed(3)};
  vec2 f0 = (a.x > a.z ? vec2(p.z, p.y) : vec2(p.x, p.y)) / ${TILE.toFixed(3)}; vec2 dx = dFdx(f0), dy = dFdy(f0);
  vec3 sx = dFdx(vp), sy = dFdy(vp), cx = cross(sy, nv), cy = cross(nv, sx); vec2 ux = dFdx(uv), uy = dFdy(uv); if (dot(ux - dx, ux - dx) > 0.01 && dot(ux + dx, ux + dx) > 0.01) { ux = dx; uy = dy; }
  vec3 T = cx * ux.x + cy * uy.x, B = cx * ux.y + cy * uy.y; float k = max(dot(T, T), dot(B, B)); k = k > 0.0 ? inversesqrt(k) : 0.0; T *= k; B *= k;
  ${deep ? `{ vec3 e = normalize(vp); vec2 st = vec2(dot(e, T), dot(e, B)) / max(0.28, -dot(e, nv)) * ${(DEPTH / TILE).toFixed(4)} / 14.0; float d = 0.0; for (int i = 0; i < 14; i++) { if (1.0 - textureGrad(uWorksN, uv, dx, dy).b <= d) break; uv += st; d += 1.0 / 14.0; } }` : ''}
  wCol = textureGrad(uWorks, uv, dx, dy).rgb; wOrm = textureGrad(uWorksM, uv, dx, dy).rgb; vec3 q = textureGrad(uWorksN, uv, dx, dy).rgb; vec2 b = q.rg * 2.0 - 1.0; wNor = normalize(T * b.x - B * b.y + nv * sqrt(max(0.0, 1.0 - dot(b, b))));
}`;
/** Oil, grime and rubbed spots on what lies between the plates: without a picture, from where it is. works: the dark part of it shows the machinery. */
export function ageMetal(m: THREE.MeshStandardMaterial, cloth: boolean, works: Works | null = null, deep = false) {
  const w = !cloth && works;
  m.onBeforeCompile = (s) => {
    if (w) Object.assign(s.uniforms, w);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest, vRestN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest; float gGrime = 0.0, gRub = 0.0; bool gWorks = false; ${NOISE}\n${w ? WORKS(deep) : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n{ float a = n3(vRest * 31.0), b = n3(vRest * vec3(190.0, 60.0, 190.0)), c = n3(vRest * 520.0); gGrime = smoothstep(0.38, 0.78, a * 0.6 + b * 0.4); gRub = smoothstep(0.58, 0.8, b * 0.55 + c * 0.45) * (1.0 - gGrime); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.37, 0.31), gGrime * 0.85) * (1.0 + ${cloth ? '0.5' : '0.9'} * gRub);
      ${w ? 'gWorks = vMapUv.x > 0.375 && vMapUv.x < 0.5; if (gWorks && vRest.y > 1.535) { gWorks = false; diffuseColor.rgb = vec3(0.012); gGrime = gRub = 0.0; } if (gWorks) { works(vRest, normalize(vRestN), normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), -vViewPosition); diffuseColor.rgb = wCol * mix(1.0, 0.6, gGrime) * WW; }'.replace('WW', deep ? '1.15' : '0.55') : ''} }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${w ? 'if (gWorks) roughnessFactor = wOrm.g; else' : ''} roughnessFactor = clamp(roughnessFactor + 0.3 * gGrime - 0.14 * gRub, 0.12, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${w ? 'if (gWorks) metalnessFactor = wOrm.b;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${w ? 'if (gWorks) normal = wNor;' : ''}`);
  };
  m.customProgramCacheKey = () => `suit-age-${cloth}-${!!w}-${deep}`; m.needsUpdate = true;
}
export function paintSuit(mesh: THREE.Mesh, b: Uint8Array, wear: THREE.Texture | null = null, works: Works | null = null) {
  if (b.length !== mesh.geometry.attributes.position.count * 2) throw new Error('suit-parts: made for another model');
  mesh.geometry.setAttribute('aPlate', new THREE.BufferAttribute(plateData(b), 4));
  const m = mesh.material as THREE.MeshStandardMaterial, was = m.onBeforeCompile, uWear = { value: wear }, worn = !!wear && !!mesh.geometry.getAttribute('uv1');
  m.onBeforeCompile = (s, r2) => {
    was.call(m, s, r2); Object.assign(s.uniforms, U, LIGHT, { uWear }, works ?? {});
    const put = (at: string, code: string, src: 'vertexShader' | 'fragmentShader') => { s[src] = s[src].replace(`#include <${at}>`, `#include <${at}>\n${code}`); };
    put('common', 'attribute vec4 aLift; uniform float uCheck; attribute vec4 aPlate, aSlot, aSlot2; varying vec4 vPlate, vSlot, vSlot2; varying vec3 vRest;\n' + (works ? 'varying vec3 vRestN;\n' : '') + (worn ? 'attribute vec2 uv1; varying vec2 vWear;\n' : '') + OPEN_GLSL, 'vertexShader'); put('begin_vertex', (works ? 'vRestN = normal; ' : '') + (worn ? 'vWear = uv1; ' : '') + 'vPlate = aPlate; vSlot = aSlot; vSlot2 = aSlot2; vRest = position; if (uCheck > 0.0 && dot(aLift.xyz, aLift.xyz) > 0.0) transformed += aLift.xyz * plateOpen(uCheck, aLift.w);', 'vertexShader');
    put('common', `varying vec4 vPlate, vSlot, vSlot2; bool open(vec4 s) { return abs(s.z) < ${f(REACH)} && max(abs(s.y) - ${f(W)}, abs(s.x) + abs(s.y) - s.w) < 0.0; }
      varying vec3 vRest; uniform vec3 uMain, uAccent; uniform vec2 uPolish; uniform vec3 uReactor; uniform float uPower; float gPaint = 0.0, gPolish = 0.0, gBare = 0.0, gHurt = 0.0, gDirt = 0.0, gDust = 0.0; bool gInner = false; ${works ? WORKS(false) : ''} ${worn ? 'uniform sampler2D uWear; varying vec2 vWear;' : ''}`, 'fragmentShader');
    // the plates are open along their joints over a reactor (reactors.ts): gone within the slot
    put('map_fragment', `if (open(vSlot) || open(vSlot2)) discard;
    {
      float which = vPlate.x, usual = vPlate.y / 255.0; usual *= usual;
      if (which > 0.5) {
        float k = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(usual, 0.004), chip = smoothstep(2.6, 4.2, k); // chipped down to the metal: stays metal
        gPaint = 1.0 - chip; gPolish = gPaint * (which > 1.5 ? uPolish.y : uPolish.x); vec3 paint = which > 1.5 ? uAccent : uMain;
        // polished: part of the colour goes into the mirror image, so lighter; less of the dirt
        diffuseColor.rgb = mix(mix(paint * clamp(0.22 + 0.78 * k, 0.12, 1.25), min(paint * 1.5 + 0.02, 1.0) * clamp(0.4 + 0.6 * k, 0.2, 1.1), gPolish), diffuseColor.rgb, chip);
      } else if (usual < 0.001) { ${works ? 'gInner = true; works(vRest, normalize(vRestN), normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), -vViewPosition); diffuseColor.rgb = wCol * 0.8;' : 'diffuseColor.rgb *= 0.16;'} } // the inner face of a plate: bare dark metal, in the check with its fittings
      ${worn ? `if (usual > 0.001) { // worn: down to the primer, then to the metal; dirt in the joints and below them, dust on feet and shins
        vec3 w = texture2D(uWear, vWear).rgb; gBare = smoothstep(0.55, 0.74, w.r); gHurt = smoothstep(0.14, 0.38, w.r) * (1.0 - gBare); gDirt = w.g; gDust = w.b;
        vec3 under = mix(vec3(0.13, 0.125, 0.12), diffuseColor.rgb * 0.45, 0.35); diffuseColor.rgb = mix(mix(diffuseColor.rgb, under, gHurt * 0.8), vec3(0.40, 0.385, 0.365), gBare);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.25, 0.215, 0.18), gDirt * 0.82); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.078, 0.055), gDust * 0.6); gPolish *= (1.0 - gBare) * (1.0 - 0.75 * gDirt) * (1.0 - 0.6 * gDust);
      }` : ''}
    }`, 'fragmentShader');
    // the shine of the small reactors on the plate around them (reactors.ts writes it)
    put('emissivemap_fragment', 'totalEmissiveRadiance += uReactor * uPower * (vPlate.w / 255.0) * (0.16 + 1.8 * diffuseColor.rgb);', 'fragmentShader');
    put('roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor * 0.62, 0.2, 0.7), gPaint); roughnessFactor = mix(roughnessFactor, 0.09 + 0.12 * roughnessFactor, gPolish); roughnessFactor = clamp(mix(roughnessFactor, 0.38, gBare) + 0.22 * gHurt + 0.34 * gDirt + 0.25 * gDust, 0.06, 1.0); if (gInner) roughnessFactor = ROUGH;'.replace('ROUGH', works ? 'wOrm.g' : '0.6'), 'fragmentShader');
    put('metalnessmap_fragment', 'metalnessFactor = mix(metalnessFactor, mix(0.35, 0.97, gPolish), gPaint); metalnessFactor = mix(metalnessFactor, 1.0, gBare) * (1.0 - 0.5 * gDirt) * (1.0 - 0.7 * gDust) * (1.0 - 0.6 * gHurt); if (gInner) metalnessFactor = METAL;'.replace('METAL', works ? 'wOrm.b' : '0.8'), 'fragmentShader');
    put('normal_fragment_maps', `normal = normalize(mix(normal, nonPerturbedNormal, 0.7 * gPolish));
    { float h = -0.00045 * (gBare + 0.6 * gHurt); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float k = dot(sx, a) * faceDirection; normal = normalize(abs(k) * normal - sign(k) * (dFdx(h) * a + dFdy(h) * b) + 1e-12 * normal); } ${works ? 'if (gInner) normal = wNor;' : ''}`, 'fragmentShader'); // calmer dents: else the mirror image breaks up into sparkle
  };
  m.customProgramCacheKey = () => `suit-paint${worn}${!!works}`; m.needsUpdate = true;
}

// ---- colours as a wheel gives them: hue 0..1, strength 0..1 (middle = white), brightness 0..1
export type HSV = [h: number, s: number, v: number];
export function hsvToHex([h, s, v]: HSV): string {
  const c = (n: number) => { const k = (n + h * 6) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${c(5)}${c(3)}${c(1)}`;
}
export function hexToHsv(x: string): HSV {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  return [d === 0 ? 0 : (((v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) / 6) % 1 + 1) % 1, v === 0 ? 0 : d / v, v];
}
