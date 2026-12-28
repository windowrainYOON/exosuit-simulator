import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { acquireTextures, releaseTextures, rng } from './common';
import { Effects, Kind, Particles, vapourStrength } from './index';

const cam = new THREE.PerspectiveCamera(), at = new THREE.Vector3(1, 2, 3), DT = 1 / 60;
cam.position.set(0, 2, 10); cam.updateMatrixWorld();
const data = (p: Particles) => (p.mesh.geometry.getAttribute('aPos') as THREE.InterleavedBufferAttribute).data.array as Float32Array;

describe('effect pack', () => {
  it('same seed, same effect', () => {
    const a = rng(7), b = rng(7); for (let i = 0; i < 50; i++) expect(a()).toBe(b());
    const run = () => { const fx = new Effects(new THREE.Scene(), { seed: 9 }); fx.explode(at); fx.landing(at, 8); const d = data(fx.particles).slice(); fx.dispose(); return d; };
    expect(run()).toEqual(run());
  });
  it('pool never grows, reuses the oldest slot, and hides itself when all particles are dead', () => {
    const p = new Particles(new THREE.Scene(), 'low'), c = new THREE.Color();
    for (let i = 0; i < 1000; i++) p.emit(Kind.puff, i, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0, 0, c, 1);
    expect(p.capacity).toBe(320); expect(p.alive).toBe(320); expect(data(p).length).toBe(320 * 20);
    expect(data(p)[(999 % 320) * 20]).toBe(999);
    for (let i = 0; i < 61; i++) p.update(DT);
    expect(p.alive).toBe(0); expect(p.mesh.visible).toBe(false); p.dispose();
  });
  it('two explosions, a landing and a beam fit in the pool', () => {
    for (const quality of ['high', 'low'] as const) {
      const fx = new Effects(new THREE.Scene(), { quality }); fx.explode(at); fx.explode(at); fx.landing(at, 20); fx.particles.update(0.05);
      expect(fx.particles.alive).toBeGreaterThan(80); expect(fx.particles.alive).toBeLessThan(fx.particles.capacity); fx.dispose();
    }
  });
  it('dt 0 (pause) and NaN change nothing, a hitch is cut short', () => {
    const fx = new Effects(new THREE.Scene()), b = fx.beam(), n = fx.nozzle(new THREE.Group());
    b.aim(at, new THREE.Vector3(0, 0, 40), true); b.fire(0.3); n.set(1); for (let i = 0; i < 6; i++) fx.update(DT, cam);
    const l = n.length, s = data(fx.particles).slice();
    for (let i = 0; i < 100; i++) fx.update(0, cam); fx.update(NaN, cam);
    expect(n.length).toBe(l); expect(b.state).toBe('fire'); expect(data(fx.particles)).toEqual(s);
    fx.update(30, cam); expect(b.state).toBe('fire'); expect(Number.isFinite(n.length)).toBe(true); fx.dispose();
  });
  it('beam runs charge, fire, fade, idle and can be cancelled', () => {
    const fx = new Effects(new THREE.Scene()), b = fx.beam(); b.aim(at, new THREE.Vector3(0, 0, 40), true);
    for (let i = 0; i < 30; i++) { b.charge(i / 30); fx.update(DT, cam); }
    expect(b.state).toBe('charge'); expect(b.muzzle.visible).toBe(true); expect(b.body.visible).toBe(false);
    b.fire(0.2); for (let i = 0; i < 8; i++) fx.update(DT, cam);
    expect(b.body.visible && b.impact.visible).toBe(true); expect(fx.particles.alive).toBeGreaterThan(5);
    for (let i = 0; i < 40; i++) fx.update(DT, cam);
    expect(b.state).toBe('idle'); fx.update(DT, cam); expect(b.body.visible || b.muzzle.visible || b.impact.visible).toBe(false);
    b.charge(1); fx.update(DT, cam); b.stop(); for (let i = 0; i < 60; i++) fx.update(DT, cam); expect(b.state).toBe('idle'); fx.dispose();
  });
  it('trails need speed and load, end after their life, and do not span a teleport', () => {
    expect(vapourStrength(20, 8)).toBe(0); expect(vapourStrength(100, 6)).toBeGreaterThan(vapourStrength(100, 1)); expect(vapourStrength(300, 20)).toBe(1);
    const fx = new Effects(new THREE.Scene(), { trails: 1 }), t = fx.trails, p = new THREE.Vector3();
    for (let i = 0; i < 200; i++) { p.x += 1.5; t.set(0, p, 1); fx.update(DT, cam); }
    expect(t.mesh.visible).toBe(true); p.x += 5000; for (let i = 0; i < 5; i++) { p.x += 1.5; t.set(0, p, 1); fx.update(DT, cam); }
    const a = (t.mesh.geometry.getAttribute('aA') as THREE.InterleavedBufferAttribute).data.array; let long = 0;
    for (let i = 0; i < a.length; i += 18) if (a[i + 3] > 0) long = Math.max(long, Math.abs(a[i + 4] - a[i]));
    expect(long).toBeLessThan(10);
    for (let i = 0; i < 120; i++) { p.x += 1.5; t.set(0, p, 0); fx.update(DT, cam); } expect(t.mesh.visible).toBe(false); fx.dispose();
  });
  it('shift moves living particles', () => { const p = new Particles(new THREE.Scene()); p.emit(Kind.glow, 5, 6, 7, 0, 0, 0, 1, 1, 1, 1, 0, 0, new THREE.Color(), 1); p.shift(new THREE.Vector3(10, 0, -7)); expect([...data(p).slice(0, 3)]).toEqual([15, 6, 0]); p.dispose(); });
  it('dispose empties the scene and frees the textures with the last user', () => {
    const scene = new THREE.Scene(), bone = new THREE.Group(), t = acquireTextures(); let freed = 0;
    t.puff.addEventListener('dispose', () => freed++); const fx = new Effects(scene); fx.beam(); fx.nozzle(bone); fx.explode(at);
    fx.dispose(); expect(scene.children.length + bone.children.length).toBe(0); expect(freed).toBe(0); releaseTextures(); expect(freed).toBe(1);
  });
  it('vapour cone: grows only while asked, hides after, one ring', () => {
    const fx = new Effects(new THREE.Scene()), d = new THREE.Vector3(0, 0, 1);
    fx.cone.ring(at, d); fx.cone.set(at, d, new THREE.Vector3(0, 1, 0), true); for (let i = 0; i < 30; i++) fx.update(DT, cam);
    expect(fx.cone.mesh.visible).toBe(true); expect(fx.cone.strength).toBeGreaterThan(0.9); expect(fx.particles.alive).toBe(1);
    fx.cone.set(at, d, new THREE.Vector3(0, 1, 0), false); for (let i = 0; i < 90; i++) fx.update(DT, cam);
    expect(fx.cone.mesh.visible).toBe(false); fx.dispose();
  });
  it('missile smoke: a slot starts anew without a line from its last place, and is gone after its life', () => {
    const fx = new Effects(new THREE.Scene()), a = fx.smoke.mesh.geometry.getAttribute('aA') as THREE.InterleavedBufferAttribute, b = fx.smoke.mesh.geometry.getAttribute('aB') as THREE.InterleavedBufferAttribute;
    const fly = (x: number) => { fx.smoke.cut(0); for (let i = 0; i < 20; i++) { fx.smoke.set(0, new THREE.Vector3(x, 0, i * 3), 1); fx.update(DT, cam); } fx.smoke.set(0, new THREE.Vector3(x, 0, 57), 0); };
    fly(0); fly(200);
    for (let i = 0; i < a.count; i++) if (a.getW(i) > -1) expect(Math.abs(a.getX(i) - b.getX(i))).toBeLessThan(1);
    for (let i = 0; i < 200; i++) fx.update(DT, cam); expect(fx.smoke.mesh.visible).toBe(false); fx.dispose();
  });
});
