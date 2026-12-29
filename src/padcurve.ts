// How a thumb stick of a gamepad answers: calm in the middle, full at the rim. No page code (tested in padcurve.test.ts).
export const PAD_LEVELS = { calm: 0.7, mid: 0.45, quick: 0.1 } as const; // share of the cubic part
export type PadLevel = keyof typeof PAD_LEVELS;
export const isPadLevel = (v: unknown): v is PadLevel => typeof v === 'string' && v in PAD_LEVELS;
export const padFeel: { level: PadLevel } = { level: 'mid' };
const LIFT = 0.06; // starts here just past the rest zone: flight has thresholds of its own (climb and descent), half a stick must get past them
const REST = 0.12, RIM = 0.95; // a resting thumb reads as zero, a worn stick still reaches full (emergency stop and thrust cut need it)
const CROSS = 0.12, CROSS_OUT = 0.3; // sideways share of a straight push that is dropped, and from where it counts in full
/** Raw stick to flight input. The direction is kept (but for the slip across a straight push), the length goes through the curve. */
export function padStick(x: number, y: number, level: PadLevel = padFeel.level): [number, number] {
  const m = Math.hypot(x, y); if (m <= REST) return [0, 0];
  const k = PAD_LEVELS[level], u = Math.min(1, (m - REST) / (RIM - REST)), f = LIFT + (1 - LIFT) * ((1 - k) * u + k * u ** 3);
  const slip = (a: number, b: number) => { const r = Math.abs(a) / Math.max(Math.abs(b), 1e-6); return Math.min(1, Math.max(0, (r - CROSS) / (CROSS_OUT - CROSS))); };
  const s = f / m, cl = (v: number) => Math.min(1, Math.max(-1, v)) + 0; // + 0: no -0
  return [cl(x * s * slip(x, y)), cl(y * s * slip(y, x))];
}
