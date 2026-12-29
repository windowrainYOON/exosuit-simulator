import { describe, expect, it } from 'vitest';
import { nextStep, OLD, PHONE, PixelTuner, remembered, slower, SlowWatch, STEPS } from './auto';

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
  it('ends at the old look from everywhere, and each step is a simpler look', () => {
    for (const start of [0, PHONE]) { let i = start, n = 0; while (i < OLD && n++ < 9) { const j = nextStep(i); expect(j).toBeGreaterThan(i); expect(STEPS[j].look).not.toBe(STEPS[i].look); i = j; } expect(i).toBe(OLD); }
  });
  it('slow frames never take the city away', () => { for (const start of [0, PHONE]) { let i = start; for (let n = 0; n < 12; n++) i = slower(i) ?? i; expect(STEPS[i].look).toBe('lite'); } });
  // a phone whose frame takes `load` ms per squared pixel ratio, never under 16.7
  const phone = (load: (t: number) => number, seconds: number, px = 1.5) => { const w = new PixelTuner(px, 0.8, 2), out: [number, number][] = []; let t = 0, prev = 0; while (t < seconds * 1000) { const ms = Math.max(16.7, load(t / 1000) * w.px ** 2); t += ms; const n = w.add(ms); if (n) { out.push([t / 1000, n]); prev++; } } return { w, out, prev }; };
  it('sharpens a fast phone to the top, and a hitch while loading does not cost it for ever', () => {
    expect(phone(() => 3, 60).w.px).toBeCloseTo(2, 1);
    const p = phone((t) => (t < 14 ? 30 : 4), 240); expect(Math.min(...p.out.map((o) => o[1]))).toBeLessThan(1); expect(p.w.px).toBeGreaterThan(1.7);
  });
  it('settles on what a slower phone can do without swinging', () => { const p = phone(() => 11, 300); expect(11 * p.w.px ** 2).toBeLessThan(21); expect(p.w.px).toBeGreaterThan(1); expect(p.prev).toBeLessThan(16); });
  it('remembers a step for three days', () => {
    expect(remembered('2:1000', 2000)).toBe(2); expect(remembered('2:1000', 4 * 864e5)).toBeNull(); expect(remembered('9:1', 2)).toBeNull(); expect(remembered(null, 0)).toBeNull();
  });
});
