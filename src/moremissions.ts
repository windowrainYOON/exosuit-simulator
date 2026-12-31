// The missions that each map had not: every map has now a time attack, an alarm, a low run and a search. Data only; race.ts has the rules, race.test.ts flies them.
import { EVERY, type Gate, run, way } from './missions';
import type { Course } from './race';

type P3 = [number, number, number];
/** A place that a search may ask for. y: where the signal is. */
export interface Spot { x: number; y: number; z: number; text: string }
/** What a search draws from; from: where it begins; way: m of the whole way, so that times can be compared. */
export interface Pool { spots: Spot[]; from: [number, number]; way: [number, number] }

export const NYC: Pool = { from: [60, 40], way: [3300, 4100], spots: [
  { x: -438, y: 234, z: 631, text: '공원 서남쪽 고층 건물 옥상' }, { x: -127, y: 222, z: 1791, text: '타임스스퀘어 남쪽 고층 건물 옥상' }, { x: 132, y: 235, z: 1393, text: '6번가 고층 건물 옥상' },
  { x: 848, y: 252, z: 1829, text: '파크 애비뉴 고층 건물 옥상' }, { x: 943, y: 198, z: 1225, text: '동쪽 끝 고층 건물 옥상' }, { x: 172, y: 277, z: 1933, text: '42번가 고층 건물 옥상' }, { x: -245, y: 236, z: 2115, text: '타임스스퀘어 서남쪽 고층 건물 옥상' },
  { x: 330, y: 4, z: 2060, text: '브라이언트 파크 잔디밭' }, { x: 500, y: 4, z: 600, text: '공원 동남쪽 광장' }, { x: -250, y: 4, z: 520, text: '콜럼버스 서클' }, { x: -46, y: 4, z: 1640, text: '타임스스퀘어 한가운데' }, { x: 538, y: 4, z: 1500, text: '5번가 한가운데' },
] };
export const GORGE: Pool = { from: [300, 0], way: [6400, 8200], spots: [
  { x: 108, y: 40, z: -792, text: '옆 골짜기 안쪽 평지' }, { x: 800, y: 489, z: 760, text: '남쪽 고원 위' }, { x: -480, y: 453, z: 1160, text: '철길 남쪽 고원' }, { x: 1920, y: 384, z: 1000, text: '동남쪽 고원' },
  { x: -560, y: 424, z: -1720, text: '서북쪽 고원' }, { x: -1840, y: 319, z: -600, text: '서쪽 절벽 중턱' }, { x: 960, y: 7, z: -360, text: '동쪽 강굽이' }, { x: -960, y: 1, z: -280, text: '서쪽 강줄기' }, { x: 80, y: 4, z: 40, text: '한가운데 강가' }, { x: -880, y: 407, z: 2280, text: '먼 남쪽 고원' },
] };
const last = new WeakMap<Pool, number[]>();
/** Five places of a pool, each the nearest to the one before, none close together; at least three that the last run did not have. */
export function draw(p: Pool, rnd: () => number, n = 5): Spot[] {
  const was = last.get(p) ?? [], S = p.spots, m = (a: [number, number], b: Spot) => Math.hypot(a[0] - b.x, a[1] - b.z); let near: number[] = [], miss = Infinity;
  for (let k = 0; k < 3000; k++) {
    const a: number[] = []; while (a.length < n) { const i = Math.min(S.length - 1, Math.floor(rnd() * S.length)); if (!a.includes(i)) a.push(i); }
    if (a.filter((i) => was.includes(i)).length > 3 || a.some((i) => a.some((j) => i !== j && m([S[i].x, S[i].z], S[j]) < 240))) continue;
    const o: number[] = []; let at = p.from, len = 0; while (a.length) { a.sort((i, j) => m(at, S[i]) - m(at, S[j])); const i = a.shift()!; len += m(at, S[i]); at = [S[i].x, S[i].z]; o.push(i); }
    const off = Math.max(p.way[0] - len, len - p.way[1], 0); if (off < miss) miss = off, near = o; if (!off) break;
  }
  last.set(p, near); return near.map((i) => S[i]);
}
export const sought = (now: Spot[]): Gate[] => now.map((q) => ({ kind: 'spot', x: q.x, y: q.y, z: q.z, r: 15, yaw: 0, scan: 1.5, text: q.text }));

const call = (x: number, y: number, z: number, foes: number): Gate => ({ kind: 'spot', x, y, z, r: 40, yaw: 0, foes, text: '드론을 격추하세요' }), land = (x: number, y: number, z: number, r = 20): Gate => ({ kind: 'spot', x, y, z, r, yaw: 0, mode: 'ground', text: '빛기둥 안에 착지하세요' });
type Base = Pick<Course, 'id' | 'map' | 'name' | 'about' | 'medals'> & Partial<Course>;
const make = (b: Base, from: P3, course: Gate[], unit: string): Course => ({ ...b, m: run({ id: b.id, title: b.name, start: { mode: 'hover', y: from[1], at: [from[0], from[2], Math.atan2(course[0].x - from[0], course[0].z - from[2])] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course }, unit) });

// The streets of the midtown course the other way round, lower: 5th Avenue, 42nd Street, 7th Avenue to the park.
const ALLEY0: P3 = [538, 34, 1330], ALLEY: P3[] = [[538, 32, 1600], [538, 34, 1860], [530, 54, 1985], [450, 54, 2056], [360, 48, 2050], [230, 38, 2000], [120, 36, 1994], [32, 36, 1992], [-12, 36, 1938], [-28, 36, 1830], [-44, 34, 1640], [-46, 32, 1330], [-46, 32, 1010], [-46, 32, 700], [-46, 36, 420], [-20, 38, 240]];
// The dead town: down the main street, round by the lab's wood, up to the telescope, along the ridge, down over the stadium.
const TOWN0: P3 = [0, 92, -20], TOWN: P3[] = [[0, 88, 120], [0, 68, 300], [0, 60, 470], [0, 60, 640], [-60, 58, 800], [-200, 58, 860], [-380, 58, 850], [-490, 64, 740], [-510, 72, 600], [-510, 80, 450], [-510, 90, 280], [-510, 90, 100], [-510, 96, -80], [-505, 112, -260], [-460, 135, -410], [-380, 170, -540], [-300, 235, -650], [-215, 295, -760], [-90, 305, -870], [60, 302, -960],
  [230, 298, -1010], [400, 295, -1020], [530, 260, -930], [620, 200, -800], [680, 140, -650], [690, 105, -500], [690, 84, -340], [640, 78, -205], [500, 78, -165], [350, 80, -150], [235, 80, -30], [165, 82, 100]];
const FENCE0: P3 = [-1350, 78, 1660], FENCE: P3[] = [[-1180, 66, 1660], [-1020, 46, 1660], [-860, 32, 1660], [-690, 30, 1660], [-520, 26, 1668], [-350, 24, 1678], [-180, 22, 1692], [-20, 22, 1706], [90, 30, 1660], [150, 42, 1560], [185, 50, 1470]];

export const MORE: Course[] = [
  make({ id: 'alley', kind: 'low', lid: 24, map: 'manhattan', name: '빌딩 숲 잠행', about: '5번가에서 42번가, 7번가를 낮게 숨어 지나 센트럴파크 잔디밭에 착지하세요. 붉은 격자 위로 올라가면 들킵니다. 2.9 km.', medals: [75, 95, 130] }, ALLEY0, [...way(ALLEY0, ALLEY, 12), land(0, 0, 40, 28)], '지점'),
  make({ id: 'trace', kind: 'search', pool: NYC, map: 'manhattan', name: '신호 추적', about: '도시 어딘가에 숨은 발신기 다섯 개를 찾으세요. 옥상과 광장, 거리에 있고 장소는 할 때마다 바뀝니다. 가까이 가서 천천히 머물면 기록됩니다.', medals: [290, 360, 480] }, [60, 60, 40], sought(NYC.spots.slice(0, 5)), '신호'),
  make({ id: 'patrol', kind: 'alarm', map: 'canyon', name: '협곡 출동', about: '골짜기와 고원 위에서 신호가 일곱 번 뜹니다. 빛기둥이 선 곳의 드론을 격추하거나 그 자리에 착지하세요.', medals: [230, 290, 380] }, [900, 80, -375], [call(200, 110, -40, 2), land(108, 37, -792), call(520, 330, -1100, 3), land(800, 485.7, 760), call(217, 540, 900, 3), land(-480, 450.3, 1160), call(-640, 150, -285, 4)], '신호'),
  make({ id: 'distress', kind: 'search', pool: GORGE, map: 'canyon', name: '조난 신호', about: '협곡에 떨어진 신호 장치 다섯 개를 찾으세요. 강가와 절벽 중턱, 고원에 있고 장소는 할 때마다 바뀝니다. 가까이 가서 천천히 머물면 기록됩니다.', medals: [310, 390, 500] }, [300, 60, -60], sought(GORGE.spots.slice(0, 5)), '신호'),
  make({ id: 'town', map: 'ruins', name: '폐허 타임어택', about: '큰길을 따라 내려가 숲을 돌고, 산 위 전파망원경과 안테나 능선을 넘어 광장으로 돌아옵니다. 고리 32개, 5.2 km.', medals: [113, 125, 155] }, TOWN0, way(TOWN0, TOWN, 14), '고리'),
  make({ id: 'nest', kind: 'alarm', map: 'ruins', name: '드론 소탕', about: '버려진 도시에 드론이 자리를 잡았습니다. 빛기둥이 선 곳의 드론을 격추하거나 그 자리에 착지하세요.', medals: [220, 280, 370] }, [0, 100, -20], [call(-760, 130, 75, 2), land(-230, 68.1, -370), call(-40, 330, -900, 3), land(270, 41.9, 55), call(780, 120, -160, 3), land(130, 23.6, 960, 18), call(130, 130, 1110, 4)], '신호'),
  make({ id: 'fence', kind: 'low', lid: 30, map: 'ruins', name: '연구소 잠입', about: '강을 따라 낮게 숨어 들어가 연구소 뒤편의 빛기둥에 착지하세요. 붉은 격자 위로 올라가면 들킵니다. 1.9 km.', medals: [55, 70, 100] }, FENCE0, [...way(FENCE0, FENCE, 13), land(200, 32.1, 1370, 24)], '지점'),
];
