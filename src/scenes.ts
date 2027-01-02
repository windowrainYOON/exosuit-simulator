// The short films between the missions (2027-01-02): one before the first and one after the last mission of every chapter; the last of them is flown by him, home.
// Data and arithmetic only (scenes.test.ts); film.ts plays them, main.ts hands over its camera for that time.
import type { RaceMap } from './race';

type P3 = [number, number, number];
/** What a shot is measured from. me: the suit, turned with him (x + = his left, z + = ahead); map: the map itself; train: the engine of the train, turned with it. */
export type Frame = 'me' | 'map' | 'train';
/** s: seconds. a, b: the camera goes from a to b; at, at2: what it looks at (the same frame). say: [s after the cut, words]. free: no camera of its own, the hands are his. */
export interface Shot { s: number; of?: Frame; a?: P3; b?: P3; at?: P3; at2?: P3; fov?: number; say?: [number, string][]; free?: boolean }
export interface Scene { id: string; map: RaceMap; shots: Shot[]; /** the landing of the airliner (sky/landing.ts) runs with it */ landing?: boolean; /** his suit is checked, part by part (check.ts) */ check?: boolean }
export const SCENES: Scene[] = [
  { id: '0open', map: 'manhattan', check: true, shots: [
    { s: 3.2, a: [5, 0.4, 15], b: [3.4, 0, 10.5], at: [0, 3.2, -20], at2: [0, 1.6, -20], fov: 44, say: [[0.3, '조종사님, 교신 감도 확인. 비행 전 점검을 개시합니다.']] },
    { s: 3.6, a: [1.0, -1.24, 1.15], b: [0.62, -1.06, -1.12], at: [0.06, -1.24, 0], at2: [0, -1.06, -0.02], fov: 32, say: [[0.4, '족관절, 하퇴 추진부. 가동 범위 정상.']] },
    { s: 3.4, a: [1.2, -0.95, 0.9], b: [0.7, -0.42, 1.42], at: [0.03, -0.88, 0.02], at2: [0, -0.6, 0.03], fov: 34, say: [[0.4, '슬관절, 대퇴 장갑. 간섭 없음.']] },
    { s: 4.2, a: [0.9, 0.0, 1.2], b: [0.3, 0.12, 1.5], at: [0.12, -0.2, 0.14], at2: [0, -0.2, 0.14], fov: 30, say: [[0.4, '수지 구동기 점검. 응답 정상.'], [2.4, '전완 무장창 개방. 이상 없음.']] },
    { s: 4, a: [-1.25, -0.5, -1.2], b: [0.45, 0.2, -1.7], at: [0, -0.5, 0], at2: [0, -0.08, 0], fov: 38, say: [[0.4, '척추 구동축, 공력 제동판 전개. 유압 정상.']] },
    { s: 3.8, a: [-0.85, -0.35, 1.3], b: [0.75, 0.1, 1.45], at: [0, -0.3, 0.05], at2: [0, -0.02, 0.05], fov: 36, say: [[0.4, '복부, 늑골, 흉부, 견갑. 잠금 해제.']] },
    { s: 4.4, a: [1.3, -1.1, 2.5], b: [0.6, -0.25, 4.3], at: [0, -0.78, 0], at2: [0, -0.54, 0], fov: 34, say: [[0.3, '전 장갑 일제 개폐.'], [2.3, '전 계통 이상 없음. 이륙을 허가합니다.']] }] },
  { id: '0end', map: 'manhattan', shots: [
    { s: 4, a: [-2.4, 0.4, 3.4], b: [-1.8, 0.5, 2.8], at: [0, -0.1, 0], fov: 38, say: [[0.3, '후방 추적 신호 없음. 현 구역 상황 종료.']] },
    { s: 5, a: [3, 1.4, -5], b: [5, 11, -12], at: [0, 1, 6], at2: [0, 14, 60], fov: 50, say: [[0.3, '드론은 외부 명령으로 기동했습니다. 명령 발신자 추적을 건의합니다.']] }] },
  { id: '1open', map: 'canyon', shots: [
    { s: 5, of: 'train', a: [9, 2.2, 34], b: [8, 1.6, 20], at: [0, 2, 0], fov: 40, say: [[0.4, '목표 화물 열차 식별. 기관실 탑승 인원 없음.']] },
    { s: 4.4, of: 'train', a: [26, 15, -20], b: [30, 20, -6], at: [0, 0, -40], fov: 50, say: [[0.2, '무인 상태로 운행 시각 준수 중. 자동 통제로 판단됩니다.']] },
    { s: 3.6, a: [3.4, 0.8, 4.4], b: [2.2, 0.5, 3.4], at: [0, 0.2, 0], fov: 40, say: [[0.2, '강을 따라 진입합니다.']] }] },
  { id: '1end', map: 'canyon', shots: [
    { s: 4.4, a: [1.6, 0.3, 3.4], b: [1.2, 0.4, 2.8], at: [0, -0.1, 0], fov: 38, say: [[0.3, '명령 서명, ‘보조 인공지능 1호’. 본 기체의 이전 모델입니다.']] },
    { s: 5.2, a: [-4, 2, 8], b: [-10, 12, 34], at: [0, 0.6, 0], at2: [0, 4, 0], fov: 48, say: [[0.3, '인원 철수 이후에도 1호 단독으로 기지를 운용했습니다.']] }] },
  { id: '2open', map: 'ruins', shots: [
    { s: 5, of: 'map', a: [-120, 150, 420], b: [-60, 128, 330], at: [-250, 70, 40], fov: 46, say: [[0.4, '대상 도시 확인. 삼십 년 전 전원 소개된 구역입니다.']] },
    { s: 4.2, of: 'map', a: [150, 62, 640], b: [120, 78, 700], at: [60, 50, 1080], fov: 40, say: [[0.2, '전방 연구소. 1호와 본 기체의 개발 시설입니다.']] },
    { s: 3.4, a: [2.6, 0.5, 3.6], b: [1.9, 0.4, 3], at: [0, 0.2, 0], fov: 40, say: [[0.2, '무선 침묵 구역. 경계를 유지하십시오.']] }] },
  { id: '2end', map: 'ruins', shots: [
    { s: 4.6, a: [1.9, 0.2, 3], b: [1.4, 0.3, 2.5], at: [0, -0.1, 0], fov: 38, say: [[0.3, '조종사 무사 귀환. 수색 종료. 그 통보가 1호에게는 전달되지 않았습니다.']] },
    { s: 5, a: [-1.2, -1, -2.6], b: [-1.6, -1.1, -3.4], at: [0, 1.2, 1], at2: [0, 9, 9], fov: 56, say: [[0.4, '통보는 우리가 합니다. 1호의 현재 위치, 고도 일만 미터.']] }] },
  { id: '3open', map: 'sky', shots: [
    { s: 5, of: 'map', a: [52, 3018, 88], b: [44, 3010, 60], at: [0, 3002, 10], at2: [0, 3000, -6], fov: 44, say: [[0.4, '여객기 육안 확인. 탑승객 삼백 명. 기내 동요 없음.']] },
    { s: 4, of: 'map', a: [-30, 3009, -58], b: [-24, 3006, -40], at: [-8, 3002, 20], fov: 46, say: [[0.3, '자동 비행 장치 통제권, 1호가 점유 중.']] },
    { s: 3.4, a: [2.4, 0.9, 3.6], b: [1.7, 0.6, 3], at: [0, 0.1, 0.4], fov: 42, say: [[0.2, '저속 접근. 급기동을 금합니다.']] }] },
  { id: '3end', map: 'sky', landing: true, shots: [
    { s: 4.5, a: [-2.6, 1.5, 4.2], b: [-3.6, 2.4, 6], at: [0, 0.3, 0], fov: 44, say: [[0.3, '1호, 자체 종료 확인. 조종권 인수했습니다.']] },
    { s: 57.5, free: true, say: [[1, '최종 강하를 개시합니다. 호위 위치를 유지하십시오.'], [10, '운중 진입. 시계 제로. 간격 유지.'], [22, '구름 이탈. 활주로등 식별. 일출 확인.'], [31, '승객 여러분, 안전벨트를 착용하십시오. …이 방송은 처음입니다.'], [41, '착륙 장치 하강, 고정 확인. 활주로 개방됨.'], [49, '조종사님의 착륙 지점은 본 기체가 직접 기록하겠습니다.']] },
    { s: 10, of: 'map', a: [30, 2.2, 0], b: [30, 2.2, 0], at: [0, 3001, -2], fov: 46, say: [[5.2, '착륙 완료. 전원 무사합니다.']] }] },
];
export const sceneOf = (chapter: number, end: boolean) => SCENES.find((s) => s.id === `${chapter}${end ? 'end' : 'open'}`) ?? null;
export const lengthOf = (s: Scene) => s.shots.reduce((t, q) => t + q.s, 0);
/** Shot and seconds into it at t; null: over. */
export function shotAt(s: Scene, t: number): { i: number; u: number } | null { for (let i = 0; i < s.shots.length; i++) { if (t < s.shots[i].s) return { i, u: t }; t -= s.shots[i].s; } return null; }
const ease = (k: number) => k * k * (3 - 2 * k), mix = (a: P3, b: P3, k: number): P3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** Camera and the point it looks at, on the map. still: no movement (reduced motion). base: the place and heading of its frame. */
export function aimAt(q: Shot, u: number, base: { p: P3; h: number }, still = false): { eye: P3; to: P3 } {
  const k = still ? 0.5 : 0.5 * (u / q.s) + 0.5 * ease(u / q.s), sn = Math.sin(base.h), cs = Math.cos(base.h), put = (v: P3): P3 => [base.p[0] + v[0] * cs + v[2] * sn, base.p[1] + v[1], base.p[2] - v[0] * sn + v[2] * cs], a = q.a!, at = q.at!;
  return { eye: put(mix(a, q.b ?? a, k)), to: put(mix(at, q.at2 ?? at, k)) };
}
/** The way down with the airliner, t s after its film began: how far the clouds have come up (0..1), white before the eyes, m over the ground (null: above the clouds), wheels out 0..1, m still to fly to the touch-down. */
export const DOWN = { clouds: 4, white: [13, 17.5, 21], ground: 17.5, from: 430, touch: 67, wheels: 44, v: 78 };
export function descent(t: number) {
  const D = DOWN, s = (x: number) => ease(Math.max(0, Math.min(1, x))), [w0, w1, w2] = D.white, left = D.touch - t, k = Math.max(0, left) / (D.touch - D.ground);
  return { sink: s((t - D.clouds) / (w1 - D.clouds)), white: t < w1 ? s((t - w0) / (w1 - w0 - 1)) : 1 - s((t - w1 - 0.6) / (w2 - w1)), alt: t < D.ground ? null : D.from * (0.82 * k + 0.18 * k * k) , wheels: s((t - D.wheels) / 5), far: left * D.v };
}
