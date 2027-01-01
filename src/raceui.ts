// Time attack on the screen: the list of the missions of all maps, the board (medals, best time, result), the count, the clock with the gap to the best run, two buttons.
import { type Input, type Suit, ZERO_INPUT } from './flight';
import type { Gate, Mission, Start } from './missions';
import { traffic } from './canyon/train';
import { put } from './ruins/sites';
import { STORY, STEPS } from './story';
import { type Story, tessaBox } from './storyui';
import { type Best, CHASE, clock, type Course, courseOf, COURSES, delta, medal, MEDALS, PENALTY, readBest, Run } from './race';

export type RaceHooks = {
  suit: Suit; stage: (m: Mission, st: Start) => void; paused: () => boolean; pause: (v: boolean) => void; say: (t: string) => void;
  begin: (c: Course) => void; end: () => void; // the targets and the tutorial go / come back
  call: (g: Gate) => void; // an alarm: its drones appear
  story: Story; map: string; go: (c: Course) => void; // the map being flown; a mission of another one: there
  tone: (f: number, long?: boolean) => void; buzz: () => void; store: { get(k: string): string | null; set(k: string, v: string): void };
};
/** Missions that are flown with the weapons. */
export const armed = (c: Course) => c.kind === 'alarm' || c.kind === 'guard' || c.kind === 'chase' || c.kind === 'escort' || c.kind === 'rocks';
const HOLD = 3.2; // s of counting
const UNIT: Record<string, string> = { skycheck: '점검', skydrop: '짐', skyace: '무리', skyguard: '무리', skydeck: '지점' };
const PLACES: [Course['map'], string][] = [['manhattan', '뉴욕'], ['canyon', '협곡'], ['ruins', '폐허 도시'], ['sky', '고고도']];
const E = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; to.append(e); return e; };

export class RaceUI {
  open = false; run: Run | null = null; private c: Course = COURSES[0]; private wait = 0; private tick0 = 9; private gapT = 0; private endT = 0; private best: Best | null = null; private was = false; private beep = 0;
  readonly board = document.createElement('div'); private bar = document.createElement('div'); private big = document.createElement('div'); private n: HTMLElement; private t: HTMLElement; private g: HTMLElement;
  constructor(private h: RaceHooks) {
    this.board.id = 'rcb'; this.board.hidden = true; this.board.setAttribute('role', 'dialog'); this.board.setAttribute('aria-label', '미션');
    this.bar.id = 'rc'; this.bar.hidden = true; this.big.id = 'rcn'; this.big.hidden = true; this.big.setAttribute('aria-hidden', 'true'); document.body.append(this.bar, this.big, this.board);
    const again = E(this.bar, 'button', '', '다시'), m = E(this.bar, 'div', 'm'); this.t = E(m, 'b', 't', '0:00.00'); this.n = E(m, 'span', 'n'); this.g = E(m, 'span', 'g'); this.g.setAttribute('role', 'status'); const out = E(this.bar, 'button', '', '그만');
    again.type = out.type = 'button'; again.addEventListener('click', () => this.start()); out.addEventListener('click', () => { this.stop(); this.h.say('자유 비행'); });
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') this.show(false); });
  }
  /** In a run: the count, the flight or the last seconds after it. */
  get on() { return !!this.run; }
  hit(i: number) { const r = this.run; if (r && !r.done) { if (r.job) r.job.hit(i); else r.track.l.kills++; } }
  /** A low run: the height not to pass, and how far he is found out. */
  get lid() { const r = this.run, y = r && !r.done ? r.lid : null; return y === null ? null : { y, seen: r!.seen }; }
  /** A search without marks of its own: the place is shown once he is near. */
  private get nearby() { const r = this.run!, g = r.c.m.course![r.gate], p = this.h.suit.pos; return !!r.c.pool && !!g && Math.hypot(g.x - p.x, g.y - p.y, g.z - p.z) < 130; }
  get way() { return this.run && !this.run.done && (this.run.c.kind !== 'search' || this.nearby) && (this.run.job?.shown ?? true) && !this.run.pushing && !this.run.failed ? { gates: this.run.c.m.course!, at: this.run.gate } : null; }

  /** The missions of every map; one of them opens its board, in its own map. */
  list(v = true) {
    if (!v) { this.close(); return; }
    const card = this.sheet('미션 고르기'); let first: HTMLElement | null = this.tale(card);
    for (const [map, name] of PLACES) {
      const box = E(card, 'div', 'set'); E(box, 'h3', '', map === this.h.map ? `${name} (지금 맵)` : name);
      for (const c of COURSES.filter((q) => q.map === map)) {
        const best = readBest(this.h.store.get(`race.${c.id}`), c), md = best && medal(c, best.t), e = E(box, 'button', 'pick'); e.type = 'button'; if (map === this.h.map) first ??= e; if (md !== null) e.classList.add(`m${md}`, 'got');
        E(e, 'i', ''); E(e, 'b', '', c.name); E(e, 'span', '', best ? `${md === null ? '' : `${MEDALS[md]} · `}${clock(best.t)}` : '기록 없음');
        e.addEventListener('click', () => { if (map === this.h.map) this.show(true, null, c); else this.h.go(c); });
      }
    }
    const btns = E(card, 'div', 'btns'), x = E(btns, 'button', '', '닫기'); x.type = 'button'; x.addEventListener('click', () => this.close());
    (first ?? x).focus({ preventScroll: true });
  }
  /** The story: where it stands, on with it. */
  private tale(card: HTMLElement) {
    const t = this.h.story, s = t.step, box = E(card, 'div', 'story'), c = s && courseOf(s.mission); if (t.over) { E(box, 'b', '', `이야기: ${STORY[3].name}`); E(box, 'span', '', '이야기를 끝까지 마쳤습니다. 미션은 언제든 다시 할 수 있어요.'); return null; }
    E(box, 'b', '', s && c ? `이야기 ${s.chapter + 1}장 · ${STORY[s.chapter].name}` : '이야기'); E(box, 'span', '', s && c ? `다음: ${c.name} (${this.h.story.n! + 1}/${STEPS.length})` : '네 맵의 미션이 하나로 이어집니다. 슈트의 인공지능 테사가 자막으로 안내합니다.');
    const b = E(box, 'button', 'go', s ? '이어서 하기' : '이야기 시작'); b.type = 'button'; b.addEventListener('click', () => { if (!s) t.begin(); this.tell(); }); return b;
  }
  /** The board of the next step, on its map. */
  private tell() { const t = this.h.story, c = courseOf(t.step?.mission ?? null); if (!c) { this.list(); return; } t.goal = null; if (c.map === this.h.map) this.show(true, null, c); else this.h.go(c); }
  /** Opens a mission by its name (after a change of map). */
  openId(id: string | null) { const c = courseOf(id); if (c && c.map === this.h.map) this.show(true, null, c); }
  private sheet(title: string) {
    if (!this.open) { this.open = true; this.was = this.h.paused(); } this.board.hidden = false; this.h.pause(true); this.board.textContent = ''; this.board.scrollTop = 0;
    const card = E(this.board, 'div', 'card'); E(card, 'h2', '', title); return card;
  }
  private close() { if (!this.open) return; this.open = false; this.board.hidden = true; this.h.pause(this.was); }
  /** The board: what the mission is, or how it went. */
  show(v: boolean, done: Run | null = null, of: Course = this.c) {
    if (!v) { this.close(); return; }
    const c = (this.c = done?.c ?? of), old = this.best = readBest(this.h.store.get(`race.${c.id}`), c), card = this.sheet(c.name), won = done && !done.failed ? medal(c, done.t) : null, rec = !!done && !done.failed && (!old || done.t < old.t); if (done) this.was = false; const tale = this.h.story, mine = tale.now(c), told = !mine ? [] : done?.failed ? [tale.step!.lost ?? '다시 해 보죠.'] : done ? tale.advance() : tale.step!.i === 0 ? [...STORY[tale.step!.chapter].intro, tale.step!.brief] : [tale.step!.brief]; tale.hush(); tale.seen();
    if (told.length) tessaBox(card, told.join(' '));
    if (done?.failed) { E(card, 'div', 'time', '실패'); E(card, 'p', 'note', done.job ? done.job.why : `열차가 끊어진 다리에 닿았습니다. 제동을 건 칸 ${Math.max(0, done.gate - 1)}/4`); } else if (done) {
      E(card, 'div', `time${won === null ? '' : ` m${won}`}`, clock(done.t));
      E(card, 'p', 'note', [won === null ? '메달 없음' : `${MEDALS[won!]}메달`, rec ? (old ? `새 기록 ${delta(done.t - old.t)}초` : '첫 기록') : `최고 기록과 ${delta(done.t - old!.t)}초`, done.missed ? `놓친 고리 ${done.missed}개 (+${done.missed * PENALTY}초)` : '', done.caught ? `들킴 ${done.caught}번` : '', c.kind === 'train' ? `남은 거리 ${(done.left / 1000).toFixed(1)} km` : '', done.job?.result ?? '', done.under ? `다리 밑 통과 ${done.under}번 (−${done.under * CHASE.under}초)` : '', done.crashes ? `충돌 ${done.crashes}번` : ''].filter(Boolean).join(' · '));
      if (rec) this.best = { t: done.t, at: done.at.slice() }, this.h.store.set(`race.${c.id}`, JSON.stringify(this.best));
    } else E(card, 'p', 'about', `${c.about} ${c.rule !== undefined ? c.rule : c.kind === 'train' ? `다리의 트러스 밑으로 빠져나가면 ${CHASE.under}초를 돌려받습니다.` : c.kind === 'alarm' || c.kind === 'search' ? '부딪히면 마지막 신호에서 이어집니다.' : c.kind === 'low' ? '들키거나 부딪히면 마지막 고리에서 이어집니다.' : `고리를 놓치면 ${PENALTY}초가 더해지고, 부딪히면 마지막 고리에서 이어집니다.`}`);
    const row = E(card, 'div', 'medals'), top = this.best ? medal(c, this.best.t) : null;
    c.medals.forEach((s, i) => { const d = E(row, 'div', `m${i}${top !== null && top <= i ? ' got' : ''}`); E(d, 'i', ''); E(d, 'b', '', MEDALS[i]); E(d, 'span', '', clock(s).slice(0, -3)); });
    { const d = E(row, 'div', 'best'); E(d, 'b', '', '최고 기록'); E(d, 'span', '', this.best ? clock(this.best.t) : '없음'); }
    if (!done) E(card, 'p', 'tip', c.tip ? c.tip : c.kind === 'train' ? `열차는 시속 150 km로 달립니다. 표시된 칸에서 ${CHASE.near} m 안에 들어가 속도를 맞추고 ${CHASE.hold}초를 버티세요. 네 칸을 모두 걸고 기관차 앞으로 가면 저절로 붙어 밉니다.` : c.kind === 'search' ? '화면 위의 장소 힌트를 보고 그쪽으로 가세요. 소리가 빨라질수록 가깝습니다. 신호 근처에서 멈추듯 천천히 1.5초 머무르세요.' : c.kind === 'low' ? '화면의 붉은 격자가 넘으면 안 되는 높이입니다. 넘어가면 1.8초 안에 다시 내려오세요.' : c.kind === 'alarm' ? '드론은 원 안에 1초 두면 락온됩니다. 미사일은 3 km까지 닿습니다. 착지는 빛기둥 위에서 멈춘 뒤 양손을 천천히 안쪽으로 모으면 됩니다.' : '출발 신호가 나면 양손을 끝까지 아래로 당겨 순항으로 들어가세요. 순항이 되면 손을 한 번 뗐다가 조종합니다. 좁은 모퉁이 앞에서는 양손을 안쪽으로 모아 속도를 줄이세요.');
    const btns = E(card, 'div', 'btns'), b = (cls: string, text: string, f: () => void) => { const e = E(btns, 'button', cls, text); e.type = 'button'; e.addEventListener('click', f); return e; };
    const go = b('go', done ? '다시 도전' : '시작', () => { this.was = false; this.show(false); this.start(); }); b('', '다른 미션', () => this.list()); b('', done ? '자유 비행' : '닫기', () => this.show(false)); if (mine && done && !done.failed) { const n = courseOf(tale.step?.mission ?? null); go.classList.remove('go'); const x = b('go', n ? (n.map === this.h.map ? `다음: ${n.name}` : '다음 장으로') : '이야기 보기', () => this.tell()); btns.prepend(x); x.focus({ preventScroll: true }); } else go.focus({ preventScroll: true });
  }
  start() {
    this.best = readBest(this.h.store.get(`race.${this.c.id}`), this.c); this.h.pause(false); this.h.begin(this.c); this.h.stage(this.c.m, this.c.m.start); this.run = new Run(this.c, this.h.suit); this.wait = HOLD; this.tick0 = 9; this.gapT = this.endT = 0;
    this.bar.hidden = false; document.body.classList.add('racing'); document.body.classList.toggle('quiet', !armed(this.c)); this.big.hidden = true; this.next(); this.put(this.g, ''); this.draw(); (document.activeElement as HTMLElement | null)?.blur?.(); this.h.story.hush(); this.h.story.goal = null; if (this.h.story.now(this.c)) this.h.story.say(this.h.story.step!.go);
  }
  private next() { const r = this.run!, g = r.c.m.course![r.gate]; if (g?.foes) this.h.call(g); }
  stop() { if (!this.run) return; this.run = null; traffic.free(); put(null); this.bar.hidden = this.big.hidden = true; document.body.classList.remove('racing', 'quiet'); this.h.story.hush(); this.h.end(); }
  /** During the count the hands do nothing; they may be held ready. */
  hands(inp: Input): Input { return this.run && this.wait > 0 ? { ...ZERO_INPUT } : inp; }
  /** After every physics step. */
  tick() {
    const r = this.run; if (!r || this.wait > 0 || r.done || r.failed) return;
    const e = r.tick(); if (!e) return;
    if (e === 'under') { this.gapT = 2; this.g.className = 'g early'; this.put(this.g, `다리 밑 통과 −${CHASE.under}초`); this.h.tone(1046); this.h.buzz(); return; }
    if (e === 'fail') { this.endT = 1.6; this.big.hidden = false; this.big.className = 'end'; this.put(this.big, '실패'); this.h.tone(150, true); return; }
    if (e === 'drop') { this.gapT = 2.2; this.g.className = 'g late'; this.put(this.g, '상자가 깨졌습니다'); this.h.tone(196, true); return; }
    if (e === 'lost') { this.gapT = 2; this.g.className = 'g late'; this.put(this.g, r.c.kind === 'guard' ? '여객기에 부딪혔습니다' : r.c.kind === 'escort' ? '화물칸을 잃었습니다 +20초' : '짐을 놓쳤습니다'); this.h.tone(196, true); return; }
    if (e === 'back') { const p = r.place(); this.h.stage(r.c.m, p); r.placed(); return; }
    if (e === 'seen') { this.gapT = 2; this.g.className = 'g late'; this.put(this.g, '들켰습니다'); this.h.tone(196, true); return; }
    if (this.h.story.now(r.c)) { const t = this.h.story.step!.at?.[r.gate]; if (t && !r.done) this.h.story.say(t); }
    this.next(); const i = r.gate - 1, d = this.best ? r.at[i] - this.best.at[i] : null; this.gapT = 2.2; this.g.className = `g ${e === 'miss' || (d !== null && d > 0) ? 'late' : 'early'}`;
    this.put(this.g, `${e === 'miss' ? `놓침 +${PENALTY}초  ` : ''}${d === null ? '' : delta(d)}`); this.h.tone(e === 'miss' ? 220 : r.done ? 1318 : 880, r.done); if (e === 'ring') this.h.buzz();
    if (r.done) { this.endT = 1.6; this.big.hidden = false; this.big.className = 'end'; this.put(this.big, r.c.kind === 'train' ? '정지!' : r.job && r.c.kind !== 'bridges' ? '성공!' : '완주!'); }
  }
  /** Once per drawn frame. */
  update(dt: number, paused: boolean) {
    const r = this.run; if (!r || paused) return;
    if (this.wait > 0) {
      this.wait -= dt; const n = Math.ceil(this.wait - 0.2);
      if (n !== this.tick0) { this.tick0 = n; this.big.hidden = false; this.big.className = ''; void this.big.offsetWidth; this.big.className = n > 0 ? 'on' : 'on go'; this.put(this.big, n > 0 ? String(n) : '출발!'); if (n > 0) this.h.tone(440); }
      if (this.wait <= 0) { this.h.tone(880, true); this.gapT = 0.8; }
    } else if (this.gapT > 0) this.gapT -= dt;
    if (this.gapT <= 0) { const up = r.lid !== null && r.seen > 0; this.g.className = up ? 'g late hint' : 'g hint'; this.put(this.g, r.done ? '' : up ? `내려가세요! 들킴 ${Math.round(r.seen * 100)}%` : r.hint); }
    if (r.c.kind === 'search' && this.wait <= 0 && !r.done && (this.beep -= dt) <= 0) { this.beep = 1.7 - 1.58 * Math.sqrt(r.signal); this.h.tone(r.track.l.scan > 0 ? 1180 : 740 + 260 * r.signal); }
    if (r.lid !== null && r.seen > 0 && this.h.suit.pos.y > r.lid && (this.beep -= dt) <= 0) { this.beep = 0.28; this.h.tone(620); }
    if (this.wait <= 0 && !r.done && !r.failed && this.gapT <= 0 && !this.big.hidden) this.big.hidden = true;
    if (this.wait <= 0 && !r.done && !r.failed && r.gate > 0) this.big.hidden = true;
    this.draw(); if ((r.done || r.failed) && (this.endT -= dt) <= 0) { this.stop(); this.show(true, r); }
  }
  private draw() { const r = this.run!, n = r.c.m.course!.length; this.put(this.t, clock(r.t)); this.put(this.n, r.job && r.c.map === 'canyon' ? r.job.status : r.c.kind === 'train' ? `남은 거리 ${(r.left / 1000).toFixed(1)} km · 제동 ${Math.min(4, Math.max(0, r.gate - 1))}/4` : `${r.job?.status ? `${r.job.status} · ` : ''}${UNIT[r.c.id] ? UNIT[r.c.id] : r.c.kind === 'alarm' || r.c.kind === 'search' ? '신호' : r.c.kind === 'low' ? '지점' : '고리'} ${Math.min(r.gate + 1, n)}/${n}`); }
  private put(e: HTMLElement, s: string) { if (e.textContent !== s) e.textContent = s; }
}
