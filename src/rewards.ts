// What flying well brings (2027-01-02): looks and words only, never speed, lift or weapons, so that times stay comparable. Pure; raceui.ts shows it, main.ts wears it.
// Four ways, each for another kind of player: wings for medals, chapters for the story, a clean flight for care, papers for curiosity. What was free before (the two colours) stays free.
import { LEVELS, bestKey, levelled } from './level';
import { courseOf, medal, readBest } from './race';
import { BASE, found } from './records';
import { readStory, STEPS, STORY } from './story';

export type Store = { get(k: string): string | null; set(k: string, v: string): void };
export type RGB = [number, number, number];
export type Tally = { wings: number; chapters: number; clean: number; papers: number };
type Need = Partial<Tally>;
export interface Gift { id: string; name: string; need: Need }
/** Thrust flames: the cool outside, the bright inside, the hot middle. */
export interface Flame extends Gift { a: RGB; b: RGB; c: RGB }
/** The light of the small reactors all over the suit (reactors.ts). */
export interface Reactor extends Gift { light: RGB }
export const WINGS = STEPS.length * 3;
export const FLAMES: Flame[] = [
  { id: 'blue', name: '푸른 불꽃', need: {}, a: [0.1, 0.34, 1], b: [0.2, 0.68, 1], c: [0.85, 0.96, 1] },
  { id: 'amber', name: '호박 불꽃', need: { wings: 12 }, a: [1, 0.26, 0.05], b: [1, 0.56, 0.16], c: [1, 0.93, 0.78] },
  { id: 'green', name: '오로라 불꽃', need: { wings: 30 }, a: [0.06, 0.85, 0.42], b: [0.35, 1, 0.62], c: [0.88, 1, 0.92] },
  { id: 'violet', name: '보랏빛 불꽃', need: { wings: 50 }, a: [0.5, 0.16, 1], b: [0.78, 0.42, 1], c: [0.97, 0.9, 1] },
  { id: 'white', name: '백금 불꽃', need: { wings: 70 }, a: [0.6, 0.66, 0.8], b: [0.9, 0.93, 1], c: [1, 1, 1] },
];
export const REACTORS: Reactor[] = [
  { id: 'ice', name: '기본 빛', need: {}, light: [0.32, 0.72, 1] },
  { id: 'off', name: '끄기', need: {}, light: [0, 0, 0] },
  { id: 'city', name: '도시의 밤', need: { chapters: 1 }, light: [1, 0.16, 0.42] },
  { id: 'rail', name: '전조등', need: { chapters: 2 }, light: [1, 0.5, 0.12] },
  { id: 'moss', name: '잠든 도시', need: { chapters: 3 }, light: [0.25, 1, 0.4] },
  { id: 'cloud', name: '구름 위의 달', need: { chapters: 4 }, light: [0.8, 0.9, 1] },
  { id: 'first', name: '1호의 빛', need: { papers: BASE.length }, light: [0.75, 0.25, 1] },
];
export const TITLES: Gift[] = [
  { id: 'test', name: '시험 조종사', need: {} }, { id: 'eve', name: '새해를 지킨 사람', need: { chapters: 1 } }, { id: 'train', name: '열차를 멈춘 사람', need: { chapters: 2 } }, { id: 'ghost', name: '지워진 도시의 손님', need: { chapters: 3 } }, { id: 'home', name: '1호를 집에 보낸 사람', need: { chapters: 4 } },
  { id: 'calm', name: '침착한 손', need: { clean: 5 } }, { id: 'steady', name: '흔들리지 않는 손', need: { clean: 15 } }, { id: 'perfect', name: '흠 없는 비행', need: { clean: STEPS.length } }, { id: 'gold', name: '황금 날개', need: { wings: WINGS } },
];
export const KINDS = { flame: FLAMES as Gift[], reactor: REACTORS as Gift[], title: TITLES };
export type Slot = keyof typeof KINDS;
export const SLOT_NAMES: Record<Slot, string> = { flame: '불꽃', reactor: '리액터 빛', title: '칭호' };
/** Wings of a mission: 3 for gold, 2, 1; the best of the three levels counts, so nobody has to fly it harder than he likes. */
export function wingsOf(s: Pick<Store, 'get'>, id: string): number {
  const c = courseOf(id)!; return Math.max(0, ...LEVELS.map((l) => { const q = levelled(c, l), b = readBest(s.get(bestKey(id, l)), q), m = b ? medal(q, b.t) : null; return m === null ? 0 : 3 - m; }));
}
export const isClean = (s: Pick<Store, 'get'>, id: string) => s.get(`clean.${id}`) === '1';
export function tally(s: Pick<Store, 'get'>): Tally {
  const n = readStory(s.get('story')) ?? 0; let at = 0, chapters = 0; for (const c of STORY) { at += c.steps.length; if (n >= at) chapters++; }
  const f = found(s); return { wings: STEPS.reduce((a, q) => a + wingsOf(s, q.mission), 0), chapters, clean: STEPS.filter((q) => isClean(s, q.mission)).length, papers: BASE.filter((p) => f.has(p.id)).length };
}
const KEYS = ['wings', 'chapters', 'clean', 'papers'] as const;
export const has = (t: Tally, g: Gift) => KEYS.every((k) => t[k] >= (g.need[k] ?? 0));
/** What is still missing, in words. */
export function lacks(t: Tally, g: Gift): string {
  const k = KEYS.find((q) => t[q] < (g.need[q] ?? 0)); if (!k) return ''; const n = g.need[k]!;
  return k === 'wings' ? `날개 ${n}개 (${t.wings}/${n})` : k === 'chapters' ? `${n}장 마치기` : k === 'clean' ? `무결점 ${n}번 (${t.clean}/${n})` : `기지 기록 ${n}가지 (${t.papers}/${n})`;
}
const ALL = () => (Object.keys(KINDS) as Slot[]).flatMap((slot) => KINDS[slot].map((g) => ({ slot, g })));
/** What came between two tallies. */
export const gained = (was: Tally, now: Tally) => ALL().filter(({ g }) => !has(was, g) && has(now, g));
/** The next flame that wings bring, and how many are missing. */
export function nextFlame(t: Tally): { name: string; left: number } | null { const f = FLAMES.find((q) => t.wings < (q.need.wings ?? 0)); return f ? { name: f.name, left: f.need.wings! - t.wings } : null; }

/** What he wears now. A thing that is not his (any more) is not worn. */
export type Wear = Record<Slot, string>;
export function wear(s: Pick<Store, 'get'>): Wear {
  const t = tally(s), first: Wear = { flame: 'blue', reactor: 'ice', title: 'test' }; let w: Partial<Wear> = {}; try { w = JSON.parse(s.get('wear') ?? '{}') ?? {}; } catch { /* the first things */ }
  for (const k of Object.keys(KINDS) as Slot[]) { const g = KINDS[k].find((q) => q.id === w[k]); if (g && has(t, g)) first[k] = g.id; } return first;
}
export function putOn(s: Store, k: Slot, id: string): boolean { const g = KINDS[k].find((q) => q.id === id); if (!g || !has(tally(s), g)) return false; s.set('wear', JSON.stringify({ ...wear(s), [k]: id })); return true; }
