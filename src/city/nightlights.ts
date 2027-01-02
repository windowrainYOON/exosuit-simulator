// The streets at night from afar: a point of light for every street lamp and every car, along the real roads of the whole map. One draw call; the cars
// are moved by the vertex shader. Where the city is built in detail (near tiles; near cars) the points give way to the real lamps and cars.
import * as THREE from 'three';
import * as S from './shaders';

export interface Roads { x: Float32Array; z: Float32Array; edges: Uint32Array }
/** The road graph as straight stretches (x0, z0, x1, z1 each): neighbouring edges that go on in one line are joined, up to `bend` m from it. */
export function stretches({ x, z, edges }: Roads, bend = 3): Float32Array {
  const n = x.length, m = edges.length / 2, first = new Uint32Array(n + 1), at = new Uint32Array(m * 2), done = new Uint8Array(m), out: number[] = [];
  for (const v of edges) first[v + 1]++; for (let i = 0; i < n; i++) first[i + 1] += first[i];
  const fill = first.slice(); for (let e = 0; e < m; e++) { at[fill[edges[e * 2]]++] = e; at[fill[edges[e * 2 + 1]]++] = e; }
  const other = (e: number, v: number) => (edges[e * 2] === v ? edges[e * 2 + 1] : edges[e * 2]);
  /** From v on, away from u: the nodes as long as the way is straight. */
  const walk = (u: number, v: number) => {
    const way = [v];
    for (;;) {
      const dx = x[v] - x[u], dz = z[v] - z[u], l = Math.hypot(dx, dz) || 1; let best = -1, c = 0.94;
      for (let k = first[v]; k < first[v + 1]; k++) { const e = at[k]; if (done[e]) continue; const w = other(e, v), ex = x[w] - x[v], ez = z[w] - z[v], q = (dx * ex + dz * ez) / (l * (Math.hypot(ex, ez) || 1)); if (q > c) { c = q; best = e; } }
      if (best < 0) return way; done[best] = 1; u = v; v = other(best, v); way.push(v);
    }
  };
  for (let e = 0; e < m; e++) {
    if (done[e]) continue; done[e] = 1; const a = edges[e * 2], b = edges[e * 2 + 1], way = [...walk(b, a).reverse(), ...walk(a, b)];
    for (let i = 0; i < way.length - 1; ) { // cut where it leaves the straight line
      let j = i + 1;
      for (let k = i + 2; k < way.length; k++) {
        const ax = x[way[i]], az = z[way[i]], dx = x[way[k]] - ax, dz = z[way[k]] - az, l = Math.hypot(dx, dz) || 1; let ok = true;
        for (let q = i + 1; q < k && ok; q += Math.max(1, (k - i) >> 4)) ok = Math.abs((x[way[q]] - ax) * dz - (z[way[q]] - az) * dx) / l < bend;
        if (!ok) break; j = k;
      }
      out.push(x[way[i]], z[way[i]], x[way[j]], z[way[j]]); i = j;
    }
  }
  return Float32Array.from(out);
}

/** Lamps and cars on the stretches: from, to (4) | share of the way, share per second (0: a lamp), metres to the right, kind + own number (0 lamp, 1 car one way or the other). About `room` of them, and those of the parks. */
export function lightsOn(s: Float32Array, room: number, random = Math.random, park: Float32Array = new Float32Array(0)) {
  const A: number[] = [], K: number[] = []; let lamps = 0, cars = 0;
  for (let i = 0; i < s.length; i += 4) { const l = Math.hypot(s[i + 2] - s[i], s[i + 3] - s[i + 1]); lamps += l / 42; cars += l > 160 ? l / 24 : 0; }
  const k = Math.min(1, room / Math.max(1, lamps + cars));
  for (let i = 0; i < s.length; i += 4) {
    const a = [s[i], s[i + 1], s[i + 2], s[i + 3]], l = Math.hypot(a[2] - a[0], a[3] - a[1]), add = (t: number, v: number, right: number, kind: number) => { A.push(...a); K.push(t, v, right, kind + random() * 0.98); };
    for (let d = random() * 42 / k, side = random() < 0.5 ? 1 : -1; d < l; d += 42 / k, side = -side) add(d / l, 0, side * (l > 45 ? 6.5 : 2.5), 0); // (short bits: bends, and the paths of the parks)
    if (l > 160) { // most streets are one way; the cars come in bunches, as the lights let them
      const oneWay = random() < 0.65, back = random() < 0.5, busy = (0.25 + random() * (l > 700 ? 2.1 : 1)) * k, v = (7 + random() * 5) / l;
      for (let d = 0; d < l; d += 260) for (let n = Math.round((busy * Math.min(260, l - d)) / 24 + random() - 0.5); n > 0; n--) { const rev = oneWay ? back : random() < 0.5; add((d + random() ** 1.6 * 170) / l, (rev ? -1 : 1) * v, (rev ? -1 : 1) * (1.8 + 3.2 * Math.floor(random() * 2)), 1); }
    }
  }
  for (let i = 0; i < park.length; i += 2) { A.push(park[i], park[i + 1], park[i] + 1, park[i + 1]); K.push(0, 0, 0, 0.1 + 0.5 * random()); } // the lamps of the parks (x, z): warm
  return { way: Float32Array.from(A), own: Float32Array.from(K), count: K.length / 4 };
}

const VERT = /* glsl */ `
#include <common>
uniform float logDepthBufFC, uTime, uLights, uCarFar, uHaze, uHigh; uniform sampler2D uTiles;
attribute vec4 aWay, aOwn; varying vec4 vC;
${S.TILE_FADE}
void main() {
  float car = step(1.0, aOwn.w), own = fract(aOwn.w) / 0.98, t = aOwn.x + aOwn.y * uTime; vec2 d = aWay.zw - aWay.xy, dir = normalize(d); t = fract(t);
  vec2 p = aWay.xy + d * t + vec2(-dir.y, dir.x) * aOwn.z; vec3 w = vec3(p.x, car > 0.5 ? 0.9 : 4.6, p.y), to = cameraPosition - w; float far = length(to), keep = uLights * exp(-far * uHaze) * mix(1.0, 0.5, smoothstep(2200.0, 5500.0, far));
  if (car > 0.5) keep *= smoothstep(uCarFar * 0.7, uCarFar, distance(cameraPosition.xz, p)) * smoothstep(0.0, 0.03, min(t, 1.0 - t)); // near by drive the real ones
  else keep *= (1.0 - tileFade(p)) * step(0.04, own);
  if (keep < 0.02 || far > 6500.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  // a car: white towards us, red from behind
  float front = smoothstep(-0.15, 0.15, dot(dir * sign(aOwn.y), to.xz / max(length(to.xz), 1.0))); vec3 lamp = mix(vec3(1.0, 0.63, 0.3), vec3(1.0, 0.92, 0.8), step(0.55, own)), c = car > 0.5 ? mix(vec3(1.0, 0.09, 0.045), vec3(1.0, 0.95, 0.84), front) : lamp;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
  float size = (car > 0.5 ? 4.6 : 5.0) * projectionMatrix[1][1] * uHigh * 0.5 / gl_Position.w, least = max(2.0, uHigh * 0.0046); gl_PointSize = clamp(size, least, 22.0);
  vC = vec4(c, keep * mix(0.5, 1.15, clamp(size / least, 0.0, 1.0)) * (0.55 + 0.9 * own * own) * (car > 0.5 ? 0.85 : 1.1));
#ifdef USE_REVERSED_DEPTH_BUFFER
  gl_Position.z /= 0.995;
#else
  gl_Position.z = (log2(max(1e-6, 1.0 + gl_Position.w * 0.995)) * logDepthBufFC - 1.0) * gl_Position.w;
#endif
}`;
const FRAG = /* glsl */ `
varying vec4 vC;
void main() { float r = length(gl_PointCoord - 0.5) * 2.0, a = (smoothstep(1.0, 0.0, r) * 0.55 + smoothstep(0.5, 0.15, r)) * vC.a; gl_FragColor = vec4(vC.rgb * a, min(a * 0.45, 0.8)); }`;

/** U: the city's shared uniforms. */
export function nightLights(roads: Roads, U: Record<string, THREE.IUniform>, room: number, park: Float32Array) {
  const l = lightsOn(stretches(roads), room, Math.random, park), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(l.count * 3), 3)); g.setAttribute('aWay', new THREE.BufferAttribute(l.way, 4)); g.setAttribute('aOwn', new THREE.BufferAttribute(l.own, 4));
  const m = new THREE.ShaderMaterial({ name: 'city-nightlights', vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, uHigh: { value: 800 } }, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.renderOrder = 7; return { points, count: l.count, high: (h: number) => { m.uniforms.uHigh.value = h; } };
}
