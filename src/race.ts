// Time attack: a way through the streets against the clock. Rules only, no page code (race.test.ts flies the course through the
// real houses); raceui.ts shows it. The rings are the ones of the training missions (missions.ts), so is the tracking.
import { DT } from './flight/config';
import type { Suit } from './flight';
import { EVERY, type Gate, type Mission, resume, run, type Start, Track, way } from './missions';

/** s added for a ring flown past; s from a crash to going on at the last ring (the clock runs). */
export const PENALTY = 3, BACK = 1.1, SEEN = 1.8; // SEEN: s above the lid until he is found out
export const MEDALS = ['금', '은', '동'] as const;
/** A course belongs to one map. */
export type RaceMap = 'manhattan' | 'canyon' | 'ruins';
/** An alarm: places to land at, drones to shoot down. A low run: under `lid` m above the line of the rings, or he is seen. A search: hidden signals, only their strength is shown. */
export type Course = { kind?: 'alarm' | 'low' | 'search'; lid?: number; id: string; map: RaceMap; name: string; about: string; m: Mission; medals: [gold: number, silver: number, bronze: number] };
/** Best run: the time and the clock at every ring. */
export type Best = { t: number; at: number[] };

const START: [number, number, number] = [-46, 45, 170];
// 7th Avenue south from the park, Times Square, the corner into 42nd Street, Bryant Park, the library, 5th Avenue north, up over
// the roofs and down to the meadow. The streets are 26-30 m wide between the walls.
const MIDTOWN: [number, number, number][] = [[-46, 45, 420], [-46, 40, 700], [-46, 34, 1010], [-46, 34, 1330], [-44, 42, 1640], [-28, 45, 1830], [-12, 46, 1938], [32, 48, 1992], [120, 50, 1994],
  [230, 56, 2000], [360, 62, 2050], [450, 62, 2056], [530, 58, 1985], [538, 48, 1860], [538, 40, 1600], [538, 60, 1330], [538, 120, 1060], [537, 160, 820], [440, 125, 600], [230, 65, 410], [0, 30, 240]];
// Above the roofs: from the park between the towers of Billionaires' Row, past the ones of 6th Avenue, round the Chrysler and MetLife buildings and back by 270 Park.
const SKY0: [number, number, number] = [60, 150, 330];
const SKYLINE: [number, number, number][] = [[72, 185, 480], [84, 215, 610], [98, 235, 745], [130, 240, 900], [190, 240, 1070], [235, 242, 1230], [245, 245, 1390], [330, 250, 1530], [470, 258, 1640], [590, 265, 1760], [648, 272, 1900], [690, 280, 2030], [780, 288, 2060], [850, 296, 1970],
  [850, 302, 1830], [850, 308, 1690], [860, 315, 1540], [790, 320, 1380], [690, 320, 1200], [670, 315, 1010], [690, 300, 850], [620, 270, 720], [480, 210, 560], [330, 150, 440]];
// The canyon (y: m above the river at x = z = 0). Up the river low between the walls, then out of the gorge, over the shelf and up the red cliffs onto their ridge.
const RIVER0: [number, number, number] = [-960, 45, -262];
const RIVER: [number, number, number][] = [[-758, 40, -269], [-534, 38, -243], [-342, 36, -125], [-150, 34, -14], [78, 32, -12], [282, 34, -89], [456, 36, -224], [648, 38, -347], [876, 38, -383], [1092, 38, -320], [1314, 42, -300], [1500, 75, -225],
  [1655, 150, -165], [1800, 245, -150], [1915, 330, -235], [1980, 425, -400], [1972, 520, -610], [1925, 590, -820], [1860, 655, -1050], [1800, 765, -1300], [1755, 870, -1520], [1740, 905, -1700]];
// Down the side canyon to the river.
const CREEK0: [number, number, number] = [1430, 440, -2285];
const CREEK: [number, number, number][] = [[1268, 350, -2240], [1122, 285, -2222], [996, 262, -2219], [882, 238, -2176], [820, 218, -2064], [842, 203, -1950], [872, 186, -1836], [780, 167, -1767], [693, 160, -1679], [661, 148, -1570], [563, 131, -1500], [462, 120, -1445], [386, 115, -1344], [327, 111, -1230], [270, 104, -1116], [201, 96, -1014], [148, 90, -900], [88, 85, -786], [38, 81, -672], [30, 78, -546], [30, 75, -420], [52, 78, -310], [82, 80, -205], [78, 76, -100], [10, 66, -30], [-85, 56, -10], [-165, 49, -20], [-245, 45, -62], [-342, 42, -120], [-440, 40, -195], [-560, 40, -262]];
const course = (map: RaceMap, id: string, name: string, about: string, medals: Course['medals'], from: [number, number, number], pts: [number, number, number][], r: number): Course => ({ id, map, name, about, medals,
  m: run({ id, title: name, start: { mode: 'hover', y: from[1], at: [from[0], from[2], Math.atan2(pts[0][0] - from[0], pts[0][2] - from[2])] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: way(from, pts, r) }, '고리') });
const call = (x: number, y: number, z: number, foes: number): Gate => ({ kind: 'spot', x, y, z, r: 40, yaw: 0, foes, text: '드론을 격추하세요' }), land = (x: number, z: number, r: number): Gate => ({ kind: 'spot', x, y: 0, z, r, yaw: 0, mode: 'ground', text: '빛기둥 안에 착지하세요' });
// Columbus Circle, Times Square, Bryant Park, 42nd Street, above Park Avenue, Grand Army Plaza, Sheep Meadow.
const ALARM: Gate[] = [call(-250, 90, 520, 2), land(-46, 1640, 20), call(330, 75, 2060, 3), land(645, 1993, 20), call(860, 330, 1690, 3), land(500, 600, 22), call(0, 90, 0, 4)];
// Down the river from the east, then up the side canyon to flat ground.
const LOW: [number, number, number][] = [[3672, 39, 1084], [3270, 39, 884], [2910, 38, 632], [2544, 38, 373], [2178, 37, 115], [1860, 37, -60], [1507, 38, -214], [1092, 38, -320], [648, 38, -347], [300, 42, -98], [190, 62, -72], [122, 95, -128], [84, 92, -215], [36, 80, -400], [38, 78, -600]];
const sign = (x: number, y: number, z: number, text: string): Gate => ({ kind: 'spot', x, y, z, r: 15, yaw: 0, scan: 1.5, text });
// The wheel, a roof on the avenue, the school yard, inside the broken cooling tower, beside the open core.
const SIGNS: Gate[] = [sign(-248, 50.5, 44, '멈춘 관람차 근처'), sign(46, 90.8, 210, '큰길가 고층 아파트 옥상'), sign(-250, 74.5, -408, '북쪽 학교 안마당'), sign(-285, 27, 1150, '금 간 냉각탑 안쪽'), sign(130, 37, 1115, '무너진 원자로 안')];
export const COURSES: Course[] = [
  course('manhattan', 'midtown', '도심 타임어택', '센트럴파크에서 7번가, 타임스스퀘어, 42번가, 5번가를 돌아 공원으로. 고리 21개, 4.3 km.', [80, 95, 120], START, MIDTOWN, 11.5),
  course('manhattan', 'skyline', '마천루 타임어택', '지붕 위 240 m. 공원에서 초고층 건물 사이를 지나 크라이슬러 빌딩을 돌아옵니다. 고리 24개, 3.8 km.', [85, 97, 120], SKY0, SKYLINE, 14),
  course('canyon', 'river', '강과 절벽 타임어택', '강 위를 낮게 날다가 골짜기를 빠져나와 붉은 절벽 위로 솟구칩니다. 고리 22개, 4.8 km.', [97, 112, 140], RIVER0, RIVER, 16),
  course('canyon', 'creek', '골짜기 내려가기', '고원에서 뛰어들어 굽이진 옆 골짜기를 따라 강까지 내려갑니다. 고리 31개, 3.8 km.', [87, 98, 118], CREEK0, CREEK, 15),
  { id: 'alarm', kind: 'alarm', map: 'manhattan', name: '긴급 출동', about: '도시 곳곳에서 신호가 일곱 번 뜹니다. 빛기둥이 선 곳의 드론을 격추하거나 그 자리에 착지하세요. 드론은 멀리서 미사일로 맞혀도 됩니다.', medals: [210, 270, 360],
    m: run({ id: 'alarm', title: '긴급 출동', start: { mode: 'hover', y: 60, at: [60, -260, -0.38] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: ALARM }, '신호') },
  { ...course('canyon', 'low', '저공 침투', '강을 따라 낮게 숨어 들어가 옆 골짜기의 빛기둥에 착지하세요. 붉은 격자 위로 올라가면 들킵니다. 5.0 km.', [115, 140, 180], [3888, 40, 1147], LOW, 20), kind: 'low', lid: 38 },
  { id: 'signs', kind: 'search', map: 'ruins', name: '조사', about: '버려진 도시와 연구소에 숨은 신호 다섯 개를 찾으세요. 탐지기는 방향 없이 세기만 알려 줍니다. 가까이 가서 천천히 머물면 기록됩니다.', medals: [180, 240, 330],
    m: run({ id: 'signs', title: '조사', start: { mode: 'hover', y: 68, at: [0, -20, 0] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: SIGNS }, '신호') },
];
{ const c = COURSES.find((q) => q.id === 'low')!; c.m.course!.push({ ...land(108, -792, 20), y: 37 }); }
export const courseOf = (id: string | null) => COURSES.find((c) => c.id === id) ?? null;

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
  t = 0; at: number[] = []; crashes = 0; back = 0; seen = 0; caught = 0; // seen: 0..1, how far he is found out; caught: how often
  readonly track: Track;
  constructor(readonly c: Course, private suit: Suit) { this.track = new Track(suit); this.track.begin(c.m); }
  get gate() { return this.track.l.gate; }
  get missed() { return this.track.l.missed; }
  get done() { return this.gate >= this.c.m.course!.length; }
  /** A low run: the height not to pass here, on the line between the last ring and the next. */
  get lid(): number | null {
    const c = this.c, w = c.m.course!, b = w[Math.min(this.gate, w.length - 1)], p = this.suit.pos; if (!c.lid) return null;
    const a = this.gate ? w[this.gate - 1] : { x: c.m.start.at![0], y: c.m.start.y, z: c.m.start.at![1] }, dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    return a.y + (b.kind === 'spot' ? 0 : b.y - a.y) * u + c.lid; // on the way down to the landing: as at the last ring
  }
  /** A search: 0..1, how strong the next signal is here. */
  get signal() { const g = this.c.m.course![this.gate], p = this.suit.pos; return !g?.scan ? 0 : Math.max(0.02, 1 - Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z) / 620) ** 2; }
  /** What to do now, in words. */
  get hint() { const g = this.c.m.course![this.gate]; return !g ? '' : g.scan ? (this.track.l.scan > 0 ? `기록 중 ${Math.round((this.track.l.scan / g.scan) * 100)}%` : `${g.text} · 신호 ${'▮'.repeat(Math.ceil(this.signal * 8))}${'▯'.repeat(8 - Math.ceil(this.signal * 8))}`) : g.foes ? `${g.text} ${this.track.l.kills}/${g.foes}` : g.text ?? ''; }
  /** After every physics step. 'ring' / 'miss': one more behind; 'back': put the suit at `place()`. */
  tick(): 'ring' | 'miss' | 'back' | 'seen' | null {
    if (this.done) return null;
    this.t += DT; const g = this.gate, m = this.missed, s = this.suit;
    if (this.back > 0) { this.back -= DT; if (this.back > 0) return null; this.back = 0; return 'back'; }
    if (s.crashed || (s.hardLanded && !this.c.m.course![g].mode && this.c.kind !== 'alarm' && this.c.kind !== 'search')) { // where he has to land, a hard landing is one
      this.crashes++; this.back = BACK; return null; }
    const lid = this.lid; if (lid !== null) { this.seen = Math.max(0, this.seen + (s.pos.y > lid ? DT / SEEN : -DT / 3)); if (this.seen >= 1) { this.seen = 0; this.caught++; this.back = BACK; return 'seen'; } }
    this.track.tick(); if (this.gate === g) return null;
    const miss = this.missed > m; if (miss) this.t += PENALTY;
    this.at.push(this.t); return miss ? 'miss' : 'ring';
  }
  /** Where the run goes on after a crash: flying, at the last ring, towards the next. */
  place(): Start { const g = this.gate, w = this.c.m.course!, a = w[g - 1], b = w[g]; if (a?.kind === 'spot') return { mode: 'hover', y: Math.max(a.y, 25), at: [a.x, a.z, b ? Math.atan2(b.x - a.x, b.z - a.z) : 0] }; return g ? { ...resume(this.c.m, g).start, mode: 'cruise', v: 40 } : this.c.m.start; }
  /** After the suit was put somewhere: the jump is no flight through a ring. */
  placed() { const { gate, missed } = this, k = this.track.l.kills; this.track.begin(this.c.m); this.track.l.gate = gate; this.track.l.missed = missed; this.track.l.kills = k; }
}
