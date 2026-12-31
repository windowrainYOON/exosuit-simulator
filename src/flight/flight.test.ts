// Sign table: one row per stick direction. These gate the deploy.
import { stage } from '../missions';
import { describe, expect, it } from 'vitest';
import { Euler, Vector3 } from 'three';
import { cfg, DT } from './config';
import { agility, armThrottle, type Input, shape, Suit, WATER_FLOOR, ZERO_INPUT } from './index';

const run = (s: Suit, inp: Partial<Input>, sec: number) => {
  for (let i = 0; i < sec / DT; i++) s.step({ ...ZERO_INPUT, ...inp });
  return s;
};
const euler = (s: Suit) => new Euler().setFromQuaternion(s.q, 'YXZ');
const fwd = (s: Suit) => new Vector3(0, 0, 1).applyQuaternion(s.q);

describe('stick curve', () => {
  it('hits trim and max angles, odd and monotonic', () => {
    expect(shape(0)).toBe(0);
    expect(shape(0.45)).toBeCloseTo(18);
    expect(shape(1)).toBeCloseTo(82);
    expect(shape(-1)).toBeCloseTo(-82);
    for (let a = 0; a < 1; a += 0.05) expect(shape(a + 0.05)).toBeGreaterThan(shape(a));
  });
});

describe('hover sign table', () => {
  it('right stick right: exhaust -X, reaction +X, lean left (rotation.z < 0), drift left', () => {
    const s = run(new Suit(), { rx: 0.3 }, 0.5);
    expect(s.JR.x).toBeLessThan(0);
    expect(s.FR.x).toBeGreaterThan(0);
    expect(s.up().x).toBeGreaterThan(0);
    expect(euler(s).z).toBeLessThan(0);
    run(s, { rx: 0.3 }, 1);
    expect(s.vel.x).toBeGreaterThan(0);
  });

  it('left stick left: exhaust +X, reaction -X, lean right (rotation.z > 0), drift right', () => {
    const s = run(new Suit(), { lx: -0.3 }, 0.5);
    expect(s.JL.x).toBeGreaterThan(0);
    expect(s.FL.x).toBeLessThan(0);
    expect(s.up().x).toBeLessThan(0);
    expect(euler(s).z).toBeGreaterThan(0);
    run(s, { lx: -0.3 }, 1);
    expect(s.vel.x).toBeLessThan(0);
  });

  it('both sticks down: exhaust -Z, reaction +Z, pitch > 0, accelerate forward', () => {
    const s = run(new Suit(), { ly: -0.3, ry: -0.3 }, 0.5);
    expect(s.JL.z).toBeLessThan(0);
    expect(s.JR.z).toBeLessThan(0);
    expect(s.FL.z + s.FR.z).toBeGreaterThan(0);
    expect(euler(s).x).toBeGreaterThan(0);
    run(s, { ly: -0.3, ry: -0.3 }, 1);
    expect(s.vel.z).toBeGreaterThan(0);
  });

  it('left down + right up: yaw right (forward turns toward -X)', () => {
    const s = run(new Suit(), { ly: -0.5, ry: 0.5 }, 1);
    expect(s.heading).toBeLessThan(0);
    expect(fwd(s).x).toBeLessThan(0);
  });

  it('backward lean is 30% weaker than forward', () => {
    const f = run(new Suit(), { ly: -0.3, ry: -0.3 }, 2);
    const b = run(new Suit(), { ly: 0.3, ry: 0.3 }, 2);
    expect(Math.abs(euler(b).x)).toBeLessThan(Math.abs(euler(f).x));
  });
});

describe('hover assists', () => {
  it('holds altitude at neutral', () => {
    const s = run(new Suit(), {}, 3);
    expect(Math.abs(s.pos.y - 10)).toBeLessThan(0.1);
  });

  it('arms spread out climb, pulled in descend, and holding keeps accelerating', () => {
    const up = run(new Suit(), { lx: -1, rx: 1 }, 1);
    const v1 = up.vel.y;
    expect(v1).toBeGreaterThan(2);
    expect(run(up, { lx: -1, rx: 1 }, 2).vel.y).toBeGreaterThan(v1 + 3); // the kick starts it fast, the ramp keeps going to vsMax
    const dn = new Suit();
    dn.pos.y = 300;
    expect(run(dn, { lx: 0.7, rx: -0.7 }, 2).vel.y).toBeLessThan(-5); // a descent, not free fall
  });

  it('climb kicks off hard, harder with more throw; descent has no kick', () => {
    const vAfter = (inp: Partial<Input>) => run(new Suit(), inp, 0.3).vel.y;
    expect(vAfter({ lx: -1, rx: 1 })).toBeGreaterThan(5); // push off: > 5 m/s in 0.3 s
    expect(vAfter({ lx: -1, rx: 1 })).toBeGreaterThan(vAfter({ lx: -0.5, rx: 0.5 }) + 1);
    const dn = new Suit(); dn.pos.y = 300;
    expect(run(dn, { lx: 0.7, rx: -0.7 }, 0.3).vel.y).toBeGreaterThan(-2);
  });
  it('hover: arms held out past launchStick for launchTime spring the suit up like a ground launch', () => {
    const s = new Suit(); s.pos.y = 30;
    run(s, { lx: -1, rx: 1 }, cfg.launchTime * 0.9);
    expect(s.vel.y).toBeLessThan(cfg.launchSpeed * 0.5); // still charging: normal climb
    run(s, { lx: -1, rx: 1 }, cfg.launchTime * 0.15);
    expect(s.vel.y).toBeGreaterThan(cfg.launchSpeed * 0.8);
  });

  it('climb release stops fast and hovers', () => {
    const s = run(new Suit(), { lx: -0.6, rx: 0.6 }, 3); // under launchStick: plain climb, no launch;
    expect(s.vel.y).toBeGreaterThan(8);
    run(s, {}, 1.5);
    expect(Math.abs(s.vel.y)).toBeLessThan(0.5);
  });

  it('hover assist: steering holds a lower drift speed than with assist off', () => {
    const v = (assist: number) => {
      const old = cfg.hoverAssist;
      cfg.hoverAssist = assist;
      const s = run(new Suit(), { rx: 0.4 }, 6);
      cfg.hoverAssist = old;
      return s.vel.length();
    };
    expect(v(0.3)).toBeLessThan(v(0) * 0.9);
  });

  it('release: returns upright and brakes', () => {
    const s = run(new Suit(), { ly: -0.4, ry: -0.4 }, 2);
    const v0 = s.vel.length();
    run(s, {}, 5);
    expect(s.up().y).toBeGreaterThan(0.99);
    expect(s.vel.length()).toBeLessThan(v0 * 0.3);
  });
});

describe('cruise', () => {
  const TUCK = { lx: -1, rx: 1 }; // arms spread out = accelerate
  const IN = { lx: 1, rx: -1 }; // both sticks pulled inward (with y apart = barrel roll)
  const cruising = () => {
    const s = new Suit();
    s.pos.y = 200;
    run(s, { ly: -1, ry: -1 }, 1.5); // hover lean -> cruise
    return run(s, TUCK, 3); // sticks y back to neutral releases the pitch latch
  };

  it('full forward lean enters cruise; tuck accelerates', () => {
    const s = cruising();
    expect(s.mode).toBe('cruise');
    expect(s.pitchLatch).toBe(false);
    expect(s.vel.length()).toBeGreaterThan(40);
  });

  it('pitch latch: sticks still held down at entry do not pitch up', () => {
    const s = new Suit();
    s.pos.y = 200;
    run(s, { ly: -1, ry: -1 }, 2);
    expect(s.mode).toBe('cruise');
    expect(s.pitchLatch).toBe(true);
    expect(s.vel.y).toBeLessThan(3);
  });

  it('both hands down = nose up (climb), body moves opposite to input', () => {
    const s = run(cruising(), { ...TUCK, ly: -0.6, ry: -0.6 }, 2);
    expect(s.vel.y).toBeGreaterThan(5);
  });

  it('both hands up slowly = nose down (dive), no emergency stop', () => {
    const s = cruising();
    for (let i = 0; i <= 60; i++) s.step({ ...ZERO_INPUT, ...TUCK, ly: i / 120, ry: i / 120 }); // 0 -> 0.5 over 1 s
    run(s, { ...TUCK, ly: 0.5, ry: 0.5 }, 1);
    expect(s.mode).toBe('cruise');
    expect(s.vel.y).toBeLessThan(-5);
  });

  it('hands snapped up fast = emergency stop to hover', () => {
    const s = run(cruising(), { ly: 1, ry: 1 }, 0.05);
    expect(s.mode).toBe('hover');
  });

  it('fast hard nose-down (0.9) does not stop; only near-full both hands do', () => {
    expect(run(cruising(), { ...TUCK, ly: 0.9, ry: 0.9 }, 0.05).mode).toBe('cruise');
  });

  it('one hand snapped up does not stop', () => {
    const s = run(cruising(), { ...TUCK, ry: 1 }, 0.05);
    expect(s.mode).toBe('cruise');
  });

  it('arm throttle: opposite x only; one-hand x is pure roll', () => {
    expect(armThrottle(-1, 1)).toBe(1); // out = accelerate
    expect(armThrottle(0.5, -0.8)).toBe(-0.5); // in = brake
    expect(armThrottle(0, 1)).toBe(0);
    expect(armThrottle(0.5, 0.5)).toBe(0);
  });

  it('released arms slow to idle cruise (~25 m/s); arms in brake harder', () => {
    const rel = run(cruising(), {}, 20);
    expect(rel.mode).toBe('cruise');
    expect(rel.vel.length()).toBeGreaterThan(18);
    expect(rel.vel.length()).toBeLessThan(32);
    const spread = run(cruising(), { lx: 0.7, rx: -0.7 }, 3); // airbrake, not the thrust cut
    expect(spread.vel.length()).toBeLessThan(run(cruising(), {}, 3).vel.length());
  });

  const roll = (s: Suit) => { // + = right wing down
    const fwd = s.vel.clone().normalize(), left = new Vector3().crossVectors(new Vector3(0, 1, 0), fwd).normalize();
    const b = new Vector3(0, 0, -1).applyQuaternion(s.q);
    return Math.atan2(-b.dot(left), b.y);
  };

  it('barrel roll reversed: y apart (left up, right down) + both pulled in rolls right; pulled further in rolls faster', () => {
    const small = run(cruising(), { lx: 0.65, rx: -0.65, ly: 0.9, ry: -0.9 }, 0.1); // just past rollInStick
    const big = run(cruising(), { ...IN, ly: 1, ry: -1 }, 0.1);
    expect(small.rollArmed && big.rollArmed).toBe(true);
    expect(big.mode).toBe('cruise'); // the inward pull of a roll is no thrust cut
    expect(roll(small)).toBeGreaterThan(0);
    expect(roll(big)).toBeGreaterThan(roll(small) * 1.3);
  });

  it('full differential roll rate stays near cfg.rollRateMax (no agility boost)', () => {
    const s = run(cruising(), { ...IN, ly: -1, ry: 1 }, 0.25);
    expect(Math.abs(s.rollAcc)).toBeLessThanOrEqual(cfg.rollRateMax * 0.25 + 1e-9);
  });

  it('held differential rolls past inverted; sticks back to neutral recovers level', () => {
    const s = cruising();
    let inverted = false;
    for (let i = 0; i < 60; i++) {
      s.step({ ...ZERO_INPUT, ...IN, ly: -1, ry: 1 }); // barrel roll gesture, full rate
      if (new Vector3(0, 0, -1).applyQuaternion(s.q).y < 0) inverted = true;
    }
    expect(inverted).toBe(true);
    run(s, ZERO_INPUT, 1.5);
    expect(Math.abs(roll(s))).toBeLessThan(0.1);
  });

  it('reports G load: ~1 in level cruise, higher in a pull', () => {
    const s = run(cruising(), TUCK, 1);
    expect(s.gLoad).toBeGreaterThan(0.5);
    expect(run(s, { ...TUCK, ly: -1, ry: -1 }, 0.3).gLoad).toBeGreaterThan(5);
  });

  it('right stick right alone turns left without banking (reaction only)', () => {
    const s = run(cruising(), { rx: 1 }, 1);
    expect(Math.abs(s.bank)).toBeLessThan(2 * Math.PI / 180);
    expect(s.vel.x).toBeGreaterThan(0);
  });
  it('a thumb swinging off to the side never throws the roll over to the other side', () => {
    let was = 90; for (let a = 0; a <= 80; a += 5) for (const k of [1, -1]) { const s = run(cruising(), { rx: k * Math.sin(a * Math.PI / 180), ry: -Math.cos(a * Math.PI / 180) }, 1.5), b = s.bank * 180 / Math.PI; expect(b).toBeGreaterThan(-0.5); expect(b).toBeLessThan(was + 0.5); if (k < 0) was = b; }
  });

  it('full roll reaches 70 deg bank in about half a second', () => {
    const s = run(cruising(), { ly: 1, ry: -1 }, 0.55); // the hands all the way round
    const back = new Vector3(0, 0, -1).applyQuaternion(s.q); // lift axis tilts toward the turn
    expect(Math.acos(back.y) * 180 / Math.PI).toBeGreaterThan(70);
  });

  it('roll + pull turns far tighter than roll alone at high speed', () => {
    const turn = (pull: number) => {
      const s = run(cruising(), TUCK, 3); // ~80 m/s
      const h0 = Math.atan2(s.vel.x, s.vel.z);
      run(s, { ly: -0.9, ry: 0.9 }, 0.5); run(s, pull ? { ly: -1, ry: -1 } : { ly: -0.5, ry: 0.5 }, 2); // roll left, then pull or go on turning
      return Math.abs(Math.atan2(s.vel.x, s.vel.z) - h0);
    };
    const rollOnly = turn(0), rollPull = turn(1);
    expect(rollPull).toBeGreaterThan(rollOnly * 1.3);
    expect(rollPull).toBeGreaterThan(60 * Math.PI / 180); // > 60 deg in 2 s at speed
  });

  it('holds altitude roughly at neutral', () => {
    const s = cruising();
    const y0 = s.pos.y;
    run(s, TUCK, 5);
    expect(s.mode).toBe('cruise');
    expect(Math.abs(s.pos.y - y0)).toBeLessThan(30);
  });
});

describe('agility', () => {
  it('1 inside trim, cfg.agility at full stick', () => {
    expect(agility(ZERO_INPUT)).toBe(1);
    expect(agility({ ...ZERO_INPUT, rx: 0.4 })).toBe(1);
    expect(agility({ ...ZERO_INPUT, ly: -1 })).toBeCloseTo(cfg.agility);
  });

  it('hover: full stick reaches a big lean faster than with agility off', () => {
    const t = (ag: number) => {
      const old = cfg.hoverAgility;
      cfg.hoverAgility = ag;
      const s = new Suit();
      let i = 0;
      while (s.up().x < Math.sin(40 * Math.PI / 180) && i < 600) s.step({ ...ZERO_INPUT, rx: 1 }), i++;
      cfg.hoverAgility = old;
      return i;
    };
    expect(t(2)).toBeLessThan(t(1));
  });
});

describe('walls (user, 2026-12-31: never back to the start, never through to the far side)', () => {
  it('thrown about among buildings, no step moves the suit further than it flies', () => {
    let sd = 7; const R = () => ((sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let k = 0; k < 500; k++) {
      const s = new Suit(), a = R() * 6.28, m = (['cruise', 'cruise', 'hover'] as const)[k % 3]; stage(s, { mode: m, y: 5 + R() * 60, v: 30 + R() * 90 }, Math.sin(a) * -130, Math.cos(a) * -130, a);
      for (let i = 0; i < 9; i++) s.obstacles.push({ x: ((i % 3) - 1) * 45 + (R() - 0.5) * 20, z: (Math.floor(i / 3) - 1) * 45 + (R() - 0.5) * 20, hx: 8 + R() * 18, hz: 8 + R() * 18, h: 8 + R() * 60 });
      let inp: Input = ZERO_INPUT; const p = new Vector3();
      for (let n = 0; n < 700; n++) { if (n % 25 === 0 && n) inp = { ...ZERO_INPUT, lx: R() * 2 - 1, ly: R() * 2 - 1, rx: R() * 2 - 1, ry: R() * 2 - 1 }; p.copy(s.pos); const v = s.vel.length(); s.step(inp); if (p.distanceTo(s.pos) > v / 60 + 1.9) throw new Error(`${k} ${n} ${p.toArray()} > ${s.pos.toArray()} v ${v}`); }
    }
  }, 60000);
  it('put inside a building it comes out through the roof, smoothly', () => {
    const s = new Suit(); stage(s, { mode: 'hover', y: 10 }, 0, 0, 0); s.obstacles = [{ x: 3, z: 0, hx: 20, hz: 20, h: 30 }]; let far = 0; for (let n = 0; n < 200; n++) { const p = s.pos.clone(); s.step(ZERO_INPUT); far = Math.max(far, p.distanceTo(s.pos)); } expect(far).toBeLessThan(1.6); expect(s.pos.y).toBeGreaterThan(30);
  });
});
describe('cruise answers the hands (user rules)', () => {
  const D = Math.PI / 180, at = (v = 50) => { const s = new Suit(); s.mode = 'cruise'; s.pos.y = 600; s.vel.set(0, 0, v); s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2); return s; };
  const go = (s: Suit, f: (t: number) => Partial<Input>, T: number) => { for (let i = 0; i * DT < T; i++) s.step({ ...ZERO_INPUT, ...f(i * DT) }); return s; };
  const angle = (s: Suit) => Math.asin(s.vel.y / s.vel.length()) / D, turned = (s: Suit) => Math.atan2(s.vel.x, s.vel.z) / D;
  it('hands on: the climb never comes back towards level by itself, however lightly they rest or whatever else they do', () => {
    for (const rest of [{ ly: -0.07, ry: -0.07 }, { ly: -0.06 }, { lx: -0.9, rx: 0.9 }, { lx: -0.9, rx: 0.9, ly: 0.1, ry: 0.05 }, { ry: -0.4 }]) for (const pull of [0.35, 0.6]) {
      const s = go(at(), () => ({ ly: -pull, ry: -pull }), 0.8), a = angle(s); expect(a).toBeGreaterThan(4); go(s, () => rest, 4); expect(angle(s), JSON.stringify(rest)).toBeGreaterThan(a - 1);
    }
  });
  it('hands off: a climb or a dive over 10 deg goes on at its angle, a climb without stalling; near level it levels off', () => {
    const s = go(at(), () => ({ ly: -0.5, ry: -0.5 }), 1.5), a = angle(s); go(s, () => ({}), 15); expect(Math.abs(angle(s) - a)).toBeLessThan(2); expect(s.mode).toBe('cruise'); expect(s.vel.length()).toBeGreaterThan(24);
    const n = go(at(), () => ({ ly: -0.35, ry: -0.35 }), 0.6); expect(angle(n)).toBeGreaterThan(2); expect(Math.abs(angle(go(n, () => ({}), 2.5)))).toBeLessThan(1);
    const d = at(); d.pos.y = 900; go(d, () => ({ ly: 0.5, ry: 0.5 }), 1.5); const b = angle(d); expect(b).toBeLessThan(-15); go(d, () => ({}), 5); expect(Math.abs(angle(d) - b)).toBeLessThan(2);
    const m = go(at(), () => ({ ly: 0.35, ry: 0.35 }), 0.6); expect(angle(m)).toBeLessThan(-2); expect(Math.abs(angle(go(m, () => ({}), 2.5)))).toBeLessThan(1);
  });
  it('a dive nobody flies any more never ends in the ground', () => {
    for (const v of [40, 70, 95]) for (const push of [0.8, 1.5, 3, 5]) { const s = at(v); s.pos.y = 700; go(s, () => ({ ly: 0.7, ry: 0.7 }), push); let low = 1e9, crash = false; go(s, () => { low = Math.min(low, s.pos.y); crash ||= s.crashed || s.hardLanded; return {}; }, 90); expect(crash, `${v} ${push}`).toBe(false); expect(low).toBeGreaterThan(1.5); expect(s.mode).toBe('cruise'); expect(Math.abs(angle(s))).toBeLessThan(2); }
  });
  it('touch: the body is with the thumbs within a fifth of a second; hands apart and pulled in never make a barrel roll; a pad keeps both as they were', () => {
    const t = (thumbs: boolean, p: Record<string, number>, sec: number) => { const s = at(60); s.thumbs = thumbs; go(s, () => ({ lx: -0.06, rx: 0.06 }), 1); go(s, () => p, sec); return s; }, tip = (s: Suit) => Math.asin(new Vector3(1, 0, 0).applyQuaternion(s.q).y) / D;
    expect(tip(t(true, { ly: 0.6, ry: -0.6 }, 0.2))).toBeGreaterThan(38); expect(tip(t(false, { ly: 0.6, ry: -0.6 }, 0.2))).toBeLessThan(30);
    const all = { ly: 1, ry: -1, lx: 1, rx: -1 }; for (const T of [0.3, 0.6, 1, 2]) { const s = t(true, all, T); expect(s.rollArmed).toBe(false); expect(Math.abs(s.bank / D)).toBeLessThan(90.5); } expect(t(false, all, 0.3).rollArmed).toBe(true);
    const s = at(60); s.thumbs = true; go(s, () => ({ ly: 0.9, ry: -0.9 }), 1); go(s, (u) => ({ ly: Math.max(-1, 0.9 - u * 14), ry: -1 }), 1); expect(s.bank / D).toBeGreaterThan(40); // into the tight turn: the bank stays
  });
  it('the bank is where the hands hold the wheel; it stays while both pull or spread together and levels with both off', () => {
    const s = go(at(), () => ({ ly: 0.6, ry: -0.6 }), 0.7), b = s.bank; expect(b).toBeGreaterThan(48 * D);
    for (const p of [{ lx: -0.8, rx: 0.8 }, { ly: -0.6, ry: -0.6 }, { ly: -0.7, ry: -0.6 }]) { go(s, () => p, 1); expect(s.bank).toBeGreaterThan(b - 0.02); }
    go(s, () => ({ ry: -0.4 }), 1); expect(s.bank / D).toBeGreaterThan(12); expect(s.bank / D).toBeLessThan(20); go(s, () => ({}), 1); expect(Math.abs(s.bank)).toBeLessThan(2 * D);
  });
  it('handles: the bank grows with the gap in a straight line, the same at every speed, and swings over no faster than a body rolls', () => {
    for (const v of [30, 60, 90]) for (const k of [1, -1]) for (const d of [0.2, 0.4, 0.6, 0.8, 1]) { const s = go(at(v), () => ({ ly: k * d, ry: -k * d }), 1.5); expect(Math.abs((k * s.bank) / D - 90 * d), `${v} ${d}`).toBeLessThan(5); }
    const s = at(60); let b = 0, most = 0; go(s, (t) => { most = Math.max(most, Math.abs(s.bank - b)); b = s.bank; const k = t % 1 < 0.5 ? 1 : -1; return { ly: k, ry: -k }; }, 4); expect(most / DT / D).toBeLessThan(265);
  });
  it('hands apart when a vertical climb begins are never taken for the middle of the wheel', () => {
    const s = new Suit(); s.pos.y = 40; go(s, () => ({ lx: -1, rx: 1, ly: 0.7, ry: -0.7 }), 3); go(s, () => ({ lx: -0.2, rx: 0.2 }), 1); go(s, () => ({ ly: 0.6, ry: 0.6 }), 3); expect(s.mode).toBe('cruise'); expect(Math.abs(s.bank)).toBeLessThan(2 * D); expect(s.vClimb).toBe(false);
  });
  it('two hands meant together but landing and lifting a moment apart do not turn the suit', () => {
    for (const late of [0.03, 0.08, 0.15]) for (const k of [1, -1]) {
      const side = (t: number, o: number) => (t < o || t > 1.5 + o ? 0 : Math.min(1, (t - o) / 0.08)), l = k > 0 ? 0 : late, r = late - l;
      const s = go(at(), (t) => ({ lx: -0.95 * side(t, l), rx: 0.95 * side(t, r) }), 2.5); expect(Math.abs(turned(s))).toBeLessThan(4); expect(Math.abs(angle(s))).toBeLessThan(1);
      const c = go(at(), (t) => ({ ly: -0.6 * side(t, l), ry: -0.6 * side(t, r) }), 2.5); expect(Math.abs(turned(c))).toBeLessThan(4); expect(Math.abs(c.bank)).toBeLessThan(2 * D);
    }
  });
  it('one hand turns without climbing, a small throw a little, a big one a lot', () => {
    const rate = (k: number) => { const s = go(at(55), () => ({ ry: -k }), 1.5), a = turned(s); expect(Math.abs(angle(s))).toBeLessThan(2); return (a - turned(go(s, () => ({ ry: -k }), 0.5))) / 0.5; };
    const [a, b, c] = [0.2, 0.5, 0.9].map(rate); expect(a).toBeGreaterThan(1); expect(a).toBeLessThan(7); expect(b).toBeGreaterThan(a * 2.5); expect(c).toBeGreaterThan(b * 1.8);
  });
});

describe('feel fixes', () => {
  const cruiseAt = (V: number) => {
    const s = new Suit();
    s.mode = 'cruise'; s.pos.y = 500; s.vel.set(0, 0, V);
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    return s;
  };
  const tiltDeg = (s: Suit) => Math.acos(Math.min(1, s.up().y)) * 180 / Math.PI;

  it('half throw on both thumbs is half command, not full', () => {
    expect(tiltDeg(run(new Suit(), { ly: -0.5, ry: -0.5 }, 2))).toBeLessThan(30);
  });
  it('hover sideways lean is capped', () => {
    expect(tiltDeg(run(new Suit(), { rx: 1 }, 3))).toBeLessThan(cfg.hoverSideMaxDeg + 3);
  });
  it('lift adds no speed: roll + pull at 20 m/s does not accelerate', () => {
    expect(run(cruiseAt(20), { rx: 1, ly: -1, ry: -1 }, 2).vel.length()).toBeLessThan(26);
  });
  it('emergency stop and airbrake stay under the decel cap', () => {
    for (const [s, inp] of [[cruiseAt(90), { ly: 1, ry: 1 }], [cruiseAt(90), { lx: 0.7, rx: -0.7 }]] as const) {
      let v0 = s.vel.length(), peak = 0;
      const brake = 'ly' in inp; // emergency stop is a snap: one frame up, then released
      for (let i = 0; i < 120; i++) { s.step(brake && i > 0 ? ZERO_INPUT : { ...ZERO_INPUT, ...inp }); const v = s.vel.length(); peak = Math.max(peak, (v0 - v) / DT); v0 = v; }
      expect(peak / cfg.g).toBeLessThan(brake ? cfg.stopMaxG : cfg.maxDecelG + 1.5);
    }
  });
  it('emergency stop takes a distance: more at speed, never over 9 g felt, height kept', () => {
    const stop = (V: number) => { const s = cruiseAt(V), y0 = s.pos.y, z0 = s.pos.clone(); let g = 0, n = 0; s.ask = 'stop'; do { s.step(ZERO_INPUT); g = Math.max(g, s.gLoad); } while (s.stopping && ++n < 900); return { d: s.pos.distanceTo(z0), g, v: s.vel.length(), dy: Math.abs(s.pos.y - y0) }; };
    const a = stop(40), b = stop(90), c = stop(250);
    for (const r of [a, b, c]) { expect(r.g).toBeLessThan(cfg.stopMaxG + 0.05); expect(r.v).toBeLessThan(1); expect(r.dy).toBeLessThan(2); }
    expect(b.g).toBeGreaterThan(8); expect(a.d).toBeLessThan(b.d); expect(b.d).toBeLessThan(80); expect(c.d).toBeGreaterThan(300);
  });
  it('the brake held for two seconds high up goes over into hover at any speed, keeps its height and stops; a shorter one does not', () => {
    for (const V of [90, 50, 30]) {
      const s = cruiseAt(V), y0 = s.pos.y; run(s, { lx: 0.7, rx: -0.7 }, 1.9); expect(s.mode).toBe('cruise'); run(s, { lx: 0.7, rx: -0.7 }, 0.2); expect(s.mode).toBe('hover');
      run(s, { lx: 0.7, rx: -0.7 }, 4); expect(s.mode).toBe('hover'); expect(s.vel.length()).toBeLessThan(1); expect(Math.abs(s.pos.y - y0)).toBeLessThan(2);
      const t = cruiseAt(V); for (let k = 0; k < 4; k++) { run(t, { lx: 0.7, rx: -0.7 }, 1.5); run(t, { lx: -0.7, rx: 0.7 }, 0.8); } expect(t.mode).toBe('cruise');
    }
  });
  it('a loop, a turn and a barrel roll with the thumbs swinging inward are no brake', () => {
    for (const h of [{ ly: -1, ry: -1, lx: 0.4, rx: -0.4 }, { ly: 1, ry: -1, lx: 0.8, rx: -0.8 }, { ry: -0.85, lx: 0.2, rx: -0.3 }]) { const s = cruiseAt(70); for (let k = 0; k < 240; k++) { s.step({ ...ZERO_INPUT, ...h }); expect(s.mode).toBe('cruise'); } }
  });
  describe('lands by itself', () => {
    const low = (h: number, v = 40) => { const s = cruiseAt(v); s.pos.y = h; return s; };
    const slow = { lx: 0.7, rx: -0.7 };
    const until = (s: Suit, inp: Partial<Input>, f: () => boolean, t = 15) => { for (let i = 0; i < t / DT && !f(); i++) s.step({ ...ZERO_INPUT, ...inp }); return s; };
    it('slowing on past 70 km/h under 10 m: down in 3 s, hits the ground running, stands, with the arms still pulled in', () => {
      const s = low(11); let soft = false, hard = false; until(s, slow, () => s.autoLand); expect(s.autoLand).toBe(true); expect(s.vel.length()).toBeGreaterThan(25);
      until(s, slow, () => ((soft ||= s.softLanded), (hard ||= s.hardLanded), s.mode === 'ground')); expect([soft, hard]).toEqual([true, false]);
      const p = s.pos.clone(); expect(s.vel.length()).toBeGreaterThan(9); run(s, slow, 0.1); expect(s.running).toBe(true); until(s, slow, () => !s.rolling); expect(s.vel.length()).toBeLessThan(0.2);
      expect(s.pos.distanceTo(p)).toBeGreaterThan(7); expect(s.pos.distanceTo(p)).toBeLessThan(16);
    });
    it('not when higher, not when only flying level, not over water', () => {
      const a = low(25); until(a, slow, () => a.autoLand, 9); expect(a.autoLand).toBe(false);
      const b = low(9, 25); until(b, {}, () => b.autoLand, 10); expect(b.autoLand).toBe(false);
      const c = low(9); c.water = true; until(c, slow, () => c.autoLand, 9); expect(c.autoLand).toBe(false);
    });
    it('arms spread calls it off', () => {
      const s = low(11); until(s, slow, () => s.autoLand); run(s, {}, 0.3); run(s, { lx: -0.9, rx: 0.9 }, 0.3); expect(s.autoLand).toBe(false); expect(s.onGround).toBe(false);
    });
    it('comes down on a roof', () => {
      const s = low(29); s.obstacles = [{ x: s.pos.x, z: s.pos.z, hx: 400, hz: 400, h: 20 } as never]; until(s, slow, () => s.mode === 'ground'); expect(s.mode).toBe('ground'); expect(s.pos.y - cfg.comHeight).toBeCloseTo(20, 1);
    });
  });
  it('full bank alone holds altitude', () => {
    const s = run(cruiseAt(70), {}, 0.5), y0 = s.pos.y;
    expect(Math.abs(run(s, { rx: 1 }, 2).pos.y - y0)).toBeLessThan(5); // was ~18 m
  });
  it('full pull pulls less g at low speed', () => {
    const peak = (V: number) => { const s = cruiseAt(V); let g = 0; for (let i = 0; i < 60; i++) { s.step({ ...ZERO_INPUT, ly: -1, ry: -1 }); g = Math.max(g, s.gLoad); } return g; };
    expect(peak(20)).toBeLessThan(5);
    expect(peak(80)).toBeGreaterThan(7.5);
    expect(peak(80)).toBeLessThan(8.6); // turn g capped near 8
  });
  it('roll, then release the roll and pull: bank holds, level turn', () => {
    const s = cruiseAt(70); s.pos.y = 300;
    const rate = cfg.rollRateMax; cfg.rollRateMax = 5.5; // this checks the bank hold, not the roll rate
    run(s, { lx: 1, rx: -1, ly: 1, ry: -1 }, 0.28); // barrel roll right (reversed in cruise), about 60 deg
    cfg.rollRateMax = rate;
    const h0 = s.heading;
    run(s, { ly: -1, ry: -1 }, 1.5);
    expect(Math.abs(s.bank)).toBeGreaterThan(60 * Math.PI / 180);
    expect(h0 - s.heading).toBeGreaterThan(Math.PI / 2); // > 90 deg right turn
    expect(Math.abs(s.vel.y / s.vel.length())).toBeLessThan(Math.sin(10 * Math.PI / 180)); // altitude about held
    run(s, ZERO_INPUT, 1.5);
    expect(Math.abs(s.bank)).toBeLessThan(0.05); // all released: back to level
  });
  it('cruise: hands turned right bank right, then pulling (sticks down) turns right; pitch sign unchanged', () => {
    const s = cruiseAt(70); s.pos.y = 400;
    run(s, { ly: 0.9, ry: -0.9 }, 0.5);
    const h0 = s.heading, y0 = s.pos.y;
    run(s, { ly: -0.7, ry: -0.7 }, 1);
    expect(h0 - s.heading).toBeGreaterThan(Math.PI / 3); // > 60 deg right
    expect(s.pos.y - y0).toBeGreaterThan(-5); // level turn, no dive
  });
  it('differential y alone banks like a steering wheel (left up + right down = right), in proportion, never a barrel roll', () => {
    const s = cruiseAt(70); s.pos.y = 400;
    for (let k = 1; k <= 60; k++) s.step({ ...ZERO_INPUT, ly: k / 60, ry: -k / 60 }); // 1 s ramp to full
    run(s, { ly: 1, ry: -1 }, 1);
    expect(s.rollArmed).toBe(false);
    expect(s.bank).toBeGreaterThan(80 * Math.PI / 180);
    expect(s.bank).toBeLessThan(92 * Math.PI / 180);
    const back = run(s, { ly: 0.2, ry: -0.2 }, 1).bank * 180 / Math.PI; expect(back).toBeGreaterThan(12); expect(back).toBeLessThan(20); // turned back: the bank comes back with the hands
    expect(Math.abs(run(s, ZERO_INPUT, 1).bank)).toBeLessThan(3 * Math.PI / 180); // both hands off: level
    const a = run(s, { ly: 0.2, ry: -0.2 }, 0.8).bank; run(s, ZERO_INPUT, 1); expect(run(s, { ly: 0.4, ry: -0.4 }, 0.8).bank).toBeGreaterThan(a * 1.3); // more gap, more bank
    expect(run(s, { ly: -0.5, ry: 0.5 }, 0.6).bank).toBeLessThan(-30 * Math.PI / 180); // rocked the other way
    expect(Math.abs(run(s, { ly: -0.8, ry: -0.8 }, 0.6).bank)).toBeGreaterThan(30 * Math.PI / 180); // stays while pulling: a tight turn
    const snap = cruiseAt(70); snap.pos.y = 400;
    expect(run(snap, { ly: 1, ry: -1 }, 0.5).rollArmed).toBe(false); // a snap alone is no barrel roll any more
  });
  it('wheel + diagonal bank stop at 90°; only a barrel roll goes past it, and the bank it leaves is cut back to 90°', () => {
    const s = cruiseAt(70); s.pos.y = 400;
    run(s, { ly: 1, rx: -1, ry: -1 }, 1); // wheel right + diagonal bank right
    expect(Math.abs(s.bank)).toBeLessThanOrEqual(90.01 * Math.PI / 180);
    const r = cruiseAt(70); r.pos.y = 400;
    let past = false;
    for (let i = 0; i < 30; i++) { r.step({ ...ZERO_INPUT, lx: 1, rx: -1, ly: 1, ry: -1 }); if (Math.abs(r.bank) > 100 * Math.PI / 180) past = true; }
    expect(past).toBe(true);
    run(r, { ly: -0.8, ry: -0.8 }, 0.1); // roll released, pulling
    expect(Math.abs(r.bank)).toBeLessThanOrEqual(90.01 * Math.PI / 180);
  });
  it('differential-y roll jinks sideways toward the roll', () => {
    const a = run(cruiseAt(60), { lx: 1, rx: -1, ly: 1, ry: -1 }, 0.5); // barrel roll right (reversed in cruise)
    const old = cfg.jinkAccel; cfg.jinkAccel = 0;
    const b = run(cruiseAt(60), { lx: 1, rx: -1, ly: 1, ry: -1 }, 0.5); // same roll without the jink
    cfg.jinkAccel = old;
    expect(b.pos.x - a.pos.x).toBeGreaterThan(1.5); // jink pushed it further right (-X)
  });
  it('arms spread to accelerate: uneven thumbs roll much less than the same bank input cruising', () => {
    const bankAfter = (inp: Partial<Input>) => {
      const s = run(cruiseAt(60), inp, 0.5), b = new Vector3(0, 0, -1).applyQuaternion(s.q);
      return Math.acos(Math.min(1, b.y)); // body tilt from belly-down level
    };
    const accel = bankAfter({ lx: -1, rx: 1, ly: 0.2, ry: -0.2 });
    const cruise = bankAfter({ ly: 0.2, ry: -0.2 }); // same gap, no throttle
    expect(accel).toBeLessThan(cruise * 0.7);
  });
  it('thumb mismatch while pulling does not roll', () => {
    const s = cruiseAt(70); s.pos.y = 300;
    run(s, { ly: -0.9, ry: -0.7 }, 1.5);
    expect(Math.abs(s.bank)).toBeLessThan(5 * Math.PI / 180);
  });
  it('cruise grazing the ground skids on instead of stopping dead', () => {
    const s = cruiseAt(60); s.pos.y = 0.01; s.vel.y = -2;
    s.step(ZERO_INPUT);
    expect(s.mode).toBe('hover');
    expect(s.vel.length()).toBeGreaterThan(30);
  });
  it('cruise arms follow the sticks: right stick right swings the right arm right', () => {
    const s = cruiseAt(40); s.step({ ...ZERO_INPUT, rx: 1 });
    const inv = s.q.clone().invert();
    expect(s.JR.clone().applyQuaternion(inv).x).toBeLessThan(0); // exhaust toward -X (right)
    s.step({ ...ZERO_INPUT, ly: -1 });
    expect(s.JL.clone().applyQuaternion(s.q.clone().invert()).z).toBeGreaterThan(0); // stick down: exhaust toward the chest/ground
  });
});

describe('vertical climb and superhero landing', () => {
  const cruiseAt = (V: number, y = 500) => {
    const s = new Suit();
    s.mode = 'cruise'; s.pos.y = y; s.vel.set(0, 0, V);
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    return s;
  };
  // Full pull until the path is past 75 deg, then ease the pull under half: past 60 deg for 1 s = vertical climb.
  const steep = (s: Suit) => { for (let i = 0; i < 300 && s.vel.y / s.vel.length() < Math.sin(75 * Math.PI / 180); i++) s.step({ ...ZERO_INPUT, ly: -1, ry: -1 }); return s; };
  it('full pull held loops: over the top inverted, back around upright', () => {
    const s = cruiseAt(60);
    let over = false;
    for (let i = 0; i < 60 * 4; i++) { s.step({ ...ZERO_INPUT, ly: -1, ry: -1 }); if (s.vel.z < -20 && s.up().y < 0.3 && Math.cos(s.bank) < 0) over = true; }
    expect(over).toBe(true); // flew back the other way, inverted
    expect(s.vClimb).toBe(false);
    expect(s.vel.z).toBeGreaterThan(0); // around again
    expect(Math.cos(s.bank)).toBeGreaterThan(0);
  });
  it('climbing past 60 deg for 1 s when not looping (pull eased under half) goes straight up, body aligned, speed held', () => {
    const s = steep(cruiseAt(70));
    run(s, { ly: -0.4, ry: -0.4 }, 0.8);
    expect(s.vClimb).toBe(false); // not yet 1 s
    run(s, { ly: -0.4, ry: -0.4 }, 0.4);
    expect(s.vClimb).toBe(true);
    run(s, { ly: -0.4, ry: -0.4 }, 3);
    expect(s.vel.y / s.vel.length()).toBeGreaterThan(Math.sin(80 * Math.PI / 180));
    expect(s.up().y).toBeGreaterThan(0.97); // head straight up
    expect(s.vel.length()).toBeGreaterThan(20);
  });
  it('vertical climb latches: held stick reads as neutral, climb goes on, release keeps it, push leaves', () => {
    const s = steep(cruiseAt(70));
    run(s, ZERO_INPUT, 1.2); // released steep: the path holds, then the vertical climb starts
    expect(s.vClimb).toBe(true);
    run(s, ZERO_INPUT, 1);
    expect(s.vClimb).toBe(true);
    expect(s.vel.y / s.vel.length()).toBeGreaterThan(Math.sin(80 * Math.PI / 180));
    run(s, { ly: 0.5, ry: 0.5 }, 1); // push: noses over, leaves the vertical climb
    expect(s.vClimb).toBe(false);
    expect(s.vel.y / s.vel.length()).toBeLessThan(Math.sin(75 * Math.PI / 180));
  });
  it('full pull in a bank turns instead of going vertical', () => {
    const s = run(cruiseAt(70), { lx: -1, rx: -1, ly: -1, ry: -1 }, 2);
    expect(s.vClimb).toBe(false);
    expect(Math.abs(s.vel.y / s.vel.length())).toBeLessThan(Math.sin(30 * Math.PI / 180));
  });
  it('loop holds through uneven thumbs and passes the vertical without spinning', () => {
    const s = cruiseAt(60);
    let maxW = 0, over = false;
    for (let i = 0; i < 60 * 3; i++) {
      s.step({ ...ZERO_INPUT, ly: -1, ry: -0.75, lx: 0.04 }); // thumbs not even, a hair of sideways
      const vy = s.vel.y / s.vel.length();
      if (vy > 0.9) maxW = Math.max(maxW, s.w.length());
      if (s.vel.z < -20) over = true;
    }
    expect(over).toBe(true);
    expect(maxW).toBeLessThan(4); // rad/s: no spin near vertical
  });
  it('partial pull at the climb limit for 1 s goes vertical', () => {
    const s = run(cruiseAt(70), { ly: -0.7, ry: -0.7 }, 3);
    expect(s.vClimb).toBe(true);
  });
  it('dive the ground avoidance can save under 4 g: auto pull-out to level flight, then controls come back', () => {
    const s = cruiseAt(40, 25);
    s.vel.set(0, -20, 34.6); // 40 m/s, 30 deg down
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 + Math.PI / 6);
    let saved = false, hard = false, minY = 99, maxG = 0;
    for (let i = 0; i < 180; i++) {
      s.step({ ...ZERO_INPUT, ly: 0.05, ry: 0.05 }); // still pushing a little: avoidance overrides, then holds level
      saved ||= s.gcas; hard ||= s.hardLanded; minY = Math.min(minY, s.pos.y);
      if (s.gcas) maxG = Math.max(maxG, s.gLoad);
    }
    expect(saved).toBe(true);
    expect(hard).toBe(false);
    expect(s.mode).toBe('cruise');
    expect(minY).toBeGreaterThan(1);
    expect(maxG).toBeLessThan(4.5);
    expect(s.gcas).toBe(false); // handed back (exact level is never reached: used to lock the controls)
    expect(Math.abs(s.vel.y)).toBeLessThan(1.5);
    run(s, ZERO_INPUT, 0.5);
    const y0 = s.pos.y;
    run(s, { ly: -1, ry: -1 }, 1);
    expect(s.pos.y - y0).toBeGreaterThan(5); // pull works again
  });
  it('dive that needs >= 4 g to clear the ground: no save, hard landing', () => {
    const s = cruiseAt(90, 25);
    s.vel.set(0, -36.6, 82.2); // 90 m/s, 24 deg down
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 + 24 * Math.PI / 180);
    let saved = false, hard = false;
    for (let i = 0; i < 180 && !hard; i++) { s.step({ ...ZERO_INPUT, ly: 0.05, ry: 0.05 }); saved ||= s.gcas; hard ||= s.hardLanded; }
    expect(saved).toBe(false);
    expect(hard).toBe(true);
  });
  it('steep fast dive that needs >= 4 g: no save, tumble, upright drop, hard landing, no skid', () => {
    const s = cruiseAt(60, 80);
    s.vel.set(0, -66, 24); // ~70 m/s, 70 deg down
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 + 70 * Math.PI / 180);
    let flipped = false, hard = false, upAtEnd = 0;
    for (let i = 0; i < 600 && !hard; i++) {
      const was = s.mode;
      s.step({ ...ZERO_INPUT, ly: 0.5, ry: 0.5 }); // holding the dive (push) all the way
      if (s.mode === 'flip') flipped = true;
      if (was === 'flip' && s.mode === 'hover') upAtEnd = s.up().y;
      hard ||= s.hardLanded;
    }
    expect(flipped).toBe(true);
    expect(upAtEnd).toBeGreaterThan(0.95);
    expect(hard).toBe(true);
    expect(s.vel.length()).toBe(0);
  });
  it('shallow low pass does not trigger the tumble', () => {
    const s = cruiseAt(60, 20);
    s.vel.set(0, -5, 60);
    let flipped = false;
    for (let i = 0; i < 60; i++) { s.step(ZERO_INPUT); flipped ||= s.mode === 'flip'; }
    expect(flipped).toBe(false);
  });
});

describe('landing events', () => {
  it('slow touchdown flags a soft landing once, fast one a hard landing', () => {
    const s = new Suit(); s.pos.y = 1.6; s.vel.y = -2;
    let soft = 0, hard = 0;
    for (let i = 0; i < 120; i++) { s.step({ ...ZERO_INPUT, lx: 0.6, rx: -0.6 }); soft += +s.softLanded; hard += +s.hardLanded; }
    expect([soft, hard]).toEqual([1, 0]);
    const f = new Suit(); f.pos.y = 1.6; f.vel.y = -8;
    soft = hard = 0;
    for (let i = 0; i < 30; i++) { f.step(ZERO_INPUT); soft += +f.softLanded; hard += +f.hardLanded; }
    expect([soft, hard]).toEqual([0, 1]);
  });
});

describe('ground (walking)', () => {
  const landed = () => { const s = new Suit(); s.pos.y = cfg.comHeight; run(s, {}, 0.3); return s; };
  it('a hover suit settled on the ground walks', () => {
    expect(landed().mode).toBe('ground');
  });
  it('sticks held through touchdown do nothing until they return to neutral', () => {
    const s = new Suit(); s.pos.y = cfg.comHeight;
    run(s, { lx: 0.6, rx: -0.6 }, 1); // pulled in = descend, still held on the ground
    expect(s.mode).toBe('ground');
    expect(Math.hypot(s.vel.x, s.vel.z)).toBeLessThan(0.1);
    expect(Math.abs(s.heading)).toBeLessThan(0.01);
    expect(run(s, { lx: 0.6 }, 1).vel.x).toBeGreaterThan(-0.1); // still latched: lx was never released
    run(s, {}, 0.1);
    expect(run(s, { lx: 0.6 }, 1).vel.x).toBeLessThan(-0.5 * cfg.walkSpeed); // released once: walks
  });
  it('up to 90% throw always walks; a run needs the stick held near full throw', () => {
    const w = run(landed(), { ly: 0.9 }, 2);
    expect(w.running).toBe(false);
    expect(w.vel.z).toBeLessThan(cfg.walkSpeed + 0.1);
    expect(run(landed(), { ly: 1 }, 0.2).running).toBe(false); // a brief full push is still a walk
    expect(run(landed(), { ly: 1 }, 0.5).running).toBe(true);
  });
  it('left stick up walks forward (+Z), full throw runs; right stick right turns right', () => {
    const w = run(landed(), { ly: 0.5 }, 1);
    expect(w.vel.z).toBeGreaterThan(0.5 * cfg.walkSpeed);
    expect(w.vel.z).toBeLessThan(cfg.walkSpeed + 0.1);
    expect(run(landed(), { ly: 1 }, 1).vel.z).toBeGreaterThan(cfg.runSpeed - 0.5);
    expect(run(landed(), { lx: 1 }, 1).vel.x).toBeLessThan(-cfg.runSpeed + 0.5); // stick right = -X
    expect(run(landed(), { rx: 0.5 }, 0.5).heading).toBeLessThan(-0.3);
  });
  it('stick back turns the body round and runs that way, forward; the view stays', () => {
    const s = run(landed(), { ly: 1 }, 1), look = s.look; let slide = 0, back = 0, ran = 0;
    for (let i = 0; i < 90; i++) { // the thumb takes 0.1 s through the middle
      s.step({ ...ZERO_INPUT, ly: Math.max(-1, 1 - i / 3) });
      const f = new Vector3(Math.sin(s.heading), 0, Math.cos(s.heading)), v = s.vel.clone().setY(0);
      if (i > 45) { back = Math.min(back, v.dot(f)); slide = Math.max(slide, v.clone().addScaledVector(f, -v.dot(f)).length()); if (s.running) ran++; }
    }
    expect(s.look).toBe(look);
    expect(Math.abs(Math.abs(s.heading) - Math.PI)).toBeLessThan(0.05);
    expect(s.vel.z).toBeLessThan(-cfg.runSpeed + 0.5);
    expect(ran).toBe(44); expect(back).toBe(0); expect(slide).toBeLessThan(1); // (a short skid in the pivot)
  });
  it('walks and runs forward in every stick direction', () => {
    for (let k = 0; k < 16; k++) for (const t of [0.6, 1]) {
      const a = (k / 16) * 2 * Math.PI, s = run(landed(), { lx: Math.sin(a) * t, ly: Math.cos(a) * t }, 1.5), go = Math.atan2(s.vel.x, s.vel.z);
      expect(Math.abs(Math.atan2(Math.sin(go - s.heading), Math.cos(go - s.heading)))).toBeLessThan(0.05);
      expect(Math.abs(Math.atan2(Math.sin(go + a), Math.cos(go + a)))).toBeLessThan(0.05); // right of the view = -X
      expect(Math.hypot(s.vel.x, s.vel.z)).toBeGreaterThan(t === 1 ? cfg.runSpeed - 0.5 : 0.5 * cfg.walkSpeed);
    }
  });
  it('the right stick turns the view; a standing body goes with it, a running one follows the view', () => {
    const s = run(landed(), { rx: 0.5 }, 0.6); run(s, {}, 0.5);
    expect(s.look).toBeLessThan(-0.3); expect(s.heading).toBeCloseTo(s.look, 2);
    const r = run(landed(), { ly: 1 }, 1); run(r, { ly: 1, rx: 0.5 }, 0.6);
    expect(r.look).toBeLessThan(-0.3); expect(Math.abs(r.heading - r.look)).toBeLessThan(0.2);
  });
  it('after a run toward the camera the body stays; it faces the view to take off or to attack, and never backs up then', () => {
    const s = run(landed(), { ly: -1 }, 1.5); run(s, {}, 1);
    expect(Math.abs(s.heading)).toBeGreaterThan(3);
    const f = run(landed(), { ly: -1 }, 1.5); f.faceLook = true; run(f, { ly: -1 }, 1.2); // (a run takes ~1 s to stop: cfg.runDown)
    expect(Math.abs(f.heading)).toBeLessThan(0.05); expect(Math.hypot(f.vel.x, f.vel.z)).toBeLessThan(0.1);
    run(s, { to: 1 }, cfg.takeoffHold + 0.05); run(s, {}, DT);
    expect(s.mode).toBe('hover'); expect(Math.abs(s.heading)).toBeLessThan(0.05);
  });
  it('take-off while running goes straight into cruise along the run, climbing; walking or standing launches into hover', () => {
    const r = landed();
    run(r, { ly: 1 }, 1); // running
    expect(r.running).toBe(true);
    run(r, { ly: 1, to: 1 }, cfg.takeoffHold + 0.05);
    run(r, { ly: 1 }, DT);
    expect(r.mode).toBe('cruise');
    expect(r.launchKind).toBe('run');
    run(r, { ly: 1 }, 1); // stick still pushed up from the run: pitch latched, no dive
    expect(r.mode).toBe('cruise');
    expect(r.vel.z).toBeGreaterThan(15);
    expect(r.vel.y).toBeGreaterThan(-1);
    expect(Math.abs(r.bank)).toBeLessThan(0.1); // the run's lone left stick is no wheel bank while latched
    const w = landed();
    run(w, { ly: 0.5, to: 1 }, cfg.takeoffHold + 0.05);
    run(w, {}, DT);
    expect(w.mode).toBe('hover');
    expect(w.launchKind).toBe('move');
  });
  it('take-off button tapped = jump (~0.8 m), lands back walking with no hard landing; sticks out no longer launch', () => {
    const s = landed(), y0 = s.pos.y;
    run(s, { to: 1 }, 0.1);
    run(s, {}, DT);
    expect(s.jumping).toBe(true);
    let top = 0;
    for (let i = 0; i < 90; i++) { s.step(ZERO_INPUT); top = Math.max(top, s.pos.y - y0); }
    expect(top).toBeGreaterThan(0.6);
    expect(top).toBeLessThan(1.1);
    expect(s.mode).toBe('ground');
    expect(s.jumping).toBe(false);
    expect(s.stun).toBe(0);
    expect(run(landed(), { lx: -1, rx: 1 }, 2).mode).toBe('ground');
  });
  it('a press that is still down after a launch does not launch again on touching down', () => {
    const s = landed(); run(s, { to: 1 }, cfg.takeoffHold + 0.05); s.mode = 'ground'; s.onGround = true; s.pos.y = cfg.comHeight; s.vel.set(0, 0, 0);
    run(s, { to: 1 }, 1); expect(s.mode).toBe('ground'); run(s, {}, 0.1); run(s, { to: 1 }, cfg.takeoffHold + 0.05); expect(s.mode).toBe('hover');
  });
  it('take-off button held for takeoffHold: springs off by itself and settles about launchAlt up', () => {
    const s = landed(), y0 = s.pos.y;
    run(s, { to: 1 }, cfg.takeoffHold + 0.05);
    expect(s.mode).toBe('hover'); // by itself, the button still down
    expect(s.launchT).toBe(0);
    run(s, {}, 3); // let go at once: settles at launchAlt
    expect(s.pos.y - y0).toBeGreaterThan(cfg.launchAlt - 1.5);
    expect(s.pos.y - y0).toBeLessThan(cfg.launchAlt + 1.5);
    expect(Math.abs(s.vel.y)).toBeLessThan(0.5);
  });
  it('walking off a roof edge switches to hover and holds height', () => {
    const s = new Suit();
    s.obstacles = [{ x: 0, z: 0, hx: 5, hz: 5, h: 20 }];
    s.pos.set(0, 20 + cfg.comHeight, 0);
    run(s, {}, 0.3);
    expect(s.mode).toBe('ground');
    run(s, { ly: 1 }, 1.5);
    expect(s.mode).toBe('hover');
    run(s, {}, 2);
    expect(s.pos.y).toBeGreaterThan(20);
  });
});

describe('free fall (thrust cut)', () => {
  const vclimb = () => {
    const s = new Suit(); s.mode = 'cruise'; s.pos.y = 800; s.vel.set(0, 0, 50); s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    for (let i = 0; i < 300 && s.vel.y / s.vel.length() < Math.sin(75 * Math.PI / 180); i++) s.step({ ...ZERO_INPUT, ly: -1, ry: -1 });
    run(s, ZERO_INPUT, 1.5);
    return s;
  };
  it('vertical climb holds its speed hands-off; arms in slow it gradually', () => {
    const s = vclimb();
    expect(s.vClimb).toBe(true);
    const v0 = s.vel.length();
    run(s, ZERO_INPUT, 3);
    expect(s.mode).toBe('cruise');
    expect(s.vel.length()).toBeGreaterThan(v0 - 2);
    run(s, { lx: 0.6, rx: -0.6 }, 1);
    expect(s.mode).toBe('cruise');
    expect(s.vel.length()).toBeLessThan(v0 - 2);
  });
  it('hover: the view stays, the body turns to where it goes and flies there facing forward', () => {
    for (const [lx, ly] of [[0, -0.6], [0, 1], [1, 0], [-1, 0], [0.7, 0.7], [-0.7, 0.5]]) {
      const s = new Suit(); s.pos.y = 150; s.look = s.heading = 0.6; run(s, {}, 0.3); run(s, { lx, rx: lx, ly, ry: ly }, 1.2);
      expect(s.look).toBeCloseTo(0.6, 6);
      const go = Math.atan2(s.vel.x, s.vel.z), nose = new Vector3(0, 0, 1).applyQuaternion(s.q); expect(Math.hypot(s.vel.x, s.vel.z)).toBeGreaterThan(3);
      expect(Math.abs(Math.atan2(Math.sin(go - s.heading), Math.cos(go - s.heading)))).toBeLessThan(0.2);
      expect(Math.abs(Math.atan2(Math.sin(go - Math.atan2(nose.x, nose.z)), Math.cos(go - Math.atan2(nose.x, nose.z))))).toBeLessThan(0.35);
    }
    const s = new Suit(); s.pos.y = 150; run(s, { lx: 1, rx: 1 }, 1.5); const h = s.heading; run(s, {}, 2); expect(s.heading).toBeCloseTo(h, 5); // hands off: stays
    run(s, { ly: -0.6, ry: 0.6 }, 0.5); run(s, {}, 1); expect(s.look).not.toBeCloseTo(0, 1); expect(s.heading).toBeCloseTo(s.look, 3); // the view turned: the body goes with it
    s.faceLook = true; run(s, { lx: 1, rx: 1 }, 1.5); expect(s.heading).toBeCloseTo(s.look, 3); // aiming: faces the view, moves sideways
  });
  it('hover, flying forward: the arm further out turns the suit away from it, view, body and path together; uneven y does nothing', () => {
    const go = (lx: number, rx: number, ly = -0.6, ry = -0.6) => { const s = new Suit(); s.pos.y = 150; run(s, { ly: -0.6, ry: -0.6 }, 2); run(s, { lx, rx, ly, ry }, 1.5); return s; };
    const path = (s: Suit) => Math.atan2(s.vel.x, s.vel.z), near = (a: number, b: number) => expect(Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))).toBeLessThan(0.15);
    for (const [lx, rx, dir] of [[-0.8, 0.3, -1], [-0.6, 0, -1], [-0.3, 0.8, 1], [0, 0.6, 1]]) {
      const s = go(lx, rx); expect(s.mode).toBe('hover'); expect(Math.sign(s.look)).toBe(dir); expect(Math.abs(s.look)).toBeGreaterThan(0.4); near(path(s), s.look); near(s.heading, s.look);
      expect(Math.hypot(s.vel.x, s.vel.z)).toBeGreaterThan(5); expect(Math.abs(s.pos.y - 150)).toBeLessThan(0.5);
    }
    for (const [lx, rx, ly, ry] of [[-0.5, 0.5, -0.6, -0.6], [0, 0, -0.9, -0.4], [-0.05, 0.12, -0.6, -0.6]]) expect(Math.abs(go(lx, rx, ly, ry).look)).toBeLessThan(0.02);
    expect(Math.abs(go(-0.8, 0.2).look)).toBeGreaterThan(1.8 * Math.abs(go(-0.4, 0.1).look)); // further = tighter
  });
  it('emergency stop with the thumbs swinging inward, or slowed to a stop by the airbrake: no descent until the arms have come back', () => {
    const s = new Suit(); s.pos.y = 300; s.mode = 'cruise'; s.vel.set(0, 0, 40); s.q.setFromEuler(new Euler(Math.PI / 2, 0, 0)); run(s, {}, 0.5); const y = s.pos.y;
    run(s, { ly: 1, ry: 1, lx: 0.5, rx: -0.5 }, 0.4); expect(s.mode).toBe('hover'); run(s, { ly: 0.2, ry: 0.2, lx: 0.45, rx: -0.45 }, 2); run(s, { lx: 0.4, rx: -0.4 }, 2); expect(Math.abs(s.pos.y - y)).toBeLessThan(0.5);
    run(s, {}, 0.2); run(s, { lx: 0.5, rx: -0.5 }, 2); expect(s.pos.y).toBeLessThan(y - 3);
    const h = new Suit(); h.pos.y = 300; h.mode = 'cruise'; h.vel.set(0, 0, 40); h.q.setFromEuler(new Euler(Math.PI / 2, 0, 0)); run(h, {}, 0.5); run(h, { ly: 1, ry: 1 }, 5); // thumbs left up: stops, faces on
    expect(h.mode).toBe('hover'); expect(Math.hypot(h.vel.x, h.vel.z)).toBeLessThan(1); expect(Math.abs(h.heading)).toBeLessThan(0.1); expect(Math.abs(h.pos.y - y)).toBeLessThan(0.5);
    run(h, {}, 0.2); run(h, { ly: 0.8, ry: 0.8 }, 1.5); expect(h.vel.z).toBeLessThan(-3);
    // a new pull is a descent
  });
  it('hover keeps its altitude: thumbs resting inward, leaning, and the recoil of shots do not lower it', () => {
    for (const [lx, rx, y] of [[0.2, -0.2, 0], [0.27, -0.27, 0], [0.25, -0.6, 0], [0.2, -0.2, 0.8], [0, 0, 1], [1, 1, 0], [0.1, -0.05, -0.5]]) {
      const s = new Suit(); s.pos.y = 150; run(s, { lx, rx, ly: y, ry: y }, 10); expect(Math.abs(s.pos.y - 150)).toBeLessThan(0.5);
    }
    const s = new Suit(); s.pos.y = 150; run(s, {}, 0.5);
    for (let k = 0; k < 10; k++) { s.vel.y -= 5; run(s, {}, 1.2); } // ten shots upward
    run(s, {}, 3); expect(Math.abs(s.pos.y - 150)).toBeLessThan(0.3);
  });
  it('a descent goes as fast as the arms are pulled in, and stops at a new altitude it keeps', () => {
    const v = [0.4, 0.7, 1].map((x) => { const s = new Suit(); s.pos.y = 400; for (let t = 0; t < 6; t += DT) { const k = Math.min(1, t / 0.4) * x; s.step({ ...ZERO_INPUT, lx: k, rx: -k }); } expect(s.mode).toBe('hover'); return -s.vel.y; });
    expect(v[0]).toBeGreaterThan(2); expect(v[0]).toBeLessThan(7); expect(v[1]).toBeGreaterThan(v[0] + 3); expect(v[2]).toBeGreaterThan(v[1] + 3);
    const s = new Suit(); s.pos.y = 150; run(s, { lx: 0.5, rx: -0.5 }, 3); run(s, {}, 2); const y = s.pos.y; expect(y).toBeLessThan(145); run(s, {}, 10); expect(Math.abs(s.pos.y - y)).toBeLessThan(0.2);
  });
  it('only a snap to the stop cuts the thrust, as quick as the emergency stop; a slower pull descends or brakes', () => {
    const pull = (s: Suit, time: number) => { for (let t = 0; t < 2; t += DT) { const v = Math.min(1, t / time); s.step({ ...ZERO_INPUT, lx: v, rx: -v }); if (s.mode === 'fall') return true; } return false; };
    const hover = () => { const s = new Suit(); s.pos.y = 150; run(s, {}, 0.5); return s; };
    for (const mk of [hover, vclimb]) {
      expect(pull(mk(), 0.08)).toBe(true);
      const s = mk(); expect(pull(s, 0.25)).toBe(false); expect(s.thrust).toBeGreaterThan(0);
    }
    const s = hover(); pull(s, 0.25); expect(s.mode).toBe('hover'); expect(s.vel.y).toBeLessThan(-5); // all the way in: still a descent
  });
  it('arms hard in cut the thrust: belly-down free fall at about g, stays off until the arms spread out', () => {
    const s = vclimb();
    run(s, { lx: 1, rx: -1 }, 0.1);
    expect(s.mode).toBe('fall');
    expect(s.thrust).toBe(0);
    run(s, ZERO_INPUT, 9);
    expect(s.mode).toBe('fall'); // through zero speed at the top: still falling, not hover
    expect(s.vel.y).toBeLessThan(-30);
    expect(Math.abs(new Vector3(0, 0, 1).applyQuaternion(s.q).y + 1)).toBeLessThan(0.15); // chest down (arch)
    const vy = s.vel.y; run(s, ZERO_INPUT, 0.5);
    expect((vy - s.vel.y) / 0.5).toBeGreaterThan(0.3 * cfg.g); // still accelerating
    run(s, { lx: 1, rx: -1 }, 1.5); // pulled in again: head-down dive
    expect(s.up().y).toBeLessThan(-0.8);
    const b0 = s.bank; run(s, { lx: 1, rx: -1, ly: -1, ry: 1 }, 0.3); // barrel roll still works
    expect(Math.abs(s.bank - b0)).toBeGreaterThan(0.5);
    run(s, { lx: -1, rx: 1 }, 0.1); // arms out: thrust back
    expect(s.mode).toBe('cruise');
  });
  it('hover: arms pulled hard in cut the thrust too (not near the ground)', () => {
    const s = new Suit(); s.pos.y = 100;
    run(s, { lx: 1, rx: -1 }, 0.1);
    expect(s.mode).toBe('fall');
    const low = new Suit(); low.pos.y = 3;
    run(low, { lx: 1, rx: -1 }, 0.1);
    expect(low.mode).not.toBe('fall');
  });
  it('falling to the ground: the landing tumble starts higher the faster the fall, then a hard landing', () => {
    const start = (vy: number, y: number) => {
      const s = new Suit(); s.mode = 'fall'; s.pos.y = y; s.vel.set(0, vy, 0);
      let alt = 0, hard = false;
      for (let i = 0; i < 60 * 20 && !hard; i++) { const was: string = s.mode; s.step(ZERO_INPUT); if (was === 'fall' && (s.mode as string) === 'flip') alt = s.pos.y; hard ||= s.hardLanded; }
      return { alt, hard };
    };
    const slow = start(-10, 25), fast = start(-55, 300); // short drop vs terminal-speed arch
    expect(slow.hard && fast.hard).toBe(true);
    expect(fast.alt).toBeGreaterThan(slow.alt + 10);
  });
});

describe('launch into the vertical climb', () => {
  const launch = () => {
    const s = new Suit(); s.mode = 'ground'; s.onGround = true; s.pos.y = cfg.comHeight;
    run(s, { to: 1 }, cfg.takeoffHold + 0.05);
    run(s, {}, DT);
    return s;
  };
  it('the arms may go out up to launchCatch s after the button is let go, however long it was held on', () => {
    const s = new Suit(); s.mode = 'ground'; s.onGround = true; s.pos.y = cfg.comHeight; run(s, { to: 1 }, cfg.takeoffHold + 0.4); run(s, {}, 0.3);
    run(s, { lx: -1, rx: 1 }, cfg.launchClimbHold + 0.1); expect(s.vClimb).toBe(true);
  });
  it('arms kept spread 1 s after the launch: straight into the vertical climb, still fast', () => {
    const s = launch();
    run(s, { lx: -1, rx: 1 }, cfg.launchClimbHold + 0.1);
    expect(s.mode).toBe('cruise');
    expect(s.vClimb).toBe(true);
    run(s, ZERO_INPUT, 1);
    expect(s.vel.y).toBeGreaterThan(30);
  });
  it('let go early: brakes to a hover', () => {
    const s = launch();
    run(s, { lx: -1, rx: 1 }, 0.4);
    run(s, ZERO_INPUT, 3);
    expect(s.mode).toBe('hover');
    expect(Math.abs(s.vel.y)).toBeLessThan(1);
  });
});

describe('water', () => {
  const feet = (s: Suit) => s.pos.y - cfg.comHeight * s.up().y;
  it('hover cannot descend within 1 m of the water and never lands on it', () => {
    const s = new Suit(); s.water = true; s.pos.y = 8;
    for (let i = 0; i < 300; i++) s.step({ ...ZERO_INPUT, lx: 0.7, rx: -0.7 }); // arms in: descend
    expect(feet(s)).toBeGreaterThan(WATER_FLOOR - 0.05);
    expect(s.onGround).toBe(false);
    expect(s.mode).toBe('hover');
  });
  it('a free fall onto water stops at the floor without a hard landing', () => {
    const s = new Suit(); s.water = true; s.pos.y = 200; s.mode = 'fall';
    let hard = false;
    for (let i = 0; i < 900; i++) { s.step(ZERO_INPUT); hard ||= s.hardLanded; }
    expect(hard).toBe(false);
    expect(feet(s)).toBeGreaterThan(WATER_FLOOR - 0.05);
    expect(s.mode).toBe('hover');
  });
});

describe('vertical climb controls', () => {
  it('a push out of the vertical climb goes back to cruise and does not re-latch', () => {
    const s = new Suit(); s.pos.y = 50;
    run(s, { lx: -1, rx: 1 }, 3.5); run(s, ZERO_INPUT, 1);
    run(s, { ly: 0.6, ry: 0.6 }, 3);
    expect(s.vClimb).toBe(false);
    expect(s.mode).toBe('cruise');
    expect(s.vel.y / s.vel.length()).toBeLessThan(Math.sin(50 * Math.PI / 180));
  });
  it('a pull out of the vertical climb pitches the path over (not stuck straight up)', () => {
    const s = new Suit(); s.pos.y = 50;
    run(s, { lx: -1, rx: 1 }, 3.5); run(s, ZERO_INPUT, 1);
    expect(s.vClimb).toBe(true);
    run(s, { ly: -1, ry: -1 }, 1);
    expect(s.vClimb).toBe(false);
    expect(s.vel.y / s.vel.length()).toBeLessThan(0.8); // over 37 deg off vertical
  });
});

describe('robustness', () => {
  it('hard landing freezes input', () => {
    const s = new Suit();
    s.pos.y = 2;
    s.vel.y = -10;
    run(s, {}, 0.3);
    expect(s.stun).toBeGreaterThan(0);
  });

  it('no NaN under random input for 120 s', () => {
    const s = new Suit();
    let seed = 1;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < 120 / DT; i++) {
      if (i % 30 === 0) var inp: Input = { lx: r(), ly: r(), rx: r(), ry: r(), lt: Math.abs(r()), rt: Math.abs(r()), to: r() > 0.5 ? 1 : 0 , rk: 0, ms: 0};
      s.step(inp!);
      expect(Number.isFinite(s.pos.y) && Number.isFinite(s.q.w)).toBe(true);
    }
  });
});

describe('building collision', () => {
  const B = { x: 0, z: 30, hx: 10, hz: 10, h: 40 }; // footprint z 20..40, x -10..10
  it('roof: descending onto it lands on the roof', () => {
    const s = new Suit(); s.obstacles = [B]; s.pos.set(0, 45, 30);
    run(s, { lx: 0.6, rx: -0.6 }, 4);
    expect(s.onGround).toBe(true);
    expect(s.pos.y).toBeGreaterThan(40);
  });
  it('slow into a wall: scrapes along it, no crash', () => {
    const s = new Suit(); s.obstacles = [B]; s.pos.set(0, 10, 15); s.vel.set(2, 0, 4);
    let crashed = false;
    for (let i = 0; i < 120; i++) { s.step(ZERO_INPUT); crashed ||= s.crashed; }
    expect(crashed).toBe(false);
    expect(s.pos.z).toBeLessThan(20); // stayed outside the wall
  });
  it('fast cruise at a wall: brakes hard to a stop just in front of it, no crash', () => {
    const s = new Suit(); s.obstacles = [B]; s.mode = 'cruise'; s.pos.set(0, 20, -40); s.vel.set(0, 0, 60);
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    let crashed = false, braked = false;
    for (let i = 0; i < 180; i++) { s.step(ZERO_INPUT); crashed ||= s.crashed; braked ||= s.braked; }
    expect(braked).toBe(true);
    expect(crashed).toBe(false);
    expect(s.pos.z).toBeLessThan(20);
    expect(s.pos.z).toBeGreaterThan(10); // stopped close in front
    expect(Math.abs(s.vel.z)).toBeLessThan(3);
  });
  it('wall too close to brake for: crash stops at the wall (no bounce), stunned hover', () => {
    const s = new Suit(); s.obstacles = [B]; s.mode = 'cruise'; s.pos.set(0, 20, 15); s.vel.set(0, 0, 60);
    s.q.setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
    let crashed = false;
    for (let i = 0; i < 30 && !crashed; i++) { s.step(ZERO_INPUT); crashed ||= s.crashed; }
    expect(crashed).toBe(true);
    expect(s.mode).toBe('hover');
    expect(s.vel.z).toBeGreaterThanOrEqual(0); // no bounce back
    expect(s.vel.z).toBeLessThan(1);
    expect(s.stun).toBeGreaterThan(0);
  });
});

describe('pad buttons', () => {
  it('stop brakes a cruise into a hover, cut drops it, stop in the fall lights it again; an ask is used once', () => {
    const s = new Suit(); s.mode = 'cruise'; s.pos.y = 500; s.vel.set(0, 0, 60); run(s, ZERO_INPUT, 0.5);
    s.ask = 'stop'; s.step({ ...ZERO_INPUT }); expect(s.mode).toBe('hover'); expect(s.ask).toBeNull();
    run(s, ZERO_INPUT, 3); expect(s.pos.y).toBeGreaterThan(495);
    s.ask = 'cut'; s.step({ ...ZERO_INPUT }); expect(s.mode).toBe('fall'); run(s, ZERO_INPUT, 1); expect(s.mode).toBe('fall');
    s.ask = 'stop'; s.step({ ...ZERO_INPUT }); expect(s.mode).not.toBe('fall');
  });
  it('neither does anything on the ground', () => {
    const s = new Suit(); s.pos.y = 0; s.mode = 'ground'; for (const a of ['stop', 'cut'] as const) { s.ask = a; run(s, ZERO_INPUT, 0.3); expect(s.mode).toBe('ground'); }
  });
});

it('after a spring up the arms pulled in straight away bring the suit down, without letting go first', () => {
  const s = new Suit(); s.reset(); s.mode = 'hover'; s.onGround = false; s.pos.y = 40;
  for (let i = 0; i < 300 && !s.launchLatch; i++) s.step({ ...ZERO_INPUT, lx: -1, rx: 1 });
  expect(s.launchLatch).toBe(true);
  for (let i = 0; i < 12; i++) s.step({ ...ZERO_INPUT, lx: 0.2 * i - 1, rx: 1 - 0.2 * i }); // through the middle in 0.2 s, never still
  for (let i = 0; i < 240; i++) s.step({ ...ZERO_INPUT, lx: 0.6, rx: -0.6 });
  expect(s.vel.y).toBeLessThan(-3);
});

describe('out of cruise by the brake', () => {
  // the arms pulled in, the thumbs not quite level: down to a hover, once, and no speeding up on the way
  for (const V of [90, 45, 25]) for (const y of [-0.3, -0.15, -0.05, 0, 0.05, 0.1, 0.2]) for (const pull of [0.4, 0.6, 0.85]) it(`from ${V} m/s, pull ${pull}, thumbs ${y}`, () => {
    const s = new Suit(); s.pos.set(0, 250, 0); s.mode = 'cruise'; s.vel.set(0, 0, V); s.q.setFromEuler(new Euler(Math.PI / 2, 0, 0)); for (let i = 0; i < 20; i++) s.step(ZERO_INPUT);
    let was: string = s.mode, back = 0, out = 0, top = 0;
    for (let i = 0; i < 60 * 14; i++) { s.step({ ...ZERO_INPUT, lx: pull, rx: -pull, ly: y, ry: y }); if (was === 'cruise' && (s.mode as string) === 'hover') out ||= i / 60; if (was === 'hover' && (s.mode as string) === 'cruise') back++; was = s.mode; if (i > 30) top = Math.max(top, s.vel.length()); }
    expect(s.mode).toBe('hover'); expect(back).toBe(0); expect(top).toBeLessThan(V + 1); expect(out).toBeLessThan(10);
  });
  it('a clear push forward afterwards goes back into cruise', () => {
    const s = new Suit(); s.pos.set(0, 250, 0); s.mode = 'cruise'; s.vel.set(0, 0, 40); s.q.setFromEuler(new Euler(Math.PI / 2, 0, 0)); while ((s.mode as string) === 'cruise') s.step({ ...ZERO_INPUT, lx: 0.7, rx: -0.7 });
    for (let i = 0; i < 240 && s.mode !== ('cruise' as string); i++) s.step({ ...ZERO_INPUT, ly: -1, ry: -1 }); expect(s.mode).toBe('cruise');
  });
});
