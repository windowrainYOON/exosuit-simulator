import { describe, expect, it } from 'vitest';
import { sunMap } from './shade';
const N = 64, flat = () => new Float32Array(N * N);
describe('sun map', () => {
  it('flat land is all in the light, from whichever side', () => { for (const [x, z] of [[1, 0.2], [-1, 0.4], [0.3, 1], [-0.2, -1]]) { const l = Math.hypot(x, 0.5, z), o = sunMap(flat(), N, 6, 1, [x / l, 0.5 / l, z / l]); expect(Math.min(...o)).toBe(255); } });
  it('a post of 60 m throws its shadow away from the light, 120 m at a slope of 1 in 2', () => {
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const h = flat(); h[32 * N + 32] = 60; const e = Math.atan(0.5), o = sunMap(h, N, 6, 1, [sx * Math.cos(e), Math.sin(e), sz * Math.cos(e)]), v = (m: number) => o[(32 - sz * Math.round(m / 6)) * N + 32 - sx * Math.round(m / 6)]; expect([v(24), v(90), v(132), v(-24)]).toEqual([0, 0, 255, 255]); }
  });
  it('a coarser look agrees', () => { const h = flat(); for (let z = 20; z < 44; z++) for (let x = 28; x < 32; x++) h[z * N + x] = 90; const d: [number, number, number] = [0.8, 0.5, 0.3317], a = sunMap(h, N, 6, 1, d), b = sunMap(h, N, 6, 2, d); let off = 0; for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) if (Math.abs(a[z * 2 * N + x * 2] - b[z * 32 + x]) > 128) off++; expect(off).toBeLessThan(60); });
});
