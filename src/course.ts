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
  private grid: THREE.LineSegments | null = null;
  /** The height that must not be passed: a red grid around the suit, the clearer the closer he is. null: none. */
  lid(y: number | null, at: THREE.Vector3) {
    if (y === null) { if (this.grid) this.grid.visible = false; return; }
    if (!this.grid) {
      const N = 9, S = 14, p: number[] = [], c: number[] = [], f = (a: number, b: number) => Math.max(0, 1 - Math.hypot(a, b) / N) ** 1.4;
      for (let i = -N; i <= N; i++) for (let k = -N; k < N; k++) { p.push(i * S, 0, k * S, i * S, 0, (k + 1) * S, k * S, 0, i * S, (k + 1) * S, 0, i * S); for (const v of [f(i, k), f(i, k + 1), f(k, i), f(k + 1, i)]) c.push(v, v * 0.16, v * 0.1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      this.grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })); this.grid.frustumCulled = false; this.root.add(this.grid);
    }
    const near = Math.max(0, 1 - Math.max(0, y - at.y) / 40); this.grid.visible = near > 0.02; this.grid.position.set(Math.round(at.x / 14) * 14, y, Math.round(at.z / 14) * 14); (this.grid.material as THREE.LineBasicMaterial).opacity = 0.15 + 0.85 * near;
  }
  /** Once per frame. */
  update(dt: number, way: { gates: Gate[]; at: number } | null, base: { x: number; z: number } | null, calm: boolean, me: THREE.Vector3 | null = null) {
    this.t += dt; this.gone = Math.max(0, this.gone - dt / 0.6);
    if ((way?.gates ?? null) !== this.of) {
      this.of = way?.gates ?? null; for (const i of this.items) { this.root.remove(i.root); i.mats.forEach((m) => m.dispose()); } this.gone = 0; this.was = way?.at ?? 0;
      this.items = (way?.gates ?? []).map((g) => { const i = g.live ? this.ring({ ...g, flat: !g.face }) : g.kind === 'spot' ? this.column(g.r * (g.foes ? 0.35 : 1), g.foes ? g.y + 40 : 60) : this.ring(g); if (g.kind === 'spot' && !g.live) i.root.position.set(g.x, g.foes ? 0 : g.y, g.z); i.gate = g; this.root.add(i.root); return i; });
    }
    if (way && way.at !== this.was) { this.gone = way.at > this.was ? 1 : 0; this.was = way.at; }
    const near = (g: Gate) => { const d = me ? Math.hypot(g.x - me.x, g.y - me.y, g.z - me.z) : 1e9; return g.live ? 0.16 + 0.84 * Math.min(1, Math.max(0, (d - g.r) / (g.r * 2.2))) : 1; }; // a mark that hangs on something: thin it out close by, so that the thing itself is seen
    const beat = calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.t * 5), next = way ? way.gates.findIndex((g, i) => i >= way.at && g.kind !== 'do') : -1;
    this.items.forEach((it, i) => {
      const g = it.gate!, done = i === way!.at - 1 && this.gone > 0, now = i === next; it.root.visible = g.kind !== 'do' && (done || (i >= way!.at && i <= next + 2));
      if (!it.root.visible) return;
      const c = now || done ? NEXT : LATER, [a, b] = it.mats; a.color.copy(c); b.color.copy(c);
      if (g.live || g.flow) it.root.position.set(g.x, g.y, g.z);
      if (g.kind === 'ring' || g.live) { a.opacity = done ? this.gone : (now ? 0.95 : 0.4) * near(g); b.opacity = done ? 0.05 * this.gone : (now ? 0.07 + 0.07 * beat : 0.015) * near(g); it.root.scale.setScalar(g.r * (done ? 1 + 0.5 * (1 - this.gone) : 1)); }
      else { if (now || done) a.color.copy(PALE); a.opacity = done ? 0.6 * this.gone : now ? 0.42 + 0.2 * beat : 0.14; b.opacity = done ? this.gone : now ? 1 : 0.35; }
    });
    this.base.root.visible = !!base; if (base) { this.base.root.position.set(base.x, 0, base.z); this.base.mats[0].color.copy(SHORE); this.base.mats[1].color.copy(BASE); this.base.mats[0].opacity = 0.4 + 0.15 * beat; }
  }
}
