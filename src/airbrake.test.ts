import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
// @ts-ignore: plain .mjs node helper
import { load } from '../scripts/gltfclip.mjs';
import { Airbrake, AIRBRAKE, clearance, FLAPS, poseFlap } from './airbrake';
import { Suit } from './physics';

const DT = 1 / 60;

const st = (o: object = {}) => ({ mode: 'cruise', onGround: false, slam: false, stun: 0, throttle: 0, vel: { x: 0, y: 0, z: 80 }, pos: { x: 0, y: 200, z: 0 }, obstacles: [] as { x: number; z: number; hx: number; hz: number; h: number }[], ...o });
/** Runs t seconds with a constant deceleration (m/s^2) and state; returns the lowest and highest opening. */
function run(a: Airbrake, s: ReturnType<typeof st>, t: number, decel = 0) {
  let lo = 9, hi = -1;
  for (let k = 0; k < t / DT; k++) { s.vel.z = Math.max(0, s.vel.z - decel * DT); a.step(DT, s); lo = Math.min(lo, a.s); hi = Math.max(hi, a.s); }
  return { lo, hi };
}

describe('airbrake logic', () => {
  it('stays shut in steady cruise, boost, hover, walking and low speed', () => {
    for (const s of [st(), st({ throttle: 1 }), st({ mode: 'hover', vel: { x: 0, y: 0, z: 12 } }), st({ mode: 'ground', onGround: true, vel: { x: 0, y: 0, z: 8 } }), st({ throttle: -1, vel: { x: 0, y: 0, z: 13 } })]) {
      const a = new Airbrake();
      expect(run(a, s, 3).hi).toBe(0);
    }
  });
  it('opens with the brake input at speed, fully and quickly, and closes on release', () => {
    const a = new Airbrake(), s = st({ throttle: -1 });
    run(a, s, 0.45);
    expect(a.s).toBeGreaterThan(0.95);
    expect(Math.min(...a.u)).toBeGreaterThan(0.9);
    run(a, s, 1);
    for (const u of a.u) expect(Math.abs(u - 1)).toBeLessThan(0.05);
    s.throttle = 0;
    run(a, s, 1.5);
    expect(a.s).toBe(0);
    expect(a.u).toEqual([0, 0, 0]);
  });
  it('opens from the slowdown alone, in proportion', () => {
    const at = (d: number) => { const a = new Airbrake(); run(a, st({ vel: { x: 0, y: 0, z: 90 } }), 0.9, d); return a.s; };
    expect(at(5)).toBe(0);
    expect(at(12)).toBeGreaterThan(0.3);
    expect(at(22)).toBeGreaterThan(at(12) + 0.15);
    expect(at(32)).toBeGreaterThan(0.95);
  });
  it('gravity on a steady climb is no braking', () => {
    const a = new Airbrake(), s = st({ vel: { x: 0, y: 60, z: 0 } });
    for (let k = 0; k < 60; k++) { s.vel.y -= 9.81 * DT; a.step(DT, s); }
    expect(a.s).toBe(0);
  });
  it('does not flicker around the threshold', () => {
    let flips = 0, was = false;
    const b = new Airbrake(), q = st({ vel: { x: 0, y: 0, z: 90 } });
    for (let k = 0; k < 240; k++) { q.vel.z -= (7.6 + 1.5 * Math.sin(k * 2.1)) * DT; b.step(DT, q); if (b.open !== was) flips++, was = b.open; }
    expect(flips).toBeLessThan(3);
  });
  it('accelerating, landing or a crash closes it at once', () => {
    for (const o of [{ throttle: 0.5 }, { onGround: true, mode: 'ground' }, { slam: true }, { stun: 1 }, { mode: 'fall' }]) {
      const a = new Airbrake(), s = st({ throttle: -1 });
      run(a, s, 0.6);
      Object.assign(s, o);
      a.step(DT, s);
      expect(a.open).toBe(false);
      run(a, s, 1);
      expect(a.s).toBe(0);
    }
  });
  it('the blade leads the opening and the trapezius plate comes last; the body pose needs hard braking in cruise', () => {
    const a = new Airbrake(), s = st({ throttle: -1 });
    run(a, s, 0.12);
    expect(a.u[1]).toBeGreaterThan(a.u[2]);
    expect(a.u[2]).toBeGreaterThan(a.u[0]);
    run(a, s, 1);
    expect(a.pose).toBeGreaterThan(0.9);
    s.throttle = -0.35;
    run(a, s, 1);
    expect(a.pose).toBeLessThan(0.05);
    expect(a.s).toBeGreaterThan(AIRBRAKE.minOpen);
  });
  it('flares just before a fast touchdown, on a roof too, and shuts on the ground', () => {
    for (const h of [0, 30]) {
      const a = new Airbrake(), roof = [{ x: 0, z: 0, hx: 10, hz: 10, h: 30 }];
      const s = st({ mode: 'hover', vel: { x: 0, y: -14, z: 2 }, pos: { x: 0, y: h + 60, z: 0 }, obstacles: h ? roof : [] });
      let first = -1, top = 0;
      while (clearance(s) > 0) { s.pos.y -= 14 * DT; a.step(DT, s); if (a.open && first < 0) first = clearance(s); top = Math.max(top, a.s); }
      expect(first).toBeGreaterThan(8);
      expect(first).toBeLessThan(15);
      expect(top).toBeGreaterThan(0.7);
      s.onGround = true;
      a.step(DT, s);
      expect(a.open).toBe(false);
      run(a, s, 1);
      expect(a.s).toBe(0);
    }
  });
  it('stays shut on a slow landing, on a fast low pass and while thrust is on', () => {
    for (const o of [{ mode: 'hover', vel: { x: 0, y: -5, z: 0 } }, { vel: { x: 0, y: -3, z: 60 } }, { throttle: 0.5, vel: { x: 0, y: -20, z: 40 } }]) {
      const a = new Airbrake(), s = st({ ...o, pos: { x: 0, y: 40, z: 0 } });
      let top = 0;
      while (clearance(s) > 0) { s.pos.y += s.vel.y * DT; a.step(DT, s); top = Math.max(top, a.s); }
      expect(top).toBe(0);
    }
  });
  it('changes nothing in the flight', () => {
    const inp = (k: number) => { const p = k < 300 ? 0 : k < 900 ? 1 : -1; return { lx: k > 700 ? p : 0, rx: k > 700 ? -p : 0, ly: k < 400 ? -1 : 0, ry: k < 400 ? -1 : 0, lt: 0, rt: 0 }; };
    const A = new Suit(), B = new Suit(), a = new Airbrake();
    for (let k = 0; k < 1500; k++) { A.step(inp(k) as never); B.step(inp(k) as never); a.step(DT, B); }
    expect(B.pos.toArray()).toEqual(A.pos.toArray());
    expect(B.vel.toArray()).toEqual(A.vel.toArray());
  });
});

describe('airbrake flaps', () => {
  const L = load('motion/suit_motions_all.glb');
  it('open pose matches the model clip, both sides', () => {
    const W = L.pose('Airbrake_Hold', 0), par: number[] = [];
    L.g.nodes.forEach((n: { children?: number[] }, i: number) => (n.children || []).forEach((c) => (par[c] = i)));
    FLAPS.forEach((f, k) => [1, -1].forEach((side) => {
      const i = L.id[f.bone + (side > 0 ? '_l' : '_r')], p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), o = new THREE.Object3D();
      new THREE.Matrix4().copy(W[par[i]]).invert().multiply(W[i]).decompose(p, q, s);
      poseFlap(o, new THREE.Vector3().fromArray(L.g.nodes[i].translation), k, 1, side);
      expect(o.quaternion.angleTo(q)).toBeLessThan(0.01);
      expect(o.position.distanceTo(p)).toBeLessThan(0.001);
    }));
  });
  it('the model in the app has every flap bone', () => {
    const M = load('public/models/suit.glb');
    for (const f of FLAPS) for (const x of ['_l', '_r']) expect(M.id[f.bone + x]).toBeDefined();
  });
});
