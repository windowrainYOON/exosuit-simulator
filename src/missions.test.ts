// Every mission's picture against the physics: flown with the poses it shows, by stick, keyboard and shaky thumbs.
import { describe, expect, it } from 'vitest';
import { cfg, DT } from './config';
import { CHAPTERS, demoLength, handOk, keyPose, keysFor, type Mission, MISSIONS, mission, phaseOf, poseAt, type Pose, stage, Track } from './missions';
import { type Input, Suit, ZERO_INPUT } from './physics';
import { thumbs } from './thumbs';

const flown = MISSIONS.filter((m) => !m.shoot && m.id !== 'hunt');
/** Plays the demo in a loop, starting again when the mission is lost, as the game does. Returns seconds and restarts. */
export function play(m: Mission, map: (p: Input) => Pose, max = 40, follow = false, onLost?: (s: Suit, k: Track) => void) {
  const s = new Suit(), k = new Track(s), roof = m.start.spot === 'roof';
  if (roof) s.obstacles = [{ x: 0, z: 0, hx: 15, hz: 15, h: 50 }];
  const go = () => { stage(s, m.start, 0, 0, 0, roof ? 50 : 0); k.l.floor = roof ? 50 : 0; k.begin(m); };
  go(); let u = 0, lost = 0, off = 0, last: Input = ZERO_INPUT;
  for (let t = 0; t < max; t += DT, u += DT) {
    // follow: a player who does what the card asks for now, instead of keeping time with the film
    const p = follow ? { ...ZERO_INPUT, ...(u < 0.3 ? {} : m.demo[phaseOf(m, k.l, last)][1]) } : poseAt(m.demo, u, undefined, m.snap);
    last = { ...ZERO_INPUT, ...map(p) };
    s.step(last); k.tick();
    const [v, goal] = m.now(k.l);
    if (v >= goal) return { t, lost, s, l: k.l };
    off = k.lost() ? off + DT : 0;
    if (off > 0.8) { onLost?.(s, k); lost++; go(); u = off = 0; }
  }
  return { t: Infinity, lost, s, l: k.l };
}
const same = (p: Input) => p;
/** "All the way" on a touch stick: the thumb slides past the rim and the value stays clamped at 1. */
const past = (p: Input): Pose => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, k.length === 2 && 'xy'.includes(k[1]) && Math.abs(v) > 0.93 ? Math.sign(v) * 1.35 : v]));
const asKeys = (p: Input) => { const c: Pose = {}; for (const k of Object.keys(p) as (keyof Input)[]) if (Math.abs(p[k]) > 0.05) c[k] = p[k]; return keyPose(c); };

describe('the pictures do what they say', () => {
  for (const m of flown) {
    it(`${m.id}: sticks`, () => { const r = play(m, same); expect(r.t).toBeLessThan(20); expect(r.lost).toBe(0); });
    it(`${m.id}: keyboard`, () => expect(play(m, asKeys, 40, !!m.phase).t).toBeLessThan(30));
    if (m.phase) it(`${m.id}: following the card`, () => expect(play(m, same, 40, true).t).toBeLessThan(20));
  }
});

describe('shaky thumbs get there too', () => {
  const N = 24;
  for (const m of flown) it(`${m.id}: ${N} players`, () => {
    let ok = 0, again = 0;
    for (let i = 1; i <= N; i++) { const h = thumbs(i), r = play(m, (p) => h(past(p)), 30, !!m.phase); if (r.t < 30) ok++; again += r.lost; }
    expect([ok >= N - 1, again <= N / 2, `${ok}/${N}, restarts ${again}`]).toEqual([true, true, expect.anything()]);
  });
});
