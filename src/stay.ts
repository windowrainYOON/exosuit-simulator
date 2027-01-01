// The night of the countdown (user, 2027-01-01: a mission of simply staying at Times Square for a long time, not about its screens). He keeps watch over the square until the ball is down; now and then
// something needs him. Nobody is there (user, 2027-01-01: figures that stand still are eerie, so no people in New York). Time runs out by itself as long as he is there. No page code (stay.test.ts); stayview.ts draws the balloon and the lost drone, square.ts the ball.
import { DT } from './flight/config';
import type { Suit } from './flight';
import type { Gate } from './missions';
import { inSquare, SQUARE } from './city/squareplan';

/** long: s to stay; n: how often something needs him; give: s he has for it; cost: s for one that he lets go; look, guide: s to stand or hover beside; near: m to a drone; grab: m to a balloon; rise: m/s of it. */
export const STAY = { long: 160, n: 6, give: 24, cost: 5, look: 3, guide: 2.5, near: 15, grab: 6, rise: 1.5 };
/** Open ground where he can land. */
const SPOTS: [number, number][] = [[-70, 1652], [-58, 1650], [-63, 1722], [-61, 1792], [-29, 1862], [-28, 1888], [-16, 1924], [-84, 1640]];
type Kind = 'look' | 'balloon' | 'drone';
const ASK: Record<Kind, string[]> = { look: ['배전함에 경고등이 켜졌어요. 빛기둥 안에 내려 점검해 주세요', '조명 전원이 꺼지려 합니다. 빛기둥 안에 내려 살펴봐 주세요', '중계 장비가 멈췄어요. 빛기둥 안에 내려 다시 켜 주세요'], balloon: ['장식 풍선이 풀려 떠오릅니다. 날아가기 전에 잡아 주세요'], drone: ['길 잃은 촬영 드론입니다. 옆에서 잠시 이끌어 주세요'] };
const THANKS: Record<Kind, string> = { look: '다시 켜졌습니다', balloon: '풍선을 잡았습니다', drone: '제자리로 돌아갔습니다' };
export const stayGates = (): Gate[] => [...Array.from({ length: STAY.n }, (): Gate => ({ kind: 'spot', x: SQUARE.x, y: 0, z: SQUARE.z, r: 5, yaw: 0, live: true, face: true })), { kind: 'spot', x: SQUARE.x, y: 0, z: SQUARE.z, r: 5, yaw: 0, live: true, face: true }];

export class Stay {
  /** s left until midnight. */ left = STAY.long; extra = 0; failed = false; why = ''; helped = 0; note = ''; /** What is there now. */ now: { kind: Kind; x: number; y: number; z: number; t: number; hold: number } | null = null;
  private k = 0; private wait = 5; private a = 0; private order: Kind[] = []; private spots: [number, number][];
  constructor(private suit: Suit, private way: Gate[], private rnd: () => number) { const all: Kind[] = ['look', 'balloon', 'drone']; for (let i = 0; i < STAY.n; i++) this.order.push(all[(i + Math.floor(rnd() * 3) * (i % 3 ? 0 : 1)) % 3]); this.spots = SPOTS.map((s) => [rnd(), s] as const).sort((p, q) => p[0] - q[0]).map((s) => s[1]); }
  get here() { const p = this.suit.pos; return inSquare(p.x, p.z) && p.y < SQUARE.top; }
  /** 0..1: the ball comes down in the last ten seconds. */
  get drop() { return Math.min(1, Math.max(0, 1 - this.left / 10)); }
  get shown() { return !!this.now; }
  hit(_i: number) {}
  private open() {
    const kind = this.order[this.k], [x, z] = this.spots[this.k % this.spots.length]; this.now = { kind, x, y: kind === 'look' ? 0 : kind === 'balloon' ? 4 : 16 + this.rnd() * 14, z, t: 0, hold: 0 }; this.a = this.rnd() * 6.28;
    const g = this.way[this.k]; Object.assign(g, { x, z, y: this.now.y, r: kind === 'look' ? 5 : kind === 'drone' ? 3 : 2.4, text: ASK[kind][Math.floor(this.rnd() * ASK[kind].length)] });
  }
  step(gate: number): 'ring' | null {
    const s = this.suit; this.k = gate; if (this.here) this.left = Math.max(0, this.left - DT);
    if (gate >= STAY.n) { this.now = null; if (this.left > 0) return null; this.note = '새해 복 많이 받으세요!'; return 'ring'; }
    if (!this.now) { if (this.left < STAY.give + 12 && gate < STAY.n) { this.note = ''; return 'ring'; } /* too late for another one */ if ((this.wait -= this.here ? DT : 0) <= 0) this.open(); return null; }
    const q = this.now, g = this.way[gate]; q.t += DT;
    if (q.kind === 'balloon') { q.y += STAY.rise * DT; q.x += Math.sin(q.t * 0.7 + this.a) * 0.5 * DT; } else if (q.kind === 'drone') { q.x += Math.cos(q.t * 0.35 + this.a) * 1.6 * DT; q.z += Math.sin(q.t * 0.35 + this.a) * 1.6 * DT; q.y += Math.sin(q.t * 0.9) * 0.4 * DT; }
    g.x = q.x; g.y = q.kind === 'look' ? 1 : q.y; g.z = q.z; const d = Math.hypot(s.pos.x - q.x, q.kind === 'look' ? 0 : s.pos.y - q.y, s.pos.z - q.z), calm = s.vel.length() < 6;
    const near = q.kind === 'look' ? d < 7 && s.mode === 'ground' : q.kind === 'drone' ? d < STAY.near && calm : d < STAY.grab; q.hold = near ? q.hold + DT : Math.max(0, q.hold - DT * 0.5);
    const done = q.hold >= (q.kind === 'look' ? STAY.look : q.kind === 'drone' ? STAY.guide : 0.02), late = q.t > STAY.give + (near ? 3 : 0); if (!done && !late) return null;
    if (done) { this.helped++; this.note = THANKS[q.kind]; } else { this.extra += STAY.cost; this.note = `늦었습니다 +${STAY.cost}초`; }
    this.now = null; this.wait = Math.max(4, this.left / (STAY.n - gate) - STAY.give * 0.55); return 'ring';
  }
  get hint() {
    if (!this.here) return '광장을 벗어났습니다. 돌아오면 시간이 다시 갑니다'; if (this.left <= 10 && this.left > 0) return `${Math.ceil(this.left)}!`; const q = this.now; if (!q) return this.left < STAY.give ? '곧 새해입니다. 남쪽 탑 꼭대기의 공을 보세요' : '광장에 머무르며 지켜보세요';
    return q.hold > 0.1 && q.kind !== 'balloon' ? `${q.kind === 'look' ? '점검하는 중' : '이끄는 중'} ${Math.round(Math.min(1, q.hold / (q.kind === 'look' ? STAY.look : STAY.guide)) * 100)}%` : this.way[this.k].text!;
  }
  get status() { const l = Math.ceil(this.left); return `자정까지 ${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')}${this.helped ? ` · 해결 ${this.helped}번` : ''}`; }
  get result() { return `해결 ${this.helped}번`; }
}
