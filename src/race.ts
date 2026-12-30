// Time attack: a way through the streets against the clock. Rules only, no page code (race.test.ts flies the course through the
// real houses); raceui.ts shows it. The rings are the ones of the training missions (missions.ts), so is the tracking.
import { DT } from './flight/config';
import type { Suit } from './flight';
import { EVERY, type Mission, resume, run, type Start, Track, way } from './missions';

/** s added for a ring flown past; s from a crash to going on at the last ring (the clock runs). */
export const PENALTY = 3, BACK = 1.1;
export const MEDALS = ['금', '은', '동'] as const;
export type Course = { id: string; name: string; about: string; m: Mission; medals: [gold: number, silver: number, bronze: number] };
/** Best run: the time and the clock at every ring. */
export type Best = { t: number; at: number[] };

const START: [number, number, number] = [-46, 45, 170];
// 7th Avenue south from the park, Times Square, the corner into 42nd Street, Bryant Park, the library, 5th Avenue north, up over
// the roofs and down to the meadow. The streets are 26-30 m wide between the walls.
const MIDTOWN: [number, number, number][] = [[-46, 45, 420], [-46, 40, 700], [-46, 34, 1010], [-46, 34, 1330], [-44, 42, 1640], [-28, 45, 1830], [-12, 46, 1938], [32, 48, 1992], [120, 50, 1994],
  [230, 56, 2000], [360, 62, 2050], [450, 62, 2056], [530, 58, 1985], [538, 48, 1860], [538, 40, 1600], [538, 60, 1330], [538, 120, 1060], [537, 160, 820], [440, 125, 600], [230, 65, 410], [0, 30, 240]];
export const COURSES: Course[] = [{
  id: 'midtown', name: '도심 타임어택', about: '센트럴파크에서 7번가, 타임스스퀘어, 42번가, 5번가를 돌아 공원으로. 고리 21개, 4.3 km.', medals: [80, 95, 120],
  m: run({ id: 'midtown', title: '도심 타임어택', start: { mode: 'hover', y: START[1], at: [START[0], START[2], 0] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: way(START, MIDTOWN, 11.5) }, '고리'),
}];

export type Medal = 0 | 1 | 2 | null;
export const medal = (c: Course, t: number): Medal => { const i = c.medals.findIndex((m) => t <= m); return i < 0 ? null : (i as Medal); };
export const clock = (t: number) => { const c = Math.round(t * 100), m = Math.floor(c / 6000), s = Math.floor(c / 100) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
export const delta = (d: number) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`;
/** A stored best run, if it is one of this course. */
export function readBest(raw: string | null, c: Course): Best | null {
  try { const b = JSON.parse(raw ?? 'null'); return b && b.t > 0 && Array.isArray(b.at) && b.at.length === c.m.course!.length && b.at.every((v: unknown) => typeof v === 'number') ? { t: b.t, at: b.at } : null; } catch { return null; }
}

/** One run, watched step by step. */
export class Run {
  t = 0; at: number[] = []; crashes = 0; back = 0; readonly track: Track;
  constructor(readonly c: Course, private suit: Suit) { this.track = new Track(suit); this.track.begin(c.m); }
  get gate() { return this.track.l.gate; }
  get missed() { return this.track.l.missed; }
  get done() { return this.gate >= this.c.m.course!.length; }
  /** After every physics step. 'ring' / 'miss': one more behind; 'back': put the suit at `place()`. */
  tick(): 'ring' | 'miss' | 'back' | null {
    if (this.done) return null;
    this.t += DT; const g = this.gate, m = this.missed, s = this.suit;
    if (this.back > 0) { this.back -= DT; if (this.back > 0) return null; this.back = 0; return 'back'; }
    if (s.crashed || s.hardLanded) { this.crashes++; this.back = BACK; return null; }
    this.track.tick(); if (this.gate === g) return null;
    const miss = this.missed > m; if (miss) this.t += PENALTY;
    this.at.push(this.t); return miss ? 'miss' : 'ring';
  }
  /** Where the run goes on after a crash: flying, at the last ring, towards the next. */
  place(): Start { const g = this.gate; return g ? { ...resume(this.c.m, g).start, mode: 'cruise', v: 40 } : this.c.m.start; }
  /** After the suit was put somewhere: the jump is no flight through a ring. */
  placed() { const { gate, missed } = this; this.track.begin(this.c.m); this.track.l.gate = gate; this.track.l.missed = missed; }
}
