import { describe, expect, it } from 'vitest';
import { Eye } from './post';
describe('the eye', () => {
  it('opens in the shade, narrows in the sun, within limits', () => { const e = new Eye(); expect(e.goal(2, 0.5, 0)).toBeGreaterThan(1.2); expect(e.goal(2, 0.5, 1)).toBeLessThan(1); expect(e.goal(9, 0.01, 0)).toBeLessThanOrEqual(1.35); expect(e.goal(0.1, 0.3, 0)).toBeLessThan(1.06); });
  it('squints faster than it opens', () => { const a = new Eye(), b = new Eye(); a.value = 1.3; b.value = 0.9; a.step(1, 0.4); b.step(1.2, 0.4); expect((1.3 - a.value) / 0.3).toBeGreaterThan((b.value - 0.9) / 0.3); });
});
