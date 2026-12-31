// Flying with mouse and keyboard: the mouse turns the view, W A S D move in it, single keys do the special figures. Pure (no page code), tested in pckeys.test.ts.
// It hands the flight a wish (`suit.desk`) instead of two sticks; only the loop, the barrel roll, the leap and the airbrake are played as the hand gestures they are.
import { type Input, type Suit, ZERO_INPUT } from './flight';
import { cfg } from './flight/config';
import { floorBelow } from './flight/world';

/** What a key means. Several keys may mean the same. */
export type Act = 'fwd' | 'back' | 'left' | 'right' | 'up' | 'down' | 'boost' | 'rollL' | 'rollR' | 'loop' | 'stop' | 'cut' | 'missile' | 'chest' | 'viewL' | 'viewR' | 'viewU' | 'viewD';
export const KEYS: Record<string, Act> = {
  KeyW: 'fwd', KeyS: 'back', KeyA: 'left', KeyD: 'right', Space: 'up', KeyC: 'down', ShiftLeft: 'boost', ShiftRight: 'boost',
  KeyQ: 'rollL', KeyE: 'rollR', KeyV: 'loop', KeyX: 'stop', KeyZ: 'cut', KeyF: 'missile', KeyR: 'chest', ArrowLeft: 'viewL', ArrowRight: 'viewR', ArrowUp: 'viewU', ArrowDown: 'viewD',
};
/** The key card (pause screen, settings). */
export const CARD: [head: string, rows: [keys: string, what: string][]][] = [
  ['비행', [['마우스', '시점. 순항 중에는 보는 쪽으로 납니다'], ['W A S D', '앞 · 왼쪽 · 뒤 · 오른쪽. 순항: 가속 · 선회 · 감속'], ['Shift', '부스트. Shift + W로 순항에 들어갑니다'], ['Space / C', '상승 / 하강. 순항: 수직 상승 / 급강하'], ['S 2초', '순항을 멈추고 호버링']]],
  ['특수 기동', [['Q / E', '배럴 롤 왼쪽 / 오른쪽'], ['V 누르기', '루프. 뒤집혔을 때 떼면 반대로 돌아섭니다'], ['X', '급정지'], ['Z', '추력 끄기. Space로 다시 켭니다'], ['Shift + Space', '공중 도약. 계속 누르면 수직 비행']]],
  ['지상', [['W A S D', '걷기. Shift와 함께 달리기'], ['Space', '짧게 점프, 길게 이륙']]],
  ['무기', [['왼쪽 버튼', '손 빔. 뗄 때 나갑니다'], ['오른쪽 버튼', '로켓 정밀 조준. 뗄 때 나갑니다'], ['F 또는 휠 버튼', '유도 미사일'], ['R 누르기', '가슴 빔. 다 차면 떼세요']]],
  ['화면', [['Esc / P', '마우스 놓기, 일시 정지'], ['M', '지도'], ['B', '1인칭 시점'], ['H', '계기 표시'], ['1 2 3 4', '튜토리얼: 다시 · 다음 · 과정 스킵 · 전체 스킵'], ['Backspace', '처음 자리로']]],
];

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const TOP = 1.3, CRUISE_TOP = (cfg.deskPitchMax * Math.PI) / 180;
export class PcPilot {
  /** Where the view points (rad): yaw as `heading` (+ = left), pitch + = up. */ yaw = 0; pitch = 0;
  private roll = 0; private rolled = 0; private was = new Set<Act>(); private mode = ''; private own = false; private hand: 1 | -1 = -1; private shooting = false; /** The view goes back up or down to this by itself, until the mouse says otherwise. */ private back: number | null = null; /** The loop's key is held, or the suit is still coming round after it. */ looping = false;
  /** Mouse moved by so many rad. */
  look(dx: number, dy: number) { if (Math.abs(dy) > 0.002) this.back = null; this.yaw -= dx; this.pitch = cl(this.pitch - dy, -TOP, TOP); }
  /** Forgets the view: takes it over from the suit (a new start, another device flew). */
  sync(s: Suit) { const V = s.vel.length(), c = s.mode === 'cruise' && V > 1; this.yaw = c ? Math.atan2(s.vel.x, s.vel.z) : s.mode === 'ground' || s.mode === 'hover' ? s.look : s.heading; this.pitch = c ? cl(Math.asin(cl(s.vel.y / V, -1, 1)), -TOP, TOP) : 0; this.roll = 0; this.looping = false; this.own = true; }
  /** Another device flies. */
  release(s: Suit) { if (this.own) { s.desk = null; this.own = false; } }

  /** Once per picture: the keys held (and the mouse buttons) -> what the flight and the weapons get. */
  step(on: Set<Act>, fire: { beam: boolean; rocket: boolean; missile: boolean }, s: Suit, dt: number): Input {
    if (!this.own) this.sync(s);
    const down = (a: Act) => on.has(a), hit = (a: Act) => on.has(a) && !this.was.has(a), i: Input = { ...ZERO_INPUT }, x = +down('right') - +down('left'), z = +down('fwd') - +down('back'), boost = down('boost'), up = +down('up') - +down('down');
    this.yaw += (+down('viewL') - +down('viewR')) * 1.7 * dt; this.pitch = cl(this.pitch + (+down('viewU') - +down('viewD')) * 1.2 * dt, -TOP, TOP);
    const fell = this.mode === 'fall' && s.mode === 'cruise';
    if ((this.mode === 'cruise' && s.mode === 'hover' && s.autoLand) || (this.mode !== 'ground' && s.mode === 'ground' && s.rolling)) this.yaw = s.look; // it landed by itself, its own way
    if (fell) this.pitch = Math.max(this.pitch, -0.2); // thrust back on: out of the fall
    if (this.mode === 'cruise' && s.mode !== 'cruise' && Math.abs(this.pitch) > 0.35) this.back = s.mode === 'fall' ? -0.35 : 0; // left cruise looking steeply up or down: the suit comes back into the picture
    if (this.back !== null) { this.pitch += (this.back - this.pitch) * Math.min(1, dt * 2.5); if (Math.abs(this.back - this.pitch) < 0.02 || down('viewU') || down('viewD')) this.back = null; }
    this.mode = s.mode; s.desk = null;
    if (hit('stop') && (s.mode === 'cruise' || s.mode === 'fall')) s.ask = 'stop'; if (hit('cut') && s.mode !== 'fall') s.ask = 'cut';
    if (s.mode === 'ground') { s.look = this.yaw; const k = boost ? 1 : 0.8, l = Math.hypot(x, z) || 1; i.lx = (x / l) * k; i.ly = (z / l) * k; i.to = +down('up'); this.roll = 0; this.looping = false; }
    else if (s.mode === 'hover') {
      this.looping = false; this.roll = 0; s.look = this.yaw; const l = Math.hypot(x, z) || 1, k = boost ? 1 : 0.6; i.lx = i.rx = (-x / l) * k; i.ly = i.ry = (-z / l) * k; i.to = 0;
      const leap = boost && down('up') && !x && !z, h = s.pos.y - cfg.comHeight - floorBelow(s); if (leap) { i.lx = -1; i.rx = 1; } // arms spread: the leap, and on into the vertical climb
      s.desk = { vs: up > 0 ? (boost ? 20 : 12) : up < 0 ? -Math.min(boost ? 20 : 12, 2.2 + 1.1 * Math.max(0, h - 0.4)) : null, yaw: this.yaw, pitch: 0, climb: false };
      if (h < 1 && up < 0 && !x && !z) { i.lx = 0; i.rx = 0; }
    } else if (s.mode === 'cruise') this.cruise(on, hit, s, i, x, z, boost, up, dt);
    else if (s.mode === 'fall') { i.lx = i.rx = -x * 0.6; if (down('down')) { i.lx += 0.7; i.rx -= 0.7; } if (hit('up') || hit('fwd')) s.ask = 'stop'; this.yaw += wrap(s.heading - this.yaw) * Math.min(1, dt); this.looping = false; }
    // weapons: the left button fires one hand after the other
    if (fire.beam && !this.shooting) this.hand = this.hand > 0 ? -1 : 1; this.shooting = fire.beam; if (fire.beam) { if (this.hand > 0) i.lt = 1; else i.rt = 1; }
    if (down('chest')) i.lt = i.rt = 1; i.rk = +fire.rocket; i.ms = +(fire.missile || down('missile'));
    this.was = new Set(on); return i;
  }
  private cruise(on: Set<Act>, hit: (a: Act) => boolean, s: Suit, i: Input, x: number, z: number, boost: boolean, up: number, dt: number) {
    const V = Math.max(s.vel.length(), 1), gamma = Math.asin(cl(s.vel.y / V, -1, 1)), course = Math.atan2(s.vel.x, s.vel.z);
    const thr = z > 0 ? (boost ? 1 : 0.7) : z < 0 ? -0.7 : 0; i.lx = -thr; i.rx = thr;
    if (hit('rollL') || hit('rollR')) { this.roll = on.has('rollR') && hit('rollR') ? 1 : -1; this.rolled = 0; }
    if (this.roll) { // once round, and on while the key is held
      if (s.rollArmed) this.rolled += Math.abs(s.rollThrow) * cfg.rollRateMax * dt; const held = on.has(this.roll > 0 ? 'rollR' : 'rollL'); if (this.rolled > 5.9 && !held) this.roll = 0; else { i.ly = this.roll; i.ry = -this.roll; i.lx = 0.9; i.rx = -0.9; }
    }
    if (on.has('loop')) this.looping = true;
    if (this.looping) { // the loop is flown by hand: all the way back; let go = it rolls upright where it is
      this.roll = 0; const back = on.has('loop'); if (back) { i.ly = i.ry = -1; i.lx = i.rx = 0; } if (Math.cos(gamma) > 0.05) { this.yaw = course; this.pitch = cl(gamma, -CRUISE_TOP, CRUISE_TOP); }
      if (!back && Math.abs(wrap(s.bank)) < 0.6) { this.looping = false; if (this.pitch > 0) this.pitch = Math.min(this.pitch, 1); else this.back = 0; } else return; // let go on the way down: out of it, level
    }
    this.yaw -= x * 0.9 * dt; // A, D: the view turns, the suit banks after it
    const lead = wrap(this.yaw - course), far = x ? 0.6 : 1.75; if (Math.abs(lead) > far && !s.vClimb && Math.abs(gamma) < 1.3) this.yaw = course + Math.sign(lead) * far; // never more than so far ahead of the suit
    if (up) this.back = null; else if (this.was.has('down') && this.pitch < 0) this.back = 0; // C let go: level again
    if (up < 0) this.pitch += (-1.05 - this.pitch) * Math.min(1, dt * 3); else if (up > 0) this.pitch += (CRUISE_TOP - this.pitch) * Math.min(1, dt * 3);
    if (s.gcas && this.pitch < 0) this.pitch *= Math.exp(-dt * 6); // pulled out just over the ground: go on level
    this.pitch = cl(this.pitch, -CRUISE_TOP, CRUISE_TOP);
    s.desk = { vs: null, yaw: this.yaw, pitch: this.pitch, climb: up > 0 };
  }
}
