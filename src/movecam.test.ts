import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MoveCam, MOVES, place } from './movecam';
import { WAYS } from './variety';
describe('camera moves', () => {
  it('has one for every manoeuvre', () => { for (const k of ['takeoff', 'runoff', 'cruise', 'stop', 'emergency', 'approach', 'relight', 'cut', 'jump', 'jumpLand', 'land', 'hero', 'hard', 'roll', 'tumble']) { expect(WAYS[k], k).toBeTruthy(); expect(MOVES[k], k).toBeTruthy(); } });
  it('swells without a jump, holds, comes back to nothing, also when one cuts into another', () => {
    const c = new MoveCam(); let was = new THREE.Vector3(0, 0.5, -4), most = 0, far = 0; c.start('emergency', 1);
    for (let i = 0; i < 400; i++) { if (i === 60) c.start('hero', -1); c.step(1 / 60, i < 50, 1, false); const p = place(new THREE.Vector3(0, 0.5, -4), c); most = Math.max(most, p.distanceTo(was)); far = Math.max(far, Math.abs(c.yaw)); was = p; }
    expect(far).toBeGreaterThan(0.6); expect(most * 60).toBeLessThan(40); expect(was.distanceTo(new THREE.Vector3(0, 0.5, -4))).toBeLessThan(0.02);
  });
  it('leaves the turn to the player who holds the view', () => { const c = new MoveCam(); c.start('hero', 1); for (let i = 0; i < 40; i++) c.step(1 / 60, false, 0, false); expect(Math.abs(c.yaw)).toBeLessThan(0.12); });
});
