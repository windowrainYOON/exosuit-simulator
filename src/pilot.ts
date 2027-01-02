// A player for tests (race.test.ts and the page): looks a little ahead along the way of a mission, brakes over a place, comes down on it.
import { over, type Suit } from './flight';
import { Vector3 } from 'three';
import type { Pose } from './missions';
import type { Run } from './race';
import { at as onLine, near, sideOf } from './canyon/line';
import { SIZE, traffic } from './canyon/train';
import { passes, ROCKS, sideAt, through } from './railjobs';

const push = (e: number) => Math.sign(e) * Math.min(1, 0.04 + Math.abs(e * 4) ** 0.6), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (x: number, m = 1) => Math.max(-m, Math.min(m, x));
/** Straight to a place at height `up` over the roofs, then stopped above it, then down (land) or waiting there. */
function visit(s: Suit, x: number, y: number, z: number, land: boolean, up: number, low: boolean, lift = false): Pose { if (lift && land && s.mode === 'hover' && s.pos.y < y + 6 && Math.hypot(x - s.pos.x, z - s.pos.z) > 4) return { lx: -0.5, rx: 0.5 }; // up off the back first
 
  const dx = x - s.pos.x, dz = z - s.pos.z, d = Math.hypot(dx, dz), v = s.vel.length(), hv = Math.hypot(s.vel.x, s.vel.z);
  if (s.mode === 'ground') return d < 8 && land ? {} : { to: 1 };
  if (s.mode === 'cruise') {
    if (s.vClimb) return s.t % 1 < 0.3 ? {} : { ly: 0.5, ry: 0.5 }; /* out of a climb gone upright */ if (s.pitchLatch) return { lx: -0.5, rx: 0.5 }; if (d < 12 + hv * 1.15) return s.t - s.lowT > 0.05 ? {} : { ly: 1, ry: 1 }; // the stop is a flick from neutral
    const e = wrap(Math.atan2(dx, dz) - Math.atan2(s.vel.x, s.vel.z)), rise = Math.asin(cl(s.vel.y / Math.max(v, 1))), pull = cl((Math.atan2(up - s.pos.y, 160) - rise) * 2.4, 0.5), side = push(e), thr = Math.abs(e) > 0.6 ? 0 : cl((Math.min(75, 18 + d * 0.2) - v) * 0.15, 0.8);
    return { ly: -pull, ry: -pull, lx: cl(side - thr), rx: cl(side + thr) };
  }
  const h = s.heading, f = dx * Math.sin(h) + dz * Math.cos(h), l = dx * Math.cos(h) - dz * Math.sin(h), vf = s.vel.x * Math.sin(h) + s.vel.z * Math.cos(h), vl = s.vel.x * Math.cos(h) - s.vel.z * Math.sin(h);
  if (d > 130 && !low) { const e = wrap(Math.atan2(dx, dz) - h); if (s.pos.y < up - 15) return { lx: -1, rx: 1 }; if (Math.abs(e) > 0.3) return { ly: -cl(-e, 0.7), ry: cl(-e, 0.7) }; return { ly: -1, ry: -1 }; }
  const go = cl((cl(f * 0.25, 14) - vf) * 0.12, 0.6), left = cl((cl(l * 0.25, 9) - vl) * 0.12, 0.6), want = lift && !land ? cl((y - s.pos.y) * 0.5, 12) : d < (lift ? 3.4 : 7) || (land && s.pos.y < y + 20 && d < 12 && !lift) ? (land ? -Math.min(20, 1.4 + (s.pos.y - y) * 0.3) : cl((y - s.pos.y) * 0.5, 12)) : 0, climb = cl((want - s.vel.y) * 0.2, 0.55);
  return { ly: -go, ry: -go, lx: cl(left - climb), rx: cl(left + climb) };
}
/** Along the railway beside the wanted car, then ahead of the engine and onto its nose. */
function hunt(r: Run, s: Suit, fast: number): Pose {
  if (r.pushing) return {}; const i = r.gate, car = traffic.cars[i === 0 ? traffic.cars.length - 1 : i <= 4 ? r.marks[i - 1] : 0], goal = traffic.s + car.back - (i === 5 ? 17 : 0), n = near(s.pos.x, s.pos.z), own = n ? n.s : goal + 200, v = s.vel.length(), behind = own - goal, close = i === 5 && behind < 6;
  const q = onLine(own - 12 - v * 0.8), d = sideOf(q), aside = close ? 0 : 10, x = q.p[0] + d[0] * aside, z = q.p[2] + d[2] * aside, y = Math.max(q.p[1] + (close ? 4 : 7), close ? 0 : Math.max(...[0, 20, 40].map((a) => { const w = onLine(own - a); return (s.land?.at(w.p[0] + d[0] * aside, w.p[2] + d[2] * aside) ?? 0) + 7; }))), dx = x - s.pos.x, dz = z - s.pos.z, e = wrap(Math.atan2(dx, dz) - Math.atan2(s.vel.x, s.vel.z));
  if (s.mode !== 'cruise') return s.mode === 'ground' ? { to: 1 } : Math.abs(wrap(Math.atan2(dx, dz) - s.heading)) > 0.4 ? { ly: -cl(-wrap(Math.atan2(dx, dz) - s.heading), 0.7), ry: cl(-wrap(Math.atan2(dx, dz) - s.heading), 0.7) } : { ly: -1, ry: -1 };
  const want = Math.min(fast, traffic.v + cl(behind * 0.3, 40)), rise = Math.asin(cl(s.vel.y / Math.max(v, 1))), pull = cl((Math.atan2(y - s.pos.y, Math.hypot(dx, dz)) - rise) * 2.4, 0.5), side = push(e), thr = cl((want - v) * 0.15, 0.8);
  return s.pitchLatch ? { lx: -0.5, rx: 0.5 } : { ly: -pull, ry: -pull, lx: cl(side - thr), rx: cl(side + thr) };
}
/** Beside the airliner: what he wants against it, plus the air that comes from ahead, is where to point and how fast to go. */
const want = new Vector3(), has = new Vector3();
function beside(s: Suit, x: number, y: number, z: number, v: number): Pose {
  if (s.cling) return s.gripT < 0.8 ? {} : { lx: -1, rx: 1 }; if (s.mode !== 'cruise') return { lx: -1, rx: 1 }; if (s.vClimb) return s.t % 1 < 0.3 ? {} : { ly: 0.5, ry: 0.5 }; if (s.pitchLatch) return { lx: -0.2, rx: 0.2 };
  want.set(x - s.pos.x, y - s.pos.y, z - s.pos.z).setLength(v).sub(s.wind!); const V = s.vel.length(), H = Math.atan2(want.x, want.z), e = wrap(H - Math.atan2(s.vel.x, s.vel.z)), far = Math.hypot(want.x, want.z), rise = Math.asin(cl(s.vel.y / Math.max(V, 1)));
  const pull = cl((cl(Math.atan2(want.y, far), 1) - rise) * 2.2, 0.5), side = push(e), thr = cl((Math.max(20, want.length()) - V) * 0.14, 0.8); return { ly: -pull, ry: -pull, lx: cl(side - thr), rx: cl(side + thr) };
}
const rising = new WeakSet<Suit>(), stick = (v: number) => { const T = [[0, 0], [5.5, 0.15], [7.3, 0.3], [8.6, 0.45], [12.8, 0.6], [18.4, 0.8]], a = Math.abs(v), i = Math.min(T.length - 1, T.findIndex((q) => q[0] >= a) < 0 ? T.length - 1 : Math.max(1, T.findIndex((q) => q[0] >= a))), [v0, s0] = T[i - 1], [v1, s1] = T[i]; return Math.sign(v) * Math.min(0.8, s0 + ((a - v0) / (v1 - v0)) * (s1 - s0)); };
/** Hovering towards a place that moves with (mx, mz) m/s: to its height, then over it (hover does either, never both at once). */
function keep(s: Suit, x: number, y: number, z: number, mx: number, mz: number): Pose {
  if (s.mode === 'ground') return { to: 1 }; if (s.mode === 'cruise') return visit(s, x, y, z, false, y, true);
  const h = s.heading, sn = Math.sin(h), cs = Math.cos(h), dx = x - s.pos.x, dz = z - s.pos.z, d = Math.hypot(dx, dz), up = y - s.pos.y, e = wrap(Math.atan2(mx, mz) - h);
  if (Math.abs(up) > (rising.has(s) ? 0.6 : 1.8)) { rising.add(s); const c = Math.sign(up) * Math.min(0.6, 0.33 + Math.abs(up) * 0.03); return { lx: -c, rx: c }; } rising.delete(s);
  if (Math.hypot(mx, mz) > 1 && Math.abs(e) > 0.5 && d < 60) return { ly: -cl(-e, 0.7), ry: cl(-e, 0.7) };
  const k = Math.min(0.4, 9 / Math.max(d, 1)), wx = mx + dx * k, wz = mz + dz * k, f = wx * sn + wz * cs, l = wx * cs - wz * sn, vf = s.vel.x * sn + s.vel.z * cs, vl = s.vel.x * cs - s.vel.z * sn, go = cl(stick(f) + (f - vf) * 0.03, 0.8), left = cl(stick(l) * 0.8 + (l - vl) * 0.03, 0.6);
  return { ly: -go, ry: -go, lx: left, rx: left };
}
/** One crate after the other: over it, down to it, over the marked car, down to it. */
function carry(r: Run, s: Suit): Pose {
  const g = r.c.m.course![r.gate], on = r.gate % 2 === 1, far = Math.hypot(g.x - s.pos.x, g.z - s.pos.z) , v = on ? traffic.v : 0, foot = on ? g.y - 0.5 : g.y; let m = [0, 0, 0];
  if (on) { const n = near(g.x, g.z), q = onLine(n ? n.s : traffic.s); m = q.d.map((k) => -k * v); }
  if (far > 130) { const t = far / 60; return visit(s, g.x + m[0] * t, foot + 24, g.z + m[2] * t, false, foot + 45, false); }
  return keep(s, g.x, on ? foot + 3 : far > 4 ? Math.max(foot + 9, (s.land?.at(s.pos.x, s.pos.z) ?? 0) + 8) : foot + 3.4, g.z, m[0], m[2]);
}
/** The way of the race: along the line above the ground, before each opening off to one side and down, under it across to the other side, up again. */
const ways = new WeakMap<Run, { p: { x: number; y: number; z: number }[]; i: number }>();
function weave(r: Run, s: Suit): { p: { x: number; y: number; z: number }[]; i: number } {
  let w = ways.get(r); if (w) { const { p } = w; for (; w.i < p.length - 2; w.i++) { const a = p[w.i], b = p[w.i + 1], dx = b.x - a.x, dz = b.z - a.z; if ((s.pos.x - a.x) * dx + (s.pos.z - a.z) * dz < dx * dx + dz * dz) break; } return w; }
  const p: { x: number; y: number; z: number }[] = [{ x: s.pos.x, y: s.pos.y, z: s.pos.z }], put = (q: number, side: number, up: number, free = false) => { const o = onLine(q), d = sideOf(o), x = o.p[0] + d[0] * side, z = o.p[2] + d[2] * side, y = o.p[1] + up; p.push({ x, y: free ? y : Math.max(y, (s.land?.at(x, z) ?? 0) + 12), z }); }; let last = near(s.pos.x, s.pos.z)?.s ?? 0;
  passes().forEach((o) => { const k = sideAt(o, s.land), v = through(k); for (let q = last - 80; q > o + 230; q -= 60) put(q, 0, 16); v.forEach(([a, b, c], i) => { if (i || last - o > 330) put(o + a, b, c, i === 2 || i === 3); }); last = o - 170; });
  w = { p, i: 0 }; ways.set(r, w); return w;
}
/** What the hands do now. fast: m/s on the straights. */
export function pilot(r: Run, s: Suit, fast: number): Pose {
  const c = r.c, at = c.m.start.at!, g = c.m.course!, way = [{ x: at[0], y: c.m.start.y, z: at[1] }, ...g]; if (r.done || r.failed) return {}; if (c.kind === 'train') return hunt(r, s, fast);
  if (s.wind) { const q = g[r.gate]; if (q.kind === 'spot') { const d = Math.hypot(q.x - s.pos.x, q.y - s.pos.y, q.z - s.pos.z), deck = q.mode === 'ground', flat = Math.hypot(q.x - s.pos.x, q.z - s.pos.z); return beside(s, q.x, deck ? q.y + (flat > 12 ? 9 : 1.2) : q.y, q.z, Math.min(fast, 2 + d * 0.45)); } }
  if (c.kind === 'deliver') return carry(r, s);
  if (c.kind === 'escort') { const m = traffic.cars[traffic.cars.length >> 1], q = traffic.place(m), o = onLine(near(q.p[0], q.p[2])?.s ?? traffic.s), d = sideOf(o); return keep(s, q.p[0] + d[0] * 32, q.p[1] + 26, q.p[2] + d[2] * 32, -o.d[0] * traffic.v, -o.d[2] * traffic.v); }
  if (c.kind === 'rocks') { const q = onLine(ROCKS.at[r.gate][0] + 150), d = sideOf(q); return visit(s, q.p[0] + d[0] * 12, Math.max(q.p[1], s.land?.at(q.p[0] + d[0] * 12, q.p[2] + d[2] * 12) ?? 0) + 34, q.p[2] + d[2] * 12, false, q.p[1] + 60, false); }
  if (c.kind === 'bridges') { const w = weave(r, s); return along(s, w.p, w.i, fast, [Math.min(fast, 46), 56]); }
  { const q = g[r.gate]; if (q.kind === 'do') return q.pose!.to ? (s.t % 1.2 < 0.8 ? q.pose! : {}) : (q.pose!.ly ?? 0) > 0 ? (r.t % 1.5 < 0.5 ? {} : q.pose!) : q.pose!; if (q.kind === 'spot') return visit(s, q.x, q.y, q.z, !q.foes && !q.scan, c.map === 'sky' ? q.y + (q.scan ? 0 : 14) : c.kind === 'low' ? q.y + 40 : c.pool ? (c.map === 'canyon' ? 560 : 460) : c.kind === 'search' ? (q.y > 140 || s.pos.y > 200 ? 380 : 150) : Math.max(q.y, c.map === 'canyon' ? 600 : 450), c.id === 'low', c.map === 'sky'); }
  return along(s, way, r.gate, fast);
}
/** Along a line of points, between way[i] and way[i + 1] now. */
function along(s: Suit, way: { x: number; y: number; z: number }[], i: number, fast: number, slow = [30, 48]): Pose {
  const g = way.slice(1), v = s.wind ? over(s, has).length() : s.vel.length(); let left = 8 + v * 0.55, k = i, px = s.pos.x, py = s.pos.y, pz = s.pos.z; const a = way[i];
  // the point `left` m further along the line of the rings, from the nearest point of the present stretch
  { const b = g[k], dx = b.x - a.x, dz = b.z - a.z, u = cl(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz)), q = Math.max(0, u); px = a.x + dx * q; pz = a.z + dz * q; py = a.y + (b.y - a.y) * q; }
  for (; k < g.length; k++) { const b = g[k], d = Math.hypot(b.x - px, b.z - pz); if (d >= left || k === g.length - 1) { const f = d ? left / d : 0; px += (b.x - px) * f; pz += (b.z - pz) * f; py += (b.y - py) * f; break; } left -= d; px = b.x; py = b.y; pz = b.z; }
  const dx = px - s.pos.x, dz = pz - s.pos.z, d = Math.hypot(dx, dz), e = wrap(Math.atan2(dx, dz) - Math.atan2(s.vel.x, s.vel.z));
  // how far the way bends within the next 2.5 s: slower there
  let bend = 0, far = 0, h = Math.atan2(g[i].x - a.x, g[i].z - a.z); for (let j = i; j + 1 < g.length && far < v * 2.4 + 20; j++) { far += Math.hypot(g[j].x - (j === i ? s.pos.x : g[j - 1].x), g[j].z - (j === i ? s.pos.z : g[j - 1].z)); const w = Math.atan2(g[j + 1].x - g[j].x, g[j + 1].z - g[j].z); if (far < v * 2.4 + 20) bend += Math.abs(wrap(w - h)); h = w; }
  const want = bend > 0.45 ? slow[0] : bend > 0.2 ? Math.min(fast, slow[1]) : fast; let p: Pose; if (s.wind) return beside(s, px, py, pz, bend > 0.5 ? Math.min(fast, 38) : fast);
  if (s.mode === 'cruise' && s.pitchLatch) p = { lx: -0.5, rx: 0.5 }; // hands off up and down for a moment, as the card says
  else if (s.mode === 'cruise') { const rise = Math.asin(cl(s.vel.y / Math.max(v, 1))), pull = cl((Math.atan2(py - s.pos.y, d) - rise) * 2.4, 0.5), side = push(e), thr = cl((want - v) * 0.15, 0.8); p = { ly: -pull, ry: -pull, lx: cl(side - thr), rx: cl(side + thr) }; }
  else p = s.mode === 'ground' ? { to: 1 } : { ly: -1, ry: -1, lx: cl((s.pos.y - py) * 0.05, 0.3), rx: cl((py - s.pos.y) * 0.05, 0.3) };
  return p;
}
