// The six missions round the airliner, as data. race.ts has the rules (guard and cargo: jobs.ts).
import { HEAD } from '../flight';
import { EVERY, type Gate, run, way } from '../missions';
import type { Course } from '../race';
import { BASE, HOME } from './craft';
import { CARGO, GUARD } from './jobs';

type P3 = [number, number, number];
const up = (p: P3): P3 => [p[0], p[1] + BASE, p[2]], W: P3 = [HOME[0], HOME[1] - BASE, HOME[2]]; // every start: flying along, head to the front; the air comes from there, so forwards goes slowly past it and backwards fast
// Forwards close along it, under the wings between the engines, over its back; backwards wide outside.
const RING0: P3 = [-16.5, -4, -125], RINGS: P3[] = [[-16.5, -5.5, -75], [-16.5, -5.8, -28], [-16.5, -5.8, 16], [-17, -3, 72], [-32, 2, 110], [-63, 7, 124], [-94, 10, 108], [-107, 12, 68], [-107, 12, 0], [-107, 11, -70], [-102, 8, -130], [-78, 4, -168], [-42, 0, -176], [-4, -3, -158], [14, -5, -115], [16.5, -5.8, -66], [16.5, -5.8, -20], [16.5, -5.8, 18],
  [17, -2, 74], [32, 5, 110], [63, 10, 124], [94, 13, 108], [107, 14, 68], [107, 14, 0], [107, 14, -70], [98, 15, -130], [62, 16, -162], [26, 16, -146], [12, 15.5, -104], [11, 14.5, -60], [10, 12.5, -16], [7, 11.5, 28], [2, 9, 68]];
const live = (text: string): Gate => ({ kind: 'spot', x: 0, y: BASE, z: 0, r: 5, yaw: 0, live: true, text });
const deck = (x: number, y: number, z: number, r: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r, yaw: 0, mode: 'ground', text });
const look = (x: number, y: number, z: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r: 9, yaw: 0, scan: 0.8, live: true, text });
const jets = (foes: number, x: number, y: number, z: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r: 40, yaw: 0, foes, text });
type Base = Pick<Course, 'id' | 'name' | 'about' | 'medals'> & Partial<Course>;
const make = (b: Base, from: P3, course: Gate[], unit: string): Course => ({ ...b, map: 'sky', m: run({ id: b.id, title: b.name, start: { mode: 'cruise', v: HEAD, y: from[1] + BASE, at: [from[0], from[2], 0] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course }, unit) });
export const SKY: Course[] = [
  make({ id: 'skyring', name: '편대 고리', about: '여객기 옆을 두 바퀴 돌며 날개 밑, 엔진 사이, 등판 위의 고리를 지나갑니다. 뒤로 갈 때는 바람에 실려 훨씬 빠릅니다. 고리 33개, 1.9 km.', medals: [50, 70, 110] }, RING0, way(up(RING0), RINGS.map(up), 9).map((g) => (Math.abs(Math.abs(g.x) - 16.5) < 1 && g.y < BASE - 5 ? { ...g, r: 6 } : { ...g, r: Math.abs(g.x) > 25 || Math.abs(g.z) > 90 ? 14 : 9 })), '고리'),
  make({ id: 'skycheck', kind: 'check', name: '점검 비행', about: '여객기 곳곳의 점검 지점 여덟 곳을 순서대로 살펴보세요. 표시 가까이에서 속도를 맞추고 1초쯤 같이 날면 됩니다.', rule: '엔진 바로 뒤에서는 뒤로 밀리니 옆에서 다가가세요.', tip: '손을 떼면 여객기보다 시속 20 km 느려져 천천히 뒤로 흘러갑니다. 표시보다 조금 앞에서 손을 떼고 지나가면 쉽습니다.', medals: [110, 150, 220] }, W,
    [look(-38, 3, -21, '오른쪽 날개 끝'), look(-26, -2, 2, '오른쪽 바깥 엔진 앞'), look(-17, -4, 13, '오른쪽 안쪽 엔진 앞'), look(0, 5, 40, '조종석 앞'), look(8, 2, 20, '왼쪽 앞문'), look(26, -2, 2, '왼쪽 바깥 엔진 앞'), look(38, 3, -21, '왼쪽 날개 끝'), look(0, 18, -40, '꼬리날개 꼭대기')], '점검'),
  make({ id: 'skydrop', kind: 'cargo', name: '화물 회수', about: `짐칸 문이 고장 나 상자가 ${CARGO.n}개 떨어집니다. 구름에 닿기 전에 붙잡아 동체 위 표시에 내려놓으세요.`, rule: `상자를 놓치면 ${CARGO.cost}초가 더해지고 다음 상자가 떨어집니다.`, tip: '상자에 가까이 가면 저절로 붙잡습니다. 추력을 끄고 떨어지며 쫓아도 되고, 곧장 내려가도 됩니다. 동체 위 표시에서 속도를 맞추거나 매달리면 저절로 내려놓습니다.', medals: [75, 110, 170] }, [-14, -4, -44], Array.from({ length: CARGO.n }, () => live('떨어지는 짐을 붙잡으세요')), '짐'),
  make({ id: 'skyace', kind: 'alarm', name: '제트 추격전', about: '제트 드론들이 날개와 엔진 사이를 휘젓고 다닙니다. 쫓아가 모두 떨어뜨리세요. 여덟 대입니다.', medals: [60, 95, 150] }, W, [jets(2, 0, 10, 30, '제트 드론을 격추하세요'), jets(3, 0, 10, 0, '제트 드론을 격추하세요'), jets(3, 0, 10, -20, '제트 드론을 격추하세요')], '무리'),
  make({ id: 'skyguard', kind: 'guard', name: '여객기 호위', about: '제트 드론이 네 번에 걸쳐 여객기로 날아듭니다. 부딪히기 전에 막으세요.', rule: `한 번 부딪힐 때마다 ${GUARD.cost}초가 더해지고, ${GUARD.most}번이면 실패입니다.`, tip: '초록 표시가 가장 급한 드론입니다. 원 안에 1초 두면 락온되고, 미사일은 멀리서도 닿습니다.', medals: [60, 80, 110] }, [0, 24, 30], GUARD.waves.map(() => live('드론을 막으세요')), '무리'),
  make({ id: 'skydeck', kind: 'alarm', name: '여객기에 매달리기', rule: '', tip: '여객기 등판이나 날개 위로 3 m 안까지 낮게 다가가 속도를 맞추면 저절로 붙잡습니다. 떨어질 때는 양손을 벌리거나 TAKE OFF를 누르세요.', about: '날고 있는 여객기에 매달립니다. 가운데 등판, 양쪽 날개, 꼬리 앞, 앞 등판까지 다섯 곳입니다.', medals: [100, 140, 210] }, W, [deck(0, 4.3, -5, 5, '가운데 등판에 매달리세요'), deck(-9.5, 0.4, -1, 4.5, '오른쪽 날개에 매달리세요'), deck(9.5, 0.4, -1, 4.5, '왼쪽 날개에 매달리세요'), deck(0, 4.3, -24, 5, '꼬리 앞 등판에 매달리세요'), deck(0, 5.3, 19, 5, '앞 등판에 매달리세요')], '매달리기'),
];
