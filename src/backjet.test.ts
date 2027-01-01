import { describe, expect, it } from 'vitest';
import { BackJet, type JetState } from './backjet';
const st = (o: Partial<JetState> = {}): JetState => ({ mode: 'hover', onGround: false, running: false, launched: false, launchT: 0, vert: 0, vClimb: false, throttle: 0, crashed: false, stun: 0, slam: false, cling: null, vel: { x: 0, y: 0, z: 0 }, ...o });
const go = (j: BackJet, n: number, f: (i: number) => JetState, hold = false, brake = false) => { for (let i = 0; i < n; i++) j.step(1 / 60, f(i), hold, brake); return j; };
describe('the jets in his back', () => {
  it('shut and out while he hovers, walks, glides along or falls', () => { for (const s of [st(), st({ mode: 'ground', onGround: true, vel: { x: 0, y: 0, z: 1.4 } }), st({ mode: 'cruise', vel: { x: 0, y: 0, z: 60 } }), st({ mode: 'fall', vel: { x: 0, y: -40, z: 0 } })]) { const j = go(new BackJet(), 120, () => s); expect([j.s, j.k]).toEqual([0, 0]); } });
  it('a run, a start from the ground, a climb, gaining speed, a train: open, then burning', () => {
    const on = [go(new BackJet(), 60, () => st({ mode: 'ground', onGround: true, running: true, vel: { x: 0, y: 0, z: 8 } })), go(new BackJet(), 40, (i) => st({ mode: i ? 'hover' : 'ground', onGround: !i, launched: !i })), go(new BackJet(), 60, () => st({ vert: 1, vel: { x: 0, y: 12, z: 0 } })), go(new BackJet(), 60, (i) => st({ mode: 'cruise', throttle: 1, vel: { x: 0, y: 0, z: 30 + i * 0.3 } })), go(new BackJet(), 60, () => st(), true)];
    for (const j of on) expect(j.s > 0.4 && j.k > 0.35).toBe(true);
    const j = new BackJet(); let lit = 0, open = 0; for (let i = 1; i < 60; i++) { j.step(1 / 60, st(), true); if (!open && j.s > 0.3) open = i; if (!lit && j.k > 0.05) lit = i; } expect(open > 0 && lit > open).toBe(true); // no flame under shut plates
  });
  it('gives the plates up to the airbrake, and shuts after the push', () => { const j = go(new BackJet(), 60, () => st(), true); go(j, 60, () => st({ mode: 'cruise', throttle: 1, vel: { x: 0, y: 0, z: 50 } }), false, true); expect([j.s < 0.01, j.k < 0.01]).toEqual([true, true]); });
});
