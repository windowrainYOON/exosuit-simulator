// Cars (two levels each) and things on the pavement, as one file: public/city/things.bin. Pictures: street-things.py.
// node street-things.mjs <cars.glb> <folder with the zuujis-cc0 checkouts> <out.bin>   (where meshoptimizer is installed)
// Vertex: int16 x y z (/ 4 m), part / 5 (0 body, 1 front wheel, 2 rear wheel, 3 glass, 4 lamps, 5 the roof light of a cab) | int8 normal, picture | uint16 u v. Index uint16. Cars look along +z.
import { readFileSync, writeFileSync } from 'fs'; import { gzipSync } from 'zlib'; import { MeshoptSimplifier as M } from 'meshoptimizer';
await M.ready; M.useExperimentalFeatures = true;
const [, , CARS, CC, OUT] = process.argv, head = [], parts = []; let at = 0;
const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4, o = at; parts.push(b, Buffer.alloc(pad)); at += b.length + pad; return o; };
const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const local = (n) => { if (n.matrix) return n.matrix; const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], s = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0]; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]; };
/** Every primitive of a glTF in world space. */
function load(j, bins) {
  const get = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], b = bins[v.buffer], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], sz = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType], st = v.byteStride || n * sz, o = (v.byteOffset || 0) + (a.byteOffset || 0), out = new Float64Array(a.count * n); for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) { const p = o + k * st + c * sz; out[k * n + c] = a.componentType === 5126 ? b.readFloatLE(p) : a.componentType === 5125 ? b.readUInt32LE(p) : a.componentType === 5123 ? b.readUInt16LE(p) : b[p]; } return out; };
  const list = [], visit = (i, W, trail) => { const n = j.nodes[i], w = mul(W, local(n)), names = [...trail, n.name ?? '']; if (n.mesh !== undefined) for (const p of j.meshes[n.mesh].primitives) { const P = get(p.attributes.POSITION), N = get(p.attributes.NORMAL), U = get(p.attributes.TEXCOORD_0); for (let k = 0; k < P.length; k += 3) { const [x, y, z] = P.slice(k, k + 3), [a, b, c] = N.slice(k, k + 3); for (let r = 0; r < 3; r++) { P[k + r] = w[r] * x + w[4 + r] * y + w[8 + r] * z + w[12 + r]; N[k + r] = w[r] * a + w[4 + r] * b + w[8 + r] * c; } const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; for (let r = 0; r < 3; r++) N[k + r] /= l; } list.push({ names: names.join('/'), mat: j.materials[p.material].name, P, N, U, I: get(p.indices) }); } for (const c of n.children ?? []) visit(c, w, names); };
  for (const r of j.scenes[j.scene ?? 0].nodes) visit(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], []); return list;
}
/** Fewer triangles, keeping pictures and creases in place. */
function less(m, tris) {
  const n = m.P.length / 3, A = new Float32Array(n * 5); for (let i = 0; i < n; i++) A.set([m.N[i * 3], m.N[i * 3 + 1], m.N[i * 3 + 2], m.U[i * 2], m.U[i * 2 + 1]], i * 5);
  if (m.I.length / 3 <= tris) return m;
  let [I] = M.simplifyWithAttributes(Uint32Array.from(m.I), Float32Array.from(m.P), 3, A, 5, [0.35, 0.35, 0.35, 0.5, 0.5], null, tris * 3, 1, []); if (I.length / 3 > tris * 1.35) [I] = M.simplifyWithAttributes(I, Float32Array.from(m.P), 3, A, 5, [0.1, 0.1, 0.1, 0.1, 0.1], null, tris * 3, 1, ['Permissive', 'Prune']);
  return { ...m, I };
}
function write(name, level, list, more = {}) {
  const P = [], N = [], U = [], I = [];
  for (const { m, part, pic } of list) { const seen = new Map(); for (const i of m.I) { if (!seen.has(i)) { seen.set(i, P.length / 4); for (let r = 0; r < 3; r++) P.push(Math.round(Math.max(-1, Math.min(1, m.P[i * 3 + r] / 4)) * 32767)); P.push(Math.round((part / 5) * 32767)); for (let r = 0; r < 3; r++) N.push(Math.round(m.N[i * 3 + r] * 127)); N.push(pic); const f = (v) => Math.round((v < 0 || v > 1 ? ((v % 1) + 1) % 1 : v) * 65535); U.push(f(m.U[i * 2]), f(m.U[i * 2 + 1])); } I.push(seen.get(i)); } }
  if (P.length / 4 > 65535) throw new Error('too many');
  head.push({ name, level, n: P.length / 4, i: I.length, ...more, p: put(Int16Array.from(P)), a: put(Int8Array.from(N)), u: put(Uint16Array.from(U)), x: put(Uint16Array.from(I)) });
  console.log(name, level, I.length / 3, 'triangles', P.length / 4, 'vertices', JSON.stringify(more));
}
// ---- cars. Pictures: 0-4 bodies, 5 the wheels (2 x 2, in this order; pickup and SUV share one), 6 lamps
const glb = readFileSync(CARS), jl = glb.readUInt32LE(12), J = JSON.parse(glb.subarray(20, 20 + jl)), all = load(J, [glb.subarray(20 + jl + 8)]), W = [];
for (const [pic, [name, body, wheel]] of [['sedan', 'Sedan Body', 'Wheel_A'], ['suv', 'SUV Body', null], ['hatchback', 'Hatchback Body', 'Wheel_B'], ['minivan', 'minivan body', 'Wheel_D'], ['pickup', 'Pickup Body', 'Wheel_E']].entries()) {
  const mine = all.filter((m) => m.names.includes(body)), c = [0, 0]; if (!mine.length) { console.log([...new Set(all.map((m) => m.names.split('/').at(-2)))]); throw new Error(name); }
  const B = mine.find((m) => /^Body/.test(m.mat)); let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (let i = 0; i < B.P.length; i += 3) for (const [k, r] of [[0, 0], [1, 2]]) { lo[k] = Math.min(lo[k], B.P[i + r]); hi[k] = Math.max(hi[k], B.P[i + r]); } c[0] = (lo[0] + hi[0]) / 2; c[1] = (lo[1] + hi[1]) / 2;
  const wheels = all.filter((m) => /Wheel_/.test(m.names) && /^Whee[lk]/.test(m.mat) && (() => { let x = 0, z = 0; const n = m.P.length / 3; for (let i = 0; i < m.P.length; i += 3) { x += m.P[i] / n; z += m.P[i + 2] / n; } return Math.hypot(x - c[0], z - c[1]) < 2.1; })()); if (wheels.length !== 4) throw new Error(name + ' wheels ' + wheels.length);
  // they stand in a ring looking at its middle: turn each to look along +z
  const mid = (m) => { const o = [0, 0, 0], n = m.P.length / 3; for (let i = 0; i < m.P.length; i++) o[i % 3] += m.P[i] / n; return o; };
  const a = Math.atan2(-c[0], -c[1]), s = Math.sin(a), k = Math.cos(a), turn = (m) => { const f = (V, x, z) => { for (let i = 0; i < V.length; i += 3) { const X = V[i] - x, Z = V[i + 2] - z; V[i] = X * k - Z * s; V[i + 2] = X * s + Z * k; } }; f(m.P, c[0], c[1]); f(m.N, 0, 0); };
  [...mine, ...wheels].forEach(turn); const w = wheels.map(mid), zf = w.filter((q) => q[2] > 0).map((q) => q[2]), zr = w.filter((q) => q[2] < 0).map((q) => q[2]), y = w[0][1]; let low = 1e9; for (const m of wheels) for (let i = 1; i < m.P.length; i += 3) low = Math.min(low, m.P[i]); for (const m of [...mine, ...wheels]) for (let i = 1; i < m.P.length; i += 3) m.P[i] -= low;
  const wm = wheels[0].mat; if (!W.includes(J.materials.find((m) => m.name === wm).pbrMetallicRoughness.baseColorTexture.index)) W.push(J.materials.find((m) => m.name === wm).pbrMetallicRoughness.baseColorTexture.index); const wi = W.indexOf(J.materials.find((m) => m.name === wm).pbrMetallicRoughness.baseColorTexture.index);
  for (const m of wheels) for (let i = 0; i < m.U.length; i += 2) { m.U[i] = (Math.max(0.004, Math.min(0.996, m.U[i])) + (wi % 2)) / 2; m.U[i + 1] = (Math.max(0.004, Math.min(0.996, m.U[i + 1])) + Math.floor(wi / 2)) / 2; }
  const B2 = B.P; let L = [1e9, -1e9]; for (let i = 2; i < B2.length; i += 3) L = [Math.min(L[0], B2[i]), Math.max(L[1], B2[i])];
  const meta = { axle: [(zf[0] + zf[1]) / 2, (zr[0] + zr[1]) / 2, y - low], len: L, tex: [B.mat, W[wi]] };
  let top = 0; for (let i = 0; i < B2.length; i += 3) if (Math.abs(B2[i]) < 0.3 && Math.abs(B2[i + 2]) < 0.4) top = Math.max(top, B2[i + 1]);
  const sign = []; if (name === 'sedan') { const q = { P: [], N: [], U: [], I: [] }; for (const [n, u, v] of [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]]]) { const b = q.P.length / 3; for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const c = [0, 1, 2].map((r) => n[r] + u[r] * e + v[r] * f), k = c[1] > 0 ? 0.86 : 1; q.P.push(c[0] * 0.33 * k, top + 0.07 + c[1] * 0.075, c[2] * 0.1 * k - 0.05); q.N.push(...n); q.U.push(0.5 + e * 0.4, 0.5 + f * 0.4); } q.I.push(b, b + 1, b + 2, b, b + 2, b + 3); } sign.push({ m: q, part: 5, pic: 6 }); }
  for (const [level, t] of [[0, [1900, 130, 130, 150]], [1, [230, 26, 12, 12]]]) write(name, level, [...mine.map((m) => (/^Body/.test(m.mat) ? { m: less(m, t[0]), part: 0, pic } : /^Glass/.test(m.mat) ? { m: less(m, t[1]), part: 3, pic } : { m: less(m, t[2]), part: 4, pic: 6 })), ...wheels.map((m) => ({ m: less(m, t[3]), part: mid(m)[2] > 0 ? 1 : 2, pic: 5 })), ...sign], meta);
}
console.log('wheel pictures', W);
// ---- things. Pictures 0-5 of their own set; the lamp's bulb is part 4, its glass is left out
for (const [pic, [name, dir, keep, tris]] of [['hydrant', 'polyhaven-models-industrial-and-infrastructure/fire_hydrant', /^(?!.*aged)/, 900], ['can', 'polyhaven-models-containers-and-storage/metal_trash_can', /^(?!.*rust)/, 700], ['bag', 'polyhaven-models-containers-and-storage/trashbag', /./, 420], ['box', 'polyhaven-models-industrial-and-infrastructure/utility_box_01', /./, 420], ['barrier', 'polyhaven-models-industrial-and-infrastructure/concrete_road_barrier_02', /./, 420], ['lamp', 'polyhaven-models-lighting/street_lamp_01', /^(?!.*glass)/, 1500]].entries()) {
  const d = `${CC}/${dir}/1k/`, j = JSON.parse(readFileSync(`${d}${dir.split('/')[1]}_1k.gltf`)), l = load(j, j.buffers.map((b) => readFileSync(d + b.uri))).filter((m) => keep.test(m.mat)), sum = l.reduce((a, m) => a + m.I.length / 3, 0);
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const m of l) for (let i = 0; i < m.P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.P[i]); hi[i % 3] = Math.max(hi[i % 3], m.P[i]); }
  for (const m of l) for (let i = 0; i < m.P.length; i += 3) { m.P[i] -= (lo[0] + hi[0]) / 2; m.P[i + 1] -= lo[1]; m.P[i + 2] -= (lo[2] + hi[2]) / 2; }
  write(name, 2, l.map((m) => ({ m: less(m, Math.max(40, Math.round((tris * m.I.length) / 3 / sum))), part: /bulb/.test(m.mat) ? 4 : 0, pic })), { size: hi.map((v, i) => +(v - lo[i]).toFixed(2)) });
}
const h = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc((4 - (h.length % 4)) % 4, 32), n = Buffer.alloc(4); n.writeUInt32LE(h.length + pad.length);
const out = gzipSync(Buffer.concat([n, h, pad, ...parts]), { level: 9 }); writeFileSync(OUT, out); console.log(out.length, 'bytes');
