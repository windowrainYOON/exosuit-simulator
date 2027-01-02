// What makes missions of one kind differ (2027-01-02): each alarm, search and hidden flight has one rule of its own. Pure (twists.test.ts); race.ts runs them, twistview.ts and main.ts show them.
//   alley: drones patrol over the street and light it from above · fence: searchlights swing over the lab's ground
//   patrol: two signals at once, he chooses · nest: a relay tower jams every lock until it is switched off · distress: the sand clears now and then · signs: a photo instead of a strength
import { DT } from './flight/config';
import { RULE } from './rules';

type P2 = [number, number]; type P3 = [number, number, number];
/** A lamp that wanders: its spot goes from a to b and back in T s. from: where the lamp hangs (a searchlight); without it straight above the spot, `high` m up. r: m of the spot on the ground; y: the ground there. */
export interface Lamp { a: P2; b: P2; T: number; ph: number; r: number; y: number; high?: number; from?: P3 }
export const spotOf = (l: Lamp, t: number): P2 => { const k = 0.5 - 0.5 * Math.cos(((t / l.T) + l.ph) * 2 * Math.PI); return [l.a[0] + (l.b[0] - l.a[0]) * k, l.a[1] + (l.b[1] - l.a[1]) * k]; };
export const headOf = (l: Lamp, t: number): P3 => { if (l.from) return l.from; const [x, z] = spotOf(l, t); return [x, l.y + l.high!, z]; };
/** Is this point in the light? */
export function inLight(l: Lamp, t: number, p: { x: number; y: number; z: number }): boolean {
  const h = headOf(l, t), s = spotOf(l, t), dx = s[0] - h[0], dy = l.y - h[1], dz = s[1] - h[2], L = Math.hypot(dx, dy, dz), qx = p.x - h[0], qy = p.y - h[1], qz = p.z - h[2], u = (qx * dx + qy * dy + qz * dz) / (L * L);
  return u > 0.06 && u < 1.15 && Math.hypot(qx - dx * u, qy - dy * u, qz - dz * u) < l.r * u;
}
/** Over 5th Avenue, 42nd Street and 7th Avenue: lower than the roofs, higher than his way. */
const over = (a: P2, b: P2, T: number, ph: number, r = 13): Lamp => ({ a, b, T, ph, r, y: 0, high: 78 });
export const ALLEY_LAMPS: Lamp[] = [over([538, 1560], [538, 1720], 22, 0.1), over([538, 1800], [536, 1950], 20, 0.55), over([500, 2010], [400, 2056], 18, 0.2), over([300, 2030], [180, 1998], 19, 0.6), over([90, 1994], [10, 1980], 17, 0.35),
  over([-36, 1760], [-46, 1600], 21, 0.05), over([-46, 1420], [-46, 1240], 22, 0.5), over([-46, 1100], [-46, 930], 21, 0.25), over([-46, 800], [-46, 640], 20, 0.7)];
/** Two rows along the river's bank and the yard behind the lab. */
const mast = (from: P3, a: P2, b: P2, T: number, ph: number, r: number, y: number): Lamp => ({ from, a, b, T, ph, r, y });
export const FENCE_LAMPS: Lamp[] = [mast([-820, 78, 1560], [-900, 1690], [-740, 1640], 9, 0.1, 17, 0), mast([-470, 74, 1560], [-560, 1690], [-400, 1640], 8.5, 0.6, 17, 0), mast([-140, 74, 1580], [-230, 1700], [-70, 1660], 8, 0.3, 16, 2), mast([60, 84, 1540], [60, 1680], [170, 1580], 8, 0.75, 15, 12), mast([290, 92, 1450], [130, 1530], [230, 1400], 9, 0.2, 15, 28)];

/** The patrols of a hidden flight: how far he is found out follows in race.ts. */
export class Watch {
  t = 0; lit = false;
  constructor(readonly lamps: Lamp[]) {}
  /** s it takes until he is found out in the light (RULE.lamp); out of it he is forgotten slowly. */
  step(p: { x: number; y: number; z: number }, seen: number): number { this.t += DT; this.lit = this.lamps.some((l) => inLight(l, this.t, p)); return Math.max(0, seen + (this.lit ? DT / RULE.lamp : -DT / 3)); }
}

/** The relay tower: near: m, slow: m/s at most, hold: s to stay beside it. */
export const TOWER = { at: [0, 0, 0] as P3, near: 26, slow: 9, hold: 2.2 };
export class Tower { on = true; hold = 0; step(d: number, v: number): boolean { if (!this.on) return false; this.hold = d < TOWER.near && v < TOWER.slow ? this.hold + DT : Math.max(0, this.hold - DT * 2); if (this.hold < TOWER.hold) return false; this.on = false; return true; } }

/** The sand in the wind: every `T` s it clears for `clear` s; then the next place shows its light from `far` m. */
export const GUST = { T: 26, clear: 9, edge: 1.6, far: 1500 };
/** 0 thick .. 1 clear, at t s. */
export function clearAt(t: number): number { const u = (t + 8) % GUST.T, s = (x: number) => { const k = Math.max(0, Math.min(1, x / GUST.edge)); return k * k * (3 - 2 * k); }; return u > GUST.clear + GUST.edge ? 0 : Math.min(s(u), s(GUST.clear + GUST.edge - u)); }
/** s until it clears (0: it is clear). */
export const untilClear = (t: number) => { const u = (t + 8) % GUST.T; return u < GUST.clear ? 0 : GUST.T - u; };
