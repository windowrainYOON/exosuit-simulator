// The first mission of the campaign: three minutes in which one thing after the other is asked for, up, ahead, into cruise, round the park, stop, down. Nothing can be failed. Data only.
import { EVERY, type Gate, type Pose, run, way } from './missions';
import type { Course } from './race';

const both = (y: number): Pose => ({ ly: y, ry: y }), ask = (text: string, pose: Pose, when: Gate['when']): Gate => ({ kind: 'do', x: 0, y: 0, z: 0, r: 0, yaw: 0, text, pose, when });
const RINGS: [number, number, number][] = [[0, 62, -430], [95, 82, -650], [245, 86, -660], [310, 78, -430], [230, 70, -190], [110, 62, -10]];
export const FIRST: Course = { id: 'first', kind: 'first', map: 'manhattan', name: '첫 비행', about: '센트럴파크 잔디밭에서 떠올라 공원 위를 한 바퀴 돌고 돌아옵니다. 화면 가운데의 안내를 하나씩 따라 하면 됩니다.', rule: '실패는 없습니다. 고리를 놓쳐도 그대로 이어집니다.', tip: '급할 것 없습니다. 손을 떼면 그 자리에 떠 있습니다.', medals: [75, 120, 240],
  m: run({ id: 'first', title: '첫 비행', start: { mode: 'ground', y: 0, at: [0, 40, Math.PI] }, modes: EVERY, lands: true, miss: Infinity, text: '', tip: '', course: [
    ask('TAKE OFF를 꾹 눌렀다가 놓아 이륙하세요', { to: 1 }, (s, l) => l.launched && s.mode !== 'ground'),
    ask('양손을 바깥으로 벌려 더 높이 올라가세요', { lx: -0.7, rx: 0.7 }, (s) => s.pos.y > 32 && s.mode !== 'ground'),
    ask('양손을 조금 아래로 당겨 앞으로 나아가세요', both(-0.5), (s, l) => s.mode === 'cruise' || (s.mode === 'hover' && Math.hypot(s.vel.x, s.vel.z) > 6 && l.gone > 14)),
    ask('이번에는 끝까지 당겨 순항으로 바꾸세요', both(-1), (s) => s.mode === 'cruise'),
    ...way([0, 50, -110], RINGS, 34).map((g, i) => ({ ...g, text: i ? '고리를 따라 도세요. 한 손만 당기면 그쪽 반대로 돕니다' : '손을 한 번 뗐다가, 고리 쪽으로 날아가세요' })),
    ask('양손을 한 번에 위로 튕겨 멈추세요', both(1), (s) => s.mode === 'hover' || s.mode === 'ground'),
    { kind: 'spot', x: 0, y: 0, z: 0, r: 34, yaw: 0, mode: 'ground', text: '빛기둥 위로 가서, 양손을 안쪽으로 모아 내려앉으세요' }] }, '단계') };
/** The same on mouse and keys, by stage. */
export const FIRST_PC: string[] = ['Space를 꾹 눌렀다가 놓아 이륙하세요', 'Space를 눌러 더 높이 올라가세요', 'W를 눌러 앞으로 나아가세요', 'Shift와 W를 함께 눌러 순항으로 바꾸세요', '마우스로 고리를 바라보면 그쪽으로 날아갑니다', ...Array<string>(5).fill('마우스로 다음 고리를 바라보세요'), 'X를 눌러 멈추세요', '빛기둥 위로 가서 C를 눌러 내려앉으세요'];

/** What to try out just before a mission: lessons of the training (missions.ts). */
export const PRACTICE: Record<string, { name: string; ids: string[] }> = {
  midtown: { name: '도는 법', ids: ['turn', 'brake'] }, alarm: { name: '미사일과 착지', ids: ['missile', 'land'] }, alley: { name: '도는 법', ids: ['turn', 'brake'] }, creek: { name: '감속', ids: ['brake', 'turn'] }, deliver: { name: '오르내리기', ids: ['up', 'down'] }, bridges: { name: '감속', ids: ['brake'] },
  escort: { name: '날면서 쏘기', ids: ['mmissile'] }, rocks: { name: '미사일', ids: ['missile'] }, patrol: { name: '미사일과 착지', ids: ['missile', 'land'] }, cave: { name: '걷기와 달리기', ids: ['walk', 'run'] }, nest: { name: '로켓과 미사일', ids: ['snipe', 'missile'] }, skyace: { name: '날면서 쏘기', ids: ['mmissile'] },
};
