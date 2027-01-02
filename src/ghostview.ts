// The best run as a pale figure of light with a short tail. It never hides the way: it fades out close to him.
import * as THREE from 'three';
import type { Tape } from './ghost';
export class GhostView {
  private root = new THREE.Group(); private mat: THREE.MeshBasicMaterial; private tail: THREE.MeshBasicMaterial; private to = new THREE.Vector3();
  constructor(scene: THREE.Object3D) {
    const flat = (opacity: number) => new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity, depthWrite: false, fog: false });
    this.mat = flat(0.5); this.tail = flat(0.2); const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 1.25, 4, 10).rotateX(Math.PI / 2), this.mat), arms = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 1.3, 3, 8).rotateZ(Math.PI / 2).translate(0, 0, 0.2), this.mat), tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 5, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -3.3), this.tail);
    this.root.add(body, arms, tail); this.root.visible = false; scene.add(this.root);
  }
  update(tape: Tape | null, t: number, me: THREE.Vector3) {
    const w = tape && t > 0 ? tape.at(t) : null; this.root.visible = !!w; if (!w) return; const [a, b] = w; this.root.position.set(a.x, a.y, a.z); this.to.set(b.x, b.y, b.z); if (this.to.distanceToSquared(this.root.position) > 0.01) this.root.lookAt(this.to);
    const near = Math.min(1, Math.max(0, (this.root.position.distanceTo(me) - 4) / 12)); this.mat.opacity = 0.5 * near; this.tail.opacity = 0.2 * near; this.root.visible = near > 0.02;
  }
}
