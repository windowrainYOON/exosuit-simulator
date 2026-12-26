import * as THREE from 'three';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { CAM_WALL, CameraWalls, type Solid } from './camwall';

const box = (x0: number, x1: number, z0: number, z1: number, y1 = 50): Solid => ({ x0, x1, z0, z1, y0: -1, y1, rings: null });
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const near = (w: CameraWalls, p: THREE.Vector3) => w.dist(p.x, p.y, p.z);

const SEE = CAM_WALL.through;
describe('camera walls', () => {
  beforeEach(() => { CAM_WALL.through = 0; }); // (its own test below)
  afterAll(() => { CAM_WALL.through = SEE; });
  it('measures distance to boxes, outlines, roofs and the floor', () => {
    const w = new CameraWalls(); w.solids.push(box(0, 10, 0, 10, 20));
    const ring: Solid = { ...box(0, 10, 0, 10, 20), rings: [Float32Array.of(0, 0, 10, 0, 10, 10, 0, 10)] }, v = new CameraWalls(); v.solids.push(ring);
    for (const p of [V(-1, 5, 5), V(5, 21, 5), V(5, 19, 5), V(-1, 21, 5), V(-1, 3, -1), V(2, 5, 6)]) expect(near(v, p)).toBeCloseTo(near(w, p), 5);
    expect(near(w, V(-1, 5, 5))).toBeCloseTo(1); expect(near(w, V(5, 19, 5))).toBeCloseTo(-1); expect(near(w, V(-3, 0.5, -3))).toBeCloseTo(0.5);
  });
  it('leaves an open view exactly alone', () => {
    const w = new CameraWalls(); w.solids.push(box(20, 30, -50, 50));
    const cam = V(0, 11.5, -7);
    for (let i = 0; i < 30; i++) { cam.set(0, 11.5, -7); expect(w.update(1 / 60, V(0, 10, 0), cam)).toBe(false); }
    expect(cam.toArray()).toEqual([0, 11.5, -7]);
  });
  it('stays in front of a wall behind the suit, at once and without jumps while it comes closer', () => {
    const w = new CameraWalls(); w.solids.push(box(-50, 50, -60, -5));
    let last: THREE.Vector3 | null = null, step = 0;
    for (let i = 0; i <= 200; i++) {
      const z = 6 - i * 0.05, cam = V(0, 10.4, z - 4); w.update(1 / 60, V(0, 10, z), cam);
      expect(cam.z).toBeGreaterThan(-5 + CAM_WALL.tight - 1e-3);
      const rel = cam.clone().sub(V(0, 10, z)); if (last) step = Math.max(step, rel.distanceTo(last)); last = rel;
    }
    expect(step).toBeLessThan(0.5);
  });
  it('slides along a wall beside it and eases back out', () => {
    const w = new CameraWalls(); w.solids.push(box(0.3, 40, -50, 50));
    const cam = V(0, 10.5, -5); w.update(1 / 60, V(-0.4, 10, 0), cam);
    expect(cam.x).toBeLessThan(0.3 - CAM_WALL.tight + 1e-3); expect(cam.z).toBeLessThan(-4);
    w.solids.length = 0; w.solids.push(box(-50, 50, -30, -1)); cam.set(0, 10.4, -5); w.update(1 / 60, V(0, 10, 0), cam);
    expect(cam.z).toBeGreaterThan(-1);
    w.solids.length = 0; const c2 = V(0, 10.4, -5); w.update(1 / 60, V(0, 10, 0), c2); expect(c2.z).toBeGreaterThan(-1.5); // held
    let n = 0; for (; n < 400; n++) { const c = V(0, 10.4, -5); w.update(1 / 60, V(0, 10, 0), c); if (c.z < -4.9) break; }
    expect(n / 60).toBeGreaterThan(0.5); expect(n / 60).toBeLessThan(3);
  });
  it('is never left inside: random boxes, random flights', () => {
    let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let bad = 0, n = 0;
    for (let k = 0; k < 60; k++) {
      const w = new CameraWalls(); for (let i = 0; i < 6; i++) { const x = r() * 24 - 12, z = r() * 24 - 12; w.solids.push(box(x, x + 1 + r() * 6, z, z + 1 + r() * 6, r() * 16)); }
      const p = V(r() * 16 - 8, 2 + r() * 14, r() * 16 - 8), v = V(r() - 0.5, r() * 0.2, r() - 0.5).multiplyScalar(0.5), o = V(r() - 0.5, r() * 0.4, r() - 0.5).setLength(2 + r() * 6);
      for (let i = 0; i < 90; i++) {
        p.add(v); if (near(w, p) < 0.45) break;
        o.applyAxisAngle(V(0, 1, 0), 0.02); const cam = p.clone().add(o); w.update(1 / 60, p, cam); n++;
        if (near(w, cam) < 0.2) bad++;
      }
    }
    expect(n).toBeGreaterThan(1500); expect(bad).toBe(0);
  });
  it('looks through a wall square behind the suit, not through a slanting one or into another', () => {
    CAM_WALL.through = SEE;
    const w = new CameraWalls(), go = (off: THREE.Vector3, n = 120) => { let c = off; for (let i = 0; i < n; i++) { c = V(0, 10, 0).add(off); w.update(1 / 60, V(0, 10, 0), c); } return c; };
    w.solids.push(box(-50, 50, -60, -0.7));
    expect(go(V(0, 0.2, -2)).z).toBeCloseTo(-SEE, 1);
    w.reset(); expect(go(V(1.6, 0.2, -1.2)).z).toBeGreaterThan(-0.7); // 53 degrees off
    w.reset(); w.solids.push(box(-3, 3, -1.1, -0.3, 12)); expect(go(V(0, 0.2, -2)).z).toBeGreaterThan(-0.3); // another wall in between
    // backing up to it: no jump
    w.solids.length = 0; w.solids.push(box(-50, 50, -60, -5)); w.reset(); let last = -2, step = 0;
    for (let z = 4; z > -4.4; z -= 0.03) { const c = V(0, 10.2, z - 2); w.update(1 / 60, V(0, 10, z), c); step = Math.max(step, Math.abs(c.z - z - last)); last = c.z - z; }
    expect(step).toBeLessThan(0.1); expect(last).toBeLessThan(-1.4);
  });
  it('fades the suit only when the walls bring the camera close', () => {
    const w = new CameraWalls(); w.solids.push(box(-50, 50, -60, -0.8));
    const a = V(0, 10.2, 0), b = V(0, 8.7, 0);
    for (let i = 0; i < 60; i++) { const cam = V(0, 10.2, -2); w.update(1 / 60, V(0, 10, 0), cam, 0); w.fade(1 / 60, cam, a, b); }
    expect(w.alpha).toBeLessThan(0.3);
    const o = new CameraWalls(), cam = V(0, 10.2, -0.5); o.update(1 / 60, V(0, 10, 0), cam); expect(o.fade(1 / 60, cam, a, b)).toBe(1);
  });
});
