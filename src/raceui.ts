// Time attack on the screen: the list of the missions of all maps, the board (medals, best time, result), the count, the clock with the gap to the best run, two buttons.
import { type Input, type Suit, ZERO_INPUT } from './flight';
import type { Gate, Mission, Start } from './missions';
import { traffic } from './canyon/train';
import { put } from './ruins/sites';
import { STORY, STEPS } from './story';
import { RULE } from './rules';
import { GUST } from './twists';
import { type Scene, sceneOf } from './scenes';
import { FIRST_PC, PRACTICE } from './firstflight';
import { RESCUE } from './sky/jobs';
import { bestKey, type Level, LEVELS, LEVEL_NAMES, level, levelled } from './level';
import { type Story, tessaBox } from './storyui';
import { ghostKey, haunted, Tape } from './ghost';
import { CHAPTER, found, keep, PAPERS } from './records';
import { gained, has, isClean, KINDS, lacks, nextFlame, putOn, type Slot, SLOT_NAMES, type Tally, tally, TITLES, wear, WINGS, wingsOf } from './rewards';
import { type Best, CHASE, clock, type Course, courseOf, COURSES, delta, medal, MEDALS, readBest, Run, words } from './race';

export type RaceHooks = {
  suit: Suit; stage: (m: Mission, st: Start) => void; paused: () => boolean; pause: (v: boolean) => void; say: (t: string) => void;
  begin: (c: Course) => void; end: () => void; // the targets and the tutorial go / come back
  call: (g: Gate) => void; // an alarm: its drones appear
  checked: () => boolean; // the suit check has been shown in this visit (asked once before each showing: the answer no counts as shown)
  story: Story; map: string; level: (l: Level) => void; settings: () => void; lessons: () => void; free: () => void; fly: (map: string) => void; go: (c: Course) => void; // the map being flown; a mission of another one: there
  /** plays a film, then goes on; null: breaks it off */ film: (s: Scene | null, then?: () => void) => void; filming: () => boolean; practice: (ids: string[], back: Course) => void;
  keys: () => boolean; dress: () => void; // flown with mouse and keys; what he wears has changed
  tone: (f: number, long?: boolean) => void; buzz: () => void; store: { get(k: string): string | null; set(k: string, v: string): void };
};
/** Missions that are flown with the weapons. */
export const armed = (c: Course) => c.kind === 'alarm' || c.kind === 'guard' || c.kind === 'chase' || c.kind === 'escort' || c.kind === 'rocks';
const HOLD = 3.2; // s of counting
const UNIT: Record<string, string> = { skycheck: '점검', skyace: '무리', skyguard: '무리', skydeck: '지점' };
const PLACES: [Course['map'], string, string][] = [['manhattan', '뉴욕', '빌딩 숲과 센트럴파크'], ['canyon', '협곡', '강과 붉은 절벽, 화물 열차'], ['ruins', '폐허 도시', '버려진 도시와 연구소'], ['sky', '고고도', '구름 위 여객기 옆']];
const E = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; to.append(e); return e; };

/** The same advice for mouse and keys. */
const PC_TIPS: Record<string, string> = {
  skyring: '가만히 있어도 고리가 다가옵니다. W로 여객기 앞쪽에 나가 버티면 고리가 더 빨리 와서 기록이 좋아집니다.', skycheck: '지나쳤으면 W로 앞으로 조금 나갔다가 다시 손을 떼세요.', skydeck: '등판이나 날개 위로 낮게 들어가 손을 떼면 저절로 내려앉아 붙잡습니다. 떨어질 때는 Space를 누르세요.',
  train: '표시된 칸 옆에서 속도를 맞추고 버티세요. 네 칸을 모두 걸고 기관차 앞으로 가면 저절로 붙습니다. 그때 W를 누르면 더 세게 밉니다.',
};
export class RaceUI {
  /** His way now, and the one of his best run (ghostview.ts). */ private tape = new Tape(); ghost: Tape | null = null; private before: Tally | null = null; private slips = 0; private rooms = new Set<string>();
  open = false; run: Run | null = null; private c: Course = COURSES[0]; private wait = 0; private tick0 = 9; private gapT = 0; private endT = 0; private best: Best | null = null; private was = false; private beep = 0;
  readonly board = document.createElement('div'); private bar = document.createElement('div'); private big = document.createElement('div'); private n: HTMLElement; private t: HTMLElement; private g: HTMLElement;
  constructor(private h: RaceHooks) {
    this.board.id = 'rcb'; this.board.hidden = true; this.board.setAttribute('role', 'dialog'); this.board.setAttribute('aria-label', '미션');
    this.bar.id = 'rc'; this.bar.hidden = true; this.big.id = 'rcn'; this.big.hidden = true; this.big.setAttribute('aria-hidden', 'true'); document.body.append(this.bar, this.big, this.board);
    const again = E(this.bar, 'button', '', '다시'), m = E(this.bar, 'div', 'm'); this.t = E(m, 'b', 't', '0:00.00'); this.n = E(m, 'span', 'n'); this.g = E(m, 'span', 'g'); this.g.setAttribute('role', 'status'); const out = E(this.bar, 'button', '', '그만');
    again.type = out.type = 'button'; again.addEventListener('click', () => this.start()); out.addEventListener('click', () => { this.stop(); this.campaign(); });
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') this.show(false); });
  }
  /** In a run: the count, the flight or the last seconds after it. */
  get on() { return !!this.run; }
  hit(i: number) { const r = this.run; if (r && !r.done) { if (r.job) r.job.hit(i); else r.track.l.kills++; } }
  /** A low run: the height not to pass, and how far he is found out. */
  get lid() { const r = this.run, y = r && !r.done ? r.lid : null; return y === null ? null : { y, seen: r!.seen }; }
  /** A search without marks of its own: the place is shown once he is near. */
  private get nearby() { const r = this.run!, g = r.c.m.course![r.gate], p = this.h.suit.pos; return !!r.c.pool && !!g && Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z) < (r.c.gust && r.clear > 0.5 ? GUST.far : 130); }
  get way() { return this.run && !this.run.done && (this.run.c.kind !== 'search' || this.nearby) && (this.run.job?.shown ?? true) && !this.run.pushing && !this.run.failed ? { gates: this.run.list, at: this.run.gate } : null; }

  /** The first window: three buttons, the suit beside them. Nothing flies until one of them leads into a flight. */
  atHome = false; /** The last flight home is being flown (ending.ts). */ ending = false; private view: 'home' | 'campaign' | 'free' | 'board' | 'rewards' = 'board';
  home() {
    if (this.run) this.stop(); this.atHome = true; this.h.story.hush(); const card = this.sheet('', 'home'); card.querySelector('h2')!.remove(); const h = E(card, 'h1', '', '엑소슈트'); const w = wear(this.h.store); E(h, 'small', '', w.title === 'test' ? '비행 시뮬레이터' : TITLES.find((q) => q.id === w.title)!.name);
    const go = this.button(card, 'go', '캠페인', () => this.campaign()); this.button(card, '', '자유 비행', () => this.free()); this.button(card, '', '설정', () => this.h.settings()); go.focus({ preventScroll: true });
  }
  private button(to: HTMLElement, cls: string, text: string, f: () => void) { const e = E(to, 'button', cls, text); e.type = 'button'; e.addEventListener('click', f); return e; }
  /** Title with the way back beside it. */
  private head(card: HTMLElement) { const t = card.querySelector('h2')!, d = document.createElement('div'); d.className = 'head'; t.before(d); const b = this.button(d, 'back', '', () => this.back()); b.setAttribute('aria-label', '뒤로'); b.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'; d.append(t); return d; }
  /** One window back; from the last one into the flight, if there is one. */
  back() { if (this.view === 'board' || this.view === 'rewards') this.campaign(); else if (!this.atHome) this.close(); else if (this.view !== 'home') this.home(); }
  /** Into a flight: no window any more. */
  private leave() { this.atHome = false; this.was = false; this.close(); }
  /** Free flight: where. */
  free() {
    const card = this.sheet('자유 비행', 'free'); this.head(card); const box = E(card, 'div', 'set'); let first: HTMLElement | null = null;
    for (const [map, name, about] of PLACES) { const e = this.button(box, 'place', '', () => { if (map === this.h.map) { this.leave(); this.h.free(); } else this.h.fly(map); }); E(e, 'b', '', name); E(e, 'span', '', about); first ??= e; }
    first!.focus({ preventScroll: true });
  }
  /** Has this step been reached: done, the next one, or flown before (on any level)? */
  private opened(i: number) { const n = this.h.story.n ?? 0; return i <= n || LEVELS.some((l) => this.h.store.get(bestKey(STEPS[i].mission, l))); }
  /** The campaign: every mission in its order, chapter by chapter; what comes later is locked. The level of difficulty is chosen here. */
  campaign(told: string[] = []) {
    const card = this.sheet('캠페인', 'campaign'), head = this.head(card), t = this.h.story, n = t.n ?? 0;
    { const t = tally(this.h.store), b = this.button(head, 'prize', '', () => this.rewards()); E(b, 'b', '', '보상'); E(b, 'span', '', `날개 ${t.wings}/${WINGS}`); }
    const seg = E(head, 'div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', '난이도'); for (const l of LEVELS) { const b = this.button(seg, '', LEVEL_NAMES[l], () => { this.h.level(l); this.campaign(); [...this.board.querySelectorAll<HTMLElement>('.seg button')][LEVELS.indexOf(l)]?.focus({ preventScroll: true }); }); b.setAttribute('aria-pressed', String(level() === l)); }
    if (told.length) tessaBox(card, told.join(' '));
    const next = STEPS[n], go = next ? this.button(card, 'go wide', `${n ? '이어서 하기' : '시작하기'}: ${n + 1}. ${courseOf(next.mission)!.name}`, () => this.pick(next.mission)) : null; if (!next) E(card, 'p', 'about', '캠페인을 모두 마쳤습니다. 어느 미션이든 다시 할 수 있습니다.');
    { const box = E(card, 'div', 'set'); E(box, 'h3', '', '준비'); const e = this.button(box, 'pick', '', () => { this.leave(); this.h.lessons(); }); E(e, 'i', ''); E(e, 'b', '', '조종 연습'); E(e, 'span', '', '손 움직임을 하나씩 배웁니다'); }
    STORY.forEach((c, k) => {
      const box = E(card, 'div', 'set'); E(box, 'h3', '', `${k + 1}장 · ${c.name}`);
      STEPS.forEach((s, i) => {
        if (s.chapter !== k) return; const q = levelled(courseOf(s.mission)!), open = this.opened(i), best = readBest(this.h.store.get(bestKey(q.id)), q), md = best && medal(q, best.t), e = this.button(box, 'pick', '', () => this.pick(q.id)); e.disabled = !open; if (md !== null) e.classList.add(`m${md}`, 'got'); if (i === n) e.classList.add('next'); if (!open) e.classList.add('shut');
        E(e, 'i', ''); E(e, 'b', '', `${i + 1}. ${q.name}`); E(e, 'span', '', !open ? '잠김' : best ? `${md === null ? '' : `${MEDALS[md]} · `}${clock(best.t)}` : i === n ? '다음 미션' : i < n ? '이 난이도 기록 없음' : '기록 없음'); if (isClean(this.h.store, s.mission)) e.querySelector('span')!.append(' · 무결점');
      });
    });
    (go ?? card.querySelector<HTMLElement>('.pick'))?.focus({ preventScroll: true }); if (this.view === 'campaign' && n > 0) card.querySelector('.next')?.scrollIntoView({ block: 'center' }); if (go) { /* the button on top stays what one sees first */ this.board.scrollTop = 0; }
  }
  /** What he has earned: flames, the light in the joints, a title; and the papers he found, to be read again. */
  rewards() {
    const s = this.h.store, t = tally(s), card = this.sheet('보상', 'rewards'); this.head(card); const on = wear(s);
    E(card, 'p', 'about', `날개 ${t.wings}/${WINGS} · 무결점 ${t.clean}/${STEPS.length} · 기지 기록 ${t.papers}/6. 메달마다 날개를 얻습니다. 금 3개, 은 2개, 동 1개이고, 어느 난이도에서 따도 같습니다.`);
    let first: HTMLElement | null = null;
    for (const k of Object.keys(KINDS) as Slot[]) {
      const box = E(card, 'div', 'set'); E(box, 'h3', '', SLOT_NAMES[k]);
      for (const g of KINDS[k]) { const mine = has(t, g), c = (g as { b?: number[]; light?: number[] }).b ?? (g as { light?: number[] }).light, b = this.button(box, `gift${on[k] === g.id ? ' on' : ''}${mine ? '' : ' shut'}`, '', () => { if (!putOn(s, k, g.id)) return; const at = this.board.scrollTop; this.h.dress(); this.rewards(); this.board.scrollTop = at; this.board.querySelectorAll<HTMLElement>('.gift.on')[(Object.keys(KINDS) as Slot[]).indexOf(k)]?.focus({ preventScroll: true }); }); b.disabled = !mine; b.setAttribute('aria-pressed', String(on[k] === g.id)); if (c) { const i = E(b, 'i', ''); i.style.background = `rgb(${c.map((v) => Math.round(v * 255))})`; } E(b, 'b', '', g.name); E(b, 'span', '', mine ? (on[k] === g.id ? '사용 중' : '고르기') : lacks(t, g)); first ??= b; }
    }
    const f = found(s), box = E(card, 'div', 'set'); E(box, 'h3', '', `찾은 기록 ${f.size}/${PAPERS.length}`);
    for (const p of PAPERS) { const d = E(box, 'div', `paper${f.has(p.id) ? '' : ' shut'}`); E(d, 'b', '', f.has(p.id) ? p.name : '아직 찾지 못한 기록'); E(d, 'span', '', p.from); if (f.has(p.id)) E(d, 'p', '', p.text); }
    first?.focus({ preventScroll: true });
  }
  private pick(id: string) { const c = courseOf(id)!; if (this.h.story.n === null) this.h.story.begin(); this.h.story.goal = null; if (c.map === this.h.map) this.show(true, null, c); else this.h.go(c); }
  list(v = true) { if (v) this.campaign(); else this.close(); }
  /** Opens a mission by its name (after a change of map). */
  openId(id: string | null) { this.atHome = true; const c = courseOf(id); if (c && c.map === this.h.map) this.show(true, null, c); }
  private sheet(title: string, view: typeof this.view = 'board') {
    this.view = view; this.board.className = view; document.body.classList.toggle('home', this.atHome);
    if (!this.open) { this.open = true; this.was = this.h.paused(); } this.board.hidden = false; this.h.pause(true); this.board.textContent = ''; this.board.scrollTop = 0;
    const card = E(this.board, 'div', 'card'); E(card, 'h2', '', title); return card;
  }
  private close() { if (!this.open) return; if (this.atHome) { this.back(); return; } document.body.classList.remove('home'); this.open = false; this.board.hidden = true; this.h.pause(this.was); }
  /** The board: what the mission is, or how it went. */
  show(v: boolean, done: Run | null = null, of: Course = this.c) {
    if (!v) { this.close(); return; }
    const c = (this.c = done?.c ?? levelled(of)), old = this.best = readBest(this.h.store.get(bestKey(c.id)), c), card = this.sheet(c.name), won = done && !done.failed ? medal(c, done.t) : null, rec = !!done && !done.failed && (!old || done.t < old.t); if (done) this.was = false; const tale = this.h.story, mine = tale.now(c), told = !mine ? [] : done?.failed ? [tale.step!.lost ?? '다시 해 보죠.'] : done ? this.goOn() : tale.step!.i === 0 ? [...STORY[tale.step!.chapter].intro, tale.step!.brief] : [tale.step!.brief]; tale.hush(); tale.seen();
    { const d = this.head(card); E(d, 'span', 'lv', LEVEL_NAMES[level()]); } if (told.length) tessaBox(card, told.join(' '));
    if (done?.failed) { E(card, 'div', 'time', '실패'); E(card, 'p', 'note', done.job ? done.job.why : `열차가 끊어진 다리에 닿았습니다. 제동을 건 칸 ${Math.max(0, done.gate - 1)}/4`); } else if (done) {
      E(card, 'div', `time${won === null ? '' : ` m${won}`}`, clock(done.t));
      E(card, 'p', 'note', [won === null ? '메달 없음' : `${MEDALS[won!]}메달`, rec ? (old ? `새 기록 ${delta(done.t - old.t)}초` : '첫 기록') : `최고 기록과 ${delta(done.t - old!.t)}초`, done.missed ? `놓친 고리 ${done.missed}개 (+${done.missed * RULE.penalty}초)` : '', done.caught ? `들킴 ${done.caught}번` : '', c.kind === 'train' ? `남은 거리 ${(done.left / 1000).toFixed(1)} km` : '', done.job?.result ?? '', done.under ? `다리 밑 통과 ${done.under}번 (−${done.under * CHASE.under}초)` : '', done.crashes ? `충돌 ${done.crashes}번` : ''].filter(Boolean).join(' · '));
      if (rec) this.best = { t: done.t, at: done.at.slice() }, this.h.store.set(bestKey(c.id), JSON.stringify(this.best));
    } else E(card, 'p', 'about', `${words(c.about)} ${c.rule !== undefined ? words(c.rule) : c.kind === 'train' ? `다리의 트러스 밑으로 빠져나가면 ${CHASE.under}초를 돌려받습니다.` : c.kind === 'alarm' || c.kind === 'search' ? '부딪히면 그 자리에서 이어집니다.' : c.kind === 'low' ? '들키면 마지막 고리에서 이어집니다.' : `고리를 놓치면 ${RULE.penalty}초가 더해지고, 부딪히면 그 자리에서 이어집니다.`}`);
    if (done) this.prizes(card, done, rec);
    const row = E(card, 'div', 'medals'), top = this.best ? medal(c, this.best.t) : null;
    c.medals.forEach((s, i) => { const d = E(row, 'div', `m${i}${top !== null && top <= i ? ' got' : ''}`); E(d, 'i', ''); E(d, 'b', '', MEDALS[i]); E(d, 'span', '', clock(s).slice(0, -3)); });
    { const d = E(row, 'div', 'best'); E(d, 'b', '', '최고 기록'); E(d, 'span', '', this.best ? clock(this.best.t) : '없음'); }
    if (!done) E(card, 'p', 'tip', this.h.keys() && PC_TIPS[c.id] ? PC_TIPS[c.id] : c.tip ? words(c.tip) : c.kind === 'train' ? `열차는 시속 ${Math.round(CHASE.v * 3.6)} km로 달립니다. 표시된 칸에서 ${CHASE.near} m 안에 들어가 속도를 맞추고 ${CHASE.hold}초를 버티세요. 네 칸을 모두 걸고 기관차 앞으로 가면 저절로 붙습니다. 그때 양손을 벌리면 더 세게 밉니다.` : c.kind === 'search' ? '화면 위의 장소 힌트를 보고 그쪽으로 가세요. 소리가 빨라질수록 가깝습니다. 신호 근처에서 멈추듯 천천히 1.5초 머무르세요.' : c.kind === 'low' ? '화면의 붉은 격자가 넘으면 안 되는 높이입니다. 넘어가면 곧바로 다시 내려오세요.' : c.kind === 'alarm' ? '드론은 원 안에 1초 두면 락온됩니다. 미사일은 3 km까지 닿습니다. 착지는 빛기둥 위에서 멈춘 뒤 ' + (this.h.keys() ? 'C를 누르고 있으면 됩니다.' : '양손을 천천히 안쪽으로 모으면 됩니다.') + (RULE.salvo ? ` 미사일은 ${RULE.salvo}발을 쏘면 ${RULE.refill}초 동안 다시 채웁니다.` : '') : '출발 신호가 나면 양손을 끝까지 아래로 당겨 순항으로 들어가세요. 순항이 되면 손을 한 번 뗐다가 조종합니다. 좁은 모퉁이 앞에서는 양손을 안쪽으로 모아 속도를 줄이세요.');
    const btns = E(card, 'div', 'btns'), b = (cls: string, text: string, f: () => void) => { const e = E(btns, 'button', cls, text); e.type = 'button'; e.addEventListener('click', f); return e; };
    const go = b('go', done ? '다시 도전' : '시작', () => { this.leave(); this.start(); }); if (done?.failed && mine) b('', '건너뛰기', () => { const s = tale.step!, t = tale.advance(); this.closeChapter(s); this.campaign(t); }); { const p = PRACTICE[c.id]; if (!done && p) b('', `연습: ${p.name}`, () => { this.leave(); this.h.practice(p.ids, c); }); } if (done || !this.atHome) b('', '캠페인', () => this.campaign()); b('', done ? '자유 비행' : '닫기', () => { if (done) { this.leave(); this.h.free(); } else this.show(false); }); if (mine && done && !done.failed) { const n = courseOf(tale.step?.mission ?? null); go.classList.remove('go'); const x = b('go', n ? (n.map === this.h.map ? '다음 미션' : '다음 장으로') : '캠페인 보기', () => (n ? this.pick(n.id) : this.campaign())); btns.prepend(x); x.focus({ preventScroll: true }); } else go.focus({ preventScroll: true });
  }
  /** The story one step on; the last one of a chapter leaves a paper. */
  private goOn() { const s = this.h.story.step!, t = this.h.story.advance(); this.closeChapter(s); return t; }
  private closeChapter(s: { i: number; of: number; chapter: number }) { if (s.i === s.of - 1) keep(this.h.store, CHAPTER[s.chapter]); }
  /** What this run brought: kept first, then shown. */
  private prizes(card: HTMLElement, r: Run, rec: boolean) {
    const s = this.h.store, id = r.c.id; if (!r.failed) { if (rec && haunted(r.c)) s.set(ghostKey(bestKey(id)), this.tape.text); if (!this.slips && !r.crashes && !r.missed && !r.caught) s.set(`clean.${id}`, '1'); }
    const now = tally(s), was = this.before ?? now, box = E(card, 'div', 'prizes'), next = nextFlame(now), up = now.wings - was.wings; this.before = now;
    E(box, 'p', '', [up > 0 ? `날개 +${up}` : '', `날개 ${now.wings}/${WINGS}`, next ? `${next.name}까지 ${next.left}개` : '', now.clean > was.clean ? '무결점 비행!' : ''].filter(Boolean).join(' · '));
    for (const { slot, g } of gained(was, now)) { const b = this.button(box, 'new', '', () => { putOn(s, slot, g.id); this.h.dress(); b.querySelector('span')!.textContent = '사용 중'; }); E(b, 'b', '', `새 ${SLOT_NAMES[slot]}: ${g.name}`); E(b, 'span', '', '바로 쓰기'); }
    if (r.comb?.papers.length) { const d = E(box, 'details', ''); E(d, 'summary', '', `이번에 찾은 기록 ${r.comb.papers.length}가지 읽기`); for (const p of r.comb.papers) { const q = E(d, 'p', ''); E(q, 'b', '', `${p.name}  `); q.append(p.text); } }
  }
  start() {
    this.before = tally(this.h.store); this.slips = 0; this.rooms.clear(); this.tape = new Tape();
    this.atHome = false; document.body.classList.remove('home'); this.c = levelled(courseOf(this.c.id)!); this.best = readBest(this.h.store.get(bestKey(this.c.id)), this.c); this.h.pause(false); this.h.begin(this.c); this.h.stage(this.c.m, this.c.m.start); this.run = new Run(this.c, this.h.suit); this.wait = HOLD; this.tick0 = 9; this.gapT = this.endT = 0;
    this.ghost = haunted(this.c) ? Tape.read(this.h.store.get(ghostKey(bestKey(this.c.id)))) : null;
    this.bar.hidden = false; document.body.classList.add('racing'); document.body.classList.toggle('quiet', !armed(this.c)); this.big.hidden = true; this.next(); this.put(this.g, ''); this.draw(); (document.activeElement as HTMLElement | null)?.blur?.(); this.h.story.hush(); this.h.story.goal = null; this.shown = false; const s = this.h.story.now(this.c) ? this.h.story.step! : null, say = () => { if (s) this.h.story.say(s.go); }; this.opening(s, say);
  }
  private shown = false;
  /** Before the first mission of a chapter, once: its film. Before the very first one the suit check, whenever it is begun, but once a visit. He stands at the start meanwhile, and is put there again after it. */
  private opening(s: { i: number; chapter: number } | null, then: () => void) {
    const first = this.c.id === STORY[0].steps[0].mission, k = first ? sceneOf(0, false) : s && s.i === 0 ? sceneOf(s.chapter, false) : null; if (!k || (first ? this.h.checked() : this.h.store.get(`scene.${k.id}`))) { then(); return; } if (!first) this.h.store.set(`scene.${k.id}`, '1'); this.h.film(k, () => { this.h.stage(this.c.m, this.c.m.start); this.run?.placed(); then(); });
  }
  /** After the last one: its film, then the result. */
  private closing(): boolean {
    const s = this.h.story.now(this.c) ? this.h.story.step! : null, k = s && s.i === s.of - 1 && !this.shown && this.run!.done && !this.run!.failed ? sceneOf(s.chapter, true) : null; if (!k) return false; this.shown = true; this.big.hidden = true; if (k.landing) this.ending = true; this.h.film(k, () => {}); return true;
  }
  private next() { const r = this.run!, g = r.c.m.course![r.gate]; if (g?.foes) this.h.call(g); }
  stop() { if (!this.run) return; this.run = null; this.ending = false; this.h.film(null); this.photo(); traffic.free(); put(null); this.bar.hidden = this.big.hidden = true; document.body.classList.remove('racing', 'quiet'); this.h.story.hush(); this.h.end(); }
  /** During the count the hands do nothing; they may be held ready. */
  hands(inp: Input): Input { return this.run && (this.wait > 0 || this.h.filming()) ? { ...ZERO_INPUT } : inp; }
  /** After every physics step. */
  tick() {
    const r = this.run; if (!r || this.wait > 0 || r.done || r.failed) return;
    const e = r.tick(); this.tape.note(r.t, this.h.suit.pos); if (r.comb) this.inRoom(r.comb.room); if (!e) return; if (e === 'miss' || e === 'lost' || e === 'drop' || e === 'seen') this.slips++; if (r.comb && e === 'ring' && r.gate <= r.comb.papers.length) keep(this.h.store, r.comb.papers[r.comb.papers.length - 1].id);
    if (e === 'under') { this.gapT = 2; this.g.className = 'g early'; this.put(this.g, `다리 밑 통과 −${CHASE.under}초`); this.h.tone(1046); this.h.buzz(); return; }
    if (e === 'fail') { this.endT = 1.6; this.big.hidden = false; this.big.className = 'end'; this.put(this.big, '실패'); this.h.tone(150, true); return; }
    if (e === 'drop') { this.gapT = 2.2; this.g.className = 'g late'; this.put(this.g, '상자가 깨졌습니다'); this.h.tone(196, true); return; }
    if (e === 'lost') { this.gapT = 2; this.g.className = 'g late'; this.put(this.g, r.c.kind === 'guard' ? '여객기에 부딪혔습니다' : r.c.kind === 'escort' ? '화물칸을 잃었습니다 +20초' : r.c.kind === 'rescue' ? `낙하산이 펴졌습니다 +${RESCUE.cost}초` : '짐을 놓쳤습니다'); this.h.tone(196, true); return; }
    if (e === 'swap') { this.h.tone(988); this.next(); return; } if (e === 'late') { this.gapT = 2.4; this.g.className = 'g late'; this.put(this.g, '다음 신호에 드론이 늘었습니다'); this.h.tone(330); this.next(); return; }
    if (e === 'tower') { this.gapT = 3; this.g.className = 'g early'; this.put(this.g, '중계 탑이 꺼졌습니다. 이제 바로 락온됩니다'); this.h.tone(1046, true); this.h.buzz(); return; }
    if (e === 'back') { const p = r.place(); this.h.stage(r.c.m, p); r.placed(); return; }
    if (e === 'seen') { this.gapT = 2; this.g.className = 'g late'; this.put(this.g, '들켰습니다'); this.h.tone(196, true); return; }
    if (this.h.story.now(r.c)) { const t = this.h.story.step!.at?.[r.gate]; if (t && !r.done) this.h.story.say(t); }
    this.next(); const i = r.gate - 1, d = this.best ? r.at[i] - this.best.at[i] : null; this.gapT = 2.2; this.g.className = `g ${e === 'miss' || (d !== null && d > 0) ? 'late' : 'early'}`;
    const note = r.stay?.note ?? r.comb?.note; if (note !== undefined) this.g.className = note.startsWith('늦') ? 'g late' : 'g early'; this.put(this.g, note !== undefined ? note : `${e === 'miss' ? `놓침 +${RULE.penalty}초  ` : ''}${d === null ? '' : delta(d)}`); this.h.tone(e === 'miss' ? 220 : r.done ? 1318 : 880, r.done); if (e === 'ring') this.h.buzz();
    if (r.done) { this.endT = r.stay ? 6 : 1.6; this.big.hidden = false; this.big.className = 'end'; this.put(this.big, r.stay ? '새해!' : r.c.kind === 'train' ? '정지!' : r.job && r.c.kind !== 'bridges' ? '성공!' : '완주!'); }
  }
  /** In the base: what she says to a room, once. */
  private inRoom(id: string) { if (!id || this.rooms.has(id)) return; this.rooms.add(id); const t = this.h.story.now(this.run!.c) ? this.h.story.step!.rooms?.[id] : ''; if (t) this.h.story.say(t); }
  /** Once per drawn frame. */
  update(dt: number, paused: boolean) {
    const r = this.run; if (!r || paused || this.h.filming()) return;
    if (this.wait > 0) {
      this.wait -= dt; const n = Math.ceil(this.wait - 0.2);
      if (n !== this.tick0) { this.tick0 = n; this.big.hidden = false; this.big.className = ''; void this.big.offsetWidth; this.big.className = n > 0 ? 'on' : 'on go'; this.put(this.big, n > 0 ? String(n) : '출발!'); if (n > 0) this.h.tone(440); }
      if (this.wait <= 0) { this.h.tone(880, true); this.gapT = 0.8; }
    } else if (this.gapT > 0) this.gapT -= dt;
    if (this.gapT <= 0) { const up = r.lid !== null && r.seen > 0; this.g.className = up ? 'g late hint' : 'g hint'; this.put(this.g, r.done ? '' : up ? `${r.watch?.lit ? '불빛에서 벗어나세요!' : '내려가세요!'} 들킴 ${Math.round(r.seen * 100)}%` : this.h.keys() && r.c.kind === 'first' ? FIRST_PC[r.gate] ?? '' : this.h.keys() ? r.hint.replace('양손을 벌려 더 세게', 'W를 눌러 더 세게') : r.hint); }
    { const k = r.comb; if (((r.c.kind === 'search' && (!r.c.photos || r.signal > 0.3)) || (k && k.signal > 0)) && this.wait <= 0 && !r.done && (this.beep -= dt) <= 0) { const q = k ? k.signal : r.signal; this.beep = 1.7 - 1.58 * Math.sqrt(q); this.h.tone((k ? k.hold : r.track.l.scan) > 0 ? 1180 : 740 + 260 * q); } }
    if (r.lid !== null && r.seen > 0 && (this.h.suit.pos.y > r.lid || r.watch?.lit) && (this.beep -= dt) <= 0) { this.beep = 0.28; this.h.tone(620); }
    if (this.wait <= 0 && !r.done && !r.failed && this.gapT <= 0 && !this.big.hidden) this.big.hidden = true;
    if (this.wait <= 0 && !r.done && !r.failed && r.gate > 0) this.big.hidden = true;
    this.draw(); if ((r.done || r.failed) && (this.endT -= dt) <= 0 && !this.closing()) { this.stop(); this.show(true, r); }
  }
  private draw() { this.photo(); const r = this.run!, n = r.c.m.course!.length; this.put(this.t, clock(r.t)); this.put(this.n, r.job && (r.c.map === 'canyon' || r.stay) ? r.job.status : r.c.kind === 'train' ? `남은 거리 ${(r.left / 1000).toFixed(1)} km · 제동 ${Math.min(4, Math.max(0, r.gate - 1))}/4` : r.c.kind === 'rescue' ? (r.gate >= n - 1 ? '모두 구조 그물로' : `구조 ${r.gate}/${n - 1}명`) : `${r.job?.status ? `${r.job.status} · ` : ''}${UNIT[r.c.id] ? UNIT[r.c.id] : r.c.kind === 'alarm' || r.c.kind === 'search' ? '신호' : r.c.kind === 'low' ? '지점' : r.c.kind === 'first' ? '단계' : '고리'} ${Math.min(r.gate + 1, n)}/${n}`); }
  private pic = document.createElement('figure'); private picOf = -1;
  /** The photo of the place he looks for. */
  private photo() {
    const r = this.run, n = r?.c.photos && !r.done && this.wait <= 0 ? r.c.m.course![r.gate]?.pic ?? -1 : -1; if (n === this.picOf) return; this.picOf = n; this.pic.hidden = n < 0; if (n < 0) return;
    if (!this.pic.isConnected) { this.pic.id = 'pic'; document.body.append(this.pic); } this.pic.textContent = ''; const i = document.createElement('img'); i.src = `${import.meta.env.BASE_URL}ruins/site-${String(n).padStart(2, '0')}.webp`; i.alt = ''; this.pic.append(i);
  }
  private put(e: HTMLElement, s: string) { if (e.textContent !== s) e.textContent = s; }
}
