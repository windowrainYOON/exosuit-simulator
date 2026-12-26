// The training pictures against the physics: each mission is flown with exactly the poses its picture shows.
import { describe, expect, it } from 'vitest';
import { DT, cfg } from './config';
import { type Input, Suit, ZERO_INPUT } from './physics';
import { demoLength, detour, goalPose, handOk, keyPose, keysFor, type Look, poseAt, type Step, STEPS } from './onboarding';

const at = (id: string) => STEPS.find((s) => s.id === id)!;
const fly = (s: Suit, p: Partial<Input>, sec: number) => { for (let i = 0; i < sec / DT; i++) s.step({ ...ZERO_INPUT, ...p }); return s; };
const grounded = () => { const s = new Suit(); for (let i = 0; i < 1200 && s.mode !== 'ground'; i++) s.step({ ...ZERO_INPUT, lx: 0.5, rx: -0.5 }); return fly(s, {}, 0.5); };
const cruising = () => { const s = new Suit(); s.pos.y = 80; for (let i = 0; i < 600 && s.mode !== 'cruise'; i++) s.step({ ...ZERO_INPUT, ly: -1, ry: -1 }); return fly(s, {}, 1); };
const setup: Record<string, () => Suit> = { hover: () => { const s = new Suit(); s.pos.y = 20; return s; }, ground: grounded, cruise: cruising };
/** Plays the mission's demo in a loop until it is done; returns the seconds it took. */
function play(step: Step, map: (p: Input) => Partial<Input>, max = 60) {
  const s = setup[step.mode](), x = s.pos.x, z = s.pos.z, y = s.pos.y; let turn = 0, h = s.heading;
  const l: Look = { suit: s, floor: 0, lock: 0, locks: 0, kills: 0, launched: false, gone: 0, turned: 0, rise: 0, from: y - cfg.comHeight };
  for (let t = 0; t < max; t += DT) {
    s.step({ ...ZERO_INPUT, ...map(poseAt(step.demo, t)) });
    turn += Math.atan2(Math.sin(s.heading - h), Math.cos(s.heading - h)); h = s.heading;
    l.launched ||= s.launched; l.gone = Math.max(l.gone, Math.hypot(s.pos.x - x, s.pos.z - z)); l.turned = Math.max(l.turned, Math.abs(turn)); l.rise = Math.max(l.rise, s.pos.y - y);
    const [v, goal] = step.now(l);
    if (v >= goal) return { t, s, turn, l };
  }
  return { t: Infinity, s, turn, l };
}
const flown = STEPS.filter((s) => s.mode !== 'any');
/** Keyboard: the keys the picture lights, while it lights them. */
const asKeys = (p: Input) => { const c: Partial<Input> = {}; for (const k of Object.keys(p) as (keyof Input)[]) if (Math.abs(p[k]) > 0.05) c[k] = p[k]; return keyPose(c); };

describe('the pictures do what they say', () => {
  for (const s of flown) {
    it(`${s.id}: sticks`, () => expect(play(s, (p) => p).t).toBeLessThan(45));
    it(`${s.id}: keyboard`, () => expect(play(s, asKeys).t).toBeLessThan(60));
  }
  it('turns the way the words say: right (heading decreases), with a right bank in cruise', () => {
    expect(play(at('yaw'), (p) => p).turn).toBeLessThan(-3);
    expect(play(at('turn'), (p) => p).turn).toBeLessThan(-1.5);
    expect(fly(cruising(), goalPose(at('turn').demo), 1).bank).toBeGreaterThan(0.2);
    expect(fly(cruising(), { ly: -0.8 }, 1).heading).toBeGreaterThan(0.1); // the tip: left hand = left
  });
  it('forward goes forward, landing never cuts the thrust', () => {
    expect(play(at('fwd'), (p) => p).s.pos.z).toBeGreaterThan(14);
    const s = setup.hover(); let fell = false;
    for (let t = 0; t < 30 && s.mode !== 'ground'; t += DT) { s.step({ ...ZERO_INPUT, ...goalPose(at('land').demo) }); fell ||= s.mode === 'fall'; }
    expect(fell).toBe(false); expect(s.mode).toBe('ground');
  });
  it('climbing as shown is not a launch', () => expect(play(at('up'), (p) => p).l.launched).toBe(false));
});

describe('wrong mode: what to do first', () => {
  const lead = (step: Step, s: Suit, want: string, sec = 12) => {
    const g = detour(step, s.mode)!; expect(g).not.toBeNull();
    for (let t = 0; t < sec && s.mode !== want; t += DT) s.step({ ...ZERO_INPUT, ...poseAt(g.demo, t, undefined, g.snap) });
    return s.mode;
  };
  it('from the ground to a hover mission', () => expect(lead(at('up'), grounded(), 'hover')).toBe('hover'));
  it('from cruise to a hover mission: emergency stop', () => { expect(lead(at('land'), cruising(), 'hover')).toBe('hover'); });
  it('from hover to walking and to cruise', () => { expect(lead(at('walk'), setup.hover(), 'ground', 40)).toBe('ground'); expect(lead(at('speed'), setup.hover(), 'cruise', 20)).toBe('cruise'); });
  it('from free fall: relight', () => { const s = new Suit(); s.pos.y = 400; fly(s, { lx: 1, rx: -1 }, 1); expect(s.mode).toBe('fall'); fly(s, {}, 0.2); expect(lead(at('up'), s, 'hover', 3)).not.toBe('fall'); });
  it('nothing when the mode fits, or for targets', () => { expect(detour(at('up'), 'hover')).toBeNull(); expect(detour(at('hunt'), 'ground')).toBeNull(); expect(detour(at('land'), 'ground')).toBeNull(); });
});

describe('pictures and feedback', () => {
  it('keys: letters and Shift match input.ts', () => {
    expect(keysFor({ ly: -1, ry: -1 })).toEqual({ keys: ['S', 'K'], shift: true });
    expect(keysFor({ lx: -0.6, rx: 0.6 })).toEqual({ keys: ['A', 'L'], shift: false });
    expect(keysFor({ to: 1 }).keys).toEqual(['Space']);
  });
  it('a hand is right only in the shown direction', () => {
    const g = at('yaw');
    expect(handOk(g, { ...ZERO_INPUT, ly: -0.5 }, 'l')).toBe(true); expect(handOk(g, { ...ZERO_INPUT, ly: 0.5 }, 'l')).toBe(false);
    expect(handOk(at('turn'), ZERO_INPUT, 'l')).toBeNull();
    for (const s of flown) for (const side of ['l', 'r'] as const) expect(handOk(s, { ...ZERO_INPUT, ...keyPose(goalPose(s.demo)) }, side)).not.toBe(false); // keyboard strength counts too
  });
  it('poses loop without jumps', () => { for (const s of STEPS) for (let t = 0; t < demoLength(s.demo) * 2; t += 1 / 60) for (const k of ['lx', 'ly', 'rx', 'ry'] as const) expect(Math.abs(poseAt(s.demo, t + 1 / 60)[k] - poseAt(s.demo, t)[k])).toBeLessThan(0.13); });
});
