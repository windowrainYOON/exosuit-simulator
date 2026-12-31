// What a connected gamepad changes on the screen: the on-screen buttons wear its button shapes or letters, a pause menu with the
// button map opens on Options / Menu, and every menu (this one and the mission list) can be worked with the pad.
import { PAD_NAMES, type Pad } from './missions';

type Id = 'lt' | 'rt' | 'lb' | 'rb' | 'a' | 'b' | 'x' | 'y' | 'sel' | 'start' | 'touch' | 'ls' | 'rs' | 'dpad';
const SHAPE: Record<string, [string, string]> = {
  a: ['#8fb6ff', '<path d="M6 6 18 18M18 6 6 18"/>'], b: ['#ff9090', '<circle cx="12" cy="12" r="6.6"/>'],
  x: ['#f7a6dc', '<rect x="6" y="6" width="12" height="12"/>'], y: ['#7fe6c4', '<path d="M12 5 19 17.5H5Z"/>'],
};
const LETTER: Record<string, [string, string]> = { a: ['#8be28b', 'A'], b: ['#ff9090', 'B'], x: ['#8fb6ff', 'X'], y: ['#ffd866', 'Y'] };
/** The face of a pad button as HTML. */
export function glyph(kind: Pad, id: Id): string {
  if (id === 'a' || id === 'b' || id === 'x' || id === 'y')
    return kind === 'ps' ? `<svg class="pg" viewBox="0 0 24 24" fill="none" stroke="${SHAPE[id][0]}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${SHAPE[id][1]}</svg>`
      : `<b class="pg pl" style="color:${LETTER[id][0]}">${LETTER[id][1]}</b>`;
  const t = { ls: '왼쪽 스틱', rs: '오른쪽 스틱', dpad: '십자키', touch: '터치패드', sel: kind === 'ps' ? 'CREATE' : 'VIEW', start: kind === 'ps' ? 'OPTIONS' : 'MENU', lt: '', rt: '', lb: '', rb: '' }[id] || PAD_NAMES[kind][id as 'lt'];
  return `<b class="pg pk">${t}</b>`;
}
const FACES: [string, Id, string][] = [['.trig.lt', 'lt', 'BEAM'], ['.trig.rt', 'rt', 'BEAM'], ['.trig.rk', 'rb', 'ROCKET'], ['.msl', 'lb', 'MISSILE'], ['.takeoff', 'a', 'TAKE OFF']];
const MAP: [Id[], string][][] = [
  [[['ls'], '비행 (지상: 이동)'], [['lt'], '왼손 빔'], [['lb'], '미사일 (락온 필요)'], [['dpad'], '조준 미세 조정, 메뉴 이동'], [['sel'], '1초: 처음부터 (튜토리얼도 초기화)'], [['touch'], '화면 표시 숨기기']],
  [[['rs'], '비행 (지상: 시점)'], [['rt'], '오른손 빔'], [['rb'], '로켓'], [['lt', 'rt'], '가슴 빔'], [['start'], '일시정지']],
  [[['a'], '점프, 길게: 이륙'], [['b'], '비상 정지, 낙하 중: 추력 켜기, 조준 중: 취소'], [['x'], '추력 끄기 (자유 낙하)'], [['y'], '1인칭 / 3인칭']],
];

type Hooks = { paused: () => boolean; pause: (v: boolean) => void; reset: () => void; listOpen: () => boolean; list: (v: boolean) => void; mission: () => { again: () => void; next: () => void; course: () => void; all: () => void } | null;
  plain: boolean; // no lessons on this map
  board: () => HTMLElement | null; map: (() => void) | null; race: { on: () => boolean; show: () => void; again: () => void; stop: () => void }; // the missions: their board while open
  settings: { open: boolean; show: (v: boolean, resume?: boolean) => void; box: HTMLElement } };
export class PadUI {
  kind: Pad | null = null;
  private was = new Map<Element, string>(); private el = document.createElement('div'); private hold = document.createElement('div');
  private open = false; private dir = ''; private rep = 0;
  constructor(private h: Hooks) {
    this.el.id = 'padm'; this.el.hidden = true; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', '일시정지, 패드 조작표');
    this.hold.id = 'padh'; this.hold.hidden = true; this.hold.innerHTML = '<span>처음부터 (튜토리얼도 초기화)</span><i></i>'; document.body.append(this.el, this.hold);
  }
  /** A pad came, went or is another make: the buttons change their faces. */
  set(kind: Pad | null) {
    if (kind === this.kind) return;
    this.kind = kind; document.body.classList.toggle('pad', !!kind);
    for (const [q, id, name] of FACES) {
      const e = document.querySelector(q); if (!e) continue;
      if (!this.was.has(e)) this.was.set(e, e.innerHTML);
      const none = kind === 'xbox' && id === 'touch'; // no such button there
      e.innerHTML = kind && !none ? glyph(kind, id) + (name ? `<small>${name}</small>` : '') : this.was.get(e)!;
    }
    if (!kind) this.show(false); else if (this.open) this.fill();
  }
  private fill() {
    const k = this.kind!, row = ([ids, t]: [Id[], string]) => (k === 'xbox' && ids[0] === 'touch' ? '' : `<li><span>${ids.map((i) => glyph(k, i)).join('<em>+</em>')}</span>${t}</li>`);
    this.el.innerHTML = `<div class="top"><b>일시정지</b><div class="btns"></div></div><div class="cols">${MAP.map((c) => `<ul>${c.map(row).join('')}</ul>`).join('')}</div>`
      + '<p>전진하며 한쪽 스틱을 더 바깥으로 벌리면 반대쪽으로 돕니다. 락온이 없을 때 빔과 로켓은 누르고 있으면 정밀 조준입니다. 쏘는 손 쪽 스틱이 조준, 반대쪽이 비행입니다.</p>';
    const add = (t: string, f: () => void) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', f); this.el.querySelector('.btns')!.append(b); return b; };
    const go = add('계속', () => this.h.pause(false)), m = this.h.mission();
    if (m) { add('다시', () => { this.h.pause(false); m.again(); }); add('다음', () => { this.h.pause(false); m.next(); }); add('과정 스킵', () => { this.h.pause(false); m.course(); }); add('전체 스킵', () => { this.h.pause(false); m.all(); }); }
    const r = this.h.race; if (r.on()) { add('다시 도전', () => r.again()); add('그만', () => { this.h.pause(false); r.stop(); }); } else add('미션', () => r.show()); if (this.h.map) add('지도', this.h.map);
    if (!this.h.plain) add('튜토리얼 목록', () => this.h.list(true)); add('설정', () => this.h.settings.show(true));
    go.focus({ preventScroll: true });
  }
  private show(v: boolean) { if (v === this.open) return; this.open = v; this.el.hidden = !v; if (v) this.fill(); }
  /** Is a menu open that the pad works? Then its buttons do not fly or shoot. */
  get menu() { return !!this.kind && (this.open || this.h.listOpen() || this.h.settings.open); }
  /** Once per frame: opens and closes with the pause; dpad moves (with repeat); held 0..1 = Create on its way to the reset. */
  update(now: number, d: { x: number; y: number }, held: number) {
    this.show(!!this.kind && this.h.paused() && !this.h.listOpen() && !this.h.settings.open);
    this.hold.hidden = held <= 0.15; if (held > 0) (this.hold.lastElementChild as HTMLElement).style.transform = `scaleX(${held})`;
    if (!this.menu) { this.dir = ''; return; }
    const dir = Math.max(Math.abs(d.x), Math.abs(d.y)) < 0.6 ? '' : Math.abs(d.x) > Math.abs(d.y) ? (d.x > 0 ? 'r' : 'l') : d.y > 0 ? 'u' : 'd';
    if (dir !== this.dir) { this.dir = dir; this.rep = now + 380; if (dir) this.move(dir); } else if (dir && now > this.rep) { this.rep = now + 120; this.move(dir); }
  }
  private box() { return this.h.settings.open ? this.h.settings.box : this.h.listOpen() ? this.h.board() ?? document.getElementById('obl')! : this.el; }
  /** The nearest button that way takes the focus. */
  private move(dir: string) {
    const all = [...this.box().querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent), at = document.activeElement as HTMLElement;
    if (!all.includes(at)) { all[0]?.focus(); return; }
    const c = (e: HTMLElement) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2]; }, [ax, ay, aw] = c(at), side = dir === 'l' || dir === 'r', sg = dir === 'r' || dir === 'd' ? 1 : -1;
    let best: HTMLElement | null = null, cost = Infinity;
    for (const e of all) {
      if (e === at) continue; const [x, y, w] = c(e), along = side ? (x - ax) * sg : (y - ay) * sg, off = side ? Math.abs(y - ay) : Math.max(0, Math.abs(x - ax) - w - aw + 20);
      if (along < 6) continue; const q = along + off * (side ? 6 : 1.4); if (side && off > 14) continue; if (q < cost) cost = q, best = e;
    }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', behavior: 'instant' as ScrollBehavior }); if (best.closest('.top')) this.box().scrollTop = 0; }
  }
  /** A button pressed while a menu is open. */
  press(btn: number) {
    if (btn === 0) { const e = document.activeElement as HTMLElement; if (this.box().contains(e)) e.click(); else this.box().querySelector<HTMLElement>('button')?.focus(); }
    else if (btn === 1) { if (this.h.settings.open) this.h.settings.show(false); else if (this.h.listOpen()) this.h.list(false); else this.h.pause(false); }
    else if (btn === 9) { if (this.h.settings.open) this.h.settings.show(false); if (this.h.listOpen()) this.h.list(false); this.h.pause(false); }
  }
}
