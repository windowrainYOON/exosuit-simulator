// How hard the missions are (user, 2027-01-01): easy, normal, hard. Normal is what every number in the missions says; the other two change those numbers (`TUNE`, written into
// the objects themselves) and the course that is flown (`levelled`: rings, drones, times). Pure (level.test.ts). Records and medals are kept for each level (`bestKey`).
import { RULE } from './rules';
import { BRIDGES, DELIVER, ESCORT, ROCKS } from './railjobs';
import { CHASE, chaseStart, type Course } from './race';
import { crew } from './sky/missions';
import { STAY } from './stay';
import { COMB } from './canyon/comb';
import { FLOW_RINGS, GUARD, PREY, RESCUE } from './sky/jobs';

export type Level = 'easy' | 'normal' | 'hard';
export const LEVELS: Level[] = ['easy', 'normal', 'hard'], LEVEL_NAMES: Record<Level, string> = { easy: '쉬움', normal: '보통', hard: '어려움' };
export const isLevel = (v: unknown): v is Level => LEVELS.includes(v as Level);
export const bestKey = (id: string, l: Level = now) => `race.${id}${l === 'normal' ? '' : `.${l}`}`;
/** rings: how wide; time: of the medals; foes: more or fewer in a group; scan: s to stay; lid: height allowed; where: how near to a hidden signal. */
export const COURSE = { easy: { rings: 1.3, time: 1.4, foes: -1, scan: 0.6, lid: 1.5, where: 1.5 }, normal: { rings: 1, time: 1, foes: 0, scan: 1, lid: 1, where: 1 }, hard: { rings: 0.82, time: 0.9, foes: 1, scan: 1.5, lid: 0.85, where: 0.85 } };
const t = <T extends object, K extends keyof T>(o: T, k: K, easy: T[K], hard: T[K]) => { const normal = o[k]; return (l: Level) => { o[k] = l === 'easy' ? easy : l === 'hard' ? hard : normal; }; };
const TUNE = [
  t(RULE, 'penalty', 2, 5), t(RULE, 'seen', 3, 1.3), t(RULE, 'lock', 0.6, 1.4), t(RULE, 'near', 1.5, 0.85), t(RULE, 'stay', 0.6, 1.5),
  // the runaway train
  t(CHASE, 'v', 35, 45), t(CHASE, 'near', 40, 24), t(CHASE, 'match', 30, 18), t(CHASE, 'hold', 2, 4), t(CHASE, 'slip', 0.05, 0.3), t(CHASE, 'push', 2.6, 1.6), t(CHASE, 'from', 0, 6700), t(CHASE, 'idle', 1, 0.5), t(RULE, 'salvo', 0, 3), t(RULE, 'refill', 0, 7), t(RULE, 'jam', 99, 2), t(RULE, 'lamp', 1.8, 0.6), t(RULE, 'dodge', 0, 2), t(RULE, 'wait', 999, 30),
  // the other trains
  t(ESCORT, 'waves', [1, 2, 2, 3, 3], [3, 3, 4, 5, 5]), t(ESCORT, 'hold', 14, 7), t(ESCORT, 'max', 6, 3),
  t(DELIVER, 'v', 6, 10), t(DELIVER, 'set', 0.6, 1.2), t(DELIVER, 'side', 4, 2.6), t(DELIVER, 'high', 6, 4.3), t(DELIVER, 'rel', 10, 7),
  t(BRIDGES, 'v', 30, 43), t(ROCKS, 'v', 17, 28), t(ROCKS, 'at', ROCKS.at.map(([s, n]) => [s, Math.max(1, n - 1)]), ROCKS.at.map(([s, n]) => [s, n + 1])),
  // the night at the square
  t(STAY, 'long', 110, 220), t(STAY, 'give', 30, 18), t(STAY, 'near', 20, 10), t(STAY, 'grab', 9, 4), t(STAY, 'rise', 1.1, 2.2),
  // the empty base
  t(COMB, 'hold', 0.5, 1.6), t(COMB, 'load', 3, 8), t(COMB, 'near', 3.2, 2.2), t(COMB, 'show', 22, 9), t(COMB, 'hear', 90, 45),
  // above the clouds
  t(GUARD, 'waves', [1, 2, 2, 2], [3, 3, 4, 5]), t(GUARD, 'v', 14, 21), t(GUARD, 'most', 7, 3),
  t(RESCUE, 'n', 3, 7), t(RESCUE, 'come', 9, 5.5), t(RESCUE, 'back', 10, 6.5), t(RESCUE, 'take', 17, 10), t(RESCUE, 'set', 19, 12), t(RESCUE, 'side', 1.6, 3.4),
  t(FLOW_RINGS, 'v', 15.5, 19.5), t(PREY, 'waves', [1, 2, 2], [3, 3, 4]), t(PREY, 'wide', 18, 36), t(PREY, 'w', 0.34, 0.6),
];
let now: Level = 'normal';
export const level = () => now;
export function setLevel(l: Level) { now = l; for (const f of TUNE) f(l); }
/** The catches of the rescue on a level: as many as passengers, and the net. */
const crowd = (l: Level) => crew({ easy: 3, normal: 5, hard: 7 }[l]);
const made = new Map<string, Course>();
/** This mission as it is flown on the level: a copy with its own rings, marks and medals. */
export function levelled(c: Course, l: Level = now): Course {
  if (l === 'normal') return c; const key = `${l} ${c.id}`, had = made.get(key); if (had) return had; const q = COURSE[l];
  const all = c.kind === 'rescue' ? crowd(l) : null, time = q.time * (all ? all.length / c.m.course!.length : 1); // more passengers, more time
  const course = (all ?? c.m.course!).map((g) => ({ ...g, r: g.foes ? g.r : g.r * (g.kind === 'ring' ? q.rings : g.scan ? q.where : q.where), ...(g.foes ? { foes: Math.max(1, Math.min(5, g.foes + q.foes)) } : {}), ...(g.scan ? { scan: g.scan * q.scan } : {}) }));
  const o: Course = { ...c, m: { ...c.m, course, ...(c.kind === 'train' ? { start: chaseStart() } : {}) }, medals: c.kind === 'stay' ? ([5, 15, 60].map((m) => ({ easy: 110, normal: 160, hard: 220 })[l] + m) as Course['medals']) : c.medals.map((m) => Math.round((m * time) / 5) * 5) as Course['medals'], ...(c.lid ? { lid: c.lid * q.lid } : {}) }; made.set(key, o); return o;
}
