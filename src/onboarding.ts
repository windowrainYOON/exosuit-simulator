// Flight training: the page side of missions.ts. A card with an animated picture of the hands (parts in their order and
// length), live progress, a mission list with check marks, and starting over when a figure goes wrong. The host (main.ts)
// places the suit and the practice targets.
import { cfg } from './flight/config';
import { type Input, type Suit, ZERO_INPUT } from './flight';
import type { PcPart } from './missions.pc';
import { type Art, CHAPTERS, type Chapter, CORE, demoLength, type Drill, handOk, pcPart, titleFor, type Kind, type Mission, MISSIONS, mission, resume, type Start, phaseOf, poseAt, type Pose, sentence, Track, PAD_NAMES, type Pad, tipFor } from './missions';

export type Device = 'touch' | 'key' | 'pad';
export type Hooks = {
  suit: Suit; input: () => Input; device: () => Device; pad: () => Pad; floor: () => number; lock: () => number; locks: () => number; sniped: () => boolean;
  near: () => { d: number; right: number; up: number } | null; // closest target: metres, angle right of the view (rad), metres above
  fits: (m: Mission) => boolean; stage: (m: Mission, st: Start) => void; // is the suit already where the mission can begin / put it there
  drill: (k: Drill | null) => void; // practice targets, or the normal ones again
  leaks: () => number; // defence: drones that got through
  say: (t: string) => void; // a word on the screen
  acts: () => Set<string>; // keyboard: what is pressed (Act of pckeys.ts)
  pause: (v: boolean) => void;
  store: { get(k: string): string | null; set(k: string, v: string): void }; calm: boolean; off?: boolean; // off: a map without lessons
  check?: (then: () => void) => void; // the suit check before the very first lesson, then on
};

const GREEN = '#7fff9f', DIM = 'rgba(200,255,215,.45)', WHITE = '#eafff0', AMBER = '#ffd24a';
const fmtTime = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}분 ${Math.floor(s % 60)}초` : `${Math.floor(s)}초`);
export type Saved = { v: 3; ok: string[]; at: string; ch: string; best: Record<string, number>; done: boolean }; // best: s per mission
const NAMES: Record<Kind, string> = { beam: '손 빔', missile: '미사일', chest: '가슴 빔', rocket: '로켓' };

/** Progress from the store: this version's; from the older trainings the check marks of lessons that still exist. old: a player who had finished. */
export function load(raw: string | null, onboarded: boolean): { saved: Saved; fresh: boolean; old: boolean } {
  const saved: Saved = { v: 3, ok: [], at: CORE[0].ids[0], ch: CORE[0].id, best: {}, done: false };
  let d: Record<string, unknown> | null = null;
  try { d = JSON.parse(raw ?? 'null'); } catch { /* start over */ }
  if (!d || typeof d !== 'object') { saved.done = onboarded; return { saved, fresh: !onboarded, old: onboarded }; }
  const had = d.v === 3 || d.v === 2 ? (Array.isArray(d.ok) ? (d.ok as string[]) : []) : ['fwd', 'yaw', 'up', 'land', 'walk', 'takeoff', 'cruise', 'speed', 'turn', 'beam'].slice(0, d.done ? 10 : Math.max(0, Number(d.i) || 0));
  saved.ok = [...new Set(had)].filter((k) => mission(k) && (d!.v === 3 || !mission(k).task)); saved.done = !!d.done;
  if (d.v === 3) {
    for (const [k, t] of Object.entries((d.best ?? {}) as object)) if (mission(k)?.task && Number(t) > 0) saved.best[k] = Number(t);
    const c = CHAPTERS.find((q) => q.id === d!.ch); if (c?.ids.includes(d.at as string)) { saved.ch = c.id; saved.at = d.at as string; }
    return { saved, fresh: false, old: false };
  }
  const c = CORE.find((q) => q.ids.some((k) => !saved.ok.includes(k)))!; saved.ch = c.id; saved.at = c.ids.find((k) => !saved.ok.includes(k))!;
  return { saved, fresh: false, old: saved.done };
}

export class Training {
  now: Mission | null = null; // the mission on the card
  open = false; // the list is open (the simulator is paused)
  private ch: Chapter = CHAPTERS[0]; private again = false; private track: Track;
  private saved: Saved; private state: 'fly' | 'done' | 'lost' | 'sum' = 'fly'; private stateT = 0; private wait = 0; private off = 0; private wrong = 0;
  private best = 0; private idle = 0; private u = 0; private odd = false; private saveT = 0; private seen = ''; private strong = false; private part = 0; private charge = 0; private sumSeen = false;
  private el!: HTMLElement; private list!: HTMLElement; private veil!: HTMLElement; private chip: HTMLElement | null = null; private wasPaused = false; private kept = false;
  private n!: HTMLElement; private t!: HTMLElement; private v!: HTMLElement; private bar!: HTMLElement;
  private cv!: HTMLCanvasElement; private ghosts: { side: 'l' | 'r'; cv: HTMLCanvasElement; on: number }[] = [];
  private pose: Input = { ...ZERO_INPUT }; private tone: AudioContext | null = null; private shown = new Map<HTMLElement, string>();

  /** The lessons of a course on the device in use: the barrel roll is none of a touch screen's. */
  private ids(c: Chapter) { return this.h.device() === 'touch' ? c.ids.filter((k) => !mission(k).noTouch) : c.ids; }
  constructor(private h: Hooks) {
    this.track = new Track(h.suit);
    const { saved, fresh, old } = load(h.store.get('training'), !!h.store.get('onboarded'));
    this.saved = saved; this.build();
    const q = new URLSearchParams(location.search).get('onboarding');
    if (q !== null) { const c = CHAPTERS.find((k) => k.id === q), m = mission(q); if (m) this.start(CHAPTERS.find((k) => k.ids.includes(q))!, q); else this.start(c ?? CHAPTERS[0]); }
    else if (fresh || !saved.done) this.start(CHAPTERS.find((c) => c.id === saved.ch)!, saved.at, !fresh);
    else if (old) { this.save(); this.offer('새 튜토리얼: 과정마다 미션', true); }
  }

  private build() {
    const div = <T extends HTMLElement>(id: string, tag = 'div') => { const e = document.createElement(tag) as T; e.id = id; return e; };
    const el = (this.el = div('ob', 'section')); el.hidden = true; el.setAttribute('aria-label', '비행 훈련');
    el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="m"><div class="h"><span class="n"></span><span class="v"></span></div><div class="t" role="status"></div><div class="p" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>'
      + '<div class="b"><button type="button" class="r" aria-label="처음부터 다시 하기">다시</button><button type="button" class="s" aria-label="이것만 건너뛰고 다음으로">다음</button><button type="button" class="c" aria-label="이 과정을 건너뛰고 다음 과정으로">과정<br>스킵</button><button type="button" class="a" aria-label="튜토리얼 전체를 건너뛰고 자유 비행">전체<br>스킵</button></div>';
    const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    this.n = q('.n'); this.t = q('.t'); this.v = q('.v'); this.bar = q('.p'); this.cv = q<HTMLCanvasElement>('canvas');
    q('.r').addEventListener('click', () => this.redo());
    q('.s').addEventListener('click', () => this.next());
    q('.c').addEventListener('click', () => this.skipCourse());
    q('.a').addEventListener('click', () => this.skipAll());
    this.list = div('obl'); this.list.hidden = true; this.list.setAttribute('role', 'dialog'); this.list.setAttribute('aria-label', '비행 훈련 목록');
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') this.show(false); });
    this.veil = div('obv'); this.veil.setAttribute('aria-hidden', 'true');
    document.body.append(this.veil, el, this.list);
    for (const side of ['l', 'r'] as const) { // ghost thumbs, on the player's own sticks
      const base = document.querySelector(`.zone.${side} .base`);
      if (!base) continue;
      const cv = document.createElement('canvas'), d = Math.min(devicePixelRatio, 2); cv.className = 'ghost'; base.append(cv); cv.width = cv.height = 180 * d;
      this.ghosts.push({ side, cv, on: 0 });
    }
  }

  /** The mission list: every chapter with its missions and check marks. */
  show(v: boolean) {
    if (v === this.open) return;
    this.open = v; this.list.hidden = !v; this.unoffer();
    if (!v) { this.h.pause(this.wasPaused); return; }
    this.wasPaused = this.kept; this.h.pause(true);
    const L = this.list, ok = new Set(this.saved.ok); L.textContent = '';
    const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; to.append(e); return e; };
    const btn = (to: HTMLElement, cls: string, text: string, f: () => void) => { const b = add(to, 'button', cls, text); b.type = 'button'; b.addEventListener('click', f); return b; };
    const leave = (f: () => void) => () => { this.wasPaused = false; this.show(false); f(); };
    const top = add(L, 'div', 'top'); add(top, 'b', '', '튜토리얼'); add(top, 'span', 'c', `${CHAPTERS.reduce((n, c) => n + this.ids(c).filter((k) => ok.has(k)).length, 0)}/${CHAPTERS.reduce((n, c) => n + this.ids(c).length, 0)} 완료`);
    if (this.now || this.state === 'sum') btn(top, 'free', '전체 스킵', leave(() => this.skipAll()));
    btn(top, 'x', '닫기', () => this.show(false));
    const grid = add(L, 'div', 'grid');
    for (const c of CHAPTERS) {
      const box = add(grid, 'section', 'ch'), n = this.ids(c).filter((k) => ok.has(k)).length, h = add(box, 'div', 'hd'); box.classList.toggle('all', n === this.ids(c).length);
      add(h, 'b', '', `${c.extra ? '' : `${CORE.indexOf(c) + 1}. `}${c.name}`); add(h, 'span', 'c', `${n}/${this.ids(c).length}`); add(h, 'span', 'a', c.about);
      btn(h, 'go', n === 0 ? '시작' : n < this.ids(c).length ? '이어서' : '다시', leave(() => this.open1(c, n < this.ids(c).length ? this.ids(c).find((k) => !ok.has(k)) : undefined, n > 0 && n < this.ids(c).length)));
      const row = add(box, 'div', 'row');
      for (const k of this.ids(c)) { const b = btn(row, `q${ok.has(k) ? ' ok' : ''}${mission(k).task ? ' task' : ''}`, `${ok.has(k) ? '✓ ' : ''}${mission(k).task ? '미션: ' : ''}${titleFor(mission(k), this.h.device())}${this.saved.best[k] ? ` ${fmtTime(this.saved.best[k])}` : ''}`, leave(() => this.open1(c, k))); if (this.now?.id === k && this.ch === c) b.classList.add('at'); }
    }
    L.scrollTop = 0; L.querySelector<HTMLElement>('.go')?.focus({ preventScroll: true });
  }

  /** The same by the player's hand: the tutorial's first lesson has the suit check before it. */
  private open1(c: Chapter, id?: string, resume = false) { const go = () => this.start(c, id, resume); if (this.h.check && c === CORE[0] && (id ?? c.ids[0]) === c.ids[0]) this.h.check(go); else go(); }
  /** Begins a chapter, at a mission. resume: skip what is checked already. */
  start(c: Chapter, id = this.ids(c)[0], resume = false) { this.ch = c; this.again = !resume && this.ids(c).every((k) => this.saved.ok.includes(k)); this.go(id); }

  /** gate: how much of a mission's way is behind already (after a mishap). */
  go(id: string, retry = false, gate = 0, time = 0) {
    const m = mission(id), first = !this.now, from = resume(m, gate);
    this.unoffer(); this.now = m; this.state = 'fly'; this.best = this.idle = this.u = this.off = this.wrong = 0; this.strong = false; this.seen = ''; this.time = time;
    this.track.l.kills = 0;
    const arms = !!(m.drill ?? m.shoot); this.h.drill(m.drill ?? m.shoot ?? 'calm'); document.body.classList.toggle('quiet', !arms); // a lesson in flying: no targets, no weapon buttons
    if (retry || !this.h.fits(m)) { this.h.stage(m, from.start); this.wait = 1.2; if (!first || retry) this.blink(); }
    this.track.l.floor = this.h.floor(); this.track.begin(m); this.track.l.gate = from.gate;
    this.el.hidden = false; document.body.classList.add('training'); this.el.classList.remove('ok', 'warn', 'sum'); this.el.classList.toggle('task', !!m.task);
    this.saved.at = id; this.saved.ch = this.ch.id; this.saved.done = false; this.save();
    if (m.task && !retry) this.h.say(`미션: ${titleFor(m, this.h.device())}`);
  }
  private time = 0; // s this mission has been flown
  /** Forgets all progress and starts at the first mission, as on a first visit. */
  restart() { if (this.open) { this.wasPaused = false; this.show(false); } this.now = null; this.saved = load(null, false).saved; this.open1(CORE[0]); }
  redo() { if (this.state === 'sum') this.start(this.ch); else if (this.now) this.go(this.now.id, true); }
  private blink() { this.veil.classList.remove('on'); void this.veil.offsetWidth; this.veil.classList.add('on'); }
  private extra: { ids: string[]; then: () => void } | null = null;
  /** A few lessons just before a mission, then back to it. */
  practice(ids: string[], then: () => void) { const [id, ...rest] = ids.filter((k) => this.h.device() !== 'touch' || !mission(k).noTouch); if (!id) { then(); return; } this.start(CHAPTERS.find((c) => c.ids.includes(id))!, id); this.extra = { ids: rest, then }; this.el.classList.add('extra'); }
  private extraOn(): boolean { const e = this.extra; if (!e) return false; const id = e.ids.shift(); if (id) { this.go(id); return true; } this.extra = null; this.end(); e.then(); return true; }
  /** The next lesson of the course (without a check mark, unless the course is flown again), or its summary. */
  next() {
    if (this.extraOn()) return; if (this.state === 'sum') { this.skipCourse(); return; }
    const i = this.ids(this.ch).indexOf(this.now?.id ?? ''), n = this.ids(this.ch).find((k, j) => j > i && (this.again || !this.saved.ok.includes(k)));
    if (n) this.go(n); else this.summary();
  }
  /** On to the next course, whatever is left of this one. */
  skipCourse() { if (this.extra) { this.extra.ids.length = 0; this.extraOn(); return; } const c = this.nextChapter(); if (c) { this.h.say(`${CORE.indexOf(c) + 1}. ${c.name}`); this.start(c, this.ids(c).find((k) => !this.saved.ok.includes(k)), true); } else this.end(); }
  /** Out of the tutorial, into free flight. It stays in the settings. */
  skipAll() { if (this.extra) { this.extra.ids.length = 0; this.extraOn(); return; } this.end(); this.h.say('자유 비행. 튜토리얼은 설정에 있습니다'); }
  private nextChapter() { const left = (c: Chapter) => this.ids(c).some((k) => !this.saved.ok.includes(k)), i = CORE.indexOf(this.ch); return i < 0 ? undefined : CORE.slice(i + 1).find(left); }
  private summary() {
    const n = this.ids(this.ch).filter((k) => this.saved.ok.includes(k)).length, c = this.nextChapter(), all = n === this.ids(this.ch).length;
    this.now = null; this.state = 'sum'; this.stateT = c ? 7 : 15; this.h.drill(null); this.hints(null); this.seen = '';
    this.el.classList.toggle('ok', all); this.el.classList.remove('warn', 'task'); this.el.classList.add('sum');
    this.put(this.n, `${this.ch.name} 과정 ${all ? '완료' : '끝'}`); this.put(this.v, `${n}/${this.ids(this.ch).length}`);
    this.put(this.t, c ? `다음은 ${CORE.indexOf(c) + 1}번째 과정, ${c.name}입니다. 곧 시작합니다.` : CORE.every((q) => this.ids(q).every((k) => this.saved.ok.includes(k))) ? '튜토리얼을 모두 마쳤습니다. 자유롭게 비행하세요.' : '여기까지입니다. 남은 과정은 설정의 튜토리얼 목록에 있습니다.');
    this.fill(n / this.ids(this.ch).length); this.saved.done = true; this.save();
  }
  end() {
    this.extra = null; this.el.classList.remove('extra'); this.now = null; this.state = 'fly'; this.wait = 0; this.saved.done = true; this.save(); this.h.drill(null);
    this.el.hidden = true; document.body.classList.remove('training', 'quiet'); this.hints(null);
  }

  private offer(text: string, once: boolean) {
    if (this.chip || this.h.off) return;
    const c = (this.chip = document.createElement('div')); c.id = 'obc'; c.innerHTML = `<span></span><button type="button">목록</button>${once ? '<button type="button" aria-label="닫기">✕</button>' : ''}`;
    c.querySelector('span')!.textContent = text; c.dataset.once = once ? '1' : '';
    const [go, no] = c.querySelectorAll('button');
    go.addEventListener('click', () => this.show(true)); no?.addEventListener('click', () => this.unoffer());
    document.body.append(c);
  }
  private unoffer() { this.chip?.remove(); this.chip = null; }
  private save() { this.h.store.set('training', JSON.stringify(this.saved)); }
  private put(e: HTMLElement, s: string) { if (this.shown.get(e) !== s) { this.shown.set(e, s); e.textContent = s; } }
  private fill(f: number) {
    const pc = Math.round(Math.max(0, Math.min(1, f)) * 100);
    if (this.bar.dataset.v === String(pc)) return;
    this.bar.dataset.v = String(pc); (this.bar.firstElementChild as HTMLElement).style.transform = `scaleX(${pc / 100})`;
    this.bar.setAttribute('aria-valuenow', String(pc));
  }
  /** Glow on the real buttons the mission needs now. */
  private hints(p: Pose | null) {
    const on = (q: string, v: boolean) => document.querySelector(q)?.classList.toggle('obhint', v), chest = this.now?.shoot === 'chest';
    on('.takeoff', !!p?.to); on('.trig.lt', !!p?.lt || (!!p?.rt && !chest)); on('.trig.rt', !!(p?.lt || p?.rt)); on('.trig.rk', !!p?.rk); on('.msl', !!p?.ms);
    if (!p) for (const k of this.ghosts) { k.on = 0; k.cv.style.opacity = '0'; }
  }
  private ding() {
    try {
      const c = (this.tone ??= new AudioContext()), t = c.currentTime;
      [880, 1318].forEach((f, i) => {
        const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.type = 'sine';
        g.gain.setValueAtTime(0, t + i * 0.09); g.gain.linearRampToValueAtTime(0.12, t + i * 0.09 + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.09 + 0.25);
        o.connect(g).connect(c.destination); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.3);
      });
    } catch { /* no sound */ }
  }

  /** After the suit was placed: hands still on the sticks from before do nothing until they are lifted (1.2 s at most). */
  hands(inp: Input, dt: number): Input {
    if (this.wait <= 0) return inp;
    this.wait -= dt;
    if (Object.values(inp).every((v) => Math.abs(v) < 0.06)) this.wait = 0;
    return ZERO_INPUT;
  }
  /** After every physics step. */
  tick() { if (this.now && this.state === 'fly') this.track.tick(); }
  /** The stage of a mission's way that is next, for the picture in the world and the HUD. */
  get way() { return this.now?.course && this.state === 'fly' ? { gates: this.now.course, at: this.track.l.gate } : null; }
  /** The place to defend. */
  get base() { return this.now?.defend && this.state === 'fly' ? this.now.defend : null; }
  /** A target was hit with this attack. */
  hit(by: Kind) {
    const m = this.now; if (!m || this.state !== 'fly') return;
    if (m.task) this.track.l.kills++; else if (m.shoot === by) { if (!m.moving || this.h.suit.vel.length() > 5) this.track.l.kills++; else { this.wrong = 3; this.wrongBy = null; } } else if (m.shoot) { this.wrong = 3; this.wrongBy = by; }
  }
  private wrongBy: Kind | null = 'beam'; // null: right weapon, but standing still

  /** Once per drawn frame. */
  update(dt: number, paused: boolean) {
    if (!this.open) this.kept = paused;
    if (!this.now && this.state !== 'sum') { // off: a way back in while paused
      if (paused && !this.chip && !this.open) this.offer('튜토리얼', false);
      else if (!paused && this.chip && !this.chip.dataset.once) this.unoffer();
      return;
    }
    if (paused) return;
    const inp = this.h.input();
    if (this.state === 'sum') { if ((this.stateT -= dt) <= 0) { if (this.nextChapter()) this.skipCourse(); else this.end(); } else this.draw(dt, inp); return; }
    const m = this.now!, l = this.track.l, task = !!m.task;
    if (this.state === 'done') { if ((this.stateT -= dt) <= 0) this.next(); else this.draw(dt, inp); return; }
    if (this.state === 'lost') { if ((this.stateT -= dt) <= 0) { const k = l.kills, over = l.missed > (m.miss ?? Infinity) || (m.defend && l.leaks >= m.defend.leaks); this.go(m.id, true, over ? 0 : l.gate, over ? 0 : this.time); if (!over) l.kills = k; } return; }
    this.time += dt; if (m.defend) l.leaks = this.h.leaks();
    l.floor = this.h.floor(); l.lock = this.h.lock(); l.locks = this.h.locks(); l.sniped = this.h.sniped();
    const [value, goal, label] = m.now(l), f = value / goal;
    if (value >= goal) {
      this.state = 'done'; this.stateT = 1.2; this.el.classList.add('ok'); this.el.classList.remove('warn'); this.hints(null);
      if (!this.saved.ok.includes(m.id)) this.saved.ok.push(m.id);
      let note = ''; if (task) { const b = this.saved.best[m.id]; note = ` ${fmtTime(this.time)}${l.missed ? `, 놓친 고리 ${l.missed}개` : ''}${b && this.time < b ? '. 새 기록!' : ''}`; if (!b || this.time < b) this.saved.best[m.id] = this.time; }
      this.save();
      this.stateT = task ? 3 : 1.2; this.put(this.t, `✓ ${task ? '미션 ' : ''}완료${note}`); this.put(this.v, /^[\d.]+\/[\d.]+/.test(label) ? label.replace(/^[\d.]+(?=\/([\d.]+))/, '$1') : ''); this.fill(1);
      this.ding(); navigator.vibrate?.(40);
      return;
    }
    // Wrong mode, crash or a figure gone wrong: a word, then from the start again.
    this.off = this.track.lost() ? this.off + dt : 0;
    if (this.off > 0.8) { this.state = 'lost'; this.stateT = 1; this.el.classList.add('warn'); this.hints(null); this.put(this.t, m.defend && l.leaks >= m.defend.leaks ? '기지가 뚫렸습니다. 처음부터 다시 막아 볼게요.' : l.missed > (m.miss ?? Infinity) ? '고리를 많이 놓쳤습니다. 처음부터 다시 가 볼게요.' : l.gate ? '괜찮아요. 마지막 지점에서 이어 갈게요.' : '괜찮아요. 처음 자리에서 다시 해 볼게요.'); return; }
    // Stuck: nothing gained for 8 s (14 s with targets) = the longer hint, and the card asks for attention.
    if (f > this.best + 0.01) { this.best = f; this.idle = 0; this.strong = false; } else this.idle += dt;
    if (this.idle > (m.shoot || task ? 14 : 8)) this.strong = true;
    this.wrong = Math.max(0, this.wrong - dt);
    const part = phaseOf(m, l, inp), dev = this.h.device(), key = `${m.id}${part}${this.strong}${dev}${dev === 'pad' ? this.h.pad() : ''}${this.wrong > 0}`;
    if (key !== this.seen) {
      if (part !== this.part) this.idle = 0;
      this.seen = key; this.part = part; this.hints(m.demo[part][1]);
      this.put(this.n, `${this.ch.extra ? '' : `${CORE.indexOf(this.ch) + 1}. `}${task ? '미션' : `${this.ch.name} ${this.ids(this.ch).indexOf(m.id) + 1}/${this.ids(this.ch).length}`} · ${titleFor(m, dev)}`); // short, for small phones
      this.put(this.t, this.wrong > 0 ? this.wrongBy === null ? '멈춰서 맞혔습니다. 날면서 맞혀야 셉니다.' : `방금은 ${NAMES[this.wrongBy]}입니다. 이번엔 ${NAMES[m.shoot!]}${m.shoot === 'missile' ? '로' : '으로'} 맞히세요.` : this.strong ? tipFor(m, dev, this.h.pad()) : sentence(m, part, dev, this.h.pad()));
      this.el.classList.toggle('warn', this.strong || this.wrong > 0);
    }
    this.put(this.v, label); this.fill(f);
    this.draw(dt, inp);
  }

  // --- Pictures ---
  private draw(dt: number, inp: Input) {
    this.u += dt;
    if ((this.odd = !this.odd)) return; // 30 pictures a second are enough
    const d = Math.min(devicePixelRatio, 2), W = this.cv.clientWidth, H = this.cv.clientHeight, m = this.state === 'fly' ? this.now : null;
    if (!W) return;
    if (this.cv.width !== Math.round(W * d)) { this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); }
    const c = this.cv.getContext('2d')!, k = H / 60;
    c.setTransform(d * k, 0, 0, d * k, 0, 0); c.clearRect(0, 0, W / k, 60); c.lineCap = c.lineJoin = 'round';
    if (!m) { c.strokeStyle = GREEN; c.lineWidth = 5; c.beginPath(); c.moveTo(66, 30); c.lineTo(80, 43); c.lineTo(104, 15); c.stroke(); return; } // check mark
    // The film: all parts in their order and length. Reduced motion: a still of the part to do now.
    const want = m.demo[this.part]?.[1] ?? {}, plain = !Object.keys(want).length, D = m.course ? ([[3, want]] as typeof m.demo) : m.demo, L = demoLength(D), dev = this.h.device(), u = this.u % L;
    let at = 0, t0 = 0; while (at < D.length - 1 && u >= t0 + D[at][0]) t0 += D[at++][0];
    const p = poseAt(D, this.u, this.pose, m.snap); if (this.h.calm) { Object.assign(p, ZERO_INPUT, want); at = this.part; }
    this.charge = (u - t0) / cfg.takeoffHold;
    const art = m.art, still = !D.some(([, q]) => Object.keys(q).length), any = (f: (q: Pose) => boolean) => D.some(([, q]) => f(q));
    if (m.course && plain) { this.gate(c, m.course[Math.min(this.track.l.gate, m.course.length - 1)].kind === 'ring'); this.arrow(c, 136, 30); }
    else if ((art === 'hunt' && plain) || (m.shoot && m.shoot !== 'rocket' && this.part === 0)) { this.aim(c, this.u); this.arrow(c, 136, 30); }
    else {
      const press = D.map((_, i) => (dev === 'key' && !m.shoot ? pcPart(m, m.course ? Math.min(this.track.l.gate, m.course.length - 1) : i) : undefined));
      if (dev === 'key' && !m.shoot) this.keys(c, press[at] ?? press[this.part]);
      else if (any((q) => !!(q.lt || q.rt || q.rk || q.ms)) || (any((q) => !!q.to) && !any((q) => !!q.ly))) this.buttons(c, p, dev, inp, D.find(([, q]) => q.to || q.lt || q.rt || q.rk || q.ms)![1]);
      else for (const side of ['l', 'r'] as const) this.stick(c, side === 'l' ? 29 : 85, 28, 24, p[`${side}x`], p[`${side}y`], inp[`${side}x`], inp[`${side}y`], still || !any((q) => !!(q[`${side}x`] || q[`${side}y`])) ? null : handOk(want, m.need, inp, side) ?? true);
      if (dev !== 'key' && p.to && any((q) => !!q.ly)) { c.fillStyle = GREEN; c.font = '700 9px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(dev === 'pad' ? this.h.pad() === 'ps' ? '✕' : 'A' : 'TAKE OFF', 85, 31); }
      drawArt(c, art, 141, 29, this.h.calm ? 0.6 : (this.u % 1.2) / 1.2, p, this.h.calm ? 0.7 : u / L, at);
    }
    // Timing of the parts: one bar per part, as long as it takes; the cursor runs with the film, the part to do now is bright.
    if (!m.course && D.filter(([, q]) => Object.keys(q).length).length > 1 || (!m.course && m.phase)) {
      let x = 6; const w = 104 / L;
      D.forEach(([t, q], i) => { const n = t * w, on = Object.keys(q).length > 0; c.fillStyle = i === this.part ? GREEN : on ? 'rgba(127,255,159,.35)' : 'rgba(255,255,255,.16)'; c.fillRect(x, 56, Math.max(1, n - 1.5), 3); x += n; });
      c.fillStyle = '#fff'; c.fillRect(6 + (this.h.calm ? t0 : u) * w - 0.75, 54.5, 1.5, 5.5);
    }
    this.thumbsOver(d, dev, want, m.need, inp, p);
  }
  /** Ghost thumbs over the real sticks: gone while that hand is right. Shorter than the real throw, to stay off the HUD readouts. */
  private thumbsOver(d: number, dev: Device, w: Pose, need: number, inp: Input, p: Input) {
    if (dev !== 'touch') { for (const q of this.ghosts) if (q.on) { q.on = 0; q.cv.style.opacity = '0'; } return; }
    for (const q of this.ghosts) {
      const on = handOk(w, need, inp, q.side) === false ? 1 : 0;
      if (on !== q.on) { q.on = on; q.cv.style.opacity = String(on); }
      if (!on) continue;
      const gc = q.cv.getContext('2d')!; gc.setTransform(d, 0, 0, d, 0, 0); gc.clearRect(0, 0, 180, 180); gc.lineCap = 'round';
      const x = (w[`${q.side}x`] ?? 0) * 40, y = -(w[`${q.side}y`] ?? 0) * 40, a = Math.atan2(y, x);
      gc.strokeStyle = this.strong ? AMBER : GREEN; gc.fillStyle = gc.strokeStyle; gc.lineWidth = 3; gc.setLineDash([5, 6]);
      gc.beginPath(); gc.moveTo(90, 90); gc.lineTo(90 + x, 90 + y); gc.stroke(); gc.setLineDash([]);
      gc.beginPath(); gc.arc(90 + x, 90 + y, 17, 0, 7); gc.stroke();
      head(gc, 90 + x + Math.cos(a) * 17, 90 + y + Math.sin(a) * 17, a, 8);
      gc.globalAlpha = 0.4; gc.beginPath(); gc.arc(90 + p[`${q.side}x`] * 40, 90 - p[`${q.side}y`] * 40, 14, 0, 7); gc.fill(); gc.globalAlpha = 1;
    }
  }
  private stick(c: CanvasRenderingContext2D, x: number, y: number, r: number, px: number, py: number, ux: number, uy: number, ok: boolean | null) {
    c.lineWidth = 1.5; c.strokeStyle = ok === null ? 'rgba(200,255,215,.25)' : DIM;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
    if (ok === null) return;
    c.beginPath(); c.moveTo(x - 3, y); c.lineTo(x + 3, y); c.moveTo(x, y - 3); c.lineTo(x, y + 3); c.stroke();
    const m = r - 7, tx = x + px * m, ty = y - py * m, len = Math.hypot(px, py);
    if (len > 0.15) { const a = Math.atan2(-py, px); c.strokeStyle = c.fillStyle = GREEN; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke(); head(c, x + Math.cos(a) * (r - 1), y + Math.sin(a) * (r - 1), a, 6); }
    c.fillStyle = 'rgba(127,255,159,.55)'; c.beginPath(); c.arc(tx, ty, 8, 0, 7); c.fill();
    if (Math.hypot(ux, uy) > 0.02) { c.lineWidth = 2.5; c.strokeStyle = ok ? GREEN : WHITE; c.beginPath(); c.arc(x + ux * m, y - uy * m, 5, 0, 7); c.stroke(); } // the player's own thumb
  }
  /** Keyboard: W A S D, Shift, one more key, and the mouse; what this part wants is lit, what is pressed has a white rim. */
  private keys(c: CanvasRenderingContext2D, w?: PcPart) {
    const want = new Set<string>(w?.on), held = this.h.acts(), on01 = this.u % 1 < 0.75 || this.h.calm;
    const cap = (t: string, a: string, x: number, y: number, wd = 15) => {
      const on = want.has(a) && on01, mine = held.has(a);
      c.fillStyle = on ? 'rgba(127,255,159,.5)' : 'rgba(255,255,255,.08)'; c.strokeStyle = mine ? WHITE : want.has(a) ? GREEN : DIM; c.lineWidth = mine ? 2.2 : 1.2;
      c.beginPath(); c.roundRect(x, y, wd, 15, 3); c.fill(); c.stroke();
      c.fillStyle = on || mine ? '#fff' : 'rgba(234,255,240,.7)'; c.font = '700 9.5px ui-monospace, Menlo, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + wd / 2, y + 8);
    };
    cap('W', 'fwd', 21, 2); cap('A', 'left', 4, 19); cap('S', 'back', 21, 19); cap('D', 'right', 38, 19); cap('Shift', 'boost', 4, 37, 34);
    const more = ([['V', 'loop'], ['X', 'stop'], ['Z', 'cut'], ['Q', 'rollL'], ['E', 'rollR'], ['C', 'down']] as const).find(([, a]) => want.has(a)) ?? (['C', 'down'] as const); cap('Space', 'up', 42, 37, 38); cap(more[0], more[1], 60, 19, 18);
    // the mouse: lit and swaying when it is to be moved
    const mv = w?.mouse ?? (w?.pitch ? [0, Math.sign(w.pitch)] : null), k = mv && !this.h.calm ? Math.sin(this.u * 3) * 3 : 0, x = 100 + (mv ? Math.sign(mv[0]) * Math.max(k, 0) : 0), y = 21 - (mv ? Math.sign(mv[1]) * Math.max(k, 0) : 0);
    c.lineWidth = 1.4; c.strokeStyle = mv ? GREEN : DIM; c.fillStyle = mv ? 'rgba(127,255,159,.35)' : 'rgba(255,255,255,.06)'; c.beginPath(); c.roundRect(x - 8, y - 12, 16, 24, 8); c.fill(); c.stroke(); c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x, y - 3); c.stroke();
    if (mv) { c.fillStyle = c.strokeStyle = GREEN; const a = Math.atan2(-mv[1], mv[0]); c.lineWidth = 2; c.beginPath(); c.moveTo(100 - Math.cos(a) * 9, 43 - Math.sin(a) * 3); c.lineTo(100 + Math.cos(a) * 7, 43 + Math.sin(a) * 3); c.stroke(); head(c, 100 + Math.cos(a) * 11, 43 + Math.sin(a) * 6, a, 5); }
  }
  private buttons(c: CanvasRenderingContext2D, p: Input, dev: Device, inp: Input, want: Pose) {
    const one = (t: string, x: number, w: number, on: boolean, mine: boolean, red = false) => {
      c.strokeStyle = mine ? WHITE : red ? '#ff8f8f' : GREEN; c.fillStyle = on ? (red ? 'rgba(255,107,107,.55)' : 'rgba(127,255,159,.5)') : 'rgba(255,255,255,.08)'; c.lineWidth = 2;
      c.beginPath(); c.roundRect(x, on ? 19 : 17, w, 26, 7); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = '700 11px ui-monospace, Menlo, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 2, (on ? 19 : 17) + 14);
    };
    if (want.to) {
      one(dev === 'touch' ? 'TAKE OFF' : dev === 'key' ? 'Space' : this.h.pad() === 'ps' ? '✕' : 'A', 6, 66, p.to > 0, inp.to > 0);
      const f = Math.min(this.h.suit.launchT > 0 ? this.h.suit.launchT / cfg.takeoffHold : p.to ? this.charge : 0, 1); // hold ring: the player's own charge first
      c.lineWidth = 4; c.strokeStyle = 'rgba(127,255,159,.25)'; c.beginPath(); c.arc(95, 30, 12, 0, 7); c.stroke();
      if (f > 0) { c.strokeStyle = GREEN; c.beginPath(); c.arc(95, 30, 12, -Math.PI / 2, -Math.PI / 2 + Math.max(0, f) * Math.PI * 2); c.stroke(); }
    } else if (want.ms) one(dev === 'touch' ? 'MISSILE' : dev === 'key' ? 'F' : PAD_NAMES[this.h.pad()].lb, 22, 70, p.ms > 0, inp.ms > 0, true);
    else if (want.rk) one(dev === 'touch' ? 'ROCKET' : dev === 'key' ? '우클릭' : PAD_NAMES[this.h.pad()].rb, 24, 66, p.rk > 0, inp.rk > 0, true);
    else if (dev === 'key') { const both = !!want.lt && !!want.rt; one(both ? 'R' : '좌클릭', 22, 70, p.rt > 0, both ? inp.lt > 0 && inp.rt > 0 : inp.lt > 0 || inp.rt > 0, true); }
    else {
      const [a, b] = dev === 'touch' ? ['BEAM', 'BEAM'] : [PAD_NAMES[this.h.pad()].lt, PAD_NAMES[this.h.pad()].rt];
      one(a, 6, 46, p.lt > 0, inp.lt > 0, true); one(b, 60, 46, p.rt > 0, inp.rt > 0, true);
    }
  }
  /** The aim circle: a yellow target slides in, the ring fills in a second, the box turns red. */
  private aim(c: CanvasRenderingContext2D, u: number) {
    const t = this.h.calm ? 2.6 : u % 3.4, s = Math.min(1, t / 1), e = 1 - (1 - s) * (1 - s), x = 104 - 44 * e, y = 14 + 16 * e, live = this.h.lock(), f = live > 0 ? live : Math.max(0, Math.min(1, t - 1.1));
    c.lineWidth = 1.5; c.strokeStyle = GREEN; c.beginPath(); c.arc(60, 30, 5, 0, 7); c.moveTo(38, 30); c.lineTo(52, 30); c.moveTo(68, 30); c.lineTo(82, 30); c.stroke();
    const red = this.h.locks() > 0 || (live === 0 && f >= 1);
    c.fillStyle = AMBER; c.fillRect(x - 3, y - 3, 6, 6);
    if (f > 0) { c.lineWidth = 2; c.strokeStyle = red ? '#ff5050' : GREEN; c.strokeRect(x - 10, y - 10, 20, 20); }
    c.lineWidth = 3; c.strokeStyle = 'rgba(127,255,159,.2)'; c.beginPath(); c.arc(60, 30, 23, 0, 7); c.stroke();
    if (f > 0) { c.strokeStyle = red ? '#ff5050' : GREEN; c.beginPath(); c.arc(60, 30, 23, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); c.stroke(); }
  }
  /** The next stage of the way: a ring that comes closer, or a column of light. */
  private gate(c: CanvasRenderingContext2D, ring: boolean) {
    const k = this.h.calm ? 0.6 : (this.u % 1.6) / 1.6; c.strokeStyle = c.fillStyle = GREEN;
    if (ring) for (const f of [k, (k + 0.5) % 1]) { c.globalAlpha = Math.sin(f * Math.PI); c.lineWidth = 1.5 + 2.5 * f; c.beginPath(); c.ellipse(56, 30, 6 + 22 * f, 6 + 22 * f, 0, 0, 7); c.stroke(); }
    else { c.globalAlpha = 0.25 + 0.2 * Math.sin(k * 6.28); c.fillRect(44, 4, 24, 42); c.globalAlpha = 1; c.lineWidth = 2.5; c.beginPath(); c.ellipse(56, 46, 20, 6, 0, 0, 7); c.stroke(); }
    c.globalAlpha = 1;
  }
  /** Way to the closest target: arrow (up = ahead) and distance. */
  private arrow(c: CanvasRenderingContext2D, x: number, y: number) {
    const n = this.h.near(); if (!n) return;
    c.save(); c.translate(x, y - 8); c.rotate(n.right); c.fillStyle = AMBER;
    c.beginPath(); c.moveTo(0, -17); c.lineTo(11, 11); c.lineTo(0, 5); c.lineTo(-11, 11); c.closePath(); c.fill(); c.restore();
    c.fillStyle = '#fff'; c.font = '700 11px ui-monospace, Menlo, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(`${n.d < 1000 ? `${Math.round(n.d / 10) * 10}m` : `${(n.d / 1000).toFixed(1)}km`}${n.up > 25 ? '↑' : n.up < -25 ? '↓' : ''}`, x, y + 21);
  }
}

function head(c: CanvasRenderingContext2D, x: number, y: number, a: number, r: number) { // arrow head, tip at x, y
  c.beginPath(); c.moveTo(x, y); c.lineTo(x - r * Math.cos(a - 0.6), y - r * Math.sin(a - 0.6)); c.lineTo(x - r * Math.cos(a + 0.6), y - r * Math.sin(a + 0.6)); c.closePath(); c.fill();
}
const line = (c: CanvasRenderingContext2D, ...p: number[]) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
/** Little suit from behind (screen right = its right). */
function back(c: CanvasRenderingContext2D, arm: number, plume: number) {
  c.strokeStyle = WHITE; c.fillStyle = WHITE; c.lineWidth = 4; c.beginPath(); c.arc(0, -14, 3.6, 0, 7); c.fill();
  line(c, 0, -8, 0, 2); c.lineWidth = 3;
  for (const s of [-1, 1]) { line(c, 0, -7, s * 5, -6, s * (6 + 9 * arm), 3 - 5 * arm); line(c, 0, 2, s * 3, 9, s * 3.5, 16); if (plume > 0) { c.strokeStyle = '#6fd0ff'; line(c, s * 3.5, 19, s * 3.5, 19 + 7 * plume); c.strokeStyle = WHITE; } }
}
/** Little suit from its left... drawn facing right, upright; the caller turns it. */
function side(c: CanvasRenderingContext2D, stride: number, plume: number) {
  c.strokeStyle = WHITE; c.fillStyle = WHITE; c.lineWidth = 4.5; c.beginPath(); c.arc(0.5, -14, 3.6, 0, 7); c.fill();
  line(c, 0, -8, 0, 2); c.lineWidth = 3; line(c, 0, -6, -4 * stride - 1, 2); line(c, 0, 2, 5 * stride + 1, 9, 4 * stride, 16); line(c, 0, 2, -5 * stride, 9, -7 * stride, 15);
  if (plume > 0) { c.strokeStyle = '#6fd0ff'; line(c, 0, 19, 0, 19 + 8 * plume); }
}
const deg = Math.PI / 180;
type Pt = [x: number, y: number, a: number]; // a: rad clockwise from upright (90 deg = flying right)
/** Paths of the figures, seen from the side: where the suit is at 0..1 of the film. */
const PATHS: Partial<Record<Art, (t: number) => Pt>> = {
  loop: (t) => { const a = Math.min(1, t * 1.05) * Math.PI * 2; return [Math.sin(a) * 17, Math.cos(a) * 17 + 4, Math.PI / 2 - a]; },
  immel: (t) => { const a = Math.min(1, t / 0.6) * Math.PI, k = Math.max(0, t - 0.6) / 0.4; return [6 + Math.sin(a) * 14 - k * 26, 6 + Math.cos(a) * 14, Math.PI / 2 - a]; },
  push: (t) => [-22 + 40 * t, -16 + 34 * t * t, (90 + 50 * Math.min(1, t * 1.4)) * deg],
  vclimb: (t) => (t < 0.55 ? [-20 + 32 * Math.sin((t / 0.55) * 90 * deg), 18 - 16 * (1 - Math.cos((t / 0.55) * 90 * deg)), (90 - (t / 0.55) * 90) * deg] : [12, 2 - ((t - 0.55) / 0.45) * 20, 0]),
  over: (t) => (t < 0.3 ? [10, 20 - t * 60, 0] : [10 - 12 * (1 - Math.cos(((t - 0.3) / 0.7) * 170 * deg)), 2 - 14 * Math.sin(((t - 0.3) / 0.7) * 170 * deg), -((t - 0.3) / 0.7) * 170 * deg]),
  rocket: (t) => [0, 20 - 40 * t * t, 0],
  drop: (t) => (t < 0.25 ? [-18 + 60 * t, -16, 90 * deg] : [-3 + 6 * (t - 0.25), -16 + 60 * (t - 0.25) ** 1.6, 90 * deg]),
  dive: (t) => [0, -18 + 34 * t, (90 + 85 * Math.min(1, t * 3)) * deg],
  relight: (t) => (t < 0.5 ? [-16, -18 + 48 * t, 90 * deg] : [-16 + 66 * (t - 0.5), 6 - 16 * (t - 0.5), 85 * deg]),
  gcas: (t) => (t < 0.55 ? [-22 + 36 * t, -16 + 50 * t, 125 * deg] : [-2 + 50 * (t - 0.55), 11.5 - 14 * (t - 0.55), 85 * deg]),
};
/** What the suit does: the figure plus one green arrow. k: 0..1 quick loop; t: 0..1 of the film; at: its part. */
function drawArt(c: CanvasRenderingContext2D, a: Art, x: number, y: number, k: number, p: Input, t: number, at: number) {
  c.save(); c.translate(x, y);
  const on = Math.min(1, Math.hypot(p.lx, p.ly, p.rx, p.ry) * 2 + p.to), s = Math.sin(k * Math.PI * 2);
  const go = (x0: number, y0: number, x1: number, y1: number) => { const an = Math.atan2(y1 - y0, x1 - x0), m = 0.35 + 0.65 * k; c.globalAlpha = 0.35 + 0.65 * k; c.strokeStyle = c.fillStyle = GREEN; c.lineWidth = 2.5; const ex = x0 + (x1 - x0) * m, ey = y0 + (y1 - y0) * m; line(c, x0, y0, ex, ey); head(c, ex + Math.cos(an) * 4, ey + Math.sin(an) * 4, an, 8); c.globalAlpha = 1; };
  const curve = (l = false) => { // seen from above, drawn in front of the feet: to the right (l: left)
    c.save(); if (l) c.scale(-1, 1); c.strokeStyle = c.fillStyle = GREEN; c.lineWidth = 2.5; const e = Math.PI * (0.95 - 0.85 * (0.3 + 0.7 * k));
    c.beginPath(); c.ellipse(0, 19, 18, 6, 0, Math.PI * 0.95, e, true); c.stroke(); head(c, 18 * Math.cos(e) + 3, 19 + 6 * Math.sin(e) - 2, -0.6, 8); c.restore();
  };
  const at2 = (dx: number, dy: number, r: number, f: () => void) => { c.save(); c.translate(dx, dy); c.rotate(r); f(); c.restore(); };
  const floor = (yy: number, x0 = -22, x1 = 22) => { c.strokeStyle = DIM; c.lineWidth = 2; line(c, x0, yy, x1, yy); };
  const ring = (r: number, f0: number, cc = GREEN) => { c.strokeStyle = cc; c.lineWidth = 2.5; c.beginPath(); c.arc(0, -4, r, -Math.PI / 2, -Math.PI / 2 + f0); c.stroke(); };
  const path = PATHS[a];
  if (path) {
    c.strokeStyle = 'rgba(127,255,159,.35)'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i <= 32; i++) { const [px, py] = path(i / 32); if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.stroke();
    c.strokeStyle = GREEN; c.beginPath(); for (let i = 0; i <= 32; i++) { const [px, py] = path((i / 32) * t); if (i) c.lineTo(px, py); else c.moveTo(px, py); } c.stroke();
    const [px, py, r] = path(t), lit = a !== 'dive' && !(a === 'drop' && at > 0) && !(a === 'relight' && at === 0);
    c.save(); c.translate(px, py); c.rotate(r); c.scale(0.62, 0.62); side(c, 0, lit ? 1 : 0); c.restore();
    if (a === 'gcas') floor(26, -24, 26);
  }
  else if (a === 'fwd') { at2(-8, 0, 28 * deg * on, () => side(c, 0, 0.6)); go(8, 4, 21, 4); }
  else if (a === 'back') { at2(8, 0, -20 * deg * on, () => side(c, 0, 0.6)); go(-8, 4, -21, 4); }
  else if (a === 'side') { at2(6, 0, -18 * deg * on, () => back(c, 0.2, 0.6)); go(-8, 2, -22, 2); }
  else if (a === 'yaw') { at2(0, -7, 0, () => back(c, 0.2, 0)); curve(); }
  else if (a === 'flat') { at2(0, -7, 0, () => back(c, 0.5, 0)); curve(true); }
  else if (a === 'up' || a === 'down') { // straight up / down on the palms
    const up = a === 'up'; at2(-6, up ? 1 - 6 * k * on : -6 + 6 * k * on, 0, () => { back(c, 0, up ? 0.35 : 0.5); c.strokeStyle = '#6fd0ff'; c.lineWidth = 3; for (const q of [-1, 1]) line(c, q * 6, 6, q * 6, 6 + (up ? 6 + 9 * on : 4)); });
    if (up) go(17, 14, 17, -16); else { go(17, -14, 17, 14); floor(28); }
  }
  else if (a === 'kick' || a === 'launch') { const wait = a === 'kick' ? at === 1 : p.to > 0; at2(-6, wait ? 3 : -5, 0, () => back(c, wait && a === 'kick' ? 0.6 : 0.2, wait ? 0.3 : 1.2)); if (!wait) go(17, 14, 17, -18); if (a === 'launch') floor(27); }
  else if (a === 'jump') { at2(-4, 4 - (at === 2 ? 14 * Math.sin(Math.min(1, t * 2.2 - 0.9) * Math.PI) : 0), 0, () => side(c, 0, 0)); floor(23); if (at === 2) go(16, 14, 16, -8); }
  else if (a === 'walk' || a === 'run') { const r = a === 'run'; at2(-6, 3, (r ? 18 : 8) * deg, () => side(c, s * (r ? 1.4 : 1), 0)); go(8, 2, 22, 2); floor(22); if (r) { c.strokeStyle = GREEN; c.lineWidth = 2; for (const yy of [-8, 0, 8]) line(c, -20 - 4 * k, yy, -14 - 4 * k, yy); } }
  else if (a === 'runoff') { const f = Math.max(0, t - 0.62) / 0.38; at2(-14 + 26 * t, 4 - 22 * f, (16 + 60 * f) * deg, () => { c.scale(0.8, 0.8); side(c, f ? 0 : s, f ? 1.2 : 0); }); floor(20); if (f > 0) go(14, 14, 24, -2); }
  else if (a === 'cruise') { at2(-4, 0, (15 + 65 * on) * deg, () => side(c, 0, 1)); go(10, -16, 24, -16); }
  else if (a === 'speed' || a === 'brake') {
    const b = a === 'brake'; at2(4, 2, 85 * deg, () => side(c, 0, b ? 0.2 : 0.6 + 1.2 * on)); c.lineWidth = 2;
    if (b) { c.strokeStyle = '#ff8f8f'; c.globalAlpha = on; line(c, 9, -4, 4, -16); line(c, 3, -4, -3, -15); c.globalAlpha = 1; go(-6, 20, -20, 20); }
    else { c.strokeStyle = GREEN; for (const [i, yy] of [-16, -9, 13, 20].entries()) { const q = ((k + i * 0.27) % 1) * 30; c.globalAlpha = on; line(c, 20 - q, yy, 10 - q, yy); } c.globalAlpha = 1; }
  }
  else if (a === 'turn') { at2(-3, -6, 38 * deg * on, () => back(c, 0.6, 0)); curve(); }
  else if (a === 'tilt') { at2(3, -6, -60 * deg * on, () => back(c, 0.6, 0)); curve(true); }
  else if (a === 'stop') { at2(-4, 0, -14 * deg * on, () => side(c, 0, 0.8)); c.strokeStyle = '#ff8f8f'; c.lineWidth = 3; line(c, 14, -12, 14, 12); line(c, 20, -12, 20, 12); }
  else if (a === 'wheel') { const g = (p.ly - p.ry) / 1.8; ring(24, 6.3, 'rgba(127,255,159,.25)'); at2(0, -4, 65 * deg * g, () => { back(c, 0.7, 0); c.strokeStyle = c.fillStyle = GREEN; c.lineWidth = 2.5; if (Math.abs(g) > 0.2) head(c, Math.sign(g) * 4, -24, g > 0 ? 0 : Math.PI, 8); }); }
  else if (a === 'rollpull') { at2(-3, -5, 65 * deg * Math.min(1, at === 2 ? 1 : Math.max(0, (p.ly - p.ry) / 1.8)), () => back(c, 0.6, 0)); if (at === 2) curve(); }
  else if (a === 'barrel') { const r = p.ly >= p.ry ? 1 : -1, q = at === 2 ? k : 0; at2(0, -4, (at === 1 ? 40 * deg * on : q * 360 * deg) * r, () => back(c, 0.7, 0)); c.save(); c.scale(r, 1); ring(23, at === 2 ? 1 + q * 4.6 : 0.8); const e = -Math.PI / 2 + (at === 2 ? 1 + q * 4.6 : 0.8); c.fillStyle = GREEN; head(c, Math.cos(e) * 23, -4 + Math.sin(e) * 23, e + Math.PI / 2, 8); c.restore(); }
  else if (a === 'soft' || a === 'roof') { const f = a === 'roof', d = (f ? -10 : -8) + (f ? 12 : 14) * t; at2(0, d, 0, () => { c.scale(0.8, 0.8); back(c, 0, 0.4); c.strokeStyle = '#6fd0ff'; for (const q of [-1, 1]) line(c, q * 6, 6, q * 6, 11); }); if (f) { c.strokeStyle = WHITE; c.lineWidth = 2; c.strokeRect(-16, 17, 32, 13); } else floor(22); go(20, -14, 20, 8); }
  else if (a === 'hero') { const d = Math.min(1, k * 1.5); if (d < 1) at2(-2, -18 + 26 * d, 170 * deg * (1 - d), () => { c.scale(0.8, 0.8); side(c, 0, 0); }); else { c.strokeStyle = c.fillStyle = WHITE; c.lineWidth = 4; c.beginPath(); c.arc(4, 1, 3.6, 0, 7); c.fill(); line(c, 1, 6, -5, 12); c.lineWidth = 3; line(c, -5, 12, 2, 14, 0, 21); line(c, -5, 12, -10, 20, -16, 21); line(c, 1, 6, 7, 13, 8, 21); c.strokeStyle = GREEN; line(c, -22, 18, -26, 13); line(c, 18, 18, 23, 12); } floor(22, -26, 26); }
  else if (a === 'aim' || a === 'missile' || a === 'chest' || a === 'snipe') { // the box on the target, the shot, the shooter
    const f = p.lt > 0 || p.rt > 0 || p.rk > 0 || p.ms > 0, red = '#ff5050', dot = (dx: number, dy: number) => { c.fillStyle = AMBER; c.fillRect(dx - 2.5, dy - 2.5, 5, 5); };
    c.fillStyle = c.strokeStyle = WHITE; c.beginPath(); c.arc(-13, 12, 3.4, 0, 7); c.fill(); c.lineWidth = 4; line(c, -13, 18, -13, 28);
    c.strokeStyle = red; c.lineWidth = 2; const boxed = a !== 'snipe' || at === 2 || t > 0.45; if (boxed) c.strokeRect(4, -20, 17, 17);
    dot(12.5, -11.5);
    if (a === 'chest') { dot(3, -16); dot(21, -4); if (f) { c.strokeStyle = '#9fe8ff'; c.lineWidth = 2 + 5 * k; line(c, -11, 19, 10, -8); } }
    else if (a === 'missile') { if (at === 2) { c.setLineDash([3, 3]); c.strokeStyle = WHITE; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-12, 19); c.quadraticCurveTo(-6, -14, -12 + 22 * k, 19 - 28 * k); c.stroke(); c.setLineDash([]); c.fillStyle = WHITE; c.beginPath(); c.arc(-12 + 22 * k, 19 - 28 * k, 2.4, 0, 7); c.fill(); } }
    else if (a === 'snipe') { c.strokeStyle = GREEN; c.lineWidth = 1.5; if (f) { c.beginPath(); c.arc(12.5, -11.5, 15, 0, 7); c.stroke(); } if (boxed) { c.strokeStyle = red; c.strokeRect(1, -23, 23, 23); } if (at === 2) { c.strokeStyle = '#ffd9a0'; c.lineWidth = 2; line(c, -8, 16, 9, -8); } }
    else if (f) { c.strokeStyle = '#9fe8ff'; c.lineWidth = 3; line(c, -8, 19, 8 - 3 * (1 - k), -6); }
  }
  c.restore();
}
