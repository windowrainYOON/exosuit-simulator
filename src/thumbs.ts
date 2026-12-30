// Test helper: two human thumbs. A wanted pose comes out rotated a little (a thumb sweeps an arc), uneven left / right,
// slowly wandering, with tremor and now and then a short slack. Seeded, so a failure can be repeated.
import { type Input, ZERO_INPUT } from './flight';
import { DT } from './flight/config';

export function thumbs(seed: number, k = 1) {
  let s = seed * 7919 + 17;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, sym = () => rnd() * 2 - 1;
  for (let i = 0; i < 5; i++) rnd();
  const hand = () => ({ rot: sym() * 0.3 * k, gain: 1 - rnd() * 0.2 * k, x: 0, y: 0, slack: 0, next: 0.6 + rnd() * 1.5, dx: 0, dy: 0 });
  const h = { l: hand(), r: hand() };
  return (want: Partial<Input>): Input => {
    const o: Input = { ...ZERO_INPUT, ...want };
    for (const n of ['l', 'r'] as const) {
      const q = h[n], wx = want[`${n}x`] ?? 0, wy = want[`${n}y`] ?? 0, m = Math.hypot(wx, wy);
      if (m < 0.02) { o[`${n}x`] = o[`${n}y`] = 0; q.dx = q.dy = 0; continue; } // lifted
      q.x += (-q.x / 0.35) * DT + sym() * 0.055 * k; q.y += (-q.y / 0.35) * DT + sym() * 0.055 * k; // wander, about 0.13 rms
      if ((q.next -= DT) < 0) { q.slack = 0.08 + rnd() * 0.12; q.next = 0.8 + rnd() * 1.6; } // the grip gives for a moment
      const g = q.gain * ((q.slack -= DT) > 0 ? 1 - 0.75 * k : 1), c = Math.cos(q.rot), d = Math.sin(q.rot);
      const tx = (wx * c - wy * d) * g + q.x, ty = (wx * d + wy * c) * g + q.y, f = Math.min(1, DT / 0.04); // the thumb takes ~40 ms
      q.dx += (tx - q.dx) * f; q.dy += (ty - q.dy) * f;
      const cl = (v: number) => (Math.abs(v) < 0.06 ? 0 : Math.max(-1, Math.min(1, v)));
      o[`${n}x`] = cl(q.dx); o[`${n}y`] = cl(q.dy);
    }
    return o;
  };
}
