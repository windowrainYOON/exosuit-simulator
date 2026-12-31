// Where the sun (or the moon) gets to on a square of heights. Pure. One walk over the square away from the light: every cell passes on the edge of its shadow.
/** h: heights, n a side, m cells apart; every `step`-th is looked at. dir: towards the light (unit). Gives 0..255 for each of (n / step)². soft: m of height from shadow to light. */
export function sunMap(h: ArrayLike<number>, n: number, m: number, step: number, dir: readonly [number, number, number], soft = 9): Uint8Array {
  const M = Math.floor(n / step), out = new Uint8Array(M * M), [dx, dy, dz] = dir, wide = Math.abs(dx) >= Math.abs(dz), a = wide ? dx : dz, b = wide ? dz : dx, side = Math.sign(a) || 1, k = b / (Math.abs(a) || 1e-6), drop = (dy / Math.max(Math.hypot(dx, dz), 1e-6)) * m * step * Math.sqrt(1 + k * k);
  let was = new Float32Array(M).fill(-1e9), now = new Float32Array(M); const at = (i: number, j: number) => { const x = (wide ? i : j) * step, z = (wide ? j : i) * step; return h[z * n + x]; };
  for (let q = 0; q < M; q++) {
    const i = side > 0 ? M - 1 - q : q; // from the side the light comes from
    for (let j = 0; j < M; j++) {
      const p = j + k, j0 = Math.floor(p), f = p - j0, s0 = was[j0 < 0 ? 0 : j0 >= M ? M - 1 : j0], s1 = was[j0 + 1 < 0 ? 0 : j0 + 1 >= M ? M - 1 : j0 + 1], y = at(i, j), edge = s0 + (s1 - s0) * f - drop, v = 1 + (y - edge) / soft;
      now[j] = Math.max(y, edge); out[(wide ? j : i) * M + (wide ? i : j)] = v <= 0 ? 0 : v >= 1 ? 255 : v * 255;
    }
    [was, now] = [now, was];
  }
  return out;
}
