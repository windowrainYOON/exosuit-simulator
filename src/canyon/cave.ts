// The cave base in the west wall of the canyon (user, 2027-01-01): an empty base to be searched, not his own. Inside one only walks and runs; rooms are 3 to 10 m high. This file is pure:
// where its rooms are, where one can stand, how the suit is held in it. scripts/canyon/cave makes the rock and what stands in it (public/canyon/cave.bin.gz), cavepicture.ts draws it.
// In the cave: u = into the rock, v = to the right of one who walks in, m from the mouth; h = above its floor.
import { cfg } from '../flight/config';
import type { State } from '../flight/state';

/** Where the mouth is, which way it leads in (rad), how high its floor lies over the river. */
export const MOUTH = { x: 222, z: -240, a: (200 * Math.PI) / 180, y: 13.8 };
const S = Math.sin(MOUTH.a), C = Math.cos(MOUTH.a);
export const inward = (x: number, z: number): [number, number] => { const a = x - MOUTH.x, b = z - MOUTH.z; return [a * S + b * C, -a * C + b * S]; };
export const outward = (u: number, v: number): [number, number] => [MOUTH.x + S * u - C * v, MOUTH.z + C * u + S * v];
/** name, middle, half sizes (an ellipse: round). The plan in the map and the words of the mission use them. */
export const ROOMS: { id: string; name: string; at: [number, number]; half: [number, number]; round?: boolean }[] = [
  { id: 'plaza', name: '광장', at: [62, 0], half: [21, 18], round: true }, { id: 'store', name: '대형 창고', at: [66, 52], half: [26, 15] }, { id: 'hall', name: '회의장', at: [105, 13], half: [10, 10], round: true },
  { id: 'mess', name: '식당', at: [101, -30], half: [9.5, 8] }, { id: 'shop', name: '드론 작업장', at: [112, 44], half: [11, 9] }, { id: 'control', name: '관제실', at: [30, -15], half: [6.5, 5.5] }, { id: 'power', name: '발전실', at: [29, 37], half: [7, 6] },
  { id: 'beds', name: '숙소', at: [64, -34], half: [27, 11.5] },
];
/** The landing ground outside: its middle (u), flat this far and blending into the slope until there; the way from it into the gate: half width, how deep it is cut into the rock. */
export const PAD = { u: -14, flat: 11, edge: 20, half: 4.3, cut: 6.4, top: 6.1, over: 0.09 };
/** The land with the landing ground laid into it. y: as it was. */
export function laid(x: number, z: number, y: number) {
  if (Math.abs(x - MOUTH.x) > 40 || Math.abs(z - MOUTH.z) > 40) return y; const [u, v] = inward(x, z), d = Math.hypot(u - PAD.u, v), k = Math.min(1, Math.max(0, (d - PAD.flat) / (PAD.edge - PAD.flat))), f = MOUTH.y + PAD.over;
  return u > PAD.u && u < PAD.cut && Math.abs(v) < PAD.half + (u < 3 ? 2.2 : 0) ? f : f + (y - f) * k * k * (3 - 2 * k);
}
/** m to the landing ground and the gate (stones and bushes keep off). */
export const offPad = (x: number, z: number) => { const [u, v] = inward(x, z); return Math.min(Math.hypot(u - PAD.u, v) - 12, Math.hypot(Math.max(0, -u - 2, u - 9), Math.max(0, Math.abs(v) - 5))); };
/** Is this place over the cave (seen from above)? */
export const over = (x: number, z: number) => { const [u, v] = inward(x, z); return u > -1 && u < 128 && v > -50 && v < 72; };

/** The one cave, once its file is there. */
export const den: { now: Cave | null } = { now: null };
/** What pack.py wrote, unpacked: a head in JSON, then the blocks it names ([start, how many]). */
export function readCave(b: Uint8Array) {
  const a = b.slice().buffer as ArrayBuffer, n = new DataView(a).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), at = 4 + n;
  const block = <T>(K: { new (b: ArrayBuffer, o: number, n: number): T }, q: [number, number]) => new K(a, at + q[0], q[1]); return { head, block, walk: { ...head.walk, way: block(Uint8Array, head.walk.way), eye: block(Uint8Array, head.walk.eye), roof: block(Uint8Array, head.walk.roof) } as Walk };
}

export type Walk = { u: number; v: number; s: number; nu: number; nv: number; way: Uint8Array; eye: Uint8Array; roof: Uint8Array };
/** m: his half width; from which u on he is inside, and out again; room over the head. */
const BODY = 0.42, IN = 4, OUT = 3.4, HEAD = 0.5;
export class Cave {
  constructor(readonly walk: Walk) {}
  private pick(t: Uint8Array, u: number, v: number) {
    const w = this.walk, a = (u - w.u) / w.s, b = (v - w.v) / w.s, i = Math.floor(a), j = Math.floor(b); if (i < 0 || j < 0 || i >= w.nu - 1 || j >= w.nv - 1) return 0; const p = a - i, q = b - j, o = i * w.nv + j;
    return ((t[o] * (1 - q) + t[o + 1] * q) * (1 - p) + (t[o + w.nv] * (1 - q) + t[o + w.nv + 1] * q) * p) / 16;
  }
  /** m to the next wall or thing that he cannot walk through. */ way(u: number, v: number) { return this.pick(this.walk.way, u, v); }
  /** m from the floor to the rock overhead. */ roof(u: number, v: number) { return this.pick(this.walk.roof, u, v); }
  /** For a camera: m to rock, roof or what stands in the way at its height; outside of the cave nothing counts. */
  room(x: number, y: number, z: number) { const [u, v] = inward(x, z), h = y - MOUTH.y; if (u < 2) return 4; return Math.min((h < 1.75 ? this.way(u, v) : this.pick(this.walk.eye, u, v)) - 0.05, this.roof(u, v) - h - 0.1); }
  /** Can one see from a to b (u, v) at the height of the eyes? */
  sees(a: [number, number], b: [number, number]) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.4); for (let i = 1; i < n; i++) { const u = a[0] + ((b[0] - a[0]) * i) / n; if (u > 5 && this.pick(this.walk.eye, u, a[1] + ((b[1] - a[1]) * i) / n) < 0.1) return false; } return true; }
  /** Is light of the mouth, and the land outside, to be seen from here? */
  open(u: number, v: number) { if (u < 20) return true; if (u > 90) return false; for (const w of [-3, -1.5, 0, 1.5, 3]) if (this.sees([u, v], [5, w])) return true; return false; }
  /** The room one is in, in words. */
  where(u: number, v: number) { for (const r of ROOMS) { const a = (u - r.at[0]) / (r.half[0] + 0.5), b = (v - r.at[1]) / (r.half[1] + 0.5); if (r.round ? a * a + b * b < 1 : Math.abs(a) < 1 && Math.abs(b) < 1) return r; } return null; }

  /** After every move: does he walk in or out, and the walls. On foot only: whoever flies is held off at the gate. */
  hold(s: State) {
    const p = s.pos, [u, v] = inward(p.x, p.z), h = p.y - cfg.comHeight - MOUTH.y, rx = -C, rz = S;
    if (!s.indoors) {
      if (u < 1.5 || u > 12 || Math.abs(v) > 5.2 || h > PAD.top || h < -3) return;
      if (s.mode === 'ground') { if (u > IN) s.indoors = true; else return; }
      else { // flying: no further
        const k = u - 1.5, vn = s.vel.x * S + s.vel.z * C; p.x -= S * k; p.z -= C * k; if (vn > 0) { if (vn > cfg.crashSpeed) { s.crashed = true; s.stun = cfg.hardLandTime; s.mode = 'hover'; } s.vel.x -= S * vn; s.vel.z -= C * vn; } s.barred = true; return;
      }
    }
    if (u < OUT && Math.abs(v) < 9 || u < -3 || u > 130 || h > 14 || h < -3) { s.indoors = false; return; } // out, or put elsewhere
    if (s.mode !== 'ground') { s.mode = 'ground'; s.vel.set(0, s.jumping ? s.vel.y : 0, 0); s.slam = s.autoLand = false; s.rolling = 0; if (h < 0.5) p.y = MOUTH.y + cfg.comHeight * s.up().y; }
    if (s.obstacles.length) s.obstacles = []; // what stands on the land above is none of his business in here
    // out of the walls: along the way that leads away from them
    let a = u, b = v; for (let i = 0; i < 4; i++) {
      const d = this.way(a, b); if (d >= BODY) break; const e = 0.25, gu = this.way(a + e, b) - this.way(a - e, b), gv = this.way(a, b + e) - this.way(a, b - e), l = Math.hypot(gu, gv);
      if (l < 1e-4) { const f = s.free, [fu, fv] = inward(f.x, f.z); if (this.way(fu, fv) > 0.1) { a = fu; b = fv; } break; } a += (gu / l) * (BODY - d); b += (gv / l) * (BODY - d);
    }
    const du = a - u, dv = b - v, m = Math.hypot(du, dv);
    if (m > 1e-5) { const nx = (S * du + rx * dv) / m, nz = (C * du + rz * dv) / m, vn = s.vel.x * nx + s.vel.z * nz; p.x += nx * m; p.z += nz * m; if (vn < 0) { s.vel.x -= nx * vn; s.vel.z -= nz * vn; } }
    if (this.way(a, b) > 0.2) s.free.copy(p);
    const top = MOUTH.y + this.roof(a, b) - HEAD; if (p.y > top && s.jumping) { p.y = top; s.vel.y = Math.min(s.vel.y, 0); }
  }
  /** The shortest way on foot, as points (u, v), or null: for the test, the plan and the one who has lost his way. */
  route(from: [number, number], to: [number, number], wide = BODY): [number, number][] | null {
    const w = this.walk, st = 2, nu = Math.floor(w.nu / st), nv = Math.floor(w.nv / st), id = (p: [number, number]) => Math.round((p[0] - w.u) / w.s / st) * nv + Math.round((p[1] - w.v) / w.s / st), pt = (k: number): [number, number] => [w.u + Math.floor(k / nv) * st * w.s, w.v + (k % nv) * st * w.s], free = (k: number) => { const [u, v] = pt(k); return this.way(u, v) >= wide; };
    const near = ([pu, v0]: [number, number]) => { const p = [Math.max(pu, 0), pu < 0 ? 0 : v0]; let k0 = -1, d0 = 9; const i = Math.round((p[0] - w.u) / w.s / st), j = Math.round((p[1] - w.v) / w.s / st); for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) { const k = (i + a) * nv + j + b, d = Math.hypot(a, b); if (i + a >= 0 && j + b >= 0 && i + a < nu && j + b < nv && d < d0 && free(k)) d0 = d, k0 = k; } return k0; };
    const a = near(from), b = near(to); if (a < 0 || b < 0) return null; const back = new Int32Array(nu * nv).fill(-1), D = new Float32Array(nu * nv).fill(1e9), Q: number[][] = [[a]]; D[a] = 0; back[a] = a; // (buckets of one metre)
    for (let q = 0; q < Q.length; q++) for (const k of Q[q] ?? []) { if (D[k] < q - 1e-6) continue; if (k === b) { const o: [number, number][] = [to]; for (let c = b; c !== a; c = back[c]) o.push(pt(c)); return o.reverse(); }
      const i = Math.floor(k / nv), j = k % nv; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) { const n = (i + x) * nv + j + y; if ((!x && !y) || i + x < 0 || j + y < 0 || i + x >= nu || j + y >= nv || !free(n)) continue; const d = D[k] + Math.hypot(x, y) * (1 + 0.5 * Math.max(0, 0.9 - this.way(...pt(n)))); if (d < D[n] - 1e-6) { D[n] = d; back[n] = k; (Q[Math.floor(d)] ??= []).push(n); } } }
    return null;
  }
}
