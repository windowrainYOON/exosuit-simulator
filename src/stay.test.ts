import { afterAll, describe, expect, it } from 'vitest';
import { Suit, ZERO_INPUT } from './flight';
import { DT } from './flight/config';
import { levelled, LEVELS, setLevel } from './level';
import { courseOf, medal, Run } from './race';
import { STAY } from './stay';
import { SQUARE, squareBoxes, STEPS3 } from './city/squareplan';

const fly = (who: 'good' | 'idle' | 'away') => {
  const c = levelled(courseOf('square')!), s = new Suit(), r = new Run(c, s); s.pos.set(SQUARE.x, 26, 1600); s.mode = 'hover'; let n = 0;
  while (!r.done && n++ < 60 * 600) { const q = r.stay!.now; if (who === 'good' && q) { const d = Math.hypot(q.x - s.pos.x, q.z - s.pos.z), k = Math.min(1, (25 * DT) / Math.max(d, 0.01)); s.pos.x += (q.x - s.pos.x) * k; s.pos.z += (q.z - s.pos.z) * k; if (d < 4) { s.pos.y = q.kind === 'look' ? 1 : q.y; s.mode = q.kind === 'look' ? 'ground' : 'hover'; } } if (who === 'away' && n < 60 * 20) s.pos.x = 400; else if (who === 'away' && n === 60 * 20) s.pos.x = SQUARE.x; s.vel.set(0, 0, 0); r.tick(); }
  return { r, c, m: medal(c, r.t) };
};
describe('the night at the square', () => {
  afterAll(() => setLevel('normal'));
  for (const l of LEVELS) it(`${l}: who helps gets gold, who only stays still finishes`, () => { setLevel(l); for (let i = 0; i < 4; i++) { const a = fly('good'), b = fly('idle'); expect([a.r.done, a.m, a.r.stay!.helped >= 3, a.r.stay!.drop]).toEqual([true, 0, true, 1]); expect([b.r.done, b.m !== null && b.m > 0, b.r.stay!.helped]).toEqual([true, true, 0]); } });
  it('time stands still outside', () => { setLevel('normal'); const a = fly('away'); expect(a.r.t).toBeGreaterThan(STAY.long + 19); });
  it('the steps can be walked up', () => { const b = squareBoxes(); expect(b.length).toBe(STEPS3.n); b.forEach((q, i) => { if (i) expect(q.h - b[i - 1].h).toBeLessThan(0.5); }); void ZERO_INPUT; });
});
