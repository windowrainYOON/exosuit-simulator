// Shadows of the whole city from one texture. The sun stands still, so for every spot of the plan there is one height
// below which it lies in shadow. Swept once over a height map, away from the sun: H(p) = max(roof(p), H(p - step) - drop).
// A second channel holds the blurred height of the surroundings: how deep a point sits between buildings.
import { SUN } from './constants';
import type { Source } from './source';

export const SHADE_CELLS = 768;
export function shadeMap(list: Iterable<Source>, cx: number, cz: number, cell: number, n = SHADE_CELLS) {
  const x0 = cx - (n * cell) / 2, z0 = cz - (n * cell) / 2, H = new Float32Array(n * n);
  for (const b of list) {
    const i0 = Math.max(0, Math.ceil((b.x - b.hx - x0) / cell - 0.5)), i1 = Math.min(n - 1, Math.floor((b.x + b.hx - x0) / cell - 0.5));
    const j0 = Math.max(0, Math.ceil((b.z - b.hz - z0) / cell - 0.5)), j1 = Math.min(n - 1, Math.floor((b.z + b.hz - z0) / cell - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (H[j * n + i] < b.h) H[j * n + i] = b.h;
  }
  const G = blur(blur(H, n, Math.round(20 / cell)), n, Math.round(20 / cell));
  // sweep along the longer of the sun's two directions on the ground
  const [sx, sy, sz] = SUN, alongX = Math.abs(sx) >= Math.abs(sz), major = alongX ? sx : sz, minor = alongX ? sz : sx;
  const up = major > 0 ? 1 : -1, k = minor / Math.abs(major), drop = (cell * Math.hypot(1, k) * sy) / Math.hypot(sx, sz);
  for (let s = 1; s < n; s++) {
    const a = up > 0 ? n - 1 - s : s, from = a + up;
    for (let t = 0; t < n; t++) {
      const f = t + k, t0 = Math.floor(f), w = f - t0;
      if (t0 < 0 || t0 + 1 >= n) continue;
      const p = alongX ? H[t0 * n + from] : H[from * n + t0], q = alongX ? H[(t0 + 1) * n + from] : H[from * n + t0 + 1];
      const h = p * (1 - w) + q * w - drop, i = alongX ? t * n + a : a * n + t;
      if (h > H[i]) H[i] = h;
    }
  }
  const out = new Uint16Array(n * n * 2);
  for (let i = 0; i < n * n; i++) { out[i * 2] = half(H[i]); out[i * 2 + 1] = half(G[i]); }
  return out;
}
function blur(a: Float32Array, n: number, r: number) {
  const t = new Float32Array(n * n), o = new Float32Array(n * n), w = 1 / (2 * r + 1);
  for (let j = 0; j < n; j++) { let s = 0; for (let i = -r; i <= r; i++) s += a[j * n + Math.max(0, i)]; for (let i = 0; i < n; i++) { t[j * n + i] = s * w; s += a[j * n + Math.min(n - 1, i + r + 1)] - a[j * n + Math.max(0, i - r)]; } }
  for (let i = 0; i < n; i++) { let s = 0; for (let j = -r; j <= r; j++) s += t[Math.max(0, j) * n + i]; for (let j = 0; j < n; j++) { o[j * n + i] = s * w; s += t[Math.min(n - 1, j + r + 1) * n + i] - t[Math.max(0, j - r) * n + i]; } }
  return o;
}
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
/** Half float of a height 0..600 (no subnormals: under 1/16384 m is 0). */
export function half(v: number) {
  f32[0] = v;
  const x = u32[0], e = ((x >> 23) & 255) - 112;
  return v <= 0 || e <= 0 ? 0 : (e << 10) | ((x >> 13) & 1023);
}
