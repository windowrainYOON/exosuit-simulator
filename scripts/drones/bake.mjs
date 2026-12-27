// Builds public/models/drones.bin.gz: node scripts/drones/bake.mjs   (Node 22+: reads the .ts files directly)
// Own models: models.ts. Library models (lib/): "drone" and "EVTOL", (c) 2026 amvlab, CC BY 4.0,
// https://github.com/amvlab/aircraft-models - changed: scaled, simplified, texture turned into vertex colours, rotors separated.
import fs from 'node:fs'; import zlib from 'node:zlib'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { execFileSync } from 'node:child_process';
import * as THREE from 'three';
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import * as M from './models.ts'; import { LAYER } from './build.ts';
await S.ready; const here = path.dirname(fileURLToPath(import.meta.url)), F32 = (a, k) => new THREE.Float32BufferAttribute(a, k);

/** Library GLB -> triangles with one colour each, split into connected parts. */
function readLib(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), B = b.subarray(28 + n), T = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const acc = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), t = T[a.componentType]; return new t(B.buffer.slice(B.byteOffset + o, B.byteOffset + o + a.count * k * t.BYTES_PER_ELEMENT)); };
  const p = j.meshes[0].primitives[0], im = j.bufferViews[j.images[0].bufferView], tmp = '/tmp/drone-tex.img'; fs.writeFileSync(tmp, B.subarray(im.byteOffset ?? 0, (im.byteOffset ?? 0) + im.byteLength));
  const px = execFileSync('ffmpeg', ['-v', 'error', '-i', tmp, '-vf', 'scale=512:512', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1e8 });
  const P = acc(p.attributes.POSITION), N = acc(p.attributes.NORMAL), U = acc(p.attributes.TEXCOORD_0), I = acc(p.indices), q = j.nodes[0].rotation, sc = j.nodes[0].scale[0], m = new THREE.Matrix4().compose(new THREE.Vector3(), new THREE.Quaternion(...q), new THREE.Vector3(1, 1, 1).multiplyScalar(Math.abs(sc)));
  const v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), pos = [], nor = []; for (let i = 0; i < P.length; i += 3) { v.fromArray(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z); v.fromArray(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); }
  const par = new Map(), key = (i) => pos.slice(i * 3, i * 3 + 3).map((x) => x.toFixed(4)).join(), f = (a) => { while (par.get(a) !== a) a = par.get(a); return a; };
  for (const i of I) if (!par.has(key(i))) par.set(key(i), key(i));
  for (let t = 0; t < I.length; t += 3) { const a = f(key(I[t])); for (const k of [1, 2]) par.set(f(key(I[t + k])), a); }
  const parts = new Map(); for (let t = 0; t < I.length; t += 3) { const k = f(key(I[t])); let r = parts.get(k); if (!r) parts.set(k, (r = [])); r.push(I[t], I[t + 1], I[t + 2]); }
  const colour = (a, b, c) => { const s = [0, 0, 0]; let n = 0; for (const [x, y, z] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]]) { const w = x + y + z, u = (U[a * 2] * x + U[b * 2] * y + U[c * 2] * z) / w, t = (U[a * 2 + 1] * x + U[b * 2 + 1] * y + U[c * 2 + 1] * z) / w, o = (Math.min(511, Math.floor((((t % 1) + 1) % 1) * 512)) * 512 + Math.min(511, Math.floor((((u % 1) + 1) % 1) * 512))) * 3; for (let k = 0; k < 3; k++) s[k] += px[o + k]; n++; } return s.map((x) => x / n / 255); };
  return { pos, nor, colour, parts: [...parts.values()] };
}
/** One library model, near or far. place: matrix to game space; rotor(size, centre): axis if the part is a blade; style(colour, part): look. */
function lib(file, place, rotor, style, budget, far) {
  const L = readLib(file), out = { position: [], normal: [], uv: [], color: [], surf: [], pivot: [], axis: [] }, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(place), box = new THREE.Box3(), size = new THREE.Vector3(), mid = new THREE.Vector3(), flip = place.determinant() < 0;
  const pos = [], nor = []; for (let i = 0; i < L.pos.length; i += 3) { v.fromArray(L.pos, i).applyMatrix4(place); pos.push(v.x, v.y, v.z); v.fromArray(L.nor, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); }
  const blades = [], infos = L.parts.map((I) => { box.makeEmpty(); for (const i of I) box.expandByPoint(v.fromArray(pos, i * 3)); box.getSize(size); box.getCenter(mid); const r = rotor(size, mid, I.length / 3); const o = { I, size: size.clone(), mid: mid.clone(), axis: r }; if (r) blades.push(o); return o; });
  // blades of one rotor share a hub: the mean of the blades that lie close together
  const hubs = []; for (const q of blades) { const h = hubs.find((h) => h.at.distanceTo(q.mid) < h.reach); if (h) h.list.push(q); else hubs.push({ at: q.mid.clone(), reach: Math.max(q.size.x, q.size.y, q.size.z) * 1.7, list: [q] }); }
  hubs.forEach((h, k) => { h.at.set(0, 0, 0); h.list.forEach((q) => h.at.addScaledVector(q.mid, 1 / h.list.length)); h.list.forEach((q) => { q.hub = h; }); h.rate = (h.at.x * (Math.abs(h.at.z) > 0.01 ? Math.sign(h.at.z) : 1) > 0 ? 1 : -1) * 40; });
  if (far) { // the light version: everything but the blades as one lump
    const body = infos.filter((q) => !q.hub).flatMap((q) => q.I), w = new Map(), re = body.map((i) => { const k = pos.slice(i * 3, i * 3 + 3).map((x) => x.toFixed(3)).join(); if (!w.has(k)) w.set(k, i); return w.get(k); });
    const [r] = S.simplifySloppy(new Uint32Array(re), new Float32Array(pos), 3, null, budget * 3, 0.5); infos.splice(0, infos.length, ...infos.filter((q) => q.hub), { I: body, lump: [...r], size: new THREE.Vector3(9, 9, 9), mid, hub: null });
  }
  const total = L.parts.reduce((a, I) => a + I.length / 3, 0);
  for (const q of infos) {
    if (far && !q.hub && Math.max(q.size.x, q.size.y, q.size.z) < 0.9) continue;
    let I = q.I; const n = I.length / 3, ratio = Math.min(1, budget / total), want = q.hub ? (far ? 8 : 30) : Math.max(12, Math.round(n * ratio));
    if (q.lump) I = q.lump; else if (n > want) { // attribute-free: weld first so the shape stays closed
      const w = new Map(), re = I.map((i) => { const k = pos.slice(i * 3, i * 3 + 3).map((x) => x.toFixed(3)).join(); if (!w.has(k)) w.set(k, i); return w.get(k); }).filter((_, i) => true), src = new Uint32Array(re), P = new Float32Array(pos);
      const [r] = S.simplify(src, P, 3, want * 3, 0.06); I = [...r];
    }
    // colours were read on the original corners; the welded corner keeps the normal of its first copy, so recompute creased normals
    let g = new THREE.BufferGeometry(); const tri = []; for (let t = 0; t < I.length; t += 3) for (const k of flip ? [0, 2, 1] : [0, 1, 2]) tri.push(...pos.slice(I[t + k] * 3, I[t + k] * 3 + 3));
    if (!tri.length) continue; g.setAttribute('position', F32(tri, 3)); const { toCreasedNormals } = CN; g = toCreasedNormals(g, 0.75);
    // colour of the nearest original triangle
    const cen = []; for (let t = 0; t < q.I.length; t += 3) { const [a, b, c] = q.I.slice(t, t + 3); cen.push([0, 1, 2].map((k) => (pos[a * 3 + k] + pos[b * 3 + k] + pos[c * 3 + k]) / 3).concat(L.colour(a, b, c)).concat([0, 1, 2].map((k) => nor[a * 3 + k]))); }
    const G = g.getAttribute('position'), N = g.getAttribute('normal'), A = [0, 0, 0], e = new THREE.Vector3(), f = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i < G.count; i += 3) {
      for (let k = 0; k < 3; k++) A[k] = (G.getComponent(i, k) + G.getComponent(i + 1, k) + G.getComponent(i + 2, k)) / 3;
      o.fromBufferAttribute(G, i); e.fromBufferAttribute(G, i + 1).sub(o); f.fromBufferAttribute(G, i + 2).sub(o); e.cross(f); const area = e.length(); if (area < 1e-7) continue; e.normalize();
      let best = 1e9, c = cen[0]; for (const z of cen) { const d = (z[0] - A[0]) ** 2 + (z[1] - A[1]) ** 2 + (z[2] - A[2]) ** 2 + 0.05 * (1 - (z[6] * e.x + z[7] * e.y + z[8] * e.z)); if (d < best) best = d, c = z; }
      const st = style(new THREE.Color().setRGB(c[3], c[4], c[5], THREE.SRGBColorSpace), q, A), C = new THREE.Color(st.c), s = st.size ?? 2.2, ax = Math.abs(e.x), ay = Math.abs(e.y), az = Math.abs(e.z);
      for (let k = 0; k < 3; k++) {
        const x = G.getX(i + k), y = G.getY(i + k), z = G.getZ(i + k), [U, V] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
        out.position.push(x, y, z); out.normal.push(N.getX(i + k), N.getY(i + k), N.getZ(i + k)); out.uv.push(U / s, V / s); out.color.push(C.r, C.g, C.b, st.paint ?? 0); out.surf.push(st.layer ?? LAYER.plain, st.rough ?? 0.5, st.metal ?? 0, st.glow ?? 0);
        const h = q.hub; out.pivot.push(h ? h.at.x : 0, h ? h.at.y : 0, h ? h.at.z : 0, h ? h.rate : 0); out.axis.push(...(h ? q.axis : [0, 1, 0]));
      }
    }
  }
  const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(out)) g.setAttribute(k, F32(a, { uv: 2, color: 4, surf: 4, pivot: 4 }[k] ?? 3)); return mergeVertices(g, 1e-4);
}
const CN = await import('three/addons/utils/BufferGeometryUtils.js');
/** Adds an own part to a library model (lamps). */
const join = (a, b) => (b.index.count ? CN.mergeGeometries([a, b]) : a);
import { Builder, st } from './build.ts';
const lamps = (list) => { const b = new Builder(true); for (const [x, y, z, c, k, s] of list) b.at(x, y, z).box(s ?? 0.14, s ?? 0.12, s ?? 0.14, st(c, { glow: k }), 0); return list.length ? b.build() : { index: { count: 0 } }; };

// --- library models in game space
const quadM = new THREE.Matrix4().makeScale(8.6, 8.6, 8.6); // ~0.67 m in the file -> 5.6 m over the rotors
const taxiM = new THREE.Matrix4().makeScale(6.2, 6.2, 6.2);  // ~1.42 m in the file -> 8.8 m
const debugLib = process.argv.includes('--parts');
const quadStyle = (c, q) => { const l = { h: 0, s: 0, l: 0 }; c.getHSL(l); if (q.hub) return { c: 0x1b1d20, rough: 0.5 }; if (l.l < 0.22) return { c: c.getHex(), rough: 0.55, layer: LAYER.metal, metal: 0.2 }; if (l.s > 0.35 && l.h > 0.05 && l.h < 0.17) return { c: 0xffffff, paint: 1, layer: LAYER.panel, rough: 0.6 }; return { c: l.l > 0.7 ? 0xdadbd8 : c.getHex(), rough: 0.42, layer: LAYER.panel, size: 2.6 }; };
const taxiStyle = (c, q) => { const l = { h: 0, s: 0, l: 0 }; c.getHSL(l); if (q.hub) return { c: 0x1d2024, rough: 0.5 }; if (l.l < 0.16) return { c: 0x0b1016, layer: LAYER.glass, rough: 0.07, metal: 0.2 }; if (l.s > 0.3 && l.h > 0.5 && l.h < 0.75) return { c: 0xffffff, paint: 1, layer: LAYER.panel, rough: 0.4 }; return { c: l.l > 0.6 ? 0xdedfdc : c.getHex(), rough: 0.4, layer: LAYER.panel, size: 2.6 }; };
const thin = (k) => (s, m, n) => { const a = s.toArray(), t = a[k], o = a.filter((_, i) => i !== k); return n <= 40 && t < 0.12 * Math.max(...o) && Math.max(...o) > 0.6 ? [0, 1, 2].map((i) => (i === k ? 1 : 0)) : null; };
if (debugLib) { for (const [f, m] of [['drone', quadM], ['EVTOL', taxiM]]) { const L = readLib(`${here}/lib/${f}_nologo.glb`), b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < L.pos.length; i += 3) b.expandByPoint(v.fromArray(L.pos, i).applyMatrix4(m)); console.log(f, b.min.toArray().map((x) => x.toFixed(2)), b.max.toArray().map((x) => x.toFixed(2))); } process.exit(); }
const centre = (m, x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z).multiply(m);
const Q = JSON.parse(fs.readFileSync(`${here}/lib/place.json`));
const mk = {
  quad: (far) => join(lib(`${here}/lib/drone_nologo.glb`, centre(new THREE.Matrix4().makeRotationY(Q.quadYaw).multiply(quadM), ...Q.quad), thin(1), quadStyle, far ? 260 : 2100, far), lamps(Q.quadLamps)),
  taxi: (far) => join(lib(`${here}/lib/EVTOL_nologo.glb`, centre(new THREE.Matrix4().makeRotationY(Q.taxiYaw).multiply(taxiM), ...Q.taxi), thin(2), taxiStyle, far ? 330 : 2300, far), lamps(Q.taxiLamps)),
  courier: M.courier, lifter: M.lifter, film: M.film, filmHead: M.filmHead, pod: M.pod, hauler: M.hauler,
};

/** Share of the sky each corner sees (rays over its hemisphere, short range). Rotors neither shade nor are shaded much. */
function shade(g) {
  const P = g.getAttribute('position'), N = g.getAttribute('normal'), W = g.getAttribute('pivot'), I = g.index, T = [];
  for (let i = 0; i < I.count; i += 3) { if (W.getW(I.getX(i)) && g.getAttribute('axis').getX(I.getX(i)) < 0.5) continue; const a = new THREE.Vector3().fromBufferAttribute(P, I.getX(i)), b = new THREE.Vector3().fromBufferAttribute(P, I.getX(i + 1)), c = new THREE.Vector3().fromBufferAttribute(P, I.getX(i + 2)); T.push([a, b, c]); }
  const rays = 48, dirs = Array.from({ length: rays }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / rays, r = Math.sqrt(1 - y * y), a = i * 2.39996; return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r); }), ray = new THREE.Ray(), h = new THREE.Vector3(), n = new THREE.Vector3(), R = 1.6, out = new Uint8Array(P.count);
  const flat = new Float32Array(T.length * 9); T.forEach((t, k) => t.forEach((q, l) => q.toArray(flat, k * 9 + l * 3)));
  const hit = (ox, oy, oz, dx, dy, dz) => { let best = R; for (let k = 0; k < flat.length; k += 9) { const ax = flat[k], ay = flat[k + 1], az = flat[k + 2], e1x = flat[k + 3] - ax, e1y = flat[k + 4] - ay, e1z = flat[k + 5] - az, e2x = flat[k + 6] - ax, e2y = flat[k + 7] - ay, e2z = flat[k + 8] - az, px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue; const f = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = f * (sx * px + sy * py + sz * pz); if (u < 0 || u > 1) continue; const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < 0 || u + v > 1) continue; const t = f * (e2x * qx + e2y * qy + e2z * qz); if (t > 1e-3 && t < best) best = t; } return best; };
  void ray; void h;
  for (let i = 0; i < P.count; i++) { n.fromBufferAttribute(N, i); let s = 0, w = 0; const ox = P.getX(i) + n.x * 0.02, oy = P.getY(i) + n.y * 0.02, oz = P.getZ(i) + n.z * 0.02; for (const d of dirs) { const c = d.dot(n); if (c <= 0.05) continue; w += c; const t = hit(ox, oy, oz, d.x, d.y, d.z); s += c * Math.min(1, (t / R) ** 0.7); } out[i] = Math.round(255 * Math.min(1, s / w)); }
  return out;
}
const chunks = [], head = []; let off = 0; const put = (a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), o = off; chunks.push(b); off += b.length; const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); off += pad; } return o; };
for (const [name, f] of Object.entries(mk)) for (const far of [false, true]) {
  const g = f(far), P = g.getAttribute('position'), n = P.count, A = (k) => g.getAttribute(k), ao = far ? null : shade(g); g.computeBoundingBox(); g.computeBoundingSphere();
  const s = Math.max(...g.boundingBox.min.toArray().map(Math.abs), ...g.boundingBox.max.toArray().map(Math.abs)) * 1.0001, pos = new Int16Array(n * 3), oct = new Int8Array(n * 4), uv = new Int16Array(n * 2), col = new Uint8Array(n * 4), srf = new Uint8Array(n * 4), piv = [], pi = new Uint8Array(n), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = Math.round((P.getComponent(i, k) / s) * 32767); oct[i * 4 + k] = Math.round(A('normal').getComponent(i, k) * 127); }
    for (let k = 0; k < 2; k++) uv[i * 2 + k] = Math.round(A('uv').getComponent(i, k) * 2048);
    c.setRGB(A('color').getX(i), A('color').getY(i), A('color').getZ(i)); const h = c.getHex(); col.set([h >> 16, (h >> 8) & 255, h & 255, A('color').getW(i) * 255], i * 4);
    srf.set([A('surf').getX(i), A('surf').getY(i) * 255, A('surf').getZ(i) * 255, A('surf').getW(i) * 100], i * 4);
    const w = [0, 1, 2, 3].map((k) => A('pivot').getComponent(i, k)).concat([0, 1, 2].map((k) => A('axis').getComponent(i, k))).map((x) => +x.toFixed(4)), key = w.join(); let k = piv.findIndex((q) => q.join() === key); if (k < 0) { k = piv.length; piv.push(w); } pi[i] = k;
    oct[i * 4 + 3] = ((ao ? ao[i] : 225) >> 1);
  }
  if (piv.length > 255) throw new Error('pivots');
  const b = g.boundingBox; head.push({ name, far, n, idx: g.index.count, scale: s, pos: put(pos), nor: put(oct), uv: put(uv), col: put(col), srf: put(srf), pi: put(pi), i: put(new Uint16Array(g.index.array)), piv, box: [...b.min.toArray(), ...b.max.toArray()].map((x) => +x.toFixed(3)) });
  console.log(name.padEnd(9), far ? 'far ' : 'near', 'tris', g.index.count / 3, 'verts', n, 'size', b.max.toArray().map((x, k) => (x - b.min.toArray()[k]).toFixed(2)).join(' x '), 'pivots', piv.length);
}
const H = Buffer.from(JSON.stringify(head)), pre = Buffer.alloc(4 + Math.ceil(H.length / 4) * 4, 32); pre.writeUInt32LE(pre.length - 4); H.copy(pre, 4);
fs.writeFileSync(`${here}/../../public/models/drones.bin.gz`, zlib.gzipSync(Buffer.concat([pre, ...chunks]), { level: 9 })); console.log('bytes', pre.length + off, 'gz', fs.statSync(`${here}/../../public/models/drones.bin.gz`).size);
