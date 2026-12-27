import { describe, expect, it } from 'vitest';
import { nextStep, OLD, PHONE, remembered, slower, SlowWatch, STEPS } from './auto';

const run = (w: SlowWatch, ms: (i: number) => number, seconds: number, last = false) => { let t = 0; for (let i = 0; t < seconds * 1000; i++) { t += ms(i); if (w.add(ms(i), last)) return t / 1000; } return null; };
describe('automatic quality', () => {
  it('leaves a smooth flight alone, hitches included', () => {
    expect(run(new SlowWatch(), () => 16.7, 60)).toBeNull();
    expect(run(new SlowWatch(), (i) => (i % 40 ? 16.7 : 120), 60)).toBeNull();
  });
  it('steps down within ten seconds of slow frames', () => { expect(run(new SlowWatch(), (i) => 28 + (i % 5) * 4, 60)).toBeLessThan(10); });
  it('takes steady 30 fps for a power saver', () => { expect(run(new SlowWatch(), (i) => 33.3 + (i % 3) * 0.3, 60)).toBeNull(); });
  it('gives up the new look only when it is very slow', () => {
    expect(run(new SlowWatch(), (i) => 28 + (i % 5) * 2, 60, true)).toBeNull();
    expect(run(new SlowWatch(), (i) => 50 + (i % 5) * 4, 60, true)).toBeLessThan(10);
  });
  it('does not count a hidden tab', () => { const w = new SlowWatch(0); for (let i = 0; i < 40; i++) expect(w.add(1500)).toBe(false); });
  it('ends at the old look from everywhere, and each step changes something', () => {
    for (const dpr of [1, 1.25, 2, 3]) for (const start of [0, PHONE]) {
      let i = start, n = 0;
      while (i < OLD && n++ < 9) { const j = nextStep(i, dpr), a = STEPS[i], b = STEPS[j]; expect(j).toBeGreaterThan(i); expect(a.look !== b.look || Math.min(b.px, dpr) < Math.min(a.px, dpr)).toBe(true); i = j; }
      expect(i).toBe(OLD);
    }
  });
  it('slow frames never take the city away', () => {
    for (const dpr of [1, 2, 3]) for (const start of [0, PHONE]) { let i = start; for (let n = 0; n < 12; n++) i = slower(i, dpr) ?? i; expect(STEPS[i].look).toBe('lite'); expect(slower(i, dpr)).toBeNull(); }
  });
  it('remembers a step for three days', () => {
    expect(remembered('4:1000', 2000)).toBe(4); expect(remembered('4:1000', 4 * 864e5)).toBeNull(); expect(remembered('9:1', 2)).toBeNull(); expect(remembered(null, 0)).toBeNull();
  });
});
