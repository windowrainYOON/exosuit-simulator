// Time attack: a way through the streets against the clock. Rules only, no page code (race.test.ts flies the course through the
// real houses); raceui.ts shows it. The rings are the ones of the training missions (missions.ts), so is the tracking.
import { Quaternion, Vector3 } from 'three';
import { DT } from './flight/config';
import { RULE } from './rules';
import { clearAt, GUST, type Lamp, Tower, TOWER, untilClear, Watch } from './twists';
import { Stay, STAY, stayGates } from './stay';
import { Comb, COMB, combGates } from './canyon/comb';
import { den, MOUTH, outward } from './canyon/cave';
import type { Suit } from './flight';
import { at as onLine, hole, near, opening, sideOf, STATION } from './canyon/line';
import { SIZE, traffic } from './canyon/train';
import { pick, put, SITES, survey } from './ruins/sites';
import { type SkyEvent, type SkyJob, type SkyKind, takeSkyJob } from './sky/jobs';
import { SKY } from './sky/missions';
import { FIRST } from './firstflight';
import { draw, MORE, type Pool, sought } from './moremissions';
import { BRIDGES, DELIVER, ESCORT, type Job, type JobEvent, type JobKind, ROCKS, stages, takeJob } from './railjobs';
import { EVERY, type Gate, type Mission, resume, run, type Start, Track, way } from './missions';

/** s from a crash to going on at the last ring (the clock runs). */
export const BACK = 1.1; // the rest: rules.ts
export const MEDALS = ['금', '은', '동'] as const;
/** A course belongs to one map. */
export type RaceMap = 'manhattan' | 'canyon' | 'ruins' | 'sky';
/** An alarm: places to land at, drones to shoot down. A low run: under `lid` m above the line of the rings, or he is seen. A search: hidden signals, only their strength is shown. A train: runs away from him (CHASE). */
/** Words that hold a number of the level are made when they are shown. */
export type Words = string | (() => string);
export const words = (w: Words) => (typeof w === 'string' ? w : w());
export type Course = { /** What sets it apart from others of its kind (twists.ts): lights that find him; stages i and i + 1 open together; a relay tower; sand that clears now and then; photos of the places. */ lamps?: Lamp[]; fork?: number[]; tower?: [number, number, number]; gust?: boolean; photos?: boolean; pool?: Pool; kind?: 'first' | 'alarm' | 'low' | 'search' | 'train' | 'check' | 'stay' | 'comb' | SkyKind | JobKind; /** for its board */ rule?: Words; tip?: Words; lid?: number; id: string; map: RaceMap; name: string; about: Words; m: Mission; medals: [gold: number, silver: number, bronze: number] };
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
/** The survey: any five of the places in ruins/sites.ts, drawn when a run begins. */
const signs = (now: number[]): Gate[] => now.map((i) => ({ kind: 'spot', x: SITES[i].x, y: SITES[i].y + 3, z: SITES[i].z, r: 15, yaw: 0, scan: 1.5, text: SITES[i].text, pic: i }));
const UP = new Vector3(0, 1, 0), LEAN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5); // against the nose, leaning into it
/** The runaway train: its speed (m/s) and what each braked car takes from it; how near to a car (m, m/s) for how long (s); the push at its nose (m/s²); s given back for a flight under a bridge. */
export const CHASE = { v: 42, slow: 2.6, near: 28, match: 22, hold: 3, slip: 0.15, push: 1.8, under: 5, /** m west of the station where the chase begins: the further, the less way is left */ from: 5900, /** share of the push without his help */ idle: 0.6 };
/** Another mission with the train; dx: m from the station where he starts, up over the rails, aside. */
const railway = (kind: JobKind, name: string, about: Words, rule: Words, tip: Words, medals: Course['medals'], ds: number, up = 24, aside = 26): Course => {
  const q = onLine(STATION + ds), d = sideOf(q); return { id: kind, kind, map: 'canyon', name, about, rule, tip, medals, m: run({ id: kind, title: name, start: { mode: 'hover', y: q.p[1] + up, at: [q.p[0] + d[0] * aside, q.p[2] + d[2] * aside, Math.atan2(-q.d[0], -q.d[2])] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: stages(kind) }, '단계') };
};
const live = (r: number, text: string): Gate => ({ kind: 'spot', x: 0, y: 0, z: 0, r, yaw: 0, live: true, text });
export const COURSES: Course[] = [
  course('manhattan', 'midtown', '도심 타임어택', '센트럴파크에서 7번가, 타임스스퀘어, 42번가, 5번가를 돌아 공원으로. 고리 21개, 4.3 km.', [80, 95, 120], START, MIDTOWN, 11.5),
  course('manhattan', 'skyline', '마천루 타임어택', '지붕 위 240 m. 공원에서 초고층 건물 사이를 지나 크라이슬러 빌딩을 돌아옵니다. 고리 24개, 3.8 km.', [85, 97, 120], SKY0, SKYLINE, 14),
  course('canyon', 'river', '강과 절벽 타임어택', '강 위를 낮게 날다가 골짜기를 빠져나와 붉은 절벽 위로 솟구칩니다. 고리 22개, 4.8 km.', [97, 112, 140], RIVER0, RIVER, 16),
  course('canyon', 'creek', '골짜기 내려가기', '고원에서 뛰어들어 굽이진 옆 골짜기를 따라 강까지 내려갑니다. 고리 31개, 3.8 km.', [87, 98, 118], CREEK0, CREEK, 15),
  { id: 'alarm', kind: 'alarm', map: 'manhattan', name: '긴급 출동', about: '도시 곳곳에서 신호가 일곱 번 뜹니다. 빛기둥이 선 곳의 드론을 격추하거나 그 자리에 착지하세요. 드론은 멀리서 미사일로 맞혀도 됩니다.', medals: [210, 270, 360],
    m: run({ id: 'alarm', title: '긴급 출동', start: { mode: 'hover', y: 60, at: [60, -260, -0.38] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: ALARM }, '신호') },
  { id: 'square', kind: 'stay', map: 'manhattan', name: '카운트다운 경비', about: () => `한 해의 마지막 밤, 드론 소동으로 비워 둔 타임스스퀘어에서 카운트다운을 중계합니다. 자정까지 ${Math.floor(STAY.long / 60)}분 ${STAY.long % 60 ? `${STAY.long % 60}초 ` : ''}동안 광장에 머무르며 지켜보세요. 가끔 장비가 말썽을 부립니다.`, rule: () => `광장을 벗어나면 남은 시간이 멈춥니다. 제때 해결하지 못하면 ${STAY.cost}초가 더해집니다.`, tip: '서두를 일은 없습니다. 지붕보다 낮게 떠 있거나 광장에 서 있다가, 표시가 뜨면 가서 해결하세요. 마지막 10초에 공이 내려옵니다.', medals: [165, 175, 220],
    m: run({ id: 'square', title: '카운트다운 경비', start: { mode: 'hover', y: 26, at: [-50, 1600, 0] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: stayGates() }, '번') },
  { ...course('canyon', 'low', '저공 침투', '강을 따라 낮게 숨어 들어가 옆 골짜기의 빛기둥에 착지하세요. 붉은 격자 위로 올라가면 들킵니다. 5.0 km.', [115, 140, 180], [3888, 40, 1147], LOW, 20), kind: 'low', lid: 38 },
  { id: 'cave', kind: 'comb', map: 'canyon', name: '빈 기지 수색', about: () => `협곡 절벽 속에 버려진 기지가 있습니다. 전기가 끊겨 어둡습니다. 방마다 흩어진 기록 ${COMB.n}개를 찾고, 관제실에서 파일을 내려받은 뒤 빠져나오세요. 기록이 있는 방은 할 때마다 바뀝니다.`, rule: '동굴 안에서는 걷거나 뛰기만 할 수 있고, 무기도 쓸 수 없습니다.', tip: '화면 위에 가장 가까운 기록이 있는 방이 나옵니다. 소리가 빨라질수록 가깝습니다. 기록 옆에 잠깐 멈춰 서면 집어 듭니다. 지도를 열면 기지의 평면도가 보입니다.', medals: [140, 190, 290],
    m: run({ id: 'cave', title: '빈 기지 수색', start: { mode: 'ground', y: MOUTH.y + 0.1, at: [...outward(-12, 0), MOUTH.a] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: combGates() }, '단계') },
  { id: 'signs', kind: 'search', photos: true, map: 'ruins', name: '조사', about: '누군가 남긴 사진 다섯 장이 있습니다. 사진 속 장소를 찾아가 기록하세요. 도시와 연구소, 산 위에 흩어져 있고 할 때마다 바뀝니다.', rule: '', tip: '왼쪽 위의 사진과 아래 글이 단서입니다. 캡슐, 관측 풍선, 야영지, 구조 헬기처럼 눈에 띄는 물건을 찾으세요. 가까워지면 신호음이 들립니다. 도착하면 천천히 머물러 기록합니다.', medals: [240, 330, 480],
    m: run({ id: 'signs', title: '조사', start: { mode: 'hover', y: 68, at: [0, -20, 0] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: signs([0, 2, 10, 3, 18]) }, '신호') },
  { id: 'train', kind: 'train', map: 'canyon', name: '폭주 열차', about: '제동이 풀린 무인 화물 열차가 끊어진 서쪽 다리로 달려갑니다. 따라잡아 표시된 화물칸 네 곳에 차례로 붙어 제동을 걸고, 맨 앞에서 밀어 세우세요.', medals: [80, 105, 150],
    m: run({ id: 'train', title: '폭주 열차', start: { mode: 'hover', y: 0, at: [0, 0, 0] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: [live(4, '열차를 따라잡으세요'), ...[1, 2, 3, 4].map(() => live(4, '표시된 칸 옆에 붙으세요')), live(4, '기관차 앞으로 가서 밀어 세우세요')] }, '제동') },
  railway('escort', '열차 호위', '무인 드론 떼가 달리는 화물 열차에 달라붙어 화물칸의 제동을 풀려고 합니다. 붙은 드론이 버티지 못하게 얼른 떨어뜨리세요. 다섯 무리가 옵니다.', () => `드론이 ${ESCORT.hold}초를 버티면 그 칸을 잃습니다. 한 칸에 ${ESCORT.cost}초가 더해지고, ${ESCORT.max}칸을 잃으면 실패입니다.`, '열차는 시속 54 km로 갑니다. 옆에서 같이 날거나 지붕 위에 서서 쏘세요. 드론은 원 안에 1초 두면 락온됩니다. 초록 고리가 가장 급한 칸입니다.', [85, 115, 160], 40),
  railway('deliver', '화물 배달', '역에 있는 상자 세 개를 한 개씩 들고 날아가, 달리는 열차의 표시된 화물칸에 살살 내려놓으세요. 열차는 그동안 계속 멀어집니다.', '상자를 든 채로 부딪히거나 세게 떨어지면 상자가 깨져서 다시 가져와야 합니다.', () => `상자 위로 낮게 내려가 멈추면 저절로 집습니다. 열차는 시속 ${Math.round(DELIVER.v * 3.6)} km입니다. 칸 바로 위 ${Math.floor(DELIVER.high)} m 안에서 속도를 맞추고 잠깐 버티거나, 칸 위에 그대로 내려서도 됩니다.`, [175, 220, 290], 40, 12, 26),
  railway('bridges', '다리 경주', '열차와 서쪽 끝까지 경주합니다. 가는 길의 깊은 다리 아홉 곳은 모두 트러스 밑으로 빠져나가야 합니다. 11 km.', '열차가 먼저 도착하면 실패입니다. 다리 밑을 빠져나가지 않으면 다음 다리로 넘어가지 않습니다.', () => `열차는 시속 ${Math.round(BRIDGES.v * 3.6)} km로 달립니다. 다리 앞에서 선로 옆으로 비켜 내려간 다음, 고리를 지나 반대쪽으로 비스듬히 빠져나가세요.`, [220, 245, 275], 160),
  railway('rocks', '낙석 치우기', () => `열차가 가는 선로 위로 바위가 떨어집니다. 앞질러 가서 열차가 닿기 전에 바위를 모두 부수세요. 네 곳에 ${ROCKS.at.reduce((a, b) => a + b[1], 0)}개입니다.`, '열차가 바위에 닿으면 실패입니다.', () => `열차는 시속 ${Math.round(ROCKS.v * 3.6)} km입니다. 바위는 900 m 안에서 락온되고, 빔과 미사일, 로켓 무엇으로든 부서집니다.`, [80, 110, 150], -50),
];
/** Where the chase begins: behind the train, which stands further west on the harder levels. */
export const chaseStart = (): Start => { const q = onLine(STATION + 190 - CHASE.from), d = sideOf(q); return { mode: 'hover', y: q.p[1] + 24, at: [q.p[0] + d[0] * 26, q.p[2] + d[2] * 26, Math.atan2(-q.d[0], -q.d[2])] }; };
{ const c = COURSES.find((q) => q.id === 'train')!; Object.assign(c.m.start, chaseStart()); }
{ const c = COURSES.find((q) => q.id === 'low')!; c.m.course!.push({ ...land(108, -792, 20), y: 37 }); }
COURSES.push(FIRST, ...MORE, ...SKY);
export const courseOf = (id: string | null) => COURSES.find((c) => c.id === id) ?? null;

export type Medal = 0 | 1 | 2 | null;
export const medal = (c: Course, t: number): Medal => { const i = c.medals.findIndex((m) => t <= m); return i < 0 ? null : (i as Medal); };
export const clock = (t: number) => { const c = Math.round(t * 100), m = Math.floor(c / 6000), s = Math.floor(c / 100) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
export const delta = (d: number) => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`;
/** A stored best run, if it is one of this course. */
export function readBest(raw: string | null, c: Course): Best | null {
  try { const b = JSON.parse(raw ?? 'null'); return b && b.t > 0 && Array.isArray(b.at) && b.at.length === c.m.course!.length && b.at.every((v: unknown) => typeof v === 'number') ? { t: b.t, at: b.at } : null; } catch { return null; }
}

const ORDER = new WeakMap<Course, Gate[]>();
/** One run, watched step by step. */
export class Run {
  t = 0; at: number[] = []; crashes = 0; back = 0; seen = 0; caught = 0; // seen: 0..1, how far he is found out; caught: how often
  readonly track: Track;
  /** twists.ts */ readonly watch: Watch | null; readonly tower: Tower | null; /** The stages as they are to be shown: another list once two have changed places. */ list: Gate[] = []; private forkT = 0; private late = false;
  /** The chase: the marked cars from the back to the front; how long he has been beside this one; he has hold of the nose; it got to the hole; flights under a bridge. */
  /** What he holds then: the engine's middle on the rails, the way it goes, what engine. */ grip: { at: [number, number, number]; way: [number, number, number]; kind: string } | null = null;
  /** 0..1: how hard he pushes himself (main.ts: arms apart, or forward on the keys). */ effort = 0; marks: number[] = []; hold = 0; pushing = false; failed = false; under = 0; private ways = new Set<number>(); private sideWas = 0;
  /** The rules of a mission of the sky or of the railway. */
  job: Job | SkyJob | Stay | Comb | null = null;
  /** The night at the square. */ get stay() { return this.job instanceof Stay ? this.job : null; }
  /** The search of the empty base. */ get comb() { return this.job instanceof Comb ? this.job : null; }
  get rail() { return this.job && 'foes' in this.job ? this.job : null; }
  get air() { return this.job && !('foes' in this.job) && !(this.job instanceof Stay) && !(this.job instanceof Comb) ? this.job : null; }
  constructor(readonly c: Course, private suit: Suit) { this.watch = c.lamps ? new Watch(c.lamps) : null; this.tower = c.tower ? new Tower() : null; if (c.fork) { const w = c.m.course!, first = (ORDER.get(c) ?? (ORDER.set(c, w.map((g) => ({ ...g }))), ORDER.get(c)!)); first.forEach((g, i) => (w[i] = { ...g })); } this.list = c.m.course!; this.track = new Track(suit); if (c.kind === 'stay') this.job = new Stay(suit, c.m.course!, survey.rnd); if (c.kind === 'comb') this.job = new Comb(suit, c.m.course!, survey.rnd, den.now); if (c.kind === 'guard' || c.kind === 'rescue' || c.kind === 'flow' || c.kind === 'chase') this.job = takeSkyJob(c.kind, suit, c.m.course!, survey.rnd); if (c.pool) Object.assign(c.m.course!, sought(draw(c.pool, survey.rnd))); else if (c.kind === 'search') { const now = pick(); put(now); Object.assign(c.m.course!, signs(now)); } if (c.pool || c.kind === 'search') for (const g of c.m.course!) { g.r *= RULE.near; g.scan! *= RULE.stay; } this.track.begin(c.m); if (c.kind === 'escort' || c.kind === 'deliver' || c.kind === 'bridges' || c.kind === 'rocks') this.job = takeJob(c.kind, suit, c.m.course!); if (c.kind === 'train') { traffic.stage(STATION - 60 - CHASE.from, CHASE.v); const n = traffic.cars.length, e = traffic.cars.filter((q) => q.kind.length === 1).length, w = n - 1 - e; this.marks = [0.12, 0.38, 0.64, 0.9].map((f) => n - 2 - Math.floor(f * w)); this.marked(); } }
  /** m the train has left. */
  get left() { return Math.max(0, traffic.s - hole()[1]); }
  /** Which car the stage i is about: the last, the marked ones, the engine. */
  private carOf(i: number) { return traffic.cars[i === 0 ? traffic.cars.length - 1 : i <= 4 ? this.marks[i - 1] : 0]; }
  private marked() { this.c.m.course!.forEach((g, i) => { const c = this.carOf(i), q = traffic.place(c); g.x = q.p[0]; g.y = q.p[1] + SIZE[c.kind][1] + 2.6; g.z = q.p[2]; }); }
  private chase(): 'ring' | 'under' | 'fail' | null {
    const s = this.suit, i = this.gate; traffic.v += Math.max(-0.02, Math.min(0.02, CHASE.v - CHASE.slow * Math.max(0, i - 1) - traffic.v)) * (this.pushing ? 0 : 1);
    if (this.pushing) traffic.v = Math.max(0, traffic.v - CHASE.push * (CHASE.idle + (1 - CHASE.idle) * 1.6 * this.effort) * DT); traffic.move(DT); this.marked(); if (s.crashed) this.crashes++;
    if (this.left <= 0) { this.failed = true; return 'fail'; }
    const q = traffic.place(this.carOf(i)), len = Math.hypot(...q.d), f = this.carOf(i).turned ? -1 : 1, w = q.d.map((v) => (v * f) / len), dx = s.pos.x - q.p[0], dy = s.pos.y - q.p[1], dz = s.pos.z - q.p[2], along = dx * w[0] + dz * w[2], aside = Math.abs(dx * w[2] - dz * w[0]), half = SIZE[this.carOf(i).kind][0] / 2, rel = Math.hypot(s.vel.x - w[0] * traffic.v, s.vel.y - w[1] * traffic.v, s.vel.z - w[2] * traffic.v); let next = false;
    if (i === 0) next = Math.hypot(dx, dy, dz) < 45;
    else if (i <= 4) { const on = Math.hypot(Math.max(0, Math.abs(along) - half), aside, dy - 2) < CHASE.near && rel < CHASE.match; this.hold = Math.max(0, this.hold + (on ? DT : -DT * CHASE.slip)); next = this.hold >= CHASE.hold; }
    else if (!this.pushing) { if (along > half - 1 && along < half + 26 && aside < 12 && dy > -3 && dy < 14 && rel < 45) this.pushing = true; }
    if (this.pushing) { this.grip = { at: [q.p[0], q.p[1], q.p[2]], way: [w[0], w[1], w[2]], kind: this.carOf(i).kind }; // he has hold of the nose: carried in front of it, back to the way it goes, pushing
      const h = Math.atan2(-w[0], -w[2]), g = half + 1.25, k = 1 - Math.exp(-DT * 7); s.mode = 'hover'; s.pos.x += (q.p[0] + w[0] * g - s.pos.x) * k; s.pos.y += (q.p[1] + 1.95 - s.pos.y) * k; s.pos.z += (q.p[2] + w[2] * g - s.pos.z) * k; s.pos.x += w[0] * traffic.v * DT; s.pos.y += w[1] * traffic.v * DT; s.pos.z += w[2] * traffic.v * DT;
      s.vel.set(w[0] * traffic.v, w[1] * traffic.v, w[2] * traffic.v); s.heading += Math.atan2(Math.sin(h - s.heading), Math.cos(h - s.heading)) * k; s.look = s.heading; s.stun = 0; s.q.setFromAxisAngle(UP, s.heading).multiply(LEAN); next = traffic.v <= 0;
    }
    if (next) { this.hold = 0; this.track.l.gate++; this.at.push(this.t); return 'ring'; }
    const n = near(s.pos.x, s.pos.z); if (n) { const o = onLine(n.s), e = sideOf(o), side = Math.sign((s.pos.x - o.p[0]) * e[0] + (s.pos.z - o.p[2]) * e[2]), k = opening(n.s); if (side !== this.sideWas && this.sideWas && n.d < 4 && k >= 0 && !this.ways.has(k) && s.pos.y < o.p[1] - 7) { this.ways.add(k); this.under++; this.t = Math.max(0, this.t - CHASE.under); this.sideWas = side; return 'under'; } this.sideWas = side; } else this.sideWas = 0;
    return null;
  }
  private work(j: Job | SkyJob | Stay | Comb): JobEvent | SkyEvent {
    if (this.suit.crashed) this.crashes++; const e = j.step(this.gate); this.t += j.extra; j.extra = 0;
    if (e === 'ring') { this.track.l.gate++; this.at.push(this.t); } else if (e === 'miss') { this.track.l.gate++; this.track.l.missed++; this.t += RULE.penalty; this.at.push(this.t); } else if (e === 'drop') { this.track.l.gate--; this.at.pop(); } else if (e === 'fail') this.failed = true;
    return e;
  }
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
  /** The other of two signals that are open together. */
  get other(): Gate | null { const i = this.gate; return this.c.fork?.includes(i) ? this.c.m.course![i + 1] : null; }
  /** He has turned to the other one: it is the next now. And the one he puts off does not wait for ever. */
  private choose(): 'swap' | 'late' | null {
    const f = this.c.fork, w = this.c.m.course!, i = this.gate, p = this.suit.pos; if (!f) return null; const far = (g: Gate) => Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z);
    if (f.includes(i)) { this.forkT += DT; this.late = false; if (!this.track.l.kills && far(w[i + 1]) < 420 && far(w[i + 1]) < far(w[i]) * 0.7) { [w[i], w[i + 1]] = [w[i + 1], w[i]]; this.list = w.slice(); return 'swap'; } return null; }
    if (f.includes(i - 1)) { this.forkT += DT; if (!this.late && this.forkT > RULE.wait && w[i].foes && !this.track.l.kills && far(w[i]) > 350) { this.late = true; w[i] = { ...w[i], foes: w[i].foes! + 1 }; this.list = w.slice(); return 'late'; } } else this.forkT = 0; return null;
  }
  /** 0..1: how far the sand has cleared (1 where there is none). */ get clear() { return this.c.gust ? clearAt(this.t) : 1; }
  /** What to do now, in words. */
  get hint() { if (this.job) return this.done ? '' : this.job.hint; const g = this.c.m.course![this.gate]; if (g?.live && !g.scan) return this.pushing ? `${this.effort > 0.4 ? '버티세요!' : '양손을 벌려 더 세게 미세요'} ${Math.round(traffic.v * 3.6)} km/h · 다리까지 ${Math.round(this.left / 10) * 10} m` : this.hold > 0 ? `제동 거는 중 ${Math.round((this.hold / CHASE.hold) * 100)}%` : this.gate ? g.text! : `${g.text} · ${Math.round(Math.hypot(g.x - this.suit.pos.x, g.y - this.suit.pos.y, g.z - this.suit.pos.z))} m`; return !g ? '' : g.scan ? (this.track.l.scan > 0 ? `기록 중 ${Math.round((this.track.l.scan / g.scan) * 100)}%` : this.c.kind === 'check' ? g.text! : this.c.photos ? `사진 속 장소: ${g.text}` : this.c.gust ? `${g.text} · ${untilClear(this.t) > 0 ? `${Math.ceil(untilClear(this.t))}초 뒤 모래바람이 걷힙니다` : '걷혔습니다! 빛기둥을 찾으세요'}` : `${g.text} · 신호 ${'▮'.repeat(Math.ceil(this.signal * 8))}${'▯'.repeat(8 - Math.ceil(this.signal * 8))}`) : this.tower?.hold ? `중계 탑 끄는 중 ${Math.round((this.tower.hold / TOWER.hold) * 100)}%` : this.other ? `신호 두 곳: 먼저 갈 곳을 고르세요` : g.foes ? `${g.text} ${this.track.l.kills}/${g.foes}` : g.text ?? ''; }
  /** After every physics step. 'ring' / 'miss': one more behind; 'back': put the suit at `place()`. */
  tick(): 'ring' | 'miss' | 'back' | 'seen' | 'under' | 'swap' | 'late' | 'tower' | JobEvent | SkyEvent {
    if (this.done || this.failed) return null;
    this.t += DT; if (this.job) return this.work(this.job); if (this.c.kind === 'train') return this.chase(); const g = this.gate, m = this.missed, s = this.suit;
    if (this.back > 0) { this.back -= DT; if (this.back > 0) return null; this.back = 0; return 'back'; }
    if (s.crashed || (s.hardLanded && !this.c.m.course![g].mode && this.c.kind !== 'alarm' && this.c.kind !== 'check' && this.c.kind !== 'search')) this.crashes++; // he picks himself up where he is (user, 2026-12-31): the lost time is the price
    const lid = this.lid; if (lid !== null) { this.seen = this.watch && s.pos.y <= lid ? this.watch.step(s.pos, this.seen) : Math.max(0, this.seen + (s.pos.y > lid ? DT / RULE.seen : -DT / 3)); if (this.watch && s.pos.y > lid) this.watch.t += DT; if (this.seen >= 1) { this.seen = 0; this.caught++; this.back = BACK; return 'seen'; } }
    { const e = this.choose(); if (e) return e; } if (this.tower) { const [x, y, z] = this.c.tower!; if (this.tower.step(Math.hypot(s.pos.x - x, s.pos.y - y, s.pos.z - z), s.vel.length())) return 'tower'; }
    this.track.tick(); if (this.gate === g) return null;
    const miss = this.missed > m; if (miss) this.t += RULE.penalty;
    this.at.push(this.t); return miss ? 'miss' : 'ring';
  }
  /** Where the run goes on after a crash: flying, at the last ring, towards the next. */
  place(): Start { const g = this.gate, w = this.c.m.course!, a = w[g - 1], b = w[g]; if (a?.kind === 'spot') return { mode: 'hover', y: Math.max(a.y, 25), at: [a.x, a.z, b ? Math.atan2(b.x - a.x, b.z - a.z) : 0] }; return g ? { ...resume(this.c.m, g).start, mode: 'cruise', v: 40 } : this.c.m.start; }
  /** After the suit was put somewhere: the jump is no flight through a ring. */
  placed() { const { gate, missed } = this, k = this.track.l.kills; this.track.begin(this.c.m); this.track.l.gate = gate; this.track.l.missed = missed; this.track.l.kills = k; }
}
