// jumbo.bin (jumbo.py, even.py) -> public/sky/jumbo.bin.gz (small numbers, three levels of detail) and jumbo.json (its solid boxes).
// node pack.mjs <jumbo.bin> <public/sky> <folder with node_modules/meshoptimizer>

import { readFileSync, writeFileSync } from 'node:fs'; import { gzipSync } from 'node:zlib'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const [, , src, out, lib] = process.argv, { MeshoptSimplifier: S } = await import(pathToFileURL(createRequire(lib + '/x.js').resolve('meshoptimizer')).href); await S.ready;
const f = readFileSync(src), b = f.buffer.slice(f.byteOffset, f.byteOffset + f.length), hn = new DataView(b).getUint32(0, true), h = JSON.parse(Buffer.from(b, 4, hn)); let o = 4 + hn; const { nv, ni } = h;
const P = new Float32Array(b.slice(o, (o += nv * 12))), N = new Int8Array(b.slice(o, (o += nv * 4))), U = new Float32Array(b.slice(o, (o += nv * 8))), L = new Uint8Array(b.slice(o, (o += (nv * 2 + 3) & ~3))).slice(0, nv * 2), I = new Uint32Array(b.slice(o, o + ni * 4));
let u0 = Infinity, u1 = -Infinity; for (const v of U) { u0 = Math.min(u0, v); u1 = Math.max(u1, v); } console.log('uv', u0, u1);
const A = new Float32Array(nv * 5); for (let i = 0; i < nv; i++) { A[i * 5] = N[i * 4] / 127; A[i * 5 + 1] = N[i * 4 + 1] / 127; A[i * 5 + 2] = N[i * 4 + 2] / 127; A[i * 5 + 3] = U[i * 2]; A[i * 5 + 4] = U[i * 2 + 1]; }
const lod = [I]; for (const [t, e] of [[45000, 0.004], [9000, 0.03]]) { let [x, err] = S.simplifyWithAttributes(I, P, 3, A, 5, [0.4, 0.4, 0.4, 3, 3], null, t * 3, e); if (x.length > t * 4) [x, err] = S.simplifySloppy ? [x, err] : [x, err]; console.log('lod', x.length / 3, err); lod.push(x); }
const half = P.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 32767, pos = new Int16Array(nv * 4), uv = new Uint16Array(nv * 2), lit = new Uint8Array(nv * 4); for (let i = 0; i < nv; i++) { for (let k = 0; k < 3; k++) pos[i * 4 + k] = Math.round(P[i * 3 + k] / half); pos[i * 4 + 3] = N[i * 4 + 3]; for (let k = 0; k < 2; k++) uv[i * 2 + k] = Math.round(((U[i * 2 + k] - u0) / (u1 - u0)) * 65535); lit[i * 4] = L[i * 2]; lit[i * 4 + 1] = L[i * 2 + 1]; }
let head = JSON.stringify({ nv, k: half, u: [u0, u1], lod: lod.map((x) => x.length) }); while (head.length % 4) head += ' '; const n4 = Buffer.alloc(4); n4.writeUInt32LE(head.length);
const raw = Buffer.concat([n4, Buffer.from(head), ...[pos, N, uv, lit, ...lod.map((x) => new Uint32Array(x))].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength))]); writeFileSync(`${out}/jumbo.bin.gz`, gzipSync(raw, { level: 9 })); console.log(raw.length, 'bytes');
// solid boxes: points all over the skin, sorted into slices
const body = new Map(), wing = new Map(), fin = new Map(), tail = new Map(), pod = new Map(), put = (m, k, x, y, z) => { const q = m.get(k) ?? [1e9, -1e9, 1e9, -1e9, 1e9, -1e9]; q[0] = Math.min(q[0], x); q[1] = Math.max(q[1], x); q[2] = Math.min(q[2], y); q[3] = Math.max(q[3], y); q[4] = Math.min(q[4], z); q[5] = Math.max(q[5], z); m.set(k, q); };
const EN = [[11.9, 5.9], [21.1, -2.75], [-11.9, 5.9], [-21.1, -2.75]];
for (let t = 0; t < ni; t += 3) { const v = [0, 1, 2].map((k) => I[t + k] * 3), kind = Math.round(N[I[t] * 4 + 3] / 8), size = Math.max(Math.hypot(...[0, 1, 2].map((k) => P[v[0] + k] - P[v[1] + k])), Math.hypot(...[0, 1, 2].map((k) => P[v[0] + k] - P[v[2] + k]))), n = Math.min(40, Math.max(1, Math.ceil(size / 0.7)));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const a = i / n, c = j / n, [x, y, z] = [0, 1, 2].map((k) => P[v[0] + k] * (1 - a - c) + P[v[1] + k] * a + P[v[2] + k] * c);
    if (Math.abs(x) < 3.35 && kind !== 1 && kind !== 2 && !(y > 5.2 && z < -22)) { const s = Math.floor(z / 2.5), side = Math.abs(x) < 1.7 ? 0 : 1; put(body, `${s},${side}`, x, y, z); }
    else if (y > 4.2 && Math.abs(x) < 0.9 && z < -20) put(fin, Math.floor(z / 1.5), x, y, z);
    else if (z < -30 && Math.abs(x) > 0.9) put(tail, `${Math.floor(x / 2.4)},${Math.floor(z / 2.4)}`, x, y, z);
    else if (EN.some(([ex, ez]) => Math.abs(x - ex) < 1.75 && z > ez - 7.5 && z < ez + 1 && y < -0.2) && (kind === 2 || kind > 5 || kind === 3)) put(pod, EN.findIndex(([ex, ez]) => Math.abs(x - ex) < 1.75 && z > ez - 7.5 && z < ez + 1), x, y, z);
    else if (Math.abs(x) >= 3.35 && z > -30 && kind === 1) put(wing, `${Math.floor(x / 2.4)},${Math.floor(z / 2.4)}`, x, y, z); } }
const B = [], add = (q, up = 0) => B.push([(q[0] + q[1]) / 2, (q[4] + q[5]) / 2, Math.max(0.15, (q[1] - q[0]) / 2), Math.max(0.15, (q[5] - q[4]) / 2), q[3] - up, q[2]].map((v) => Math.round(v * 100) / 100));
for (const q of body.values()) add(q, 0.05); for (const m of [wing, fin, tail, pod]) for (const q of m.values()) add(q); console.log('boxes', B.length, [body, wing, fin, tail, pod].map((m) => m.size)); writeFileSync(`${out}/jumbo.json`, JSON.stringify(B));

// its top side as heights every 0.4 m (cm, -32768: nothing there), for hands and feet
const G = 0.4, NX = 173, NZ = 195, X0 = -34.4, Z0 = -43, top = new Int16Array(NX * NZ).fill(-32768);
for (let t = 0; t < ni; t += 3) { const v = [0, 1, 2].map((k) => I[t + k] * 3), a = v.map((q) => [P[q], P[q + 1], P[q + 2]]), i0 = Math.ceil((Math.min(...a.map((q) => q[0])) - X0) / G), i1 = Math.floor((Math.max(...a.map((q) => q[0])) - X0) / G), j0 = Math.ceil((Math.min(...a.map((q) => q[2])) - Z0) / G), j1 = Math.floor((Math.max(...a.map((q) => q[2])) - Z0) / G), D = (a[1][2] - a[2][2]) * (a[0][0] - a[2][0]) + (a[2][0] - a[1][0]) * (a[0][2] - a[2][2]); if (Math.abs(D) < 1e-9) continue;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const x = X0 + i * G, z = Z0 + j * G, l = ((a[1][2] - a[2][2]) * (x - a[2][0]) + (a[2][0] - a[1][0]) * (z - a[2][2])) / D, m = ((a[2][2] - a[0][2]) * (x - a[2][0]) + (a[0][0] - a[2][0]) * (z - a[2][2])) / D; if (l < 0 || m < 0 || l + m > 1) continue; const y = Math.round((l * a[0][1] + m * a[1][1] + (1 - l - m) * a[2][1]) * 100); if (y > top[j * NX + i]) top[j * NX + i] = y; } }
writeFileSync(`${out}/skin.bin`, Buffer.from(top.buffer)); console.log('skin', top.filter((v) => v > -32768).length);
