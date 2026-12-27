import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { readCity } from '../city/data';
import { breakUp, fall, makeWreck } from './fall';
import { type Box, filmStart, fly, makeDrone, onRoad, pickGoal, SPEC, start, type Star, station, World, wrap } from './fly';
import { rng } from '../../effect/common';

const boxes: Box[] = (() => { const b = readFileSync('public/city/nyc.bin'); return [...readCity(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)]; })();
const gridOf = (l: Box[]) => { const g = new Map<number, Box[]>(); for (const b of l) for (let i = Math.floor((b.x - b.hx) / 100); i <= Math.floor((b.x + b.hx) / 100); i++) for (let j = Math.floor((b.z - b.hz) / 100); j <= Math.floor((b.z + b.hz) / 100); j++) { const k = i * 65536 + j, q = g.get(k); if (q) q.push(b); else g.set(k, [b]); } return g; };
const roads = (() => { // as main.ts reads them
  const b = readFileSync('public/maps/manhattan-roads.bin'), rb = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), n = new Uint32Array(rb, 0, 1)[0], nd = new Int16Array(rb, 4, n * 2), ed = new Uint32Array(rb, 4 + n * 4);
  const r = { x: [] as number[], z: [] as number[], adj: [] as number[][] }; for (let i = 0; i < n; i++) { r.x.push(nd[i * 2] / 2); r.z.push(nd[i * 2 + 1] / 2); r.adj.push([]); }
  for (let i = 0; i < ed.length; i += 2) { r.adj[ed[i]].push(ed[i + 1]); r.adj[ed[i + 1]].push(ed[i]); } return r;
})();
const city = new World(gridOf(boxes), roads), empty = new World(new Map()), dt = 1 / 60, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const star = (p = V(0, 60, 0), v = V()): Star => ({ pos: p, vel: v, eye: p.clone().add(V(0, 1, -5)), look: 0, rise: 0 });

describe('rounds over the city', () => {
  for (const model of ['quad', 'lifter', 'courier', 'taxi'] as const) it(model, () => {
    const rnd = rng(5), S = SPEC[model], s = star(V(0, 60, 0)); let bad = 0, n = 0, minV = 1e9, maxV = 0, side = 0, maxBank = 0, stops = 0, jump = 0, moved = 0;
    for (let k = 0; k < 14; k++) {
      const d = makeDrone(model, k), p = V(); do { p.set((rnd() - 0.5) * 3000, S.low + rnd() * (S.high - S.low), (rnd() - 0.5) * 3000); } while (city.hit(p.x, p.y, p.z, S.r + 20));
      start(d, p, rnd() * 6.28, rnd); pickGoal(d, city, s.pos, rnd); const was = d.pos.clone();
      for (let t = 0; t < 90 * 60; t++) {
        was.copy(d.pos); fly(d, city, s, dt, rnd); n++; if (city.hit(d.pos.x, d.pos.y, d.pos.z, 1)) bad++;
        const v = was.distanceTo(d.pos) / dt; jump = Math.max(jump, v); moved += v * dt; const g = Math.hypot(d.vel.x, d.vel.z); minV = Math.min(minV, g); maxV = Math.max(maxV, d.vel.length()); maxBank = Math.max(maxBank, Math.abs(d.bank)); if (g < 0.5) stops++;
        side = Math.max(side, Math.abs(d.vel.x * Math.cos(d.yaw) - d.vel.z * Math.sin(d.yaw)));
      }
    }
    console.log(model, { inWalls: (bad / n * 100).toFixed(4) + '%', minV: minV.toFixed(1), maxV: maxV.toFixed(1), jump: jump.toFixed(1), side: side.toFixed(2), bank: (maxBank * 57.3).toFixed(0), stopped: (stops / n * 100).toFixed(0) + '%', mean: (moved / n / dt).toFixed(1) });
    expect(bad / n).toBeLessThan(0.0005); expect(maxV).toBeLessThan(S.v * 1.6);
    if (S.style === 'wing') { expect(minV).toBeGreaterThan(S.v * 0.6); expect(side).toBeLessThan(0.01); expect(maxBank).toBeGreaterThan(0.5); expect(maxBank).toBeLessThan(0.9); }
    else expect(stops / n).toBeGreaterThan(0.01);
  });
  it('a bank to the right turns right, a lean forward speeds up', () => {
    const d = makeDrone('courier'), s = star(); start(d, V(0, 150, 0), 0, () => 0.5); d.goal.set(-600, 150, 0); d.bankTo = 0; for (let t = 0; t < 90; t++) fly(d, empty, s, dt, () => 0.5);
    expect(d.pos.x).toBeLessThan(0); expect(V(-1, 0, 0).applyQuaternion(d.quat).y).toBeLessThan(-0.3); expect(V(0, 0, 1).applyQuaternion(d.quat).dot(d.vel.clone().normalize())).toBeGreaterThan(0.999);
    const q = makeDrone('quad'); start(q, V(0, 60, 0), 0, () => 0.5); q.goal.set(0, 60, 400); for (let t = 0; t < 60; t++) fly(q, empty, s, dt, () => 0.5);
    expect(q.vel.z).toBeGreaterThan(2); expect(V(0, 0, 1).applyQuaternion(q.quat).y).toBeLessThan(-0.15);
  });
});

it('ground drones stay on their road, steer round corners and drive at street speed', () => {
  const rnd = rng(3), s = star(); let far = 0, n = 0, bad = 0, vmax = 0, dist = 0, w = 0, turn = 0;
  for (let k = 0; k < 14; k++) {
    let a = 0; do a = Math.floor(rnd() * roads.x.length); while (Math.hypot(roads.x[a], roads.z[a]) > 2500 || !roads.adj[a].length); const d = makeDrone(k % 2 ? 'pod' : 'hauler'), p = V(); onRoad(d, city, a, roads.adj[a][0], rnd);
    for (let t = 0; t < 120 * 60; t++) { p.copy(d.pos); const y = d.yaw; fly(d, city, s, dt, rnd); n++; dist += p.distanceTo(d.pos); vmax = Math.max(vmax, p.distanceTo(d.pos) / dt); turn = Math.max(turn, Math.abs(d.yaw - y) / dt);
      const ax = roads.x[d.from], az = roads.z[d.from], ex = roads.x[d.to] - ax, ez = roads.z[d.to] - az, l = Math.hypot(ex, ez) || 1, u = Math.min(1, Math.max(0, ((d.pos.x - ax) * ex + (d.pos.z - az) * ez) / l / l)), o = Math.hypot(d.pos.x - ax - ex * u, d.pos.z - az - ez * u); w = Math.max(w, o); if (o > 7) far++; if (city.hit(d.pos.x, 1.5, d.pos.z, 1)) bad++; }
  }
  console.log('road', { off: (far / n * 100).toFixed(2) + '%', worst: w.toFixed(1), inWalls: (bad / n * 100).toFixed(2) + '%', vmax: vmax.toFixed(1), mean: (dist / n / dt).toFixed(1), turn: turn.toFixed(2) });
  expect(far / n).toBeLessThan(0.03); expect(vmax).toBeLessThan(14); expect(dist / n / dt).toBeGreaterThan(7);
});

describe('film drone', () => {
  it('comes by itself, then films from 20-60 m in front or beside, out of the path and in sight', () => {
    const rnd = rng(8); let arrive = 0; const st = { n: 0, near: 0, front: 0, ok: 0, r: 0, wall: 0 };
    for (let k = 0; k < 10; k++) {
      const p = V(); do p.set((rnd() - 0.5) * 2500, 30 + rnd() * 90, (rnd() - 0.5) * 2500); while (city.hit(p.x, p.y, p.z, 15)); const s = star(p), d = makeDrone('film', k); s.look = rnd() * 6.28; s.eye.copy(p).add(V(-Math.sin(s.look) * 5, 1, -Math.cos(s.look) * 5)); filmStart(d, city, s, rnd); const d0 = d.pos.distanceTo(p); expect(d0).toBeGreaterThan(230); expect(d0).toBeLessThan(520);
      let at = -1; for (let t = 0; t < 60 * 60; t++) { fly(d, city, s, dt, rnd); const r = d.pos.distanceTo(p); if (at < 0 && r < 60) at = t / 60; if (city.hit(d.pos.x, d.pos.y, d.pos.z, 1)) st.wall++; if (at >= 0 && t / 60 > at + 4) { st.n++; st.r += r; if (r < 16) st.near++; if (r < 62) st.ok++; const a = Math.abs(Math.atan2(Math.sin(Math.atan2(d.pos.x - p.x, d.pos.z - p.z) - s.look), Math.cos(Math.atan2(d.pos.x - p.x, d.pos.z - p.z) - s.look))); if (a > 1.75) st.front++; } }
      arrive = Math.max(arrive, at < 0 ? 99 : at);
    }
    console.log('film', { arrive, mean: (st.r / st.n).toFixed(1), tooNear: st.near / st.n, behind: st.front / st.n, ok: st.ok / st.n, wall: st.wall });
    expect(arrive).toBeLessThan(25); expect(st.near).toBe(0); expect(st.ok / st.n).toBeGreaterThan(0.95); expect(st.front / st.n).toBeLessThan(0.05); expect(st.wall).toBe(0);
  });
  it('keeps up with moderate flight, falls behind a fast one, looks at him', () => {
    for (const [v, far] of [[25, false], [90, true]] as const) { const s = star(V(0, 80, 0), V(0, 0, v)), d = makeDrone('film'); filmStart(d, empty, s, rng(2)); for (let t = 0; t < 25 * 60; t++) { s.pos.z += v * dt; s.eye.copy(s.pos).add(V(0, 1, -6)); fly(d, empty, s, dt, Math.random); } const r = d.pos.distanceTo(s.pos); if (far) expect(r).toBeGreaterThan(200); else { expect(r).toBeLessThan(70); expect(V(0, 0, 1).applyQuaternion(d.head).dot(s.pos.clone().sub(d.pos).normalize())).toBeGreaterThan(0.98); } }
  });
  it('holds still when the player turns to it, and comes round when it is behind him', () => {
    const s = star(), d = makeDrone('film'); start(d, V(0, 60, 36), 0, rng(3)); d.orbit = 1; for (let t = 0; t < 8 * 60; t++) fly(d, empty, s, dt, Math.random);
    const at = () => Math.atan2(d.pos.x - s.pos.x, d.pos.z - s.pos.z); s.look = at(); let off = 0, up = 0; for (let t = 0; t < 3 * 60; t++) { fly(d, empty, s, dt, Math.random); off = Math.max(off, Math.abs(wrap(at() - s.look))); up = Math.max(up, Math.abs((d.pos.y - s.eye.y) / 40)); }
    expect(off).toBeLessThan(0.1); expect(up).toBeLessThan(0.08);
    s.look = wrap(at() + Math.PI); for (let t = 0; t < 6 * 60; t++) fly(d, empty, s, dt, Math.random); expect(Math.abs(wrap(at() - s.look))).toBeLessThan(1.7);
  });
  it('takes a free place when a wall is where it wants to stand', () => { const w = new World(gridOf([{ x: 30, z: 20, hx: 15, hz: 40, h: 120 }])), d = makeDrone('film'), o = V(), s = star(V(0, 40, 0)); d.side = 1; expect(station(d, w, s, o)).toBe(true); expect(w.hit(o.x, o.y, o.z, 3)).toBe(false); });
});

describe('falling', () => {
  for (const m of ['quad', 'lifter', 'courier', 'taxi', 'pod', 'film'] as const) it(m, () => {
    for (const hard of [false, true]) { const d = makeDrone(m), w = makeWreck(), r = rng(4); start(d, V(0, m === 'pod' ? 0 : 200, 0), 0, r); if (m === 'pod') d.vel.set(0, 0, 11); breakUp(w, d, V(0, 0, 1), hard, r); let t = 0, last = w.pos.clone(), j = 0; while (!fall(w, empty, dt) && t < 900) { t++; j = Math.max(j, last.distanceTo(w.pos) / dt); last.copy(w.pos); }
      expect(t / 60).toBeGreaterThan(1.2); expect(t / 60).toBeLessThan(5.1); expect(Number.isFinite(w.quat.x)).toBe(true); expect(j).toBeLessThan(70); if (m === 'pod') { expect(w.pos.y).toBe(0); expect(w.vel.length()).toBeLessThan(1); } else expect(w.pos.y).toBeLessThan(195); }
    const d = makeDrone(m), w = makeWreck(); start(d, V(0, m === 'pod' ? 0 : 12, 0), 0, rng(4)); breakUp(w, d, V(0, 0, 1), false, rng(4)); let t = 0; while (!fall(w, empty, dt)) t++; if (m !== 'pod') { expect(t / 60).toBeLessThan(4); expect(w.pos.y).toBeLessThan(3); }
  });
});
