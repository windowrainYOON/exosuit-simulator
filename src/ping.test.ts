import { describe, expect, it } from 'vitest';
import { arrived, Pings, topAt } from './ping';
describe('the ping', () => {
  it('stands on the highest roof there, else on the ground', () => { const b = [{ x: 0, z: 0, hx: 10, hz: 10, h: 40 }, { x: 5, z: 0, hx: 4, hz: 4, h: 90 }]; expect([topAt(-5, 0, b, 3), topAt(5, 1, b, 3), topAt(30, 0, b, 3)]).toEqual([40, 90, 3]); });
  it('is gone once he is there, not by flying high over it', () => { const p = { x: 100, y: 20, z: 0 }, q = new Pings(25); q.set(p); expect(arrived(p, { x: 100, y: 200, z: 0 }, 25)).toBe(false); expect([q.update({ x: 0, y: 20, z: 0 }), q.update({ x: 90, y: 30, z: 0 }), q.at]).toEqual([false, true, null]); expect(q.update({ x: 90, y: 30, z: 0 })).toBe(false); });
  it('beside him it stays until he has left and come back', () => { const q = new Pings(25); q.set({ x: 0, y: 0, z: 0 }); expect([q.update({ x: 5, y: 0, z: 0 }), !!q.at, q.update({ x: 99, y: 0, z: 0 }), q.update({ x: 5, y: 0, z: 0 })]).toEqual([false, true, false, true]); });
});
