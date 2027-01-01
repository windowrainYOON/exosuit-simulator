// The crates of the delivery mission (railjobs.ts): at the station, in his arms, on the cars. The boulders are drawn by the canyon itself (canyon.ts, rocks()), in its own stone.
import * as THREE from 'three';
import type { Job } from './railjobs';
import { DELIVER } from './railjobs';

const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
/** Boards with a frame round every side. */
function planks() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#8a6238'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(${28 + (i % 3) * 3} 42% ${36 + ((i * 7) % 5) * 2}%)`; g.fillRect(0, i * 21.4, 128, 19.6); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(40,22,8,.16)'; g.fillRect((i * 53 + k * 41) % 128, i * 21.4 + 3 + k * 3.2, 46, 1); } }
  g.strokeStyle = '#b98a54'; g.lineWidth = 17; g.strokeRect(8, 8, 112, 112); g.beginPath(); g.moveTo(14, 114); g.lineTo(114, 14); g.stroke(); g.strokeStyle = 'rgba(40,22,8,.55)'; g.lineWidth = 1.5; g.strokeRect(17, 17, 94, 94); g.strokeRect(1, 1, 126, 126);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export class JobView {
  private crates: THREE.Mesh[] = [];
  constructor(private scene: THREE.Object3D) {}
  /** Once per frame, after the suit is posed. */
  update(j: Job | null, hand: { p: THREE.Vector3; q: THREE.Quaternion } | null) { const mine = hand && j?.load ? j.load.i : -1;
    const l = j?.crates ?? []; if (l.length && !this.crates.length) { const g = new THREE.BoxGeometry(DELIVER.size, DELIVER.size, DELIVER.size), m = new THREE.MeshStandardMaterial({ map: planks(), roughness: 0.85 }); this.crates = Array.from({ length: DELIVER.n }, () => { const c = new THREE.Mesh(g, m); this.scene.add(c); return c; }); }
    this.crates.forEach((c, i) => {
      const q = l[i]; c.visible = !!q; if (!q) return;
      if (i === mine) { c.position.copy(hand!.p); c.quaternion.copy(hand!.q); return; } // where his hands have it (haul.ts)
      c.position.set(...q.p); if (q.d) { X.set(...q.d).normalize(); Z.crossVectors(X, Y.set(0, 1, 0)).normalize(); Y.crossVectors(Z, X); c.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); } else c.rotation.set(0, i * 0.5, 0);
    });
  }
}
