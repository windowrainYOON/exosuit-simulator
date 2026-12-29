// The body's answer to the flight (body.ts): order of the parts, direction of the inertia, wind-up before the burst, feet that stay.
import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { BEATS, beatAt, BodyMotion, FootLock, shoulderGive, Weight, WEIGHT } from './body';
const st = (o = {}) => ({ mode: 'hover', q: new Quaternion(), vel: new Vector3(), onGround: false, bank: 0, throttle: 0, pullG: 0, free: 1, ...o });
const H = 1 / 60;
describe('body motion', () => {
  it('a turn runs through the body: head and chest go with it first, the legs hang behind and come last', () => {
    const b = new BodyMotion(), s = st(), at: Record<string, number> = {}; let yaw = 0;
    for (let i = 0; i < 60; i++) { yaw += 2 * H; s.q.setFromAxisAngle(new Vector3(0, 1, 0), yaw); b.step(H, s); for (const [k, v] of [['hy', 0.17], ['ty', 0.09], ['lt', -0.09]] as const) if (!at[k] && b.out[k] / (v * 2) > 0.6) at[k] = i; }
    expect(at.hy).toBeLessThan(at.ty); expect(at.ty).toBeLessThan(at.lt); expect(b.out.hy).toBeGreaterThan(0.2); expect(b.out.lt).toBeLessThan(0);
  });
  it('speeding up the legs trail and the hands thrust backward; slowing down both swing ahead; at rest it settles', () => {
    const go = new BodyMotion(), s = st(); go.step(H, s); for (let i = 0; i < 25; i++) { s.vel.z += 9 * H; go.step(H, s); }
    expect(go.out.lp).toBeGreaterThan(0.08); expect(go.out.ax).toBeLessThan(-0.08);
    for (let i = 0; i < 25; i++) { s.vel.z -= 12 * H; go.step(H, s); } expect(go.out.lp).toBeLessThan(-0.05); expect(go.out.ax).toBeGreaterThan(0.05);
    for (let i = 0; i < 400; i++) go.step(H, s); expect(Math.abs(go.out.lp)).toBeLessThan(0.03);
  });
  it('every beat of a manoeuvre winds up the other way within 0.12 s, peaks by 0.35 s and ends at zero', () => {
    for (const n of ['cruise', 'relight', 'boost']) { const k = BEATS[n].tx!; expect(beatAt(k, 0.09), n).toBeGreaterThan(0.08); expect(beatAt(k, 0.28), n).toBeLessThan(-0.1); }
    for (const [n, b] of Object.entries(BEATS)) for (const [c, k] of Object.entries(b)) { expect(k![k!.length - 1][1], n + c).toBe(0); expect(k![k!.length - 1][0], n + c).toBeLessThanOrEqual(1.5); expect(beatAt(k!, 0)).toBeCloseTo(0, 9); }
  });
  it('stays bounded in the wildest flight and gives way to a scripted pose', () => {
    const b = new BodyMotion(), s = st({ mode: 'cruise' });
    for (let i = 0; i < 900; i++) { s.vel.set(80 * Math.sin(i), 60 * Math.cos(i * 1.3), 90 * Math.sin(i * 0.7)); s.q.set(Math.sin(i), Math.cos(i * 2), Math.sin(i * 3), 1).normalize(); if (i % 40 === 0) b.beat('brake'); b.step(H, s); for (const v of Object.values(b.out)) expect(Math.abs(v)).toBeLessThan(2.2); }
    s.free = 0; for (let i = 0; i < 90; i++) b.step(H, s); for (const v of Object.values(b.out)) expect(Math.abs(v)).toBeLessThan(0.01);
  });
  it('the shoulder rises with a raised arm and reaches with one held out', () => {
    const o = new Vector3(); expect(shoulderGive(new Vector3(0, -1, 0), 1, 0, o).length()).toBeLessThan(0.002);
    expect(shoulderGive(new Vector3(1, 0.3, 0).normalize(), 1, 0, o).y).toBeGreaterThan(0.02); expect(shoulderGive(new Vector3(0, 0, 1), 1, 0, o).z).toBeGreaterThan(0.015);
  });
  it('a foot that is down stays put, and lets go when it lifts', () => {
    const f = new FootLock(), p = new Vector3(), at: number[] = [];
    for (let i = 0; i < 40; i++) { p.set(0.1, 0.01, i * 0.012); f.step(0, H, p, 0, true); f.step(1, H, new Vector3(-0.1, 0.2, 0), 0, true); if (i > 8 && i < 25) at.push(p.z); }
    expect(Math.max(...at) - Math.min(...at)).toBeLessThan(0.02);
    for (let i = 0; i < 40; i++) { p.set(0.1, 0.12, 0.5 + i * 0.03); f.step(0, H, p, 0, true); f.step(1, H, new Vector3(-0.1, 0.2, 0), 0, true); } expect(p.z).toBeCloseTo(0.5 + 39 * 0.03, 2);
  });
  it('weight: a footfall sinks the hips, the chest follows later, more at a run, and it all settles', () => {
    const run = (speed: number, r: number) => {
      const w = new Weight(); let dip = 0, td = 0, nod = 0, tn = 0;
      w.step(H, [0.1, 0], speed, r, true); w.reset(); w.step(H, [0.1, 0], speed, r, true); const s0 = w.steps;
      for (let i = 1; i <= 240; i++) { w.step(H, [0, 0], speed, r, true); if (w.dip > dip) dip = w.dip, td = i; if (w.nod > nod) nod = w.nod, tn = i; }
      expect(w.steps).toBe(s0 + 1); if (r) expect(tn).toBeGreaterThan(td); expect(Math.abs(w.dip) + Math.abs(w.nod)).toBeLessThan(0.002); return [dip, nod];
    };
    const a = run(1.1, 0), b = run(8.4, 1); expect(a[0]).toBe(0); // the walk is the captured one, nothing on top
    expect(b[0]).toBeGreaterThan(a[0]); expect(b[1]).toBeGreaterThan(a[1]); expect(b[0]).toBeLessThan(0.08);
  });
  it('weight: a start sinks at once and lets go, and nothing moves standing or in the air', () => {
    const w = new Weight(); w.push('start'); let m = 0; for (let i = 0; i < 12; i++) { w.step(H, [0, 0], 0, 0, true); m = Math.max(m, w.dip); } expect(m).toBeGreaterThan(0.05); expect(m).toBeLessThanOrEqual(WEIGHT.dipMax);
    for (let i = 0; i < 200; i++) w.step(H, [0, 0], 0, 0, true); expect(w.dip).toBeCloseTo(0, 2);
    for (let i = 0; i < 60; i++) w.step(H, [i % 20 < 10 ? 0.1 : 0, 0], 5, 1, false); expect(Math.abs(w.dip)).toBeLessThan(0.001);
  });
  it('a foot that skims the floor on its way forward has not landed yet', () => {
    const w = new Weight(); let a = 0; const go = (h: number, v: number) => { a += v / 60; w.step(1 / 60, [h, 0], 1.5, 0, true, [a, 0]); };
    for (let i = 0; i < 10; i++) go(0.08, 3); for (let i = 0; i < 6; i++) go(0.01, 3); expect(w.steps).toBe(0); go(0, -1.5); expect(w.steps).toBe(1); go(0, -1.5); expect(w.steps).toBe(1);
  });
});
