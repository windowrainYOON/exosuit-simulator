import sunDir from '../../scripts/sky/sun.json';
const f = (v: number) => v.toFixed(5), v3 = (a: number[]) => `vec3(${a.map(f).join(', ')})`;
export const SUN = sunDir as [number, number, number], TOP = -900, LOW = -3000;
/** The picture of the clouds behind everything. */
export const BACK_FRAG = /* glsl */ `
#include <common>
varying vec2 vUv; uniform sampler2D uT; void main() { gl_FragColor = vec4(texture2D(uT, vUv * 0.5 + 0.5).rgb, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
/** Light and air ten kilometres up. World metres; uBase = the height of the aircraft's flight. */
export const AIR = /* glsl */ `
const vec3 SUN = ${v3(SUN)}, SUNLIGHT = vec3(3.5, 3.15, 2.72);
vec3 heaven(vec3 d) {
  float y = max(d.y, 0.0), m = max(dot(d, SUN), 0.0); vec3 c = mix(vec3(0.42, 0.62, 0.86), vec3(0.016, 0.066, 0.25), 1.0 - exp(-y * 4.2)); c = mix(vec3(0.74, 0.80, 0.86), c, smoothstep(-0.02, 0.17, d.y));
  c += vec3(1.0, 0.86, 0.66) * (0.30 * pow(m, 7.0) * (1.0 - y) + 0.42 * pow(m, 60.0) + 0.9 * pow(m, 900.0)); return c + vec3(1.0, 0.95, 0.85) * 14.0 * smoothstep(0.99990, 0.99997, m);
}
vec3 far(vec3 c, vec3 d, float s) { vec3 h = heaven(normalize(vec3(d.x, 0.012, d.z))); return mix(c, h, 1.0 - exp(-pow(s / 52000.0, 1.25))); }`;
/** The whole sky on one triangle: heaven, and the sea of clouds as heights that the eye's rays walk down to. */
export const DOME_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
export const DOME_FRAG = (steps: number) => /* glsl */ `
#include <common>
${AIR}
varying vec2 vUv; uniform mat4 uInv, uWorld; uniform sampler2D uClouds; uniform vec3 uShift; uniform float uBase;
const float TOP = ${f(TOP)}, LOW = ${f(LOW)};
vec3 T(vec2 p) { return textureLod(uClouds, p, 0.0).rgb; }
float height(vec2 p, float far) { // far: 0 near .. 1 no small shapes
  float big = texture2D(uClouds, p / 21000.0).r, tow = texture2D(uClouds, p / 67000.0 + 0.31).b; float h = LOW + big * 1250.0 + texture2D(uClouds, p / 5200.0 + 0.4).r * mix(330.0, 200.0, far) + tow * (1500.0 + 1000.0 * big);
  return h + texture2D(uClouds, p / 1240.0 + 0.7).r * 90.0 * (1.0 - far);
}
float smoothH(vec2 p) { return LOW + texture2D(uClouds, p / 21000.0).g * 1250.0 + texture2D(uClouds, p / 5200.0 + 0.4).g * 260.0 + texture2D(uClouds, p / 67000.0 + 0.31).b * 2000.0; }
void main() {
  vec4 q = uInv * vec4(vUv, 1.0, 1.0); vec3 d = normalize((uWorld * vec4(q.xyz / q.w, 0.0)).xyz), o = cameraPosition; o.y -= uBase; vec2 w = o.xz + uShift.xz; vec3 col = heaven(d);
  if (d.y < 0.05) {
    float t = o.y > TOP + 1700.0 ? (TOP + 1700.0 - o.y) / min(d.y, -1e-4) : 0.0, last = t, edge = 1e9; bool hit = false; float jit = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); t += jit * 30.0;
    for (int i = 0; i < ${steps}; i++) { vec3 p = vec3(w.x, o.y, w.y) + d * t; if (p.y < LOW || t > 160000.0) { hit = p.y < LOW; break; } float g = p.y - height(p.xz, smoothstep(9000.0, 42000.0, t)); edge = min(edge, g / (t + 200.0)); if (g < 0.0) { hit = true; break; } last = t; t += max(g / (1.25 + abs(d.y)) , 10.0 + t * 0.008); }
    if (hit) for (int i = 0; i < 6; i++) { float m = (last + t) * 0.5; vec3 p = vec3(w.x, o.y, w.y) + d * m; if (p.y < height(p.xz, smoothstep(9000.0, 42000.0, m))) t = m; else last = m; }
    float a = hit ? 1.0 : 1.0 - smoothstep(0.0, 0.0035, edge); if (!hit) t = min(t, 160000.0);
    if (a > 0.0) {
      vec3 p = vec3(w.x, o.y, w.y) + d * t; float fr = smoothstep(9000.0, 42000.0, t), e = 26.0 + t * 0.0045, h = height(p.xz, fr); vec3 n = normalize(vec3(height(p.xz - vec2(e, 0.0), fr) - height(p.xz + vec2(e, 0.0), fr), 2.0 * e, height(p.xz - vec2(0.0, e), fr) - height(p.xz + vec2(0.0, e), fr)));
      float sh = 0.0; for (int i = 1; i <= 6; i++) { float s = 26.0 * pow(2.1, float(i)); vec3 k = p + SUN * s; sh += clamp((height(k.xz, fr) - k.y) / (60.0 + s * 0.22), 0.0, 1.0); } float lit = exp(-sh * 0.85), deep = clamp((h - smoothH(p.xz)) / 420.0, -1.0, 1.0);
      float nd = dot(n, SUN), wrap = clamp(nd * 0.62 + 0.38, 0.0, 1.0), m = max(dot(d, SUN), 0.0), rim = pow(1.0 - max(dot(n, -d), 0.0), 3.0), grain = texture2D(uClouds, p.xz / 300.0).r;
      vec3 c = vec3(0.20, 0.29, 0.45) * (0.62 + 0.38 * n.y) * (0.72 + 0.36 * deep) + SUNLIGHT * 0.235 * wrap * wrap * mix(0.10, 1.0, lit) * (0.88 + 0.12 * deep + 0.10 * (grain - 0.5) * (1.0 - fr)); c += SUNLIGHT * 0.16 * rim * lit * (0.3 + 1.5 * pow(m, 5.0)); c += vec3(0.07, 0.05, 0.035) * lit;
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
  vec3 up = mix(vec3(0.62, 0.70, 0.80), vec3(0.24, 0.42, 0.78), clamp(N.y * 0.5 + 0.5, 0.0, 1.0)); // white clouds below, dark blue above
  vec3 R = reflect(-V, N), m = textureLod(uSky, R, rough * 6.0).rgb; float a = rough * rough; vec3 Fs = f0 + (1.0 - f0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
  return dif * (up * ao * 0.50 + SUNLIGHT * 0.33 * nl * sun) + m * 0.95 * F * mix(ao, 1.0, 0.25) + SUNLIGHT * sun * nl * Fs * min(D(max(a, 0.02), max(dot(N, H), 0.0)) * 0.25 / max(nv, 0.2), 9.0);
}`;
export const SKIN_FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${AIR}${LIGHT}
uniform sampler2D uBody, uWing, uFan, uBodyN, uWingN, uFanN; uniform float uTime, uHot; varying vec3 vP, vN; varying vec2 vU, vLit; varying float vKind;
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
  vec3 c = shade(base, metal, rough, N, V, vLit.x, vLit.y);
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
  gl_FragColor = vec4(c, 1.0);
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
  vec3 c = mix(vec3(0.36, 0.46, 0.62), vec3(1.02, 0.98, 0.92), sd) + SUNLIGHT * 0.25 * pow(max(dot(V, SUN), 0.0), 9.0); c = far(c, V, length(vP - cameraPosition)); gl_FragColor = vec4(c, 1.0);
#include <tonemapping_fragment>
#include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}`;
