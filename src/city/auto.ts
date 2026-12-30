// Automatic quality: watches the time between frames and says when to take a step down.
// px: canvas pixels per CSS pixel at the start of a step; within min..max it follows the frame rate, up as well as down (PixelTuner).
export const STEPS = [
  { look: 'high', px: 2, min: 1, max: 2 }, // desktop starts here
  { look: 'low', px: 1.75, min: 1, max: 2.2 }, // phones here
  { look: 'lite', px: 1.25, min: 0.8, max: 1.5 }, // the setting "더 낮음": smooth before sharp
  { look: 'old', px: 1, min: 1, max: 1 }, // the plain grey boxes: only when the city cannot run (slow frames never lead here)
] as const;
export const PHONE = 1, LITE = 2, OLD = STEPS.length - 1;
/** The step down for slow frames, or null at the last one that still shows the city. */
export const slower = (i: number): number | null => (i + 1 >= OLD ? null : i + 1);
/** The next step down. */
export const nextStep = (i: number): number => Math.min(i + 1, OLD);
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

/** Picture sharpness that follows the frame rate: down a notch when frames get slow, back up after a while of smooth ones. A size that
 * proved too much is left alone for a while, longer each time, so it does not swing. */
export class PixelTuner {
  private t: number[] = []; private wait: number; private good = 0; private ceil = Infinity; private ceilT = 0; private hold = 45;
  constructor(public px: number, public min: number, public max: number, warmUp = 5000) { this.wait = warmUp; }
  set(px: number, min: number, max: number) { this.px = px; this.min = min; this.max = max; this.ceil = Infinity; this.reset(); }
  reset(wait = 1500) { this.t.length = 0; this.wait = Math.max(this.wait, wait); this.good = 0; }
  /** At its lowest, and still slow: only a simpler look helps. */
  get floor() { return this.px <= this.min + 1e-3; }
  /** One frame took `ms`. A new size to draw at, or null. */
  add(ms: number): number | null {
    if (ms > 1000) { this.reset(); return null; }
    this.ceilT = Math.max(0, this.ceilT - ms / 1000); if (!this.ceilT) this.ceil = Infinity;
    if (this.wait > 0) { this.wait -= ms; return null; }
    this.t.push(ms); if (this.t.length < 75) return null;
    const s = this.t.sort((a, b) => a - b), mid = s[37], p85 = s[63]; this.t = [];
    if (Math.abs(mid - 33.4) < 1.5 && s[7] > 29 && s[67] < 38) return null; // a phone saving power
    if (mid > 20.5) { // under 49 a second
      this.good = 0; if (this.floor) return null;
      this.ceil = this.px; this.ceilT = this.hold; this.hold = Math.min(600, this.hold * 2);
      this.px = Math.max(this.min, this.px * (mid > 30 ? 0.75 : 0.87)); this.wait = 400; return this.px;
    }
    this.good = p85 < 19 ? this.good + 1 : 0;
    const up = Math.min(this.max, this.px * 1.15);
    if (this.good < 3 || up <= this.px + 1e-3 || up >= this.ceil - 1e-3) return null;
    this.good = 0; this.px = up; this.wait = 400; return up;
  }
}
