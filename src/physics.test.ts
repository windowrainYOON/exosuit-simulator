// Sign table: one row per stick direction. These gate the deploy.
import { describe, expect, it } from 'vitest';
import { Euler, Vector3 } from 'three';
import { DT } from './config';
import { type Input, shape, Suit, ZERO_INPUT } from './physics';

const run = (s: Suit, inp: Partial<Input>, sec: number) => {
  for (let i = 0; i < sec / DT; i++) s.step({ ...ZERO_INPUT, ...inp });
  return s;
};
const euler = (s: Suit) => new Euler().setFromQuaternion(s.q, 'YXZ');
const fwd = (s: Suit) => new Vector3(0, 0, 1).applyQuaternion(s.q);

describe('stick curve', () => {
  it('hits trim and max angles, odd and monotonic', () => {
    expect(shape(0)).toBe(0);
    expect(shape(0.45)).toBeCloseTo(18);
    expect(shape(1)).toBeCloseTo(82);
    expect(shape(-1)).toBeCloseTo(-82);
    for (let a = 0; a < 1; a += 0.05) expect(shape(a + 0.05)).toBeGreaterThan(shape(a));
  });
});

describe('hover sign table', () => {
  it('right stick right: exhaust -X, reaction +X, lean left (rotation.z < 0), drift left', () => {
    const s = run(new Suit(), { rx: 0.3 }, 0.5);
    expect(s.JR.x).toBeLessThan(0);
    expect(s.FR.x).toBeGreaterThan(0);
    expect(s.up().x).toBeGreaterThan(0);
    expect(euler(s).z).toBeLessThan(0);
    run(s, { rx: 0.3 }, 1);
    expect(s.vel.x).toBeGreaterThan(0);
  });

  it('left stick left: exhaust +X, reaction -X, lean right (rotation.z > 0), drift right', () => {
    const s = run(new Suit(), { lx: -0.3 }, 0.5);
    expect(s.JL.x).toBeGreaterThan(0);
    expect(s.FL.x).toBeLessThan(0);
    expect(s.up().x).toBeLessThan(0);
    expect(euler(s).z).toBeGreaterThan(0);
    run(s, { lx: -0.3 }, 1);
    expect(s.vel.x).toBeLessThan(0);
  });

  it('both sticks down: exhaust -Z, reaction +Z, pitch > 0, accelerate forward', () => {
    const s = run(new Suit(), { ly: -0.3, ry: -0.3 }, 0.5);
    expect(s.JL.z).toBeLessThan(0);
    expect(s.JR.z).toBeLessThan(0);
    expect(s.FL.z + s.FR.z).toBeGreaterThan(0);
    expect(euler(s).x).toBeGreaterThan(0);
    run(s, { ly: -0.3, ry: -0.3 }, 1);
    expect(s.vel.z).toBeGreaterThan(0);
  });

  it('left down + right up: yaw right (forward turns toward -X)', () => {
    const s = run(new Suit(), { ly: -0.5, ry: 0.5 }, 1);
    expect(s.heading).toBeLessThan(0);
    expect(fwd(s).x).toBeLessThan(0);
  });

  it('backward lean is 30% weaker than forward', () => {
    const f = run(new Suit(), { ly: -0.3, ry: -0.3 }, 2);
    const b = run(new Suit(), { ly: 0.3, ry: 0.3 }, 2);
    expect(Math.abs(euler(b).x)).toBeLessThan(Math.abs(euler(f).x));
  });
});

describe('hover assists', () => {
  it('holds altitude at neutral', () => {
    const s = run(new Suit(), {}, 3);
    expect(Math.abs(s.pos.y - 10)).toBeLessThan(0.1);
  });

  it('R2 climbs, L2 descends', () => {
    expect(run(new Suit(), { rt: 1 }, 1).vel.y).toBeGreaterThan(3);
    expect(run(new Suit(), { lt: 1 }, 1).vel.y).toBeLessThan(-3);
  });

  it('release: returns upright and brakes', () => {
    const s = run(new Suit(), { ly: -0.4, ry: -0.4 }, 2);
    const v0 = s.vel.length();
    run(s, {}, 5);
    expect(s.up().y).toBeGreaterThan(0.99);
    expect(s.vel.length()).toBeLessThan(v0 * 0.3);
  });
});

describe('cruise', () => {
  const cruising = () => {
    const s = new Suit();
    s.pos.y = 200;
    return run(s, { ly: -1, ry: -1 }, 3);
  };

  it('full forward enters cruise and goes fast', () => {
    const s = cruising();
    expect(s.mode).toBe('cruise');
    expect(s.vel.length()).toBeGreaterThan(30);
  });

  it('differential (left down, right up) banks right and turns right', () => {
    const s = run(cruising(), { ly: -1, ry: 0 }, 3);
    expect(s.bank).toBeGreaterThan(0);
    expect(s.vel.x).toBeLessThan(0);
  });

  it('right stick right banks left and turns left', () => {
    const s = run(cruising(), { ly: -0.5, ry: -0.5, rx: 1 }, 3);
    expect(s.bank).toBeLessThan(0);
    expect(s.vel.x).toBeGreaterThan(0);
  });

  it('holds altitude roughly at neutral', () => {
    const s = cruising();
    const y0 = s.pos.y;
    run(s, { ly: -0.5, ry: -0.5 }, 5);
    expect(s.mode).toBe('cruise');
    expect(Math.abs(s.pos.y - y0)).toBeLessThan(30);
  });

  it('flare (both sticks up) drops back to hover', () => {
    const s = run(cruising(), { ly: 1, ry: 1 }, 0.1);
    expect(s.mode).toBe('hover');
  });
});

describe('robustness', () => {
  it('hard landing freezes input', () => {
    const s = new Suit();
    s.pos.y = 2;
    s.vel.y = -10;
    run(s, {}, 0.3);
    expect(s.stun).toBeGreaterThan(0);
  });

  it('no NaN under random input for 120 s', () => {
    const s = new Suit();
    let seed = 1;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 120 / DT; i++) {
      if (i % 30 === 0) var inp: Input = { lx: r(), ly: r(), rx: r(), ry: r(), lt: Math.abs(r()), rt: Math.abs(r()) };
      s.step(inp!);
      expect(Number.isFinite(s.pos.y) && Number.isFinite(s.q.w)).toBe(true);
    }
  });
});
