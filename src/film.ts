// Plays the films of scenes.ts: bars, words, a button to skip, the camera. While a shot of its own runs the hands do nothing.
import * as THREE from 'three';
import { aimAt, type Scene, shotAt } from './scenes';
import { TESSA } from './story';

type P3 = [number, number, number];
export interface FilmHooks { me: () => { p: P3; h: number }; train: () => { p: P3; h: number }; floor: (x: number, z: number) => number; calm: boolean; /** it begins / is over */ show: (s: Scene | null) => void; /** where the ground is under a camera that stands on it while he looks at something of the map (the runway) */ shift?: (s: Scene, t: number) => P3 | null }
export class Film {
  scene: Scene | null = null; t = 0; private then: (() => void) | null = null; private i = -1; private said = -1; private el = document.createElement('div'); private p: HTMLElement; private veil = document.createElement('div'); private was = true; private eye = new THREE.Vector3();
  constructor(private h: FilmHooks) {
    this.el.id = 'film'; this.el.hidden = true; this.el.innerHTML = `<i></i><div class="say" role="status"><b>${TESSA.name}</b><p></p></div><button type="button">건너뛰기</button>`; this.p = this.el.querySelector('p')!; this.veil.id = 'filmveil'; this.veil.hidden = true; document.body.append(this.veil, this.el);
    this.el.querySelector('button')!.addEventListener('click', () => this.stop());
    addEventListener('keydown', (e) => { if (!this.scene || e.repeat) return; if (e.code === 'Escape' || e.code === 'Enter' || (!this.free && e.code === 'Space')) { e.preventDefault(); e.stopImmediatePropagation(); this.stop(); } }, true);
  }
  get on() { return !!this.scene; }
  /** This shot is flown by him. */
  get free() { const q = this.now; return !!q?.free; }
  private get now() { const a = this.scene && shotAt(this.scene, this.t); return a ? this.scene!.shots[a.i] : null; }
  play(s: Scene, then: () => void) { this.scene = s; this.then = then; this.t = 0; this.i = -1; this.said = -1; this.was = true; this.el.hidden = false; this.p.parentElement!.hidden = true; document.body.classList.add('film'); this.h.show(s); this.step(); }
  stop() { if (!this.scene) return; const f = this.then; this.scene = null; this.then = null; this.el.hidden = this.veil.hidden = true; document.body.classList.remove('film', 'free'); this.h.show(null); f?.(); }
  /** Broken off: nothing follows. */
  abort() { this.then = null; this.stop(); }
  /** White of the clouds or black of the end, 0..1. */
  cover(k: number, colour: string) { this.veil.hidden = k < 0.004; this.veil.style.background = colour; this.veil.style.opacity = String(Math.min(1, k)); }
  private step() {
    const a = shotAt(this.scene!, this.t); if (!a) { this.stop(); return; } const q = this.scene!.shots[a.i];
    if (a.i !== this.i) { this.i = a.i; this.said = -1; document.body.classList.toggle('free', !!q.free); this.p.parentElement!.hidden = true; }
    const n = (q.say ?? []).filter(([s]) => s <= a.u).length - 1; if (n >= 0) { const [s, w] = q.say![n]; if (n !== this.said) { this.said = n; this.p.textContent = w; this.p.parentElement!.hidden = false; } else if (a.u > s + 2.4 + w.length * 0.1) this.p.parentElement!.hidden = true; }
  }
  update(dt: number, paused: boolean) {
    if (!this.scene) return; const pad = [...(navigator.getGamepads?.() ?? [])].some((g) => g && (g.buttons[1]?.pressed || (!this.free && g.buttons[0]?.pressed))); if (pad && !this.was) { this.stop(); return; } this.was = pad;
    if (paused) return; this.t += dt; this.step();
  }
  /** Takes the camera over; false: this one is not its own. */
  camera(c: THREE.PerspectiveCamera): boolean {
    const a = this.scene && shotAt(this.scene, this.t), q = a && this.scene!.shots[a.i]; if (!a || !q || q.free) return false;
    const on = q.of === 'map' ? this.h.shift?.(this.scene!, this.t) ?? null : null, base = q.of === 'map' ? { p: [0, 0, 0] as P3, h: 0 } : q.of === 'train' ? this.h.train() : this.h.me(), { eye, to } = aimAt(q, a.u, base, this.h.calm); if (on) { eye[0] += on[0]; eye[1] += on[1]; eye[2] += on[2]; } this.eye.set(...eye); this.eye.y = Math.max(this.eye.y, this.h.floor(eye[0], eye[2]) + 0.35);
    c.up.set(0, 1, 0); c.position.copy(this.eye); c.lookAt(...to); c.fov = (q.fov ?? 45) * (c.aspect < 1 ? 1.35 : 1); c.near = 0.1; c.clearViewOffset(); c.updateProjectionMatrix(); return true;
  }
}
