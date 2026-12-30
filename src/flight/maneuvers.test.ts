import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Euler } from 'three';
import { DT, Suit, ZERO_INPUT } from './index';
import { document, MANEUVERS } from './maneuvers';

describe('every manoeuvre on the list can be flown as it says', () => {
  for (const [k, l] of Object.entries(MANEUVERS())) for (const m of l) it(`${k}: ${m.name}`, () => {
    const s = new Suit(), a = m.start; s.pos.set(0, a.y, 0); s.mode = a.mode; s.vel.set(0, a.vy ?? 0, a.v ?? 0); if (a.mode === 'cruise') s.q.setFromEuler(new Euler(Math.PI / 2, 0, 0)); if (a.mode === 'ground') s.onGround = true;
    if (a.climb) { s.vel.set(0, a.v!, 0); s.q.identity(); s.vClimb = true; } if (m.name.startsWith('벽')) s.obstacles = [{ x: 0, z: 90, hx: 15, hz: 10, h: 80 }];
    const s0 = { x: s.pos.x, y: s.pos.y, z: s.pos.z, heading: s.heading, v: s.vel.length() }; let ok = false;
    for (const [t, hands, ask] of m.fly) { if (ask) s.ask = ask; for (let i = 0; i < t / DT; i++) { s.step({ ...ZERO_INPUT, ...hands }); ok ||= m.done(s, s0); } }
    expect(ok, `ends ${s.mode} v ${s.vel.length().toFixed(1)} y ${s.pos.y.toFixed(1)} look ${s.look.toFixed(2)} head ${s.heading.toFixed(2)} bank ${s.bank.toFixed(2)}`).toBe(true);
  });
});
it('docs/maneuvers.md says the same (npm run maneuvers writes it)', () => {
  const f = 'docs/maneuvers.md'; if (import.meta.env.WRITE_DOCS) writeFileSync(f, document()); expect(existsSync(f) && readFileSync(f, 'utf8')).toBe(document());
});
