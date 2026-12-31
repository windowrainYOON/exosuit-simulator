// The land around the ruined city: two wooded ridges, the slope the town stands on, a wide river with an island. Pure (no scene), the same for the picture and for the flight.
// Real elevations of the Susquehanna at the Appalachian ridges (USGS), drawn together sideways, evened under the town (scripts/ruins/land.py, layout.py).
// Past the edge it goes on mirrored. y = 0 is the river; x east, z south.
import type { Land } from '../flight/world';
import { noise, readHeights } from '../canyon/land';

const cl = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), fl = Math.floor;
export class HillLand implements Land {
  readonly n: number; readonly cell: number; readonly h: Float32Array; private ox: number; private oz: number;
  constructor(b: ArrayBuffer, origin: [number, number]) { const d = readHeights(b, origin); this.n = d.n; this.cell = d.cell; this.h = d.h; for (let k = 0; k < d.h.length; k++) d.h[k] += d.base; [this.ox, this.oz] = origin; }
  private m(i: number) { const p = 2 * this.n; i = ((i % p) + p) % p; return i < this.n ? i : p - 1 - i; }
  /** The ground, the bed of the river too; straight lines between the samples. Quick: for looking far. */
  raw(x: number, z: number) {
    const u = x / this.cell + this.ox, v = z / this.cell + this.oz, i = fl(u), j = fl(v), a = u - i, b = v - j, i0 = this.m(i), i1 = this.m(i + 1), j0 = this.m(j) * this.n, j1 = this.m(j + 1) * this.n, h = this.h;
    return (h[j0 + i0] * (1 - a) + h[j0 + i1] * a) * (1 - b) + (h[j1 + i0] * (1 - a) + h[j1 + i1] * a) * b;
  }
  /** The same in curves (Catmull-Rom), a little uneven outside of the town. */
  bed(x: number, z: number) {
    const u = x / this.cell + this.ox, v = z / this.cell + this.oz, i = fl(u), j = fl(v), a = u - i, b = v - j, h = this.h;
    const w0 = a * (-0.5 + a * (1 - 0.5 * a)), w1 = 1 + a * a * (-2.5 + 1.5 * a), w2 = a * (0.5 + a * (2 - 1.5 * a)), w3 = a * a * (-0.5 + 0.5 * a), i0 = this.m(i - 1), i1 = this.m(i), i2 = this.m(i + 1), i3 = this.m(i + 2);
    const row = (q: number) => { const o = this.m(q) * this.n; return h[o + i0] * w0 + h[o + i1] * w1 + h[o + i2] * w2 + h[o + i3] * w3; };
    const y = row(j - 1) * b * (-0.5 + b * (1 - 0.5 * b)) + row(j) * (1 + b * b * (-2.5 + 1.5 * b)) + row(j + 1) * b * (0.5 + b * (2 - 1.5 * b)) + row(j + 2) * b * b * (-0.5 + 0.5 * b);
    const out = cl(Math.max(Math.abs(x) - 1090, -560 - z, z - 1665) / 80, 0, 1); return out > 0 && y > 1 ? y + out * Math.min(1, (y - 1) / 3) * (1.1 * noise(x * 0.045, z * 0.045) + 0.3 * noise(x * 0.17, z * 0.17)) : y;
  }
  /** What one stands on and flies into: the ground, or the water over it. */
  at(x: number, z: number) { return Math.max(this.bed(x, z), 0); }
  water(x: number, z: number) { return this.raw(x, z) < 0.05 && this.bed(x, z) < 0; }
  /** Is the way from a to b (points above the land) free? */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number, step = 14) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.ceil(L / step); for (let k = 1; k < n; k++) { const t = k / n; if (this.raw(ax + (bx - ax) * t, az + (bz - az) * t) > ay + (by - ay) * t + 0.5) return false; } return true;
  }
}
