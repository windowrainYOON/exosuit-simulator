// The colours of the suit: one main colour, one accent, chosen by the player. Which plate wears which is fixed here (PLACE, the user's choice).
// public/models/suit-parts.bin.gz (modeling/paint/): two bytes per vertex of the body, the number of its plate (place in PLATES + 1, 0 = what
// lies between the plates: stays dark grey) and how bright that plate usually is in the baked picture (square root).
// The baked picture keeps its grooves, dirt and scratches: only its tone is replaced.
import * as THREE from 'three';
import { LIGHT, REACH, W } from './reactors';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';

export const PLATES = ['helm', 'helmback', 'ear', 'crest', 'neck', 'collar', 'chest', 'pec', 'pecin', 'chestside', 'rib', 'belly', 'backup', 'backlow', 'spine', 'shoulder', 'shoulderpl', 'upper', 'upperfront', 'upperside', 'elbow',
  'fore', 'foretop', 'forepl', 'hand', 'pelvis', 'hip', 'butt', 'thigh', 'thighfront', 'thighside', 'thighback', 'knee', 'shin', 'shinfront', 'calf', 'instep', 'toe', 'heel', 'disc'] as const;
type Plate = (typeof PLATES)[number];
/** So many plates can be lifted (uLift in reactors.ts, four to a vector). */
export const LIFTS = 96;
const ACCENT: Plate[] = ['helm', 'backup', 'backlow', 'upper', 'thigh', 'thighfront'], GREY: Plate[] = ['disc'];
/** 0 as it is (dark grey), 1 the main colour, 2 the accent. */
export const PLACE = Object.fromEntries(PLATES.map((p) => [p, ACCENT.includes(p) ? 2 : GREY.includes(p) ? 0 : 1])) as Record<Plate, 0 | 1 | 2>;
export type Which = 'main' | 'accent';
export const FIRST: Record<Which, string> = { main: '#a3141c', accent: '#a9afb4' };
export const isColour = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

/** The helmet is one piece: its front ends here, seen from the side [height, depth, m, rest pose], along the vent and the ear down to the jaw. */
const EDGE = [[1.83, 0.03], [1.795, 0.05], [1.762, 0.09], [1.705, 0.112], [1.686, 0.085], [1.655, 0.078], [1.62, 0.066], [1.5, 0.06]];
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
export async function loadPlates() {
  const r = await fetch(`${import.meta.env.BASE_URL}models/suit-parts.bin.gz`); if (!r.ok) throw new Error(`suit-parts: ${r.status}`);
  let b: Uint8Array = new Uint8Array(await r.arrayBuffer()); if (b[0] === 31 && b[1] === 139) b = gunzipSync(b); // (a server may have unpacked it already)
  return b;
}
export function paintSuit(mesh: THREE.Mesh, b: Uint8Array) {
  if (b.length !== mesh.geometry.attributes.position.count * 2) throw new Error('suit-parts: made for another model');
  mesh.geometry.setAttribute('aPlate', new THREE.BufferAttribute(plateData(b), 4));
  const m = mesh.material as THREE.MeshStandardMaterial, was = m.onBeforeCompile;
  m.onBeforeCompile = (s, r2) => {
    was.call(m, s, r2); Object.assign(s.uniforms, U, LIGHT);
    const put = (at: string, code: string, src: 'vertexShader' | 'fragmentShader') => { s[src] = s[src].replace(`#include <${at}>`, `#include <${at}>\n${code}`); };
    put('common', 'attribute vec4 aLift; uniform vec4 uLift[24]; attribute vec4 aPlate, aSlot, aSlot2; varying vec4 vPlate, vSlot, vSlot2; varying vec3 vRest;', 'vertexShader'); put('begin_vertex', 'vPlate = aPlate; vSlot = aSlot; vSlot2 = aSlot2; vRest = position; if (aLift.w > -0.5 && dot(aLift.xyz, aLift.xyz) > 0.0) { int i = int(aLift.w + 0.5); transformed += aLift.xyz * uLift[i / 4][i % 4]; }', 'vertexShader');
    put('common', `varying vec4 vPlate, vSlot, vSlot2; bool open(vec4 s) { return abs(s.z) < ${f(REACH)} && max(abs(s.y) - ${f(W)}, abs(s.x) + abs(s.y) - s.w) < 0.0; }
      varying vec3 vRest; uniform vec3 uMain, uAccent; uniform vec2 uPolish; uniform vec3 uReactor; uniform float uPower; float gPaint = 0.0, gPolish = 0.0;
      float helmEdge(float y) { ${EDGE.slice(1).map(([y, z], i) => `if (y >= ${f(y)}) return mix(${f(z)}, ${f(EDGE[i][1])}, min(1.0, (y - ${f(y)}) / ${f(EDGE[i][0] - y)}));`).join(' ')} return 0.06; }`, 'fragmentShader');
    // the plates are open along their joints over a reactor (reactors.ts): gone within the slot
    put('map_fragment', `if (open(vSlot) || open(vSlot2)) discard;
    {
      float which = vPlate.x, usual = vPlate.y / 255.0; usual *= usual;
      if (vPlate.z > 0.5) { // the helmet: front, the discs over the ears, the rest
        if (abs(vRest.x) > 0.086 && distance(vRest.zy, vec2(0.03, 1.67)) < 0.043) { which = ${PLACE.ear}.0; usual = 0.0123; } else if (vRest.z < helmEdge(vRest.y)) which = ${PLACE.helmback}.0;
      }
      if (which > 0.5) {
        float k = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) / max(usual, 0.004), chip = smoothstep(2.6, 4.2, k); // chipped down to the metal: stays metal
        gPaint = 1.0 - chip; gPolish = gPaint * (which > 1.5 ? uPolish.y : uPolish.x); vec3 paint = which > 1.5 ? uAccent : uMain;
        // polished: part of the colour goes into the mirror image, so lighter; less of the dirt
        diffuseColor.rgb = mix(mix(paint * clamp(0.22 + 0.78 * k, 0.12, 1.25), min(paint * 1.5 + 0.02, 1.0) * clamp(0.4 + 0.6 * k, 0.2, 1.1), gPolish), diffuseColor.rgb, chip);
      } }`, 'fragmentShader');
    // the shine of the small reactors on the plate around them (reactors.ts writes it)
    put('emissivemap_fragment', 'totalEmissiveRadiance += uReactor * uPower * (vPlate.w / 255.0) * (0.16 + 1.8 * diffuseColor.rgb);', 'fragmentShader');
    put('roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor * 0.62, 0.2, 0.7), gPaint); roughnessFactor = mix(roughnessFactor, 0.09 + 0.12 * roughnessFactor, gPolish);', 'fragmentShader');
    put('metalnessmap_fragment', 'metalnessFactor = mix(metalnessFactor, mix(0.35, 0.97, gPolish), gPaint);', 'fragmentShader');
    put('normal_fragment_maps', 'normal = normalize(mix(normal, nonPerturbedNormal, 0.7 * gPolish));', 'fragmentShader'); // calmer dents: else the mirror image breaks up into sparkle
  };
  m.customProgramCacheKey = () => 'suit-paint'; m.needsUpdate = true;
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
