// The trees close to the suit as real meshes: public/city/trees.bin (4 kinds x 2 levels), from trees.json = window.out of trees-near.html.
// Fewer leaf cards than ez-tree makes, each larger; branches simplified. Run where meshoptimizer is installed: node trees-near.mjs trees.json out.bin
// Vertex: int16 x, y, z (1 = the tree's height), ao | int8 normal, leaf (127) or bark (0) | uint16 u, v (bark: / 8). Index uint16.
import { readFileSync, writeFileSync } from 'fs'; import { gzipSync } from 'zlib'; import { MeshoptSimplifier as M } from 'meshoptimizer';
await M.ready;
const LEVELS = [{ cards: 2100, grow: 1, bark: 1500 }, { cards: 620, grow: 1, bark: 320 }], T = JSON.parse(readFileSync(process.argv[2])), head = [], parts = []; let at = 0;
const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, o = at; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
const nrm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
T.forEach((t, kind) => {
  const all = [...t.b.p, ...t.l.p], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < all.length; i++) { lo[i % 3] = Math.min(lo[i % 3], all[i]); hi[i % 3] = Math.max(hi[i % 3], all[i]); }
  const H = hi[1] - lo[1], c = [(lo[0] + hi[0]) / 2, lo[1] + H * 0.55, (lo[2] + hi[2]) / 2], s = [(hi[0] - lo[0]) / 2, H / 2, (hi[2] - lo[2]) / 2];
  for (const [level, L] of LEVELS.entries()) {
    const P = [], N = [], U = [], I = [];
    const vert = (p, n, u, v, ao, leaf) => { P.push(...[p[0] / H, (p[1] - lo[1]) / H, p[2] / H, ao].map((x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767))); N.push(...n.map((x) => Math.round(x * 127)), leaf ? 127 : 0); U.push(Math.round(Math.max(0, Math.min(1, u)) * 65535), Math.round(Math.max(0, Math.min(1, v)) * 65535)); return P.length / 4 - 1; };
    // bark
    const [idx] = M.simplify(Uint32Array.from(t.b.i), Float32Array.from(t.b.p), 3, L.bark * 3, 1, ['Prune']), seen = new Map();
    for (const i of idx) { if (!seen.has(i)) seen.set(i, vert(t.b.p.slice(i * 3, i * 3 + 3), nrm(t.b.n.slice(i * 3, i * 3 + 3)), (((t.b.u[i * 2] % 8) + 8) % 8) / 8, (((t.b.u[i * 2 + 1] % 8) + 8) % 8) / 8, 0.7, false)); I.push(seen.get(i)); }
    // leaf cards: 4 vertices each, two crossed ones in a row
    const n = t.l.p.length / 12, order = []; let r = 12345; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let q = 0; q < n; q += level ? 1 : 2) order.push([rnd(), q]); order.sort((a, b) => a[0] - b[0]);
    const pick = order.slice(0, level ? L.cards : L.cards / 2).flatMap(([, q]) => (level ? [q] : [q, q + 1])), grow = Math.sqrt(n / pick.length) * (level ? 0.92 : 0.95);
    for (const q of pick) {
      const v = [0, 1, 2, 3].map((k) => t.l.p.slice(q * 12 + k * 3, q * 12 + k * 3 + 3)), m = [0, 1, 2].map((a) => (v[0][a] + v[1][a] + v[2][a] + v[3][a]) / 4), ids = [];
      for (let k = 0; k < 4; k++) {
        const p = v[k].map((x, a) => m[a] + (x - m[a]) * grow), e = p.map((x, a) => (x - c[a]) / s[a]), l = Math.hypot(...e), g = nrm(t.l.n.slice(q * 12 + k * 3, q * 12 + k * 3 + 3)), d = nrm(e);
        ids.push(vert(p, nrm(d.map((x, a) => x + 0.35 * g[a])), t.l.u[q * 8 + k * 2], t.l.u[q * 8 + k * 2 + 1], Math.max(0.25, Math.min(1, l * 0.75 + 0.25 + e[1] * 0.25)), true));
      }
      const base = q * 6, o = t.l.i.slice(base, base + 6).map((x) => ids[x - q * 4]); if (o.some((x) => x === undefined)) throw new Error('card layout'); I.push(...o);
    }
    if (P.length / 4 > 65535) throw new Error('too many');
    head.push({ kind, level, tint: t.tint, leaf: t.leaf, n: P.length / 4, i: I.length, p: put(Int16Array.from(P)), a: put(Int8Array.from(N)), u: put(Uint16Array.from(U)), x: put(Uint16Array.from(I)) });
    console.log(kind, level, 'triangles', I.length / 3, 'vertices', P.length / 4, 'grow', grow.toFixed(2));
  }
});
const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (h.length % 4)) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(h.length + pad.length);
const out = gzipSync(Buffer.concat([n, h, pad, ...parts]), { level: 9 }); writeFileSync(process.argv[3], out); console.log(out.length, 'bytes');
