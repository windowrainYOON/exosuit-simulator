// The story that joins the missions: chapters, one after the other, each on a map; Tessa, the suit's assistant, speaks in subtitles.
// Data and progress only, no page code (story.test.ts); storyui.ts shows it, race.ts has the missions.
import type { RaceMap } from './race';

export const TESSA = { name: '테사', title: 'TESSA' };
/** mission: one of COURSES. brief: on its board; go: at the start; at: once so many gates are behind; done: on the result; lost: after a failure. */
export interface Step { mission: string; brief: string; go: string; at?: Record<number, string>; done: string; lost?: string }
export interface Chapter { name: string; map: RaceMap; intro: string[]; steps: Step[]; end: string }
export const STORY: Chapter[] = [
  { name: '시험 비행', map: 'manhattan', intro: ['안녕하세요, 조종사님. 슈트 보조 인공지능 테사입니다.', '오늘은 뉴욕에서 시험 비행을 합니다.'], steps: [
    { mission: 'midtown', brief: '첫 시험입니다. 거리 사이를 한 바퀴 돌면서 슈트의 반응을 재겠습니다. 기록은 제가 할게요.', go: '계측을 시작합니다. 편하게 날아 보세요.', at: { 4: '타임스스퀘어예요. 전광판에 한눈팔지 마시고요.', 12: '좋아요. 5번가를 따라 공원으로 돌아갑니다.' }, done: '반응 속도가 예상보다 좋네요. 이제 더 높은 곳에서 해 볼까요?' },
    { mission: 'skyline', brief: '두 번째 시험은 고층 건물 사이입니다. 바람이 세니 여유 있게 도세요.', go: '고도 200미터부터 시작합니다.', at: { 11: '잠깐, 도시 관제망에 이상한 신호가 섞였어요. 우선 끝까지 날아 주세요.' }, done: '시험은 합격입니다. 그런데 아까 그 신호, 등록되지 않은 드론이었어요. 하나가 아니에요.' },
    { mission: 'alarm', brief: '정체불명의 드론이 도시 곳곳에 나타났습니다. 조종하는 사람도 보이지 않아요. 떨어뜨리고, 현장도 확인해 주세요.', go: '첫 번째 드론은 콜럼버스 서클 위입니다.', at: { 3: '계속 늘어나요. 누가 한꺼번에 보낸 것 같아요.', 6: '공원에 네 대. 마지막입니다.' }, done: '잔해에서 부품을 봤어요. 도시 안의 발신기를 따라 움직였더군요. 그 발신기부터 찾죠.' },
    { mission: 'square', brief: '오늘 밤 타임스스퀘어에서 새해 카운트다운이 열립니다. 드론이 또 올지 모르니 자정까지 광장에 머물러 주세요. 사람들도 좀 챙기고요.', go: '아직은 조용하네요. 편하게 계세요.', at: { 3: '사람 구경도 나쁘지 않네요. 저는 세는 쪽이지만요.' }, done: '새해 복 많이 받으세요, 조종사님. 그사이에 드론을 불러들이는 신호를 잡았습니다.' },
    { mission: 'trace', brief: '드론을 불러들인 발신기가 다섯 개 있습니다. 대략의 위치는 지도에 원으로 표시했어요. 가까이 가면 신호음이 빨라집니다.', go: '신호를 잡았어요. 소리를 따라가세요.', at: { 2: '발신기마다 같은 번호가 찍혀 있어요. 화물 번호 같은데요.', 4: '하나만 더 찾으면 주소를 풀 수 있어요.' }, done: '풀었습니다. 누군가 지금 이 신호를 거리에서 듣고 있어요. 들키지 않게 빠져나가죠.' },
    { mission: 'alley', brief: '감시 드론이 지붕 위를 훑고 있습니다. 빌딩 숲 아래로 낮게 날아 공원까지 가 주세요. 붉은 격자가 그들의 시야입니다.', go: '낮게, 조용히요.', at: { 8: '7번가예요. 공원이 보입니다.' }, done: '따돌렸어요. 그리고 화물 번호의 출발지를 찾았습니다. 서쪽 협곡의 화물 철도예요.' },
  ], end: '짐 챙기세요, 조종사님. 다음은 협곡입니다.' },
  { name: '화물 열차', map: 'canyon', intro: ['협곡에 도착했습니다. 공기가 맑네요. 저는 못 마시지만요.', '드론 부품이 화물 열차로 실려 나간다는 기록이 있어요.'], steps: [
    { mission: 'river', brief: '먼저 지형을 익히죠. 강을 따라 날다가 붉은 절벽 위로 올라갑니다. 그 위에서 철길이 다 보여요.', go: '강 수면에서 30미터를 유지하세요.', at: { 12: '이제 위로요. 절벽을 타고 올라가세요.' }, done: '철길이 잡혔어요. 그런데 골짜기 여기저기서 약한 구조 신호가 들립니다.' },
    { mission: 'creek', brief: '신호가 이 골짜기 쪽에서 가장 강해요. 고원에서 강까지 훑어 내려가 주세요. 길이 꽤 구불구불합니다.', go: '뛰어내리세요. 속도는 천천히 올려도 돼요.', at: { 15: '절반쯤 왔어요. 벽이 가까우니 조심하세요.' }, done: '드론이 떨어뜨린 장치들이에요. 협곡 곳곳에 흩어져 있습니다.' },
    { mission: 'distress', brief: '드론이 떨어뜨린 신호 장치 같습니다. 다섯 개를 모으면 어디로 부품을 나르는지 알 수 있을 거예요. 대략의 위치는 지도에 있습니다.', go: '가장 가까운 신호부터 안내할게요.', at: { 3: '운행 시간표예요. 열차가 곧 지나갑니다.' }, done: '열차에 탄 사람은 없어요. 그 열차에 추적 장치를 실어 보죠.' },
    { mission: 'deliver', brief: '역에 있는 상자 세 개에 추적 장치를 넣어 뒀어요. 달리는 열차에 몰래 실어 주세요.', go: '첫 상자부터 들어 올리세요.', at: { 2: '하나 실었어요. 다음 상자로요.' }, done: '신호가 잘 잡힙니다. 열차가 어디로 가는지 이제 보여요.', lost: '열차가 너무 멀어졌어요. 다시 해 보죠.' },
    { mission: 'bridges', brief: '열차가 지나갈 다리들을 먼저 확인해야 해요. 앞질러 가면서 다리 아홉 곳의 밑을 살펴봐 주세요.', go: '열차보다 먼저 가야 합니다.', at: { 5: '절반 넘었어요. 아직 앞서 있습니다.' }, done: '마지막 서쪽 다리가 끊어져 있어요. 그런데 드론들이 열차에 모이고 있습니다.', lost: '열차가 먼저 갔네요. 다시 해 보죠.' },
    { mission: 'escort', brief: '드론들이 증거가 실린 열차를 흩어 버리려고 합니다. 화물칸을 지켜 주세요.', go: '열차 위로 붙어서, 매달린 드론부터 떨어뜨리세요.', done: '화물은 무사해요. 앞쪽 절벽에서 연기가 납니다. 이번엔 선로를 노리네요.', lost: '화물칸을 너무 많이 잃었어요. 다시 해 보죠.' },
    { mission: 'rocks', brief: '절벽에서 바위가 떨어지고 있습니다. 열차가 닿기 전에 치워 주세요.', go: '열차보다 앞서 가서 바위를 노리세요.', done: '선로가 열렸습니다. 잠깐, 열차가 느려지지 않아요. 제동이 풀렸어요!', lost: '바위를 놓쳤어요. 다시 가 보죠.' },
    { mission: 'train', brief: '서쪽 다리가 끊어져 있습니다. 화물칸 네 곳에 제동을 걸고, 기관차 앞에서 밀어 세우세요. 그 슈트라면 가능합니다. 아마도요.', go: '전속력으로요!', at: { 1: '따라잡았어요. 표시된 칸 옆에서 속도를 맞추세요.', 5: '이제 맨 앞으로! 밀어요!' }, done: '멈췄어요. 심장이 있었다면 제 것도 멈췄을 거예요. 화물칸에서 골짜기 기지의 위치가 나왔습니다.', lost: '다리에 닿았어요. 다시 처음부터 잡아 보죠.' },
    { mission: 'patrol', brief: '우리가 열차를 세운 걸 알았나 봐요. 드론들이 골짜기를 뒤지고 있습니다. 길을 먼저 정리하죠.', go: '첫 무리는 강 위입니다.', at: { 5: '거의 다 왔어요. 고원에 한 번 내려 확인해 주세요.' }, done: '하늘이 비었습니다. 지금이 기지에 들어갈 때예요.' },
    { mission: 'low', brief: '기지는 옆 골짜기 안쪽입니다. 강을 따라 낮게 들어가세요. 붉은 격자를 넘으면 들킵니다.', go: '숨소리도 줄이세요. 농담이에요.', at: { 9: '이제 옆 골짜기로 꺾습니다.' }, done: '들키지 않고 들어왔어요. 기지 입구는 강 쪽 절벽에 있습니다. 불이 꺼져 있네요.' },
    { mission: 'cave', brief: '안에서 아무 신호도 잡히지 않습니다. 급히 떠난 것 같아요. 들어가서 남은 기록을 찾아 주세요. 천장이 낮으니 날지는 마시고요.', go: '조명을 켰습니다. 발밑 조심하세요.', at: { 1: '드론을 여기서 조립했네요. 반쯤 만들다 만 것도 있어요.', 3: '침대가 열여덟 개예요. 그런데 사람이 산 흔적은 오래됐습니다.', 5: '이제 관제실이요. 화면 하나가 아직 켜져 있어요.', 6: '다 받았어요. 나가죠. 저도 어두운 곳은 별로예요.' }, done: '기지는 버려진 지 오래였어요. 명령은 밖에서 왔습니다. 기록에 남은 주소는 하나, 오래전에 버려진 연구 도시예요.' },
  ], end: '지도에서 지워진 도시입니다. 가 보죠, 조종사님.' },
  { name: '버려진 도시', map: 'ruins', intro: ['여기가 그 도시입니다. 몇십 년째 아무도 살지 않아요.', '그런데 전기가 흐르는 곳이 있어요.'], steps: [
    { mission: 'town', brief: '한 바퀴 돌면서 도시를 훑어보죠. 산 위의 전파망원경까지 올라갑니다. 그동안 저는 신호를 듣겠습니다.', go: '큰길을 따라 내려갑니다.', at: { 15: '산 위 시설이에요. 안테나가 아직 움직입니다.', 24: '들었어요. 도시 안에서 다섯 군데가 켜져 있어요.' }, done: '누군가 이 도시를 중계소로 쓰고 있습니다. 켜진 곳을 하나씩 조사해 주세요.' },
    { mission: 'signs', brief: '다섯 곳을 조사해야 합니다. 대략의 위치는 지도에 원으로 표시했어요. 주변에 눈에 띄는 물건이 있을 거예요.', go: '가까운 곳부터 갑니다.', at: { 2: '조종 기록이에요. 드론은 여기서 명령을 받아 되풀이할 뿐이었어요.', 4: '명령이 온 방향이 이상해요. 땅이 아니라 위쪽입니다.' }, done: '자료가 모였어요. 그런데 조사하는 걸 들켰습니다. 드론이 깨어나요.' },
    { mission: 'nest', brief: '도시에 숨어 있던 드론이 모두 떠올랐습니다. 놀이공원 쪽부터 정리하죠.', go: '대관람차 옆에 두 대!', at: { 4: '경기장 위에 세 대 더 있어요.', 6: '마지막은 원자로 위입니다. 조심하세요.' }, done: '조용해졌습니다. 이제 연구소 안의 주 단말기에 접근할 수 있어요.' },
    { mission: 'fence', brief: '연구소의 감시 장치는 아직 살아 있습니다. 강을 따라 낮게 돌아 뒤편으로 들어가 주세요.', go: '강 위로 낮게요.', at: { 7: '연구소 쪽으로 꺾습니다. 거의 다 왔어요.' }, done: '찾았습니다. 명령은 하늘에서 왔어요. 응답 없이 날고 있는 여객기 한 대. 그게 본부입니다.' },
  ], end: '구름 위로 올라가야 해요. 슈트를 손봐 둘게요.' },
  { name: '구름 위의 본부', map: 'sky', intro: ['고도 만 미터입니다. 저 여객기, 응답이 없어요. 승객을 태운 채 자동 프로그램이 조종하고 있습니다.', '여객기와 같은 속도로 붙어 날고 있어요.'], steps: [
    { mission: 'skyring', brief: '먼저 가까이 붙는 연습부터 하죠. 제가 바람에 고리를 띄워 보낼게요. 앞만 보고, 다가오는 고리로 자리를 옮기세요.', go: '첫 고리가 옵니다. 서두르지 않아도 돼요.', at: { 5: '이제 등판 위를 넘어갑니다.', 11: '여객기 밑이에요. 거의 한 몸처럼 나네요.' }, done: '좋아요. 이제 겉을 자세히 보죠. 신호가 어디서 나오는지 찾아야 해요.' },
    { mission: 'skycheck', brief: '기수부터 꼬리까지 여섯 곳을 살펴봐 주세요. 힘을 빼면 저절로 뒤로 흘러갑니다.', go: '기수 위부터요.', at: { 1: '조종석 문이 잠겼어요. 조종간이 저절로 움직입니다.', 5: '마지막은 꼬리 꼭대기예요. 안테나가 있을 거예요.' }, done: '찾았어요. 꼬리의 안테나가 명령을 보내고 있습니다. 어, 객실 문이 열리는데요?' },
    { mission: 'skydrop', brief: '프로그램이 객실 문을 열었어요! 승객들이 휩쓸려 나옵니다. 꼬리 뒤에서 한 명씩 붙잡으세요.', go: '첫 번째 승객이 보여요! 길목으로 가세요!', at: { 1: '잡았어요! 다음 분은 앞사람 손을 꼭 잡으라고 할게요.' }, done: '모두 무사합니다! 기록도 읽었어요. 오래전에 끝난 실험의 프로그램이 혼자 명령을 되풀이하고 있네요.' },
    { mission: 'skyace', brief: '우리를 알아챘습니다. 제트 드론이 떴어요. 앞으로 달아날 테니 뒤를 쫓으세요.', go: '두 대가 먼저 옵니다.', at: { 2: '마지막 세 대예요.' }, done: '전부 떨어뜨렸어요. 그런데 프로그램이 마지막 명령을 내렸습니다. 여객기째로 없애라고요.' },
    { mission: 'skyguard', brief: '남은 드론이 모두 앞쪽에서 날아듭니다. 여기서 떨어지면 아래 도시가 위험해요. 끝까지 지켜 주세요.', go: '옵니다. 제가 가장 가까운 쪽을 표시할게요.', at: { 3: '마지막 무리예요!' }, done: '막았습니다. 이제 프로그램을 끌 차례예요. 직접 연결해야 합니다.', lost: '여객기가 못 버텼어요. 다시 해 봐요.' },
    { mission: 'skydeck', brief: '등판과 날개 네 곳에 매달려 주세요. 손이 닿을 때마다 제가 하나씩 꺼 나가겠습니다. 마지막은 꼬리 바로 앞이에요.', go: '앞 등판부터요. 낮게 들어가 힘을 빼면 붙습니다.', at: { 3: '하나 남았어요. 꼬리 앞입니다.' }, done: '꺼졌습니다. 여객기는 제가 가까운 공항으로 데려갈게요. 드론도, 열차도, 도시도 이제 조용하네요.' },
  ], end: '시험 비행 결과는 합격입니다, 조종사님. 돌아가면 충전 좀 시켜 주세요.' },
];
/** All steps in order. */
export const STEPS = STORY.flatMap((c, k) => c.steps.map((s, i) => ({ ...s, chapter: k, i, of: c.steps.length })));
export type At = (typeof STEPS)[number];
/** Before 2027-01-02 the number of steps done was stored; these were the steps then. Now the next one's name is, or 'end'. */
const OLD = ['midtown', 'skyline', 'alarm', 'trace', 'alley', 'river', 'distress', 'escort', 'rocks', 'train', 'patrol', 'low', 'town', 'signs', 'nest', 'fence', 'skyring', 'skycheck', 'skydrop', 'skyace', 'skyguard', 'skydeck'];
export const writeStory = (n: number) => STEPS[n]?.mission ?? 'end';
/** Steps done; null: not begun. */
export const readStory = (raw: string | null): number | null => { if (raw === 'end') return STEPS.length; const i = STEPS.findIndex((s) => s.mission === raw); if (i >= 0) return i; const n = raw === null || raw === '' ? NaN : Number(raw); if (!Number.isInteger(n) || n < 0) return null; const k = STEPS.findIndex((s) => s.mission === OLD[n]); return k < 0 ? STEPS.length : k; };
export const stepAt = (n: number | null): At | null => (n === null ? null : STEPS[n] ?? null);
/** s that a line stays: long enough to be read while flying. */
export const readTime = (t: string) => Math.min(8, 1.8 + t.length * 0.085);
