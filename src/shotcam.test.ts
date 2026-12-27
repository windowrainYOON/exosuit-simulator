import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { easeDir, SHOTCAM, ShotCam, type Shot } from './shotcam';
const run = (c: ShotCam, s: number, fps = 60, f?: () => void) => { for (let i = 0; i < Math.round(s * fps); i++) { c.step(1 / fps, 0, 'palm', 0); f?.(); } };
describe('attack camera', () => {
  for (const k of ['palm', 'chest', 'rocket', 'missile', 'blast'] as Shot[]) it(`${k}: kicks to its mark at any frame rate and comes back to rest`, () => {
    for (const fps of [30, 60, 120]) {
      const c = new ShotCam(), o = new THREE.Vector3(); let back = 0, p = 0;
      c.shoot(k, 1); run(c, 0.5, fps, () => { back = Math.max(back, c.offset(o).z); p = Math.max(p, Math.abs(c.turn()[0])); });
      expect(back).toBeGreaterThan(SHOTCAM[k].back * 0.8); expect(back).toBeLessThan(SHOTCAM[k].back * 1.1);
      expect(p).toBeLessThan(((Math.abs(SHOTCAM[k].pitch) + 0.6) * Math.PI) / 180);
      run(c, 1.8, fps); expect(c.offset(o).length()).toBeLessThan(0.01); expect(Math.abs(c.turn()[0])).toBeLessThan(0.001); expect(Math.abs(c.fov)).toBeLessThan(0.1);
    }
  });
  it('a fast series of shots does not pile up', () => { const c = new ShotCam(); let m = 0; for (let i = 0; i < 10; i++) { c.shoot('palm', i % 2 ? 1 : -1); run(c, 0.1, 60, () => (m = Math.max(m, Math.abs(c.turn()[0])))); } expect(m).toBeLessThan(0.06); });
  it('a charge narrows the view and the shot lets it go', () => { const c = new ShotCam(); for (let i = 0; i < 60; i++) c.step(1 / 60, 1, 'chest', 0); expect(c.fov).toBeLessThan(-7); c.shoot('chest'); run(c, 0.15); expect(c.fov).toBeGreaterThan(3); });
  it('turns to another target without a jump, also straight behind', () => { const d = new THREE.Vector3(0, 0, 1); easeDir(d, new THREE.Vector3(0, 0, -1), 0.2); expect(d.angleTo(new THREE.Vector3(0, 0, 1))).toBeCloseTo(Math.PI * 0.2, 3); expect(d.length()).toBeCloseTo(1); });
});
