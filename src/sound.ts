// The game's sound: recordings baked by scripts/sounds.py (public/sounds), played in layers that follow the flight.
//   engines   thrust (fire and torn air) + reactor + turbine: loudness, pitch and brightness follow the thrust, a little behind it
//   air       a wind when slow, the rush of speed when fast; in a free fall only this is left
//   city      hum and traffic: loud in the streets, dull and far from above, gone behind the engines
//   canyon    instead of the city: wind in the gorge, insects near the ground, the river when it is near; now and then a bird, answered by the walls
//             the train on its rails: wheels and diesel, by how near it is; its horn from far
//   ruins     instead of the city: wind in the empty houses; now and then a crow, steel that creaks, something that falls
//   check     the suit check: the hum of the bay; cylinders, locks, the wave, the power coming on (CUES in check.ts)
//   rain      the street in the rain (softer from high up), and drops on the armour: a patter that turns into a hail with speed
//   weapons   a charge that climbs, the shot (snap, body, push, the street answering), the beam's sizzle
// What happens further off comes later, softer and duller. Works on a live or an offline context (at = its own time).
export type SoundState = {
  ratio: number; speed: number; paused: boolean; // thrust in g, m/s
  mode: string; onGround: boolean; height: number; built: number; // feet over the ground (m), 0..1 how built-up it is around
  flaps: number; // airbrake 0..1
  back?: number; // the jets in his back 0..1: on the ground the only engine one hears
  charge: [number, number]; chest: number; rocket: number; // 0..1, 0 = off (hands: left, right)
  beam: number; // 0..1: the chest beam burns
  slow: number; // 1 = real time
  rain: number; // 0..1
  bay?: number; // 0..1: the suit check runs (check.ts): a hum of power and pumps, the city behind it
  place?: Place; water?: number; // where it is; canyon: m to the river
  inside?: number; // canyon: 0..1, how deep in the cave base
  train?: [away: number, speed: number]; // canyon: m to the nearest car, m/s
};
export type Place = 'city' | 'canyon' | 'ruins' | 'sky';
export const LOOPS = ['thrust', 'reactor', 'turbine', 'wind', 'rush', 'city', 'traffic', 'charge', 'sizzle', 'rain', 'patter', 'gorge', 'insects', 'river', 'rails', 'diesel', 'hollow', 'bay'] as const;
export const SHOTS = ['palm1', 'palm2', 'palm3', 'chest', 'rocket', 'missile', 'boom1', 'boom2', 'boom3', 'ignite', 'slam', 'land', 'step1', 'step2', 'step3', 'servo', 'flaps', 'ring', 'lock', 'splash', 'bird1', 'bird2', 'crow', 'creak1', 'creak2', 'clang', 'horn', 'press', 'latch', 'sweep', 'surge'] as const;
/** What only one place needs; the others do not load it. calls = heard now and then: [sound, how often, loudness], every so many s. */
export const PLACES: Record<Place, { only: string[]; every: [number, number]; calls: [Shot, number, number][] }> = {
  city: { only: ['city', 'traffic', 'bay', 'press', 'latch', 'sweep', 'surge'], every: [0, 0], calls: [] },
  canyon: { only: ['gorge', 'insects', 'river', 'rails', 'diesel', 'horn', 'bird1', 'bird2'], every: [7, 18], calls: [['bird1', 1, 0.34], ['bird2', 1, 0.3]] },
  sky: { only: [], every: [0, 0], calls: [] },
  ruins: { only: ['hollow', 'crow', 'creak1', 'creak2', 'clang'], every: [6, 16], calls: [['crow', 1.2, 0.3], ['creak1', 1, 0.42], ['creak2', 1, 0.42], ['clang', 0.7, 0.36]] },
};
/** What is heard in the cave base, out of the dead town. */
export const CAVE = { loads: ['hollow', 'creak1', 'creak2'], calls: [['creak1', 1, 0.3], ['creak2', 1, 0.3]] as [Shot, number, number][] };
export const loads = (n: string, place: Place) => PLACES[place].only.includes(n) || (place === 'canyon' && CAVE.loads.includes(n)) || !Object.values(PLACES).some((p) => p.only.includes(n));
type Loop = (typeof LOOPS)[number]; export type Shot = (typeof SHOTS)[number];
const cl = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b), up = (x: number, a: number, b: number) => { const q = cl((x - a) / (b - a)); return q * q * (3 - 2 * q); };
/** Mix: everything against the engines at full thrust = 1. */
/** Rain as heard from inside, like sitting in a car: the street (how loud, how far its filter opens low down, Hz); the drops on the armour (how loud standing and what speed adds, how much higher they get, their filter). */
export const RAIN = { street: 0.45, top: 1800, still: 1.35, fast: 0.75, pitch: 0.12, open: 9000 };
/** The charge: how fast its loop plays from nothing to full, for the palms, the chest and the rocket; how far the filter opens (Hz). */
export const CHARGE = { palm: [0.6, 2.4], chest: [0.4, 1.9], rocket: [0.35, 1], open: [1500, 15000] };
export const MIX = { master: 0.85, engine: 0.62, air: 0.6, city: 0.85, shot: 0.95, charge: 0.95, rain: 0.46 };

/** How loud the river is d m away: full at the bank, half at 90 m, gone past 900. */
export const river = (d: number) => (d >= 900 ? 0 : (1 / (1 + (d / 90) ** 1.6)) * (1 - up(d, 500, 900)));
/** Loudness, pitch and brightness of every layer in one state. spool = thrust in g as heard (lags the real one). */
export function layers(s: SoundState, spool: number) {
  const falling = s.mode === 'fall', walks = s.mode === 'ground', load = cl(spool / 3.2), on = falling ? 0 : walks ? 0.12 : 1, v = s.speed;
  const loud = walks ? 0.5 * (s.back ?? 0) : falling ? 0 : 0.16 + 0.84 * load ** 0.8, near = up(v, 12, 95);
  const low = 1 - up(s.height, 3, 260), engines = Math.max(loud, near), duck = 1 - 0.65 * engines; // the city under one's own noise
  const place = s.place ?? 'city', town = place === 'city' ? 1 - 0.6 * (s.bay ?? 0) : 0, deep = s.inside ?? 0, gorge = place === 'canyon' ? 1 - 0.95 * deep : 0, shells = place === 'ruins' ? 1 : place === 'canyon' ? 0.75 * deep : 0;
  const wet = river(s.water ?? Infinity), tr = s.train ? 1 / (1 + (s.train[0] / 55) ** 1.5) : 0, run = s.train ? cl(s.train[1] / 40) : 0;
  return {
    thrust: { g: MIX.engine * loud, r: 0.82 + 0.3 * load + 0.1 * near, f: 380 + 4600 * load ** 1.4 + 900 * near },
    reactor: { g: MIX.engine * (0.1 * on + 0.38 * load * on), r: 0.8 + 0.34 * load + 0.16 * near, f: 2400 },
    turbine: { g: MIX.engine * 0.17 * on * up(spool, 0.6, 3), r: 0.72 + 0.5 * load + 0.22 * near, f: 5200 },
    wind: { g: MIX.air * (1 - 0.9 * deep) * (0.1 + 0.5 * up(v, 3, 30) * (1 - 0.6 * near) + 0.18 * up(s.height, 30, 400)), r: 0.95 + 0.45 * up(v, 5, 60), f: 700 + 60 * v },
    rush: { g: MIX.air * 1.15 * up(v, 14, 110) * (1 + 0.5 * s.flaps), r: 0.72 + 0.55 * up(v, 20, 180) - 0.12 * s.flaps, f: 500 + 26 * v },
    city: { g: town * MIX.city * (0.16 + 0.84 * low) * (0.35 + 0.65 * s.built) * duck, r: 1, f: 350 + 9000 * low ** 2 },
    traffic: { g: town * MIX.city * 0.75 * (1 - up(s.height, 2, 90)) * s.built * duck, r: 1, f: 500 + 8000 * (1 - up(s.height, 0, 70)) },
    gorge: { g: gorge * MIX.city * (0.5 + 0.5 * (1 - up(s.height, 40, 700))) * duck, r: 0.94 + 0.12 * up(s.height, 0, 300), f: 900 + 2600 * low },
    insects: { g: gorge * MIX.city * 0.4 * (1 - up(s.height, 3, 70)) * duck * duck, r: 1, f: 9000 },
    river: { g: gorge * MIX.city * 1.35 * wet * duck, r: 1, f: 260 + 6500 * wet ** 1.6 },
    rails: { g: gorge * MIX.city * 1.5 * tr * run * (1 - 0.4 * engines), r: 0.62 + 0.46 * run, f: 350 + 9000 * tr },
    diesel: { g: gorge * MIX.city * 1.35 * tr * (0.55 + 0.45 * run) * (1 - 0.4 * engines), r: 0.8 + 0.4 * run, f: 300 + 5200 * tr },
    hollow: { g: shells * MIX.city * (0.35 + 0.65 * low) * duck, r: 0.95 + 0.1 * (1 - low), f: 800 + 3200 * low },
    bay: { g: MIX.city * 0.5 * (s.bay ?? 0), r: 1, f: 6500 },
    rain: { g: MIX.rain * RAIN.street * s.rain * (0.4 + 0.6 * low) * (1 - 0.35 * engines), r: 1, f: 2600 + RAIN.top * low },
    patter: { g: MIX.rain * s.rain * (RAIN.still + RAIN.fast * up(v, 6, 70)) * (1 - 0.15 * engines), r: 0.94 + RAIN.pitch * up(v, 8, 120), f: RAIN.open + 90 * v },
  } as Record<'thrust' | 'reactor' | 'turbine' | 'wind' | 'rush' | 'city' | 'traffic' | 'rain' | 'patter' | 'gorge' | 'insects' | 'river' | 'rails' | 'diesel' | 'hollow' | 'bay', { g: number; r: number; f: number }>;
}
/** A sound d m away: how much softer, how much later (s), and how dull (Hz). */
export const away = (d: number) => ({ g: 1 / (1 + (d / 45) ** 1.15), t: Math.min(d / 343, 1.6), f: 16000 / (1 + (d / 120) ** 1.3) + 260 });

type Voice = { src: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode };
export class Sound {
  private bufs = new Map<string, AudioBuffer>(); private loops = new Map<string, Voice>(); private out: GainNode; private sfx: GainNode; private bed: GainNode;
  private spool = 0; private last = -1; private hush = 0; private flapsWas = 0; private live = 0; private n: Record<string, number> = {}; private at: Record<string, number> = {}; ready = false;
  constructor(readonly ctx: BaseAudioContext, readonly place: Place = 'city') {
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.18;
    this.out = ctx.createGain(); this.out.gain.value = MIX.master; this.out.connect(lim).connect(ctx.destination);
    this.sfx = ctx.createGain(); this.sfx.connect(this.out); this.bed = ctx.createGain(); this.bed.connect(this.out);
  }
  /** Fetches and decodes everything; what cannot be had stays silent. */
  async load(base: string) {
    const loops: Record<string, [number, number]> = await fetch(`${base}loops.json`).then((r) => r.json());
    await Promise.all([...LOOPS, ...SHOTS].filter((n) => loads(n, this.place)).map(async (n) => { try { const r = await fetch(`${base}${n}.mp3`); if (r.ok) this.bufs.set(n, await this.ctx.decodeAudioData(await r.arrayBuffer())); } catch { /* silent */ } }));
    const add = (key: string, n: Loop, to: AudioNode, offset = 0) => {
      const b = this.bufs.get(n); if (!b) return;
      const src = this.ctx.createBufferSource(), gain = this.ctx.createGain(), tone = this.ctx.createBiquadFilter(), [a, z] = loops[n];
      src.buffer = b; src.loop = true; src.loopStart = a; src.loopEnd = z; gain.gain.value = 0; tone.type = 'lowpass'; tone.frequency.value = 800; tone.Q.value = 0.4;
      src.connect(tone).connect(gain).connect(to); src.start(0, a + offset); this.loops.set(key, { src, gain, tone });
    };
    for (const n of ['thrust', 'reactor', 'turbine', 'wind', 'rush', 'city', 'traffic', 'rain', 'patter', 'gorge', 'insects', 'river', 'rails', 'diesel', 'hollow', 'bay'] as const) add(n, n, this.bed);
    for (const [k, off] of [['chargeL', 0], ['chargeR', 1.3], ['chargeC', 2.1], ['chargeK', 0.7]] as const) add(k, 'charge', this.sfx, off);
    add('sizzle', 'sizzle', this.sfx); this.ready = true;
  }
  private set(key: string, g: number, r: number, f: number, at: number, tau = 0.07) {
    const v = this.loops.get(key); if (!v) return;
    v.gain.gain.setTargetAtTime(g, at, tau); v.src.playbackRate.setTargetAtTime(r, at, tau); v.tone.frequency.setTargetAtTime(cl(f, 60, 18000), at, tau);
  }
  /** Each frame. */
  update(s: SoundState, at = this.ctx.currentTime) {
    const dt = this.last < 0 ? 0 : cl(at - this.last, 0, 0.1); this.last = at;
    const want = s.mode === 'fall' ? 0 : s.mode === 'ground' ? 1.6 * (s.back ?? 0) : s.ratio + 0.5 * (s.back ?? 0); this.spool += (want - this.spool) * (1 - Math.exp(-dt / (want > this.spool ? 0.14 : 0.36)));
    this.hush = Math.max(0, this.hush - dt / 0.5); // a big shot pushes the rest down for a moment
    this.bed.gain.setTargetAtTime(s.paused ? 0 : (1 - 0.55 * Math.max(this.hush, 0.8 * Math.max(s.chest, s.rocket * 0.6, s.charge[0] * 0.7, s.charge[1] * 0.7) ** 1.5)) * (0.55 + 0.45 * s.slow), at, 0.04);
    s = { ...s, place: this.place }; const L = layers(s, this.spool), bend = cl((want - this.spool) * 0.06, -0.12, 0.08), pitch = 0.75 + 0.25 * s.slow;
    for (const [k, l] of Object.entries(L)) this.set(k, l.g, l.r * pitch * (k === 'thrust' || k === 'reactor' || k === 'turbine' ? 1 + bend : 1), l.f, at);
    const ch = (key: string, c: number, lo: number, hi: number, g: number) => this.set(key, c > 0 && !s.paused ? MIX.charge * g * (0.18 + 0.82 * c ** 1.3) : 0, lo * (hi / lo) ** c, CHARGE.open[0] + CHARGE.open[1] * c * c, at, c > 0 ? 0.025 : 0.018);
    const { palm: [p0, p1], chest: [c0, c1], rocket: [k0, k1] } = CHARGE;
    ch('chargeL', s.charge[0], p0, p1, 0.62); ch('chargeR', s.charge[1], p0 * 1.04, p1 * 1.04, 0.62); ch('chargeC', s.chest, c0, c1, 1); ch('chargeK', s.rocket, k0, k1, 0.4);
    this.set('sizzle', s.paused ? 0 : 0.75 * s.beam, 0.85 + 0.25 * s.beam, 1200 + 7000 * s.beam, at, 0.03);
    if (!s.paused) this.calls(s, dt, at);
    if (s.flaps > 0.25 && this.flapsWas <= 0.25) this.play('flaps', { g: 0.4, at }); this.flapsWas = s.flaps;
  }
  private callT = 4; private lastCall = '';
  /** Birds, crows, creaking steel: one now and then, from somewhere around, not twice the same in a row; the louder one flies, the less of it. */
  private calls(s: SoundState, dt: number, at: number) {
    const { every: [a, b] } = PLACES[this.place], calls = (s.inside ?? 0) > 0.3 ? CAVE.calls : PLACES[this.place].calls; if (!calls.length || (this.callT -= dt) > 0) return;
    this.callT = a + Math.random() * (b - a); const quiet = (1 - up(s.speed, 25, 80)) * (1 - 0.7 * cl(this.spool / 3.2)) * (1 - up(s.height, 60, 350)); if (quiet < 0.08) return;
    const c = calls.filter((x) => x[0] !== this.lastCall); let r = Math.random() * c.reduce((q, x) => q + x[1], 0); const p = c.find((x) => (r -= x[1]) < 0) ?? c[0]; this.lastCall = p[0];
    this.play(p[0], { g: p[2] * (0.5 + 0.5 * quiet), d: 10 + Math.random() * 60, pan: Math.random() * 1.6 - 0.8, r: 0.92 + Math.random() * 0.16, at });
  }
  /** One sound. k varies the pitch a little each time; d = metres away; pan -1 left .. 1 right. */
  play(name: Shot, o: { g?: number; r?: number; d?: number; pan?: number; at?: number; hush?: number } = {}) {
    const b = this.bufs.get(name), now = o.at ?? this.ctx.currentTime; if (!b || this.live > 22 || now - (this.at[name] ?? -9) < 0.06) return; // twice at once is only louder
    this.at[name] = now;
    const c = this.ctx, a = away(o.d ?? 0), src = c.createBufferSource(), gain = c.createGain(), t = (o.at ?? c.currentTime) + a.t;
    src.buffer = b; src.playbackRate.value = (o.r ?? 1) * (0.96 + 0.08 * Math.random()); gain.gain.value = MIX.shot * (o.g ?? 1) * a.g;
    let n: AudioNode = src; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = a.f; f.Q.value = 0.3; n = n.connect(f);
    if (o.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = cl(o.pan, -0.8, 0.8); n = n.connect(p); }
    n.connect(gain).connect(this.sfx); src.start(t); this.live++; src.onended = () => { this.live--; gain.disconnect(); };
    if (o.hush) this.hush = Math.max(this.hush, o.hush);
  }
  /** One of a numbered set in turn: palm, boom, step. */
  turn(set: 'palm' | 'boom' | 'step', o: Parameters<Sound['play']>[1] = {}) { const i = (this.n[set] = (this.n[set] ?? 0) % 3 + 1); this.play(`${set}${i}` as Shot, o); }
  private strideAt = -9; private strideN = 0;
  /** A foot has landed: the step, then one motor carries the other leg over. It lasts just short of a step, so walk = low and slow, run = short and high. */
  stride(run: number, at = this.ctx.currentTime, wet = 0) {
    const since = at - this.strideAt, T = cl(since < 1 ? since : 0.56 - 0.22 * run, 0.26, 0.75); this.strideAt = at; this.turn('step', { g: 0.32 + 0.4 * run, at }); if (wet > 0) this.play('splash', { g: wet * (0.2 + 0.3 * run), r: 1.1 - 0.2 * run, at });
    if (run > 0.08 && since > 0.2) this.motor(T, run, at + 0.05);
  }
  /** One leg's motor, for a step of T s. */
  motor(T: number, run: number, at = this.ctx.currentTime) { this.play('servo', { g: 0.15 + 0.11 * run, r: cl(0.46 / (T * 0.8), 0.72, 1.6) * (this.strideN++ % 2 ? 0.94 : 1), at }); }
  mute(v: boolean) { this.out.gain.setTargetAtTime(v ? 0 : MIX.master, this.ctx.currentTime, 0.05); }
}
