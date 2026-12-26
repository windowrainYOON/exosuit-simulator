// Flight training: one short mission at a time, with an animated picture of the input, live progress, and at the end a
// free target practice (표적 제거 n/15). Reads the simulator, never changes it. The diagram poses are plain stick values;
// onboarding.test.ts flies every one of them through the physics, so a picture cannot show a wrong direction.
import { cfg } from './config';
import { type Input, type Suit, ZERO_INPUT } from './physics';

export type Device = 'touch' | 'key' | 'pad';
type Pose = Partial<Input>;
type Demo = [seconds: number, pose: Pose][];
type Art = 'fwd' | 'yaw' | 'up' | 'down' | 'walk' | 'launch' | 'cruise' | 'speed' | 'turn' | 'stop' | 'aim' | 'fire' | 'hunt';

/** What the missions look at. `best` values only grow, so jitter never takes progress back. */
export type Look = {
  suit: Suit; floor: number; // floor: height of the roof / ground / water under the suit
  lock: number; locks: number; // lock: 0..1 of the lock-on time on the best target; locks: targets locked now
  kills: number; launched: boolean; // since the mission began
  gone: number; turned: number; rise: number; from: number; // m from the start (best), rad turned (best), m climbed (best), start height over the floor
};
type Guide = { text: string; key?: string; // key: the sentence for a keyboard
  tip: string; demo: Demo; art: Art; need: number; snap?: boolean }; // snap: a flick, not a pull
export type Step = Guide & {
  id: string; group: string; title: string; mode: Suit['mode'] | 'any';
  now: (l: Look) => [value: number, goal: number, label: string]; // done at value >= goal
};

export const HUNT = 15;
const out = (v: number): Pose => ({ lx: -v, rx: v }), both = (v: number): Pose => ({ ly: v, ry: v });
const int = Math.floor;
const lean: Guide = { text: '양손을 끝까지 아래로 당겨 몸을 눕히세요.', key: 'Shift + S + K를 함께 누르고 계세요. 몸이 눕습니다.', tip: '끝까지 당긴 채 기다리세요. 빨라지면 순항으로 바뀝니다.', demo: [[0.5, {}], [2.6, both(-1)]], art: 'cruise', need: 0.9 };
const takeoff: Guide = { text: 'TAKE OFF를 0.5초 넘게 눌렀다 떼세요.', tip: '고리가 다 차면 손을 떼세요. 짧게 누르면 점프만 합니다.', demo: [[0.5, {}], [0.9, { to: 1 }], [1.2, {}]], art: 'launch', need: 1 };
const land: Guide = { text: '양손을 안쪽으로 조금 모으면 내려갑니다.', key: 'D + J를 누르고 계세요. 내려갑니다.', tip: '끝까지 모으면 추력이 꺼져 떨어집니다. 절반만 모으세요.', demo: [[0.5, {}], [2.2, out(-0.55)]], art: 'down', need: 0.3 };

export const STEPS: Step[] = [
  { id: 'fwd', group: '기본', title: '앞으로', mode: 'hover', art: 'fwd', need: 0.3, demo: [[0.5, {}], [2, both(-0.6)]],
    text: '양손을 함께 아래로 당기세요.', key: 'S + K를 누르고 계세요.', tip: '두 엄지를 같이 아래로 당기고 그대로 있으세요.',
    now: (l) => [l.gone, 15, `${int(l.gone)}/15 m`] },
  { id: 'yaw', group: '기본', title: '회전', mode: 'hover', art: 'yaw', need: 0.3, demo: [[0.5, {}], [2.2, { ly: -0.6, ry: 0.6 }]],
    text: '왼손은 아래, 오른손은 위로. 오른쪽으로 돕니다.', key: 'S + I를 누르고 계세요. 오른쪽으로 돕니다.', tip: '두 손을 서로 반대로 움직이고 그대로 있으세요.',
    now: (l) => [l.turned, Math.PI, `${int(l.turned * 57.3)}/180°`] },
  { id: 'up', group: '기본', title: '상승', mode: 'hover', art: 'up', need: 0.3, demo: [[0.5, {}], [2, out(0.6)]],
    text: '양손을 바깥으로 벌리세요.', key: 'A + L을 누르고 계세요.', tip: '왼손은 왼쪽, 오른손은 오른쪽으로 벌리고 있으세요.',
    now: (l) => [l.rise, 15, `${int(l.rise)}/15 m`] },
  { ...land, id: 'land', group: '기본', title: '착지', mode: 'hover',
    now: (l) => { const h = Math.max(0, l.suit.pos.y - cfg.comHeight - l.floor); return [l.suit.mode === 'ground' ? 1 : Math.min(0.99, 1 - h / Math.max(l.from, h, 1)), 1, `남은 높이 ${Math.ceil(h)} m`]; } },
  { id: 'walk', group: '기본', title: '걷기와 달리기', mode: 'ground', art: 'walk', need: 0.5, demo: [[0.5, {}], [2, { ly: 1 }]],
    text: '왼손을 위로 밀어 걷고, 끝까지 밀면 달립니다.', key: 'W로 걷고, Shift를 더하면 달립니다.', tip: '두 손을 한 번 떼고, 왼손만 위로 미세요. 오른손은 방향입니다.',
    now: (l) => [l.gone, 10, `${int(l.gone)}/10 m`] },
  { ...takeoff, id: 'takeoff', group: '기본', title: '이륙', mode: 'ground',
    now: (l) => [l.launched ? 1 : Math.min(0.99, l.suit.launchT / cfg.takeoffHold), 1, `${Math.min(l.suit.launchT, cfg.takeoffHold).toFixed(1)}/${cfg.takeoffHold}초`] },
  { ...lean, id: 'cruise', group: '순항', title: '순항 진입', mode: 'hover',
    now: (l) => { const v = Math.hypot(l.suit.vel.x, l.suit.vel.z); return [l.suit.mode === 'cruise' ? 1 : Math.min(0.99, v / cfg.cruiseEnterSpeed), 1, `${int(v * 3.6)}/${Math.round(cfg.cruiseEnterSpeed * 3.6)} km/h`]; } },
  { id: 'speed', group: '순항', title: '가속', mode: 'cruise', art: 'speed', need: 0.6, demo: [[0.6, {}], [2.4, out(1)]],
    text: '손을 뗐다가, 양손을 바깥으로 벌리세요.', key: '키를 뗐다가, Shift + A + L을 누르고 계세요.', tip: '끝까지 벌릴수록 빨라집니다. 220 km/h까지 유지하세요.',
    now: (l) => { const v = l.suit.vel.length() * 3.6; return [v, 220, `${int(v)}/220 km/h`]; } },
  { id: 'turn', group: '순항', title: '선회', mode: 'cruise', art: 'turn', need: 0.4, demo: [[0.5, {}], [2.4, { ry: -0.8 }]],
    text: '오른손만 아래로. 오른쪽으로 기울며 돕니다.', key: 'Shift + K만 누르세요. 오른쪽으로 기울며 돕니다.', tip: '왼손은 떼고 오른손만 아래로 당기세요. 왼손만 당기면 왼쪽입니다.',
    now: (l) => [l.turned, Math.PI / 2, `${int(l.turned * 57.3)}/90°`] },
  { id: 'lock', group: '표적', title: '락온', mode: 'any', art: 'aim', need: 1, demo: [[3, {}]],
    text: '화면 가운데 원을 노란 점에 1초 맞추세요.', tip: '화살표 쪽으로 몸을 돌리세요. 건물 뒤의 표적은 잡히지 않습니다.',
    now: (l) => [l.locks ? 1 : Math.min(0.99, l.lock), 1, l.locks ? '락온' : `${l.lock.toFixed(1)}/1.0초`] },
  { id: 'fire', group: '표적', title: '발사', mode: 'any', art: 'fire', need: 1, demo: [[0.6, {}], [0.7, { rt: 1 }], [0.6, {}], [0.7, { lt: 1 }]],
    text: '빨간 상자가 뜨면 FIRE를 누르고 있으세요.', tip: '상자가 빨간색일 때 누르세요. 가까운 표적은 맞을 때까지 떼지 마세요.',
    now: (l) => [l.kills, 1, `${Math.min(l.kills, 1)}/1`] },
  { id: 'hunt', group: '실전', title: '표적 제거', mode: 'any', art: 'hunt', need: 1, demo: [[3, {}]],
    text: '화살표를 따라가 락온하고 발사하세요.', tip: '화살표를 따라가 락온하고 발사하세요.',
    now: (l) => [l.kills, HUNT, `${Math.min(l.kills, HUNT)}/${HUNT}`] },
];

const relight: Guide = { text: '먼저 양손을 바깥으로 벌려 추력을 켜세요.', key: '먼저 Shift + A + L로 추력을 켜세요.', tip: '끝까지 벌리세요.', demo: [[0.3, {}], [1.6, out(0.9)]], art: 'up', need: 0.5 };
const stop: Guide = { text: '먼저 멈추세요. 양손을 빠르게 위로 끝까지.', key: '먼저 멈추세요. 키를 뗐다가 Shift + W + I를 한 번에.', tip: '손을 뗐다가, 양손을 한 번에 위로 튕기세요.', demo: [[1.1, {}], [0.6, both(1)], [0.6, {}]], art: 'stop', need: 0.95, snap: true };

/** What to do first when the suit is in the wrong mode for the mission (null: it fits). */
export function detour(s: Step, mode: Suit['mode'], water = false): Guide | null {
  if (s.mode === 'any' || mode === s.mode || mode === 'flip') return null;
  if (mode === 'fall') return relight;
  if (s.id === 'cruise' && mode === 'cruise') return null; // done
  if (s.id === 'land' && mode === 'ground') return null; // done
  if (mode === 'cruise') return stop;
  if (mode === 'ground') return { ...takeoff, text: '먼저 이륙하세요. TAKE OFF를 0.5초 넘게 눌렀다 떼세요.' };
  if (s.mode === 'ground') return { ...land, text: water ? '물 위에는 못 내립니다. 땅 위로 가세요.' : '먼저 착지하세요. 양손을 안쪽으로 조금.', key: water ? '물 위에는 못 내립니다. 땅 위로 가세요.' : '먼저 착지하세요. D + J를 누르고 계세요.' };
  return { ...lean, text: '먼저 순항으로. 양손을 끝까지 아래로.', key: '먼저 순항으로. Shift + S + K를 누르고 계세요.' };
}

/** What a keyboard player presses for a pose: letter keys give 0.4, with Shift the full stick (see input.ts). */
export function keysFor(p: Pose): { keys: string[]; shift: boolean } {
  const keys: string[] = [];
  const axis = (v: number | undefined, neg: string, pos: string) => { if (v) keys.push(v < 0 ? neg : pos); };
  axis(p.lx, 'A', 'D'); axis(p.ly, 'S', 'W'); axis(p.rx, 'J', 'L'); axis(p.ry, 'K', 'I');
  if (p.lt) keys.push('Q');
  if (p.rt) keys.push('E');
  if (p.to) keys.push('Space');
  return { keys, shift: [p.lx, p.ly, p.rx, p.ry].some((v) => Math.abs(v ?? 0) > 0.7) };
}
/** Stick values that a keyboard makes of a pose. */
export function keyPose(p: Pose): Pose {
  const a = keysFor(p).shift ? 1 : 0.4, o: Pose = { ...p };
  for (const k of ['lx', 'ly', 'rx', 'ry'] as const) if (p[k]) o[k] = Math.sign(p[k]!) * a;
  return o;
}

export const demoLength = (d: Demo) => d.reduce((s, [t]) => s + t, 0);
const EASE = 0.22;
/** Pose of a demo at time u (loops), eased between its keys. */
export function poseAt(d: Demo, u: number, to: Input = { ...ZERO_INPUT }, snap = false): Input {
  let t = u % demoLength(d), i = 0;
  while (i < d.length - 1 && t >= d[i][0]) t -= d[i++][0];
  const a = d[(i + d.length - 1) % d.length][1], b = d[i][1], k = Math.min(1, t / (snap ? 0.06 : EASE)), e = k * k * (3 - 2 * k);
  for (const n of Object.keys(to) as (keyof Input)[]) to[n] = n === 'to' || n === 'lt' || n === 'rt' ? b[n] ?? 0 : (a[n] ?? 0) + ((b[n] ?? 0) - (a[n] ?? 0)) * e;
  return to;
}
/** The pose the demo is about: its longest key with any input. */
export function goalPose(d: Demo): Pose { return d.filter(([, p]) => Object.keys(p).length).sort((a, b) => b[0] - a[0])[0]?.[1] ?? {}; }

/** Is this hand doing what the demo shows? null: the hand has nothing to do. */
export function handOk(g: Guide, inp: Input, side: 'l' | 'r'): boolean | null {
  const p = goalPose(g.demo), x = p[`${side}x`] ?? 0, y = p[`${side}y`] ?? 0;
  if (!x && !y) return null;
  const ok = (want: number, v: number) => !want || (Math.sign(v) === Math.sign(want) && Math.abs(v) >= g.need);
  return ok(x, inp[`${side}x`]) && ok(y, inp[`${side}y`]);
}

export type Hooks = {
  suit: Suit; input: () => Input; device: () => Device; kills: () => number;
  floor: () => number; lock: () => number; locks: () => number;
  near: () => { d: number; right: number; up: number } | null; // closest target: metres, angle right of the view (rad), metres above
  store: { get(k: string): string | null; set(k: string, v: string): void };
  calm: boolean;
};

const GREEN = '#7fff9f', DIM = 'rgba(200,255,215,.45)', WHITE = '#eafff0', AMBER = '#ffd24a';
const fmtTime = (s: number) => (s >= 60 ? `${int(s / 60)}분 ${int(s % 60)}초` : `${int(s)}초`);
type Saved = { i: number; kills: number; time: number; hunt: number; done: boolean };

export class Training {
  step = -1; // -1: off, STEPS.length: finished (summary)
  private done = 0; // > 0: seconds left of the "완료" state
  private saved: Saved = { i: 0, kills: 0, time: 0, hunt: 0, done: false };
  private look: Look;
  private ref = { x: 0, z: 0, y: 0, h: 0, kills: 0 };
  private turn = 0; private best = 0; private idle = 0; private u = 0; private odd = false; private saveT = 0; private sum = 0;
  private guide: Guide | null = null; private strong = false; private seen = '';
  private el!: HTMLElement; private menu!: HTMLElement; private chip: HTMLElement | null = null;
  private n!: HTMLElement; private t!: HTMLElement; private v!: HTMLElement; private bar!: HTMLElement; private nextB!: HTMLElement;
  private cv!: HTMLCanvasElement; private ghosts: { side: 'l' | 'r'; cv: HTMLCanvasElement; on: number }[] = [];
  private pose: Input = { ...ZERO_INPUT }; private tone: AudioContext | null = null; private shown = new Map<HTMLElement, string>();

  constructor(private h: Hooks) {
    this.look = { suit: h.suit, floor: 0, lock: 0, locks: 0, kills: 0, launched: false, gone: 0, turned: 0, rise: 0, from: 1 };
    this.build();
    try { Object.assign(this.saved, JSON.parse(h.store.get('training') ?? '{}')); } catch { /* start over */ }
    if (!(this.saved.i >= 0 && this.saved.i < STEPS.length)) this.saved.i = 0;
    const had = h.store.get('training') !== null;
    if (new URLSearchParams(location.search).has('onboarding')) this.restart();
    else if (had ? !this.saved.done : !h.store.get('onboarded')) this.go(this.saved.i, this.saved.kills);
    else if (!had) this.offer('새 비행 훈련', true);
  }

  /** From the first mission again (G panel, pause). */
  restart() { this.saved = { i: 0, kills: 0, time: 0, hunt: 0, done: false }; this.go(0); }

  private build() {
    const el = (this.el = document.createElement('section'));
    el.id = 'ob'; el.hidden = true; el.setAttribute('aria-label', '비행 훈련');
    el.innerHTML = '<canvas aria-hidden="true"></canvas><div class="m"><div class="h"><span class="n"></span><span class="v"></span></div><div class="t" role="status"></div><div class="p" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>'
      + '<button type="button" class="s" aria-label="이 단계 건너뛰기">다음</button><button type="button" class="x" aria-label="훈련 끝내기">✕</button>';
    const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    this.n = q('.n'); this.t = q('.t'); this.v = q('.v'); this.bar = q('.p'); this.cv = q<HTMLCanvasElement>('canvas'); this.nextB = q('.s');
    this.nextB.addEventListener('click', () => this.go(this.step + 1));
    q('.x').addEventListener('click', () => this.end());
    // Phones: the card takes the place of the tool bar; this button swaps them.
    this.menu = document.createElement('button');
    this.menu.id = 'obm'; this.menu.hidden = true; this.menu.textContent = '≡'; this.menu.setAttribute('aria-label', '도구 버튼 보이기 / 숨기기');
    this.menu.addEventListener('click', () => document.body.classList.toggle('obbar'));
    document.body.append(el, this.menu);
    for (const side of ['l', 'r'] as const) { // ghost thumbs, on the player's own sticks
      const base = document.querySelector(`.zone.${side} .base`);
      if (!base) continue;
      const cv = document.createElement('canvas'); cv.className = 'ghost'; base.append(cv); this.size(cv, 180, 180);
      this.ghosts.push({ side, cv, on: 0 });
    }
  }
  private size(cv: HTMLCanvasElement, w: number, h: number) { const d = Math.min(devicePixelRatio, 2); cv.width = w * d; cv.height = h * d; }

  private offer(text: string, once: boolean) {
    if (this.chip) return;
    const c = (this.chip = document.createElement('div'));
    c.id = 'obc'; c.innerHTML = `<span></span><button type="button">시작</button>${once ? '<button type="button" aria-label="닫기">✕</button>' : ''}`;
    c.querySelector('span')!.textContent = text;
    const [go, no] = c.querySelectorAll('button');
    go.addEventListener('click', () => this.restart());
    no?.addEventListener('click', () => { this.saved.done = true; this.save(); this.unoffer(); });
    document.body.append(c);
  }
  private unoffer() { this.chip?.remove(); this.chip = null; }

  private save() { this.saved.i = Math.max(0, Math.min(this.step, STEPS.length - 1)); this.h.store.set('training', JSON.stringify(this.saved)); }

  go(i: number, kills = 0) {
    const s = this.h.suit;
    this.step = i; this.done = 0; this.turn = 0; this.best = 0; this.idle = 0; this.u = 0; this.strong = false; this.guide = null; this.seen = '';
    this.ref = { x: s.pos.x, z: s.pos.z, y: s.pos.y, h: s.heading, kills: this.h.kills() - kills };
    Object.assign(this.look, { gone: 0, turned: 0, rise: 0, launched: false, kills, from: Math.max(1, s.pos.y - cfg.comHeight - this.h.floor()) });
    this.unoffer();
    this.el.hidden = this.menu.hidden = false; document.body.classList.add('training');
    this.el.classList.remove('ok', 'warn'); this.el.classList.toggle('last', i >= STEPS.length - 1);
    if (i >= STEPS.length) { // summary
      this.saved.done = true; this.sum = 12;
      this.put(this.n, '훈련 완료'); this.put(this.v, `표적 ${this.saved.kills}/${HUNT}`);
      this.put(this.t, `표적 제거 ${fmtTime(this.saved.hunt)}, 전체 ${fmtTime(this.saved.time)} 걸렸어요. 이제 자유롭게 비행하세요.`);
      this.fill(1); this.el.classList.add('ok'); this.hints(null);
    } else { this.saved.kills = kills; this.saved.done = false; }
    this.save();
  }
  end() {
    this.saved.done = true; this.save(); this.step = -1;
    this.el.hidden = this.menu.hidden = true; document.body.classList.remove('training', 'obbar'); this.hints(null);
  }

  private put(e: HTMLElement, s: string) { if (this.shown.get(e) !== s) { this.shown.set(e, s); e.textContent = s; } }
  private fill(f: number) {
    const pc = Math.round(Math.max(0, Math.min(1, f)) * 100);
    if (this.bar.dataset.v === String(pc)) return;
    this.bar.dataset.v = String(pc); (this.bar.firstElementChild as HTMLElement).style.transform = `scaleX(${pc / 100})`;
    this.bar.setAttribute('aria-valuenow', String(pc));
  }
  /** Glow on the real buttons the mission needs. */
  private hints(g: Guide | null) {
    const p = g ? goalPose(g.demo) : {}, on = (q: string, v: boolean) => document.querySelector(q)?.classList.toggle('obhint', v);
    on('.takeoff', !!p.to); on('.trig.lt', !!(p.lt || p.rt)); on('.trig.rt', !!(p.lt || p.rt));
    if (!g) for (const k of this.ghosts) { k.on = 0; k.cv.style.opacity = '0'; }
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

  /** The suit sprang off the ground (one physics step only, so the host tells). */
  launched() { this.look.launched = true; }

  /** Once per drawn frame. */
  update(dt: number, paused: boolean) {
    if (this.step < 0) { // off: a way back in while paused
      if (paused && !this.chip) this.offer('비행 훈련 다시 하기', false);
      else if (!paused && this.chip && this.chip.querySelectorAll('button').length === 1) this.unoffer();
      return;
    }
    if (paused) return;
    if (this.step >= STEPS.length) { if ((this.sum -= dt) <= 0) this.end(); else this.draw(dt, null, this.h.input()); return; }
    const s = STEPS[this.step], l = this.look, suit = this.h.suit, inp = this.h.input();
    this.saved.time += dt; if (s.id === 'hunt') this.saved.hunt += dt;
    l.floor = this.h.floor(); l.lock = this.h.lock(); l.locks = this.h.locks(); l.kills = this.h.kills() - this.ref.kills;
    this.turn += Math.atan2(Math.sin(suit.heading - this.ref.h), Math.cos(suit.heading - this.ref.h)); this.ref.h = suit.heading;
    const off = detour(s, suit.mode, suit.water);
    if (off) { this.ref.x = suit.pos.x; this.ref.z = suit.pos.z; this.ref.y = suit.pos.y; this.turn = Math.sign(this.turn) * l.turned; l.from = Math.max(1, suit.pos.y - cfg.comHeight - l.floor); if (s.id === 'fwd' || s.id === 'walk') l.gone = 0; }
    else {
      l.gone = Math.max(l.gone, Math.hypot(suit.pos.x - this.ref.x, suit.pos.z - this.ref.z));
      l.turned = Math.max(l.turned, Math.abs(this.turn)); l.rise = Math.max(l.rise, suit.pos.y - this.ref.y);
    }
    const [value, goal, label] = s.now(l), f = value / goal;
    if (this.done > 0) {
      if ((this.done -= dt) <= 0) { if (s.id === 'hunt') this.saved.kills = HUNT; this.go(this.step + 1); return; }
      this.draw(dt, null, inp); return;
    }
    if (s.id === 'hunt' && l.kills !== this.saved.kills) { this.saved.kills = l.kills; this.save(); }
    if ((this.saveT += dt) > 5) { this.saveT = 0; this.save(); }
    if (value >= goal) { // done
      this.done = 1.1; this.el.classList.add('ok'); this.el.classList.remove('warn'); this.hints(null);
      this.put(this.t, '✓ 완료'); this.put(this.v, /^[\d.]+\/[\d.]+/.test(label) && goal > 1 ? label.replace(/^[\d.]+(?=\/([\d.]+))/, '$1') : s.title); this.fill(1);
      this.ding(); navigator.vibrate?.(40);
      return;
    }
    // Stuck: nothing gained for 8 s (12 s when it is about finding targets) = the longer hint, and the card asks for attention.
    if (f > this.best + 0.01) { this.best = f; this.idle = 0; this.strong = false; } else this.idle += dt;
    if (this.idle > (s.mode === 'any' ? 12 : 8)) this.strong = true;
    const g: Guide = off ?? s;
    if (g !== this.guide && (off ? this.guide?.text !== off.text : true)) { this.guide = g; this.u = 0; this.idle = 0; this.strong = false; this.hints(g); }
    const group = STEPS.filter((k) => k.group === s.group), key = `${this.step}${g.text}${this.strong}${this.h.device()}`;
    if (key !== this.seen) {
      this.seen = key;
      this.put(this.n, group.length > 1 ? `${s.group} ${group.indexOf(s) + 1}/${group.length} · ${s.title}` : s.title);
      this.put(this.t, this.words(g, this.strong));
      this.el.classList.toggle('warn', !!off || this.strong);
    }
    this.put(this.v, label); this.fill(f);
    this.draw(dt, g, inp);
  }
  /** The sentence in the words of the device. A stuck keyboard player keeps the keys in view: the tips talk about thumbs. */
  private words(g: Guide, tip: boolean) {
    const d = this.h.device(), t = d === 'key' && g.key ? g.key : tip ? g.tip : g.text;
    if (d === 'key') return t.replace('TAKE OFF를', 'Space를').replace('FIRE를', 'Q 또는 E를');
    if (d === 'pad') return t.replace('TAKE OFF를', 'A(✕) 버튼을').replace('FIRE를', 'LT 또는 RT를');
    return t;
  }

  // --- Pictures ---
  private draw(dt: number, g: Guide | null, inp: Input) {
    this.u += dt;
    if ((this.odd = !this.odd)) return; // 30 pictures a second are enough
    const d = Math.min(devicePixelRatio, 2), W = this.cv.clientWidth, H = this.cv.clientHeight;
    if (!W) return;
    if (this.cv.width !== Math.round(W * d)) { this.cv.width = Math.round(W * d); this.cv.height = Math.round(H * d); }
    const c = this.cv.getContext('2d')!, k = H / 60;
    c.setTransform(d * k, 0, 0, d * k, 0, 0); c.clearRect(0, 0, W / k, 60); c.lineCap = c.lineJoin = 'round';
    if (!g) { // check mark
      c.strokeStyle = GREEN; c.lineWidth = 5; c.beginPath(); c.moveTo(66, 30); c.lineTo(80, 43); c.lineTo(104, 15); c.stroke(); return;
    }
    const hold = demoLength(g.demo) - 0.05, u = this.h.calm ? hold : this.u, p = poseAt(g.demo, u, this.pose, g.snap), dev = this.h.device();
    if (this.h.calm) Object.assign(p, ZERO_INPUT, goalPose(g.demo));
    if (g.art === 'aim' || g.art === 'hunt') { this.aim(c, u); this.arrow(c, 136, 30); }
    else {
      const want = goalPose(g.demo);
      if (want.to || want.lt || want.rt) this.buttons(c, p, dev, inp);
      else if (dev === 'key') this.keys(c, p, inp);
      else for (const side of ['l', 'r'] as const) this.stick(c, side === 'l' ? 29 : 85, 30, 25, p[`${side}x`], p[`${side}y`], inp[`${side}x`], inp[`${side}y`], handOk(g, inp, side));
      art(c, g.art, 141, 30, this.h.calm ? 0.6 : (this.u % 1.2) / 1.2, p);
    }
    // Ghost thumbs over the real sticks: gone while that hand is right. Shorter than the real throw, to stay off the HUD readouts.
    if (dev !== 'touch') { for (const q of this.ghosts) if (q.on) { q.on = 0; q.cv.style.opacity = '0'; } return; }
    for (const q of this.ghosts) {
      const ok = handOk(g, inp, q.side), on = ok === false ? 1 : 0;
      if (on !== q.on) { q.on = on; q.cv.style.opacity = String(on); }
      if (!on) continue;
      const gc = q.cv.getContext('2d')!; gc.setTransform(d, 0, 0, d, 0, 0); gc.clearRect(0, 0, 180, 180); gc.lineCap = 'round';
      const w = goalPose(g.demo), x = (w[`${q.side}x`] ?? 0) * 40, y = -(w[`${q.side}y`] ?? 0) * 40, a = Math.atan2(y, x);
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
  private keys(c: CanvasRenderingContext2D, p: Input, inp: Input) {
    const { keys, shift } = keysFor(p), now = keysFor(inp);
    const cap = (t: string, x: number, y: number, w = 15) => {
      const on = keys.includes(t) || (t === 'Shift' && shift && keys.length > 0), mine = now.keys.includes(t) || (t === 'Shift' && now.shift);
      c.fillStyle = on ? 'rgba(127,255,159,.5)' : 'rgba(255,255,255,.08)'; c.strokeStyle = mine ? WHITE : on ? GREEN : DIM; c.lineWidth = mine ? 2.2 : 1.2;
      c.beginPath(); c.roundRect(x, y, w, 15, 3); c.fill(); c.stroke();
      c.fillStyle = on || mine ? '#fff' : 'rgba(234,255,240,.7)'; c.font = '700 9.5px ui-monospace, Menlo, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 2, y + 8);
    };
    cap('W', 21, 2); cap('A', 4, 19); cap('S', 21, 19); cap('D', 38, 19);
    cap('I', 80, 2); cap('J', 63, 19); cap('K', 80, 19); cap('L', 97, 19);
    cap('Shift', 4, 40, 49);
  }
  private buttons(c: CanvasRenderingContext2D, p: Input, dev: Device, inp: Input) {
    const one = (t: string, x: number, w: number, on: boolean, mine: boolean, red = false) => {
      c.strokeStyle = mine ? WHITE : red ? '#ff8f8f' : GREEN; c.fillStyle = on ? (red ? 'rgba(255,107,107,.55)' : 'rgba(127,255,159,.5)') : 'rgba(255,255,255,.08)'; c.lineWidth = 2;
      c.beginPath(); c.roundRect(x, on ? 19 : 17, w, 26, 7); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.font = '700 11px ui-monospace, Menlo, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + w / 2, (on ? 19 : 17) + 14);
    };
    if (this.guide && goalPose(this.guide.demo).to) {
      one(dev === 'touch' ? 'TAKE OFF' : dev === 'key' ? 'Space' : 'A / ✕', 6, 66, p.to > 0, inp.to > 0);
      const f = Math.min(this.h.suit.launchT > 0 ? this.h.suit.launchT / cfg.takeoffHold : p.to ? ((this.u % demoLength(this.guide.demo)) - this.guide.demo[0][0]) / cfg.takeoffHold : 0, 1); // hold ring: the player's own charge first
      c.lineWidth = 4; c.strokeStyle = 'rgba(127,255,159,.25)'; c.beginPath(); c.arc(95, 30, 12, 0, 7); c.stroke();
      if (f > 0) { c.strokeStyle = GREEN; c.beginPath(); c.arc(95, 30, 12, -Math.PI / 2, -Math.PI / 2 + Math.max(0, f) * Math.PI * 2); c.stroke(); }
    } else {
      const [a, b] = dev === 'touch' ? ['FIRE', 'FIRE'] : dev === 'key' ? ['Q', 'E'] : ['LT', 'RT'];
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
/** What the suit does: the figure plus one green arrow. k: 0..1 loop. */
function art(c: CanvasRenderingContext2D, a: Art, x: number, y: number, k: number, p: Input) {
  c.save(); c.translate(x, y);
  const on = Math.min(1, Math.hypot(p.lx, p.ly, p.rx, p.ry) * 2 + p.to), s = Math.sin(k * Math.PI * 2);
  const go = (x0: number, y0: number, x1: number, y1: number) => { const an = Math.atan2(y1 - y0, x1 - x0), m = 0.35 + 0.65 * k; c.globalAlpha = 0.35 + 0.65 * k; c.strokeStyle = c.fillStyle = GREEN; c.lineWidth = 2.5; const ex = x0 + (x1 - x0) * m, ey = y0 + (y1 - y0) * m; line(c, x0, y0, ex, ey); head(c, ex + Math.cos(an) * 4, ey + Math.sin(an) * 4, an, 8); c.globalAlpha = 1; };
  const curve = () => { // clockwise seen from above, drawn in front of the feet: to the right
    c.strokeStyle = c.fillStyle = GREEN; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 19, 18, 6, 0, Math.PI * 0.95, Math.PI * (0.95 - 0.85 * (0.3 + 0.7 * k)), true); c.stroke();
    const e = Math.PI * (0.95 - 0.85 * (0.3 + 0.7 * k)); head(c, 18 * Math.cos(e) + 3, 19 + 6 * Math.sin(e) - 2, -0.6, 8);
  };
  if (a === 'fwd') { c.save(); c.translate(-8, 0); c.rotate(28 * deg * on); side(c, 0, 0.6); c.restore(); go(8, 4, 21, 4); }
  else if (a === 'yaw') { c.save(); c.translate(0, -7); back(c, 0.2, 0); c.restore(); curve(); }
  else if (a === 'up') { c.save(); c.translate(-6, 2 - 4 * k); back(c, 0.2 + 0.8 * on, 1); c.restore(); go(17, 14, 17, -16); }
  else if (a === 'down') { c.save(); c.translate(-6, -7 + 6 * k); back(c, 0, 0.5); c.restore(); go(17, -14, 17, 14); c.strokeStyle = DIM; line(c, -22, 27, 22, 27); }
  else if (a === 'walk') { c.save(); c.translate(-6, 3); c.rotate(8 * deg); side(c, s, 0); c.restore(); go(8, 2, 22, 2); c.strokeStyle = DIM; line(c, -22, 22, 22, 22); }
  else if (a === 'launch') { const up = p.to ? 3 : -5; c.save(); c.translate(-6, up); back(c, 0.2, p.to ? 0.3 : 1.2); c.restore(); if (!p.to) go(17, 14, 17, -18); c.strokeStyle = DIM; line(c, -22, 27, 22, 27); }
  else if (a === 'cruise') { c.save(); c.translate(-4, 0); c.rotate((15 + 65 * on) * deg); side(c, 0, 1); c.restore(); go(10, -16, 24, -16); }
  else if (a === 'speed') { c.save(); c.translate(4, 2); c.rotate(85 * deg); side(c, 0, 0.6 + 1.2 * on); c.restore(); c.strokeStyle = GREEN; c.lineWidth = 2; for (const [i, yy] of [-16, -9, 13, 20].entries()) { const q = ((k + i * 0.27) % 1) * 30; c.globalAlpha = on; line(c, 20 - q, yy, 10 - q, yy); } c.globalAlpha = 1; }
  else if (a === 'turn') { c.save(); c.translate(-3, -6); c.rotate(38 * deg * on); back(c, 0.6, 0); c.restore(); curve(); }
  else if (a === 'stop') { c.save(); c.translate(-4, 0); c.rotate(-14 * deg * on); side(c, 0, 0.8); c.restore(); c.strokeStyle = '#ff8f8f'; c.lineWidth = 3; line(c, 14, -12, 14, 12); line(c, 20, -12, 20, 12); }
  else if (a === 'fire') { const f = p.lt > 0 || p.rt > 0; c.strokeStyle = '#ff5050'; c.lineWidth = 2; c.strokeRect(4, -20, 17, 17); c.fillStyle = AMBER; c.fillRect(10, -14, 5, 5); if (f) { c.strokeStyle = '#9fe8ff'; c.lineWidth = 3; line(c, p.lt ? -18 : -6, 22, 8 - 3 * (1 - k), -6); } c.fillStyle = WHITE; c.beginPath(); c.arc(-12, 12, 3.4, 0, 7); c.fill(); c.strokeStyle = WHITE; c.lineWidth = 4; line(c, -12, 18, -12, 27); }
  c.restore();
}
