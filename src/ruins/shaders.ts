// The ruined city's picture: a grey morning, a veiled low sun, mist that lies on the ground. Colours in linear light, finished like the city's.
import { MOOD_GLSL } from '../moods';
const f = (v: number) => v.toFixed(5);
const AIR = /* glsl */ `
${MOOD_GLSL}
vec3 heaven(vec3 d) { float s = max(dot(d, SUN), 0.0); return mix(hLow, hMid, smoothstep(0.0, 0.7, d.y)) + hGlow * pow(s, 6.0) + hCore * pow(s, 60.0); }
float daylight() { return dot(SUNLIGHT + SKYLIGHT, vec3(0.1205)); } // against the grey morning
vec3 air(vec3 c, vec3 P, vec3 eye) {
  vec3 v = P - eye; float d = length(v); v /= max(d, 0.001); float a = exp(-max(min(P.y, eye.y), 0.0) / 60.0), b = exp(-max(max(P.y, eye.y), 0.0) / 60.0), k = 1.0 - exp(-d * uAirK.x * (0.00020 + 0.00110 * 0.5 * (a + b))); // thick over the river, thin on the ridges
  return mix(c, heaven(normalize(vec3(v.x, max(v.y, 0.0) * 0.6 + 0.02, v.z))), k);
}
uniform float uTime; uniform vec4 uCore;
/** Light from the open core. */
vec3 embers(vec3 P, vec3 N) { vec3 v = uCore.xyz - P; float d = length(v); return vec3(0.10, 0.95, 0.62) * uCore.w * (0.35 + 0.65 * max(dot(N, v / max(d, 0.1)), 0.0)) * 90.0 / (30.0 + d * d) * smoothstep(75.0, 30.0, d); }`;
const HEAD = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
precision highp sampler2DArray;
${AIR}
uniform sampler2DArray uSurf; uniform vec4 uSuit;
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }`;
const TAIL = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
const V0 = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>`, V1 = /* glsl */ `
#include <logdepthbuf_vertex>
}`;
/** A thing: position.w is its surface; some surfaces come in several versions, chosen by the seed. */
export const THING_VERT = /* glsl */ `${V0}
attribute vec4 position4; attribute vec4 aAt; attribute vec2 aTurn; uniform float uK, uLift; varying vec3 vP, vN; varying vec2 vUv; varying float vL, vSeed, vG;
vec3 turn(vec3 v) { return aTurn.x < 0.5 ? v : aTurn.x < 1.5 ? vec3(v.z, v.y, -v.x) : aTurn.x < 2.5 ? vec3(-v.x, v.y, -v.z) : vec3(-v.z, v.y, v.x); }
void main() {
  vP = aAt.xyz + turn(position4.xyz * uK) * aAt.w; vG = vP.y - aAt.y + uLift; vN = turn(normal); vUv = uv * ${f(65535 / 1024)}; vSeed = aTurn.y; float l = position4.w, s = aTurn.y;
  vL = l < 3.5 ? floor(s * 3.999) : l < 4.5 ? 4.0 + floor(s * 1.999) : l > 5.5 && l < 6.5 ? 6.0 + floor(s * 1.999) : l; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);${V1}`;
export const thingFrag = (rich: boolean) => /* glsl */ `${HEAD}
varying vec3 vP, vN; varying vec2 vUv; varying float vL, vSeed, vG;
vec3 S(vec2 p, float l) { return texture(uSurf, vec3(p.x, 1.0 - p.y, l)).rgb; }
void main() {
#include <logdepthbuf_fragment>
  float L = floor(vL + 0.5), d = distance(vP, cameraPosition); vec3 N = normalize(gl_FrontFacing ? vN : -vN), a = S(vUv, L);
  vec2 w = abs(N.y) > 0.6 ? vP.xz : abs(N.x) > abs(N.z) ? vP.zy : vP.xy; float near = 1.0 - smoothstep(12.0, 60.0, d);
  if (near > 0.0) a *= mix(1.0, 0.35 + 1.25 * lum(S(w / 1.7, 13.0)), near); // the grain of the wall, close by
  ${rich ? 'if (d < 90.0) { float h = lum(a); vec3 px = dFdx(vP), py = dFdy(vP); vec3 r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); N = normalize(abs(det) * N - clamp(g * 0.045, -abs(det), abs(det)) * (1.0 - smoothstep(40.0, 90.0, d))); }' : ''}
  float big = lum(S(vP.xz / 47.0 + vP.y / 61.0, 13.0)), run = lum(S(vec2(w.x / 9.0 + vSeed * 7.0, w.y / 70.0), 11.0)); // stains over whole houses, and what runs down them
  float low = exp(-max(vG, 0.0) / 1.6), wall = 1.0 - smoothstep(0.35, 0.7, abs(N.y)); a = mix(vec3(lum(a)), a, 0.86) * (0.62 + 0.75 * big) * mix(1.0, 0.55 + 1.5 * run, 0.75 * wall);
  float moss = smoothstep(0.45, 0.8, big + 0.42 * smoothstep(0.5, 0.9, N.y) + 0.45 * low - 0.12); a = mix(a, vec3(0.052, 0.066, 0.026) * (0.6 + 1.3 * lum(S(w / 2.3, 13.0))), moss * (0.35 * wall + 0.8 * (1.0 - wall)) * (L == 21.0 ? 0.0 : 1.0));
  a *= 1.0 - 0.5 * low * wall; float sky = (0.62 + 0.38 * N.y) * mix(0.72, 1.0, smoothstep(0.0, 14.0, vG));
  vec3 o = a * (max(dot(N, SUN), 0.0) * SUNLIGHT + sky * SKYLIGHT + BOUNCE * (0.5 - 0.5 * N.y) + embers(vP, N));
  if (L == 21.0) { float s = 0.72 + 0.28 * sin(uTime * 1.3 + vP.y * 0.6); o = o * 0.5 + pow(a, vec3(1.4)) * vec3(0.12, 1.5, 0.95) * s * uCore.w; }
  if (L == 19.0) { vec3 V = normalize(vP - cameraPosition), R = reflect(V, N); float g = smoothstep(0.03, 0.12, lum(S(vUv, L))); o += heaven(vec3(R.x, abs(R.y), R.z)) * g * (0.04 + 0.5 * pow(1.0 - max(dot(-V, N), 0.0), 4.0)); }
  gl_FragColor = vec4(air(o, vP, cameraPosition), 1.0);${TAIL}`;
export const GROUND_VERT = /* glsl */ `${V0}
varying vec3 vP, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w;${V1}`;
export const GROUND_FRAG = /* glsl */ `${HEAD}
uniform sampler2DArray uGround; uniform sampler2D uPlan; uniform vec3 uRect; uniform float uTrees; varying vec3 vP, vN;
vec3 G(vec2 p, float l) { return texture(uGround, vec3(p, l)).rgb * 1.85; }
void main() {
#include <logdepthbuf_fragment>
  vec2 p = vP.xz, uv = (p - uRect.xy) / uRect.z; float d = distance(vP, cameraPosition); vec3 N = normalize(vN), m = any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? vec3(0.0, 0.0, 1.0) : texture2D(uPlan, uv).rgb;
  float n1 = lum(G(p / 31.0, 4.0)), n2 = lum(G(p.yx / 7.3, 3.0)), n = n1 * 0.6 + n2 * 0.4;
  vec3 grass = mix(vec3(0.098, 0.102, 0.045), vec3(0.150, 0.122, 0.062), smoothstep(0.75, 1.25, n1)) * mix(G(p / 2.6, 3.0), G(p / 17.0, 3.0), 0.35), leaf = vec3(0.092, 0.072, 0.045) * G(p / 3.1, 4.0), wild = mix(grass, leaf, smoothstep(0.85, 1.1, lum(G(p / 53.0, 4.0)) * 0.7 + n2 * 0.35));
  vec3 crack = G(p / 6.5, 0.0), tar = vec3(0.090, 0.092, 0.094) * crack * mix(vec3(1.0), G(p / 23.0, 1.0), 0.6), slab = vec3(0.205, 0.200, 0.182) * G(p / 5.0, 2.0) * mix(vec3(1.0), G(p / 29.0, 1.0), 0.5); vec2 j = abs(fract(p / 3.0) - 0.5); float seam = smoothstep(0.488, 0.498, max(j.x, j.y)) * (1.0 - smoothstep(40.0, 120.0, d)); slab *= 1.0 - 0.55 * seam;
  // grass takes the seams, the cracks and the edges back
  float eat = smoothstep(0.82, 1.16, n + 0.30 * seam); vec3 col = mix(wild, slab, clamp(m.g * 1.3, 0.0, 1.0) * (1.0 - 0.85 * eat)); float road = smoothstep(0.35, 0.65, m.r + (n - 1.0) * 0.5) * (1.0 - 0.9 * smoothstep(0.98, 1.22, n1 * 0.75 + n2 * 0.3) * (1.0 - smoothstep(0.55, 0.9, lum(crack)) * 0.6)); col = mix(col, tar, road);
  // from afar the wood is a roof of crowns, where the single trees are no longer drawn
  float town = smoothstep(120.0, -40.0, max(max(abs(p.x) - 700.0, -540.0 - p.y), p.y - 1560.0)), crown = lum(G(p / 27.0, 3.0)) * 0.55 + lum(G(p.yx / 71.0, 4.0)) * 0.45, roof = mix(0.62 * (1.0 - town), 1.0, smoothstep(uTrees * 0.45, uTrees * 0.9, d)) * smoothstep(0.5, 2.5, vP.y) * (1.0 - clamp(m.r + m.g, 0.0, 1.0)) * mix(1.0, smoothstep(0.95, 1.1, n1), town);
  float hue = lum(G(p / 190.0, 4.0)) * 0.6 + lum(G(p.yx / 47.0, 3.0)) * 0.4; float spot = lum(G(p / 88.0, 3.0)), far = smoothstep(uTrees * 0.5, uTrees, d); vec3 wood = mix(vec3(0.040, 0.046, 0.020), vec3(0.120, 0.060, 0.022), smoothstep(0.88, 1.12, hue * 0.7 + spot * 0.3)) * mix(0.75, 0.10 + 1.5 * smoothstep(0.72, 1.28, crown), far) * (0.7 + 0.3 * n2); N = normalize(N + vec3(crown - 1.0, 0.0, n2 - 1.0) * 0.9 * far * roof); col = mix(col, wood, roof); road *= 1.0 - roof;
  col = mix(col, vec3(0.115, 0.105, 0.085) * G(p / 4.0, 4.0), smoothstep(2.4, 0.2, vP.y) * (1.0 - road)); col *= mix(0.45, 1.0, smoothstep(-0.2, 0.7, vP.y)); // the banks: mud and gravel
  float shade = 1.0, up = max(uSuit.y - vP.y, 0.0), k = length(vec2(p - uSuit.xz)) ; shade -= 0.55 * smoothstep(1.3 + up * 0.25, 0.1, k) * smoothstep(14.0, 0.0, up); float open = mix(0.30, 1.0, m.b);
  vec3 o = col * ((SUNLIGHT * max(dot(N, SUN), 0.0) * 1.15 + SKYLIGHT * (0.55 + 0.45 * N.y)) * open * shade + embers(vP, N));
  float hard = max(road, m.g * (1.0 - eat)), wet = hard * smoothstep(0.93, 0.80, lum(G(p / 61.0, 1.0)) * 0.6 + n2 * 0.38); wet = max(wet, hard * 0.8 * smoothstep(0.4, 1.0, uAirK.y)); o *= 1.0 - 0.3 * smoothstep(0.4, 1.0, uAirK.y); // standing water
  if (wet > 0.01) { vec3 V = normalize(vP - cameraPosition), R = reflect(V, vec3(0.0, 1.0, 0.0)); float F = 0.03 + 0.97 * pow(1.0 - max(-V.y, 0.0), 5.0); o = mix(o, o * 0.35 + heaven(R) * F * open, wet); }
  gl_FragColor = vec4(air(o, vP, cameraPosition), 1.0);${TAIL}`;
/** The river: slow and grey, the sky and the dark of the banks in it. */
export const WATER_FRAG = /* glsl */ `${HEAD}
uniform sampler2DArray uGround; varying vec3 vP, vN;
void main() {
#include <logdepthbuf_fragment>
  vec3 V = vP - cameraPosition; float d = length(V); V /= d; vec2 p = vP.xz + vec2(uTime * 0.5, uTime * 0.12); float k = 1.0 / (1.0 + d * 0.012);
  vec2 r = (texture(uGround, vec3(p / 37.0, 3.0)).rg - texture(uGround, vec3(p.yx / 29.0 - uTime * 0.008, 4.0)).gr) * 0.16 + (texture(uGround, vec3(p.yx / 7.0 + uTime * 0.02, 3.0)).rg - texture(uGround, vec3(p / 6.0 - uTime * 0.017, 4.0)).gr) * 0.22 * k; vec3 W = normalize(vec3(r.x, 1.0, r.y)), R = reflect(V, W); R.y = abs(R.y);
  float F = 0.03 + 0.97 * pow(1.0 - max(dot(-V, W), 0.0), 5.0); vec3 sky = mix(vec3(0.075, 0.078, 0.062) * daylight(), heaven(R), smoothstep(0.015, 0.16, R.y)), o = mix(vec3(0.040, 0.046, 0.036) * daylight(), sky, F);
  float up = max(uSuit.y - vP.y, 0.0); o *= 1.0 - 0.35 * smoothstep(1.3 + up * 0.25, 0.1, length(vP.xz - uSuit.xz)) * smoothstep(14.0, 0.0, up);
  gl_FragColor = vec4(air(o, vP, cameraPosition), 1.0);${TAIL}`;
/** An abandoned car: its own picture (aAt.xyz foot, w size; aTurn quarter turn, seed: a little askew, another tone, grown over). */
export const WRECK_VERT = /* glsl */ `${V0}
attribute vec4 position4; attribute vec4 aAt; attribute vec2 aTurn; uniform float uK; varying vec3 vP, vN, vO; varying vec2 vUv; varying float vSeed;
void main() {
  vSeed = aTurn.y; float a = aTurn.x * 1.5707963 + (fract(vSeed * 7.31) - 0.5) * 0.5, c = cos(a), s = sin(a); vec3 p = position4.xyz * uK, n = normal; vO = p;
  vP = aAt.xyz + vec3(p.x * c + p.z * s, p.y - 0.05, p.z * c - p.x * s) * aAt.w; vN = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s); vUv = vec2(uv.x, 1.0 - uv.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);${V1}`;
export const wreckFrag = (rich: boolean) => /* glsl */ `${HEAD}
uniform sampler2DArray uWreck; uniform float uLayer; varying vec3 vP, vN, vO; varying vec2 vUv; varying float vSeed;
void main() {
#include <logdepthbuf_fragment>
  vec3 N = normalize(gl_FrontFacing ? vN : -vN), a = texture(uWreck, vec3(vUv, uLayer)).rgb; float d = distance(vP, cameraPosition);
  ${rich ? 'if (d < 40.0) { float h = lum(a); vec3 px = dFdx(vP), py = dFdy(vP), r1 = cross(py, N), r2 = cross(N, px); float det = dot(px, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); N = normalize(abs(det) * N - clamp(g * 0.02, -abs(det), abs(det))); }' : ''}
  vec2 w = abs(N.y) > 0.6 ? vO.xz : abs(N.x) > abs(N.z) ? vO.zy : vO.xy; float big = lum(texture(uSurf, vec3(w / 3.1 + vSeed * 5.0, 13.0)).rgb), fine = lum(texture(uSurf, vec3(w / 0.9, 13.0)).rgb), tone = fract(vSeed * 3.77), y = vO.y;
  a = mix(vec3(lum(a)), a, 0.55 + 0.4 * fract(vSeed * 11.3)) * mix(vec3(1.10, 0.98, 0.84), vec3(0.88, 0.98, 1.06), tone) * (0.75 + 0.4 * fract(vSeed * 5.1)); a = max(a, 0.012);
  float rust = smoothstep(0.42, 0.75, big + 0.3 * (fine - 0.4) + 0.12 * (fract(vSeed * 17.0) - 0.5)); a = mix(a, vec3(0.115, 0.050, 0.024) * (0.5 + 1.2 * fine), rust * 0.75 * smoothstep(0.02, 0.09, lum(a))); // paint gives way to rust, tyres and hollows stay
  float moss = smoothstep(0.55, 0.95, big * 0.8 + 0.40 * max(N.y, 0.0) * fine * 1.6 + 0.30 * exp(-y * 2.4)); a = mix(a, vec3(0.050, 0.064, 0.026) * (0.6 + 1.3 * fine), moss * 0.7); a = mix(a, vec3(0.10, 0.09, 0.07) * (0.6 + fine), 0.45 * exp(-y * 4.0)); // moss, mud
  float sky = (0.60 + 0.40 * N.y) * mix(0.45, 1.0, smoothstep(0.0, 0.8, y)); vec3 V = normalize(vP - cameraPosition), R = reflect(V, N), o = a * (max(dot(N, SUN), 0.0) * SUNLIGHT + sky * SKYLIGHT + BOUNCE * (0.5 - 0.5 * N.y) + embers(vP, N));
  o += heaven(vec3(R.x, abs(R.y), R.z)) * (0.03 + 0.35 * pow(1.0 - max(dot(-V, N), 0.0), 5.0)) * (1.0 - rust) * (1.0 - moss) * (0.25 + uAirK.y) * sky; gl_FragColor = vec4(air(o, vP, cameraPosition), 1.0);${TAIL}`;
/** Trees: position.w 0, 1 = a leafy bough, 2 = bark. aAt.w = size, aTurn = angle, seed. */
export const TREE_VERT = /* glsl */ `${V0}
attribute vec4 position4; attribute vec4 aAt; attribute vec2 aTurn; uniform float uK, uFar, uTime; varying vec3 vP, vN; varying vec2 vUv; varying float vL, vSeed, vH;
void main() {
  float c = cos(aTurn.x), s = sin(aTurn.x), k = aAt.w * smoothstep(uFar, uFar * 0.88, distance(aAt.xz, cameraPosition.xz)); vec3 p = position4.xyz * uK, n = normal; vL = position4.w; vH = p.y; vSeed = aTurn.y;
  p.xz += sin(uTime * vec2(1.1, 0.9) + aAt.xz * 0.3 + p.y * 0.35) * 0.0035 * p.y * p.y * (vL < 1.5 ? 1.0 : 0.6) * 0.3; vP = aAt.xyz + vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) * k; vN = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s); vUv = uv * ${f(65535 / 1024)}; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);${V1}`;
export const TREE_FRAG = /* glsl */ `${HEAD}
uniform sampler2D uLeaf; uniform float uDead; varying vec3 vP, vN; varying vec2 vUv; varying float vL, vSeed, vH;
void main() {
  bool bark = vL > 1.5; vec2 t = bark ? vec2(fract(vUv.x) * 0.48 + 0.01, 0.51 + fract(vUv.y) * 0.48) : vec2((clamp(vUv.x, 0.0, 1.0) + floor(vL + 0.5)) * 0.5, (1.0 - clamp(vUv.y, 0.0, 1.0)) * 0.5); vec4 a = bark ? textureGrad(uLeaf, t, dFdx(vUv) * 0.48, dFdy(vUv) * 0.48) : texture2D(uLeaf, t);
  if (!bark) { vec2 px = fwidth(vUv) * 256.0; if (a.a * (1.0 + 0.22 * max(log2(max(px.x, px.y)), 0.0)) < 0.45) discard; }
#include <logdepthbuf_fragment>
  vec3 N = normalize(vN), V = normalize(vP - cameraPosition), c = pow(a.rgb, vec3(2.2)); float g = lum(c);
  if (bark) c = mix(c, vec3(g), 0.6) * 0.62; else c = mix(vec3(g), c, 0.2) * mix(vec3(0.34, 0.36, 0.22), vec3(0.50, 0.33, 0.17), smoothstep(0.45, 1.0, vSeed)) * (uDead > 0.5 ? 0.6 : 1.0);
  float in0 = bark ? 0.8 : 0.45 + 0.55 * smoothstep(2.0, 11.0, vH); vec3 o = c * in0 * ((bark ? max(dot(N, SUN), 0.0) : 0.35 + 0.5 * pow(max(dot(V, SUN), 0.0), 3.0)) * SUNLIGHT + SKYLIGHT * 0.8 + embers(vP, N));
  gl_FragColor = vec4(air(o, vP, cameraPosition), 1.0);${TAIL}`;
/** The sky once, for a cube picture: low cloud, the sun behind it. */
export const SKY_FRAG = /* glsl */ `
${AIR}
varying vec3 vP; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vP), c = heaven(d) + starry(d) * uMore.y * vec3(1.0, 1.05, 1.2); if (d.y > 0.0) { vec2 q = d.xz / (d.y + 0.16); float m = fbm(q * 1.1 + 2.0 + fbm(q * 0.6) * 1.3); c = mix(c, hLow * 1.05 + hGlow * pow(max(dot(d, SUN), 0.0), 3.0), smoothstep(0.66 - 0.30 * uMore.x, 0.92 - 0.30 * uMore.x, m) * 0.85 * step(uMore.x, 0.99) * smoothstep(0.0, 0.12, d.y)); c *= mix(1.0, 0.62 + 0.76 * m, smoothstep(0.02, 0.3, d.y)); }
  gl_FragColor = vec4(c, 1.0);
}`;
