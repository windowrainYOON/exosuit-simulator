import { describe, expect, it } from 'vitest';
import { BackJet, type JetState, type Need } from './backjet';
import PLATES from './jetplates.json';
const st = (o: Partial<JetState> = {}): JetState => ({ mode: 'hover', onGround: false, running: false, launched: false, launchT: 0, vert: 0, vClimb: false, throttle: 0, crashed: false, stun: 0, slam: false, cling: null, vel: { x: 0, y: 0, z: 0 }, ...o });
const go = (j: BackJet, n: number, f: (i: number) => JetState, need: Need = {}) => { for (let i = 0; i < n; i++) j.step(1 / 60, f(i), need); return j; }, on = (j: BackJet) => [j.back, j.chest, j.calf].map((f) => f.k > 0.25), v = (y: number, z = 0) => ({ x: 0, y, z });
describe('the helper jets', () => {
  it('all out on a walk, a glide and a fall; a hover keeps only the back pair idling', () => { for (const s of [st({ mode: 'ground', onGround: true, vel: v(0, 1.4) }), st({ mode: 'cruise', throttle: 0.5, vel: v(0, 60) }), st({ mode: 'fall', vel: v(-40) })]) expect(go(new BackJet(), 120, () => s).k).toBe(0); const j = go(new BackJet(), 120, () => st({ vert: 0.5, vel: v(6) })); expect([j.back.k > 0.12 && j.back.k < 0.25, j.chest.s, j.calf.s]).toEqual([true, 0, 0]); });
  it('with free hands only for more push than they give', () => {
    expect(on(go(new BackJet(), 40, (i) => st({ mode: i ? 'hover' : 'ground', onGround: !i, launched: !i })))).toEqual([true, true, true]); expect(on(go(new BackJet(), 60, () => st({ vert: 1, vel: v(12) })))).toEqual([true, true, true]);
    const boost = (t: number) => on(go(new BackJet(), 60, (i) => st({ mode: 'cruise', throttle: t, vel: v(0, 30 + i * 0.3) }))); expect([boost(1), boost(0.6)]).toEqual([[true, true, true], [false, false, false]]); expect(on(go(new BackJet(), 60, () => st({ mode: 'ground', onGround: true, running: true, vel: v(0, 8) })))).toEqual([true, false, false]);
  });
  it('hands that aim or carry: they take over, more with both; a train: back and calves, nothing toward it', () => { const one = go(new BackJet(), 60, () => st(), { busy: 0.5 }), two = go(new BackJet(), 60, () => st(), { busy: 1 }); expect([on(one), on(two), two.chest.k > one.chest.k]).toEqual([[true, true, true], [true, true, true], true]); expect(on(go(new BackJet(), 60, () => st(), { hold: true }))).toEqual([true, false, true]); });
  it('a hard brake: the chest blows, the back plates belong to the airbrake', () => { expect(on(go(new BackJet(), 60, () => st({ mode: 'cruise', vel: v(0, 50) }), { brake: 0.9 }))).toEqual([false, true, false]); });
  it('no flame before its plate is out of the way', () => { const j = new BackJet(); let lit = 0, open = 0; for (let i = 1; i < 60; i++) { j.step(1 / 60, st(), { busy: 1 }); if (!open && j.calf.s > 0.5) open = i; if (!lit && j.calf.k > 0.05) lit = i; } expect(open > 0 && lit >= open).toBe(true); });
  it('the plates: one on each side under the chest, two in each calf', () => expect(PLATES.map((p) => `${p.name}${p.side}`).sort()).toEqual(['calfin-1', 'calfin1', 'calfout-1', 'calfout1', 'chest-1', 'chest1']));
});
