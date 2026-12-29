// Every mission's picture against the physics: flown with the poses it shows, by stick, keyboard and shaky thumbs.
import { describe, expect, it } from 'vitest';
import { cfg, DT } from './config';
import { demoLength, handOk, keyPose, keysFor, type Mission, MISSIONS, mission, phaseOf, poseAt, type Pose, resume, stage, Track } from './missions';
import { type Input, Suit, ZERO_INPUT } from './physics';
import { thumbs } from './thumbs';

const flown = MISSIONS.filter((m) => !m.shoot && !m.task);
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

describe('the missions can be flown', () => {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (x: number, m = 1) => Math.max(-m, Math.min(m, x));
  /** A plain pilot: turns to the next stage, keeps its height, does what the card asks. */
  const pilot = (s: Suit, m: Mission, k: Track): Pose => {
    const g = m.course![k.l.gate]; if (!g) return {}; if (g.kind === 'do') return s.mode === 'ground' && g.pose!.to ? { to: k.l.t % 1.2 < (m.id === 'relay' ? 0.8 : 0.15) ? 1 : 0 } : g.pose!;
    const dx = g.x - s.pos.x, dz = g.z - s.pos.z, d = Math.hypot(dx, dz), e = wrap(Math.atan2(dx, dz) - s.heading), v = Math.hypot(s.vel.x, s.vel.z);
    if (s.mode === 'ground') { const a = Math.atan2(dx, dz) - s.look; return { ly: Math.cos(a), lx: -Math.sin(a) }; }
    if (s.mode === 'hover') {
      const over = g.flat ? Math.sign(g.y - s.pos.y) * 4 : 0, up = cl((g.y + over - (g.kind === 'spot' ? 9 : 0) - s.pos.y) * 0.12 - s.vel.y * 0.1, 0.55), away = d > 1.5 ? cl(e * 1.4, 0.6) : 0, go = Math.abs(e) < 0.4 && d > (g.flat ? 0.8 : 0) ? cl(d * (g.kind === 'spot' ? 0.02 : 0.05) - (g.flat || g.kind === 'spot' ? v * 0.12 : 0) + 0.12, 0.6) : 0;
      const w = g.flat && d > 2 ? 0 : up; return { ly: cl(-go + away), ry: cl(-go - away), lx: -w, rx: w };
    }
    if (s.mode !== 'cruise') return {};
    const rise = Math.asin(cl(s.vel.y / Math.max(s.vel.length(), 1))), want = Math.atan2(g.y - s.pos.y, d), pull = cl((want - rise) * 2, 0.45), side = cl(wrap(Math.atan2(dx, dz) - Math.atan2(s.vel.x, s.vel.z)) * 2.4);
    const thr = s.vel.length() < 48 ? 0.6 : 0; return { ly: -pull, ry: -pull, lx: cl(side - thr), rx: cl(side + thr) };
  };
  for (const id of ['rings', 'sky', 'sprint', 'relay']) it(id, () => {
    const m = mission(id), s = new Suit(), k = new Track(s), at = m.start.at!; stage(s, m.start, at[0], at[1], at[2]); k.begin(m); let t = 0, log = '', since = 0, was = s.mode;
    for (; t < 240 && k.l.gate < m.course!.length; t += DT) { const g0 = k.l.gate; since = s.mode === was ? since + DT : 0; was = s.mode; s.step({ ...ZERO_INPUT, ...(s.mode === 'cruise' && since < 0.3 && t > 1 ? {} : pilot(s, m, k)) }); k.tick(); if (k.l.gate !== g0) log += ` ${k.l.gate}@${t.toFixed(0)}(${s.pos.toArray().map(Math.round)} v${s.vel.length().toFixed(0)})`; if (k.lost()) { log += ` lost ${s.mode} ${s.pos.toArray().map(Math.round)}`; break; } }
    if (process.env.LOG) console.log(id, log, k.l.missed, s.pos.toArray().map(Math.round), s.mode);
    expect([k.l.gate, k.l.missed <= 1, `${log} missed ${k.l.missed} at ${s.pos.toArray().map(Math.round)} ${s.mode}`]).toEqual([m.course!.length, true, expect.anything()]);
  });
  it('after a mishap a mission goes on from the last ring or spot, facing the next', () => {
    const m = mission('sky'), r = resume(m, 3); expect(r.gate).toBe(3); expect(r.start).toMatchObject({ mode: 'cruise', y: m.course![2].y }); expect(resume(m, 0)).toEqual({ start: m.start, gate: 0 });
    expect(resume(mission('relay'), 1)).toEqual({ start: mission('relay').start, gate: 0 }); expect(resume(mission('relay'), 8).start.mode).toBe('hover'); expect(resume(mission('sprint'), 2).start.mode).toBe('ground');
  });
});
