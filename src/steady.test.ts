// Straight up and down from the hand jets, and flight modes that real, shaky thumbs keep (thumbs.ts, seeded).
import { describe, expect, it } from 'vitest';
import { DT, cfg } from './flight/config';
import { stage } from './missions';
import { type Input, Suit, ZERO_INPUT } from './flight';
import { thumbs } from './thumbs';

const N = 60;
const run = (s: Suit, inp: (t: number) => Partial<Input>, sec: number, each?: (t: number) => void) => { for (let t = 0; t < sec; t += DT) { s.step({ ...ZERO_INPUT, ...inp(t) }); each?.(t); } return s; };
const out = (v: number) => ({ lx: -v, rx: v }), both = (v: number) => ({ ly: v, ry: v });
const hover = (y = 150) => { const s = new Suit(); stage(s, { mode: 'hover', y }); return s; };
const cruise = (v = 60) => { const s = new Suit(); stage(s, { mode: 'cruise', y: 400, v }); return s; };
/** How many of N players pass. */
const players = (f: (hand: ReturnType<typeof thumbs>) => boolean) => { let ok = 0; for (let i = 1; i <= N; i++) if (f(thumbs(i))) ok++; return ok; };

describe('hover climb and descent are straight up and down', () => {
  it('steady thumbs: no drift, no turn, no lean, from the hands', () => {
    for (const v of [0.4, 0.65, -0.4, -0.6]) {
      const s = run(hover(), () => out(v), 3);
      expect(Math.hypot(s.pos.x, s.pos.z)).toBeLessThan(0.05);
      expect(Math.sign(s.pos.y - 150 - cfg.comHeight)).toBe(Math.sign(v));
      expect(Math.abs(s.up().y)).toBeGreaterThan(0.999);
      for (const F of [s.FL, s.FR]) { expect(F.y).toBeGreaterThan(0); expect(Math.hypot(F.x, F.z)).toBeLessThan(0.02 * F.y); } // the reaction is straight up, so the exhaust is straight down
    }
  });
  it('the hands take more of the climb the wider the arms, and less of the weight going down', () => {
    const hands = (v: number) => { const s = run(hover(), () => out(v), 0.6); return s.FL.y + s.FR.y; };
    expect(hands(0.65)).toBeGreaterThan(hands(0.4)); expect(hands(-0.5)).toBeLessThan(hands(0.4) * 0.7);
  });
  it('shaky, uneven thumbs: still straight, never interrupted', () => {
    for (const v of [0.6, 0.5, -0.5]) {
      let drift = 0;
      const ok = players((h) => { const s = hover(); let held = true; run(s, () => h(out(v)), 4, (t) => { if (t > 0.5 && s.vert !== Math.sign(v)) held = false; }); const d = Math.hypot(s.pos.x, s.pos.z); drift = Math.max(drift, held ? d : 0); return held && Math.abs(s.heading) < 0.02; });
      expect(ok).toBeGreaterThanOrEqual(N - 2); expect(drift).toBeLessThan(1);
    }
  });
  it('from a slide: brakes calmly to straight up', () => {
    const s = run(hover(), () => both(-0.5), 1.2), v0 = Math.hypot(s.vel.x, s.vel.z);
    expect(v0).toBeGreaterThan(3); run(s, () => out(0.6), 0.2); expect(Math.hypot(s.vel.x, s.vel.z)).toBeGreaterThan(v0 * 0.5);
    run(s, () => out(0.6), 3.5); expect(Math.hypot(s.vel.x, s.vel.z)).toBeLessThan(0.5);
  });
  it('a clear other command, both ways, takes over within 0.4 s; lifting the thumbs within 0.1 s', () => {
    for (const p of [both(-0.8), both(0.8), { lx: 0.7, rx: 0.7 }, { ly: 0.8, ry: -0.8 }]) {
      const s = run(hover(), () => out(0.6), 1.5); let t0 = Infinity; run(s, () => p, 1, (t) => { if (!s.vert) t0 = Math.min(t0, t); }); expect(t0).toBeLessThan(0.4);
    }
    const s = run(hover(), () => out(0.6), 1.5); run(s, () => ({}), 0.1); expect(s.vert).toBe(0);
  });
  it('sideways and forward flight still work with thumbs a little apart', () => {
    const s = run(hover(), () => ({ ly: -0.6, ry: -0.6, lx: -0.12, rx: 0.12 }), 2); expect(s.vert).toBe(0); expect(Math.hypot(s.vel.x, s.vel.z)).toBeGreaterThan(5);
  });
  it('emergency stop, thrust cut and settling on the ground still work out of a climb or descent', () => {
    const s = run(hover(), () => out(0.6), 1); run(s, () => out(-1), 0.3); expect(s.mode).toBe('fall');
    const g = hover(8); run(g, () => out(-0.45), 6); expect(['ground', 'hover']).toContain(g.mode); expect(g.onGround).toBe(true);
    const c = cruise(50); let stop = false; run(c, () => ({}), 0.5); run(c, () => both(1), 0.4, () => { stop ||= c.braked; }); expect(stop).toBe(true);
  });
});

describe('modes stay on with shaky thumbs', () => {
  it('hold-to-launch charge fires', () => { expect(players((h) => { const s = hover(); let l = false; run(s, () => h(out(1.2)), 3, () => { l ||= s.launched; }); return l; })).toBeGreaterThanOrEqual(N - 6); });
  it('launch held on: into the vertical climb and still climbing at 7 s', () => { expect(players((h) => { const s = hover(20); run(s, () => h(out(1.2)), 7); return s.mode === 'cruise' && s.vClimb; })).toBeGreaterThanOrEqual(N - 6); });
  it('cruise vertical climb: kept through a loosening grip, left by a clear push', () => {
    expect(players((h) => { const s = cruise(); run(s, () => h(both(-0.65)), 12, () => {}); if (!s.vClimb) return false; run(s, () => h(both(-0.3)), 2); return s.vClimb; })).toBeGreaterThanOrEqual(N - 6);
    const s = cruise(); run(s, () => both(-0.65), 4); run(s, () => ({}), 1); expect(s.vClimb).toBe(true); let t0 = Infinity; run(s, () => both(0.6), 1, (t) => { if (!s.vClimb) t0 = Math.min(t0, t); }); expect(t0).toBeLessThan(0.3);
  });
  it('barrel roll both ways: never turns into a thrust cut', () => {
    for (const r of [1, -1]) expect(players((h) => { const s = cruise(); run(s, () => h({ ly: r, ry: -r }), 0.4); run(s, () => h({ ly: r, ry: -r, lx: 0.9, rx: -0.9 }), 2.4); return s.mode === 'cruise'; })).toBeGreaterThanOrEqual(N - 1);
  });
  it('bank by opposite hands, then a pull with one hand: a thumb that swings in an arc keeps the turn', () => {
    expect(cfg.diagArc).toBeGreaterThan(0);
    const s = cruise(); run(s, () => ({ ly: 0.9, ry: -0.9 }), 0.8); expect(s.bank).toBeGreaterThan(0.6);
    run(s, () => ({ ry: -0.95, rx: 0.4 }), 1.5); expect(s.bank).toBeGreaterThan(0.4); // 23 deg off straight down: still the pull, not weight to the left
  });
});
