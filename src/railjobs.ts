// The other missions with the canyon's train (the chase itself is in race.ts). Rules only, no page code: each drives the train, says what stands where and when it is won or lost.
// main.ts shows the drones and boulders as its targets (`foes`) and tells of a hit; jobview.ts draws crates and boulders.
import { DT } from './flight/config';
import type { Suit } from './flight';
import type { Gate } from './missions';
import { at as onLine, type Box, bridges, near, off, opening, type P3, STATION } from './canyon/line';
import { SIZE, traffic } from './canyon/train';

export type JobKind = 'escort' | 'deliver' | 'bridges' | 'rocks';
/** ring: a stage is done; lost: a car is gone; drop: the crate is broken (one stage back); fail: over. */
export type JobEvent = 'ring' | 'lost' | 'drop' | 'fail' | null;
/** Something to shoot at. on: there and a target; out: s until it is one (a boulder still falling), hold: s it has clung to its car. */
export interface Foe { rock: boolean; on: boolean; x: number; y: number; z: number; yaw: number; hold: number; out: number; car: number; s: number; o: P3; size: number }
/** For the picture: something happened here. */
export interface Note { k: 'fall' | 'land' | 'grip' | 'lost'; x: number; y: number; z: number }

/** escort: m/s of the train, drones per wave, s a drone needs to undo a car, s added for each lost one, lost cars that end it. */
export const ESCORT = { v: 15, waves: [2, 3, 3, 4, 4], hold: 9, cost: 20, max: 4, rest: 2.5 };
/** deliver: m/s of the train, crates, how near (m), how slow against the car (m/s) for how long (s); where the train is out of reach. */
export const DELIVER = { v: 9, n: 3, take: 0.7, set: 1, side: 2.8, high: 4.5, rel: 7.5, end: 7700, size: 0.85 };
/** bridges: m/s of the train; only bridges deeper than this; m under the rails where the ring hangs. */
export const BRIDGES = { v: 40, deep: 45, down: 17, r: 10 };
/** rocks: m/s of the train; where they fall and how many; m between them; s they fall; from how far they can be locked; the train this near lets the next ones fall early. */
export const ROCKS = { v: 24, at: [[10180, 2], [9600, 3], [8980, 3], [8740, 4]] as [number, number][], gap: 32, fall: 1.7, reach: 900, early: 650 };

/** The openings under the deep bridges, from the station westwards, and which way through: from the one side (1: right of eastwards) to the other. */
export const passes = () => bridges.filter((b) => b.deep > BRIDGES.deep && b.to < STATION).flatMap((b) => b.open.map((o) => (o[0] + o[1]) / 2)).sort((a, b) => b - a);
/** A way through opening o: m along the line from it, aside (k: from which side), over the rails. */
export const through = (k: number): [number, number, number][] => [[180, k * 18, 14], [100, k * 36, 0], [28, k * 14, 2 - BRIDGES.down], [-28, -k * 14, 2 - BRIDGES.down], [-75, -k * 32, -2], [-150, -k * 16, 16]];
/** From which side it goes better: where the rock leaves more room. */
export function sideAt(o: number, land: { at(x: number, z: number): number } | null | undefined): number {
  const room = (k: number) => { const w = through(k); let m = 40; for (let i = 0; i + 1 < w.length; i++) for (let t = 0; t < 1; t += 0.1) { const [s, a, u] = w[i].map((v, j) => v + (w[i + 1][j] - v) * t), q = onLine(o + s); for (const d of [-9, 0, 9]) { const p = off(q, a + d, u); m = Math.min(m, p[1] - (land?.at(p[0], p[2]) ?? 0)); } } return m; };
  return room(1) >= room(-1) ? 1 : -1;
}
export const PASSES = 9; // how many that are (railjobs.test.ts looks)

export abstract class Job {
  failed = false; why = ''; foes: Foe[] = []; notes: Note[] = []; /** m a target can be locked at. */ reach = Infinity; extra = 0; protected gate = 0;
  constructor(protected suit: Suit, protected way: Gate[]) {}
  /** After every physics step; gate: stages done so far. */
  step(gate: number): JobEvent { this.gate = gate; traffic.move(DT); return this.tick(); }
  protected abstract tick(): JobEvent;
  protected fail(why: string): JobEvent { this.failed = true; this.why = why; return 'fail'; }
  /** Target i was hit. */
  hit(i: number) { const f = this.foes[i]; if (f) f.on = false; }
  /** Is there a place to point at now? */
  get shown() { return true; }
  abstract get hint(): string; abstract get status(): string; /** For the board at the end. */ get result() { return ''; }
  /** What of it is in the way. */
  solids(): Box[] { return []; }
  /** Boulders and crates as they stand. */
  crates: { p: P3; d: P3 | null; held: boolean }[] = [];
  /** The one his hands are at (haul.ts): where it stands or is to stand, how far the taking or setting down is. */
  get load(): { at: 'take' | 'held' | 'set'; i: number; p: P3; d: P3 | null; yaw: number; k: number } | null { return null; }
}
const foe = (rock: boolean): Foe => ({ rock, on: false, x: 0, y: -1000, z: 0, yaw: 0, hold: 0, out: 0, car: -1, s: 0, o: [0, 0, 0], size: 3.4 });
/** A car's middle, its direction westwards and how high its top is. */
const car = (i: number) => { const c = traffic.cars[i], q = traffic.place(c), l = Math.hypot(...q.d) * (c.turned ? -1 : 1); return { p: q.p, d: q.d.map((v) => v / l) as P3, half: SIZE[c.kind][0] / 2, high: SIZE[c.kind][1] }; };

/** Drones come down on the cars and undo them unless he shoots them down. */
class Escort extends Job {
  readonly cars = traffic.cars.map((_, i) => i).filter((i) => traffic.cars[i].kind.length > 1); lost: number[] = []; private wait = 1.5; private open = false;
  constructor(s: Suit, w: Gate[]) { super(s, w); this.foes = Array.from({ length: Math.max(...ESCORT.waves) }, () => foe(false)); }
  /** The one that is furthest with its car. */
  get worst() { return this.foes.filter((f) => f.on).sort((a, b) => b.hold - a.hold || Math.hypot(...a.o) - Math.hypot(...b.o))[0]; }
  private send() {
    this.open = true; const n = ESCORT.waves[this.gate]; for (let k = 0; k < n; k++) {
      const f = this.foes[k], ok = this.cars.filter((c) => !this.lost.includes(c)), free = ok.filter((c) => !this.foes.some((q) => q.on && q.car === c)), l = free.length ? free : ok, r = () => traffic.rnd();
      f.car = l[Math.min(l.length - 1, Math.floor(r() * l.length))]; f.on = true; f.hold = 0; f.o = [(r() - 0.3) * 140, 55 + r() * 40, (k % 2 ? 1 : -1) * (90 + r() * 50)]; // along, up, aside of its car
      this.put(f);
    }
  }
  private put(f: Foe) {
    const c = car(f.car), l = Math.hypot(c.d[0], c.d[2]) || 1, x = c.p[0] + (c.d[0] * f.o[0] - c.d[2] * f.o[2]) / l, z = c.p[2] + (c.d[2] * f.o[0] + c.d[0] * f.o[2]) / l, m = Math.hypot(...f.o); let y = c.p[1] + c.high + 0.9 + f.o[1];
    if (m > 12) y = Math.max(y, (this.suit.land?.at(x, z) ?? 0) + 7); f.yaw = m > 3 ? Math.atan2(c.p[0] - x, c.p[2] - z) : Math.atan2(c.d[0], c.d[2]); f.x = x; f.y = y; f.z = z;
  }
  protected tick(): JobEvent {
    let e: JobEvent = null;
    for (const f of this.foes) {
      if (!f.on) continue; const m = Math.hypot(...f.o);
      if (m > 0.05) { const v = Math.min(22, 1.5 + m * 0.5) * DT, k = Math.max(0, 1 - v / m); f.o = f.o.map((q) => q * k) as P3; if (m * k <= 0.05) { f.o = [0, 0, 0]; } this.put(f); if (m * k <= 0.05) this.notes.push({ k: 'grip', x: f.x, y: f.y, z: f.z }); continue; }
      this.put(f); f.hold += DT; if (f.hold < ESCORT.hold) continue;
      f.on = false; this.notes.push({ k: 'lost', x: f.x, y: f.y, z: f.z }); if (!this.lost.includes(f.car)) { this.lost.push(f.car); this.extra += ESCORT.cost; e = 'lost'; for (const q of this.foes) if (q.on && q.car === f.car) q.on = false; }
      if (this.lost.length >= ESCORT.max) return this.fail(`화물칸 ${this.lost.length}칸의 제동이 풀렸습니다. 드론 무리 ${this.gate}/${ESCORT.waves.length}을 막았습니다.`);
    }
    const w = this.worst, g = this.way[Math.min(this.gate, this.way.length - 1)]; this.way.forEach((q) => (q.y = -9999)); if (w) { const c = car(w.car); g.x = c.p[0]; g.y = c.p[1] + c.high + 0.4; g.z = c.p[2]; }
    if (this.open && !w && !e) { this.open = false; this.wait = ESCORT.rest; return 'ring'; }
    if (!this.open && !e && (this.wait -= DT) <= 0 && this.gate < ESCORT.waves.length) this.send();
    return e;
  }
  get shown() { return !!this.worst; }
  get hint() { const w = this.worst, n = this.foes.filter((f) => f.on).length; return !w ? '다음 드론 무리가 옵니다' : w.hold > 0 ? `${w.car + 1}번째 칸에 드론이 붙었습니다 ${Math.round((w.hold / ESCORT.hold) * 100)}%` : `드론 ${n}대가 다가옵니다`; }
  get status() { return `지킨 칸 ${this.cars.length - this.lost.length}/${this.cars.length} · 무리 ${Math.min(this.gate + 1, ESCORT.waves.length)}/${ESCORT.waves.length}`; }
  get result() { return this.lost.length ? `잃은 칸 ${this.lost.length}개 (+${this.lost.length * ESCORT.cost}초)` : '모든 칸을 지켰습니다'; }
}

/** Crates from the station onto the marked open cars of the moving train. */
class Deliver extends Job {
  /** The cars they go to, from the last to the first; how long it has been right. */
  readonly marks: number[]; hold = 0; broken = 0; private spots: P3[];
  constructor(s: Suit, w: Gate[]) {
    super(s, w); const h = traffic.cars.map((_, i) => i).filter((i) => traffic.cars[i].kind === 'hopper').reverse(); this.marks = h.slice(0, DELIVER.n);
    this.spots = Array.from({ length: DELIVER.n }, (_, i) => { const p = off(onLine(STATION + 26 - i * 13), 8, 0); return [p[0], s.land?.at(p[0], p[2]) ?? p[1], p[2]] as P3; }); this.spots.forEach((p, i) => Object.assign(w[i * 2], { x: p[0], y: p[1], z: p[2] })); this.show();
  }
  /** He has a crate with him. */
  get carries() { return this.gate % 2 === 1; }
  get load() { const i = this.gate >> 1, c = this.crates[i]; if (!c) return null; if (!this.carries) return { at: 'take' as const, i, p: c.p, d: null, yaw: i * 0.5, k: this.hold / DELIVER.take }; const t = car(this.marks[i]); return { at: this.hold > 0 ? 'set' as const : 'held' as const, i, p: [t.p[0], t.p[1] + t.high + DELIVER.size / 2 - 0.35, t.p[2]] as P3, d: t.d, yaw: 0, k: this.hold / DELIVER.set }; }
  private show() {
    const n = this.gate >> 1; this.crates = this.spots.map((p, i) => { if (i < n) { const c = car(this.marks[i]); return { p: [c.p[0], c.p[1] + c.high + DELIVER.size / 2 - 0.35, c.p[2]] as P3, d: c.d, held: false }; } return { p: [p[0], p[1] + DELIVER.size / 2, p[2]] as P3, d: null, held: i === n && this.carries }; });
    this.marks.forEach((m, i) => { const c = car(m), g = this.way[i * 2 + 1]; g.x = c.p[0]; g.y = c.p[1] + c.high + 0.5; g.z = c.p[2]; });
  }
  protected tick(): JobEvent {
    this.show(); if (traffic.s < DELIVER.end) return this.fail(`열차가 멀리 떠났습니다. 실은 상자 ${this.gate >> 1}/${DELIVER.n}`);
    const s = this.suit, p = s.pos, feet = p.y - 1.44, c = car(this.marks[Math.min(this.gate >> 1, DELIVER.n - 1)]);
    if (!this.carries) { const q = this.spots[this.gate >> 1], ok = Math.hypot(p.x - q[0], p.z - q[2]) < 4.5 && feet - q[1] < 4.5 && s.vel.length() < 5; return this.count(ok, DELIVER.take); }
    if (s.crashed || s.hardLanded) { this.hold = 0; this.broken++; return 'drop'; }
    const dx = p.x - c.p[0], dz = p.z - c.p[2], l = Math.hypot(c.d[0], c.d[2]) || 1, along = (dx * c.d[0] + dz * c.d[2]) / l, aside = Math.abs(dx * c.d[2] - dz * c.d[0]) / l, up = feet - c.p[1] - c.high, rel = s.mode === 'ground' && up < 1 ? 0 : Math.hypot(s.vel.x - c.d[0] * traffic.v, s.vel.y - c.d[1] * traffic.v, s.vel.z - c.d[2] * traffic.v);
    return this.count(Math.abs(along) < c.half - 0.5 && aside < DELIVER.side && up > -1 && up < DELIVER.high && rel < DELIVER.rel, DELIVER.set);
  }
  private count(ok: boolean, need: number): JobEvent { this.hold = Math.max(0, this.hold + (ok ? DT : -DT * 2)); if (this.hold < need) return null; this.hold = 0; this.gate++; this.show(); return 'ring'; }
  get hint() { const need = this.carries ? DELIVER.set : DELIVER.take, k = Math.round((this.hold / need) * 100), g = this.way[this.gate], up = g ? this.suit.pos.y - 1.44 - g.y + (this.carries ? 0.5 : 0) : 0, close = !!g && Math.hypot(g.x - this.suit.pos.x, g.z - this.suit.pos.z) < 60; if (close && !this.hold && up > DELIVER.high) return `${Math.round(up - 2)} m 더 내려가세요`; return this.hold > 0 ? `${this.carries ? '내려놓는 중' : '상자 집는 중'} ${k}%` : this.carries ? '표시된 칸 바로 위에서 열차와 속도를 맞추세요' : '역의 상자 위로 내려가세요'; }
  get status() { return `실은 상자 ${this.gate >> 1}/${DELIVER.n} · 남은 거리 ${(Math.max(0, traffic.s - DELIVER.end) / 1000).toFixed(1)} km`; }
  get result() { return this.broken ? `떨어뜨린 상자 ${this.broken}개` : '상자를 하나도 떨어뜨리지 않았습니다'; }
}

/** Ahead of the train to the west end, under every deep bridge on the way. */
class Bridges extends Job {
  readonly s = passes(); private was = 0;
  constructor(s: Suit, w: Gate[]) { super(s, w); this.s.forEach((q, i) => { if (!w[i]) return; const o = onLine(q), p = off(o, 0, -BRIDGES.down), k = sideAt(q, s.land) * -0.75; Object.assign(w[i], { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(-o.d[0], -o.d[2]) + k }); }); }
  /** m he is ahead of its front (less than 0: behind). */
  get lead() { const n = near(this.suit.pos.x, this.suit.pos.z); if (n) this.here = n.s; return traffic.s - this.here; }
  private here = STATION;
  protected tick(): JobEvent {
    if (traffic.s <= this.s[this.s.length - 1]) return this.fail(`열차가 먼저 도착했습니다. 지나간 다리 ${this.gate}/${this.s.length}`);
    const p = this.suit.pos, n = near(p.x, p.z), q = this.s[this.gate]; if (!n) { this.was = 0; return null; }
    const o = onLine(n.s), side = Math.sign((p.x - o.p[0]) * -o.d[2] + (p.z - o.p[2]) * o.d[0]), through = side !== this.was && this.was !== 0 && n.d < 5 && opening(n.s) >= 0 && Math.abs(n.s - q) < 40 && p.y < o.p[1] - 7; this.was = side; return through ? 'ring' : null;
  }
  get hint() { const l = Math.round(this.lead / 10) * 10; return `다리 밑으로 빠져나가세요 · 열차${l >= 0 ? `보다 ${l} m 앞` : `가 ${-l} m 앞`}`; }
  get status() { return `다리 ${Math.min(this.gate + 1, this.s.length)}/${this.s.length} · 열차 도착까지 ${(Math.max(0, traffic.s - this.s[this.s.length - 1]) / 1000).toFixed(1)} km`; }
  get result() { return `열차가 ${((traffic.s - this.s[this.s.length - 1]) / 1000).toFixed(1)} km 뒤에 있었습니다`; }
}

/** Boulders on the track ahead of the train. */
class Rocks extends Job {
  private open = false; private n = 0;
  constructor(s: Suit, w: Gate[]) { super(s, w); this.reach = ROCKS.reach; this.foes = Array.from({ length: Math.max(...ROCKS.at.map((a) => a[1])) }, () => foe(true)); w.forEach((g, i) => { const [q, n] = ROCKS.at[i], o = onLine(q - ((n - 1) * ROCKS.gap) / 2); Object.assign(g, { x: o.p[0], y: o.p[1] + 9, z: o.p[2] }); }); }
  /** Lying there or on their way down. */
  get lying() { return this.foes.filter((f) => f.on || f.out > 0); }
  private drop() { this.open = true; const [q, n] = ROCKS.at[this.gate]; for (let i = 0; i < n; i++) { const f = this.foes[i]; f.s = q - i * ROCKS.gap; f.out = ROCKS.fall + i * 0.35; f.on = false; f.size = 3.1 + traffic.rnd() * 0.9; f.yaw = traffic.rnd() * 6.28; f.o = [traffic.rnd() - 0.5, 0, (i % 2 ? 1 : -1) * (26 + traffic.rnd() * 10)]; this.put(f); this.notes.push({ k: 'fall', x: f.x, y: f.y, z: f.z }); } }
  private put(f: Foe) { const k = Math.max(0, f.out) / ROCKS.fall, o = onLine(f.s), p = off(o, f.o[0] + f.o[2] * k, 0); f.x = p[0]; f.y = p[1] + f.size * 0.24 + 60 * k * (2 - k); f.z = p[2]; }
  protected tick(): JobEvent {
    if (!this.open && this.gate < ROCKS.at.length) { const [q] = ROCKS.at[this.gate], o = onLine(q).p, p = this.suit.pos; if (Math.hypot(p.x - o[0], p.z - o[2]) < ROCKS.reach * 0.8 || traffic.s - q < ROCKS.early) this.drop(); }
    for (const f of this.foes) { if (f.out > 0) { f.out -= DT; this.put(f); if (f.out <= 0) { f.on = true; f.out = 0; this.put(f); this.notes.push({ k: 'land', x: f.x, y: f.y, z: f.z }); } } if (f.on && traffic.s <= f.s + 2) return this.fail(`열차가 바위에 부딪혔습니다. 치운 바위 ${this.n}/${ROCKS.at.reduce((a, b) => a + b[1], 0)}`); }
    if (this.open && !this.lying.length) { this.open = false; return 'ring'; } return null;
  }
  hit(i: number) { if (this.foes[i]?.on) this.n++; super.hit(i); }
  solids(): Box[] { return this.foes.filter((f) => f.on).map((f) => ({ x: f.x, z: f.z, hx: f.size * 0.33, hz: f.size * 0.33, h: f.y + f.size * 0.3 })); }
  get hint() { const n = this.lying.length, d = traffic.s - ROCKS.at[Math.min(this.gate, ROCKS.at.length - 1)][0]; return n ? `바위 ${n}개를 부수세요 · 열차까지 ${Math.max(0, Math.round(d / 10) * 10)} m` : '선로를 따라 앞으로 가세요'; }
  get status() { const all = ROCKS.at.reduce((a, b) => a + b[1], 0); return `치운 바위 ${this.n}/${all}`; }
  get result() { return `열차가 ${Math.round(traffic.s - ROCKS.at[ROCKS.at.length - 1][0])} m 앞까지 와 있었습니다`; }
}

/** Puts the train where the mission wants it, and its rules. */
export function takeJob(k: JobKind, s: Suit, way: Gate[]): Job {
  if (k === 'deliver') traffic.stage(STATION - 20, DELIVER.v, false, DELIVER.n); else traffic.stage(STATION - (k === 'bridges' ? 20 : 60), { escort: ESCORT, bridges: BRIDGES, rocks: ROCKS }[k].v, false);
  return new { escort: Escort, deliver: Deliver, bridges: Bridges, rocks: Rocks }[k](s, way);
}
const live = (r: number, text: string): Gate => ({ kind: 'spot', x: 0, y: -9999, z: 0, r, yaw: 0, live: true, text });
/** The stages of each. */
export const stages = (k: JobKind): Gate[] => k === 'escort' ? ESCORT.waves.map(() => live(4, '')) : k === 'deliver' ? Array.from({ length: DELIVER.n * 2 }, (_, i) => (i % 2 ? live(3, '') : { ...live(1.3, ''), live: undefined }))
  : k === 'bridges' ? Array.from({ length: PASSES }, () => ({ kind: 'ring' as const, x: 0, y: -9999, z: 0, r: BRIDGES.r, yaw: 0 })) : ROCKS.at.map(() => live(9, ''));
