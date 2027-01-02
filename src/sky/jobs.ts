// Missions with rules of their own up there. All of them are flown with the head to the front (user, 2027-01-02: only cruise, on a phone): nothing asks him to turn round or to go back,
// what he needs comes to him with the wind. No page code (sky.test.ts); race.ts runs them, people.ts draws the passengers, main.ts shows the jets as targets.
import { Vector3 } from 'three';
import { DT } from '../flight/config';
import type { Suit } from '../flight';
import { BEHIND } from '../flight/carried';
import type { Gate } from '../missions';
import { attack, BASE, ENGINES, FLOOR, jets, KINDS, step } from './craft';

export type SkyKind = 'guard' | 'rescue' | 'flow' | 'chase';
export type SkyEvent = 'ring' | 'miss' | 'lost' | 'fail' | null;
/** guard: jets per wave, their speed (m/s), from how far (m), how near counts as a hit (m), s until the next wave comes anyway, hits it stands. Made easy on purpose: it must work with thumbs on a phone. */
export const GUARD = { waves: [2, 2, 3, 3], v: 17, far: 430, near: 9, wait: 17, most: 5, cost: 10 };
/** rescue: how many passengers; m/s they fall, go aside and at least aft; s until one is with him (hands off); m to catch; s between two; the net: m high over the airliner, ahead of him, s until it is with him, m round;
 * s added for one he misses (the parachute opens: nobody is lost); weight: share of his speed to the side that each of them takes away, per s. */
export const RESCUE = { n: 5, fall: 2.2, side: 2.2, slow: 9, come: 6.5, take: 13, gap: 0.9, high: 6, ahead: 70, back: 8, set: 15, cost: 8, weight: 0.07 };
/** flow: m/s of the rings against the airliner, m to the first and between them. Hands off he meets one every gap / (v - BEHIND) s. */
export const FLOW_RINGS = { v: 17.5, first: 90, gap: 54, /** He never gets further ahead of the airliner than this (m); the further ahead he holds, the faster the rings come. */ lead: 80, more: 14 };
/** chase: jets per group, m ahead of him, m they weave to each side and up and down, rad/s. */
export const PREY = { waves: [2, 2, 3], ahead: 115, wide: 26, tall: 9, w: 0.42 };
export const DOOR: [number, number, number] = [0, -4.5, -19];
const MARKS: [number, number, number][] = [...ENGINES, [0, 3, 30], [0, 8, -38], [30, 1.6, -18], [-30, 1.6, -18]];

/** who: which of the figures; chain: his place among those who hold on; chute: missed, a parachute carries him; saved: on the net. */
export type Person = { who: number; st: 'door' | 'fall' | 'chain' | 'chute' | 'saved'; p: Vector3; v: Vector3; t: number; place: number };

export abstract class SkyJob {
  failed = false; why = ''; extra = 0; /** Passengers in the air, in the order they came out (people.ts draws them), and the net. */ people: Person[] = []; net: Vector3 | null = null;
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
class Rescue extends SkyJob {
  lost = 0; held = 0; private wait = 1.2; private v = new Vector3(); private o = new Vector3(); private sent = 0;
  constructor(s: Suit, w: Gate[]) { super(s, w); this.next(); this.point(0); }
  /** The one who is out now and not yet caught. */
  private get now() { return this.people.find((p) => p.st === 'door' || p.st === 'fall'); }
  private next() { this.people.push({ who: this.sent++, st: 'door', p: new Vector3(DOOR[0], DOOR[1] + BASE, DOOR[2]), v: new Vector3(), t: 0, place: 0 }); }
  /** m/s aft at which something at z is with him after `t` s, hands off. */
  private aft(z: number, t: number) { return BEHIND + Math.max(0, z - this.suit.pos.z) / t; }
  private point(gate: number) { const g = this.way[gate], p = this.net ?? this.now?.p; if (!g || !p) return; g.x = p.x; g.y = p.y; g.z = p.z; g.r = this.net ? RESCUE.set : RESCUE.take * 0.6; g.text = this.net ? '모두 구조 그물로 데려가세요' : '날아오는 승객을 붙잡으세요'; }
  step(gate: number): SkyEvent {
    const s = this.suit, R = RESCUE; let e: SkyEvent = null; for (const p of this.people) { p.t += DT; if (p.st === 'chute') { p.v.x += (Math.sign(p.v.x || 1) * 3 - p.v.x) * DT; p.v.y += (3.5 - p.v.y) * DT * 1.5; p.v.z += ((p.t < 1.6 ? -BEHIND - 1 : -26) - p.v.z) * DT * (p.t < 1.6 ? 5 : 1); /* beside him a moment, to be seen; then the wind has it */ p.p.addScaledVector(p.v, DT); } }
    this.people = this.people.filter((p) => p.st !== 'chute' || p.t < 9); if (this.held) s.vel.x -= s.vel.x * Math.min(1, R.weight * this.held * DT); // the longer the chain, the lazier he swings aside
    if (this.net) {
      this.net.addScaledVector(this.v, DT); if (this.net.z < s.pos.z - 25) this.net.z = s.pos.z + R.ahead; // missed: it comes again
      if (this.o.copy(s.pos).sub(this.net).length() < R.set) { for (const p of this.people) if (p.st === 'chain') p.st = 'saved', p.t = 0; this.held = 0; this.point(gate); return 'ring'; }
      this.point(gate); return null;
    }
    const p = this.now; if (!p) { if ((this.wait -= DT) <= 0) { this.next(); this.wait = 0.5; } return null; }
    if (p.st === 'door') { if ((this.wait -= DT) <= 0) { p.st = 'fall'; p.t = 0; p.v.set(R.side * (p.who % 2 ? -1 : 1), -R.fall, -Math.max(R.slow, this.aft(p.p.z, R.come))); } this.point(gate); return null; }
    p.p.addScaledVector(p.v, DT);
    if (p.p.distanceTo(s.pos) < R.take) { p.st = 'chain'; p.t = 0; p.place = this.held++; this.wait = R.gap; if (gate + 2 >= this.way.length) { this.net = new Vector3(R.side * 5 * (p.who % 2 ? 1 : -1), BASE + R.high, s.pos.z + R.ahead); this.v.set(0, 0, -this.aft(this.net.z, R.back)); } this.point(gate + 1); return 'ring'; }
    if (p.p.y < FLOOR + 150 || p.p.z < s.pos.z - 4) { p.st = 'chute'; p.t = 0; this.lost++; this.extra += R.cost; this.wait = R.gap; e = 'lost'; }
    this.point(gate); return e;
  }
  get hint() { return this.net ? '구조 그물이 옵니다. 모두 데려가세요' : this.now?.st === 'fall' ? (this.held ? '다음 승객입니다. 앞사람 손을 잡게 하세요' : '승객이 바람에 휩쓸려 옵니다. 붙잡으세요') : this.held ? '꼭 잡으세요. 다음 승객이 나옵니다' : '객실 문이 열렸습니다'; }
  get status() { return this.held ? `손잡은 승객 ${this.held}명` : ''; } get result() { return this.lost ? `낙하산으로 내려간 승객 ${this.lost}명 (+${this.lost * RESCUE.cost}초)` : '모두 첫 번에 붙잡음'; }
}
/** Rings that come with the wind, once round the airliner: hands off he meets one every few seconds, he only steers up, down and aside. */
class Flow extends SkyJob {
  constructor(s: Suit, w: Gate[]) { super(s, w); w.forEach((g, i) => { g.z = s.pos.z + FLOW_RINGS.first + i * FLOW_RINGS.gap; }); }
  step(gate: number): SkyEvent {
    const g = this.way[gate], s = this.suit, R = FLOW_RINGS; if (s.pos.z > R.lead) { s.pos.z = R.lead; if (s.wind) s.vel.z = Math.min(s.vel.z, -s.wind.z); } // so that he goes round the airliner and does not leave it behind
    const v = R.v + R.more * Math.max(0, Math.min(1, s.pos.z / R.lead)); for (const q of this.way) q.z -= v * DT; if (!g || g.z > s.pos.z) return null;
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
export const takeSkyJob = (kind: SkyKind, s: Suit, way: Gate[], rnd: () => number = Math.random): SkyJob => (kind === 'guard' ? new Guard(s, way, rnd) : kind === 'chase' ? new Chase(s, way, rnd) : kind === 'flow' ? new Flow(s, way) : new Rescue(s, way));
