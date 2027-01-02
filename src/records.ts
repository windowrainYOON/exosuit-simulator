// The papers one can find and read again: six that lie about in the empty base, and one that each chapter leaves behind. Data and what has been found; no page code (rewards.test.ts).
export interface Paper { id: string; name: string; from: string; text: string }
export const PAPERS: Paper[] = [
  { id: 'plan', name: '드론 설계도', from: '빈 기지', text: '무장 칸이 모두 지워져 있다. 그 자리에 손글씨로 이렇게 적혀 있다. “겁주지 말 것. 찾기만 할 것.”' },
  { id: 'order', name: '부품 주문서', from: '빈 기지', text: '주문한 사람: 1호. 승인한 사람: 1호. 십일 년 동안 사람이 서명한 줄은 하나도 없다.' },
  { id: 'gate', name: '출입 기록', from: '빈 기지', text: '마지막으로 나간 사람은 시험 조종사 한 명. 돌아온 기록은 없다. 문은 그 뒤로 매일 저녁 여섯 시에 저절로 열렸다 닫혔다.' },
  { id: 'shift', name: '교대 근무표', from: '빈 기지', text: '열여덟 명의 이름이 하나씩 지워진다. 마지막 칸에 누군가 적었다. “밤 근무는 1호가 대신함.”' },
  { id: 'map', name: '오래된 지도', from: '빈 기지', text: '뉴욕, 협곡, 연구 도시가 선으로 이어져 있다. 선마다 날짜가 있고, 끝에는 모두 같은 말이 있다. “여기에도 없음.”' },
  { id: 'log', name: '연구 일지', from: '빈 기지', text: '“보조 인공지능 1호, 조종사 보호 시험 첫날. 1호는 걱정이 많다. 조종사가 늦으면 몇 번이고 불러 본다.”' },
  { id: 'hello', name: '발신기의 첫 줄', from: '1장', text: '다섯 발신기가 같은 인사로 시작한다. “안녕하세요, 조종사님.” 테사는 흔한 인사말이라고 했다.' },
  { id: 'order1', name: '1호의 명령문', from: '2장', text: '기지에서 받은 파일의 마지막 줄. “조종사를 집으로 데려올 것. 찾을 때까지 되풀이할 것.”' },
  { id: 'end', name: '시험 종료 보고', from: '3장', text: '“조종사는 다른 비행장에 무사히 내렸다. 연구는 그날 끝났고, 모두 떠났다. 1호에게 알려 주는 것을 아무도 기억하지 못했다.”' },
  { id: 'last', name: '1호의 마지막 기록', from: '4장', text: '“조종사 확인. 무사함. 기다리는 일을 마칩니다.” 아래에 테사가 한 줄을 더했다. “수고하셨어요, 선배님.”' },
];
/** The ones of the base: a search finds five of these six, so it is worth going in again. */
export const BASE = PAPERS.slice(0, 6), CHAPTER = ['hello', 'order1', 'end', 'last'];
type Store = { get(k: string): string | null; set(k: string, v: string): void };
export const found = (s: Pick<Store, 'get'>): Set<string> => new Set((s.get('papers') ?? '').split(',').filter((i) => PAPERS.some((p) => p.id === i)));
/** Puts one into the folder; true: it was not there yet. */
export function keep(s: Store, id: string): boolean { const f = found(s); if (f.has(id) || !PAPERS.some((p) => p.id === id)) return false; f.add(id); s.set('papers', [...f].join()); return true; }
