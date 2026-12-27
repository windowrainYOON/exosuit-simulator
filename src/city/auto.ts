// Automatic quality: watches the time between frames and says when to take a step down.
export const STEPS = [
  { look: 'high', px: 2 }, { look: 'high', px: 1 }, // desktop starts at the first
  { look: 'low', px: 1.5 }, { look: 'low', px: 1 }, { look: 'lite', px: 0.8 }, { look: 'lite', px: 0.7 }, // phones at the first of these
  { look: 'old', px: 1 }, // the plain grey boxes: only when the city cannot run (slow frames never lead here)
] as const;
export const PHONE = 2, OLD = STEPS.length - 1;
/** The step down for slow frames, or null at the last one that still shows the city. */
export const slower = (i: number, dpr: number): number | null => { const n = nextStep(i, dpr); return n === OLD ? null : n; };
/** The next step down that changes something on a screen of this pixel ratio. */
export function nextStep(i: number, dpr: number): number {
  if (i >= OLD) return OLD;
  const n = i === 1 ? 3 : i + 1, a = STEPS[i], b = STEPS[n];
  return a.look === b.look && Math.min(a.px, dpr) <= Math.min(b.px, dpr) ? nextStep(n, dpr) : n;
}
/** Remembered step ("step:time"), forgotten after three days: a hot phone is not a slow phone for ever. */
export function remembered(s: string | null, now: number): number | null {
  const m = /^(\d):(\d+)$/.exec(s ?? ''); if (!m) return null;
  return +m[1] <= OLD && now - +m[2] < 3 * 864e5 ? +m[1] : null;
}

const SLOW = 24, VERY_SLOW = 40, WINDOW = 150;
export class SlowWatch {
  private t: number[] = []; private span = 0; private wait: number;
  constructor(warmUp = 6000) { this.wait = warmUp; }
  /** Start again: after a step, a pause, or a tab that was hidden. */
  reset(wait = 4000) { this.t.length = 0; this.span = 0; this.wait = wait; }
  /** One frame took `ms`. True: too slow for a while (the last step, to the old look, only when `last` and very slow). */
  add(ms: number, last = false): boolean {
    if (ms > 1000) { this.reset(1500); return false; } // tab was hidden, or a dialog was open
    if (this.wait > 0) { this.wait -= ms; return false; }
    this.t.push(ms); this.span += ms;
    if (this.span < 3000 && this.t.length < WINDOW) return false;
    const s = this.t.slice().sort((a, b) => a - b), mid = s[s.length >> 1], n = s.length;
    this.t.length = 0; this.span = 0;
    if (n < 5) return true;
    // steady 30 a second is a phone saving power, not a slow one
    if (Math.abs(mid - 33.4) < 1.5 && s[Math.floor(n * 0.1)] > 29 && s[Math.floor(n * 0.9)] < 38) return false;
    return mid > (last ? VERY_SLOW : SLOW);
  }
}
