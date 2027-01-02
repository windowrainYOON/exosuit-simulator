// The canyon's picture. Light: one low sun (its shadows baked, `uLand`), the sky, the air. Colours in linear light, finished like the city's (three's tone mapping step).
import { MOOD_GLSL } from '../moods';
import { PAD } from './cave';
/** What the land leaves out: the way into the rock (the cave base). uMouth: where, which way; uMouthY: its floor, from where to where, is it there. */
const HOLE = /* glsl */ `uniform vec4 uMouth, uMouthY;
bool hole(vec3 P) { vec2 q = P.xz - uMouth.xy; float u = dot(q, uMouth.zw); return uMouthY.w > 0.5 && u > uMouthY.y && u < uMouthY.z && abs(dot(q, vec2(-uMouth.w, uMouth.z))) < ${PAD.half.toFixed(2)} && P.y - uMouthY.x < ${PAD.top.toFixed(2)}; }`;
export const SUN: [number, number, number] = [-0.89863, 0.29237, 0.32708];
export const AIR = /* glsl */ `
${MOOD_GLSL}
/** The sky without its clouds. */
vec3 heaven(vec3 d) {
  float s = max(dot(d, SUN), 0.0), u = smoothstep(-0.02, 0.36, d.y); vec3 c = mix(hLow, hMid, u); c = mix(c, hTop, smoothstep(0.22, 0.95, d.y));
  return c + hGlow * (0.42 * pow(s, 5.0) + 0.7 * pow(s, 40.0)) + hCore * 1.6 * pow(s, 400.0);
}
/** How light it is against the map's first evening. */
float daylight() { return dot(SUNLIGHT + SKYLIGHT, vec3(0.0915)); }
/** Air between the eye and a thing: thicker low down. */
vec3 air(vec3 c, vec3 P, vec3 eye) {
  vec3 v = P - eye; float d = length(v); v /= max(d, 0.001); float k = 1.0 - exp(-d * uAirK.x * (0.000042 + 0.00005 * exp(-max(min(P.y, eye.y), 0.0) / 420.0)));
  return mix(c, heaven(normalize(vec3(v.x, max(v.y, 0.0) * 0.5 + 0.03, v.z))), k);
}`;
/** What the land is made of at a height, and how much sun and sky gets to a place. */
export const GROUND = /* glsl */ `
uniform sampler2D uLand, uStrata; uniform vec4 uMap; uniform vec4 uSuit, uHead; uniform float uTime;
vec4 place(vec2 p) { return texture2D(uLand, p * uMap.x + uMap.yz); } // normal x, z; sun; sky
vec3 strata(float y) { return texture2D(uStrata, vec2(y / 1700.0 + 0.02, 0.5)).rgb; }
/** The suit in the way of the sun, and under its feet. */
float suitShade(vec3 P) {
  float k = 1.0; for (int i = 0; i < 4; i++) { vec3 s = mix(uSuit.xyz, uHead.xyz, (float(i) + 0.3) / 3.6) - P; float t = dot(s, SUN); if (t < 0.0) continue; float r = 0.16 + t * 0.012; k = min(k, smoothstep(r * 0.55, r + 0.16 + t * 0.02, length(s - SUN * t)) + smoothstep(12.0, 34.0, t)); }
  return k;
}
/** The engine's lamp after dark. uBeamP: where, how strong. */
uniform vec4 uBeamP; uniform vec3 uBeamD;
vec3 beam(vec3 P, vec3 N) { if (uBeamP.w < 0.01) return vec3(0.0); vec3 v = P - uBeamP.xyz; float d = length(v); v /= max(d, 0.1); return vec3(1.0, 0.8, 0.5) * uBeamP.w * smoothstep(0.93, 0.995, dot(v, uBeamD)) * (0.25 + 0.75 * max(dot(N, -v), 0.0)) * 900.0 / (90.0 + d * d); }
/** The shadow of the railway and its train. */
uniform sampler2D uCast; uniform mat4 uCastM; uniform vec2 uCastS;
float hid(vec3 P, vec3 N) {
  vec3 q = (uCastM * vec4(P + N * uCastS.y, 1.0)).xyz; if (any(lessThan(q, vec3(0.01))) || any(greaterThan(q, vec3(0.99)))) return 1.0; float k = 0.0;
  for (int i = 0; i < 9; i++) {
    float t = texture2D(uCast, q.xy + (vec2(float(i % 3), float(i / 3)) - 1.0) * uCastS.x).r;
#ifdef USE_REVERSED_DEPTH_BUFFER
    k += step(t, q.z + 0.0004); // (nearer to the sun = more)
#else
    k += step(q.z - 0.0004, t);
#endif
  } return k / 9.0;
}`;
export const LAND_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP; varying vec3 vN;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`;
export const landFrag = (rich: boolean) => /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}${GROUND}${HOLE}
uniform sampler2DArray uRockA, uRockB; uniform sampler2D uWet; uniform samplerCube uSky;
varying vec3 vP; varying vec3 vN;
vec3 A(vec2 p, float l) { return texture(uRockA, vec3(p, l)).rgb * 4.0; }
vec3 B(vec2 p, float l) { return texture(uRockB, vec3(p, l)).rgb; }
void main() {
#include <logdepthbuf_fragment>
  if (hole(vP)) discard;
  vec3 P = vP, V = P - cameraPosition; float d = length(V); V /= d; vec4 L = place(P.xz); vec2 uv = P.xz * uMap.x + uMap.yz;
  vec3 far = vec3(L.x * 2.0 - 1.0, 0.0, L.y * 2.0 - 1.0); far.y = sqrt(max(1.0 - dot(far, far), 0.02)); if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) far = normalize(vN);
  vec3 N = normalize(mix(normalize(vN), far, smoothstep(180.0, 700.0, d))), G = N;
  float steep = 1.0 - smoothstep(0.60, 0.80, N.y), big = A(P.xz / 610.0, 1.0).g, mid = A(P.xz / 83.0, 2.0).g; float wave = sin(P.x / 173.0 + 0.7) * 4.5 + sin(P.z / 211.0) * 5.5 + sin((P.x + P.z) / 61.0) * 1.3; vec3 col = strata(P.y + wave + (big - 1.0) * 8.0 + (mid - 1.0) * 2.0);
  // the rock itself: layers on the cliffs, stones on the slopes
  vec2 c = abs(N.x) > abs(N.z) ? P.zy : P.xy; vec3 T = abs(N.x) > abs(N.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0), ma = vec3(1.0), mb = vec3(0.5, 0.5, 1.0); float hollow = 1.0;
  if (steep > 0.01) {
    vec3 a = A(c / vec2(9.0, 7.0), 0.0), e = A(c / vec2(47.0, 38.0), 0.0), b = B(c / vec2(9.0, 7.0), 0.0), k = B(c / vec2(47.0, 38.0), 0.0); ma = mix(vec3(dot(a, vec3(0.333))), a, 0.35) * mix(1.0, dot(e, vec3(0.333)), 0.5); mb = vec3((b.xy + k.xy) * 0.5, b.z * k.z);
    ${rich ? `float turnW = smoothstep(0.34, 0.66, min(abs(N.x), abs(N.z)) / max(abs(N.x) + abs(N.z), 1e-3) + 0.16) * 0.5; if (turnW > 0.01) { vec2 o = abs(N.x) > abs(N.z) ? P.xy : P.zy; // between two faces the picture of one goes over into that of the other: no seam, no stretched rock
      vec3 a2 = A(o / vec2(9.0, 7.0), 0.0), e2 = A(o / vec2(47.0, 38.0), 0.0), b2 = B(o / vec2(9.0, 7.0), 0.0), k2 = B(o / vec2(47.0, 38.0), 0.0); ma = mix(ma, mix(vec3(dot(a2, vec3(0.333))), a2, 0.35) * mix(1.0, dot(e2, vec3(0.333)), 0.5), turnW); mb = mix(mb, vec3((b2.xy + k2.xy) * 0.5, b2.z * k2.z), turnW); }` : ''}
    { float bed = P.y + wave + (mid - 1.0) * 1.5, l1 = A(vec2(c.x / 900.0, bed / 64.0), 1.0).g, l2 = A(vec2(c.x / 420.0, bed / 17.0), 2.0).g; ma *= clamp(1.0 + (l1 - 1.0) * 1.1, 0.5, 1.5) * clamp(1.0 + (l2 - 1.0) * 0.9 * (1.0 - smoothstep(500.0, 2200.0, d)), 0.5, 1.5); } // the layers it was laid down in: thick beds and thin ones
    ${rich ? 'float z = 1.0 - smoothstep(20.0, 90.0, d); if (z > 0.0) { vec3 q = A(c / 2.3, 1.0); ma *= mix(1.0, dot(q, vec3(0.333)), 0.7 * z); mb.xy += (B(c / 2.3, 1.0).xy - 0.5) * 0.7 * z; }' : ''}
  }
  vec3 ga = A(P.xz / 3.4, 2.0), gb = B(P.xz / 3.4, 2.0), g2 = A(P.zx / 31.0, 1.0); vec3 gm = mix(vec3(dot(ga, vec3(0.333))), ga, 0.4) * mix(1.0, dot(g2, vec3(0.333)), 0.55); if (steep > 0.99) gm = vec3(1.0);
  float soil = (1.0 - steep) * 0.5 * smoothstep(120.0, 330.0, P.y); col = mix(col, vec3(0.36, 0.205, 0.115), soil) * mix(gm, ma, steep);
  hollow = mix(gb.z, mb.z, steep); vec2 nb = mix(gb.xy, mb.xy, steep) * 2.0 - 1.0; float nk = 1.0 - 0.75 * smoothstep(150.0, 1500.0, d);
  N = normalize(N + (steep > 0.5 ? T * nb.x + vec3(0.0, 1.0, 0.0) * nb.y : vec3(nb.x, 0.0, -nb.y)) * nk * 0.95);
  // from afar: bushes as dots, the forest on the rim
  float dots = A(P.xz / 57.0, 1.0).r * A(P.zx / 19.0, 2.0).g, fade = smoothstep(90.0, 320.0, d); col = mix(col, vec3(0.055, 0.062, 0.028), smoothstep(1.12, 1.5, dots) * (1.0 - steep) * smoothstep(100.0, 300.0, P.y) * 0.75 * fade);
  col = mix(col, vec3(0.022, 0.032, 0.013), smoothstep(0.86, 1.2, dots) * (1.0 - steep) * smoothstep(1230.0, 1310.0, P.y) * (0.35 + 0.55 * fade));
  float wet = texture2D(uWet, uv).r; col *= (1.0 - 0.45 * smoothstep(0.05, 0.4, wet)) * (1.0 - 0.42 * uAirK.y);
  float shade = suitShade(P) * hid(P, G), sun = max(dot(N, SUN), 0.0) * smoothstep(-0.05, 0.15, dot(G, SUN)) * L.z * shade, sky = L.w * mix(0.45, 1.0, hollow) * (0.75 + 0.25 * shade);
  vec3 o = col * (sun * SUNLIGHT + sky * (SKYLIGHT * (0.6 + 0.4 * N.y) + BOUNCE * (1.0 - 0.6 * N.y)));
  o += col * beam(P, N); if (uAirK.y > 0.5 && d < 400.0) { vec3 R = reflect(V, normalize(N + vec3(0.0, 1.5, 0.0))); o += heaven(vec3(R.x, abs(R.y), R.z)) * pow(1.0 - max(dot(-V, N), 0.0), 4.0) * 0.45 * (1.0 - steep) * L.w * smoothstep(400.0, 100.0, d); } // rain on it
  if (wet > 0.3) { // the river: slow, green, the sky in it
    float w = smoothstep(0.35, 0.6, wet), k = 1.0 / (1.0 + d * 0.02); vec2 q = P.xz + vec2(-uTime * 1.6, uTime * 0.5);
    vec2 r = (B(q / 23.0, 1.0).xy - 0.5) * 0.17 * (0.3 + 0.7 * k) + (B(q.yx / 7.0 + uTime * 0.03, 1.0).xy - 0.5) * 0.10 * k; vec3 W = normalize(vec3(r.x, 1.0, r.y)), R = reflect(V, W); R.y = abs(R.y);
    float F = 0.03 + 0.97 * pow(1.0 - max(dot(-V, W), 0.0), 5.0), wall = smoothstep(0.0, 0.42 + 0.35 * (1.0 - L.w), R.y); vec3 m = mix(BOUNCE * vec3(0.278, 0.276, 0.271), min(textureCube(uSky, vec3(-R.x, R.yz)).rgb, vec3(6.0)), wall);
    o = mix(o, mix(vec3(0.026, 0.042, 0.032) * daylight() * (0.5 + 1.6 * L.z), m, F) , w);
    { float sh = smoothstep(0.34, 0.44, wet) * (1.0 - smoothstep(0.50, 0.70, wet)), n = A((q + vec2(uTime * 0.7, 0.0)) / 9.0, 1.0).g * A(q.yx / 3.1, 2.0).g; o = mix(o, vec3(0.62, 0.64, 0.60) * (daylight() * (0.35 + 1.1 * L.z)), smoothstep(1.05, 1.9, n + 0.22 * sh) * sh * 0.5 * (1.0 - smoothstep(250.0, 900.0, d))); } // foam along the banks
  }
  gl_FragColor = vec4(air(o, P, cameraPosition), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export const STONE_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aAt, aTurn; uniform float uFar; varying vec3 vP, vN, vAt; varying vec2 vUv; varying float vH;
vec3 turn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() { float s = aAt.w * smoothstep(uFar, uFar * 0.8, distance(aAt.xyz, cameraPosition)); vP = aAt.xyz + turn(aTurn, position * s); vN = turn(aTurn, normal); vUv = uv; vAt = aAt.xyz; vH = position.y; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
#include <logdepthbuf_vertex>
}`;
export const STONE_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}${GROUND}
uniform sampler2D uA, uB; uniform vec2 uPart; varying vec3 vP, vN, vAt; varying vec2 vUv; varying float vH;
void main() {
#include <logdepthbuf_fragment>
  vec2 t = (fract(vUv) * 0.992 + 0.004) * 0.5 + uPart; vec3 a = texture2D(uA, t).rgb * 4.0, b = texture2D(uB, t).rgb, N = normalize(vN); a = mix(vec3(dot(a, vec3(0.333))), a, 0.12);
  { vec3 px = dFdx(vP), py = dFdy(vP); vec2 ux = dFdx(vUv), uy = dFdy(vUv); vec3 p2 = cross(py, N), p1 = cross(N, px), T = p2 * ux.x + p1 * uy.x, K = p2 * ux.y + p1 * uy.y; float m = inversesqrt(max(max(dot(T, T), dot(K, K)), 1e-12)); vec2 n = b.xy * 2.0 - 1.0; N = normalize(N + (T * n.x + K * n.y) * m * 0.9); }
  vec4 L = place(vAt.xz); vec3 col = mix(strata(vAt.y + 25.0), vec3(0.36, 0.205, 0.115), 0.35) * a; float shade = suitShade(vP);
  vec3 o = col * (max(dot(N, SUN), 0.0) * L.z * shade * SUNLIGHT + L.w * b.z * mix(0.35, 1.0, smoothstep(0.05, 0.4, vH)) * (SKYLIGHT * (0.6 + 0.4 * N.y) + BOUNCE * (1.0 - 0.6 * N.y)));
  gl_FragColor = vec4(air(o, vP, cameraPosition), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export const BUSH_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aAt; attribute vec2 aKind; uniform float uFar, uTime; varying vec3 vP, vAt, vN; varying vec2 vUv;
void main() { // aKind: which bush, turned by
  float s = aAt.w * smoothstep(uFar, uFar * 0.8, distance(aAt.xyz, cameraPosition)), c = cos(aKind.y), n = sin(aKind.y); vec3 p = position; p.x += sin(uTime * 1.7 + aAt.x) * 0.02 * p.y * p.y; p = vec3(p.x * c + p.z * n, p.y, p.z * c - p.x * n);
  vP = aAt.xyz + p * s; vAt = aAt.xyz; vN = normalize(p - vec3(0.0, 0.25, 0.0)); vUv = vec2((aKind.x + uv.x) * 0.25, uv.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
#include <logdepthbuf_vertex>
}`;
export const BUSH_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}${GROUND}
uniform sampler2D uA; varying vec3 vP, vAt, vN; varying vec2 vUv;
void main() {
  vec4 t = texture2D(uA, vUv); vec2 px = fwidth(vUv) * vec2(2048.0, 1024.0); if (t.a * (1.0 + 0.18 * max(log2(max(px.x, px.y)), 0.0)) < 0.45) discard;
#include <logdepthbuf_fragment>
  vec4 L = place(vAt.xz); vec3 N = normalize(vN + vec3(0.0, 0.3, 0.0)), V = normalize(vP - cameraPosition); float in0 = 0.45 + 0.55 * smoothstep(0.0, 0.55, vP.y - vAt.y);
  float sun = (0.55 * max(dot(N, SUN), 0.0) + 0.25 + 0.5 * pow(max(dot(V, SUN), 0.0), 4.0)) * L.z * suitShade(vP);
  vec3 o = t.rgb * vec3(0.92, 0.98, 0.82) * in0 * (sun * SUNLIGHT * 0.85 + L.w * (SKYLIGHT + BOUNCE * 0.6) * 0.5);
  gl_FragColor = vec4(air(o, vP, cameraPosition), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** The sky once, with clouds, for a cube picture. */
export const SKY_FRAG = /* glsl */ `
${AIR}
varying vec3 vP;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vP), c = heaven(d) + starry(d) * uMore.y * vec3(1.0, 1.05, 1.2); float s = max(dot(d, SUN), 0.0);
  if (d.y > 0.015) { // thin high cloud, lit from below its edge
    vec2 q = d.xz / (d.y + 0.09); float m = fbm(q * vec2(0.55, 1.5) + 3.7 + fbm(q * 0.7) * 1.4), k = smoothstep(0.74 - 0.48 * uMore.x, 1.02 - 0.48 * uMore.x, m) * smoothstep(0.015, 0.12, d.y) * mix(0.75, 0.95, smoothstep(0.6, 1.0, uMore.x)), e = smoothstep(0.78, 0.52, m);
    vec3 cl = mix(hShade, hLit, 0.25 + 0.75 * e) * (0.75 + 1.6 * pow(s, 3.0)); c = mix(c, cl, k * (0.45 + 0.55 * e));
  }
  c += hDisc * smoothstep(0.99962, 0.99982, s); gl_FragColor = vec4(c, 1.0);
}`;

/** Railway and train: painted steel, timber, stone. aK: ao, gloss. uSunK: sun on the whole car (its aN.w: a lamp), or -1: baked per vertex in aN.w. */
export const RAIL_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aN, aC; attribute vec2 aK; varying vec3 vP, vN, vL; varying vec4 vC, vK; uniform float uSunK; uniform vec3 uTint;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); bool car = uSunK >= 0.0; vP = w.xyz; vL = position * (car ? 0.001 : 1.0); vN = mat3(modelMatrix) * aN.xyz; vC = vec4(pow(aC.rgb, vec3(2.2)) * uTint, aC.a); vK = vec4(aK, car ? aN.w : 0.0, car ? uSunK : aN.w); gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`;
export const RAIL_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}${GROUND}
uniform sampler2DArray uRockA; uniform float uSunK; varying vec3 vP, vN, vL; varying vec4 vC, vK;
float T(vec2 p, float l) { return dot(texture(uRockA, vec3(p, l)).rgb, vec3(1.333)); }
void main() {
#include <logdepthbuf_fragment>
  vec3 P = vP, V = P - cameraPosition; float d = length(V); V /= d; vec3 N = normalize(vN); vec3 col = vC.rgb, l = vL; float worn = vC.a, gloss = vK.y;
  vec2 c = abs(normalize(vN).y) > 0.7 ? l.xz : vec2(l.x + l.z, l.y); float big = T(c / 5.0, 1.0), mid = T(c / 1.3, 2.0), run = T(vec2(c.x * 1.7, c.y * 0.12), 2.0);
  if (uSunK >= 0.0) { // the train: rust in patches and streaks, dust from below
    float r = smoothstep(0.92, 1.45, big * 0.5 + run * 0.55 + (mid - 1.0) * 0.45 + (worn - 0.5) * 0.35 + 0.12 * (1.0 - vK.x)) * (0.4 + 0.6 * worn); col = mix(vec3(dot(col, vec3(0.33))), col, 0.86) * 0.62; col *= 1.0 - 0.35 * smoothstep(1.0, 1.35, run); col = mix(col * (0.72 + 0.28 * big) * (0.85 + 0.15 * mid), vec3(0.20, 0.085, 0.04) * mid, r * 0.8); gloss *= 1.0 - 0.8 * r;
    float dust = (1.0 - smoothstep(0.4, 2.6, l.y + (big - 1.0) * 1.2)) * 0.30 + 0.14 * max(N.y, 0.0); col = mix(col, vec3(0.24, 0.15, 0.095) * (0.7 + 0.3 * mid), dust * step(vK.z, 0.5)); gloss *= 1.0 - dust;
  } else col *= (0.55 + 0.45 * mid) * (0.7 + 0.3 * big);
  float s = vK.w * hid(P, N), ao = max(vK.x, 0.3), sun = max(dot(N, SUN), 0.0) * s; vec3 o = col * (sun * SUNLIGHT + ao * (SKYLIGHT * (0.6 + 0.4 * N.y) + BOUNCE * (1.0 - 0.6 * N.y)));
  vec3 R = reflect(V, N); float F = (0.04 + 0.96 * pow(1.0 - max(dot(-V, N), 0.0), 5.0)) * gloss; vec3 m = R.y > 0.0 ? heaven(R) : BOUNCE * 0.43; o = mix(o, m * ao, F); vec3 H = normalize(SUN - V); o += SUNLIGHT * s * gloss * pow(max(dot(N, H), 0.0), 90.0) * 0.9;
  o += col * beam(P, N) * step(uSunK, -0.5);
  o += vK.z * vec3(2.6, 2.1, 1.3) * step(0.5, vK.z);
  gl_FragColor = vec4(air(o, P, cameraPosition), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** Exhaust and the headlight's glow: discs that face the eye. aLook: size (m), how dense, 1: light. */
export const PUFF_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aLook; varying vec3 vP; varying vec2 vLook; uniform float uHigh;
void main() { vP = position; vLook = aLook.yz; vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = min(aLook.x * projectionMatrix[1][1] * uHigh * 0.5 / max(-v.z, 0.5), 480.0);
#include <logdepthbuf_vertex>
}`;
export const PUFF_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}
varying vec3 vP; varying vec2 vLook;
void main() {
#include <logdepthbuf_fragment>
  float r = length(gl_PointCoord - 0.5) * 2.0, a = max(1.0 - r, 0.0); a *= a * vLook.x; if (a < 0.004) discard;
  gl_FragColor = vec4(vLook.y > 0.5 ? vec3(1.5, 1.05, 0.55) : air(vec3(0.045, 0.038, 0.034) * min(daylight(), 1.2), vP, cameraPosition), 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, vLook.y > 0.5 ? 0.0 : a);
}`;
