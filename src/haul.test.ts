import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bendArm, Carry, type Load, Push } from './haul';
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), D = 1 / 60;
const load = (at: Load['at'], k: number, air = false): Load => ({ at, rest: V(0, 0.425, 0), turn: new THREE.Quaternion(), k, floor: air ? null : 0, air, toss: air ? V(0, 5, 20) : null });
describe('his hands on a load', () => {
  it('the arm reaches the place, or goes as far as it can', () => { const u = V(0, 0, 0), f = V(0, 0, 0), S = V(1, 2, 3); for (const w of [V(1.2, 1.8, 3.3), V(0.7, 2.1, 3.1)]) { bendArm(S, w, V(0, -1, 0), 0.3, 0.26, u, f); expect(S.clone().addScaledVector(u, 0.3).addScaledVector(f, 0.26).distanceTo(w)).toBeLessThan(1e-6); } bendArm(S, V(9, 2, 3), V(0, -1, 0), 0.3, 0.26, u, f); expect(u.x > 0.99 && f.x > 0.98).toBe(true); });
  it('the crate goes from the ground into his arms and back down without a jump, the hands on it', () => {
    const c = new Carry({ size: 0.85, deep: 0.85 }), body = { p: V(0, 3, -3), q: new THREE.Quaternion() }, ev: string[] = []; let last: THREE.Vector3 | null = null, jump = 0, off = 0;
    const run = (l: Load | null, n: number, k = (_: number) => l?.k ?? 0) => { for (let i = 0; i < n; i++) { const h = c.update(D, l && { ...l, k: k(i / n) }, body); if (c.event) ev.push(c.event); if (c.holds) { if (last) jump = Math.max(jump, last.distanceTo(c.p)); off = Math.max(off, ...h.hands.map((q) => q.p.distanceTo(c.p))); } last = c.p.clone(); } };
    run(load('take', 0), 42, (u) => u); run(load('held', 0), 120); const d = c.p.clone().sub(body.p); expect([d.x, d.y, d.z].map((v) => +v.toFixed(2))).toEqual([0, -0.3, 0.63]); run(load('set', 0), 60, (u) => u); run(load('set', 1), 30); expect(c.p.distanceTo(V(0, 0.425, 0))).toBeLessThan(0.02); run(null, 60);
    expect([ev, jump < 0.2, off < 0.65, c.shown]).toEqual([['up', 'off'], true, true, false]);
  });
  it('one that flies: only the arms go for it, and it is thrown on', () => { const c = new Carry({ size: 0.85, deep: 1.1 }), body = { p: V(0, 0, 0), q: new THREE.Quaternion() }; let w = 0; for (let i = 0; i < 40; i++) w = Math.max(w, c.update(D, load('take', i / 40, true), body).w); for (let i = 0; i < 90; i++) w = Math.max(w, c.update(D, load('held', 0, true), body).w); c.update(D, null, body); expect([w, c.event]).toEqual([0, 'off']); for (let i = 0; i < 20; i++) c.update(D, null, body); expect(c.p.z > 3).toBe(true); for (let i = 0; i < 40; i++) c.update(D, null, body); expect(c.shown).toBe(false); });
  it('against the train: lying while it is fast, on his feet when it is slow, always in front of it', () => {
    for (const kind of ['a', 'b', 'c', 'd']) for (const way of [[1, 0, 0], [0.6, 0, -0.8]] as [number, number, number][]) { const p = new Push(); let h = p.h; for (let i = 0; i < 60; i++) h = p.update(D, true, [0, 0, 0], way, kind, 25); const W = V(...way); expect([h.w > 0.99, h.pitch > 1.3, h.plant, h.p.dot(W) > h.hands[0].p.dot(W)]).toEqual([true, true, 0, true]); expect(V(0, 1, 0).applyQuaternion(h.q).dot(W)).toBeLessThan(-0.9); // head first against it
      for (let i = 0; i < 60; i++) h = p.update(D, true, [0, 0, 0], way, kind, 2); expect([h.pitch < 1, h.plant, h.feet.every((f) => f.y < 0.05 && f.dot(W) > h.p.dot(W)), h.feet.every((f) => f.distanceTo(h.p) < 1.75)]).toEqual([true, 1, true, true]); for (let i = 0; i < 200; i++) h = p.update(D, false, [0, 0, 0], way, kind, 0); expect(h.w).toBe(0); }
  });
});
