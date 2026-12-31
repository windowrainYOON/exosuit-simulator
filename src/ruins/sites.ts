// Where the survey of the ruined city can send him: twenty places, each with something one sees from afar (a fallen capsule with its parachute, a balloon, a camp, a helicopter that came down).
// A run asks for five of them, others every time; only those stand there then. Without a run all are there. Pure; ruins.ts draws them, race.ts asks.
import { type Box, boxes, type Prop } from './layout';

export interface Site { x: number; y: number; z: number; turn: number; mark: 'lander' | 'balloon' | 'camp' | 'heli'; text: string } // y: the ground (or roof) there
export const SITES: Site[] = [
  { x: -248, y: 46.79, z: 52, turn: 0, mark: 'heli', text: '멈춘 관람차 근처' },
  { x: 46, y: 89.83, z: 210, turn: 1, mark: 'balloon', text: '큰길가 고층 아파트 옥상' },
  { x: -250, y: 69.88, z: -400, turn: 2, mark: 'camp', text: '북쪽 학교 안마당' },
  { x: -285, y: 20.88, z: 1150, turn: 3, mark: 'lander', text: '금 간 냉각탑 안쪽' },
  { x: 130, y: 32, z: 1112, turn: 0, mark: 'balloon', text: '무너진 원자로 안' },
  { x: 74, y: 54.57, z: 75, turn: 1, mark: 'lander', text: '광장 기념탑 아래' },
  { x: -860, y: 58.01, z: 75, turn: 2, mark: 'camp', text: '놀이공원 대관람차 앞' },
  { x: 850, y: 42.09, z: -180, turn: 3, mark: 'heli', text: '폐경기장 한가운데' },
  { x: 144, y: 2.34, z: 1685, turn: 0, mark: 'heli', text: '강에 멈춘 화물선 근처' },
  { x: 804, y: 71.71, z: 313, turn: 1, mark: 'lander', text: '공사장 크레인 밑' },
  { x: -232, y: 282.81, z: -835, turn: 2, mark: 'camp', text: '산 위 전파망원경 앞' },
  { x: 470, y: 283.9, z: -1097, turn: 3, mark: 'balloon', text: '산 위 안테나 벽 앞' },
  { x: 1185, y: 154.9, z: 310, turn: 0, mark: 'camp', text: '동쪽 발전소 앞' },
  { x: -985, y: 305.32, z: -568, turn: 1, mark: 'lander', text: '서쪽 산 위 천문대' },
  { x: -270, y: 283.91, z: -880, turn: 2, mark: 'heli', text: '케이블카 위쪽 역 근처' },
  { x: -440, y: 23.99, z: 1000, turn: 3, mark: 'lander', text: '연구소 서쪽 담장 안' },
  { x: -690, y: 7, z: 1640, turn: 0, mark: 'balloon', text: '끊어진 다리 위' },
  { x: 250, y: 43.52, z: 45, turn: 1, mark: 'camp', text: '동쪽 학교 앞' },
  { x: 200, y: 28.97, z: 1400, turn: 2, mark: 'heli', text: '연구소 뒤쪽 격납고 근처' },
  { x: -1502, y: 309.66, z: -410, turn: 3, mark: 'balloon', text: '서쪽 능선의 풍력발전기' },
];
/** How much bigger than made a mark stands there. */
export const BIG: Record<Site['mark'], number> = { lander: 1.2, balloon: 1, camp: 1, heli: 1.5 };
export const ASK = 5, FROM: [number, number] = [0, -20];
/** Which are there now; `changed` counts, so that the picture knows. */
export const survey = { now: SITES.map((_, i) => i), changed: 0, rnd: Math.random as () => number };
export function put(now: number[] | null) { survey.now = now ?? SITES.map((_, i) => i); survey.changed++; }
const way = (a: number[]) => a.reduce((s, i, k) => s + Math.hypot(SITES[i].x - (k ? SITES[a[k - 1]].x : FROM[0]), SITES[i].z - (k ? SITES[a[k - 1]].z : FROM[1])), 0);
/** Five places, each the nearest to the one before it, no two close together, one way as long as another (m), so that times can be compared; at least three that the last run did not have. */
let last: number[] = [];
export function pick(rnd: () => number = survey.rnd): number[] {
  for (let n = 0; n < 4000; n++) {
    const a: number[] = []; while (a.length < ASK) { const i = Math.min(SITES.length - 1, Math.floor(rnd() * SITES.length)); if (!a.includes(i)) a.push(i); }
    if (a.some((i) => a.some((j) => i !== j && Math.hypot(SITES[i].x - SITES[j].x, SITES[i].z - SITES[j].z) < 260)) || new Set(a.map((i) => SITES[i].mark)).size < 3 || a.filter((i) => last.includes(i)).length > 2) continue;
    const o: number[] = []; let [x, z] = FROM; while (a.length) { a.sort((i, j) => Math.hypot(SITES[i].x - x, SITES[i].z - z) - Math.hypot(SITES[j].x - x, SITES[j].z - z)); const i = a.shift()!; o.push(i); x = SITES[i].x; z = SITES[i].z; }
    const L = way(o); if (L > 3300 && L < 3900) return (last = o);
  }
  return (last = [0, 2, 10, 3, 18]);
}
/** What of a mark is solid, per site. */
export const solidAt = (props: Prop[]): Box[][] => SITES.map((s) => boxes(props, { names: [s.mark], things: [[0, s.x, s.z, s.turn, 0, BIG[s.mark], s.y]], rect: [0, 0, 1], nodes: [], edges: [], core: [0, 0, 0], origin: [0, 0] }));
