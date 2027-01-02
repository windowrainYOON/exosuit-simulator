// The six missions round the airliner, as data. race.ts has the rules (guard and rescue: jobs.ts).
import { HEAD } from '../flight';
import { EVERY, type Gate, run } from '../missions';
import type { Course } from '../race';
import { BASE } from './craft';
import { GUARD, PREY, RESCUE } from './jobs';

type P3 = [number, number, number];
/** Once round the airliner, seen from behind: aside of the right wing, over the back, aside of the left wing, under it, back again. Always clear of it, wherever along it he is. */
const ROUND: [number, number][] = Array.from({ length: 16 }, (_, i) => { const a = -Math.PI / 2 - 0.25 + (i / 15) * (2 * Math.PI + 0.25); return [Math.round(Math.sin(a) * 54), Math.round(4 + Math.cos(a) * 29)]; });
const AHEAD: P3 = [0, 24, 90];
const live = (text: string): Gate => ({ kind: 'spot', x: 0, y: BASE, z: 0, r: 5, yaw: 0, live: true, face: true, text });
/** One catch for each passenger, and the net. */
export const crew = (n: number): Gate[] => Array.from({ length: n + 1 }, (_, i) => live(i < n ? '날아오는 승객을 붙잡으세요' : '모두 구조 그물로 데려가세요'));
const deck = (x: number, y: number, z: number, r: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r, yaw: 0, mode: 'ground', text });
const look = (x: number, y: number, z: number, text: string): Gate => ({ kind: 'spot', x, y: BASE + y, z, r: 13, yaw: 0, scan: 0.6, live: true, face: true, text });
type Base = Pick<Course, 'id' | 'name' | 'about' | 'medals'> & Partial<Course>;
const make = (b: Base, from: P3, course: Gate[], unit: string): Course => ({ ...b, map: 'sky', m: run({ id: b.id, title: b.name, start: { mode: 'cruise', v: HEAD, y: from[1] + BASE, at: [from[0], from[2], 0] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course }, unit) });
export const SKY: Course[] = [
  make({ id: 'skyring', kind: 'flow', name: '바람 고리', about: '고리가 바람을 타고 앞에서 날아옵니다. 여객기 둘레를 한 바퀴 도는 길이라, 앞을 본 채 위아래와 옆으로만 움직이면 됩니다. 고리 16개입니다.', tip: '손을 떼도 고리가 다가옵니다. 여객기 앞쪽으로 나가 버티면 고리가 더 빨리 와서 기록이 좋아집니다.', medals: [42, 60, 110] }, [ROUND[0][0], ROUND[0][1], 60], ROUND.map(([x, y]) => ({ kind: 'ring' as const, x, y: BASE + y, z: 0, r: 13, yaw: 0, flow: true })), '고리'),
  make({ id: 'skycheck', kind: 'check', name: '점검 비행', about: '기수에서 꼬리까지 여섯 곳을 차례로 살펴봅니다. 손을 떼면 뒤로 천천히 흘러가니, 그대로 흘러가며 옆으로만 움직이면 됩니다.', rule: '', tip: '지나쳤으면 양팔을 벌려 앞으로 조금 나갔다가 다시 손을 떼세요.', medals: [32, 55, 110] }, [0, 15, 82],
    [look(0, 15, 48, '기수 위'), look(22, 8, 22, '왼쪽 앞문 옆'), look(46, 5, -6, '왼쪽 날개 끝'), look(18, 20, -36, '꼬리 앞 등판 위'), look(-16, 16, -66, '오른쪽 꼬리날개 뒤'), look(0, 20, -98, '꼬리 끝 안테나')], '점검'),
  make({ id: 'skydrop', kind: 'rescue', name: '승객 구조', about: () => `객실 문이 열려 승객 ${RESCUE.n}명이 바람에 휩쓸려 나왔습니다. 여객기 뒤에서 기다리다 한 명씩 붙잡으세요. 서로 손을 잡고 매달리니, 모두 모이면 구조 그물에 내려 주면 됩니다.`, rule: () => `놓친 승객은 낙하산이 펴지고 ${RESCUE.cost}초가 더해집니다.`, tip: '승객도 구조 그물도 바람을 타고 나에게 옵니다. 길목으로 움직이기만 하면 저절로 붙잡습니다. 매달린 사람이 많을수록 옆으로 움직이는 것이 느려집니다.', medals: [34, 55, 105] }, [0, -16, -105], crew(RESCUE.n), '명'),
  make({ id: 'skyace', kind: 'chase', name: '제트 추격전', about: () => `제트 드론 ${PREY.waves.reduce((a, b) => a + b, 0)}대가 앞질러 달아납니다. 뒤를 쫓으며 모두 떨어뜨리세요.`, tip: '드론은 늘 앞쪽에 있습니다. 원 안에 1초 두면 락온됩니다.', medals: [40, 70, 130] }, AHEAD, PREY.waves.map(() => live('앞서가는 드론을 떨어뜨리세요')), '무리'),
  make({ id: 'skyguard', kind: 'guard', name: '여객기 호위', about: '제트 드론이 앞쪽에서 네 번에 걸쳐 여객기로 날아듭니다. 부딪히기 전에 막으세요. 이 미션에서는 손을 떼도 여객기와 나란히 납니다.', rule: () => `한 번 부딪힐 때마다 ${GUARD.cost}초가 더해지고, ${GUARD.most}번이면 실패입니다.`, tip: '모두 앞에서 옵니다. 초록 표시가 가장 급한 드론입니다. 원 안에 1초 두면 락온되고, 미사일은 멀리서도 닿습니다.', medals: [60, 85, 125] }, [0, 26, 60], GUARD.waves.map(() => live('드론을 막으세요')), '무리'),
  make({ id: 'skydeck', kind: 'alarm', name: '여객기에 매달리기', rule: '', tip: '등판이나 날개 위로 낮게 들어가 손을 떼면 저절로 내려앉아 붙잡습니다. 떨어질 때는 양손을 벌리거나 TAKE OFF를 누르세요.', about: '날고 있는 여객기에 매달립니다. 앞 등판에서 시작해 뒤로 흘러가며 가운데 등판, 왼쪽 날개, 꼬리 앞까지 네 곳입니다.', medals: [22, 40, 90] }, [0, 13, 52], [deck(0, 5.3, 19, 8, '앞 등판에 매달리세요'), deck(0, 4.3, -5, 8, '가운데 등판에 매달리세요'), deck(10.5, 0.4, -6, 6, '왼쪽 날개에 매달리세요'), deck(0, 4.3, -25, 8, '꼬리 앞 등판에 매달리세요')], '매달리기'),
];
