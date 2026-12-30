// Every manoeuvre the suit has now: what the hands do, when it happens, where the code is. `docs/maneuvers.md` is written from this
// (`npm run maneuvers`), and maneuvers.test.ts flies each one, so neither can go stale.
import { cfg } from './config';
import type { Input } from './sticks';
import type { State } from './state';

export interface Maneuver {
  name: string; from: string; hands: string; keys: string; what: string; code: string;
  start: { mode: State['mode']; y: number; v?: number; vy?: number; climb?: boolean };
  fly: [number, Partial<Input>, State['ask']?][]; // s, hands
  done: (s: State, s0: { x: number; y: number; z: number; heading: number; v: number }) => boolean; // true at some moment of the flight
}
const both = (y: number) => ({ ly: y, ry: y }), out = (x: number) => ({ lx: -x, rx: x }); // both hands up / down; arms spread (+) or pulled in (-)
const kmh = (v: number) => `${Math.round(v * 3.6)} km/h`, pc = (v: number) => `${Math.round(v * 100)}%`, H = { mode: 'hover', y: 60 } as const, C = { mode: 'cruise', y: 300, v: 50 } as const, G = { mode: 'ground', y: cfg.comHeight } as const;
const speed = (s: State) => s.vel.length(), turned = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export const MANEUVERS = (): Record<string, Maneuver[]> => ({
  '지상': [
    { name: '걷기', from: '지상', hands: '왼손을 가고 싶은 쪽으로', keys: 'W A S D', what: `시점 기준으로 그쪽으로 몸을 돌려 걷습니다. 스틱 ${pc(cfg.walkStick)}까지는 걷기, 최고 ${kmh(cfg.walkSpeed)}.`, code: 'ground.ts', start: G, fly: [[2, { ly: 0.8 }]], done: (s) => speed(s) > 1 && !s.running },
    { name: '달리기', from: '지상', hands: '왼손을 끝까지', keys: 'Shift + W A S D', what: `끝까지 ${cfg.runHold}초 밀면 달립니다. ${kmh(cfg.runSpeed)}.`, code: 'ground.ts', start: G, fly: [[3, { ly: 1 }]], done: (s) => s.running && speed(s) > 7 },
    { name: '시점 돌리기', from: '지상', hands: '오른손을 좌우로', keys: 'J L', what: '시점이 돕니다. 서 있으면 몸도 따라 돕니다.', code: 'ground.ts', start: G, fly: [[1, { rx: 0.8 }], [1, {}]], done: (s) => Math.abs(s.look) > 1 },
    { name: '점프', from: '지상', hands: 'TAKE OFF를 짧게 (패드 X/A)', keys: 'Space 짧게', what: '약 0.8 m 뜁니다.', code: 'ground.ts', start: G, fly: [[0.15, { to: 1 }], [1, {}]], done: (s) => s.jumpLanded },
    { name: '이륙', from: '지상', hands: `TAKE OFF를 ${cfg.takeoffHold}초 누르기`, keys: 'Space 꾹', what: `튀어 올라 약 ${cfg.launchAlt} m 위에서 호버링합니다. 누른 채 손을 벌리고 있으면 수직 상승 비행으로 이어집니다.`, code: 'ground.ts, hover.ts', start: G, fly: [[0.7, { to: 1 }], [3, {}]], done: (s, a) => s.mode === 'hover' && s.pos.y - a.y > 17 && Math.abs(s.vel.y) < 1 },
    { name: '달리며 이륙', from: '달리기', hands: '달리면서 TAKE OFF 누르기', keys: 'Shift + W, Space 꾹', what: `${cfg.runTakeoffClimbDeg}° 각도로 바로 순항에 들어갑니다.`, code: 'ground.ts', start: G, fly: [[1.5, { ly: 1 }], [0.7, { ly: 1, to: 1 }], [0.5, {}]], done: (s) => s.mode === 'cruise' },
  ],
  '호버링': [
    { name: '전진·후진', from: '호버링', hands: '양손 아래 / 양손 위', keys: 'S + K / W + I', what: '몸을 기울여 갑니다. 손을 떼면 몸을 세워 멈추고 높이를 지킵니다.', code: 'hover.ts', start: H, fly: [[2, both(-0.6)]], done: (s, a) => s.pos.z - a.z > 5 },
    { name: '옆으로', from: '호버링', hands: '양손 함께 좌우로', keys: 'A + J / D + L', what: '손을 민 반대쪽으로 미끄러집니다 (반작용).', code: 'hover.ts', start: H, fly: [[2, { lx: 0.6, rx: 0.6 }]], done: (s, a) => s.pos.x - a.x > 3 },
    { name: '제자리 회전', from: '호버링', hands: '한 손 위, 한 손 아래', keys: 'S + I / W + K', what: '왼손 아래, 오른손 위면 오른쪽으로 돕니다.', code: 'hover.ts', start: H, fly: [[2, { ly: -0.6, ry: 0.6 }]], done: (s) => s.look < -1 },
    { name: '전진하며 회전', from: '전진 중', hands: '양손 아래 + 한 손을 바깥으로', keys: 'S + K + A 또는 L', what: '더 내민 손의 반대쪽으로 자동차처럼 돕니다.', code: 'hover.ts', start: H, fly: [[1, both(-0.6)], [2, { ...both(-0.6), lx: -0.8 }]], done: (s) => s.look < -1 },
    { name: '수직 상승', from: '호버링', hands: '양손 벌리기', keys: 'A + L', what: `곧게 오릅니다. 최고 ${kmh(cfg.vsMax)}.`, code: 'hover.ts', start: H, fly: [[2, out(0.6)]], done: (s, a) => s.pos.y - a.y > 8 },
    { name: '수직 하강', from: '호버링', hands: '양손 모으기', keys: 'D + J', what: `곧게 내려갑니다. ${pc(cfg.downStick)} 넘게 모아야 시작하고, 많이 모을수록 빠릅니다.`, code: 'hover.ts', start: H, fly: [[2, out(-0.7)]], done: (s, a) => a.y - s.pos.y > 4 && s.mode === 'hover' },
    { name: '공중 도약', from: '호버링', hands: `양손을 ${pc(cfg.launchStick)} 넘게 ${cfg.launchTime}초 벌리기`, keys: 'Shift + A + L', what: `이륙할 때처럼 ${kmh(cfg.launchSpeed)}로 튀어 오릅니다.`, code: 'hover.ts', start: H, fly: [[1.3, out(1)], [0.5, {}]], done: (s) => s.launched },
    { name: '착지', from: '호버링', hands: '양손 모아 땅이나 옥상까지', keys: 'D + J', what: `${kmh(cfg.hardLandSpeed)}보다 천천히 닿으면 사뿐히, 빠르면 세게 착지합니다.`, code: 'world.ts', start: { mode: 'hover', y: 5 }, fly: [[4, out(-0.45)], [1, {}]], done: (s) => s.mode === 'ground' },
  ],
  '순항': [
    { name: '순항 진입', from: '호버링', hands: '양손 아래 끝까지', keys: 'Shift + S + K', what: `${kmh(cfg.cruiseEnterSpeed)} 넘고 ${cfg.cruiseEnterTiltDeg}° 넘게 누우면 순항으로 바뀝니다. 그때 잡고 있던 손은 중립이 됩니다.`, code: 'modes.ts', start: H, fly: [[4, both(-1)]], done: (s) => s.mode === 'cruise' },
    { name: '가속', from: '순항', hands: '양손 벌리기', keys: 'A + L', what: `최고 약 ${kmh(90)}. 손을 떼면 약 ${kmh(25)}로 돌아옵니다.`, code: 'cruise.ts', start: C, fly: [[3, out(1)]], done: (s) => speed(s) > 70 },
    { name: '에어브레이크', from: '순항', hands: '양손 천천히 모으기', keys: 'D + J', what: `등판이 열리며 느려집니다. ${cfg.brakeHoverTime}초가 되기 전에 떼면 순항을 이어 갑니다. 이때 엄지가 위아래로 ${pc(cfg.brakePitchDz)}까지 치우치는 것은 무시하고 수평을 지킵니다.`, code: 'cruise.ts', start: C, fly: [[1.5, out(-0.7)]], done: (s) => s.mode === 'cruise' && speed(s) < 44 },
    { name: '감속해서 호버링', from: '순항', hands: '양손 모은 채 유지', keys: 'D + J 유지', what: `${cfg.brakeHoverTime}초 이어지면 속도와 상관없이 몸을 세워 호버링으로 바뀌고 멈춥니다. 몸이 다 설 때까지는 순항으로 되돌아가지 않습니다. 멈춘 뒤 내려가려면 손을 한 번 뗐다가 다시 모읍니다.`, code: 'modes.ts', start: C, fly: [[8, { ...out(-0.7), ...both(-0.05) }], [2, {}]], done: (s) => s.mode === 'hover' && speed(s) < 1 },
    { name: '급정지', from: '순항', hands: '양손을 위로 확 (패드 O/B)', keys: 'Shift + W + I 한 번에', what: `${cfg.brakeWindow}초 안에 끝까지 올리면 최대 ${cfg.stopMaxG}g로 섭니다.`, code: 'modes.ts, landing.ts', start: C, fly: [[0.5, {}], [0.4, both(1)], [4, {}]], done: (s) => s.mode === 'hover' && speed(s) < 1 },
    { name: '저공 감속 착지', from: `순항, 바닥에서 ${cfg.landHeight} m 아래`, hands: '양손 모은 채 유지', keys: 'D + J 유지', what: `${cfg.landAfter}초 뒤 스스로 감속해 달리며 내려앉습니다. 손을 벌리거나 새로 밀면 취소됩니다.`, code: 'landing.ts', start: { mode: 'cruise', y: 9, v: 45 }, fly: [[6, out(-0.7)], [2, {}]], done: (s) => s.mode === 'ground' },
    { name: '피치업·피치다운', from: '순항', hands: '양손 아래 / 양손 위로 천천히', keys: 'S + K / W + I', what: `아래로 당기면 오르고 (최대 +${cfg.pullMaxG}g), 위로 밀면 내려갑니다 (최대 -${cfg.pushMaxG}g). 많이 당길수록 각도가 빨리 바뀌고, 손을 대고 있는 동안은 각도가 저절로 돌아오지 않습니다. ${cfg.climbKeep}° 넘게 오르다가 손을 떼면 그 각도로 계속 오르고, 그 밖에는 수평으로 돌아옵니다.`, code: 'cruise.ts', start: C, fly: [[2, both(-0.6)]], done: (s, a) => s.pos.y - a.y > 20 },
    { name: '선회', from: '순항', hands: '한 손만 아래로', keys: 'S 또는 K', what: '당긴 손 쪽으로 기울며 돕니다. 높이는 그대로이고, 많이 당길수록 빨리 돕니다.', code: 'cruise.ts', start: C, fly: [[2, { ry: -0.85 }]], done: (s) => turned(s.heading, 0) < -0.7 },
    { name: '수평 틀기', from: '순항', hands: '양손 함께 좌우로', keys: 'A + J / D + L', what: '기울지 않고 방향만 바꿉니다.', code: 'cruise.ts', start: C, fly: [[2, { lx: 0.8, rx: 0.8 }]], done: (s) => Math.abs(turned(s.heading, 0)) > 0.7 && Math.abs(s.bank) < 0.1 },
    { name: '체중 이동 선회', from: '순항', hands: '한 손을 대각선 아래로', keys: 'K + L', what: `기울기 최대 ${cfg.maxBankDeg}°로 강하게 돕니다.`, code: 'cruise.ts', start: C, fly: [[2, { rx: 0.8, ry: -0.7 }]], done: (s) => Math.abs(s.bank) > 0.6 },
    { name: '핸들 롤', from: '순항', hands: '한 손 위, 한 손 아래', keys: 'W + K / S + I', what: `핸들처럼 손 차이만큼 기웁니다. 최대 ${cfg.diffBankMaxDeg}°. 손이 스틱에 있는 동안은 기울기가 유지되고, 손 차이를 반대로 주면 줄어듭니다. 두 손을 다 떼면 수평. 기울인 채 양손을 당기면 급선회.`, code: 'cruise.ts', start: C, fly: [[1, { ly: 0.9, ry: -0.9 }]], done: (s) => Math.abs(s.bank) > 1.2 },
    { name: '배럴 롤', from: '순항, 자유 낙하', hands: '한 손 위, 한 손 아래로 벌린 채 양손 모으기', keys: 'Shift + W + K + D + J', what: '모으고 있는 동안 계속 돌고, 더 모을수록 빨리 돕니다.', code: 'modes.ts, cruise.ts', start: C, fly: [[0.3, { ly: 1, ry: -1 }], [1.5, { ly: 1, ry: -1, ...out(-0.9) }]], done: (s) => s.rollArmed && Math.cos(s.bank) < -0.8 },
    { name: '루프', from: '순항, 날개 수평', hands: `양손 아래 ${pc(cfg.vClimbStick)} 넘게 유지`, keys: 'Shift + S + K 유지', what: '한 바퀴 돕니다. 꼭대기에서 손을 떼면 반 바퀴 뒤집기.', code: 'cruise.ts', start: { mode: 'cruise', y: 300, v: 70 }, fly: [[6, both(-1)]], done: (s) => s.looping && Math.cos(s.bank) < -0.5 },
    { name: '수직 상승 비행', from: '순항', hands: `양손 아래로 ${cfg.vClimbDeg}° 넘게 1초 오르기`, keys: 'S + K 유지', what: '몸이 곧게 서서 속도를 지키며 오릅니다. 손을 떼도 유지됩니다.', code: 'cruise.ts', start: { mode: 'cruise', y: 200, v: 60 }, fly: [[5, both(-0.65)], [1, {}]], done: (s) => s.vClimb },
    { name: '수직 상승에서 나오기', from: '수직 상승 비행', hands: '당기면 꼭대기를 넘고, 밀면 순항으로', keys: 'S + K / W + I', what: `${pc(cfg.vClimbOut)} 넘게 ${cfg.vClimbHold}초 움직이면 나옵니다.`, code: 'cruise.ts', start: { mode: 'cruise', y: 200, v: 60, climb: true }, fly: [[1, {}], [1, both(0.7)]], done: (s) => s.mode === 'cruise' && !s.vClimb },
  ],
  '낙하와 착지': [
    { name: '추력 끄기 (자유 낙하)', from: `순항, 5 m 위 호버링`, hands: '양손을 안쪽 끝까지 확 (패드 □/X)', keys: 'Shift + D + J 한 번에', what: `${cfg.brakeWindow}초 안에 ${pc(cfg.cutStick)} 넘게 모으면 꺼집니다. 천천히 모으면 에어브레이크나 하강입니다.`, code: 'modes.ts, fall.ts', start: C, fly: [[0.5, {}], [0.3, out(-1)], [1, {}]], done: (s) => s.mode === 'fall' },
    { name: '머리부터 다이빙', from: '자유 낙하', hands: '손을 뗐다가 다시 모으기', keys: 'D + J', what: `최고 ${kmh(cfg.fallVtDive)}까지 빨라집니다.`, code: 'fall.ts', start: { mode: 'fall', y: 700, vy: -35 }, fly: [[0.3, {}], [3, out(-0.7)]], done: (s) => s.diveS > 0.9 },
    { name: '추력 다시 켜기', from: '자유 낙하', hands: `양손 ${pc(cfg.relightStick)} 넘게 벌리기`, keys: 'Shift + A + L', what: '속도에 따라 순항이나 호버링으로 돌아옵니다.', code: 'modes.ts', start: { mode: 'fall', y: 600, vy: -40 }, fly: [[0.5, {}], [1, out(0.95)]], done: (s) => s.mode !== 'fall' },
    { name: '자동 충돌 회피', from: '순항 중 완만한 하강', hands: '없음 (자동)', keys: '없음', what: `땅까지 ${cfg.gcasLookahead}초 남으면 ${cfg.gcasMaxG}g 안에서 끌어올립니다.`, code: 'cruise.ts', start: { mode: 'cruise', y: 40, v: 40 }, fly: [[0.5, {}], [5, both(0.3)]], done: (s) => s.gcas },
    { name: '히어로 착지', from: '자유 낙하, 회피할 수 없는 급강하', hands: '없음 (자동)', keys: '없음', what: `공중제비 뒤 발부터 떨어져 땅을 칩니다.`, code: 'landing.ts', start: { mode: 'fall', y: 170, vy: -30 }, fly: [[8, {}]], done: (s) => s.hardLanded },
    { name: '벽 앞 제동', from: '건물로 돌진', hands: '없음 (자동)', keys: '없음', what: `${cfg.wallLook}초 앞에 벽이 있으면 최대 ${cfg.wallBrakeG}g로 멈춥니다. ${kmh(cfg.crashSpeed)}보다 느리면 벽을 긁고 지나갑니다.`, code: 'suit.ts, world.ts', start: { mode: 'cruise', y: 30, v: 40 }, fly: [[4, {}]], done: (s) => s.wallBraking },
  ],
});

/** docs/maneuvers.md */
export function document(): string {
  const all = MANEUVERS(), n = Object.values(all).reduce((a, l) => a + l.length, 0);
  return `# 현재 기동 목록\n\n지금 게임이 쓰는 기동 ${n}개입니다. 이 문서는 \`src/flight/maneuvers.ts\`에서 뽑아내므로 직접 고치지 마세요 (\`npm run maneuvers\`). 수치는 \`src/flight/config.ts\`의 값입니다.\n\n몸은 손을 민 반대쪽으로 움직입니다 (반작용). 스틱을 아래로 당기면 앞으로 가고, 순항에서는 기수가 올라갑니다.\n`
    + Object.entries(all).map(([k, l]) => `\n## ${k}\n\n| 기동 | 언제 | 손 (터치·패드) | 키보드 | 동작 | 코드 |\n| --- | --- | --- | --- | --- | --- |\n${l.map((m) => `| ${m.name} | ${m.from} | ${m.hands} | ${m.keys} | ${m.what} | \`${m.code}\` |`).join('\n')}\n`).join('')
    + `\n## 코드 구성 (\`src/flight/\`)\n\n| 파일 | 맡은 일 |\n| --- | --- |\n| \`suit.ts\` | 한 스텝의 순서: 손 → 상태 전환 → 힘 → 자세 → 이동 → 충돌 |\n| \`sticks.ts\` | 스틱 값을 읽는 법 (감도 곡선, 양손 벌림·모음) |\n| \`modes.ts\` | 빠른 손동작(급정지, 추력 끄기, 배럴 롤)과 상태 전환 |\n| \`hover.ts\` \`cruise.ts\` \`fall.ts\` \`ground.ts\` | 상태마다 하나씩: 호버링, 순항, 자유 낙하, 지상 |\n| \`landing.ts\` | 급정지, 자동 착지, 히어로 착지 |\n| \`world.ts\` | 땅, 물, 옥상, 벽 |\n| \`state.ts\` | 스텝 사이에 기억하는 값 |\n| \`config.ts\` | 조절할 수 있는 모든 수치 |\n| \`maneuvers.ts\` | 이 목록 |\n\n정리하기 전 코드는 \`archive/flight-2026-12-30/\`에 그대로 있고, 게임에는 들어가지 않습니다. \`same.test.ts\`가 지금 코드를 그 코드와 나란히 날려 비교합니다.\n`;
}
