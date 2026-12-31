// The story that joins the missions: chapters, one after the other, each on a map; Tessa, the suit's assistant, speaks in subtitles.
// Data and progress only, no page code (story.test.ts); storyui.ts shows it, race.ts has the missions.
import type { RaceMap } from './race';

export const TESSA = { name: '테사', title: 'TESSA' };
/** mission: one of COURSES. brief: on its board; go: at the start; at: once so many gates are behind; done: on the result; lost: after a failure. */
export interface Step { mission: string; brief: string; go: string; at?: Record<number, string>; done: string; lost?: string }
export interface Chapter { name: string; map: RaceMap | 'sky'; intro: string[]; steps: Step[]; end: string }
export const STORY: Chapter[] = [
  { name: '시험 비행', map: 'manhattan', intro: ['안녕하세요, 조종사님. 슈트 보조 인공지능 테사입니다.', '오늘은 뉴욕에서 시험 비행을 합니다. 첫 지점을 지도에 표시했어요.'], steps: [
    { mission: 'midtown', brief: '첫 시험입니다. 거리 사이를 한 바퀴 돌면서 슈트의 반응을 재겠습니다. 기록은 제가 할게요.', go: '계측을 시작합니다. 편하게 날아 보세요.', at: { 4: '타임스스퀘어예요. 전광판에 한눈팔지 마시고요.', 12: '좋아요. 5번가를 따라 공원으로 돌아갑니다.' }, done: '반응 속도가 예상보다 좋네요. 이제 더 높은 곳에서 해 볼까요?' },
    { mission: 'skyline', brief: '두 번째 시험은 고층 건물 사이입니다. 바람이 세니 여유 있게 도세요.', go: '고도 200미터부터 시작합니다.', at: { 11: '잠깐, 도시 관제망에 이상한 신호가 섞였어요. 우선 끝까지 날아 주세요.' }, done: '시험은 합격입니다. 그런데 아까 그 신호, 등록되지 않은 드론이었어요. 하나가 아니에요.' },
    { mission: 'alarm', brief: '정체불명의 드론이 도시 곳곳에 나타났습니다. 조종하는 사람도 보이지 않아요. 떨어뜨리고, 현장도 확인해 주세요.', go: '첫 번째 드론은 콜럼버스 서클 위입니다.', at: { 3: '계속 늘어나요. 누가 한꺼번에 보낸 것 같아요.', 6: '공원에 네 대. 마지막입니다.' }, done: '잔해에서 부품을 봤어요. 도시 안의 발신기를 따라 움직였더군요. 그 발신기부터 찾죠.' },
    { mission: 'trace', brief: '드론을 불러들인 발신기가 다섯 개 있습니다. 대략의 위치는 지도에 원으로 표시했어요. 가까이 가면 신호음이 빨라집니다.', go: '신호를 잡았어요. 소리를 따라가세요.', at: { 2: '발신기마다 같은 번호가 찍혀 있어요. 화물 번호 같은데요.', 4: '하나만 더 찾으면 주소를 풀 수 있어요.' }, done: '풀었습니다. 누군가 지금 이 신호를 거리에서 듣고 있어요. 들키지 않게 빠져나가죠.' },
    { mission: 'alley', brief: '감시 드론이 지붕 위를 훑고 있습니다. 빌딩 숲 아래로 낮게 날아 공원까지 가 주세요. 붉은 격자가 그들의 시야입니다.', go: '낮게, 조용히요.', at: { 8: '7번가예요. 공원이 보입니다.' }, done: '따돌렸어요. 그리고 화물 번호의 출발지를 찾았습니다. 서쪽 협곡의 화물 철도예요.' },
  ], end: '짐 챙기세요, 조종사님. 다음은 협곡입니다.' },
  { name: '화물 열차', map: 'canyon', intro: ['협곡에 도착했습니다. 공기가 맑네요. 저는 못 마시지만요.', '드론 부품이 화물 열차로 실려 나간다는 기록이 있어요. 지도에 다음 지점을 표시했습니다.'], steps: [
    { mission: 'river', brief: '먼저 지형을 익히죠. 강을 따라 날다가 붉은 절벽 위로 올라갑니다. 그 위에서 철길이 다 보여요.', go: '강 수면에서 30미터를 유지하세요.', at: { 12: '이제 위로요. 절벽을 타고 올라가세요.' }, done: '철길이 잡혔어요. 그런데 골짜기 여기저기서 약한 구조 신호가 들립니다.' },
    { mission: 'distress', brief: '드론이 떨어뜨린 신호 장치 같습니다. 다섯 개를 모으면 어디로 부품을 나르는지 알 수 있을 거예요. 대략의 위치는 지도에 있습니다.', go: '가장 가까운 신호부터 안내할게요.', at: { 3: '운행 시간표예요. 열차가 곧 지나갑니다.' }, done: '열차에 탄 사람은 없어요. 그런데 드론들이 그 열차에 모이더니, 제동이 풀렸어요!' },
    { mission: 'train', brief: '서쪽 다리가 끊어져 있습니다. 화물칸 네 곳에 제동을 걸고, 기관차 앞에서 밀어 세우세요. 그 슈트라면 가능합니다. 아마도요.', go: '전속력으로요!', at: { 1: '따라잡았어요. 표시된 칸 옆에서 속도를 맞추세요.', 5: '이제 맨 앞으로! 밀어요!' }, done: '멈췄어요. 심장이 있었다면 제 것도 멈췄을 거예요. 화물칸에서 골짜기 기지의 위치가 나왔습니다.', lost: '다리에 닿았어요. 다시 처음부터 잡아 보죠.' },
    { mission: 'patrol', brief: '우리가 열차를 세운 걸 알았나 봐요. 드론들이 골짜기를 뒤지고 있습니다. 길을 먼저 정리하죠.', go: '첫 무리는 강 위입니다.', at: { 5: '거의 다 왔어요. 고원에 한 번 내려 확인해 주세요.' }, done: '하늘이 비었습니다. 지금이 기지에 들어갈 때예요.' },
    { mission: 'low', brief: '기지는 옆 골짜기 안쪽입니다. 강을 따라 낮게 들어가세요. 붉은 격자를 넘으면 들킵니다.', go: '숨소리도 줄이세요. 농담이에요.', at: { 9: '이제 옆 골짜기로 꺾습니다.' }, done: '기지는 비어 있었어요. 남은 기록에는 주소가 하나뿐입니다. 오래전에 버려진 연구 도시예요.' },
  ], end: '지도에서 지워진 도시입니다. 가 보죠, 조종사님.' },
  { name: '버려진 도시', map: 'ruins', intro: ['여기가 그 도시입니다. 몇십 년째 아무도 살지 않아요.', '그런데 전기가 흐르는 곳이 있어요. 지도에 첫 지점을 표시했습니다.'], steps: [
    { mission: 'town', brief: '한 바퀴 돌면서 도시를 훑어보죠. 산 위의 전파망원경까지 올라갑니다. 그동안 저는 신호를 듣겠습니다.', go: '큰길을 따라 내려갑니다.', at: { 15: '산 위 시설이에요. 안테나가 아직 움직입니다.', 24: '들었어요. 도시 안에서 다섯 군데가 켜져 있어요.' }, done: '누군가 이 도시를 중계소로 쓰고 있습니다. 켜진 곳을 하나씩 조사해 주세요.' },
    { mission: 'signs', brief: '다섯 곳을 조사해야 합니다. 대략의 위치는 지도에 원으로 표시했어요. 주변에 눈에 띄는 물건이 있을 거예요.', go: '가까운 곳부터 갑니다.', at: { 2: '조종 기록이에요. 드론은 여기서 명령을 받아 되풀이할 뿐이었어요.', 4: '명령이 온 방향이 이상해요. 땅이 아니라 위쪽입니다.' }, done: '자료가 모였어요. 그런데 조사하는 걸 들켰습니다. 드론이 깨어나요.' },
    { mission: 'nest', brief: '도시에 숨어 있던 드론이 모두 떠올랐습니다. 놀이공원 쪽부터 정리하죠.', go: '대관람차 옆에 두 대!', at: { 4: '경기장 위에 세 대 더 있어요.', 6: '마지막은 원자로 위입니다. 조심하세요.' }, done: '조용해졌습니다. 이제 연구소 안의 주 단말기에 접근할 수 있어요.' },
    { mission: 'fence', brief: '연구소의 감시 장치는 아직 살아 있습니다. 강을 따라 낮게 돌아 뒤편으로 들어가 주세요.', go: '강 위로 낮게요.', at: { 7: '연구소 쪽으로 꺾습니다. 거의 다 왔어요.' }, done: '찾았습니다. 명령은 하늘에서 왔어요. 사람 없이 며칠째 날고 있는 여객기 한 대. 그게 본부입니다.' },
  ], end: '구름 위로 올라가야 해요. 슈트를 손봐 둘게요.' },
  { name: '구름 위의 본부', map: 'sky', intro: [], steps: [], end: '' },
];
/** All steps in order. */
export const STEPS = STORY.flatMap((c, k) => c.steps.map((s, i) => ({ ...s, chapter: k, i, of: c.steps.length })));
export type At = (typeof STEPS)[number];
/** Steps done; null: not begun. */
export const readStory = (raw: string | null): number | null => { const n = raw === null || raw === '' ? NaN : Number(raw); return Number.isInteger(n) && n >= 0 ? Math.min(n, STEPS.length) : null; };
export const stepAt = (n: number | null): At | null => (n === null ? null : STEPS[n] ?? null);
/** s that a line stays: long enough to be read while flying. */
export const readTime = (t: string) => Math.min(8, 1.8 + t.length * 0.085);
