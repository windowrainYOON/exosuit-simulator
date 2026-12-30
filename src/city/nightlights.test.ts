import { describe, expect, it } from 'vitest';
import { lightsOn, stretches } from './nightlights';
describe('lights of the streets from afar', () => {
  const x = Float32Array.from([0, 50, 100, 200, 200, 200, 100]), z = Float32Array.from([0, 0.5, 0, 0, 100, 200, 90]), edges = Uint32Array.from([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 2, 6]);
  it('joins what goes straight on, turns at corners, takes every road once', () => {
    const s = stretches({ x, z, edges }); let sum = 0; for (let i = 0; i < s.length; i += 4) sum += Math.hypot(s[i + 2] - s[i], s[i + 3] - s[i + 1]);
    expect(s.length / 4).toBe(3); expect(sum).toBeCloseTo(490, 0);
  });
  it('puts lamps and moving cars on them, within the room', () => {
    const s = Float32Array.from([0, 0, 4000, 0]), l = lightsOn(s, 1e5), cars = l.own.filter((_, i) => i % 4 === 3 && l.own[i] >= 1).length; expect(cars).toBeGreaterThan(20); expect(l.count - cars).toBeGreaterThan(80);
    for (let i = 0; i < l.count; i++) expect((l.own[i * 4 + 3] >= 1) === (l.own[i * 4 + 1] !== 0)).toBe(true);
    expect(lightsOn(s, 1e5, Math.random, Float32Array.from([5, 5, 9, 9])).own.slice(-3)[2]).toBeLessThan(1);
    expect(lightsOn(s, 60).count).toBeLessThan(130);
  });
});
