// The flight is what it was: the present code against the one of 2026-12-30 in archive/, step by step, every number.
import { expect, it, vi } from 'vitest';
import { armThrottle, cfg } from './index';
import { fly, thumbs, type Start } from '../../archive/flight-2026-12-30/compare';
vi.mock('./cruise', () => import('../../archive/flight-2026-12-30/cruise')); // cruise answers the hands differently since (steady angle and turn): the old one stands in, so all around it is still checked
vi.mock('./modes', () => import('../../archive/flight-2026-12-30/modes')); // the sticks' neutral in a vertical climb: only what both hands share since 2026-12-31
vi.mock('./world', () => import('../../archive/flight-2026-12-30/world')); // walls: no throw through a building, no reset, since 2026-12-31
const STARTS: Start[] = [{ mode: 'hover', y: 60, v: 0 }, { mode: 'cruise', y: 300, v: 50 }, { mode: 'cruise', y: 60, v: 40 }, { mode: 'ground', y: 1.439, v: 0 }, { mode: 'fall', y: 400, v: 30 }, { mode: 'cruise', y: 50, v: 35, town: true }, { mode: 'hover', y: 40, v: 0, town: true }, { mode: 'cruise', y: 30, v: 40, water: true }];
const FIX = { throttleHeavy: 0.7, brakePitchDz: 0, standTiltDeg: 181, brakeHoverTime: 0.4, brakeHoverSpeed: 60 / 3.6, brakeLead: 0 }; // what was mended since: switched off, every number must agree
it('flies exactly as before', () => {
  const now = Object.fromEntries(Object.keys(FIX).map((k) => [k, cfg[k as keyof typeof FIX]])); Object.assign(cfg, FIX);
  const seen: Record<string, number> = {}; let n = 0;
  for (let k = 0; k < 160; k++) { const { diff } = fly(STARTS[k % STARTS.length], 3600, 1000 + k, thumbs(), (s) => { n++; seen[s.mode] = (seen[s.mode] ?? 0) + 1; for (const f of ['vClimb', 'looping', 'rollArmed', 'stopping', 'autoLand', 'gcas', 'slam', 'launched', 'jumped', 'hardLanded', 'softLanded', 'crashed', 'wallBraking', 'running', 'rolling', 'braked'] as const) if (s[f]) seen[f] = (seen[f] ?? 0) + 1; }); expect(diff.slice(0, 1), `run ${k}`).toEqual([]); }
  Object.assign(cfg, now);
  for (const f of ['hover', 'cruise', 'fall', 'flip', 'ground', 'vClimb', 'looping', 'rollArmed', 'stopping', 'autoLand', 'gcas', 'slam', 'launched', 'jumped', 'hardLanded', 'softLanded', 'crashed', 'wallBraking', 'running', 'rolling']) expect(seen[f] ?? 0, `${f} was flown`).toBeGreaterThan(0);
}, 200000);
it('the mends touch only braking in cruise and the moment after it', () => {
  const heavy = cfg.throttleHeavy; cfg.throttleHeavy = 0.7; let parted = 0;
  for (let k = 0; k < 160; k++) {
    let at = -1, why = ''; let braking = false, out = 0, was = '';
    fly(STARTS[k % STARTS.length], 3600, 1000 + k, thumbs(), (n, o, i, inp) => {
      if (at !== -1) return;
      braking = armThrottle(inp.lx, inp.rx) < 0; if (was === 'cruise' && n.mode === 'hover') out = i; was = n.mode;
      if (n.pos.distanceTo(o.pos) > 1e-9 || n.mode !== o.mode) { at = i; why = `${o.mode} -> ${n.mode}, braking ${braking}, ${i - out} steps after cruise`; if (!((braking && was === 'cruise') || (n.mode === 'hover' && i - out < 60))) at = -2; }
    });
    expect(at, why).not.toBe(-2); if (at >= 0) parted++;
  }
  cfg.throttleHeavy = heavy; expect(parted).toBeGreaterThan(5);
}, 200000);
