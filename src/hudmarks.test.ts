import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { flightPath, pin } from './hudmarks';
import { Suit, ZERO_INPUT } from './flight';
import { stage } from './missions';
const N = new Vector3(0, 0, 1), U = new Vector3(0, 1, 0), at = (x: number, y: number, z: number) => flightPath(N, U, new Vector3(x, y, z))!;
it('flight path marker: right is right, up is up, nothing when at rest, pinned when far out', () => {
  expect(at(0, 0, 9)).toEqual({ x: 0, y: 0 }); expect(at(-9, 0, 9).x).toBeCloseTo(45); expect(at(0, -9, 9).y).toBeCloseTo(-45); expect(at(0, 9, 0).y).toBeCloseTo(90); expect(flightPath(N, U, new Vector3(0, 0, 1))).toBe(null);
  expect(pin(10, 5, 40, 40)).toEqual({ x: 10, y: 5, held: false }); expect(pin(0, -90, 40, 45)).toEqual({ x: 0, y: -45, held: true });
});
it('on the pitch ladder it reads the climb angle; pulling, the nose stands above it', () => {
  const s = new Suit(); stage(s, { mode: 'cruise', y: 500, v: 60 }, 0, 0, 0); for (let i = 0; i < 50; i++) { s.step({ ...ZERO_INPUT, ly: -0.7, ry: -0.7 }); }
  const nose = new Vector3(0, 1, 0).applyQuaternion(s.q), up = new Vector3(0, 0, -1).applyQuaternion(s.q), m = flightPath(nose, up, s.vel)!, D = 180 / Math.PI;
  expect(m.y).toBeLessThan(-0.5); expect(Math.asin(nose.y) * D + m.y).toBeCloseTo(Math.asin(s.vel.y / s.vel.length()) * D, 0);
});
