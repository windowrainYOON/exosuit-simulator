// Flight school: every maneuver and attack as a short lesson, in courses that end with a mission (rings to fly through, places to
// reach, a place to defend, moving targets). Data and pure tracking only (no page), so
// missions.test.ts can fly each picture through the physics, with steady and with shaky thumbs.
import { Quaternion, Vector3 } from 'three';
import { cfg, DT } from './flight/config';
import { type Input, type Suit, ZERO_INPUT } from './flight';

export type Pose = Partial<Input>;
export type Demo = [seconds: number, pose: Pose][];
export type Kind = 'beam' | 'missile' | 'chest' | 'rocket';
export type Art = 'fwd' | 'back' | 'side' | 'yaw' | 'up' | 'down' | 'kick' | 'walk' | 'run' | 'jump' | 'launch' | 'runoff' | 'cruise' | 'speed' | 'brake' | 'flat' | 'turn' | 'tilt' | 'stop'
  | 'wheel' | 'rollpull' | 'barrel' | 'loop' | 'immel' | 'push' | 'vclimb' | 'over' | 'rocket' | 'drop' | 'dive' | 'relight' | 'gcas' | 'soft' | 'roof' | 'hero' | 'aim' | 'missile' | 'chest' | 'snipe' | 'hunt';
type Mode = Suit['mode'];
/** Where a mission begins. spot: over the park (open), low over it, or above a roof. y: feet above that floor. */
export type Start = { mode: 'hover' | 'ground' | 'cruise' | 'fall'; y: number; v?: number; up?: boolean; spot?: 'park' | 'roof'; at?: [x: number, z: number, heading: number] };
/** One stage of a mission's way: a ring to fly through (flat: lying, for straight up and down), a spot to reach (mode: and to be in there), or something to do. */
export type Gate = { kind: 'ring' | 'spot' | 'do'; x: number; y: number; z: number; r: number; yaw: number; flat?: boolean; mode?: Mode; when?: (s: Suit, l: Look) => boolean; text?: string; pose?: Pose; foes?: number; scan?: number }; // foes: a place where so many drones have to be shot down; scan: s to stay near it, slowly
/** Practice targets: for one attack, moving ones for it, a wave on its way to a place, or free ones. */
export type Drill = Kind | 'mbeam' | 'mmissile' | 'defend' | 'hunt' | 'calm' | 'call'; // calm: none at all; call: only those of an alarm (race.ts)

/** What the missions look at. Filled by Track; `kills` by the host. */
export type Look = {
  suit: Suit; floor: number; kills: number; lock: number; locks: number; sniped: boolean;
  t: number; gone: number; turned: number; rise: number; fell: number; face: number; // s; m from the start; rad (best, either way); m up / down (best); rad between the heading now and at the start
  roll: number; loop: number; turnB: number; bank: number; // rad: rolled in a barrel roll (best, + = right), path pitched over, turned while banked right, deepest right bank
  held: number; held2: number; // s the mission's hold / hold2 was true
  gate: number; missed: number; leaks: number; scan: number; // stages of the way behind, rings flown past, drones that got through
  launched: boolean; jumped: boolean; braked: boolean; soft: boolean; hard: boolean; gcas: boolean; inverted: boolean; climbed: boolean; flew: boolean; // happened since the start
};
export type Mission = {
  id: string; title: string; art: Art; limit?: number; start: Start; modes: Mode[]; // limit: s of flying before it starts over (a figure gone wrong cannot be saved); modes it may pass through
  text: string; res: string; tip: string; // text: for thumbs; res: what happens (keyboard: "keys + res"); tip: when stuck
  demo: Demo; need: number; snap?: boolean; // need: how far a hand must go to count as right
  key?: (string | undefined)[]; // key: a keyboard's own sentence per part (else made from the pose)
  phase?: (l: Look, i: Input) => number; say?: (string | undefined)[]; // which part of the demo is wanted now, with its own sentence
  hold?: (s: Suit) => boolean; hold2?: (s: Suit) => boolean;
  task?: boolean; course?: Gate[]; miss?: number; defend?: { x: number; z: number; n: number; leaks: number }; drill?: Drill; moving?: boolean; // task: the mission at the end of a course; miss: rings that may be missed; moving: only hits made on the move count
  shoot?: Kind; lands?: boolean; // lands: touching down (even hard) is part of it
  now: (l: Look) => [value: number, goal: number, label: string];
};

export const HUNT = 8, WAVE = 12;
const D = 180 / Math.PI, int = Math.floor, cap = (v: number, g: number) => Math.min(v, g);
const out = (v: number): Pose => ({ lx: -v, rx: v }), both = (v: number): Pose => ({ ly: v, ry: v });
const deg = (v: number, g: number): [number, number, string] => [v * D, g, `${int(cap(Math.max(v, 0) * D, g))}/${g}°`];
const m = (v: number, g: number): [number, number, string] => [v, g, `${int(cap(v, g))}/${g} m`];
const sec = (v: number, g: number): [number, number, string] => [v, g, `${cap(v, g).toFixed(1)}/${g.toFixed(1)}초`];
const yes = (b: boolean, part: number, label: string): [number, number, string] => [b ? 1 : cap(part, 0.99), 1, label];
const kmh = (s: Suit) => s.vel.length() * 3.6;
const HOVER: Start = { mode: 'hover', y: 11 }, SKY: Start = { mode: 'cruise', y: 260, v: 60 }, GROUND: Start = { mode: 'ground', y: 0 };
const gap = (i: Input) => (i.ly - i.ry) / 2;
const barrel = (r: 1 | -1): Mission => ({
  id: r > 0 ? 'barrelR' : 'barrelL', title: r > 0 ? '배럴 롤 오른쪽' : '배럴 롤 왼쪽', art: 'barrel', start: SKY, modes: ['cruise'], need: 0.6,
  text: '', res: '', tip: '순서가 중요합니다. 먼저 위아래로 끝까지 벌리고, 그대로 안쪽으로 모으세요.',
  demo: [[0.5, {}], [0.7, { ly: r, ry: -r }], [1.5, { ly: r, ry: -r, lx: 0.9, rx: -0.9 }]],
  say: [, r > 0 ? '① 왼손 위로, 오른손 아래로 끝까지.' : '① 왼손 아래로, 오른손 위로 끝까지.', '② 그대로 양손을 안쪽으로 모으세요. 계속 돕니다.'],
  key: [, r > 0 ? '① Shift + W + K를 누르세요.' : '① Shift + S + I를 누르세요.', '② 그대로 D + J도 누르세요. 계속 돕니다.'],
  phase: (_l, i) => (gap(i) * r >= 0.6 ? 2 : 1), now: (l) => deg(l.roll * r, 360),
});

/** Rings one after another, each turned from the one before it to the one after it. */
export function way(from: [number, number, number], pts: [x: number, y: number, z: number, flat?: 1][], r: number): Gate[] {
  return pts.map(([x, y, z, flat], i) => { const a = i ? pts[i - 1] : from, b = pts[i + 1] ?? [2 * x - a[0], y, 2 * z - a[2]]; return { kind: 'ring', x, y, z, r, flat: !!flat, yaw: Math.atan2(b[0] - a[0], b[2] - a[2]) }; });
}
const spot = (x: number, z: number, r: number, mode: Mode, text?: string): Gate => ({ kind: 'spot', x, y: 0, z, r, yaw: 0, mode, text });
const todo = (text: string, pose: Pose, when: Gate['when']): Gate => ({ kind: 'do', x: 0, y: 0, z: 0, r: 0, yaw: 0, text, pose, when });
/** A mission flown along a way. */
export const run = (m: Omit<Mission, 'art' | 'demo' | 'now' | 'res' | 'need' | 'text' | 'task' | 'phase'> & { course: Gate[]; text: string }, unit: string): Mission => ({
  ...m, art: 'hunt', res: '', need: 0.8, task: true, demo: m.course.map((g) => [3, g.pose ?? {}]), say: m.course.map((g) => g.text ?? m.text), phase: (l) => Math.min(l.gate, m.course.length - 1),
  now: (l) => [l.gate, m.course.length, `${unit} ${Math.min(l.gate + (l.gate < m.course.length ? 1 : 0), m.course.length)}/${m.course.length}`],
});
export const EVERY: Mode[] = ['hover', 'cruise', 'fall', 'flip', 'ground'];

export const MISSIONS: Mission[] = [
  // Hover
  { id: 'fwd', title: '앞으로', art: 'fwd', start: HOVER, modes: ['hover'], need: 0.3, demo: [[0.5, {}], [2, both(-0.6)]],
    text: '양손을 함께 아래로 당기세요.', res: '앞으로 갑니다.', tip: '두 엄지를 같이 아래로 당기고 그대로 있으세요.', now: (l) => m(l.gone, 15) },
  { id: 'steer', title: '전진하며 회전', art: 'yaw', start: HOVER, modes: ['hover'], need: 0.3, demo: [[0.4, {}], [2.6, { ly: -0.6, ry: -0.6, lx: -0.7 }]],
    text: '아래로 당긴 채 왼손을 바깥으로. 오른쪽으로 돕니다.', res: '앞으로 가며 오른쪽으로 돕니다.', tip: '더 벌린 손의 반대쪽으로 돕니다. 많이 벌릴수록 급하게 돕니다.', now: (l) => deg(l.turned, 90) },
  { id: 'back', title: '뒤로', art: 'back', start: HOVER, modes: ['hover'], need: 0.3, demo: [[0.5, {}], [2.4, both(0.6)]],
    text: '양손을 함께 위로 미세요.', res: '뒤로 갑니다.', tip: '두 엄지를 같이 위로 밀고 그대로 있으세요.', now: (l) => m(l.gone, 8) },
  { id: 'side', title: '옆으로', art: 'side', start: HOVER, modes: ['hover'], need: 0.3, demo: [[0.5, {}], [2, { lx: 0.5, rx: 0.5 }]],
    text: '양손을 함께 오른쪽으로. 분사를 밀어 왼쪽으로 갑니다.', res: '왼쪽으로 갑니다.', tip: '두 손을 같은 쪽으로 미세요. 몸은 반대쪽으로 갑니다.', now: (l) => m(l.gone, 8) },
  { id: 'yaw', title: '제자리 회전', art: 'yaw', start: HOVER, modes: ['hover'], need: 0.3, demo: [[0.5, {}], [2.2, { ly: -0.6, ry: 0.6 }]],
    text: '왼손은 아래, 오른손은 위로. 오른쪽으로 돕니다.', res: '오른쪽으로 돕니다.', tip: '두 손을 서로 반대로 움직이고 그대로 있으세요.', now: (l) => deg(l.turned, 180) },
  { id: 'up', title: '수직 상승', art: 'up', start: HOVER, modes: ['hover'], need: 0.25, demo: [[0.5, {}], [2, out(0.6)]],
    text: '양손을 바깥으로 벌리세요. 손 추력으로 곧게 오릅니다.', res: '곧게 올라갑니다.', tip: '왼손은 왼쪽, 오른손은 오른쪽으로 벌리고 있으세요.', now: (l) => m(l.rise, 15) },
  { id: 'down', title: '수직 하강', art: 'down', start: { mode: 'hover', y: 40 }, modes: ['hover'], need: 0.25, demo: [[0.5, {}], [2, out(-0.5)]],
    text: '양손을 안쪽으로 천천히 모으세요.', res: '곧게 내려갑니다.', tip: '확 튕기면 추력이 꺼져 떨어집니다. 천천히 모으세요.', now: (l) => m(l.fell, 15) },
  { id: 'kick', title: '공중 도약', art: 'kick', start: { mode: 'hover', y: 20 }, modes: ['hover'], need: 0.6, demo: [[0.5, {}], [1.5, out(1)], [0.8, {}]],
    text: '양손을 끝까지 벌리고 1초. 고리가 차면 솟구칩니다.', res: '1초 뒤 솟구칩니다.', tip: '끝까지 벌린 채 고리가 다 찰 때까지 기다리세요.',
    now: (l) => yes(l.launched, l.suit.launchT / cfg.launchTime, `${cap(l.suit.launchT, 1).toFixed(1)}/1.0초`) },
  // Ground
  { id: 'land', title: '착지', art: 'down', start: { mode: 'hover', y: 12 }, modes: ['hover', 'ground'], lands: true, need: 0.25, demo: [[0.5, {}], [2.2, out(-0.5)]],
    text: '양손을 안쪽으로 조금 모아 땅까지 내려가세요.', res: '땅까지 내려갑니다.', tip: '확 튕기면 추력이 꺼져 떨어집니다. 천천히 모으세요.',
    now: (l) => { const h = Math.max(0, l.suit.pos.y - cfg.comHeight - l.floor); return yes(l.suit.mode === 'ground', 1 - h / 12, `남은 높이 ${Math.ceil(h)} m`); } },
  { id: 'walk', title: '걷기', art: 'walk', start: GROUND, modes: ['ground'], need: 0.3, demo: [[0.5, {}], [2.5, { ly: 0.8 }]],
    text: '왼손을 미는 쪽으로 걷습니다. 위로 밀어 보세요.', res: '걷습니다. J와 L은 방향입니다.', tip: '두 손을 한 번 떼고, 왼손만 위로 미세요.', now: (l) => m(l.gone, 5) },
  { id: 'run', title: '달리기', art: 'run', start: GROUND, modes: ['ground'], need: 0.95, demo: [[0.5, {}], [2.5, { ly: 1 }]], hold: (s) => s.running,
    text: '왼손을 끝까지 밀고 계세요. 곧 달립니다.', res: '달립니다.', tip: '스틱 끝까지 밀어야 달립니다. 조금 덜 밀면 걷기입니다.', now: (l) => sec(l.held, 2) },
  { id: 'runback', title: '달리다 돌아서기', art: 'run', start: GROUND, modes: ['ground'], need: 0.95, demo: [[0.3, {}], [1.4, { ly: 1 }], [1.8, { ly: -1 }]], hold: (s) => s.running,
    text: '', res: '', tip: '민 쪽으로 몸이 돌아 달립니다. 화면은 그대로입니다.', key: [, '① Shift + W로 달리세요.', '② 달리면서 Shift + S로 바꾸세요.'], say: [, '① 왼손을 끝까지 위로 밀어 달리세요.', '② 그대로 왼손만 끝까지 아래로. 몸이 돌아 달립니다.'],
    phase: (l) => (l.held >= 0.5 ? 2 : 1), now: (l) => yes(l.face > 2.6 && l.suit.running, Math.min(0.9, l.face / Math.PI + (l.held >= 0.5 ? 0.2 : 0)), `${int(l.face * D)}/180°`) },
  { id: 'jump', title: '점프', art: 'jump', start: GROUND, modes: ['ground'], need: 1, demo: [[0.7, {}], [0.2, { to: 1 }], [1.3, {}]],
    text: 'TAKE OFF를 짧게 톡 누르세요.', res: '', tip: '0.5초 안에 떼야 점프입니다. 길게 누르면 이륙합니다.', now: (l) => yes(l.jumped, 0, '0/1') },
  { id: 'takeoff', title: '이륙', art: 'launch', start: GROUND, modes: ['ground', 'hover'], need: 1, demo: [[0.5, {}], [0.9, { to: 1 }], [1.2, {}]],
    text: 'TAKE OFF를 꾹 누르고 계세요. 저절로 떠오릅니다.', res: '', tip: '고리가 다 찰 때까지 떼지 마세요. 짧게 누르면 점프만 합니다.',
    now: (l) => yes(l.launched, l.suit.launchT / cfg.takeoffHold, `${cap(l.suit.launchT, cfg.takeoffHold).toFixed(1)}/${cfg.takeoffHold}초`) },
  { id: 'runoff', title: '달리며 이륙', art: 'runoff', start: GROUND, modes: ['ground', 'cruise', 'hover'], need: 0.95, demo: [[0.4, {}], [1.5, { ly: 1 }], [0.9, { ly: 1, to: 1 }], [0.9, {}]],
    text: '', res: '', tip: '달리는 동안 왼손은 계속 끝까지. TAKE OFF는 고리가 찰 때까지 꾹.', key: [, '① Shift + W를 누르고 달리세요.', '② 달리면서 Space를 꾹 누르고 계세요.'], say: [, '① 왼손을 끝까지 밀어 달리세요.', '② 달리면서 TAKE OFF를 꾹 누르고 계세요.'],
    phase: (l) => (l.suit.running ? 2 : 1), now: (l) => yes(l.launched && l.suit.mode === 'cruise', l.suit.running ? 0.4 + l.suit.launchT : 0, l.suit.running ? `${cap(l.suit.launchT, 0.5).toFixed(1)}/0.5초` : '달리기') },
  // Cruise
  { id: 'cruise', title: '순항 진입', art: 'cruise', start: { mode: 'hover', y: 120 }, modes: ['hover', 'cruise'], need: 0.9, demo: [[0.5, {}], [2.6, both(-1)]],
    text: '양손을 끝까지 아래로 당겨 몸을 눕히세요.', res: '몸이 눕고 순항으로 바뀝니다.', tip: '끝까지 당긴 채 기다리세요. 빨라지면 순항으로 바뀝니다.',
    now: (l) => { const v = Math.hypot(l.suit.vel.x, l.suit.vel.z); return yes(l.suit.mode === 'cruise', v / cfg.cruiseEnterSpeed, `${int(v * 3.6)}/${Math.round(cfg.cruiseEnterSpeed * 3.6)} km/h`); } },
  { id: 'speed', title: '가속', art: 'speed', start: { mode: 'cruise', y: 180, v: 28 }, modes: ['cruise'], need: 0.5, demo: [[0.6, {}], [2.4, out(1)]],
    text: '손을 뗐다가, 양손을 바깥으로 벌리세요.', res: '빨라집니다.', key: [, '키를 뗐다가, Shift + A + L을 누르고 계세요.'], tip: '끝까지 벌릴수록 빨라집니다. 220 km/h까지 유지하세요.', now: (l) => [kmh(l.suit), 220, `${int(kmh(l.suit))}/220 km/h`] },
  { id: 'brake', title: '에어브레이크', art: 'brake', start: { mode: 'cruise', y: 220, v: 80 }, modes: ['cruise'], need: 0.3, demo: [[0.5, {}], [2, out(-0.55)]],
    text: '양손을 안쪽으로 천천히. 등판이 열리며 느려집니다.', res: '등판이 열리며 느려집니다.', tip: '확 튕기면 추력이 꺼집니다. 천천히 모으고 계세요.',
    now: (l) => [288 - kmh(l.suit), 158, `${int(kmh(l.suit))} → 130 km/h`] },
  { id: 'turn', title: '선회', art: 'turn', start: { mode: 'cruise', y: 200, v: 50 }, modes: ['cruise'], need: 0.4, demo: [[0.5, {}], [2.4, { ry: -0.85 }]],
    text: '오른손만 아래로. 오른쪽으로 기울며 돕니다.', res: '오른쪽으로 기울며 돕니다.', tip: '왼손은 떼고 오른손만 아래로 당기세요. 왼손만 당기면 왼쪽입니다.', now: (l) => deg(l.turned, 90) },
  { id: 'flat', title: '수평 틀기', art: 'flat', start: { mode: 'cruise', y: 200, v: 50 }, modes: ['cruise'], need: 0.4, demo: [[0.5, {}], [2.4, { lx: 0.8, rx: 0.8 }]],
    text: '양손을 함께 오른쪽으로. 기울지 않고 왼쪽으로 틉니다.', res: '기울지 않고 왼쪽으로 틉니다.', tip: '위아래로는 움직이지 말고 옆으로만 미세요.', now: (l) => deg(l.turned, 60) },
  { id: 'tilt', title: '체중 이동 선회', art: 'tilt', start: { mode: 'cruise', y: 200, v: 50 }, modes: ['cruise'], need: 0.35, demo: [[0.5, {}], [2.4, { rx: 0.8, ry: -0.7 }]],
    text: '오른손을 오른쪽 아래 대각선으로. 왼쪽으로 깊게 돕니다.', res: '왼쪽으로 깊게 돕니다.', tip: '오른손 하나만, 대각선으로 당기고 계세요.', now: (l) => deg(l.turned, 90) },
  { id: 'stop', title: '급정지', art: 'stop', start: { mode: 'cruise', y: 160, v: 45 }, modes: ['cruise', 'hover'], need: 0.95, snap: true, demo: [[1.1, {}], [0.6, both(1)], [0.6, {}]],
    text: '손을 뗐다가, 양손을 한 번에 위로 튕기세요.', res: '그 자리에 멈춥니다.', key: [, '키를 뗐다가, Shift + W + I를 한 번에 누르세요.'], tip: '천천히 밀면 하강입니다. 스틱 끝까지 아주 빠르게 튕기세요.', now: (l) => yes(l.braked, 0, '0/1') },
  // Aerobatics
  { id: 'wheel', title: '양손 반대로 롤', art: 'wheel', start: SKY, modes: ['cruise'], need: 0.6, demo: [[0.5, {}], [1.4, { ly: 0.9, ry: -0.9 }], [0.3, {}], [1.4, { ly: -0.9, ry: 0.9 }]],
    text: '', res: '', tip: '자동차 핸들을 돌리듯 두 손을 서로 반대로. 손을 떼면 수평으로 돌아옵니다.', key: [, '① Shift + W + K를 누르고 계세요. 오른쪽으로 눕습니다.', , '② 이번엔 Shift + S + I. 왼쪽으로 눕습니다.'], say: [, '① 왼손 위, 오른손 아래. 핸들처럼 오른쪽으로 눕습니다.', , '② 이번엔 반대로. 왼쪽으로 눕습니다.'],
    hold: (s) => s.bank > 50 / D, hold2: (s) => s.bank < -50 / D, phase: (l) => (l.held >= 0.7 ? 3 : 1), now: (l) => sec(cap(l.held, 0.7) + cap(l.held2, 0.7), 1.4) },
  { id: 'rollpull', title: '롤하고 피치업', art: 'rollpull', limit: 16, start: SKY, modes: ['cruise'], need: 0.6, demo: [[0.5, {}], [0.8, { ly: 0.9, ry: -0.9 }], [2.6, { ry: -1 }]],
    text: '', res: '', tip: '오른손은 끝까지 아래로 둔 채, 왼손만 가운데로 돌려놓으세요. 기울기는 두 손을 다 뗄 때까지 유지됩니다.',
    key: [, '① Shift + W + K로 눕히세요.', '② W만 떼세요. Shift + K는 그대로.'], say: [, '① 왼손 위, 오른손 아래로 눕히세요.', '② 오른손은 그대로, 왼손만 떼세요. 누운 채 당겨 돕니다.'], phase: (l) => (l.bank > 45 / D ? 2 : 1), now: (l) => deg(l.turnB, 90) },
  barrel(1), barrel(-1),
  { id: 'loop', title: '루프', art: 'loop', limit: 16, start: { ...SKY, v: 70 }, modes: ['cruise'], need: 0.8, demo: [[0.5, {}], [4.5, both(-1)]],
    text: '양손을 끝까지 아래로 당기고 버티세요.', res: '한 바퀴 돌 때까지 버티세요.', tip: '손을 풀면 루프가 끊깁니다. 한 바퀴 돌 때까지 끝까지 당기세요.', now: (l) => deg(l.loop, 330) },
  { id: 'immel', title: '반 루프 뒤집기', art: 'immel', limit: 14, start: { ...SKY, v: 85 }, modes: ['cruise'], need: 0.8, demo: [[0.5, {}], [2.1, both(-1)], [1.6, {}]],
    text: '', res: '', tip: '거꾸로 뒤집히는 순간 두 손을 모두 떼세요. 저절로 바로 섭니다.', key: [, '① Shift + S + K를 뒤집힐 때까지 누르세요.', '② 키를 떼세요. 반대 방향으로 바로 섭니다.'], say: [, '① 양손을 끝까지 당겨 뒤집힐 때까지.', '② 손을 떼세요. 반대 방향으로 바로 섭니다.'],
    phase: (l) => (l.inverted ? 2 : 1), now: (l) => yes(l.inverted && l.face > 2.1 && Math.abs(l.suit.bank) < 0.35, l.loop / Math.PI * 0.9, l.inverted ? '손 떼기' : `${int(cap(l.loop * D, 180))}/180°`) },
  { id: 'push', title: '푸시 다운', art: 'push', start: { ...SKY, y: 420 }, modes: ['cruise'], need: 0.3, demo: [[0.5, {}], [2.4, both(0.6)]],
    text: '양손을 천천히 위로. 몸이 뜨며 머리부터 내려갑니다.', res: '머리부터 내려갑니다.', tip: '빠르게 튕기면 급정지입니다. 천천히 절반만 미세요.',
    now: (l) => { const a = -Math.asin(l.suit.vel.y / Math.max(l.suit.vel.length(), 1)); return deg(a, 35); } },
  { id: 'vclimb', title: '수직 상승 비행', art: 'vclimb', limit: 18, start: { ...SKY, y: 160, v: 60 }, modes: ['cruise'], need: 0.4, demo: [[0.5, {}], [3.2, both(-0.65)], [1.6, {}]],
    text: '', res: '', tip: '세게 당기면 루프가 됩니다. 절반쯤 당겨 가파르게 오르다가 손을 떼세요.', key: [, '① S + K를 누르고 가파르게 오르세요.', '② 키를 떼세요. 곧장 위로 계속 갑니다.'], say: [, '① 양손을 절반쯤 당겨 가파르게 오르세요.', '② 손을 떼세요. 곧장 위로 계속 갑니다.'],
    hold: (s) => s.vClimb, phase: (l) => (l.climbed ? 2 : 1), now: (l) => [cap(Math.asin(Math.max(l.suit.vel.y, 0) / Math.max(l.suit.vel.length(), 1)) * D / 60, 1) * 0.5 + l.held / 3, 1, l.climbed ? `${cap(l.held, 1.5).toFixed(1)}/1.5초` : `${int(cap(Math.asin(Math.max(l.suit.vel.y, 0) / Math.max(l.suit.vel.length(), 1)) * D, 60))}/60°`] },
  { id: 'over', title: '꼭대기 넘기', art: 'over', limit: 12, start: { mode: 'cruise', y: 160, v: 50, up: true }, modes: ['cruise'], need: 0.5, demo: [[0.8, {}], [2.6, both(-0.9)]],
    text: '수직으로 오르는 중입니다. 양손을 당겨 뒤로 넘기세요.', res: '꼭대기를 넘습니다.', tip: '뒤집혀 내려올 때까지 계속 당기세요. 위로 밀면 순항으로 돌아갑니다.', now: (l) => deg(l.loop, 130) },
  { id: 'rocket', title: '로켓 상승', art: 'rocket', start: { mode: 'hover', y: 20 }, modes: ['hover', 'cruise'], need: 0.6, demo: [[0.5, {}], [3, out(1)]],
    text: '양손을 끝까지 벌리고 버티세요. 도약이 수직 비행이 됩니다.', res: '계속 누르면 수직 비행이 됩니다.', tip: '솟구친 뒤에도 손을 풀지 말고 1초 더 벌리세요.',
    now: (l) => yes(l.climbed, l.launched ? 0.5 + l.suit.launchHoldT / 2 : l.suit.launchT / 2, l.launched ? '계속 벌리기' : `${cap(l.suit.launchT, 1).toFixed(1)}/1.0초`) },
  // Falling and landing
  { id: 'drop', title: '자유 낙하', art: 'drop', start: { mode: 'cruise', y: 560, v: 45 }, modes: ['cruise', 'fall'], need: 0.95, snap: true, demo: [[0.5, {}], [0.5, out(-1)], [2.4, {}]], hold: (s) => s.mode === 'fall',
    text: '', res: '', tip: '천천히 모으면 에어브레이크입니다. 손을 뗐다가 끝까지 확 튕기세요.', key: [, '① 키를 뗐다가 Shift + D + J를 한 번에 누르세요. 추력이 꺼집니다.', '② 키를 떼고 떨어지세요.'], say: [, '① 양손을 안쪽 끝까지 확 튕기세요. 추력이 꺼집니다.', '② 손을 떼고 떨어지세요.'], phase: (l) => (l.suit.mode === 'fall' ? 2 : 1), now: (l) => sec(l.held, 2) },
  { id: 'dive', title: '머리부터 다이빙', art: 'dive', start: { mode: 'fall', y: 760, v: -35 }, modes: ['fall'], need: 0.35, demo: [[0.5, {}], [3, out(-0.7)]],
    text: '떨어지는 중입니다. 양손을 안쪽으로 모으고 계세요.', res: '머리부터 떨어집니다.', tip: '모으고 있는 동안만 머리부터 떨어집니다.', now: (l) => [kmh(l.suit), 230, `${int(kmh(l.suit))}/230 km/h`] },
  { id: 'relight', title: '추력 다시 켜기', art: 'relight', start: { mode: 'fall', y: 420, v: -40 }, modes: ['fall', 'cruise', 'hover'], need: 0.5, demo: [[0.8, {}], [1.6, out(0.95)]],
    text: '떨어지는 중입니다. 양손을 바깥으로 크게 벌리세요.', res: '추력이 켜집니다.', tip: '스틱을 절반 넘게 벌려야 켜집니다.', now: (l) => yes(l.suit.mode === 'cruise' || l.suit.mode === 'hover', 0, '추력 꺼짐') },
  { id: 'gcas', title: '자동 충돌 회피', art: 'gcas', start: { mode: 'cruise', y: 75, v: 40 }, modes: ['cruise'], need: 0.2, demo: [[0.5, {}], [2.6, both(0.4)]],
    text: '양손을 살짝 위로 밀어 땅으로 내려가세요. 슈트가 구합니다.', res: '땅 앞에서 슈트가 끌어올립니다.', tip: '너무 가파르면 못 구합니다. 살짝만 미세요.',
    now: (l) => yes(l.gcas, 1 - (l.suit.pos.y - l.floor) / 80, `높이 ${int(l.suit.pos.y - l.floor)} m`) },
  { id: 'soft', title: '사뿐히 착지', art: 'soft', start: { mode: 'hover', y: 5 }, modes: ['hover', 'ground'], need: 0.2, demo: [[0.5, {}], [0.65, out(-0.55)]],
    text: '안쪽으로 살짝 모았다 떼기를 반복하세요.', res: '', key: [, 'D + J를 톡톡 눌렀다 떼기를 반복하세요.'], tip: '땅에 닿을 때 천천히 내려와야 합니다. 짧게 끊어서 모으세요.',
    now: (l) => { const h = Math.max(0, l.suit.pos.y - cfg.comHeight - l.floor); return yes(l.suit.mode === 'ground' && !l.hard, 1 - h / 5, `남은 높이 ${h.toFixed(1)} m`); } },
  { id: 'roof', title: '옥상 착지', art: 'roof', start: { mode: 'hover', y: 14, spot: 'roof' }, modes: ['hover', 'ground'], lands: true, need: 0.25, demo: [[0.5, {}], [2, out(-0.5)]],
    text: '아래가 옥상입니다. 양손을 조금 모아 내려앉으세요.', res: '옥상에 내려앉습니다.', tip: '옥상 밖으로 나갔다면 앞뒤로 움직여 다시 위로 오세요.',
    now: (l) => { const h = Math.max(0, l.suit.pos.y - cfg.comHeight - l.floor); return yes(l.suit.onGround && l.floor > 3, 1 - h / 14, `남은 높이 ${Math.ceil(h)} m`); } },
  { id: 'hero', title: '히어로 착지', art: 'hero', start: { mode: 'fall', y: 170, v: -30 }, modes: ['fall', 'flip', 'hover', 'ground'], lands: true, need: 1, demo: [[3, {}]],
    key: ['키를 떼고 기다리세요. 땅 앞에서 몸을 돌려 내리꽂습니다.'], text: '손을 떼고 기다리세요. 땅 앞에서 몸을 돌려 내리꽂습니다.', res: '', tip: '양손을 벌리면 추력이 켜집니다. 아무것도 누르지 마세요.', now: (l) => yes(l.hard, 1 - (l.suit.pos.y - l.floor) / 170, `높이 ${int(l.suit.pos.y - l.floor)} m`) },
  // Attacks
  { id: 'beam', title: '손 빔', art: 'aim', start: { mode: 'hover', y: 45 }, modes: ['hover'], shoot: 'beam', need: 1, demo: [[1.6, {}], [0.8, { rt: 1 }], [0.6, {}]],
    text: '', res: '', tip: '상자가 빨간색일 때 누르세요. 떼는 순간 나갑니다. 버튼 아래 취소로 끌어 떼면 안 나갑니다.', say: ['① 가운데 원을 드론에 1초. 빨간 상자가 뜹니다.', '② BEAM을 눌렀다 떼세요. 뗄 때 나갑니다.'], phase: (l) => (l.locks ? 1 : 0), now: (l) => [l.kills, 3, `손 빔 ${cap(l.kills, 3)}/3`] },
  { id: 'missile', title: '유도 미사일', art: 'missile', start: { mode: 'cruise', y: 260, v: 42 }, modes: ['cruise'], shoot: 'missile', need: 1, demo: [[1.8, {}], [0.25, { ms: 1 }], [0.7, {}]],
    text: '', res: '', tip: 'MISSILE은 락온되면 켜집니다. 3 km 안이면 어디든 쫓아갑니다.', say: ['① 멀리 있는 드론에 원을 1초 맞추세요.', '② MISSILE을 눌렀다 떼세요. 알아서 쫓아갑니다.'], phase: (l) => (l.locks ? 1 : 0), now: (l) => [l.kills, 3, `미사일 ${cap(l.kills, 3)}/3`] },
  { id: 'chest', title: '가슴 빔', art: 'chest', start: { mode: 'hover', y: 45 }, modes: ['hover', 'ground'], shoot: 'chest', need: 1, demo: [[1.4, {}], [1.5, { lt: 1, rt: 1 }], [0.8, {}]],
    text: '', res: '', tip: '고리가 다 차기 전에 떼면 취소됩니다. 쏜 뒤 4초는 다시 못 씁니다.', say: ['① 표적 무리에 원을 맞춰 락온하세요.', '② 양쪽 BEAM을 함께 누르고, 고리가 다 차면 떼세요.'], phase: (l) => (l.locks ? 1 : 0), now: (l) => [l.kills, 3, `가슴 빔 ${cap(l.kills, 3)}/3`] },
  { id: 'snipe', title: '로켓 정밀 조준', art: 'snipe', start: { mode: 'hover', y: 95 }, modes: ['hover'], shoot: 'rocket', need: 1, demo: [[0.8, {}], [2, { rk: 1 }], [0.8, {}]],
    text: '', res: '', say: [, '① ROCKET을 누르고 계세요. 정밀 조준이 됩니다.', '② 두 겹 상자가 떴습니다. ROCKET을 떼세요.'], phase: (l) => (l.sniped ? 2 : 1), tip: '누른 채 끌면 조준이 움직입니다. 락온이 없으면 BEAM(손 빔, 가슴 빔)도 똑같이 조준합니다.', now: (l) => [l.kills, 2, `로켓 ${cap(l.kills, 2)}/2`] },
  // Attacks on the move
  { id: 'mbeam', title: '움직이며 손 빔', art: 'aim', start: { mode: 'hover', y: 45 }, modes: ['hover', 'cruise'], shoot: 'beam', drill: 'mbeam', moving: true, need: 1, demo: [[1.8, both(-0.5)], [0.8, { rt: 1 }], [0.6, {}]],
    text: '', res: '', tip: '멈춰서 맞히면 세지 않습니다. 앞으로 날면서 드론을 원 안에 두고 쏘세요.', say: ['① 양손을 당겨 앞으로 날며 드론을 원에 넣으세요.', '② 멈추지 말고 BEAM을 눌렀다 떼세요.'], key: ['① S + K로 앞으로 날며 드론을 원에 넣으세요.'], phase: (l) => (l.locks ? 1 : 0), now: (l) => [l.kills, 3, `이동 사격 ${cap(l.kills, 3)}/3`] },
  { id: 'mmissile', title: '순항하며 미사일', art: 'missile', start: { mode: 'cruise', y: 260, v: 42 }, modes: ['cruise'], shoot: 'missile', drill: 'mmissile', need: 1, demo: [[1.8, {}], [0.25, { ms: 1 }], [0.7, {}]],
    text: '', res: '', tip: '드론이 옆으로 달아납니다. 가는 쪽으로 몸을 틀어 원 안에 1초 두면 락온됩니다.', say: ['① 가로질러 나는 드론을 따라 틀어 1초 겨누세요.', '② MISSILE을 눌렀다 떼세요. 달아나도 쫓아갑니다.'], phase: (l) => (l.locks ? 1 : 0), now: (l) => [l.kills, 3, `미사일 ${cap(l.kills, 3)}/3`] },
  // Missions, one at the end of each course
  run({ id: 'rings', title: '고리 통과', start: { mode: 'hover', y: 11, at: [0, -62, 0] }, modes: ['hover', 'cruise'], text: '초록 고리를 차례로 통과하세요. 화살표가 다음 고리입니다.', tip: '고리 쪽으로 먼저 몸을 돌리고 앞으로 가세요. 높이는 양손을 벌리거나 모아 맞춥니다.',
    key: [, , 'A + L로 곧게 오르세요. 위에 누운 고리입니다.', , , 'D + J로 내려가세요. 아래에 누운 고리입니다.'], course: way([0, 12, -62], [[0, 12, -30], [24, 13, 2], [24, 30, 3, 1], [0, 36, 36], [-32, 32, 14], [-34, 16, 13, 1], [-24, 12, -16]], 5.5).map((g, i) => (i === 2 ? { ...g, text: '위에 누운 고리입니다. 양손을 벌려 곧게 오르세요.' } : i === 5 ? { ...g, text: '아래에 누운 고리입니다. 양손을 천천히 모아 내려가세요.' } : g)) }, '고리'),
  run({ id: 'sky', title: '하늘길', start: { mode: 'cruise', y: 180, v: 45, at: [0, 380, Math.PI] }, modes: ['cruise', 'hover'], miss: 3, text: '고리를 따라 나세요. 세 개까지는 놓쳐도 됩니다.', tip: '한 손만 당기면 그쪽으로 기울며 돌고, 양손을 함께 옆으로 밀면 평평하게 틉니다. 빠르면 에어브레이크를 쓰세요.',
    course: way([0, 180, 380], [[0, 180, 90], [-80, 188, -190], [50, 212, -470], [110, 185, -760], [10, 155, -1040], [-100, 170, -1330], [-30, 205, -1620], [60, 185, -1910]], 24) }, '고리'),
  run({ id: 'sprint', title: '지점 달리기', start: { mode: 'ground', y: 0, at: [0, -60, 0] }, modes: ['ground'], text: '빛기둥이 선 곳까지 달려가세요.', tip: '왼손을 빛기둥 쪽으로 끝까지 밀고 계세요. 빛기둥이 안 보이면 화살표 쪽입니다.',
    key: ['W를 눌러 첫 빛기둥까지 걸어가세요.', '이번엔 Shift + W로 달리세요.'], course: [spot(0, -38, 4, 'ground', '첫 빛기둥까지 왼손을 밀어 걸어가세요.'), spot(34, -8, 5, 'ground', '이번엔 끝까지 밀어 달리세요.'), spot(-30, 30, 5, 'ground', '반대쪽입니다. 달리면서 방향을 돌리세요.'), spot(20, 62, 5, 'ground'), todo('도착했습니다. TAKE OFF를 짧게 톡 눌러 점프하세요.', { to: 1 }, (_s, l) => l.jumped)] }, '지점'),
  run({ id: 'relay', title: '이륙부터 착지까지', start: { mode: 'ground', y: 0, at: [0, 40, Math.PI] }, modes: EVERY, lands: true, miss: 9, text: '순항으로 고리를 지나세요.', tip: '막히면 천천히: 이륙은 TAKE OFF를 꾹, 순항은 양손을 끝까지 당기기, 정지는 양손을 위로 튕기기입니다.',
    key: [, 'Shift + S + K를 누르고 계세요. 순항으로 바뀝니다.', '키를 뗐다가 S + K로 올라, 고리를 지나세요.', , , , , 'Shift + W + I를 한 번에 눌러 멈추세요.'], course: [todo('TAKE OFF를 꾹 눌러 이륙하세요.', { to: 1 }, (s, l) => l.launched && s.mode !== 'ground'), todo('양손을 끝까지 당겨 순항으로 바꾸세요.', both(-1), (s) => s.mode === 'cruise'),
      ...way([0, 40, -100], [[0, 70, -420], [95, 90, -640], [245, 90, -650], [300, 75, -430], [150, 60, -190]], 34).map((g, i) => (i ? g : { ...g, text: '양손을 뗐다가 다시 당겨 올라, 고리를 지나세요.' })), todo('양손을 한 번에 위로 튕겨 그 자리에 멈추세요.', both(1), (s) => s.mode === 'hover'), { ...spot(0, 0, 30, 'ground', '잔디밭의 빛기둥 안에 착지하세요.'), pose: undefined }] }, '단계'),
  { id: 'defend', title: '방어전', art: 'hunt', task: true, start: { mode: 'hover', y: 45, at: [0, 0, Math.PI] }, modes: EVERY, lands: true, drill: 'defend', defend: { x: 0, z: -40, n: WAVE, leaks: 3 }, need: 1, demo: [[3, {}]],
    text: '파란 기지로 오는 드론을 막으세요. 셋이 닿으면 다시 합니다.', res: '', tip: '멀리 있으면 MISSILE, 가까우면 BEAM, 뭉쳐 오면 두 BEAM을 함께. 화살표가 기지에 가장 가까운 드론입니다.', now: (l) => [l.kills, WAVE, `격추 ${cap(l.kills, WAVE)}/${WAVE} · 놓침 ${l.leaks}/3`] },
  { id: 'hunt', title: '이동 표적 추격', art: 'hunt', task: true, start: { mode: 'hover', y: 45 }, modes: EVERY, lands: true, drill: 'hunt', need: 1, demo: [[3, {}]],
    text: '레이더와 화살표로 움직이는 표적을 찾아 맞히세요.', res: '', tip: '300 m 안은 BEAM, 더 멀면 MISSILE이나 ROCKET. 건물 뒤는 락온되지 않으니 돌아 나가세요.', now: (l) => [l.kills, HUNT, `표적 ${cap(l.kills, HUNT)}/${HUNT}`] },
];
export const mission = (id: string) => MISSIONS.find((q) => q.id === id)!;

export type Chapter = { id: string; name: string; about: string; ids: string[]; extra?: boolean };
/** The training in its order: lessons, then the mission that uses them. extra: not part of it, for whoever wants more. */
export const CHAPTERS: Chapter[] = [
  { id: 'hover', name: '호버링', about: '제자리 비행. 미션: 고리 통과', ids: ['fwd', 'back', 'side', 'yaw', 'steer', 'up', 'down', 'rings'] },
  { id: 'cruise', name: '순항', about: '빠른 비행. 미션: 하늘길', ids: ['speed', 'turn', 'tilt', 'flat', 'brake', 'sky'] },
  { id: 'ground', name: '지상 이동', about: '걷기와 달리기. 미션: 지점 달리기', ids: ['walk', 'run', 'runback', 'jump', 'sprint'] },
  { id: 'switch', name: '기동 전환', about: '이륙, 순항, 정지, 착지. 미션: 이어서 하기', ids: ['takeoff', 'kick', 'cruise', 'stop', 'land', 'runoff', 'drop', 'relight', 'relay'] },
  { id: 'attack', name: '공격', about: '네 가지 무기. 미션: 방어전', ids: ['beam', 'missile', 'chest', 'snipe', 'defend'] },
  { id: 'strike', name: '기동 중 공격', about: '날면서 맞히기. 미션: 이동 표적 추격', ids: ['mbeam', 'mmissile', 'hunt'] },
  { id: 'acro', name: '심화 (선택)', about: '곡예, 낙하, 히어로 착지', extra: true, ids: ['wheel', 'rollpull', 'barrelR', 'barrelL', 'loop', 'immel', 'push', 'vclimb', 'over', 'rocket', 'dive', 'gcas', 'soft', 'roof', 'hero'] },
];
export const CORE = CHAPTERS.filter((c) => !c.extra);

/** Puts the suit where a mission begins: at rest or flying along `heading`, floor = height of the ground or roof there. */
export function stage(s: Suit, st: Start, x = 0, z = 0, heading = 0, floor = 0) {
  s.reset();
  s.stun = 0; s.hardLanded = false;
  s.pos.set(x, floor + cfg.comHeight + st.y, z); s.heading = s.look = heading; s.mode = st.mode;
  const Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0), h = new Quaternion().setFromAxisAngle(Y, heading), f = new Vector3(0, 0, 1).applyQuaternion(h);
  s.q.copy(h); s.onGround = st.mode === 'ground';
  if (st.mode === 'cruise') {
    if (st.up) { s.vel.set(0, st.v!, 0).addScaledVector(f, st.v! * 0.03); s.vClimb = true; s.ref.copy(f).negate(); }
    else { s.q.multiply(new Quaternion().setFromAxisAngle(X, Math.PI / 2)); s.vel.copy(f).multiplyScalar(st.v!); s.ref.set(0, 1, 0); }
  } else if (st.mode === 'fall') { s.q.multiply(new Quaternion().setFromAxisAngle(X, Math.PI / 2)); s.vel.set(0, st.v!, 0).addScaledVector(f, 8); }
}

const ZERO = { t: 0, gone: 0, turned: 0, rise: 0, fell: 0, face: 0, roll: 0, loop: 0, turnB: 0, bank: 0, held: 0, held2: 0, gate: 0, missed: 0, leaks: 0, scan: 0, launched: false, jumped: false, braked: false, soft: false, hard: false, gcas: false, inverted: false, climbed: false, flew: false };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Watches a mission step by step (physics rate), so nothing between two pictures is missed. */
export class Track {
  l: Look; m: Mission | null = null;
  private p = new Vector3(); private at = new Vector3(); private v = new Vector3(); private h = 0; private h0 = 0; private turn = 0; private roll = 0;
  constructor(suit: Suit) {
    this.l = { suit, floor: 0, kills: 0, lock: 0, locks: 0, sniped: false, ...ZERO };
  }
  begin(m: Mission) {
    const s = this.l.suit; this.m = m; this.p.copy(s.pos); this.v.copy(s.vel); this.h = this.h0 = s.heading; this.turn = this.roll = 0;
    Object.assign(this.l, ZERO); this.at.copy(s.pos);
  }
  tick(dt = DT) {
    const l = this.l, s = l.suit, dh = wrap(s.heading - this.h); this.h = s.heading; l.t += dt;
    l.gone = Math.max(l.gone, Math.hypot(s.pos.x - this.p.x, s.pos.z - this.p.z)); l.rise = Math.max(l.rise, s.pos.y - this.p.y); l.fell = Math.max(l.fell, this.p.y - s.pos.y);
    this.turn += dh; l.turned = Math.max(l.turned, Math.abs(this.turn));
    if (s.rollArmed) { this.roll += s.rollThrow * cfg.rollRateMax * dt * (Math.abs(s.rollThrow) <= cfg.trim ? 0.55 : 0.25 + (0.75 * (Math.abs(s.rollThrow) - cfg.trim)) / (1 - cfg.trim)) / Math.max(Math.abs(s.rollThrow), 1e-6); if (Math.abs(this.roll) > Math.abs(l.roll)) l.roll = this.roll; }
    if (s.mode === 'cruise') {
      l.bank = Math.max(l.bank, s.bank); if (s.bank > 30 / D && s.bank < 2) l.turnB = Math.max(l.turnB, l.turnB - dh);
      if ((s.looping || s.vClimb || s.pullG > 0) && s.vel.lengthSq() > 25 && this.v.lengthSq() > 25) l.loop += this.v.angleTo(s.vel);
      if (Math.abs(s.inv) > 2 && Math.abs(s.vel.y) < 0.5 * s.vel.length()) l.inverted = true; // over the top, path near level
      if (s.vClimb) { l.climbed = true; l.inverted = false; }
    }
    l.face = Math.abs(wrap(s.heading - this.h0));
    this.v.copy(s.vel);
    l.launched ||= s.launched; l.jumped ||= s.jumpLanded; l.braked ||= s.braked && !s.wallBraking; l.soft ||= s.softLanded; l.hard ||= s.hardLanded; l.gcas ||= s.gcas;
    if (this.m?.hold?.(s)) l.held += dt;
    if (this.m?.hold2?.(s)) l.held2 += dt;
    const g = this.m?.course?.[l.gate]; if (g) this.pass(g);
    this.at.copy(s.pos);
  }
  /** Has the next stage of the way been reached between the last step and this one? */
  private pass(g: Gate) {
    const l = this.l, s = l.suit, a = this.at, b = s.pos;
    if (g.kind === 'do') { if (g.when!(s, l)) l.gate++; return; }
    if (g.foes) { if (l.kills >= g.foes) { l.gate++; l.kills = 0; } return; }
    if (g.scan) { l.scan = Math.hypot(b.x - g.x, b.y - g.y, b.z - g.z) <= g.r && s.vel.length() < 7 ? l.scan + DT : Math.max(0, l.scan - DT); if (l.scan >= g.scan) { l.gate++; l.scan = 0; } return; }
    if (g.kind === 'spot') { if (Math.hypot(b.x - g.x, b.z - g.z) <= g.r && (!g.mode || s.mode === g.mode) && (g.mode === 'ground' || Math.abs(b.y - g.y) <= g.r)) l.gate++; return; }
    const n = g.flat ? [0, 1, 0] : [Math.sin(g.yaw), 0, Math.cos(g.yaw)], side = (p: Vector3) => (p.x - g.x) * n[0] + (p.y - g.y) * n[1] + (p.z - g.z) * n[2], u = side(a), w = side(b);
    if (u === w || Math.sign(u) === Math.sign(w)) return;
    const k = u / (u - w), off = Math.hypot(a.x + (b.x - a.x) * k - g.x, a.y + (b.y - a.y) * k - g.y, a.z + (b.z - a.z) * k - g.z);
    if (off <= g.r) l.gate++; else if (this.m!.miss !== undefined && u < 0 && off < g.r * 9) { l.gate++; l.missed++; } // flown past: on to the next one
  }
  /** The mission cannot be finished from here (wrong mode, crash, hard landing): start it again. */
  lost(): boolean { const s = this.l.suit, m = this.m!; return !m.modes.includes(s.mode) || s.crashed || this.l.t > (m.limit ?? Infinity) || (this.l.hard && !m.lands) || this.l.missed > (m.miss ?? Infinity) || (!!m.defend && this.l.leaks >= m.defend.leaks); }
}

/** What a keyboard player presses for a pose: letter keys give 0.4, with Shift the full stick (see input.ts). */
export function keysFor(p: Pose): { keys: string[]; shift: boolean } {
  const keys: string[] = [];
  const axis = (v: number | undefined, neg: string, pos: string) => { if (v) keys.push(v < 0 ? neg : pos); };
  axis(p.ly, 'S', 'W'); axis(p.lx, 'A', 'D'); axis(p.ry, 'K', 'I'); axis(p.rx, 'J', 'L');
  if (p.lt) keys.push('Q');
  if (p.rt) keys.push('E');
  if (p.rk) keys.push('X');
  if (p.ms) keys.push('F');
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
  for (const n of Object.keys(to) as (keyof Input)[]) to[n] = n === 'to' || n === 'lt' || n === 'rt' || n === 'rk' || n === 'ms' ? b[n] ?? 0 : (a[n] ?? 0) + ((b[n] ?? 0) - (a[n] ?? 0)) * e;
  return to;
}
/** Which part of the demo the player should be doing: the mission's own rule, else its longest part with any input. */
export function phaseOf(g: Mission, l: Look, i: Input): number {
  if (g.phase) return g.phase(l, i);
  let b = 0; g.demo.forEach(([t, p], k) => { if (Object.keys(p).length && (!Object.keys(g.demo[b][1]).length || t > g.demo[b][0])) b = k; });
  return b;
}
/** Is this hand doing what the pose shows? null: the hand has nothing to do. */
export function handOk(p: Pose, need: number, inp: Input, side: 'l' | 'r'): boolean | null {
  const x = p[`${side}x`] ?? 0, y = p[`${side}y`] ?? 0;
  if (!x && !y) return null;
  const ok = (want: number, v: number) => !want || (Math.sign(v) === Math.sign(want) && Math.abs(v) >= Math.min(need, Math.abs(want) * 0.9));
  return ok(x, inp[`${side}x`]) && ok(y, inp[`${side}y`]);
}

export type Pad = 'ps' | 'xbox';
export const PAD_NAMES: Record<Pad, Record<'lt' | 'rt' | 'lb' | 'rb' | 'a', string>> = { ps: { lt: 'L2', rt: 'R2', lb: 'L1', rb: 'R1', a: '✕' }, xbox: { lt: 'LT', rt: 'RT', lb: 'LB', rb: 'RB', a: 'A' } };
/** The names on the touch buttons (TAKE OFF, BEAM, MISSILE, ROCKET) in the words of the device, with the particle that fits. */
export function words(t: string, dev: 'touch' | 'key' | 'pad', pad: Pad = 'ps'): string {
  if (dev === 'touch') return t;
  const P = PAD_NAMES[pad], N = dev === 'pad' ? { m: P.lb, r: P.rb, t: P.a, l: P.lt, k: P.rt } : { m: 'F', r: 'X', t: 'Space', l: 'Q', k: 'E' };
  const j = (n: string, p = '') => n + (/1$/.test(n) ? p : ({ 을: '를', 은: '는', 이: '가', 이나: '나' } as Record<string, string>)[p] ?? p); // L1, R1 end in a consonant (원)
  const s = t.replace(/(양쪽|두) BEAM(을|은)?/g, (_, __, p) => `${N.l}와 ${j(N.k, p)}`).replace(/BEAM(을|은)?/g, (_, p) => `${N.l} 또는 ${j(N.k, p)}`)
    .replace(/MISSILE(을|은|이나|이)?/g, (_, p) => j(N.m, p)).replace(/ROCKET(을|은|이나|이)?/g, (_, p) => j(N.r, p)).replace(/TAKE OFF(를|는)?/g, (_, p) => j(N.t, p));
  return dev === 'pad' ? s.replace(/왼손/g, '왼쪽 스틱').replace(/오른손/g, '오른쪽 스틱').replace(/양손/g, '두 스틱') : s;
}
const PAD_TIP: Record<string, string> = { stop: ' 동그라미 버튼으로도 멈춥니다.', drop: ' 네모 버튼으로도 꺼집니다.', relight: ' 동그라미 버튼으로도 켜집니다.' };
/** The tip of a mission (shown when stuck) in the words of the device; a pad has buttons of its own for some of them. */
export function tipFor(m: Mission, dev: 'touch' | 'key' | 'pad', pad: Pad = 'ps'): string {
  const t = words(dev === 'pad' ? m.tip.replace('누른 채 끌면 조준이 움직입니다.', '누른 채 쏘는 손 쪽 스틱으로 조준합니다.') : m.tip, dev, pad);
  const x = dev === 'pad' ? PAD_TIP[m.id] ?? '' : ''; return t + (pad === 'xbox' ? x.replace('동그라미', 'B').replace('네모', 'X') : x);
}
/** The sentence for part `i` of a mission in the words of the device. */
export function sentence(m: Mission, i: number, dev: 'touch' | 'key' | 'pad', pad: Pad = 'ps'): string {
  const t = m.say?.[i] ?? m.text;
  if (dev !== 'key') return words(t, dev, pad);
  if (m.key?.[i]) return m.key[i]!;
  const p = m.demo[i]?.[1] ?? {}, { keys, shift } = keysFor(p);
  if (!keys.length || p.to || p.lt || p.rt || p.rk || p.ms || m.shoot || m.task) return words(t, dev);
  return `${shift ? 'Shift + ' : ''}${keys.join(' + ')}${keys[keys.length - 1] === 'L' ? '을' : '를'} 누르고 계세요.${m.res ? ` ${m.res}` : ''}`;
}
/** Where a mission goes on after a mishap: at the last ring or spot reached, looking at the next. */
export function resume(m: Mission, gate: number): { start: Start; gate: number } {
  const c = m.course ?? [], back = c.slice(0, gate).map((g, i) => (g.kind === 'do' ? -1 : i)).filter((i) => i >= 0).pop();
  if (back === undefined) return { start: m.start, gate: 0 };
  const a = c[back], b = c.slice(gate).find((g) => g.kind !== 'do'), mode = c[gate]?.kind === 'spot' && a.kind === 'ring' ? 'hover' : a.kind === 'spot' ? 'ground' : m.start.mode === 'ground' ? 'cruise' : m.start.mode;
  return { start: { mode, y: a.kind === 'ring' ? a.y : 0, v: 45, at: [a.x, a.z, b && Math.hypot(b.x - a.x, b.z - a.z) > 1 ? Math.atan2(b.x - a.x, b.z - a.z) : a.yaw] }, gate };
}
