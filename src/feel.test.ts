import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { FEEL, steadyRumble, ThrustFeel } from './feel';
import { Suit } from './physics';

const DT = 1 / 60;

const still = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0 };
const spread = { ...still, lx: -0.8, rx: 0.8 }, tuck = { ...still, lx: 0.7, rx: -0.7 };
/** Flies a cruise suit; the view looks along +Z (the camera's -z axis). */
function fly(inputs: [number, typeof still][], v0 = 30, o: { fps?: number; gate?: number; brake?: number } = {}) {
  const s = new Suit(), f = new ThrustFeel(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  s.pos.set(0, 300, 0); s.mode = 'cruise'; s.vel.set(0, 0, v0);
  const log: { t: number; back: number; side: number; up: number; fov: number; on: number }[] = [], per = Math.round(60 / (o.fps ?? 60));
  let k = 0;
  for (const [until, inp] of inputs) for (; k < until * 60; k++) {
    s.step(inp as never); const on = f.step(DT, s);
    if (k % per === per - 1) f.camera(DT * per, q, 8, o.gate ?? 1, o.brake ?? 0);
    log.push({ t: k / 60, back: f.back, side: f.side, up: f.up, fov: f.fov, on });
  }
  return log;
}
const on = FEEL.on, strength = FEEL.strength;
afterEach(() => { FEEL.on = on; FEEL.strength = strength; });

describe('thrust feel', () => {
  it('changes nothing in the flight', () => {
    const at = (k: number) => (k < 200 ? spread : k < 420 ? { ...still, ly: -0.7, ry: -0.7 } : k < 700 ? { ...spread, ly: 0.5, ry: -0.2 } : k < 900 ? tuck : { ...still, lx: 0.4, rx: 0.4, ly: -1, ry: -1 });
    const A = new Suit(), B = new Suit(), f = new ThrustFeel(), q = new THREE.Quaternion();
    for (const s of [A, B]) s.pos.y = 200;
    for (let k = 0; k < 1500; k++) { A.step(at(k) as never); B.step(at(k) as never); f.step(DT, B); f.camera(DT, q, 7, 1, 0); }
    expect(B.pos.toArray()).toEqual(A.pos.toArray()); expect(B.vel.toArray()).toEqual(A.vel.toArray()); expect(B.q.toArray()).toEqual(A.q.toArray());
  });
  it('a boost leaves the camera behind, one onset only, and it catches up after', () => {
    const l = fly([[1, still], [3.2, spread], [5, still]]), peak = Math.max(...l.map((x) => x.back));
    expect(peak).toBeGreaterThan(1.0); expect(peak).toBeLessThanOrEqual(FEEL.back);
    expect(l.filter((x) => x.on).length).toBe(1);
    expect(Math.max(...l.map((x) => x.fov))).toBeGreaterThan(4); expect(Math.max(...l.map((x) => x.fov))).toBeLessThanOrEqual(7);
    expect(Math.abs(l[l.length - 1].back)).toBeLessThan(0.35);
  });
  it('braking brings it closer, but not on top of the airbrake camera', () => {
    const at = (brake: number) => Math.min(...fly([[1, still], [2.5, tuck]], 80, { brake }).map((x) => x.back));
    expect(at(0)).toBeLessThan(-0.3); expect(at(0)).toBeGreaterThanOrEqual(-FEEL.close); expect(at(1)).toBeGreaterThan(-0.02);
  });
  it('moves smoothly, and alike at 60 and 20 fps', () => {
    const plan: [number, typeof still][] = [[0.5, still], [2, spread], [3.5, tuck], [4.5, spread]], a = fly(plan), b = fly(plan, 30, { fps: 20 });
    for (let i = 1; i < a.length; i++) expect(Math.abs(a[i].back - a[i - 1].back)).toBeLessThan(0.17);
    const m = (l: typeof a) => Math.max(...l.map((x) => x.back)); expect(Math.abs(m(a) - m(b))).toBeLessThan(0.25);
  });
  it('a launch kick is felt over a moment; a jump in speed from elsewhere is not', () => {
    const s = new Suit(), f = new ThrustFeel(), q = new THREE.Quaternion(); s.pos.y = 100; s.mode = 'hover';
    const go = (launched: boolean) => { f.reset(); s.vel.set(0, 0, 0); s.launched = false; f.step(DT, s); s.vel.y = 25; s.launched = launched; let low = 0; for (let k = 0; k < 40; k++) { f.step(DT, s); s.launched = false; f.camera(DT, q, 4, 1, 0); low = Math.min(low, f.up); } return low; };
    expect(go(true)).toBeLessThan(-0.4); expect(go(false)).toBeCloseTo(0, 5);
  });
  it('is gone when off, gated or at strength 0', () => {
    const flat = (l: ReturnType<typeof fly>) => l.every((x) => Math.abs(x.back) + Math.abs(x.side) + Math.abs(x.up) === 0);
    const plan: [number, typeof still][] = [[1, still], [3, spread]];
    expect(flat(fly(plan, 30, { gate: 0 }))).toBe(true);
    FEEL.on = false; const l = fly(plan); expect(flat(l) && l.every((x) => x.fov === 0 && !x.on)).toBe(true);
    const f = new ThrustFeel(); expect(f.plume).toBe(1); expect(f.dip).toBe(0);
  });
  it('the flame starts small, passes full and settles', () => {
    const f = new ThrustFeel(); f.t = 0; f.k = 1; expect(f.plume).toBeCloseTo(FEEL.plumeLow); f.t = FEEL.plumeIn; expect(f.plume).toBeCloseTo(FEEL.plumeHigh); f.t = 1; expect(f.plume).toBe(1);
  });
});

it('the pad is still while hovering, gliding along, turning or slowing, and hums while gaining speed', () => {
  const v = new THREE.Vector3(0, 0, 60), at = (m: string, x: number, z: number) => steadyRumble(m, v, new THREE.Vector3(x, 0, z));
  for (const r of [at('hover', 0, 15), at('cruise', 0, 0), at('cruise', 0, 3), at('cruise', 30, 0), at('cruise', 0, -30), at('ground', 0, 15)]) expect(r).toEqual([0, 0]);
  const [s, w] = at('cruise', 0, 18); expect(s).toBeGreaterThan(0.1); expect(Math.max(s, w)).toBeLessThan(0.4);
});
