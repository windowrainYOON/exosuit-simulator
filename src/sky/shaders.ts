import { MOOD_GLSL } from '../moods';
import sunDir from '../../scripts/sky/sun.json';
const f = (v: number) => v.toFixed(5);
export const SUN = sunDir as [number, number, number], TOP = -1290, LOW = -3000, TILE = 24000;
/** The picture of the clouds behind everything. */
export const BACK_FRAG = /* glsl */ `
#include <common>
varying vec2 vUv; uniform sampler2D uT; void main() { gl_FragColor = vec4(texture2D(uT, vUv * 0.5 + 0.5).rgb, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** Light and air ten kilometres up. World metres; uBase = the height of the aircraft's flight. */
export const AIR = /* glsl */ `
${MOOD_GLSL}
float daylight() { return dot(SUNLIGHT + SKYLIGHT, vec3(0.0925)); }
vec3 heaven(vec3 d) {
  float y = max(d.y, 0.0), m = max(dot(d, SUN), 0.0); vec3 c = mix(hMid, hTop, 1.0 - exp(-y * 4.2)); c = mix(hLow, c, smoothstep(-0.02, 0.17, d.y));
  c += hGlow * (0.30 * pow(m, 7.0) * (1.0 - y) + 0.42 * pow(m, 60.0) + 0.9 * pow(m, 900.0)); return c + hDisc * smoothstep(0.99990, 0.99997, m);
}
vec3 far(vec3 c, vec3 d, float s) { vec3 h = heaven(normalize(vec3(d.x, 0.012, d.z))); return mix(c, h, 1.0 - exp(-pow(s * uAirK.x / 52000.0, 1.25))); }`;
/** The whole sky on one triangle. The sea of clouds is made once (BAKE: one tile of heights, how steep, how lit; the sun stands still over it) and then only walked over: every
 *  look into a texture names its level itself, for in a loop the graphics chip's own guess goes wrong and the clouds fall into blocks. */
export const DOME_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
const HEAPS = /* glsl */ `
precision highp float; precision highp int; varying vec2 vUv; uniform sampler2D uHeaps;
float one(ivec2 i) { vec3 c = texelFetch(uHeaps, ivec2(i.x & 1023, i.y & 1023), 0).rgb; return (c.r * 255.0 * 16.0 + c.g * 255.0 / 16.0) / 4080.0; }
float tow(ivec2 i) { return texelFetch(uHeaps, ivec2(i.x & 1023, i.y & 1023), 0).b; }
float heap(vec2 p) { p = p * 1024.0 - 0.5; vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); ivec2 q = ivec2(i); return mix(mix(one(q), one(q + ivec2(1, 0)), f.x), mix(one(q + ivec2(0, 1)), one(q + ivec2(1, 1)), f.x), f.y); }
float tower(vec2 p) { p = p * 1024.0; float s = 0.0, w = 0.0; ivec2 q = ivec2(floor(p)); for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { vec2 d = (vec2(q + ivec2(i, j) * 3) + 0.5 - p) / 3.0; float k = exp(-dot(d, d) * 0.35); s += k * tow(q + ivec2(i, j) * 3); w += k; } return s / w; }
// km over the lowest; p: 0..1 over the tile
float high(vec2 p) { return heap(p) * 1.25 + heap(p * 5.0 + 0.4) * 0.24 + heap(p * 20.0 + 0.7) * 0.035; }
`;
export const BAKE_FRAG = /* glsl */ `${HEAPS}
void main() { gl_FragColor = vec4(high(vUv * 0.5 + 0.5), 0.0, 0.0, 1.0); }`;
/** From the heights: r height (km), g how lit, b how deep it lies (-1..1), a unused. */
export const SHADE_FRAG = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uH; uniform vec3 SUN;
void main() { vec2 p = vUv * 0.5 + 0.5; float h = textureLod(uH, p, 0.0).r, sh = 0.0; for (int i = 1; i <= 16; i++) { float s = 0.022 * pow(1.36, float(i)); float k = h + SUN.y * s, q = textureLod(uH, p + SUN.xz * s * 1000.0 / ${f(TILE)}, 0.0).r; sh += clamp((q - k) / (0.05 + s * 0.2), 0.0, 1.0) * 0.42; }
  float wide = 0.0; for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) wide += textureLod(uH, p + vec2(i, j) * 0.0065, 3.0).r; gl_FragColor = vec4(h, exp(-sh * 0.85), clamp((h - wide / 25.0) / 0.40, -1.0, 1.0), 1.0); }`;
export const TOWER_FRAG = /* glsl */ `${HEAPS}
void main() { vec2 p = vUv * 0.5 + 0.5; gl_FragColor = vec4(tower(p + 0.31) * (1.5 + 0.9 * heap(p)), 0.0, 0.0, 1.0); }`;
export const DOME_FRAG = (steps: number, cell: number) => /* glsl */ `
#include <common>
${AIR}
varying vec2 vUv; uniform mat4 uInv, uWorld; uniform sampler2D uSea, uTower, uClouds; uniform vec3 uShift; uniform float uBase, uWide; // uWide: rad per point
const float TOP = ${f(TOP)}, LOW = ${f(LOW)}, TILE = ${f(TILE)}, ASIDE = 3600.0;
float lod(float t) { return max(0.0, log2(max(t * uWide / ${f(cell)}, 1e-3))); }
float up(vec2 p, float l) { float a = smoothstep(ASIDE, 9500.0, abs(p.x)); return LOW + 1000.0 * (textureLod(uSea, p / TILE, l).r + (a > 0.0 ? a * textureLod(uTower, p / TILE, max(0.0, l - 3.0)).r : 0.0)); } // no tower stands in his way
void main() {
  vec4 q = uInv * vec4(vUv, 1.0, 1.0); vec3 d = normalize((uWorld * vec4(q.xyz / q.w, 0.0)).xyz), o = cameraPosition; o.y -= uBase; vec2 w = o.xz + uShift.xz; vec3 col = heaven(d) + starry(d) * uMore.y * vec3(1.6, 1.7, 1.9);
  if (d.y < 0.07) {
    float t = min(d.y < -1e-4 ? max((TOP - o.y) / d.y, 0.0) : 1e6, max(ASIDE - abs(w.x), 0.0) / max(abs(d.x), 1e-4)), last = t, edge = 1e9; bool hit = false; t += fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) * 20.0;
    for (int i = 0; i < ${steps}; i++) { float y = o.y + d.y * t; if (y < LOW) { hit = true; break; } if (t > 120000.0) break; float g = y - up(w + d.xz * t, lod(t)); edge = min(edge, g / (t + 200.0)); if (g < 0.0) { hit = true; break; } last = t; t += max(g / (1.1 + abs(d.y)), 14.0 + t * 0.012); }
    if (hit) for (int i = 0; i < 6; i++) { float m = (last + t) * 0.5; if (o.y + d.y * m < up(w + d.xz * m, lod(m))) t = m; else last = m; }
    float a = hit ? 1.0 : 1.0 - smoothstep(0.0, 0.0035, edge); t = min(t, 120000.0);
    if (a > 0.0) {
      vec2 p = w + d.xz * t; float l = lod(t), e = ${f(cell)} * exp2(l) * 1.2, fine = 1.0 - smoothstep(1500.0, 7000.0, t); vec4 s = textureLod(uSea, p / TILE, l);
      float n1 = textureLod(uClouds, p / 420.0, max(0.0, log2(t * uWide / 0.41))).r, n2 = textureLod(uClouds, (p + vec2(9.0, 0.0)) / 420.0, max(0.0, log2(t * uWide / 0.41))).r, n3 = textureLod(uClouds, (p + vec2(0.0, 9.0)) / 420.0, max(0.0, log2(t * uWide / 0.41))).r;
      vec3 n = normalize(vec3(up(p - vec2(e, 0.0), l) - up(p + vec2(e, 0.0), l), 2.0 * e, up(p - vec2(0.0, e), l) - up(p + vec2(0.0, e), l)) / e + vec3(n1 - n2, 0.0, n1 - n3) * 3.0 * fine);
      float lit = s.g, deep = s.b, wrap = clamp(dot(n, SUN) * 0.62 + 0.38, 0.0, 1.0), m = max(dot(d, SUN), 0.0), rim = pow(1.0 - max(dot(n, -d), 0.0), 3.0);
      vec3 c = hShade * (0.62 + 0.38 * n.y) * (0.74 + 0.36 * deep) + SUNLIGHT * 0.235 * wrap * wrap * mix(0.10, 1.0, lit) * (0.88 + 0.12 * deep + 0.14 * (n1 - 0.4) * fine); c += SUNLIGHT * 0.16 * rim * lit * (0.3 + 1.5 * pow(m, 5.0)) + hLit * lit;
      col = mix(col, far(c, d, t), a);
    }
  }
  gl_FragColor = vec4(min(col, vec3(60.0)), 1.0);
}`;
export const SKIN_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aN, aLit; attribute vec2 aUv; varying vec3 vP, vN; varying vec2 vU, vLit; varying float vKind;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * aN.xyz; vU = aUv; vLit = aLit.xy; vKind = aN.w * 127.0 / 8.0; gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`;
export const LIGHT = /* glsl */ `
uniform samplerCube uSky;
float D(float a, float h) { float a2 = a * a, d = h * h * (a2 - 1.0) + 1.0; return a2 / (3.1416 * d * d); }
vec3 shade(vec3 base, float metal, float rough, vec3 N, vec3 V, float ao, float sun) { // V: to the eye
  float nl = max(dot(N, SUN), 0.0), nv = max(dot(N, V), 0.02); vec3 H = normalize(SUN + V), f0 = mix(vec3(0.045), base, metal), F = f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (1.0 - rough * 0.6), dif = base * (1.0 - metal);
  vec3 up = mix(BOUNCE, SKYLIGHT, clamp(N.y * 0.5 + 0.5, 0.0, 1.0)); // white clouds below, dark blue above
  vec3 R = reflect(-V, N), m = textureLod(uSky, R, rough * 6.0).rgb; float a = rough * rough; vec3 Fs = f0 + (1.0 - f0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  return dif * (up * ao * 0.50 + SUNLIGHT * 0.33 * nl * sun) + m * 0.95 * F * mix(ao, 1.0, 0.25) + SUNLIGHT * sun * nl * Fs * min(D(max(a, 0.02), max(dot(N, H), 0.0)) * 0.25 / max(nv, 0.2), 9.0);
}`;
export const SKIN_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}${LIGHT}
uniform sampler2D uBody, uWing, uFan, uBodyN, uWingN, uFanN; uniform float uTime, uHot, uCabin; varying vec3 vP, vN; varying vec2 vU, vLit; varying float vKind;
vec3 bump(vec3 N, vec3 t) { vec3 a = dFdx(vP), b = dFdy(vP); vec2 u = dFdx(vU), w = dFdy(vU); vec3 p1 = cross(b, N), p2 = cross(N, a), T = p1 * u.x + p2 * w.x, B = p1 * u.y + p2 * w.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); return normalize(T * k * t.x + B * k * t.y + N * t.z); }
void main() {
#include <logdepthbuf_fragment>
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); float k = floor(vKind + 0.5), metal = 0.0, rough = 0.34; vec4 t; vec3 base, g = vec3(0.0), n = vec3(0.0, 0.0, 1.0); if (!gl_FrontFacing) N = -N;
  if (k < 0.5) { t = texture2D(uBody, vU); n = texture2D(uBodyN, vU).xyz * 2.0 - 1.0; } else if (k < 1.5) { t = texture2D(uWing, vU); n = texture2D(uWingN, vU).xyz * 2.0 - 1.0; rough = 0.42; } else { t = texture2D(uFan, vU); n = texture2D(uFanN, vU).xyz * 2.0 - 1.0; rough = 0.3; }
  base = pow(t.rgb, vec3(2.2)); metal = clamp((t.a - 0.25) / 0.75, 0.0, 1.0); rough = mix(rough, 0.24, metal);
  if (k > 3.5 && k < 4.5) { base = vec3(0.015, 0.02, 0.028); metal = 0.0; rough = 0.08; } // cabin windows
  else if (k > 4.5 && k < 5.5) { base = vec3(0.012, 0.016, 0.022); metal = 0.0; rough = 0.05; }
  else if (k > 5.5 && k < 6.5) { base = vec3(0.78, 0.79, 0.80); metal = 1.0; rough = 0.2; } // lips of the intakes
  else if (k > 6.5 && k < 7.5) { base = vec3(0.18, 0.19, 0.20); metal = 0.6; rough = 0.5; }
  else if (k > 7.5) { vec2 c = vU; base = vec3(0.045, 0.05, 0.06); metal = 0.7; rough = 0.35; }
  if (k < 2.5) N = bump(N, normalize(vec3(n.xy * (k < 0.5 ? 0.8 : 0.35), n.z)));
  vec3 c = shade(base, metal, rough, N, V, vLit.x, mix(smoothstep(0.25, 0.85, vLit.x), vLit.y, uAirK.w)); if (k > 3.5 && k < 4.5) c += vec3(1.5, 1.05, 0.55) * uAirK.z * uAirK.z * 0.55 * uCabin; // the cabin is lit
  gl_FragColor = vec4(far(c, -V, length(cameraPosition - vP)), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** Fans: blades drawn by angle, blurred by their speed. */
export const DISC_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vU; varying vec3 vP; void main() { vU = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`;
export const DISC_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}
uniform float uTime; varying vec2 vU; varying vec3 vP;
void main() {
#include <logdepthbuf_fragment>
  float r = length(vU), a = atan(vU.y, vU.x) / 6.28318; if (r > 1.0) discard; float s = 0.0; for (int i = 0; i < 8; i++) { float q = fract((a + r * r * 0.055 + uTime * 9.3 + float(i) * 0.0045) * 18.0); s += smoothstep(0.0, 0.25, q) * smoothstep(0.62, 0.35, q); } s /= 8.0;
  vec3 c = mix(vec3(0.02, 0.022, 0.028), vec3(0.34, 0.37, 0.42), s * (0.35 + 0.65 * r)); float hub = smoothstep(0.29, 0.27, r); float sp = smoothstep(0.5, 0.42, abs(fract(a + r * 3.6 + uTime * 9.3) - 0.5) * 4.0) * step(r, 0.2) * step(0.03, r); c = mix(c, mix(vec3(0.06, 0.065, 0.08), vec3(0.75), sp), hub); c *= 1.0 - 0.55 * smoothstep(0.86, 1.0, r);
  gl_FragColor = vec4(c * min(daylight(), 1.1), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** Condensed air behind the aircraft: strips that turn to the eye. aTrail: m behind the source, side -1..1, which; uSrc: where from (w: 0 engine, 1 wing tip). */
export const TRAIL_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aTrail; uniform vec4 uSrc[6]; uniform mat4 uCraft; uniform float uTime; varying vec3 vP; varying vec4 vT; varying float vW;
void main() {
  vec4 s = uSrc[int(aTrail.z + 0.5)]; float z = aTrail.x, tip = s.w, sg = sign(s.x), in4 = tip > 0.5 ? 0.0 : smoothstep(60.0, 900.0, z); vec3 p = s.xyz; p.z -= z;
  float roll = z * 0.0105 + (tip > 0.5 ? 0.0 : p.x), rr = in4 * min(z * 0.012, 7.0); p.x = mix(p.x, sg * 24.0, in4 * 0.8) + cos(roll) * rr * sg; p.y += sin(roll) * rr - z * z * 1.1e-6 * 9.0 - z * 0.004;
  if (tip > 0.5) { p.x -= sg * min(z * 0.02, 4.0); p.y += sin(z * 0.031 - uTime * 7.0) * min(z * 0.0022, 0.6); }
  float w = tip > 0.5 ? 0.22 + 0.010 * z : 0.55 + 9.5 * (1.0 - exp(-z / 420.0)) + z * 0.0035; vec3 P = (uCraft * vec4(p, 1.0)).xyz, ax = normalize(mat3(uCraft) * vec3(0.0, 0.0, 1.0)), e = normalize(cross(ax, cameraPosition - P)); P += e * aTrail.y * w * 1.35; vP = P; vT = vec4(aTrail.xy, tip, aTrail.z); vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.0);
#include <logdepthbuf_vertex>
}`;
export const TRAIL_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}
uniform sampler2D uClouds; uniform float uTime, uFlow; varying vec3 vP; varying vec4 vT; varying float vW;
void main() {
#include <logdepthbuf_fragment>
  float z = vT.x, s = vT.y, run = z - uTime * uFlow, id = vT.w * 0.173, a;
  float n = texture2D(uClouds, vec2(run / 190.0, s * 0.22 * (0.4 + vW * 0.03) + id)).r, m = texture2D(uClouds, vec2(run / 47.0 + 0.3, s * 0.35 + id * 2.0)).r, r = abs(s) * 1.35;
  if (vT.z > 0.5) { a = exp(-r * r * 5.0) * smoothstep(0.0, 5.0, z) * exp(-z / 420.0) * (0.62 + 0.85 * m); a *= 0.75 + 0.25 * sin(z * 0.9 - uTime * 60.0 + s * 3.0); }
  else { float e = 0.62 + 0.75 * (n - 0.35) + 0.35 * (m - 0.4); a = smoothstep(e + 0.30, e - 0.30, r) * smoothstep(26.0, 95.0, z) * (0.35 + 0.65 * smoothstep(0.05, 0.5, n + 0.4 * m)) * 0.92; a *= 1.0 - smoothstep(4200.0, 6000.0, z); }
  if (a < 0.003) discard; vec3 V = normalize(vP - cameraPosition); float sd = clamp(0.55 + 0.45 * (n - 0.3) + 0.3 * -s * sign(dot(cross(V, vec3(0.0, 0.0, 1.0)), SUN)), 0.0, 1.0);
  vec3 c = mix(vec3(0.36, 0.46, 0.62) * hShade / vec3(0.20, 0.29, 0.45), vec3(1.02, 0.98, 0.92) * SUNLIGHT / vec3(3.5, 3.15, 2.72), sd) + SUNLIGHT * 0.25 * pow(max(dot(V, SUN), 0.0), 9.0); c = far(c, V, length(vP - cameraPosition)); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;
