// Mouse and keyboard on the real flight code.
import { describe, expect, it } from 'vitest';
import { cfg, Suit, ZERO_INPUT } from './flight';
import { stage } from './missions';
import { type Act, CARD, KEYS, PcPilot } from './pckeys';

const DT = 1 / 60, RAD = Math.PI / 180, NONE = { beam: false, rocket: false, missile: false };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
class Rig {
  s = new Suit(); p = new PcPilot(); t = 0;
  constructor(mode: 'ground' | 'hover' | 'cruise', y = 0, v = 40) { const s = this.s; stage(s, { mode, y, v }, 0, 0, 0); this.p.sync(s); }
  run(sec: number, on: Act[] = [], each?: () => void) { for (let t = 0; t < sec; t += DT) { this.s.step(this.p.step(new Set(on), NONE, this.s, DT)); each?.(); this.t += DT; } return this; }
  until(ok: () => boolean, on: Act[], max = 12) { let t = 0; for (; t < max && !ok(); t += DT) this.run(DT * 0.9, on); return t; }
  get course() { return Math.atan2(this.s.vel.x, this.s.vel.z); } get climb() { return Math.asin(this.s.vel.y / Math.max(this.s.vel.length(), 1)); }
}
describe('mouse and keys', () => {
  it('hovering: W A S D go where the view points, Space and C straight up and down, nothing pressed = stays', () => {
    const r = new Rig('hover', 40); r.p.look(Math.PI / 2, 0); r.run(3, ['fwd']); const v = r.s.vel; expect(Math.hypot(v.x, v.z)).toBeGreaterThan(5); expect(Math.abs(wrap(r.course - r.p.yaw))).toBeLessThan(0.15);
    const u = new Rig('hover', 40).run(2, ['up']); expect(u.s.pos.y).toBeGreaterThan(50); expect(Math.hypot(u.s.vel.x, u.s.vel.z)).toBeLessThan(0.5); const d = new Rig('hover', 60).run(2, ['down']); expect(d.s.pos.y).toBeLessThan(50);
    const still = new Rig('hover', 40).run(3); expect(still.s.vel.length()).toBeLessThan(0.3);
  });
  it('Shift + W goes into cruise, S held comes back to a hover', () => {
    const r = new Rig('hover', 60); expect(r.until(() => r.s.mode === 'cruise', ['fwd', 'boost'])).toBeLessThan(5); r.run(3, ['fwd']); expect(r.until(() => r.s.mode === 'hover', ['back'])).toBeLessThan(4);
  });
  it('cruising: the suit flies where the view points and holds it, hands off', () => {
    for (const [side, up] of [[60, 0], [-60, 20], [30, -20], [0, 50], [95, 0]]) {
      const r = new Rig('cruise', 600), at = r.course; r.p.look(side * RAD, -up * RAD); let over = 0;
      r.run(7, [], () => (over = Math.max(over, -Math.sign(side) * wrap(r.course - at) - Math.abs(side) * RAD)));
      expect(Math.abs(wrap(r.course - at + side * RAD)), `${side} ${up} course`).toBeLessThan(3 * RAD); expect(Math.abs(r.climb - up * RAD), `${side} ${up} climb`).toBeLessThan(3 * RAD); expect(Math.abs(r.s.bank), `${side} ${up} bank`).toBeLessThan(5 * RAD); if (side) expect(over, `${side} ${up} over`).toBeLessThan(6 * RAD);
    }
  });
  it('W is faster, Shift + W faster still, S slower', () => {
    const v = (on: Act[], sec = 3) => new Rig('cruise', 600).run(sec, on).s.vel.length(), a = v([]), b = v(['fwd']), c = v(['fwd', 'boost']), d = v(['back'], 1); expect(b).toBeGreaterThan(a + 5); expect(c).toBeGreaterThan(b + 3); expect(d).toBeLessThan(35);
  });
  it('one tap of Q or E is one barrel roll and the way stays', () => {
    for (const k of ['rollL', 'rollR'] as const) { const r = new Rig('cruise', 600), at = r.course; let turned = 0, was = r.s.bank; const c = () => { turned += wrap(r.s.bank - was); was = r.s.bank; }; r.run(0.1, [k], c); r.run(4, [], c); expect(Math.abs(Math.abs(turned) / Math.PI / 2 - 1), k).toBeLessThan(0.08); expect(Math.abs(wrap(r.course - at))).toBeLessThan(12 * RAD); expect(r.s.mode).toBe('cruise'); }
  });
  it('V: a loop while held; let go upside down = the other way, upright', () => {
    const r = new Rig('cruise', 600), at = r.course; let top = false; expect(r.until(() => { top ||= r.climb > 1.3; return top && r.climb < -1.2; }, ['loop'])).toBeLessThan(12);
    const h = new Rig('cruise', 600); h.until(() => Math.cos(h.course - at) < -0.5 && h.climb < 0.4, ['loop']); h.run(5); expect(Math.cos(h.course - at)).toBeLessThan(-0.9); expect(Math.abs(h.s.bank)).toBeLessThan(0.2); expect(h.s.mode).toBe('cruise');
  });
  it('X stops, Z cuts the thrust, Space lights it again, Space held climbs straight up', () => {
    const x = new Rig('cruise', 600, 70); x.run(0.1, ['stop']); expect(x.until(() => x.s.mode === 'hover' && x.s.vel.length() < 3, [])).toBeLessThan(6);
    const z = new Rig('cruise', 900); z.run(0.1, ['cut']); z.run(2); expect(z.s.mode).toBe('fall'); z.run(0.1, ['up']); z.run(1.5); expect(z.s.mode).not.toBe('fall');
    const u = new Rig('cruise', 300); expect(u.until(() => u.s.vClimb, ['up'])).toBeLessThan(6);
  });
  it('on the ground: Space short jumps, long takes off; C lands softly', () => {
    const j = new Rig('ground'); j.run(0.15, ['up']); let top = 0; j.run(2, [], () => (top = Math.max(top, j.s.pos.y - cfg.comHeight))); expect(top).toBeGreaterThan(0.4); expect(j.s.mode).toBe('ground');
    const r = new Rig('ground'); r.run(1.2, ['up']); r.run(2); expect(r.s.mode).toBe('hover'); let last = 0; expect(r.until(() => { if (r.s.mode === 'ground') return true; last = -r.s.vel.y; return false; }, ['down'], 20)).toBeLessThan(15); expect(last).toBeLessThan(cfg.hardLandSpeed);
  });
  it('a dive or a loop let go comes out level by itself; a view held by the mouse stays', () => {
    const c = new Rig('cruise', 900); c.run(2, ['down']); expect(c.climb).toBeLessThan(-0.7); c.run(5); expect(Math.abs(c.climb)).toBeLessThan(0.06);
    const l = new Rig('cruise', 900); let top = false; l.until(() => { top ||= l.climb > 1.3; return top && l.climb < -1.2; }, ['loop']); l.run(6); expect(Math.abs(l.climb)).toBeLessThan(0.1); expect(l.s.mode).toBe('cruise');
    const m = new Rig('cruise', 1500); m.p.look(0, 0.6); m.run(6); expect(m.climb).toBeLessThan(-0.5);
    const x = new Rig('cruise', 300); x.run(4, ['up']); x.run(0.1, ['stop']); x.run(5); expect(x.s.mode).toBe('hover'); expect(Math.abs(x.p.pitch)).toBeLessThan(0.1);
  });
  it('left button: one hand after the other; R: both', () => {
    const r = new Rig('hover', 40), shot = (beam: boolean, on: Act[] = []) => r.p.step(new Set(on), { ...NONE, beam }, r.s, DT), a = shot(true); shot(false); const b = shot(true); expect(a.lt + a.rt).toBe(1); expect(b.lt + b.rt).toBe(1); expect(a.lt).not.toBe(b.lt); shot(false); const c = shot(false, ['chest']); expect([c.lt, c.rt]).toEqual([1, 1]);
  });
  it('another device takes over: nothing of mouse and keys stays in the flight', () => {
    const r = new Rig('cruise', 600); r.p.look(1, 0); r.run(1); expect(r.s.desk).not.toBe(null); r.p.release(r.s); expect(r.s.desk).toBe(null); const plain = new Suit(); expect(plain.desk).toBe(null); plain.step(ZERO_INPUT); expect(plain.desk).toBe(null);
  });
  it('the card names every key that does something', () => { const t = CARD.flatMap(([, r]) => r.map(([k]) => k)).join(' '); for (const k of Object.keys(KEYS)) if (/^Key/.test(k)) expect(t).toContain(k.slice(3)); });
});
