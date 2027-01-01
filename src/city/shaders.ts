// Shaders of the city. The window grid, frames, blinds, rooms behind the glass, weathering, sun in the panes, paving,
// turf and ripples are those of Procedural New York's materials.js (Yong Su, aiaal03; MIT, see THIRD_PARTY_NOTICES.md),
// with its night, photo and abstract-model parts left out. The light is computed here instead of by three's standard
// material: one sun, sky and bounce light, the city's shadow texture (shade.ts) and one cube map, to stay light on phones.
import { HIDDEN } from './hidden';
import { LAMP_SCALE, LAYER_DETAIL, LAYER_SCALE, TILE, TILE_SPAN, WALK_H } from './constants';

const f = (v: number) => v.toFixed(4);
/** 0..1, a pattern that fades things in and out without blending. */
const DITHER = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
const NOISE = /* glsl */ `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
// Anti-aliased box [a, b] in x with filter width w.
float box(float x, float a, float b, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
`;
/** Whether a tile is drawn in detail (0..1 while it fades in). */
export const TILE_FADE = /* glsl */ `
float tileFade(vec2 xz) { return texelFetch(uTiles, clamp(ivec2(floor(xz / ${f(TILE)})) + ${TILE_SPAN / 2}, 0, ${TILE_SPAN - 1}), 0).r; }
`;
const TILES = `
uniform sampler2D uTiles;
${TILE_FADE}`;
/** White balance, contrast around middle grey, saturation: the last thing before the air. The sky is drawn with it already. */
export const GRADE = /* glsl */ `
uniform vec3 uGain; uniform vec2 uTone;
vec3 grade(vec3 c) {
  c = 0.18 * pow(max(c * uGain, vec3(0.0)) / 0.18, vec3(uTone.x));
  return max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, uTone.y), vec3(0.0));
}
`;
/** The painted sky (dusk, night). */
export const SKY_VERT = 'varying vec3 vDir; void main() { vDir = (modelMatrix * vec4(position, 0.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export const skyFrag = () => /* glsl */ `
varying vec3 vDir;
uniform vec3 uTop, uMid, uLow, uGlow, uCloud, uAt; uniform vec2 uStuff; // clouds, stars
${NOISE}${GRADE}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir); float h = max(d.y, 0.0), west = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(uAt.xz));
  vec3 low = mix(uLow, uGlow, pow(west, 5.0)), mid = mix(uMid, mix(uMid, uGlow, 0.3), pow(west, 3.0));
  vec3 c = mix(low, mid, smoothstep(0.0, 0.16, h)); c = mix(c, uTop, smoothstep(0.08, 0.85, h));
  float cover = smoothstep(1.0 - uStuff.x, 1.25 - uStuff.x * 0.6, fbm(d.xz / (h + 0.16) * 1.1 + 7.0) * 1.35) * smoothstep(0.02, 0.2, h);
  if (uStuff.y > 0.0) {
    vec3 a = abs(d), q = a.x > a.y && a.x > a.z ? vec3(d.yz / a.x, 1.0 + step(0.0, d.x)) : a.y > a.z ? vec3(d.xz / a.y, 3.0) : vec3(d.xy / a.z, 5.0 + step(0.0, d.z));
    vec2 g = q.xy * 150.0, i = floor(g); float r = hash12(i + q.z * 57.0);
    vec2 o = vec2(hash12(i + 3.1), hash12(i + 8.7)) * 0.6 + 0.2;
    c += step(0.986, r) * (1.0 - smoothstep(0.05, 0.28, length(fract(g) - o))) * pow(hash12(i + 21.0), 3.0) * mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.82, 1.0), hash12(i + 33.0)) * smoothstep(0.08, 0.4, h) * uStuff.y * 0.9;
  }
  c = mix(c, uCloud * (0.75 + 1.1 * pow(west, 4.0)) * (0.7 + 0.5 * (1.0 - h)), cover * 0.75);
  gl_FragColor = vec4(grade(c), 1.0);
}`;
/** What the rain needs to be lit by the lamps. */
export const LIGHT_PARS = /* glsl */ `
uniform vec3 uAir; uniform float uLights; uniform vec4 uLampAt[6];
vec3 lampLight(vec3 p, vec3 n) { if (uLights < 0.3) return vec3(0.0); float s = 0.0; for (int i = 0; i < 6; i++) { vec3 v = uLampAt[i].xyz - p; float d2 = dot(v, v); s += uLampAt[i].w * 0.6 / (1.0 + 0.16 * d2) * smoothstep(400.0, 100.0, d2); } return vec3(1.0, 0.74, 0.48) * s; }
`;
export const LIGHT = /* glsl */ `
uniform vec3 uSun, uSunCol, uSkyCol, uBounce, uLamp;
uniform float uLights;
float gLow = 0.0; // how near the lit street a point is, set by lightAt
${GRADE}uniform samplerCube uEnv, uSky;
uniform sampler2D uShade;
uniform vec4 uShadeRect; // min x, min z, 1 / size, how much of it there is
uniform float uHaze, uAirTop, uWet;
uniform sampler2D uSuitMap; uniform mat4 uSuitMat; uniform vec4 uSuit; // position, strength
vec2 shadeAt(vec2 p) {
  vec2 uv = (p - uShadeRect.xy) * uShadeRect.z, e = smoothstep(vec2(0.0), vec2(0.06), uv) * (1.0 - smoothstep(vec2(0.94), vec2(1.0), uv));
  float in01 = e.x * e.y * uShadeRect.w;
  return mix(vec2(0.0, 14.0), texture2D(uShade, uv).rg, in01);
}
// Share of the sun and of the sky a surface point gets.
vec2 lightAt(vec3 p, vec3 n) {
  gLow = exp(-max(p.y, 0.0) / 8.0);
  vec2 s = shadeAt(p.xz + n.xz * 3.2);
  float sun = smoothstep(-0.9, 0.7, p.y + 0.5 * n.y - s.x), sky = mix(0.42, 1.0, exp(-max(s.y * 1.35 - p.y, 0.0) / 30.0));
  return vec2(sun, sky);
}
float suitShadow(vec3 p) {
  if (uSuit.w <= 0.0) return 1.0;
  vec4 q = uSuitMat * vec4(p, 1.0);
  if (any(greaterThan(abs(q.xy), vec2(1.0))) || dot(p - uSuit.xyz, uSun) > 0.0) return 1.0;
  // softer the further the shadow has fallen
  vec2 uv = q.xy * 0.5 + 0.5, e = vec2(clamp(distance(p, uSuit.xyz) * 0.0045, 0.003, 0.03), 0.0); vec4 b = vec4(texture2D(uSuitMap, uv + e).a, texture2D(uSuitMap, uv - e).a, texture2D(uSuitMap, uv + e.yx).a, texture2D(uSuitMap, uv - e.yx).a); e *= 0.7;
  float s = texture2D(uSuitMap, uv).a * 2.0 + dot(b, vec4(1.0)) + texture2D(uSuitMap, uv + e.xx).a + texture2D(uSuitMap, uv - e.xx).a + texture2D(uSuitMap, uv + vec2(e.x, -e.x)).a + texture2D(uSuitMap, uv + vec2(-e.x, e.x)).a;
  return 1.0 - uSuit.w * s * 0.1;
}
uniform vec4 uFeet[2]; // where the soles are
// What the suit takes from the light of the sky on the ground: also there in the shade, darkest where the feet touch.
float suitTouch(vec3 p) {
  if (uSuit.w <= 0.0) return 1.0;
  vec2 q = p.xz - uSuit.xz; float a = 1.0 - 0.42 * exp(-dot(q, q) * 1.7) * clamp(1.8 - (uSuit.y - p.y), 0.0, 1.0);
  for (int i = 0; i < 2; i++) { vec3 v = p - uFeet[i].xyz; float h = max(-v.y, 0.0); a *= 1.0 - 0.85 * exp(-dot(v.xz, v.xz) / (0.035 + h * 0.12)) * exp(-h * 5.0); }
  return a;
}
uniform vec4 uLampAt[6]; // the street lamps next to the suit: where, how bright
vec3 lampLight(vec3 p, vec3 n) {
  if (uLights < 0.3) return vec3(0.0);
  float s = 0.0; for (int i = 0; i < 6; i++) { vec3 v = uLampAt[i].xyz - p; float d2 = dot(v, v); s += uLampAt[i].w * max(dot(n, v) * inversesqrt(d2) * 0.8 + 0.2, 0.0) / (1.0 + 0.16 * d2) * smoothstep(400.0, 100.0, d2); }
  return vec3(1.0, 0.74, 0.48) * s * 2.6;
}
vec3 leafTone(vec3 a) { return mix(vec3(dot(a, vec3(0.25, 0.68, 0.07))), a, 0.5) * vec3(0.92, 0.82, 0.7); } // street trees as photographs of New York have them: dull olive, not green paint
vec3 lit(vec3 albedo, vec3 n, vec2 l) {
  vec3 amb = (uSkyCol * (0.55 + 0.45 * n.y) + uBounce * (0.5 - 0.35 * n.y)) * l.y;
  return albedo * (uSunCol * max(dot(n, uSun), 0.0) * l.x + amb + uLamp * gLow * (0.75 + 0.25 * n.y));
}
// Air between the eye and the point: it takes on the sky just above the horizon in that direction.
vec3 hazed(vec3 c, vec3 p) {
  c = grade(c);
  vec3 v = p - cameraPosition; float d = length(v); v /= d;
  float low = exp(-max(0.5 * (p.y + cameraPosition.y), 0.0) / uAirTop), a = 1.0 - exp(-pow(d * uHaze * mix(uAirTop > 1000.0 ? 0.6 : 0.12, 1.0, low), 1.5));
  a = max(a, smoothstep(3600.0, 5900.0, d));
  float k = smoothstep(2500.0, 5800.0, d); // at the edge of sight exactly the sky behind it
  vec3 air = textureLod(uSky, vec3(v.x, clamp(v.y, mix(0.05, 0.008, k), 0.4), v.z), 4.0 - 3.5 * k).rgb * mix(mix(vec3(1.0, 0.965, 0.92), vec3(1.0), uLights), vec3(1.0), k);
  return mix(c, air, min(a, 1.0));
}
`;
// Depth. The scene uses a logarithmic depth buffer, which three writes per pixel; that keeps the graphics card from skipping
// what is hidden before it shades it. Things made of small enough triangles for their distance get the same depth per
// vertex instead (far buildings, trees, cars, and the ground, which is a fan around the camera pushed back by a hair).
const VDEPTH = (behind = '0.0') => /* glsl */ `gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w * (1.0 + ${behind}))) * logDepthBufFC - 1.0) * gl_Position.w;`;
const VDEPTH_PARS = 'uniform float logDepthBufFC;';
const OUT = /* glsl */ `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`;
/** Behind a wall: a plain tone (seen at most through a gap thinner than a point) and no more work. */
const BEHIND = (c: string) => `if (hidden(vPos)) { gl_FragColor = vec4(hazed(${c} * uSkyCol * 0.6, vPos), 1.0); ${OUT} return; }`;
const SURF = /* glsl */ `
uniform sampler2DArray uSurf, uFac, uFacN; uniform float uCells; // facades: bays per picture
const float SCALE[10] = float[10](${LAYER_SCALE.map(f).join(', ')});
const float DETAIL_OF[10] = float[10](${LAYER_DETAIL.map(f).join(', ')});
`;

// ---------------------------------------------------------------- facade
const FACADE_VARYINGS = (io: string) => /* glsl */ `
${io} vec3 vPos;
${io} vec2 vUv2;
flat ${io} vec3 vN;
flat ${io} vec3 vCol;
flat ${io} vec4 vDims; // height, floor height, bay width (m), seed 0..4095
flat ${io} vec4 vCode; // category, layer, kind, old
flat ${io} float vFade;
`;
/** Near buildings: meshed by the worker (mesh.ts). */
export const NEAR_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${TILES}
attribute vec2 aUv; attribute vec4 aDims; attribute vec4 aCode; attribute vec3 aCol; attribute vec3 aN;
uniform float uFade;
${FACADE_VARYINGS('varying')}
void main() {
  vPos = position; vUv2 = aUv; vN = aN; vCol = aCol * aCol;
  vDims = vec4(aDims.x * 0.1, aDims.y * 0.01, aDims.z * 0.01, aDims.w);
  vCode = vec4(mod(aCode.x, 8.0), aCode.y, aCode.z, step(8.0, aCode.x));
  vFade = uFade;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
/** Far buildings: one box per building, its walls laid out as in mesh.ts. */
export const FAR_VERT = /* glsl */ `
#include <common>
${VDEPTH_PARS}
${TILES}
attribute vec4 iBox; attribute vec2 iTop; attribute vec4 iWall; attribute vec4 iRoof; attribute vec4 iInfo;
${FACADE_VARYINGS('varying')}
const float BAYS[6] = float[6](3.4, 3.3, 3.2, 3.0, 3.4, 1.5);
void main() {
  int slot = int(iTop.y + 0.5); // the tile that draws its building, which may not be the one it stands in
  float fade = texelFetch(uTiles, ivec2(slot % ${TILE_SPAN}, slot / ${TILE_SPAN}), 0).r;
  vFade = -fade;
  if (fade > 0.995) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } // drawn in detail
  vec3 to = vec3(cameraPosition.x > iBox.x ? 1.0 : -1.0, 1.0, cameraPosition.z > iBox.y ? 1.0 : -1.0), q = position * to, nn = normal * to; // the sides that can be seen
  bool roof = normal.y > 0.5;
  float cat = mod(iInfo.x, 8.0), old = step(8.0, iInfo.x), h = iTop.x, up = roof ? h : h + (cat < 0.5 ? 0.3 : h > 30.0 ? 1.1 : 0.7);
  vec3 p = vec3(iBox.x + q.x * iBox.z, q.y * up, iBox.y + q.z * iBox.w);
  vec2 d = vec2(nn.z, -nn.x);
  float halfLen = abs(nn.x) > 0.5 ? iBox.w : iBox.z, len = halfLen * 2.0, n = len < 1.8 ? 0.0 : max(1.0, floor(len / BAYS[int(cat)] + 0.5));
  vPos = p; vN = nn;
  vUv2 = vec2((dot(vec2(q.x, q.z), d) * 0.5 + 0.5) * n, p.y);
  vCol = roof ? iRoof.rgb * iRoof.rgb : iWall.rgb * iWall.rgb;
  vDims = vec4(h, clamp(h / iInfo.y, 2.5, 6.0), roof || n < 0.5 ? 0.0 : len / n, iInfo.z + iInfo.w * 256.0);
  vCode = vec4(cat, roof ? 5.0 : iWall.a * 255.0, roof ? 1.0 : 0.0, old);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  ${VDEPTH()}
}`;
/** `detail`: 2 textures, reliefs and rooms behind the windows; 1 textures; 0 far away. */
export const facadeFrag = (detail: 0 | 1 | 2) => /* glsl */ `
#define DETAIL ${detail}
#include <common>
${detail ? '#include <logdepthbuf_pars_fragment>' : ''}
${NOISE}${LIGHT}${HIDDEN}
${detail ? SURF : ''}
// Facade pictures (scripts/city/facades.py): which one a building wears (-1: none, its windows are drawn here), the light of its wall.
const vec3 MEAN[6] = vec3[6](vec3(0.299, 0.230, 0.194), vec3(0.152, 0.125, 0.108), vec3(0.136, 0.134, 0.126), vec3(0.162, 0.129, 0.117), vec3(0.105, 0.105, 0.106), vec3(0.078, 0.084, 0.093));
int facOf(float cat, float old, float seed) {
  float k = fract(seed * 91.7);
  if (cat > 0.5 && cat < 2.5) return k < 0.42 ? 0 : k < 0.62 ? 1 : k < 0.74 ? 2 : -1;
  if (cat > 2.5 && cat < 3.5) return old > 0.5 ? (k < 0.4 ? 0 : k < 0.6 ? 2 : k < 0.8 ? 4 : -1) : k < 0.28 ? 3 : k < 0.52 ? 4 : k < 0.68 ? 5 : k < 0.8 ? 2 : -1;
  if (cat > 3.5 && cat < 4.5) return k < 0.3 ? 4 : k < 0.5 ? 0 : -1;
  return -1;
}
const float WEAR = 1.9; // how dirty the city is
${FACADE_VARYINGS('varying')}
void main() {
  // tiles fade in as the far boxes fade out: complementary dots
  if (vFade < 0.995 && vFade > -0.995 && vFade != 0.0) {
    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    if (vFade > 0.0 ? ign >= vFade : ign < -vFade) discard;
  }
${detail ? '  #include <logdepthbuf_fragment>' : ''}
  ${BEHIND('vCol')}
  vec3 gN = vN, gT = abs(gN.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), gN)), gB = cross(gN, gT);
  float height = vDims.x, floorH = vDims.y, cellW = vDims.z, sid = floor(vDims.w + 0.5), seed = sid / 4096.0, cat = floor(vCode.x + 0.5), kind = floor(vCode.z + 0.5);
  int layer = int(vCode.y + 0.5);
  float u = vUv2.x, v = vUv2.y;
  vec2 st = vec2(dot(vPos, gT), dot(vPos, gB));
  vec3 V = normalize(vPos - cameraPosition), n = gN;
  vec3 wall = vCol;

  // ---- an old building: stone base, bands, lighter top storey under the cornice
  if (kind < 0.5 && vCode.w > 0.5) {
    float w = max(fwidth(v), 0.01), base = min(2.0, floor(height / floorH * 0.3 + 0.7)) * floorH;
    vec3 stone = mix(vec3(0.42, 0.38, 0.31), vec3(0.36, 0.34, 0.31), fract(seed * 7.7));
    float b1 = 1.0 - smoothstep(base - w, base + w, v), b2 = box(v, base - 0.1, base + 0.45, w) + box(v, height - floorH - 0.25, height - floorH + 0.15, w);
    if (height > 16.0) wall = mix(wall, stone, b1 * 0.85);
    wall = mix(wall, stone * 1.1, clamp(b2, 0.0, 1.0) * 0.8 * (1.0 - smoothstep(0.4, 2.0, w)));
  }
#if DETAIL > 0
  vec3 tx = texture(uSurf, vec3(st / SCALE[layer], float(layer))).rgb, plain = wall;
  vec2 fuv = vec2(u, -v / floorH) / uCells, fdx = dFdx(fuv), fdy = dFdy(fuv); // (sampled inside a branch below)
  wall *= mix(1.0, tx.b * 2.0, DETAIL_OF[layer]);
#endif
  wall *= 0.9 + 0.2 * vnoise(st * 0.11 + seed * 50.0);
  float rough = 0.0; // unused by plain walls: they are matt
  // weathering: rain streaks, a dirty base, run-off under the roofline
  if (kind < 0.5) {
    float streak = vnoise(vec2(st.x * 2.2, st.y * 0.13 + seed * 40.0));
    wall *= 1.0 - (smoothstep(0.55, 0.95, streak) * 0.1 + (1.0 - smoothstep(0.0, 1.6, v)) * 0.12 + smoothstep(height - 2.5, height, v) * streak * 0.14);
  } else if (kind < 1.5) wall *= 0.82 + 0.36 * vnoise(st * 0.35 + seed * 90.0);   // patched roofs
#if DETAIL > 1
  vec2 tn = tx.rg * 2.0 - 1.0; tn.y = -tn.y;
  n = normalize(gN + (gT * tn.x + gB * tn.y) * 0.7 * (1.0 - smoothstep(60.0, 160.0, distance(cameraPosition, vPos))));
#endif
  vec3 albedo = wall, emis = vec3(0.0), glassTint = vec3(0.0);
#if DETAIL > 0
  if (kind < 0.5 && cat < 4.5 && v < floorH) { // the ground storey: a plinth and, on masonry, grooves between the courses
    float gw = max(fwidth(v), 0.004), cut = (1.0 - smoothstep(0.02, 0.02 + gw, abs(fract(v / 0.62) - 0.5) * 0.62)) * (1.0 - smoothstep(0.05, 0.3, gw)) * step(1.0, v);
    albedo *= 1.0 - 0.4 * cut * vCode.w; albedo = mix(albedo, vec3(0.2, 0.19, 0.175) * (0.8 + 0.4 * vnoise(st * 1.3)), 1.0 - smoothstep(0.7 - gw, 0.7 + gw, v));
  }
#endif
  int fac = kind < 0.5 && cellW > 0.5 && v >= floorH && v < height - 0.9 ? facOf(cat, vCode.w, seed) : -1;
  float pane = 0.0, wash = 0.0, headShade = 1.0, farK = 1.0;
  vec3 paneN = gN;
  vec2 room = vec2(0.0);
  vec3 open3 = vec3(0.2, 0.8, 0.29); // the window in its bay: left, right, sill

  if (kind < 0.5 && cellW > 0.5) {
    float fyAll = v / floorH, row = floor(fyAll), col = floor(u);
    room = vec2(col + mod(sid, 61.0) * 17.0, row + mod(sid, 53.0) * 13.0);
    float fx = fract(u), fy = fract(fyAll), wx = max(fwidth(u), 1e-4), wy = max(fwidth(fyAll), 1e-4);
    float far = smoothstep(0.3, 0.8, max(wx, wy)); farK = far;       // the grid aliases far away
    // window rectangle within one bay: [x0, x1] x [y0, y1]
    vec4 r = vec4(0.14, 0.86, 0.3, 0.82);
    if (cat < 0.5) r = vec4(0.26, 0.74, 0.3, 0.8);
    else if (cat < 2.5) r = fract(seed * 13.3) < 0.6 ? vec4(0.24, 0.76, 0.28, 0.8) : r;   // New York: sash windows, set apart
    else if (cat < 3.5) r = vCode.w > 0.5 ? vec4(0.18, 0.82, 0.26, 0.82) : r;
    else if (cat < 4.5) r = vec4(0.16, 0.84, 0.3, 0.8);
    else r = vec4(0.0, 1.0, 0.26, 1.0);                             // curtain wall: glass above a spandrel
    bool shop = row < 0.5 && cat > 1.5 && cat < 3.5;
    if (shop) r = vec4(0.05, 0.95, 0.03, 0.8);
    bool door = !shop && row < 0.5 && cat < 4.5 && mod(col + sid, cat < 0.5 ? 2.0 : 5.0) < 0.5;
    if (door) r = vec4(0.5 - min(0.34, 0.75 / cellW), 0.5 + min(0.34, 0.75 / cellW), 0.02, min(0.86, 2.6 / floorH));
    float valid = step(0.0, v) * step(v, height - 0.9);
    if (fac >= 0) r = fac == 5 ? vec4(0.2, 0.8, 0.38, 0.85) : vec4(0.13, 0.87, 0.18, 0.85);
    if (cat < 2.5 && !shop && !door && fac < 0) valid *= step(0.08, hash12(room + 41.0));
    open3 = r.xyz;
    float share = (r.y - r.x) * (r.w - r.z);
    float inWin = mix(box(fx, r.x, r.y, wx) * box(fy, r.z, r.w, wy), share, far) * valid;
    // frame and mullions, in metres from the window's edge
    vec2 wmin = vec2(r.x * cellW, r.z * floorH), wmax = vec2(r.y * cellW, r.w * floorH), pm = vec2(fx * cellW, fy * floorH);
    float edge = min(min(pm.x - wmin.x, wmax.x - pm.x), min(pm.y - wmin.y, wmax.y - pm.y));
    float fw = cat > 4.5 ? 0.045 : 0.065, ew = max(fwidth(edge), 1e-4), frame = 1.0 - smoothstep(fw - ew, fw + ew, edge);
    if (cat < 2.5 && !shop) frame = max(frame, box(fy, (r.z + r.w) * 0.5 - 0.012, (r.z + r.w) * 0.5 + 0.012, wy));   // sash bar
    else {
      float panes = max(1.0, floor((wmax.x - wmin.x) / 1.25 + 0.5)), mx = fract((pm.x - wmin.x) / (wmax.x - wmin.x) * panes), mw = 0.03 * panes / (wmax.x - wmin.x);
      frame = max(frame, panes > 1.5 ? 1.0 - box(mx, mw, 1.0 - mw, max(fwidth(mx), 1e-4)) : 0.0);
    }
    frame *= 1.0 - far;
    pane = inWin * (1.0 - frame);
    // dark spandrels under the windows of some office blocks: the piers run up in one line
    if (cat > 2.5 && cat < 3.5 && fract(seed * 5.3) < 0.5 && !shop) albedo *= 1.0 - 0.45 * box(fx, r.x, r.y, wx) * (1.0 - inWin) * valid * (1.0 - far * 0.6);

#if DETAIL == 0
    if (fac >= 0) { const vec3 G = vec3(0.333); albedo = mix(albedo, MEAN[fac] / dot(MEAN[fac], G) * dot(albedo, G), 0.45); } // the same colour as near by
#else
    vec4 ft = vec4(0.0);
    if (fac >= 0) {
      // another cut of the picture for every building, and any of its windows in each opening
      vec2 cut = vec2(hash12(vec2(sid, 3.0)), hash12(vec2(sid, 8.0)));
      if (fx > r.x && fx < r.y && fy > r.z && fy < r.w) cut = vec2(hash12(room + 3.7), hash12(room + 18.2));
      fuv += floor(cut * uCells) / uCells;
      ft = textureGrad(uFac, vec3(fuv, float(fac)), fdx, fdy); ft.rgb = pow(ft.rgb, vec3(2.2));
      vec2 nx = textureGrad(uFacN, vec3(fuv, float(fac)), fdx, fdy).rg * 2.0 - 1.0;
      const vec3 G = vec3(0.333); vec3 mean = MEAN[fac];
      float dirt = dot(albedo, G) / max(dot(plain * mix(1.0, tx.b * 2.0, DETAIL_OF[layer]), G), 1e-3);
      albedo = mix(ft.rgb / dot(mean, G) * dot(plain, G), ft.rgb / mean * plain, 0.55) * dirt; // the picture's own light and dark in the building's own colour
      pane = ft.a; inWin = max(pane, inWin * 0.999); frame = 1.0 - pane;
      n = normalize(gN + (gT * nx.x + gB * nx.y) * 0.9 * (1.0 - far));
    }
#endif
    float rh = hash12(room);
    vec3 interior = mix(vec3(0.74, 0.69, 0.6), vec3(0.6, 0.63, 0.68), rh);
    float blind = step(0.5, hash12(room + 7.7)) * hash12(room + 3.1), wyLocal = (fy - r.z) / (r.w - r.z);
#if DETAIL > 1
    // interior mapping: the view ray against a room behind the glass
    vec3 rd = vec3(dot(V, gT) / cellW, dot(V, gB) / floorH, dot(V, gN) / 4.5) + vec3(1e-5, 1e-5, 0.0), ro = vec3(fx, fy, 0.0);
    vec2 tA = (step(0.0, rd.xy) - ro.xy) / rd.xy;
    float tz = -1.0 / min(rd.z, -1e-4), tHit = min(min(tA.x, tA.y), tz), sh = 0.62;
    vec3 hp = ro + rd * tHit;
    if (tHit == tz) sh = 0.5 + 0.28 * step(0.42, hp.y); else if (tHit == tA.y) sh = rd.y > 0.0 ? 1.0 : 0.38;
    interior *= sh * mix(1.0, 0.5, clamp(-hp.z, 0.0, 1.0));
#else
    interior *= 0.5 + 0.2 * rh;
#endif
    if (!shop && wyLocal > 1.0 - blind * 0.85) interior = mix(vec3(0.8, 0.78, 0.72), vec3(0.68, 0.7, 0.74), rh) * 0.75;
    interior = mix(interior, vec3(0.42, 0.42, 0.4), far);
    glassTint = cat > 4.5 ? mix(vec3(0.34, 0.46, 0.54), vec3(0.46, 0.5, 0.5), fract(seed * 5.7)) : vec3(0.2, 0.22, 0.24);
    vec3 frameCol = fract(seed * 3.3) < 0.5 ? vec3(0.06, 0.065, 0.07) : vec3(0.42, 0.43, 0.42);
    ${detail ? 'if (fac < 0) ' : ''}albedo = mix(albedo, frameCol, inWin * frame);
    if (door) { interior *= 0.5; frame = max(frame, inWin * box(fx, 0.5 - 0.04 / cellW, 0.5 + 0.04 / cellW, wx)); pane = inWin * (1.0 - frame); }
    float day = (1.0 - 0.94 * uLights) * (shop ? 0.32 : cat > 4.5 ? 0.07 : 0.14), share2 = mix(0.14, cat > 2.5 ? (hash12(vec2(row, sid) + 51.0) < 0.3 ? 0.85 : 0.22) : 0.36, uLights) * (row > 0.5 || !shop ? 1.0 : 4.0);
    float on = mix(step(1.0 - share2, hash12(room + 23.0)), 0.0, far);
    vec3 bulb = cat > 2.5 && !shop ? mix(vec3(1.0, 0.78, 0.5), vec3(0.8, 0.9, 0.95), pow(hash12(vec2(row, sid) + 5.0), 1.5)) : mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.8, 0.54), rh); // homes warm, offices whiter
    bulb *= 0.4 + 0.8 * hash12(room + 71.0);
    if (far > 0.0 && uLights > 0.0) { // too far for single windows: groups of them, as big as a pixel, a few bright and most dark, so that a building still glitters
      vec2 lod = max(log2(max(vec2(wx, wy) * 1.25, 1.0)), 0.0), at = vec2(mod(sid, 61.0) * 17.0, mod(sid, 53.0) * 13.0); float glit = 0.0, k = fract(max(lod.x, lod.y)); // (two sizes, one fading into the other)
      for (int i = 0; i < 2; i++) { vec2 e = exp2(floor(lod + (lod.x > lod.y ? vec2(0.0, lod.x - lod.y) : vec2(lod.y - lod.x, 0.0)) * 0.6) + float(i)); float hs = hash12(floor(vec2(u, fyAll) / e) + at + e * 3.0), h4 = hs * hs * hs * hs; glit += h4 * h4 * (i == 0 ? 1.0 - k : k); }
      on += far * min(share2, 1.0) * uLights * (0.1 + 8.0 * glit) * (0.6 + 0.8 * fract(seed * 23.7)); float h2 = fract(seed * 61.3 + 0.35 * hash12(floor(vec2(u, fyAll) / 4.0) + at)); bulb = mix(bulb, h2 < 0.6 ? vec3(1.0, 0.6, 0.27) : h2 < 0.85 ? vec3(1.0, 0.8, 0.52) : vec3(0.85, 0.94, 1.0), far);
    }
    on *= 1.0 + 1.1 * uLights * smoothstep(120.0, 700.0, distance(cameraPosition, vPos));
#if DETAIL > 0
    if (fac > 2) { interior = ft.rgb * mix(5.0, 7.0, uLights); day = 0.3 * (1.0 - 0.94 * uLights); }
#endif
    emis = pane * interior * (day + on * mix(vec3(0.55, 0.42, 0.26), bulb * 1.6, uLights));
    // each pane sits a little out of true
    float tilt = 0.012 * (1.0 - far);
    paneN = normalize(gN + gT * (hash12(room + 5.1) - 0.5) * tilt + gB * (hash12(room + 9.4) - 0.5) * tilt);
    wash = hash12(room + 15.7);
    headShade = 1.0 - 0.45 * inWin * (1.0 - smoothstep(0.0, 0.3, wmax.y - pm.y)) * (1.0 - far);  // the lintel shades the top
    albedo *= 1.0 - 0.4 * box(pm.y, wmin.y - 0.14, wmin.y, max(fwidth(pm.y), 1e-3)) * box(fx, r.x - 0.02, r.y + 0.02, wx) * (1.0 - far) * step(cat, 4.5) * valid; // shade under the sill
    if (shop) { // awnings and fascias over the shopfronts: canvas colours, no lettering
      float sign = box(fy, 0.8, 0.95, wy) * box(fx, 0.03, 0.97, wx) * valid * step(0.25, hash12(vec2(floor(col / 2.0), sid) + 57.0)) * (1.0 - far);
      float k = hash12(vec2(floor(col / 2.0), sid) + 71.0);
      albedo = mix(albedo, k < 0.3 ? vec3(0.02, 0.09, 0.06) : k < 0.5 ? vec3(0.03, 0.04, 0.09) : k < 0.7 ? vec3(0.16, 0.02, 0.025) : k < 0.85 ? vec3(0.32, 0.29, 0.22) : vec3(0.03), sign);
    }
  }
#if DETAIL == 0
  if (kind < 0.5) albedo *= 1.0 - 0.11 * WEAR * mix(0.4, 1.0, vCode.w) * (0.55 + 0.75 * fract(seed * 37.1)) * (cat > 4.5 ? 0.25 : 1.0);
#else
  // Weather and years: every building its own amount, an old one more. Soot in broad clouds and under the roofline, rain
  // carrying dirt down from the corners of the sills, salt bleeding out of the masonry, walls patched with other bricks, dusty panes.
  if (kind < 0.5) {
    float W = WEAR * mix(0.4, 1.0, vCode.w) * (0.55 + 0.75 * fract(seed * 37.1)) * (cat > 4.5 ? 0.25 : 1.0);
    vec2 q = st + seed * vec2(310.0, 170.0);
    float cloud = vnoise(q * vec2(0.09, 0.05)) * 0.6 + vnoise(q * vec2(0.31, 0.17)) * 0.4, fine = vnoise(q * vec2(3.1, 0.7));
    float soot = smoothstep(0.42, 0.85, cloud + 0.12 * (fine - 0.5)) * 0.5;
    soot += (1.0 - smoothstep(0.0, 7.0, height - v)) * smoothstep(0.25, 0.8, vnoise(vec2(q.x * 0.9, q.y * 0.08))) * 0.55; // from under the cornice
    soot += (1.0 - smoothstep(0.4, 4.5, v)) * 0.35; // the street
    if (cellW > 0.5 && v > floorH) {
      float fx = fract(u), fy = fract(v / floorH), id = hash12(room + 77.0), sill = open3.z; vec2 half2 = open3.xy;
      float below = fy < sill ? sill - fy : sill - fy + 1.0; // storeys under the sill above
      float wob = (vnoise(vec2(q.x * 0.6, q.y * 1.4)) - 0.5) * 0.05, wd = 0.035 + 0.05 * below;
      float run = max(1.0 - smoothstep(0.0, wd, abs(fx - half2.x + wob)), (1.0 - smoothstep(0.0, wd, abs(fx - half2.y + wob))) * step(0.3, id));
      soot += run * (0.6 + 0.4 * fine) * exp(-below * 2.8) * step(0.3, id) * (cat > 4.5 ? 0.0 : 0.95) * (1.0 - farK);
      soot += box(fx, half2.x, half2.y, 0.02) * exp(-below * 9.0) * 0.4 * (1.0 - farK);
    }
    vec3 grime = mix(vec3(0.30, 0.27, 0.235), vec3(0.17, 0.16, 0.15), cloud);
    albedo = mix(albedo, albedo * grime * 1.6, clamp(soot * W, 0.0, 0.85));
#if DETAIL > 1
    float salt = smoothstep(0.72, 0.92, vnoise(q * vec2(0.23, 0.12) + 90.0)) * smoothstep(0.3, 0.7, vnoise(q * 1.7));
    albedo *= 1.0 + salt * 0.22 * min(W, 1.0) * step(cat, 3.5);
    vec2 pc = floor(q / vec2(5.3, 3.1)); vec2 pq = fract(q / vec2(5.3, 3.1)); float ph = hash12(pc + 5.0); // patched: a rectangle of newer bricks
    float patchy = step(0.9, ph) * box(pq.x, 0.15, 0.55 + 0.35 * fract(ph * 97.0), 0.01) * box(pq.y, 0.2, 0.85, 0.015);
    albedo *= 1.0 + patchy * W * (fract(ph * 53.0) < 0.5 ? vec3(0.3, 0.2, 0.12) : vec3(-0.28, -0.3, -0.3)) * step(cat, 3.5) * (1.0 - farK);
#endif
  }
#endif
  albedo *= 1.0 - (kind < 0.5 ? 0.22 : 0.4) * uWet;
  vec2 l = lightAt(vPos, gN);
  l.x *= ${detail ? 'suitShadow(vPos)' : '1.0'};
  if (kind < 0.5) l.y *= mix(0.5, 1.0, smoothstep(-0.2, 2.6, v)); // the corner of wall and pavement
  float afar = uLights * smoothstep(120.0, 700.0, distance(cameraPosition, vPos)); // at night from the air: dark walls, lit from the street below
  vec3 c = lit(albedo * (1.0 - pane), n, l) * headShade * (1.0 - 0.45 * afar);
  if (kind < 0.5) c += albedo * vec3(1.0, 0.68, 0.36) * afar * (0.9 * exp(-v / 5.0) + 0.2 * exp(-v / 22.0));
#if DETAIL > 0
  c += albedo * (1.0 - pane) * lampLight(vPos, n);
#endif
  if (pane > 0.001) {
    // glass: mostly a mirror of the city and the sky; low down, of the dark street
    vec3 R = reflect(V, paneN); R.y = abs(R.y) < 0.02 ? 0.02 : R.y;
    float graze = pow(1.0 - max(-dot(V, paneN), 0.0), 4.0);
    vec3 mirror = textureLod(uEnv, R, farK * 2.5).rgb, F = mix(glassTint, vec3(1.0), graze * 0.85);
    float open = mix(l.y * l.y, 1.0, smoothstep(0.0, 0.5, R.y));
    mirror *= 1.0 - 0.7 * uLights * smoothstep(120.0, 700.0, distance(cameraPosition, vPos));
    c += pane * (mirror * F * mix(0.35, 1.0, open) * headShade + emis * mix(mix(0.5, 1.0, l.y), 1.0, uLights));
#if DETAIL > 0
    { // dust on the pane: heavier at the foot, wiped here and there
      float df = WEAR * mix(0.35, 1.0, vCode.w) * (0.4 + 0.6 * hash12(room + 63.0)) * (0.25 + 0.75 * vnoise(st * vec2(2.3, 1.1))) * 0.3 * (cat > 4.5 ? 0.3 : 1.0);
      c = mix(c, lit(vec3(0.34, 0.32, 0.29), gN, l) * headShade, pane * df);
    }
#endif
    // the sun in the glass
    vec3 wob = gT * (vnoise(st * 0.8 + seed * 9.0) - 0.5) + gB * (vnoise(st * 0.8 + 31.0 + seed * 9.0) - 0.5);
    float s = max(dot(reflect(V, normalize(paneN + wob * 0.035)), uSun), 0.0);
    c += pane * uSunCol * l.x * step(0.0, dot(gN, uSun)) * (pow(s, 900.0) * 9.0 + pow(s, 80.0) * 0.3 + pow(s, 7.0) * 0.06 + 0.045 * max(dot(paneN, uSun), 0.0) * (0.4 + wash));
  }
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;

const GLOSS = /* glsl */ `
// Sun and surroundings mirrored by a surface of roughness r; f0: how much it mirrors looked at squarely.
vec3 gloss(vec3 n, vec3 V, float r, float f0, vec2 l, float ao) {
  vec3 H = normalize(uSun - V), R = reflect(V, n); float nl = max(dot(n, uSun), 0.0), nv = max(-dot(n, V), 0.02), nh = max(dot(n, H), 0.0), a2 = r * r * r * r;
  float D = a2 / pow(nh * nh * (a2 - 1.0) + 1.0, 2.0), F = f0 + (1.0 - f0) * pow(1.0 - max(dot(H, -V), 0.0), 5.0), g = r * r * 0.5;
  vec3 c = uSunCol * l.x * min(D, 60.0) * F * nl * 0.25 / ((nl * (1.0 - g) + g) * (nv * (1.0 - g) + g));
  float E = f0 + (max(1.0 - r, f0) - f0) * pow(1.0 - nv, 5.0);
  vec3 road = (uSunCol * max(uSun.y, 0.0) * l.x + uSkyCol * l.y) * 0.1; // below the horizon the street is mirrored
  return (c + mix(road, textureLod(uEnv, vec3(R.x, max(R.y, 0.03), R.z), 1.0 + r * 5.0).rgb * l.y, smoothstep(-0.12 - 0.3 * r, 0.06 + 0.2 * r, R.y)) * E) * ao;
}
`;
// ---------------------------------------------------------------- wet ground
const WETNESS = /* glsl */ `
uniform sampler2D uMirror; uniform mat4 uMirrorMat; uniform float uMirrorOn, uRain, uRainT;
// Water standing in the hollows (0..1).
float puddle(vec2 p, float low) { float h = vnoise(p * 0.13 + 5.0) * 0.55 + vnoise(p * 0.47) * 0.3 + vnoise(p * 1.7) * 0.15; return smoothstep(0.56, 0.635, h + low) * uWet; }
// Rings where drops fall in.
vec2 rings(vec2 p) {
  vec2 s = vec2(0.0);
  for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 2.6 : 3.7) + float(k) * 17.3, g = floor(q); float o = hash12(g + float(k) * 7.0), t = uRainT * 1.5 + o * 9.0, n = floor(t); t -= n; vec2 c = 0.3 + 0.4 * vec2(hash12(g + n * 1.3), hash12(g + n * 2.1 + 4.0)), v = fract(q) - c; float d = length(v), x = d - t * 0.34; s += v / max(d, 1e-3) * sin(x * 70.0) * exp(-x * x * 700.0) * (1.0 - t); }
  return s * uRain;
}
// Lays the mirrored street over the finished colour. t: bumps of the ground, water: standing water, near: 0..1.
vec3 wetOver(vec3 c, vec3 V, vec2 t, float water, float near, float film, vec2 l) {
  float d = distance(cameraPosition, vPos), cover = max(water, film * uWet), F = 0.02 + 0.98 * pow(1.0 - max(-V.y, 0.0), 5.0); if (cover < 0.01) return c;
  vec2 b = mix(t * 0.35 * near, smoothstep(26.0, 5.0, d) * 0.16 * rings(vPos.xz), water); vec3 m;
#ifdef TONE_MAPPING
  if (uMirrorOn > 0.5) {
    vec4 q = uMirrorMat * vec4(vPos.x, 0.05, vPos.z, 1.0); vec2 uv = q.xy / q.w + b * vec2(0.16, 0.5) * min(1.0, 7.0 / d); float rough = 1.0 - water; m = vec3(0.0); float w = 0.0;
    for (int i = 0; i < 6; i++) { float o = (float(i) - 2.0) * rough; vec4 s = textureLod(uMirror, uv + vec2(0.0, o * 0.022), rough * 2.6 + 0.4 * water); float k = exp(-o * o * 0.16); m += pow(s.rgb, vec3(2.2)) * (1.0 + 4.0 * (1.0 - s.a)) * k; w += k; if (rough < 0.05) break; }
    m /= w * toneMappingExposure;
  } else
#endif
  { vec3 R = reflect(V, normalize(vec3(b.x * 0.25, 1.0, b.y * 0.25))); m = grade(textureLod(uEnv, vec3(R.x, max(R.y, 0.03), R.z), 1.0 + 3.0 * (1.0 - water)).rgb) * l.y; }
  float k = clamp(F * mix(1.7, 1.25, water), 0.0, 0.92) * cover; return c * (1.0 - k) + m * k;
}
`;
// ---------------------------------------------------------------- the ground seen from close by
const CLOSE = /* glsl */ `
uniform sampler2DArray uGA, uGB; uniform float uClose; // colour (mean = 0.25), normal x y and roughness; how much of it (0 = off: flying fast or high)
// One layer over what is there already: tone, bumps, roughness. k: how much.
void layTex(float layer, float size, vec2 p, vec2 dx, vec2 dy, float k, float bump, vec2 rough, inout vec3 a, inout vec2 t, inout float r) {
  vec3 q = vec3(p / size, layer), c = textureGrad(uGA, q, dx / size, dy / size).rgb, b = textureGrad(uGB, q, dx / size, dy / size).rgb;
  vec3 m = pow(c, vec3(2.2)) * 4.0; a *= mix(vec3(1.0), m * mix(vec3(1.0), m, 0.75), k); // (pictures taken in soft light: more contrast) t = mix(t, vec2(b.x * 2.0 - 1.0, 1.0 - b.y * 2.0) * bump, k); r = mix(r, rough.x + rough.y * b.z, k);
}
// Photographed pavement in place of what is there: 0 slabs, 1 bricks.
uniform sampler2DArray uPA, uPB;
void paving(float layer, float size, vec2 p, vec2 dx, vec2 dy, float k, vec3 tone, inout vec3 a, inout vec2 t, inout float r) {
  vec3 q = vec3(p / size, layer), c = pow(textureGrad(uPA, q, dx / size, dy / size).rgb, vec3(2.2)) * 4.0, b = textureGrad(uPB, q, dx / size, dy / size).rgb;
  float big = 0.86 + 0.28 * vnoise(p * 0.23); // no two stretches alike
  a = mix(a, tone * c * big, k); t = mix(t, vec2(b.x * 2.0 - 1.0, 1.0 - b.y * 2.0) * 1.15, k); r = mix(r, 0.25 + 0.7 * b.z, k);
}
`;
// ---------------------------------------------------------------- ground
export const GROUND_VERT = /* glsl */ `
#include <common>
${VDEPTH_PARS}
varying vec3 vPos;
void main() { vec4 w = vec4(position.x + cameraPosition.x, 0.0, position.z + cameraPosition.z, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
${VDEPTH('0.008')}
}`;
const RIPPLE = /* glsl */ `
float ripple(vec2 p, float t) {
  p += 3.2 * vec2(vnoise(p * 0.11 + t * 0.03), vnoise(p * 0.11 + 9.0 - t * 0.03));
  float h = 0.3 * sin(dot(p, vec2(0.92, 0.39)) * 1.1 + t * 1.1) + 0.28 * sin(dot(p, vec2(-0.45, 0.89)) * 1.6 - t * 1.4 + 1.3);
  h += 0.22 * sin(dot(p, vec2(0.2, -0.98)) * 2.7 + t * 1.9 + 4.0) + 0.9 * (vnoise(p * 0.8 + vec2(t * 0.25, -t * 0.18)) - 0.5);
  return h;
}
// the same woods and lawns as parkTrees() (streets.ts), for the ground under trees too far away to be drawn
float h3(ivec2 q) {
  uint h = (uint(q.x) * 0x27d4eb2du) ^ (uint(q.y) * 0x165667b1u) ^ (77u * 0x9e3779b1u);
  h = (h ^ (h >> 15)) * 0x85ebca6bu; h = (h ^ (h >> 13)) * 0xc2b2ae35u;
  return float(h ^ (h >> 16)) / 4294967296.0;
}
float n3(vec2 p) { ivec2 i = ivec2(floor(p)); vec2 g = fract(p); g = g * g * (3.0 - 2.0 * g); return mix(mix(h3(i), h3(i + ivec2(1, 0)), g.x), mix(h3(i + ivec2(0, 1)), h3(i + ivec2(1, 1)), g.x), g.y); }
`;
const SURFACES = /* glsl */ `
float asphaltWear(vec2 p) { return vnoise(p * 0.045) * 0.5 + vnoise(p * 0.7) * 0.25 + vnoise(p * vec2(0.21, 2.3)) * 0.25; }
vec3 asphalt(vec2 p, float near) {
  float w = asphaltWear(p);
  vec3 c = vec3(0.041, 0.0405, 0.041) * (0.72 + 0.6 * w);
  c = mix(c, c * 1.5, smoothstep(0.62, 0.7, vnoise(p * vec2(0.13, 0.19) + 40.0)) * 0.25 * near);  // patches of newer or older tar
  return c;
}
// New York sidewalk: pale concrete flags, 1.5 m square, each a shade of its own, dark joints
vec3 flags(vec2 p, float near) {
  vec2 q = p / 1.52, g = fract(q), w = fwidth(q);
  float fine = near * (1.0 - smoothstep(0.15, 0.6, max(w.x, w.y))), joint = 1.0 - smoothstep(0.008, 0.02 + max(w.x, w.y), min(min(g.x, 1.0 - g.x), min(g.y, 1.0 - g.y)));
  vec3 c = vec3(0.2, 0.19, 0.172) * (0.82 + 0.36 * vnoise(p * 0.07));
  return c * mix(1.0, (0.9 + 0.2 * hash12(floor(q))) * (1.0 - 0.45 * joint), fine);
}
`;
export const groundFrag = (high: boolean) => /* glsl */ `
#include <common>
varying vec3 vPos;
${NOISE}${LIGHT}${HIDDEN}${SURF}${TILES}${RIPPLE}${SURFACES}${GLOSS}${CLOSE}${WETNESS}
uniform sampler2D uMask; uniform vec4 uMaskRect; uniform float uTime;
void main() {
  ${BEHIND('vec3(0.12)')}
  vec2 p = vPos.xz, uv = (p - uMaskRect.xy) / uMaskRect.zw;
  float d = distance(cameraPosition, vPos), near = 1.0 - smoothstep(120.0, 420.0, d);
  vec2 edge = step(vec2(0.0), uv) * step(uv, vec2(1.0));
  vec3 m = texture2D(uMask, vec2(uv.x, 1.0 - uv.y)).rgb * edge.x * edge.y;
  vec2 fw = fwidth(p); float soft = clamp(max(fw.x, fw.y) * 0.12, 0.04, 0.5);
  float water = smoothstep(0.5 - soft, 0.5 + soft, m.g), park = smoothstep(0.42 - soft, 0.42 + soft, m.r + (vnoise(p * 0.3) - 0.5) * 0.12);
  float road = smoothstep(0.45 - soft, 0.55 + soft, m.b) * (1.0 - tileFade(p));
  vec3 V = normalize(vPos - cameraPosition), n = vec3(0.0, 1.0, 0.0), c;
  vec2 l = lightAt(vPos, n);
  if (water < 0.99) {
    vec3 grass = vec3(0.088, 0.1, 0.05) * (0.7 + 0.6 * vnoise(p * 0.018 + 3.7));
    float lawn = n3(p / 95.0) * 0.65 + n3(p / 34.0 + vec2(9.0, 0.0)) * 0.35, wood = smoothstep(0.44, 0.5, lawn) * smoothstep(80.0, 105.0, length(p));
    grass = mix(grass, vec3(0.026, 0.038, 0.013) * (0.5 + 1.1 * vnoise(p * 0.14)), wood * mix(0.45, 0.92, smoothstep(300.0, 900.0, d)));
    grass *= mix(1.0, 0.55 + 0.9 * vnoise(p * 1.7), 0.35 * near);
    vec3 tg = texture(uSurf, vec3(p / SCALE[8], 8.0)).rgb, tp = texture(uSurf, vec3(p / SCALE[7], 7.0)).rgb;
    grass *= mix(1.0, tg.b * 2.0, 0.75 * near);
    vec3 pave = vec3(0.2, 0.194, 0.182) * (0.75 + 0.5 * vnoise(p * 0.07)) * (0.92 + 0.16 * vnoise(p * 0.9)) * mix(1.0, tp.b * 2.0, 0.6 * near);
    vec3 a = mix(pave, grass, park);
    a = mix(a, asphalt(p, near), road); a *= 1.0 - (0.4 - 0.15 * park) * uWet;
    vec2 tn = (mix(tp.rg, tg.rg, park) * 2.0 - 1.0) * 0.5 * near;
    l *= vec2(suitShadow(vPos), suitTouch(vPos));
    gLow *= mix(0.55, 0.06, park) + road * 0.7;
    float k = uClose * (1.0 - smoothstep(45.0, 80.0, d)) * (1.0 - road);
    if (k > 0.0) {
      float r = 0.8; vec3 b = a; vec2 t = tn;
      if (park > 0.5) { // lawn, with bare and leafy ground under the trees
        float litter = smoothstep(0.35, 0.75, wood * 0.75 + (vnoise(p * 0.9) - 0.5) * 0.7 + (vnoise(p * 4.3) - 0.5) * 0.25);
        if (litter < 0.99) layTex(3.0, 1.9, p, dFdx(p), dFdy(p), k * (1.0 - litter), 0.9, vec2(0.62, 0.0), a, t, r);
        if (litter > 0.01) { a = mix(a, vec3(0.075, 0.058, 0.032), litter * k * 0.8); layTex(4.0, 2.3, p, dFdx(p), dFdy(p), k * litter, 1.0, vec2(0.86, 0.1), a, t, r); }
        // blades let the low sun through: brighter looking towards it, a soft sheen looking away
        vec3 nn = normalize(n + vec3(t.x, 0.0, t.y)); float to = max(dot(V, uSun), 0.0);
        c = lit(a, nn, l) + a * uSunCol * l.x * k * (1.0 - litter) * (0.5 * pow(to, 5.0) + 0.12 * (1.0 - to)) + gloss(nn, V, 0.75, 0.02, l, 0.12 * k * (1.0 - litter));
      } else {
        paving(1.0, 2.0, p, dFdx(p), dFdy(p), k, vec3(0.19, 0.187, 0.18), a, t, r); vec3 nn = normalize(n + vec3(t.x, 0.0, t.y)); c = lit(a, nn, l) + gloss(nn, V, r, 0.04, l, k);
      }
    } else c = lit(a, normalize(n + vec3(tn.x, 0.0, tn.y)), l);
    c += road * uLights * vec3(1.0, 0.72, 0.44) * (0.1 + 0.2 * vnoise(p * 0.03)) * smoothstep(60.0, 500.0, d);
  }
  if (water > 0.01) {
    float t = uTime, e = 0.12, amp = 0.05 * clamp(190.0 / d - 0.06, 0.0, 1.0);
    ${high ? 'vec2 slope = vec2(ripple(p + vec2(e, 0.0), t) - ripple(p - vec2(e, 0.0), t), ripple(p + vec2(0.0, e), t) - ripple(p - vec2(0.0, e), t)) * (amp / (2.0 * e));'
      : 'float r0 = ripple(p, t); vec2 slope = vec2(ripple(p + vec2(0.2, 0.0), t) - r0, ripple(p + vec2(0.0, 0.2), t) - r0) * (amp * 5.0);'}
    // the long swell and gusts that are still seen from far up
    slope += (vec2(vnoise(p * 0.02 + t * 0.05), vnoise(p * 0.02 + 17.0 - t * 0.05)) - 0.5) * 0.06 * (0.25 + 0.75 * exp(-d / 900.0));
    vec3 wn = normalize(vec3(-slope.x, 1.0, -slope.y)), R = reflect(V, wn); R.y = max(abs(R.y), 0.03);
    float F = 0.04 + 0.96 * pow(1.0 - max(dot(-V, wn), 0.0), 5.0);
    vec3 deep = vec3(0.012, 0.03, 0.036) * (0.8 + 0.4 * vnoise(p * 0.006));
    vec3 w = deep * (uSkyCol * 1.4 + uSunCol * 0.35 * l.x) + textureLod(uSky, R, 1.0).rgb * F * 0.9;
    if (uLights > 0.3) { // the lit shore, drawn out by the ripples
      vec3 Q = normalize(vec3(R.x, max(R.y * 0.35, 0.02), R.z)); w += max(textureLod(uEnv, Q, 1.5).rgb - 0.02, 0.0) * (0.12 + 0.88 * F) * uLights * 0.7;
    }
    // glitter: many small facets around the mirrored sun
    vec3 H = normalize(uSun - V); float nh = max(dot(normalize(vec3(-slope.x * 1.5, 1.0, -slope.y * 1.5)), H), 0.0);
    w += uSunCol * l.x * (pow(nh, 420.0) * 2.6 + pow(nh, 60.0) * 0.10);
    c = water > 0.99 ? w : mix(c, w, water);
  }
  c = hazed(c, vPos); if (uWet > 0.0 && water < 0.5 && park < 0.5 && d < 420.0) c = wetOver(c, V, vec2(0.0), d < 160.0 ? puddle(p, 0.0) : 0.0, 1.0 - smoothstep(12.0, 60.0, d), 0.4 * (1.0 - smoothstep(150.0, 420.0, d)), l);
  gl_FragColor = vec4(c, 1.0);
${OUT}}`;
export const ROAD_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aUv; attribute vec2 aWay;
varying vec3 vPos; varying vec2 vUv2; varying vec2 vWay;
void main() { vPos = position; vUv2 = aUv; vWay = aWay; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`;
export const ROAD_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vPos;
${NOISE}${LIGHT}${HIDDEN}${SURF}${SURFACES}${GLOSS}${CLOSE}${WETNESS}
uniform float uFade;
varying vec2 vUv2; varying vec2 vWay;
void main() {
  if (uFade < 0.995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard;
  #include <logdepthbuf_fragment>
  ${BEHIND('vec3(0.12)')}
  vec2 p = vPos.xz;
  float d = distance(cameraPosition, vPos), near = 1.0 - smoothstep(120.0, 420.0, d), W = vWay.x, x = vUv2.x, s = vUv2.y, e = vWay.y - s, end = min(s, e);
  float wx = max(fwidth(x), 0.004), ws = max(fwidth(s), 0.004);
  float tar = texture(uSurf, vec3(p / SCALE[6], 6.0)).b, flag = texture(uSurf, vec3(p / SCALE[7], 7.0)).b, cover = 1.0; // (sampled outside the branches: derivatives)
  vec3 a = asphalt(p, near) * mix(1.0, tar * 2.0, 0.8 * near); float painted = 0.0; vec2 dx = dFdx(p), dy = dFdy(p);
#ifdef MAPPED
  bool line = W > 0.0;
  bool side = W < -3.5; // the upright side of a stone
  if (W < -2.5) { // kerb: a granite edge and a dark gutter
    a *= 1.0 - 0.4 * smoothstep(-0.7, -0.25, x);
    a = mix(a, vec3(0.29, 0.285, 0.27), smoothstep(-wx, wx, x));
  } else if (W < -1.5) a = flags(p, near) * mix(1.0, flag * 2.0, 0.6 * near);
  if (line) { cover = 0.0;
#else
  {
#endif
  float inside = smoothstep(-0.2, 0.2, end), wear = 0.55 + 0.45 * smoothstep(0.25, 0.6, vnoise(p * 2.1) * 0.6 + vnoise(p * 0.4) * 0.4);
  // tyre tracks: a little darker and smoother
  float lanes = max(1.0, floor((W * 2.0 - 4.4) / 3.1 + 0.3)), lw = (W * 2.0 - 4.4) / lanes, lx = (x + W - 2.2) / lw;
  a *= 1.0 - 0.16 * inside * box(abs(fract(lx) - 0.5) * lw, 0.45, 1.15, 0.25) * step(0.0, lx) * step(lx, lanes);
  if (W > 3.2) {
    float paint = 0.0;
    // lane lines: 3 m dashes every 9 m; the line between lanes and parked cars on wide streets
    if (lanes > 1.5) { float k = floor(lx + 0.5); paint = box((lx - k) * lw, -0.06, 0.06, wx) * step(0.5, k) * step(k, lanes - 0.5) * box(mod(s, 9.0), 0.5, 3.5, ws) * smoothstep(9.0, 10.0, end); }
    // zebra: bars 0.45 m wide along the street, 1.1 m apart, 3 m deep, then the stop line
    float bars = abs(mod(x + 0.55, 1.1) - 0.55); bars = mix(1.0 - smoothstep(0.22 - wx, 0.22 + wx, bars), 0.41, smoothstep(0.3, 0.9, wx));
    paint = max(paint, bars * box(end, 1.2, 4.4, ws) * step(abs(x), W - 0.6));
    paint = max(paint, box(end, 5.6, 5.95, ws) * step(abs(x), W - 2.2));
    a = mix(a, vec3(0.5, 0.5, 0.47), paint * wear * 0.9); cover = max(cover, paint * wear); painted = paint * wear;
  }
  }
#ifdef MAPPED
  if (cover < 0.4) discard;
#else
  // kerb: a granite edge and a dark gutter
  float k = W - abs(x), kerb = box(k, -0.1, 0.2, wx) * inside * step(0.0, end);
  a *= 1.0 - 0.45 * box(k, 0.2, 0.75, wx) * inside;
  a = mix(a, vec3(0.27, 0.265, 0.25), kerb);
#endif
  vec3 n = vec3(0.0, 1.0, 0.0), V = normalize(vPos - cameraPosition);
#ifdef MAPPED
  if (side) { n = vec3(sin(vUv2.y), 0.0, cos(vUv2.y)); p = vec2(dot(vPos.xz, vec2(n.z, -n.x)), vPos.y); dx = dFdx(p); dy = dFdy(p); a *= 0.75 + 0.25 * smoothstep(0.0, 0.12, vPos.y); }
#endif
  vec2 l = lightAt(vPos, n); float touch = suitTouch(vPos); l *= vec2(suitShadow(vPos), touch); a *= 0.45 + 0.55 * touch; // (under the lamps too)
  float K = uClose * (1.0 - smoothstep(45.0, 80.0, d)), g = pow(1.0 - max(-V.y, 0.0), 5.0), r = 0.7, f0 = 0.04; vec3 c = vec3(0.0);
  vec2 bump = vec2(0.0); float pool = 0.0;
  if (uWet > 0.0) { bool up = n.y > 0.5; pool = up && d < 160.0 ? puddle(p, (W < -1.5 && W > -2.5 ? -0.05 : 0.0) + 0.14 * smoothstep(1.2, 0.2, abs(end)) * 0.3) : 0.0; }
  if (K > 0.0) {
    vec2 t = vec2(0.0);
#ifdef MAPPED
    float walk = step(W, -1.5) * step(-2.5, W), kerb = step(W, -2.5) * smoothstep(-wx, wx, x);
#else
    float walk = 0.0; // (kerb: from the block above)
#endif
    if (walk > 0.5) { // slabs, with chewing gum and stains
      paving(0.0, 3.0, p, dx, dy, K, vec3(0.168, 0.161, 0.149), a, t, r);
      vec2 g2 = floor(p * 2.6), o = vec2(hash12(g2 + 3.0), hash12(g2 + 11.0)) * 0.7 + 0.15; float gum = step(0.8, hash12(g2 + 23.0)) * (1.0 - smoothstep(0.02, 0.034, length((fract(p * 2.6) - o) / 2.6)));
      a = mix(a, vec3(0.05), gum * K * 0.6); r = mix(r, 0.5, gum * K);
      float stain = smoothstep(0.62, 0.8, vnoise(p * 0.8 + 31.0)) * smoothstep(0.3, 0.7, vnoise(p * 3.1)); a *= 1.0 - 0.3 * stain * K; r = mix(r, 0.5, stain * K * 0.6);
#ifdef MAPPED
    } else if (kerb > 0.5) { // granite: grey with dark and glinting grains
      float s1 = vnoise(p * 85.0), s2 = hash12(floor(p * 160.0)); a *= mix(1.0, 0.72 + 0.6 * s1, K); a *= 1.0 - 0.4 * K * step(0.86, s2); r = 0.48; f0 = 0.05; t = vec2(s1 - 0.5, s2 - 0.5) * 0.12 * K;
#endif
    } else if (painted > 0.4) { layTex(0.0, 2.9, p, dx, dy, K * 0.6, 0.5, vec2(0.34, 0.2), a, t, r); f0 = 0.05; // paint with glass beads: smoother than the tar round it
    } else {
      vec2 cell = floor(p / vec2(9.0, 13.0)), f = fract(p / vec2(9.0, 13.0)) * vec2(9.0, 13.0); float h = hash12(cell + 71.0);
      vec2 lo = vec2(0.6, 0.8) + vec2(hash12(cell + 5.0), hash12(cell + 6.0)) * 2.5, hi = lo + vec2(1.1, 1.6) + vec2(hash12(cell + 7.0), hash12(cell + 8.0)) * vec2(3.4, 5.5), e2 = min(f - lo, hi - f);
      float in2 = min(e2.x, e2.y), patch2 = step(0.62, h) * smoothstep(-0.02, 0.02, in2), seam = step(0.62, h) * (1.0 - smoothstep(0.03, 0.07, abs(in2)));
      layTex(0.0, 3.4, p, dx, dy, K * (1.0 - patch2), 1.1, vec2(0.42, 0.5), a, t, r);
      if (patch2 > 0.0) { layTex(1.0, 2.7, p, dx, dy, K * patch2, 0.8, vec2(0.4, 0.42), a, t, r); a *= 1.0 - 0.38 * K * patch2; }
      a = mix(a, vec3(0.012), seam * K * 0.85); r = mix(r, 0.55, seam * K); t *= 1.0 - 0.7 * seam;  // bitumen: black and shiny
      float oil = smoothstep(0.66, 0.86, vnoise(p * 0.55 + 90.0)) * smoothstep(0.35, 0.8, vnoise(p * 2.3)); a *= 1.0 - 0.45 * oil * K; r = mix(r, 0.36, oil * K * 0.8);
      // a cover every so often
      vec2 mc = floor(p / 19.0), at = (mc + 0.2 + 0.6 * vec2(hash12(mc + 31.0), hash12(mc + 32.0))) * 19.0, q = p - at; float m = length(q);
      if (m < 0.5 && hash12(mc + 33.0) > 0.35) {
        float an = hash12(mc + 34.0) * 6.283, ca = cos(an), sa = sin(an); mat2 M = mat2(ca, sa, -sa, ca); vec2 u = M * q / 0.76 + 0.5; float on = 1.0 - smoothstep(0.35, 0.365, m), ring = 1.0 - smoothstep(0.4, 0.46, m);
        vec3 mcA = pow(textureGrad(uGA, vec3(u, 5.0), M * dx / 0.76, M * dy / 0.76).rgb, vec3(2.2)), mb = textureGrad(uGB, vec3(u, 5.0), M * dx / 0.76, M * dy / 0.76).rgb;
        a = mix(a, mix(vec3(0.02), mcA * 0.9, on), ring * K); r = mix(r, mix(0.9, 0.4 + 0.3 * mb.z, on), ring * K); f0 = mix(f0, 0.2, on * K); t = mix(t, transpose(M) * vec2(mb.x * 2.0 - 1.0, 1.0 - mb.y * 2.0) * 0.9, on * K);
      }
    }
    bump = t; a *= mix(1.0, mix(0.6, 0.42, pool), uWet); r = mix(r, r * 0.72, uWet); t *= 1.0 - pool;
    vec3 nn = normalize(n + (n.y > 0.5 ? vec3(t.x, 0.0, t.y) : vec3(n.z * t.x, t.y, -n.x * t.x))); c = (lit(a, nn, l) * (1.0 - f0) + gloss(nn, V, r, f0, l, 1.0)) * K;
  }
  // further off: a faint sheen of the low sun on tar
  if (K < 1.0) c += (1.0 - K) * (lit(a * (K > 0.0 ? 1.0 : 1.0 - 0.4 * uWet), n, l) + textureLod(uEnv, vec3(V.x, max(-V.y, 0.05), V.z), 5.0).rgb * g * 0.22 * l.y + uSunCol * l.x * pow(max(dot(reflect(V, n), uSun), 0.0), 24.0) * 0.12);
  c = hazed(c, vPos); if (uWet > 0.0 && n.y > 0.5) c = wetOver(c, V, bump, pool, 1.0 - smoothstep(12.0, 60.0, d), 0.5 * (1.0 - smoothstep(150.0, 420.0, d)), l);
  gl_FragColor = vec4(c, 1.0);
${OUT}}`;

// ---------------------------------------------------------------- trees: pictures of ez-tree models seen from the side, from 40 degrees and from above
export const TREE_VERT = /* glsl */ `
#include <common>
${VDEPTH_PARS}
attribute vec4 iTree; // x, z, height, kind + turn
uniform vec2 uTreeFar, uTreeNear; // uTreeNear: radii (m) of the two levels of real trees around the camera (closeup.ts)
varying vec2 vUv2; varying vec3 vPos; varying vec3 vMid; flat varying float vFade;
flat varying vec3 vRight; flat varying vec3 vBack; flat varying float vTint; flat varying float vRad;
const float ASPECT[4] = float[4](0.851, 1.017, 0.854, 0.916);
void main() {
  float kind = floor(iTree.w), rnd = fract(iTree.w) / 0.99, h = iTree.z, w = h * ASPECT[int(kind)] * (0.8 + 0.42 * fract(rnd * 57.31));
  vec3 mid = vec3(iTree.x, h * 0.5, iTree.y), e = cameraPosition - mid; float d = length(e), dh = max(length(e.xz), 1e-3);
  float el = atan(e.y, dh) * 57.3 + (rnd - 0.5) * 14.0, keep = 1.0 - smoothstep(uTreeFar.x, uTreeFar.y, d + rnd * 90.0);
  vFade = smoothstep(uTreeNear.y - 5.0, uTreeNear.y, dh);
  if (keep <= 0.0 || vFade <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 back = vec3(e.x / dh, 0.0, e.z / dh), right = vec3(back.z, 0.0, -back.x), up; float row, tall;
  if (el < 22.0) { row = 0.0; up = vec3(0.0, 1.0, 0.0); tall = h; }
  else if (el < 62.0) { row = 1.0; up = vec3(0.0, 0.766, 0.0) - back * 0.643; tall = h * 0.766 + w * 0.643; }
  else { row = 2.0; up = vec3(0.0, 0.139, 0.0) - back * 0.99; tall = w; }
  float turn = rnd > 0.5 ? 1.0 : -1.0; // half of them mirrored
  vec3 p = mid + right * position.x * w * 0.5 * keep + up * position.y * tall * 0.5 * keep;
  if (row > 0.5) p.y += row > 1.5 ? h * 0.12 : 0.0;
  vUv2 = vec2((kind + 0.5 + position.x * 0.496 * turn) / 4.0, (row + 0.5 - position.y * 0.496) / 3.0); // top row of the picture = seen from the side
  vPos = p; vMid = mid; vRight = right * turn; vBack = back; vTint = rnd; vRad = w * 0.5;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  ${VDEPTH()}
}`;
export const TREE_FRAG = /* glsl */ `
#include <common>
${LIGHT}
uniform sampler2D uTree, uTreeN;
varying vec2 vUv2; varying vec3 vPos; varying vec3 vMid; flat varying float vFade;
flat varying vec3 vRight; flat varying vec3 vBack; flat varying float vTint; flat varying float vRad;
void main() {
  vec4 t = texture2D(uTree, vUv2);
  vec2 px = fwidth(vUv2) * vec2(1024.0, 768.0);
  if (t.a * (1.0 + 0.25 * log2(max(max(px.x, px.y), 1.0))) < 0.5 || ${DITHER} >= vFade) discard;
  vec3 m = texture2D(uTreeN, vUv2).rgb; vec2 xy = m.rg * 2.0 - 1.0;
  vec3 n = normalize(vRight * xy.x + vec3(0.0, xy.y, 0.0) + vBack * sqrt(max(0.05, 1.0 - dot(xy, xy))));
  vec3 a = pow(t.rgb, vec3(2.2)); float leaf = step(a.r, a.g * 1.02);
  a *= mix(vec3(1.0), mix(vec3(1.75, 1.12, 0.8), vec3(0.8, 0.8, 1.05), vTint) * (0.85 + 0.5 * fract(vTint * 31.7)), leaf); a = mix(a, leafTone(a), leaf);
  vec2 l = lightAt(vPos, vec3(0.0));
  float ao = m.b, sun = max(dot(n, uSun) * 0.8 + 0.2, 0.0), thru = leaf * pow(max(dot(normalize(vPos - cameraPosition), uSun), 0.0), 3.0) * 0.5;
  vec3 c = a * (uSunCol * l.x * (sun * ao + thru * ao) * 1.15 + (uSkyCol * (0.6 + 0.4 * n.y) + uBounce * 0.3) * l.y * ao + uLamp * gLow * (0.4 + 0.6 * ao) * 1.6);
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;

// ---------------------------------------------------------------- trees close by: ez-tree meshes (scripts/city/trees-near.mjs), lit like the pictures of them
export const NEARTREE_VERT = /* glsl */ `
#include <common>
${VDEPTH_PARS}
attribute vec4 aP, aN, iTree; attribute vec2 aU; // x y z (1 = height) and ao; normal and leaf; uv
uniform vec2 uTreeNear; uniform float uTime, uLevel;
varying vec3 vPos, vN; varying vec2 vU; varying float vAo; flat varying float vLeaf, vTint; flat varying vec2 vShow;
void main() {
  float rnd = fract(iTree.w) / 0.99, h = iTree.z, a = rnd * 43.7, s = sin(a), c = cos(a), wide = h * (0.8 + 0.42 * fract(rnd * 57.31)), d = distance(cameraPosition.xz, iTree.xy);
  float A = smoothstep(uTreeNear.x - 5.0, uTreeNear.x, d), B = smoothstep(uTreeNear.y - 5.0, uTreeNear.y, d); // drawn where the dither is within vShow
  vShow = uLevel < 0.5 ? vec2(A, 2.0) : vec2(B, A);
  if (uLevel < 0.5 ? A >= 1.0 : (B >= 1.0 || A <= 0.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vLeaf = step(0.5, aN.w);
  vec3 q = aP.xyz * vec3(wide, h, wide); float t = uTime, sway = q.y * q.y * 0.0011;
  vPos = R * q + vec3(iTree.x, 0.0, iTree.y);
  vPos.xz += sway * vec2(sin(t * 0.9 + rnd * 40.0) + 0.5 * sin(t * 2.1 + rnd * 9.0), cos(t * 0.8 + rnd * 70.0));
  vPos += vLeaf * 0.022 * vec3(sin(t * 3.1 + vPos.x * 1.7 + vPos.y), sin(t * 2.7 + vPos.z * 2.1), cos(t * 3.4 + vPos.z * 1.6 + vPos.y));
  vN = R * aN.xyz; vU = vLeaf > 0.5 ? aU : vec2(aU.x * 16.0, (q.y + length(q.xz)) * 0.6); /* bark by the metre along the branch */ vAo = aP.w; vTint = rnd;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  ${VDEPTH()}
}`;
export const NEARTREE_FRAG = /* glsl */ `
#include <common>
${LIGHT}
uniform sampler2D uTreeTex; uniform vec3 uLeafTint; uniform float uLeafKind;
varying vec3 vPos, vN; varying vec2 vU; varying float vAo; flat varying float vLeaf, vTint; flat varying vec2 vShow;
void main() {
  float ig = ${DITHER}; if (ig < vShow.x && vShow.x > 0.0 || ig >= vShow.y) discard;
  vec3 n = normalize(vN), a; vec2 dx = dFdx(vU), dy = dFdy(vU); float leaf = step(0.5, vLeaf);
  if (leaf > 0.5) {
    vec4 t = textureGrad(uTreeTex, vec2((clamp(vU.x, 0.004, 0.996) + uLeafKind) * 0.5, (1.0 - clamp(vU.y, 0.004, 0.996)) * 0.5), dx * 0.5, dy * 0.5);
    vec2 px = max(abs(dx), abs(dy)) * 256.0; if (t.a * (1.0 + 0.25 * log2(max(max(px.x, px.y), 1.0))) < 0.5) discard;
    a = pow(t.rgb, vec3(2.2)) * uLeafTint * mix(vec3(1.75, 1.12, 0.8), vec3(0.8, 0.8, 1.05), vTint) * (0.85 + 0.5 * fract(vTint * 31.7)); a = leafTone(a);
  } else {
    vec2 f = clamp(fract(vU), 0.01, 0.99) * 0.5; dx *= 0.5; dy *= 0.5;
    a = pow(textureGrad(uTreeTex, vec2(f.x, 0.5 + f.y), dx, dy).rgb, vec3(2.2)); vec2 b = textureGrad(uTreeTex, vec2(0.5 + f.x, 0.5 + f.y), dx, dy).rg * 2.0 - 1.0;
    vec3 T = normalize(cross(vec3(0.0, 1.0, 0.0), n) + 1e-4); n = normalize(n + T * b.x * 0.9 + cross(n, T) * b.y * 0.9);
  }
  vec2 l = lightAt(vPos, vec3(0.0)); vec3 V = normalize(vPos - cameraPosition);
  float ao = vAo, sun = max(dot(n, uSun) * 0.8 + 0.2, 0.0), thru = leaf * pow(max(dot(V, uSun), 0.0), 3.0) * 0.5; if (leaf < 0.5) ao *= smoothstep(-0.2, 1.2, vPos.y) * 0.5 + 0.5;
  vec3 c = a * (uSunCol * l.x * (sun * ao + thru * ao) * 1.15 + (uSkyCol * (0.6 + 0.4 * n.y) + uBounce * 0.3) * l.y * ao + uLamp * gLow * (0.4 + 0.6 * ao) * 1.6);
  c += leaf * uSunCol * l.x * ao * 0.05 * pow(max(dot(reflect(V, n), uSun), 0.0), 12.0); // waxy leaves
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;

// ---------------------------------------------------------------- cars
// Models and pictures: scripts/city/street-things.*. NEAR: the detailed level, whose wheels turn; dithered into the simple one at uCarNear m.
export const CAR_VERT = /* glsl */ `
#include <common>
${VDEPTH_PARS}
attribute vec4 aP, aN, iCar; attribute vec2 aU; // x y z (/ 4 m) and part / 5; normal and picture; uv | x, z, heading, colour + .3 under way, + .5 braking
#ifdef NEAR
attribute vec4 iMove; // turn of the wheels, of the front ones sideways, nose down (rad)
#endif
uniform vec3 uPaint[11], uAxle; uniform float uCarFar, uCarNear;
varying vec3 vPos, vN, vL; varying vec2 vU; flat varying vec4 vPaint; varying float vWell; flat varying float vPart, vPic, vMove, vShow;
void main() {
  float d = distance(cameraPosition.xz, iCar.xy), f = smoothstep(uCarNear - 5.0, uCarNear, d); vShow = f;
  float paint = floor(iCar.w + 0.05); vPart = floor(aP.w * 5.0 + 0.5); vMove = fract(iCar.w + 0.05) - 0.05;
#ifdef NEAR
  bool none = f >= 1.0;
#else
  bool none = d > uCarFar || f <= 0.0;
#endif
  if (none || (vPart > 4.5 && paint < 9.5)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = aP.xyz * 4.0, n = aN.xyz; vec2 hub = vec2(uAxle.z, p.z > 0.0 ? uAxle.x : uAxle.y) - p.yz; // inside the wheel arches
  vWell = vPart < 0.5 && length(hub) < uAxle.z * 1.6 && (dot(n.yz, normalize(hub)) > 0.3 || abs(p.x) < 0.62) ? 1.0 : 0.0;
#ifdef NEAR
  if (vPart > 0.5 && vPart < 2.5) {
    vec3 c = vec3(sign(p.x) * 0.72, uAxle.z, vPart < 1.5 ? uAxle.x : uAxle.y); float a = iMove.x / uAxle.z, s = sin(a), k = cos(a); p -= c;
    p.yz = vec2(p.y * k - p.z * s, p.y * s + p.z * k); n.yz = vec2(n.y * k - n.z * s, n.y * s + n.z * k);
    if (vPart < 1.5) { s = sin(iMove.y); k = cos(iMove.y); p.xz = vec2(p.x * k + p.z * s, p.z * k - p.x * s); n.xz = vec2(n.x * k + n.z * s, n.z * k - n.x * s); }
    p += c;
  } else p.y -= p.z * iMove.z;
#endif
  float s = sin(iCar.z), c = cos(iCar.z); mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vPos = R * p + vec3(iCar.x, 0.0, iCar.y); vN = R * n; vL = p; vU = aU; vPic = floor(aN.w * 127.0 + 0.5); vPaint = vec4(uPaint[int(paint)], paint);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  ${VDEPTH()}
}`;
export const CAR_FRAG = /* glsl */ `
#include <common>
${NOISE}${LIGHT}${GLOSS}
uniform sampler2DArray uCarTex;
varying vec3 vPos, vN, vL; varying vec2 vU; flat varying vec4 vPaint; varying float vWell; flat varying float vPart, vPic, vMove, vShow;
void main() {
  float ig = ${DITHER};
#ifdef NEAR
  if (ig < vShow) discard;
#else
  if (ig >= vShow) discard;
#endif
  vec4 t = texture(uCarTex, vec3(vU, vPic)); vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), V = normalize(vPos - cameraPosition), a = pow(t.rgb, vec3(2.2)), glow = vec3(0.0); vec2 l = lightAt(vPos, vec3(0.0)); l.x *= suitShadow(vPos);
  float r = 0.72, f0 = 0.04, ao = mix(0.45, 1.0, smoothstep(0.05, 0.65, vPos.y));
  if (vPart < 2.5) { // paint under clear lacquer, chrome, rubber and plastic
    float paint = clamp(1.6 - abs(t.a - 0.5) * 5.0, 0.0, 1.0), chrome = smoothstep(0.72, 0.95, t.a);
    a = mix(a, vPaint.rgb * a.r * 2.0, paint); float alloy = step(0.5, vPart); r = mix(mix(r, 0.3, paint), 0.26 + 0.2 * alloy, chrome); f0 = mix(mix(f0, 0.055, paint), 0.6 - 0.38 * alloy, chrome); a *= 1.0 - (0.6 - 0.35 * alloy) * chrome;
    float dirt = (0.55 * smoothstep(0.75, 0.2, vPos.y) + 0.12) * (0.35 + 0.9 * vnoise(vL.zy * vec2(2.3, 5.0) + vPaint.w * 9.0) * vnoise(vL.zy * 11.0 + 3.0)) * (alloy > 0.5 ? 0.35 : 1.0); a = mix(a, vec3(0.13, 0.115, 0.095), dirt * 0.55); r = mix(r, 0.8, dirt * 0.8); // dust of the road
    float well = smoothstep(0.2, 0.7, vWell); a = mix(a, vec3(0.012), well); r = mix(r, 0.95, well); f0 = mix(f0, 0.015, well); r = mix(r, min(r, 0.34), uWet * 0.7 * (1.0 - well)); ao *= 1.0 - 0.6 * well;
  } else if (vPart < 3.5) { a = vec3(0.01, 0.012, 0.013); r = 0.1; f0 = 0.07; }
  else if (vPart < 4.5) {
    float red = step(a.g * 5.0, a.r) * step(0.02, a.r), clear = step(a.r, a.b * 1.9), on = step(0.2, vMove) * uLights; r = 0.16; f0 = 0.05;
    glow = vL.z > 0.0 ? a * clear * on * 5.0 : a * red * (on * 2.2 + step(0.4, vMove) * 7.0);
  } else { a = vec3(0.75, 0.72, 0.6); r = 0.4; glow = vec3(1.0, 0.82, 0.5) * (0.12 + 1.1 * uLights); }
  vec3 c = (lit(a, n, l) + a * lampLight(vPos, n)) * ao + gloss(n, V, r, f0, l, ao) + glow;
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;

// ---------------------------------------------------------------- hydrants, dustbins, bags, cabinets, barriers
export const THING_VERT = /* glsl */ `
#include <common>
${VDEPTH_PARS}
attribute vec4 aP, aN, iThing; attribute vec2 aU; // iThing: x, z, heading, kind + a number of its own
uniform float uThings;
varying vec3 vPos, vN; varying vec2 vU; flat varying float vPic, vShow, vOwn, vBulb;
void main() {
  float d = distance(cameraPosition.xz, iThing.xy); vShow = smoothstep(uThings - 6.0, uThings, d); if (vShow >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vOwn = fract(iThing.w); vPic = floor(aN.w * 127.0 + 0.5); float s = sin(iThing.z), c = cos(iThing.z), k = vPic > 1.5 && vPic < 2.5 ? 0.85 + 0.45 * vOwn : 1.0; vBulb = step(0.5, aP.w); if (vPic > 4.5) k = ${f(LAMP_SCALE)}; mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vPos = R * (aP.xyz * 4.0 * k) + vec3(iThing.x, vPic > 4.5 ? 0.1 : iThing.w < 8.0 ? ${f(WALK_H)} : 0.02, iThing.y); vN = R * aN.xyz; vU = aU;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  ${VDEPTH()}
}`;
export const THING_FRAG = /* glsl */ `
#include <common>
${LIGHT}${GLOSS}
uniform sampler2DArray uThingA, uThingB;
varying vec3 vPos, vN; varying vec2 vU; flat varying float vPic, vShow, vOwn, vBulb;
void main() {
  if (${DITHER} < vShow) discard;
  vec4 t = texture(uThingA, vec3(vU, vPic)); vec3 b = texture(uThingB, vec3(vU, vPic)).rgb, n = normalize(vN), V = normalize(vPos - cameraPosition), a = pow(t.rgb, vec3(2.2)) * (0.85 + 0.3 * vOwn);
  // bumps: which way u and v run on the surface
  vec3 px = dFdx(vPos), py = dFdy(vPos); vec2 ux = dFdx(vU), uy = dFdy(vU); vec3 q1 = cross(py, n), q0 = cross(n, px), T = q1 * ux.x + q0 * uy.x, B = q1 * ux.y + q0 * uy.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)); vec2 m = (b.xy * 2.0 - 1.0) * (vPic > 1.5 && vPic < 2.5 ? 0.4 : 1.0);
  n = normalize(n + (T * m.x - B * m.y) * k * (gl_FrontFacing ? 1.0 : 1.0));
  bool bag = vPic > 1.5 && vPic < 2.5; if (bag) a = a * 0.5 + 0.006;
  vec2 l = lightAt(vPos, vec3(0.0)); l.x *= suitShadow(vPos); float ao = mix(0.5, 1.0, smoothstep(0.0, 0.35, vPos.y)), metal = b.z * (vPic > 4.5 ? 0.25 : 0.5), r = clamp(t.a + (vPic > 4.5 ? 0.2 : 0.16), 0.2, 1.0), f0 = mix(0.04, 0.45, metal);
  if (bag) { r = 0.42; f0 = 0.035; }
  vec3 c = (lit(a * (1.0 - 0.6 * metal), n, l) + a * lampLight(vPos, n)) * ao + gloss(n, V, r, f0, l, ao);
  if (vPic > 4.5) c += uLights * vec3(1.0, 0.66, 0.32) * (vBulb * 14.0 + 0.5 * smoothstep(3.0, 3.3, vPos.y / ${f(LAMP_SCALE)}) * step(vPos.y / ${f(LAMP_SCALE)}, 3.56));
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;

// ---------------------------------------------------------------- shadows of cars and trees on the ground: one soft quad each
export const CAST_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uSun; uniform vec2 uTreeFar; uniform float uCarFar;
#ifdef TREE
attribute vec4 iTree;
#elif defined(THING)
attribute vec4 iThing; uniform float uThings;
#elif defined(SKIRT)
uniform float uFade;
#else
attribute vec4 iCar;
#endif
varying vec2 vQ; varying vec3 vPos; flat varying vec4 vS; flat varying float vKeep;
void main() {
  vec2 away = -uSun.xz / max(uSun.y, 0.05); // where the shadow of a point 1 m up falls
#ifdef TREE
  float h = iTree.z, r = h * 0.42, len = length(away); vec2 at = iTree.xy, d = away / max(len, 1e-3), side = vec2(-d.y, d.x);
  float reach = min(len * h, 26.0); // a low sun: not on and on
  vS = vec4(r, reach, h, fract(iTree.w));
  float half2 = sqrt(0.16 * reach * reach + r * r), x = position.x * (r * 1.25 + 0.3), y = position.y > 0.0 ? 0.62 * reach + half2 * 1.25 : min(-r, 0.62 * reach - half2 * 1.25); vQ = vec2(x, y);
  vec2 p = at + side * x + d * y; vKeep = 1.0 - smoothstep(0.55, 1.0, distance(cameraPosition.xz, at) / min(uTreeFar.y, 420.0));
#elif defined(THING)
  float kind = mod(floor(iThing.w), 8.0), h = kind < 0.5 ? 0.78 : kind < 1.5 ? 0.9 : kind < 2.5 ? 0.42 : kind < 4.5 ? 1.1 : 4.6, r = kind < 0.5 ? 0.14 : kind < 3.5 ? 0.27 : kind < 4.5 ? 0.5 : 0.09, len = length(away), reach = min(len * h, 9.0); vec2 d = away / max(len, 1e-3), side = vec2(-d.y, d.x);
  float x = position.x * (r + 0.35), y = position.y > 0.0 ? reach + r + 0.2 : -r - 0.35; vQ = vec2(x, y); vS = vec4(r, reach, 0.0, 0.0); vec2 p = iThing.xy + side * x + d * y; vKeep = 1.0 - smoothstep(0.7, 1.0, distance(cameraPosition.xz, iThing.xy) / max(uThings, 1.0));
#elif defined(SKIRT)
  vec2 p = position.xz; vQ = vec2(position.y, 0.0); vS = vec4(0.0); vKeep = uFade;
#else
  float s = sin(iCar.z), c = cos(iCar.z); mat2 R = mat2(c, s, -s, c); // world -> along the car (x across, y along)
  vec2 f = vec2(dot(away, vec2(c, -s)), dot(away, vec2(s, c))) * 1.25; f *= min(1.0, 5.0 / max(length(f), 1e-3));
  vec2 lo = min(f, vec2(0.0)) - vec2(1.8, 3.2), hi = max(f, vec2(0.0)) + vec2(1.8, 3.2); vQ = mix(lo, hi, position.xy * 0.5 + 0.5);
  vS = vec4(f, 0.0, 0.0); vec2 p = iCar.xy + vec2(c, -s) * vQ.x + vec2(s, c) * vQ.y; vKeep = 1.0 - smoothstep(0.75, 1.0, distance(cameraPosition.xz, iCar.xy) / uCarFar);
#endif
  vPos = vec3(p.x, 0.05, p.y);
  if (vKeep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
#ifdef USE_LOGDEPTHBUF
  vFragDepth = 1.0 + gl_Position.w * clamp((cameraPosition.y - 0.23) / max(cameraPosition.y - 0.05, 0.01), 0.3, 1.0); // as high as the pavement (WALK_H), which would hide it
#endif
}`;
export const CAST_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}${LIGHT}
varying vec2 vQ; varying vec3 vPos; flat varying vec4 vS; flat varying float vKeep;
float body(vec2 p) { vec2 q = abs(p) - vec2(0.88, 2.25); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0); } // m outside the car's outline
void main() {
  #include <logdepthbuf_fragment>
  float dark, ao;
#ifdef TREE
  float leaf = vnoise(vQ * vec2(1.6, 0.7) + vS.w * 90.0) * 0.6 + vnoise(vQ * vec2(4.1, 1.8)) * 0.4;
  // the crown, an egg from .22 to 1 of the height, and the trunk
  float e = length(vec2(vQ.x / vS.x, (vQ.y - 0.62 * vS.y) / sqrt(0.16 * vS.y * vS.y + vS.x * vS.x)));
  dark = max((1.0 - smoothstep(0.62, 1.05, e + (leaf - 0.5) * 0.7)) * smoothstep(0.16, 0.46, leaf), 0.8 * (1.0 - smoothstep(0.1, 0.22, abs(vQ.x))) * smoothstep(-0.2, 0.0, vQ.y) * step(vQ.y, 0.5 * vS.y));
  ao = 0.42 * (1.0 - smoothstep(0.0, vS.x, length(vQ)));
#elif defined(THING)
  float e = length(vec2(vQ.x, vQ.y - clamp(vQ.y, 0.0, vS.y))) - vS.x; dark = 1.0 - smoothstep(-0.03, 0.02 + 0.1 * clamp(vQ.y / 2.0, 0.0, 1.0), e); ao = 0.75 * (1.0 - smoothstep(-0.05, 0.3, length(vQ) - vS.x));
#elif defined(SKIRT)
  dark = 0.0; float w = 1.0 - clamp(vQ.x, 0.0, 1.0); ao = (0.62 * w * w + 0.2 * pow(w, 8.0)) * (1.0 - smoothstep(180.0, 260.0, distance(vPos, cameraPosition)));
#else
  // the car in slices from the ground to the roof: narrower and shorter above the doors, softer the higher
  dark = 0.0; for (int i = 0; i < 7; i++) { float h = float(i) / 6.0, up = smoothstep(0.55, 0.85, h), e = 0.03 + 0.16 * h; vec2 q = abs(vQ - vS.xy * h + vec2(0.0, 0.25 * up)) - mix(vec2(0.86, 2.15), vec2(0.62, 1.15), up); dark = max(dark, 1.0 - smoothstep(-e, e, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0))); }
  float o = body(vQ); ao = 0.9 * (1.0 - smoothstep(-0.45, 0.12, o)) + 0.28 * (1.0 - smoothstep(0.0, 0.9, o)) * smoothstep(-0.45, 0.12, o);
#endif
  vec2 l = lightAt(vPos, vec3(0.0, 1.0, 0.0));
  // How much of the light is left here, colour by colour (what remains is the blue of the sky), as the screen shows it: multiplied onto the ground.
  vec3 full = lit(vec3(1.0), vec3(0.0, 1.0, 0.0), l), left = lit(vec3(1.0), vec3(0.0, 1.0, 0.0), l * vec2(1.0 - dark, 1.0 - ao)) * (1.0 - 0.35 * ao);
  gl_FragColor = vec4(mix(vec3(1.0), pow(left / max(full, vec3(1e-4)), vec3(uTone.x / 2.2)), vKeep), 1.0);
}`;

// ---------------------------------------------------------------- street lamps: the post, its pool of light on the ground, the glare of its head
export const LAMP_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 iLamp; uniform vec2 uTreeFar; uniform float uThings;
varying vec3 vPos, vN; varying float vHead; flat varying float vShow;
void main() {
  float s = sin(iLamp.z), c = cos(iLamp.z); mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
  vPos = R * position * ${f(LAMP_SCALE)} + vec3(iLamp.x, 0.1, iLamp.y); vN = R * normal; vHead = step(position.y, 3.52) * step(3.1, position.y); float d = distance(cameraPosition.xz, iLamp.xy); vShow = smoothstep(uThings - 6.0, uThings, d);
  if (d > min(uTreeFar.y, 420.0) || vShow <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
}`;
export const LAMP_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${LIGHT}
varying vec3 vPos, vN; varying float vHead; flat varying float vShow;
void main() {
  #include <logdepthbuf_fragment>
  if (${DITHER} >= vShow) discard;
  vec3 n = normalize(vN); vec3 c = lit(vec3(0.045, 0.05, 0.05), n, lightAt(vPos, vec3(0.0)));
  c = mix(c, c * 1.6 + uSkyCol * 0.12, vHead) + vHead * uLights * vec3(2.6, 1.75, 0.9); // the lantern's glass
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;
/** Light added on top: GLARE = a head seen from anywhere; HEADLAMP = the road before a car; else the pool under a lamp. */
export const GLOW_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
#ifdef HEADLAMP
attribute vec4 iCar;
#else
attribute vec4 iLamp;
#endif
uniform vec2 uTreeFar; uniform float uLights, uCarFar;
varying vec2 vQ; varying vec3 vPos; flat varying float vKeep;
void main() {
  vQ = position.xy; vKeep = uLights;
#ifdef HEADLAMP
  float s = sin(iCar.z), c = cos(iCar.z); vec2 q = vec2(position.x * 3.4, 2.2 + (position.y * 0.5 + 0.5) * 15.0), at = iCar.xy;
  vPos = vec3(at.x + c * q.x + s * q.y, 0.07, at.y - s * q.x + c * q.y); vKeep *= step(0.2, fract(iCar.w)) * (1.0 - smoothstep(0.7, 1.0, distance(cameraPosition.xz, at) / uCarFar));
#else
  vec2 at = iLamp.xy; float d = distance(cameraPosition.xz, at);
  vKeep *= (0.8 + 0.4 * iLamp.w) * step(0.03, iLamp.w); // a few are out
#ifdef GLARE
  vec3 mid = vec3(at.x, 0.1 + 3.33 * ${f(LAMP_SCALE)}, at.y); d = distance(cameraPosition, mid);
  float r = 0.55 + d * 0.0052; vPos = mid + (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * position.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.y) * r + (cameraPosition - mid) / max(d, 1.0) * 0.5;
#else
  vPos = vec3(at.x + position.x * 11.0, 0.06, at.y + position.y * 11.0); vKeep *= 1.0 - smoothstep(0.6, 1.0, d / min(uTreeFar.y, 600.0));
#endif
#endif
  if (vKeep <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
#if defined(USE_LOGDEPTHBUF) && !defined(GLARE)
  vFragDepth = 1.0 + gl_Position.w * clamp((cameraPosition.y - 0.23) / max(cameraPosition.y - 0.05, 0.01), 0.3, 1.0); // as high as the pavement (WALK_H), which would hide it
#endif
}`;
export const GLOW_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying vec3 vPos; flat varying float vKeep; uniform float uHaze;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vQ); vec3 c;
#ifdef GLARE
  c = vec3(1.0, 0.66, 0.32) * (pow(max(1.0 - r, 0.0), 3.0) * 0.55 + smoothstep(0.24, 0.0, r) * 0.9);
#elif defined(HEADLAMP)
  float y = vQ.y * 0.5 + 0.5, w = 0.32 + 0.6 * y; c = vec3(1.0, 0.92, 0.76) * 0.16 * smoothstep(0.0, 0.12, y) * pow(1.0 - y, 1.6) * (1.0 - smoothstep(w * 0.4, w, abs(vQ.x)));
#else
  c = vec3(1.0, 0.76, 0.5) * 0.15 * pow(max(1.0 - r * r, 0.0), 2.6);
#endif
  gl_FragColor = vec4(c * vKeep * exp(-distance(cameraPosition, vPos) * uHaze * 1.5), smoothstep(0.35, 0.0, r) * 0.7 * vKeep);
#include <colorspace_fragment>
}`;

// ---------------------------------------------------------------- Times Square (square.ts): the screens, what they throw on the street, the steps, the crowd
/** aCell: kind of picture (0 wide, 1 square, 2 tall), which one, a number of its own, changes or not (1, 0). aPut: place inside the picture. */
export const SCREEN_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aCell; attribute vec2 aPut; varying vec3 vPos; varying vec2 vPut; flat varying vec4 vCell;
void main() { vPos = position; vPut = aPut; vCell = aCell; gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
}`;
export const SCREEN_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${LIGHT}
uniform sampler2D uAds; uniform float uTime;
varying vec3 vPos; varying vec2 vPut; flat varying vec4 vCell;
// The pictures: 16 wide ones in four rows, 16 square ones in two, 8 tall ones below.
vec4 cell(float kind, float i) { return kind < 0.5 ? vec4(mod(i, 4.0) * 0.25, floor(i / 4.0) * 0.125, 0.25, 0.125) : kind < 1.5 ? vec4(mod(i, 8.0) * 0.125, 0.5 + floor(i / 8.0) * 0.125, 0.125, 0.125) : vec4(i * 0.125, 0.75, 0.125, 0.25); }
vec3 ad(float i, vec2 dx, vec2 dy) { vec4 c = cell(vCell.x, i); vec2 p = clamp(vPut, 0.006, 0.994); return pow(textureGrad(uAds, c.xy + vec2(p.x, 1.0 - p.y) * c.zw, dx * c.zw, dy * c.zw).rgb, vec3(2.2)); }
void main() {
  #include <logdepthbuf_fragment>
  vec3 c;
  if (vCell.x > 2.5) c = lit(vec3(0.035), vec3(0.0, 1.0, 0.0), lightAt(vPos, vec3(0.0))); // frames and backs
  else {
    vec2 dx = dFdx(vPut) * vec2(1.0, -1.0), dy = dFdy(vPut) * vec2(1.0, -1.0); float n = vCell.x > 1.5 ? 8.0 : 16.0, t = uTime / (11.0 + 9.0 * vCell.z) + vCell.z * 7.0, k = floor(t) * vCell.w, s = smoothstep(0.0, 0.05, fract(t));
    c = ad(mod(vCell.y + k * 5.0, n), dx, dy); if (vCell.w > 0.5 && s < 1.0) c = mix(ad(mod(vCell.y + (k - 1.0) * 5.0, n), dx, dy), c, s); // every now and then the next picture
    c *= (0.86 + 0.28 * vCell.z) * mix(0.95, 1.15, uLights) / toneMappingExposure;
  }
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;
/** Light of the screens on the street: added on top. aGlow: x, z, radius, strength; aTint. */
export const SPILL_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aGlow; attribute vec3 aTint; varying vec2 vQ; varying vec3 vPos, vC; uniform float uLights;
void main() { vQ = position.xy; vC = aTint * aGlow.w * uLights; if (uLights < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vPos = vec3(aGlow.x + position.x * aGlow.z, 0.26, aGlow.y + position.y * aGlow.z); gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
}`;
export const SPILL_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying vec3 vPos, vC; uniform float uHaze;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vQ); gl_FragColor = vec4(vC * pow(max(1.0 - r * r, 0.0), 2.0) * exp(-distance(cameraPosition, vPos) * uHaze * 1.5), 1.0);
#include <colorspace_fragment>
}`;
/** aTone: colour, glow (times uLights). */
export const PIECE_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aTone; varying vec3 vPos, vN; varying vec4 vTone;
void main() { vec4 p = modelMatrix * vec4(position, 1.0); vPos = p.xyz; vN = normalize(mat3(modelMatrix) * normal); vTone = aTone; gl_Position = projectionMatrix * viewMatrix * p;
  #include <logdepthbuf_vertex>
}`;
export const PIECE_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${LIGHT}
varying vec3 vPos, vN; varying vec4 vTone;
void main() {
  #include <logdepthbuf_fragment>
  vec3 a = pow(vTone.rgb, vec3(2.2)), n = normalize(vN); vec3 c = (lit(a, n, lightAt(vPos, vec3(0.0))) + a * lampLight(vPos, n)) * suitTouch(vPos) + a * vTone.a * (0.25 + 0.75 * uLights) / toneMappingExposure;
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;
/** People: iMan = x, y, z, heading; iOwn = size, a number of its own. They step out of the suit's way and are never quite still. */
export const CROWD_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 iMan; attribute vec2 iOwn; attribute vec3 aHue; uniform float uTime, uCrowd; uniform vec3 uMe; varying vec3 vPos, vN, vC;
void main() {
  float d = distance(cameraPosition.xz, iMan.xz); if (d > uCrowd) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float y = position.y, o = iOwn.y * 6.2832, t = uTime, a = iMan.w + sin(t * 0.31 + o * 3.0) * 0.5, lean = smoothstep(0.1, 1.5, y); vec2 off = iMan.xz - uMe.xz; float r = length(off), push = max(0.0, 2.1 - r) * step(abs(iMan.y + 1.0 - uMe.y), 2.4); if (push > 0.0) a = mix(a, atan(-off.x, -off.y), min(1.0, push));
  vec3 p = position * iOwn.x; p.x += lean * 0.035 * sin(t * (0.7 + iOwn.y) + o); p.z += lean * 0.03 * sin(t * (0.53 + iOwn.y * 0.6) + o * 2.0); p.y -= lean * 0.012 * (0.5 + 0.5 * sin(t * 1.3 + o));
  float s = sin(a), c = cos(a); mat3 R = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); vPos = R * p + iMan.xyz; if (r > 0.01) vPos.xz += off / r * push; vN = R * normal; vC = aHue * (0.8 + 0.4 * fract(iOwn.y * 17.0));
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
  #include <logdepthbuf_vertex>
}`;
export const CROWD_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${LIGHT}
varying vec3 vPos, vN, vC;
void main() {
  #include <logdepthbuf_fragment>
  vec3 a = pow(vC, vec3(2.2)), n = normalize(vN), c = lit(a, n, lightAt(vPos, vec3(0.0))) + a * lampLight(vPos, n) + a * uLights * vec3(0.5, 0.48, 0.55) * (0.5 + 0.5 * abs(n.x));
  gl_FragColor = vec4(hazed(c, vPos), 1.0);
${OUT}}`;
