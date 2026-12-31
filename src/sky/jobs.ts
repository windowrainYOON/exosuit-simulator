// Two missions with rules of their own up there: guarding the airliner, catching its cargo. No page code (sky.test.ts); race.ts runs them, sky.ts draws the crates, main.ts shows the jets as targets.
import { Vector3 } from 'three';
import { DT } from '../flight/config';
import { over, type Suit } from '../flight';
import type { Gate } from '../missions';
import { attack, BASE, ENGINES, FLOOR, jets, step } from './craft';

export type SkyKind = 'guard' | 'cargo';
export type SkyEvent = 'ring' | 'lost' | 'fail' | null;
/** guard: jets per wave, their speed (m/s), from how far (m), how near counts as a hit (m), s until the next wave comes anyway, hits it stands. Made easy on purpose: it must work with thumbs on a phone. */
export const GUARD = { waves: [2, 3, 3, 4], v: 21, far: 420, near: 9, wait: 17, most: 5, cost: 10 };
/** cargo: crates, m/s they fall and drift back, m to catch, m and m/s to set down, s added for a lost one. */
export const CARGO = { n: 3, fall: 9, drift: 4, take: 10, set: 9, slow: 18, hold: 0.6, cost: 15, first: 45 };
export const DOOR: [number, number, number] = [0, -4.5, -19], DECK: [number, number, number] = [0, 5, 11];
const MARKS: [number, number, number][] = [...ENGINES, [0, 3, 30], [0, 8, -38], [30, 1.6, -18], [-30, 1.6, -18]];

export abstract class SkyJob {
  failed = false; why = ''; extra = 0; /** The crate, if one is out. */ crate: { p: Vector3; held: boolean } | null = null;
  constructor(protected suit: Suit, protected way: Gate[]) {}
  abstract step(gate: number): SkyEvent; abstract get hint(): string; abstract get status(): string; get result() { return ''; } get shown() { return true; } hit(i: number) { jets[i].on = false; }
}
class Guard extends SkyJob {
  hits = 0; down = 0; private wait = 2; private wave = -1; private n = 0;
  constructor(s: Suit, w: Gate[], private rnd: () => number) { super(s, w); jets.forEach((j) => (j.on = false)); }
  hit(i: number) { if (jets[i].on) { super.hit(i); this.down++; } }
  step(gate: number): SkyEvent {
    let e: SkyEvent = null; for (const j of jets) { if (!j.on) continue; step(j, DT); if (j.to && j.pos.distanceTo(j.to) < GUARD.near) { j.on = false; this.hits++; this.extra += GUARD.cost; e = 'lost'; } }
    if (this.hits >= GUARD.most) { this.failed = true; this.why = `드론이 여객기에 ${this.hits}번 부딪혔습니다.`; return 'fail'; }
    const left = jets.filter((j) => j.on).length; this.wait -= DT;
    if (this.wave >= 0 && !left && this.wave >= gate) { if (this.wave + 1 < GUARD.waves.length) this.wait = Math.min(this.wait, 1.6); return 'ring'; }
    if (this.wave + 1 < GUARD.waves.length && this.wait <= 0 && gate > this.wave) { this.wave++; this.wait = GUARD.wait; this.send(GUARD.waves[this.wave]); }
    const near = jets.filter((j) => j.on).sort((p, q) => p.pos.distanceTo(p.to!) - q.pos.distanceTo(q.to!))[0], g = this.way[gate]; if (near && g) { g.x = near.pos.x; g.y = near.pos.y; g.z = near.pos.z; } return e;
  }
  private send(n: number) {
    const h = this.wave * 2.1 + this.rnd() * 0.9 - 0.45 + 0.6; // one side at a time
    for (let k = 0; k < n; k++) { const m = MARKS[Math.floor(this.rnd() * MARKS.length)], a = h + (k - (n - 1) / 2) * 0.16; attack(k, new Vector3(Math.sin(a) * GUARD.far, BASE + 25 + this.rnd() * 60, Math.cos(a) * GUARD.far), new Vector3(m[0], m[1] + BASE, m[2]), GUARD.v + this.n * 0.4); this.n++; }
  }
  get shown() { return jets.some((j) => j.on); }
  get hint() { const l = jets.filter((j) => j.on).length; return l ? `다가오는 드론 ${l}대를 막으세요` : '다음 무리가 옵니다'; }
  get status() { return `부딪힘 ${this.hits}/${GUARD.most}`; } get result() { return `격추 ${this.down}대 · 부딪힘 ${this.hits}번${this.hits ? ` (+${this.hits * GUARD.cost}초)` : ''}`; }
}
class Cargo extends SkyJob {
  lost = 0; private wait = 1.5; private on = 0; private v = new Vector3(); private o = new Vector3();
  constructor(s: Suit, w: Gate[]) { super(s, w); this.drop(); this.point(0); }
  private drop() { this.crate = { p: new Vector3(DOOR[0], DOOR[1] + BASE, DOOR[2]), held: false }; this.v.set(0, 0, 0); this.on = 0; }
  private point(gate: number) { const g = this.way[gate], c = this.crate; if (!g || !c) return; if (c.held) { g.x = DECK[0]; g.y = DECK[1] + BASE; g.z = DECK[2]; g.r = 4.5; g.text = '짐을 동체 위 표시에 내려놓으세요'; } else { g.x = c.p.x; g.y = c.p.y; g.z = c.p.z; g.r = CARGO.take * 0.6; g.text = '떨어지는 짐을 붙잡으세요'; } }
  step(gate: number): SkyEvent {
    if (this.wait > 0) { this.wait -= DT; this.point(gate); return null; } const c = this.crate!, s = this.suit; let e: SkyEvent = null;
    if (!c.held) {
      this.v.y += (-CARGO.fall - this.v.y) * DT * 0.9; this.v.z += (-CARGO.drift - this.v.z) * DT * 0.7; c.p.addScaledVector(this.v, DT); if (c.p.distanceTo(s.pos) < CARGO.take && over(s, this.o).distanceTo(this.v) < CARGO.first) { c.held = true; this.on = 0; }
      else if (c.p.y < FLOOR + 150) { this.lost++; this.extra += CARGO.cost; this.drop(); this.wait = 1; e = 'lost'; }
    } else {
      c.p.set(0, -1.15, 0.75).applyQuaternion(s.q).add(s.pos); const d = Math.hypot(s.pos.x - DECK[0], s.pos.z - DECK[2]), up = s.pos.y - DECK[1] - BASE; if (s.crashed) { c.held = false; this.v.set(0, 0, 0); }
      this.on = d < CARGO.set && up > -1 && up < 9 && (s.cling || over(s, this.o).length() < CARGO.slow) ? this.on + DT : 0; if (this.on >= CARGO.hold) { this.crate = null; if (gate + 1 < this.way.length) { this.drop(); this.wait = 1.2; } this.point(gate + 1); return 'ring'; }
    }
    this.point(gate); return e;
  }
  get hint() { const c = this.crate; return !c ? '' : this.wait > 0 ? '짐칸 문이 열립니다' : c.held ? '짐을 동체 위 표시에 내려놓으세요' : `짐이 떨어집니다! 구름까지 ${Math.max(0, Math.round(c.p.y - FLOOR - 150))} m`; }
  get status() { return this.lost ? `놓침 ${this.lost}` : ''; } get result() { return this.lost ? `놓친 짐 ${this.lost}개 (+${this.lost * CARGO.cost}초)` : '짐을 하나도 놓치지 않음'; }
}
export const takeSkyJob = (kind: SkyKind, s: Suit, way: Gate[], rnd: () => number = Math.random): SkyJob => (kind === 'guard' ? new Guard(s, way, rnd) : new Cargo(s, way));
