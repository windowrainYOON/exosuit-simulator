import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { away, layers, LOOPS, SHOTS, Sound, type SoundState } from './sound';
const S = (o: Partial<SoundState> = {}): SoundState => ({ ratio: 1, speed: 0, paused: false, mode: 'hover', onGround: false, height: 100, built: 1, flaps: 0, charge: [0, 0], chest: 0, rocket: 0, beam: 0, slow: 1, rain: 0, ...o });
describe('sound', () => {
  it('has a file for everything, and a loop for every loop', () => {
    const loops = JSON.parse(readFileSync('public/sounds/loops.json', 'utf8'));
    for (const n of [...LOOPS, ...SHOTS]) expect(existsSync(`public/sounds/${n}.mp3`), n).toBe(true);
    for (const n of LOOPS) expect(loops[n][1] - loops[n][0]).toBeGreaterThan(2);
  });
  it('engines grow louder, higher and brighter with the thrust, and are silent in a free fall', () => {
    const a = layers(S(), 1).thrust, b = layers(S(), 4).thrust; expect(b.g).toBeGreaterThan(a.g * 1.5); expect(b.r).toBeGreaterThan(a.r); expect(b.f).toBeGreaterThan(a.f * 2);
    const f = layers(S({ mode: 'fall', speed: 50 }), 0); expect(f.thrust.g).toBe(0); expect(f.reactor.g).toBe(0); expect(f.rush.g).toBeGreaterThan(0.2);
  });
  it('the city: loud and clear in the street, dull from above, none over water, under the engines at full thrust', () => {
    const lo = layers(S({ mode: 'ground', height: 0 }), 0), hi = layers(S({ height: 400 }), 0);
    expect(lo.city.g).toBeGreaterThan(hi.city.g * 2); expect(lo.city.f).toBeGreaterThan(5000); expect(hi.city.f).toBeLessThan(600); expect(hi.traffic.g).toBe(0);
    expect(layers(S({ height: 0, built: 0 }), 0).traffic.g).toBe(0); expect(layers(S({ height: 5 }), 4).city.g).toBeLessThan(layers(S({ height: 5 }), 0).city.g * 0.6);
  });
  it('far away: later, softer, duller', () => { const a = away(10), b = away(400); expect(b.t).toBeGreaterThan(1); expect(b.g).toBeLessThan(a.g / 5); expect(b.f).toBeLessThan(a.f / 3); });
  it('one motor per step, between the footfalls: short and high at a run, long and low at a walk', () => {
    const q: [string, { r?: number; at?: number }][] = [], s = Object.create(Sound.prototype) as Sound; Object.assign(s, { strideAt: -9, strideN: 0, n: {}, play: (n: string, o: object) => q.push([n, o]) });
    for (let k = 0; k < 6; k++) s.stride(0.18, 10 + k * 0.52); const walk = q.filter((x) => x[0] === 'servo'); expect(walk.length).toBe(6);
    q.length = 0; for (let k = 0; k < 6; k++) s.stride(1, 20 + k * 0.31); const run = q.filter((x) => x[0] === 'servo');
    expect(run[3][1].r!).toBeGreaterThan(walk[3][1].r! * 1.3); // the same pair of legs
    for (const [set, T] of [[walk, 0.52], [run, 0.31]] as const) expect(0.05 + 0.46 / set[3][1].r!).toBeLessThan(T + 0.06);
  });
});
describe('rain', () => {
  it('is heard only when it rains; the drops on the armour get louder with speed, the street softer from high up', () => {
    const g = (o: Partial<SoundState>) => layers(S(o), 1); expect(g({}).rain.g + g({}).patter.g).toBe(0);
    expect(g({ rain: 1, speed: 60 }).patter.g).toBeGreaterThan(g({ rain: 1 }).patter.g * 1.8); expect(g({ rain: 1, height: 0 }).rain.g).toBeGreaterThan(g({ rain: 1, height: 400 }).rain.g * 1.5);
  });
});
