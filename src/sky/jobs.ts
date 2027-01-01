// Missions with rules of their own up there. All of them are flown with the head to the front (user, 2027-01-02: only cruise, on a phone): nothing asks him to turn round or to go back,
// what he needs comes to him with the wind. No page code (sky.test.ts); race.ts runs them, sky.ts draws the crates, main.ts shows the jets as targets.
import { Vector3 } from 'three';
import { DT } from '../flight/config';
import type { Suit } from '../flight';
import { BEHIND } from '../flight/carried';
import type { Gate } from '../missions';
import { attack, BASE, ENGINES, FLOOR, jets, KINDS, step } from './craft';

export type SkyKind = 'guard' | 'cargo' | 'flow' | 'chase';
export type SkyEvent = 'ring' | 'miss' | 'lost' | 'fail' | null;
/** guard: jets per wave, their speed (m/s), from how far (m), how near counts as a hit (m), s until the next wave comes anyway, hits it stands. Made easy on purpose: it must work with thumbs on a phone. */
export const GUARD = { waves: [2, 2, 3, 3], v: 17, far: 430, near: 9, wait: 17, most: 5, cost: 10 };
/** cargo: crates; m/s they fall, go aside and at least aft; s until they are with him (hands off); m to catch; the net: m high over the airliner, ahead of him, s until it is with him, m round; s added for a lost crate. */
export const CARGO = { n: 3, fall: 2.2, side: 2.2, slow: 9, come: 8, take: 13, high: 6, ahead: 70, back: 8, set: 15, cost: 10 };
/** flow: m/s of the rings against the airliner, m to the first and between them. Hands off he meets one every gap / (v - BEHIND) s. */
export const FLOW_RINGS = { v: 17.5, first: 90, gap: 54 };
/** chase: jets per group, m ahead of him, m they weave to each side and up and down, rad/s. */
export const PREY = { waves: [2, 2, 3], ahead: 115, wide: 26, tall: 9, w: 0.42 };
export const DOOR: [number, number, number] = [0, -4.5, -19];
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
    this.suit.station = true; let e: SkyEvent = null; for (const j of jets) { if (!j.on) continue; step(j, DT); if (j.to && j.pos.distanceTo(j.to) < GUARD.near) { j.on = false; this.hits++; this.extra += GUARD.cost; e = 'lost'; } }
    if (this.hits >= GUARD.most) { this.failed = true; this.why = `드론이 여객기에 ${this.hits}번 부딪혔습니다.`; return 'fail'; }
    const left = jets.filter((j) => j.on).length; this.wait -= DT;
    if (this.wave >= 0 && !left && this.wave >= gate) { if (this.wave + 1 < GUARD.waves.length) this.wait = Math.min(this.wait, 1.6); return 'ring'; }
    if (this.wave + 1 < GUARD.waves.length && this.wait <= 0 && gate > this.wave) { this.wave++; this.wait = GUARD.wait; this.send(GUARD.waves[this.wave]); }
    const near = jets.filter((j) => j.on).sort((p, q) => p.pos.distanceTo(p.to!) - q.pos.distanceTo(q.to!))[0], g = this.way[gate]; if (near && g) { g.x = near.pos.x; g.y = near.pos.y; g.z = near.pos.z; } return e;
  }
  private send(n: number) {
    const h = (this.wave % 2 ? -1 : 1) * 0.28 + this.rnd() * 0.24 - 0.12; // from ahead, a little to one side
    for (let k = 0; k < n; k++) { const m = MARKS[Math.floor(this.rnd() * MARKS.length)], a = h + (k - (n - 1) / 2) * 0.16; attack(k, new Vector3(Math.sin(a) * GUARD.far, BASE + 25 + this.rnd() * 60, Math.cos(a) * GUARD.far), new Vector3(m[0], m[1] + BASE, m[2]), GUARD.v + this.n * 0.4); this.n++; }
  }
  get shown() { return jets.some((j) => j.on); }
  get hint() { const l = jets.filter((j) => j.on).length; return l ? `다가오는 드론 ${l}대를 막으세요` : '다음 무리가 옵니다'; }
  get status() { return `부딪힘 ${this.hits}/${GUARD.most}`; } get result() { return `격추 ${this.down}대 · 부딪힘 ${this.hits}번${this.hits ? ` (+${this.hits * GUARD.cost}초)` : ''}`; }
}
/** A crate blown out of the hold. Everything comes to him: the crate, then the net that takes it; he only has to be in its way. */
class Cargo extends SkyJob {
  lost = 0; private wait = 1.2; private v = new Vector3(); private o = new Vector3(); private net = new Vector3(); private sent = 0;
  constructor(s: Suit, w: Gate[]) { super(s, w); this.drop(); this.point(0); }
  private drop() { this.crate = { p: new Vector3(DOOR[0], DOOR[1] + BASE, DOOR[2]), held: false }; this.v.set(0, 0, 0); this.sent++; }
  /** m/s aft at which something at z is with him after `t` s, hands off. */
  private aft(z: number, t: number) { return BEHIND + Math.max(0, z - this.suit.pos.z) / t; }
  private point(gate: number) { const g = this.way[gate], c = this.crate; if (!g || !c) return; const p = c.held ? this.net : c.p; g.x = p.x; g.y = p.y; g.z = p.z; g.r = c.held ? CARGO.set : CARGO.take * 0.6; g.text = c.held ? '짐을 회수 고리로 가져가세요' : '날아오는 짐을 붙잡으세요'; }
  step(gate: number): SkyEvent {
    if (this.wait > 0) { this.wait -= DT; if (this.wait <= 0) this.v.set(CARGO.side * (this.sent % 2 ? 1 : -1), -CARGO.fall, -Math.max(CARGO.slow, this.aft(this.crate!.p.z, CARGO.come))); this.point(gate); return null; } const c = this.crate!, s = this.suit; let e: SkyEvent = null;
    if (!c.held) {
      c.p.addScaledVector(this.v, DT); if (c.p.distanceTo(s.pos) < CARGO.take) { c.held = true; this.net.set(CARGO.side * 5 * (this.sent % 2 ? -1 : 1), BASE + CARGO.high, s.pos.z + CARGO.ahead); this.v.set(0, 0, -this.aft(this.net.z, CARGO.back)); }
      else if (c.p.y < FLOOR + 150 || c.p.z < s.pos.z - 35) { this.lost++; this.extra += CARGO.cost; this.drop(); this.wait = 1; e = 'lost'; }
    } else {
      c.p.set(0, -1.15, 0.75).applyQuaternion(s.q).add(s.pos); this.net.addScaledVector(this.v, DT); if (this.net.z < s.pos.z - 25) this.net.z = s.pos.z + CARGO.ahead; // missed: it comes again
      if (this.o.copy(s.pos).sub(this.net).length() < CARGO.set) { this.crate = null; if (gate + 1 < this.way.length) { this.drop(); this.wait = 1.2; } this.point(gate + 1); return 'ring'; }
    }
    this.point(gate); return e;
  }
  get hint() { const c = this.crate; return !c ? '' : this.wait > 0 ? '짐칸 문이 열립니다' : c.held ? '짐을 회수 고리로 가져가세요' : '짐이 바람에 날려 옵니다. 붙잡으세요'; }
  get status() { return this.lost ? `놓침 ${this.lost}` : ''; } get result() { return this.lost ? `놓친 짐 ${this.lost}개 (+${this.lost * CARGO.cost}초)` : '짐을 하나도 놓치지 않음'; }
}
/** Rings that come with the wind, once round the airliner: hands off he meets one every few seconds, he only steers up, down and aside. */
class Flow extends SkyJob {
  constructor(s: Suit, w: Gate[]) { super(s, w); w.forEach((g, i) => { g.z = s.pos.z + FLOW_RINGS.first + i * FLOW_RINGS.gap; }); }
  step(gate: number): SkyEvent {
    for (const g of this.way) g.z -= FLOW_RINGS.v * DT; const g = this.way[gate], s = this.suit; if (!g || g.z > s.pos.z) return null;
    return Math.hypot(s.pos.x - g.x, s.pos.y - g.y) <= g.r ? 'ring' : 'miss';
  }
  get hint() { return ''; } get status() { return ''; }
}
/** The jets run off ahead of him, weaving gently: always in front, never behind something. */
class Chase extends SkyJob {
  down = 0; private wave = -1; private wait = 1.5; private t = 0; private c = new Vector3(); private ph: number[] = []; private was = new Vector3();
  constructor(s: Suit, w: Gate[], private rnd: () => number) { super(s, w); jets.forEach((j) => (j.on = false)); this.c.set(s.pos.x, s.pos.y, s.pos.z + PREY.ahead); }
  hit(i: number) { if (jets[i].on) { super.hit(i); this.down++; } }
  step(gate: number): SkyEvent {
    const s = this.suit, c = this.c, k = DT * 0.5; this.t += DT; c.x += (Math.max(-70, Math.min(70, s.pos.x)) - c.x) * k; c.y += (Math.max(BASE + 30, s.pos.y + 8) - c.y) * k; c.z += (s.pos.z + PREY.ahead - c.z) * k * 3;
    if (this.wave < gate && (this.wait -= DT) <= 0) { this.wave = gate; this.wait = 1.5; for (let i = 0; i < PREY.waves[gate]; i++) { Object.assign(jets[i], { on: true, kind: KINDS[(i + gate) % 3], to: null, held: 0 }); this.ph[i] = this.rnd() * 0.8 + i * (6.283 / PREY.waves[gate]); jets[i].pos.set(0, 0, 0); } }
    let near: (typeof jets)[number] | null = null;
    jets.forEach((j, i) => { if (!j.on) return; const a = this.t * (PREY.w + 0.03 * gate) + this.ph[i]; this.was.copy(j.pos); const fresh = j.pos.lengthSq() < 1; j.pos.set(c.x + Math.sin(a) * PREY.wide, c.y + Math.sin(a * 1.7 + 1) * PREY.tall, c.z + Math.cos(a * 0.8) * 22); j.vel.copy(j.pos).sub(this.was).divideScalar(DT); if (fresh || j.vel.length() > 120) j.vel.set(0, 0, 0); j.dir.set(j.vel.x * 0.5, j.vel.y * 0.5, 40).normalize(); j.up.set(j.vel.x * 0.03, 1, 0).normalize(); if (!near || j.pos.distanceTo(s.pos) < near.pos.distanceTo(s.pos)) near = j; });
    const g = this.way[gate], n = near as (typeof jets)[number] | null; if (g && n) { g.x = n.pos.x; g.y = n.pos.y; g.z = n.pos.z; } return this.wave === gate && !n ? 'ring' : null;
  }
  get shown() { return jets.some((j) => j.on); }
  get hint() { const l = jets.filter((j) => j.on).length; return l ? `앞서가는 제트 드론 ${l}대를 떨어뜨리세요` : '다음 무리가 앞질러 갑니다'; }
  get status() { return `격추 ${this.down}/${PREY.waves.reduce((a, b) => a + b, 0)}`; } get result() { return `격추 ${this.down}대`; }
}
export const takeSkyJob = (kind: SkyKind, s: Suit, way: Gate[], rnd: () => number = Math.random): SkyJob => (kind === 'guard' ? new Guard(s, way, rnd) : kind === 'chase' ? new Chase(s, way, rnd) : kind === 'flow' ? new Flow(s, way) : new Cargo(s, way));
