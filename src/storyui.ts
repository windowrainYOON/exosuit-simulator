// The story on the screen: Tessa's subtitles, where to go next, the card at the top of the mission list.
import type { Gate } from './missions';
import { courseOf, type Course } from './race';
import { type At, readStory, readTime, stepAt, STEPS, STORY, TESSA, writeStory } from './story';

type Store = { get(k: string): string | null; set(k: string, v: string): void };
/** A line in her box: a sign, her name, the words. */
export function tessaBox(to: HTMLElement, text: string) {
  const d = document.createElement('div'); d.className = 'tessa'; const i = document.createElement('i'), b = document.createElement('b'), p = document.createElement('p'); i.setAttribute('aria-hidden', 'true'); b.textContent = TESSA.name; p.textContent = text; d.append(i, b, p); to.append(d); return d;
}
export class Story {
  n: number | null; private lines: string[] = []; private left = 0; private box = document.createElement('div'); private p: HTMLElement; private away = true; private fresh = true;
  /** A mission chosen on the map to be flown to. */
  goal: string | null = null; private gates: { gates: Gate[]; at: number } | null = null; private of = '';
  constructor(private h: { store: Store; map: string }) {
    this.n = readStory(h.store.get('story')); this.box.id = 'com'; this.box.hidden = true; this.box.setAttribute('role', 'status'); this.p = tessaBox(this.box, '').querySelector('p')!; document.body.append(this.box);
  }
  /** A line stands on the screen. */ get talks() { return !this.box.hidden; }
  get step(): At | null { return stepAt(this.n); }
  get over() { return this.n !== null && this.n >= STEPS.length; }
  /** Is this mission the next step? */
  now(c: Course) { return this.step?.mission === c.id; }
  begin() { this.n = 0; this.h.store.set('story', writeStory(0)); }
  /** The story has gone on: what she says to it. */
  advance() { const s = this.step!; this.n = this.n! + 1; this.h.store.set('story', writeStory(this.n)); const last = s.i === s.of - 1; return last ? [s.done, STORY[s.chapter].end] : [s.done]; }
  /** Several lines in one: a new line each; '1호|' before one: the other voice. */
  say(...t: string[]) { this.lines.push(...t.flatMap((q) => q.split('\n')).filter(Boolean)); }
  hush() { this.lines.length = 0; this.left = 0; this.box.hidden = true; }
  /** Where to fly to in free flight: only what was chosen on the map (the story goes on in the campaign window). */
  get target(): Course | null { const c = courseOf(this.goal); return c && c.map === this.h.map ? c : null; }
  get way() {
    const c = this.target; if (!c) { this.gates = null; this.of = ''; return null; }
    if (this.of !== c.id) { const st = c.m.start; this.of = c.id; this.away = this.fresh = true; this.gates = { gates: [{ kind: 'spot', x: st.at![0], y: st.y, z: st.at![1], r: 26, yaw: 0, foes: 1 }], at: 0 }; }
    return this.gates;
  }
  /** Has he just come to it? Once, until he has been away again. */
  reached(p: { x: number; y: number; z: number }): Course | null {
    const g = this.way?.gates[0]; if (!g) return null; const d = Math.hypot(p.x - g.x, p.y - g.y, p.z - g.z);
    if (this.fresh) { this.fresh = false; if (d < 60) { this.away = false; return null; } }
    if (d > 110) this.away = true; else if (d < 40 && this.away) { this.away = false; return this.target; } return null;
  }
  /** He is there already (he looked at its board): not again before he has been away. */
  seen() { this.away = this.fresh = false; }
  update(dt: number, paused: boolean) {
    if (paused) { this.box.classList.toggle('back', true); return; } this.box.classList.toggle('back', false);
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) this.box.hidden = true; return; }
    const q = this.lines.shift(); if (q) { const old = q.startsWith('1호|'), t = old ? q.slice(3) : q; this.box.firstElementChild!.classList.toggle('one', old); this.p.previousElementSibling!.textContent = old ? '1호' : TESSA.name; this.p.textContent = t; this.box.hidden = false; this.left = readTime(t); }
  }
}
