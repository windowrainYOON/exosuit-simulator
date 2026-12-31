// The six missions round the airliner, as data. race.ts has the rules (guard and cargo: jobs.ts).
import { EVERY, type Gate, run, way } from '../missions';
import type { Course } from '../race';
import { BASE, HOME } from './craft';
import { CARGO, GUARD } from './jobs';

type P3 = [number, number, number];
const up = (p: P3): P3 => [p[0], p[1] + BASE, p[2]], W: P3 = [HOME[0], HOME[1] - BASE, HOME[2]];
// Round it twice: under the left wing between the engines, round the tail; over the back, under the belly, close behind the fin.
const RING0: P3 = [-16.5, -5, 130], RINGS: P3[] = [[-16.5, -5.5, 75], [-16.5, -5.8, 28], [-16.5, -5.8, -14], [-16.5, -4, -60], [-8, 2, -105], [20, 8, -135], [56, 11, -128], [80, 12, -95], [84, 11, -50], [82, 8, 0], [80, 5, 50], [68, 2, 92], [44, -2, 108], [23, -5, 88], [16.5, -5.8, 50], [16.5, -5.8, 20], [16.5, -5.8, -14], [16.5, -4, -60],
  [6, 2, -105], [-22, 9, -135], [-56, 13, -128], [-78, 15, -92], [-82, 16, -45], [-80, 16, 10], [-70, 16, 60], [-44, 16, 92], [-14, 15, 90], [8, 13.5, 58], [13, 12.5, 18], [13, 12.5, -20], [8, 14, -62]];
const live = (text: string): Gate => ({ kind: 'spot', x: 0, y: BASE, z: 0, r: 5, yaw: 0, live: true, text });
const deck = (x: number, y: number, z: number, r: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r, yaw: 0, mode: 'ground', text });
const look = (x: number, y: number, z: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r: 7, yaw: 0, scan: 1, live: true, text });
const jets = (foes: number, x: number, y: number, z: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r: 40, yaw: 0, foes, text });
type Base = Pick<Course, 'id' | 'name' | 'about' | 'medals'> & Partial<Course>;
const make = (b: Base, from: P3, course: Gate[], unit: string): Course => ({ ...b, map: 'sky', m: run({ id: b.id, title: b.name, start: { mode: 'hover', y: from[1] + BASE, at: [from[0], from[2], Math.atan2(course[0].x - from[0], course[0].z - from[2])] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course }, unit) });
export const SKY: Course[] = [
  make({ id: 'skyring', name: '편대 고리', about: '여객기를 두 바퀴 돌면서 날개 밑, 엔진 사이, 꼬리 뒤의 고리를 차례로 지나갑니다. 고리 31개, 1.5 km.', medals: [55, 80, 130] }, RING0, way(up(RING0), RINGS.map(up), 9).map((g) => (Math.abs(Math.abs(g.x) - 16.5) < 1 && g.y < BASE - 5 ? { ...g, r: 6 } : g)), '고리'),
  make({ id: 'skycheck', kind: 'check', name: '점검 비행', about: '여객기 곳곳의 점검 지점 여덟 곳을 순서대로 살펴보세요. 표시 가까이에서 천천히 1초 머물면 됩니다.', rule: '엔진 바로 뒤에서는 뒤로 밀리니 옆에서 다가가세요.', tip: '초록 표시 안에서 멈추듯 천천히 1초 머무르세요. 가까이 붙을수록 좋지만 닿지 않아도 됩니다.', medals: [110, 150, 220] }, W,
    [look(-38, 3, -21, '오른쪽 날개 끝'), look(-26, -2, 2, '오른쪽 바깥 엔진 앞'), look(-17, -4, 13, '오른쪽 안쪽 엔진 앞'), look(0, 5, 40, '조종석 앞'), look(8, 2, 20, '왼쪽 앞문'), look(26, -2, 2, '왼쪽 바깥 엔진 앞'), look(38, 3, -21, '왼쪽 날개 끝'), look(0, 18, -40, '꼬리날개 꼭대기')], '점검'),
  make({ id: 'skydrop', kind: 'cargo', name: '화물 회수', about: `짐칸 문이 고장 나 상자가 ${CARGO.n}개 떨어집니다. 구름에 닿기 전에 붙잡아 동체 위 표시에 내려놓으세요.`, rule: `상자를 놓치면 ${CARGO.cost}초가 더해지고 다음 상자가 떨어집니다.`, tip: '상자에 가까이 가면 저절로 붙잡습니다. 추력을 끄고 떨어지며 쫓아도 되고, 곧장 내려가도 됩니다. 동체 위에서는 멈추듯 천천히 내려가면 저절로 내려놓습니다.', medals: [75, 110, 170] }, [-14, -4, -44], Array.from({ length: CARGO.n }, () => live('떨어지는 짐을 붙잡으세요')), '짐'),
  make({ id: 'skyace', kind: 'alarm', name: '제트 추격전', about: '제트 드론들이 날개와 엔진 사이를 휘젓고 다닙니다. 쫓아가 모두 떨어뜨리세요. 여덟 대입니다.', medals: [60, 95, 150] }, W, [jets(2, 0, 10, 30, '제트 드론을 격추하세요'), jets(3, 0, 10, 0, '제트 드론을 격추하세요'), jets(3, 0, 10, -20, '제트 드론을 격추하세요')], '무리'),
  make({ id: 'skyguard', kind: 'guard', name: '여객기 호위', about: '제트 드론이 네 번에 걸쳐 여객기로 날아듭니다. 부딪히기 전에 막으세요.', rule: `한 번 부딪힐 때마다 ${GUARD.cost}초가 더해지고, ${GUARD.most}번이면 실패입니다.`, tip: '초록 표시가 가장 급한 드론입니다. 원 안에 1초 두면 락온되고, 미사일은 멀리서도 닿습니다.', medals: [60, 80, 110] }, [0, 24, 30], GUARD.waves.map(() => live('드론을 막으세요')), '무리'),
  make({ id: 'skydeck', kind: 'alarm', name: '등판 착륙', about: '날고 있는 여객기 위에 내려앉습니다. 앞 등판, 가운데 등판, 양쪽 날개, 꼬리 앞까지 다섯 곳입니다.', medals: [100, 140, 210] }, W, [deck(0, 4.3, -5, 5, '가운데 등판에 내리세요'), deck(-9.5, 0.4, -1, 4.5, '오른쪽 날개에 내리세요'), deck(9.5, 0.4, -1, 4.5, '왼쪽 날개에 내리세요'), deck(0, 4.3, -24, 5, '꼬리 앞 등판에 내리세요'), deck(0, 5.3, 19, 5, '앞 등판에 내리세요')], '착륙'),
];
