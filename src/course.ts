// What a tutorial mission shows in the world: rings to fly through, columns of light at places to reach or to defend. Looks only;
// missions.ts decides what has been reached.
import * as THREE from 'three';
import type { Gate } from './missions';

const NEXT = new THREE.Color(0.25, 1.5, 0.62), LATER = new THREE.Color(0.75, 0.95, 1), PALE = new THREE.Color(0.3, 1, 0.6), SHORE = new THREE.Color(0.35, 0.65, 1), BASE = new THREE.Color(0.3, 0.75, 1.7);
const flat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...o });
/** A column that fades upwards. */
function fade() {
  const c = document.createElement('canvas'); c.width = 1; c.height = 64; const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 64);
  l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = l; g.fillRect(0, 0, 1, 64); return new THREE.CanvasTexture(c);
}
interface Item { root: THREE.Group; mats: THREE.MeshBasicMaterial[]; rim: THREE.Mesh; gate: Gate | null }

export class CourseView {
  private root = new THREE.Group(); private items: Item[] = []; private of: Gate[] | null = null; private base: Item; private t = 0; private gone = 0; private was = 0;
  private torus = [0.045, 0.03].map((w) => new THREE.TorusGeometry(1, w, 8, 56)); private disc = new THREE.CircleGeometry(1, 48); private tube = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true).translate(0, 0.5, 0); private map = fade();
  constructor(scene: THREE.Object3D) { this.root.renderOrder = 8; scene.add(this.root); this.base = this.column(7, 90); this.base.root.visible = false; this.root.add(this.base.root); }
  private column(r: number, h: number): Item {
    const root = new THREE.Group(), a = flat({ map: this.map, opacity: 0.5, blending: THREE.NormalBlending }), b = flat({ opacity: 0.9 }), tube = new THREE.Mesh(this.tube, a), rim = new THREE.Mesh(this.torus[0], b);
    tube.scale.set(r, h, r); rim.scale.setScalar(r); rim.rotation.x = Math.PI / 2; rim.position.y = 0.25; root.add(tube, rim); return { root, mats: [a, b], rim, gate: null };
  }
  private ring(g: Gate): Item {
    const root = new THREE.Group(), a = flat({ opacity: 0.95, blending: THREE.NormalBlending }), b = flat({ opacity: 0.08 }), rim = new THREE.Mesh(this.torus[g.r > 12 ? 1 : 0], a), pane = new THREE.Mesh(this.disc, b);
    root.position.set(g.x, g.y, g.z); if (g.flat) root.rotation.x = Math.PI / 2; else root.rotation.y = g.yaw; root.scale.setScalar(g.r); root.add(rim, pane); return { root, mats: [a, b], rim, gate: g };
  }
  /** Once per frame. */
  update(dt: number, way: { gates: Gate[]; at: number } | null, base: { x: number; z: number } | null, calm: boolean) {
    this.t += dt; this.gone = Math.max(0, this.gone - dt / 0.6);
    if ((way?.gates ?? null) !== this.of) {
      this.of = way?.gates ?? null; for (const i of this.items) { this.root.remove(i.root); i.mats.forEach((m) => m.dispose()); } this.gone = 0; this.was = way?.at ?? 0;
      this.items = (way?.gates ?? []).map((g) => { const i = g.kind === 'spot' ? this.column(g.r, 60) : this.ring(g); if (g.kind === 'spot') i.root.position.set(g.x, 0, g.z); i.gate = g; this.root.add(i.root); return i; });
    }
    if (way && way.at !== this.was) { this.gone = way.at > this.was ? 1 : 0; this.was = way.at; }
    const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.t * 5), next = way ? way.gates.findIndex((g, i) => i >= way.at && g.kind !== 'do') : -1;
    this.items.forEach((it, i) => {
      const g = it.gate!, done = i === way!.at - 1 && this.gone > 0, now = i === next; it.root.visible = g.kind !== 'do' && (done || (i >= way!.at && i <= next + 2));
      if (!it.root.visible) return;
      const c = now || done ? NEXT : LATER, [a, b] = it.mats; a.color.copy(c); b.color.copy(c);
      if (g.kind === 'ring') { a.opacity = done ? this.gone : now ? 0.95 : 0.4; b.opacity = done ? 0.05 * this.gone : now ? 0.07 + 0.07 * beat : 0.015; it.root.scale.setScalar(g.r * (done ? 1 + 0.5 * (1 - this.gone) : 1)); }
      else { if (now || done) a.color.copy(PALE); a.opacity = done ? 0.6 * this.gone : now ? 0.42 + 0.2 * beat : 0.14; b.opacity = done ? this.gone : now ? 1 : 0.35; }
    });
    this.base.root.visible = !!base; if (base) { this.base.root.position.set(base.x, 0, base.z); this.base.mats[0].color.copy(SHORE); this.base.mats[1].color.copy(BASE); this.base.mats[0].opacity = 0.4 + 0.15 * beat; }
  }
}
