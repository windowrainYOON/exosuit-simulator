import { describe, expect, it } from 'vitest';
import { BackJet, PLATE, type JetState, type Need } from './backjet';
import PLATES from './jetplates.json';
const st = (o: Partial<JetState> = {}): JetState => ({ mode: 'hover', onGround: false, running: false, launched: false, launchT: 0, vert: 0, vClimb: false, throttle: 0, crashed: false, stun: 0, slam: false, cling: null, vel: { x: 0, y: 0, z: 0 }, ...o });
const go = (j: BackJet, n: number, f: (i: number) => JetState, need: Need = {}) => { for (let i = 0; i < n; i++) j.step(1 / 60, f(i), need); return j; }, on = (j: BackJet) => [j.back, j.chest, j.calf].map((f) => f.k > 0.25), v = (y: number, z = 0) => ({ x: 0, y, z });
describe('the helper jets', () => {
  it('all out on a walk, a glide and a fall; a hover keeps only the back pair idling', () => { for (const s of [st({ mode: 'ground', onGround: true, vel: v(0, 1.4) }), st({ mode: 'cruise', throttle: 0.5, vel: v(0, 60) }), st({ mode: 'fall', vel: v(-40) })]) expect(go(new BackJet(), 120, () => s).k).toBe(0); const j = go(new BackJet(), 120, () => st({ vert: 0.5, vel: v(6) })); expect([j.back.k > 0.12 && j.back.k < 0.25, j.chest.s, j.calf.s]).toEqual([true, 0, 0]); });
  it('with free hands only for more push than they give', () => {
    expect(on(go(new BackJet(), 40, (i) => st({ mode: i ? 'hover' : 'ground', onGround: !i, launched: !i })))).toEqual([true, false, true]); expect(on(go(new BackJet(), 60, () => st({ vert: 1, vel: v(12) })))).toEqual([true, false, true]);
    const boost = (t: number) => on(go(new BackJet(), 60, (i) => st({ mode: 'cruise', throttle: t, vel: v(0, 30 + i * 0.3) }))); expect([boost(1), boost(0.6)]).toEqual([[true, false, true], [false, false, false]]); expect(on(go(new BackJet(), 60, () => st({ mode: 'ground', onGround: true, running: true, vel: v(0, 8) })))).toEqual([true, false, false]);
  });
  it('hands that aim or carry: they take over, more with both; a train', () => { const one = go(new BackJet(), 60, () => st(), { busy: 0.5 }), two = go(new BackJet(), 60, () => st(), { busy: 1 }); expect([on(one), on(two), two.calf.k > one.calf.k]).toEqual([[true, false, true], [true, false, true], true]); expect(on(go(new BackJet(), 60, () => st(), { hold: true }))).toEqual([true, false, true]); });
  it('a hard brake: the back plates belong to the airbrake', () => { expect(on(go(new BackJet(), 60, () => st({ mode: 'cruise', vel: v(0, 50) }), { brake: 0.9 }))).toEqual([false, false, false]); });
  it('under the ribs: only in a hard turn or pulling the nose up, out again once he flies straight', () => {
    const turn = (g: number, n: number, j = new BackJet(), push = 1) => { const V = 60, w = (g * 9.81) / V; for (let i = 0; i < n; i++) { const a = (w * i) / 60; j.step(1 / 60, st({ mode: 'cruise', throttle: 1, vel: v(V * Math.sin(a), V * Math.cos(a)) }), { up: { x: 0, y: push * Math.cos(a), z: -push * Math.sin(a) } }); } return j; };
    expect([turn(5, 60).chest.k > 0.5, turn(1.5, 60).chest.k, turn(5, 60, new BackJet(), -1).chest.k]).toEqual([true, 0, 0]); const j = turn(5, 60); for (let i = 0; i < 60; i++) j.step(1 / 60, st({ mode: 'cruise', throttle: 1, vel: v(0, 60 + i * 0.3) }), { up: v(1) }); expect([j.chest.k < 0.02, j.chest.s < 0.05]).toEqual([true, true]);
  });
  it('no flame before its plate is out of the way', () => { const j = new BackJet(); let lit = 0, open = 0; for (let i = 1; i < 60; i++) { j.step(1 / 60, st(), { busy: 1 }); if (!open && j.calf.s > 0.5) open = i; if (!lit && j.calf.k > 0.05) lit = i; } expect(open > 0 && lit >= open).toBe(true); });
  it('the plates: three ribs and one under the shoulder blade on each side, two in each calf, every one with a jet', () => { expect(PLATES.map((p) => `${p.name}${p.side}`).sort()).toEqual(['calfin', 'calfout', 'hatch', 'rib0', 'rib1', 'rib2'].flatMap((n) => [`${n}-1`, `${n}1`])); for (const p of PLATES) expect(PLATE[p.name].length > 0 && p.angle > 0.5 && p.verts.length > 0).toBe(true); });
});
