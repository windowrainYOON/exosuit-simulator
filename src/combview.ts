// The records of the empty base (canyon/comb.ts): a small case with a lamp that blinks, on the floor; a glow that is seen from across a dark room. Looks only.
import * as THREE from 'three';
import { MOUTH, outward } from './canyon/cave';
import type { Comb } from './canyon/comb';

export class CombView {
  private root = new THREE.Group(); private cases: THREE.Group[] = []; private glows: THREE.Sprite[] = []; private lamps: THREE.MeshBasicMaterial[] = []; private t = 0;
  constructor(scene: THREE.Object3D, n: number) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, l = g.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, 'rgba(255,190,90,1)'); l.addColorStop(0.25, 'rgba(255,150,40,0.45)'); l.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 64); const map = new THREE.CanvasTexture(c);
    const shell = new THREE.MeshBasicMaterial({ color: 0x2a2d30 }), edge = new THREE.MeshBasicMaterial({ color: 0xc46a1c });
    for (let i = 0; i < n; i++) {
      const o = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.34), shell), rim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.03, 0.36), edge), m = new THREE.MeshBasicMaterial({ color: 0xffb040, toneMapped: false }), lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.1), m), s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      box.position.y = 0.07; rim.position.y = 0.09; lamp.position.y = 0.15; s.position.y = 0.24; s.scale.setScalar(1.5); o.add(box, rim, lamp, s); this.root.add(o); this.cases.push(o); this.glows.push(s); this.lamps.push(m);
    }
    this.root.visible = false; scene.add(this.root);
  }
  update(dt: number, j: Comb | null) {
    this.t += dt; this.root.visible = !!j && j.left.length > 0; if (!j) return; this.cases.forEach((o, i) => { const q = j.left[i]; o.visible = !!q; if (!q) return; const [x, z] = outward(...q.at); o.position.set(x, MOUTH.y + q.h, z); o.rotation.y = q.at[0] * 1.7; const on = 0.35 + 0.65 * Math.max(0, Math.sin(this.t * 3.4 + i * 1.9)) ** 2; this.glows[i].material.opacity = on; this.lamps[i].color.setRGB(2.6 * on, 1.25 * on, 0.3 * on); });
  }
}
