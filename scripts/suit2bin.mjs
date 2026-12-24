// Convert the user's 3D Builds armor (STL parts, mm, Z up, facing -Y, A-pose) into the sim's rigid-part suit:
// sim axes (+Y up, +Z forward, -X right), metres, shoulders at y 0, limbs straightened to hang along -Y.
// Usage: node scripts/suit2bin.mjs <folder of the artifact's project/*.stl.txt> public/models/suit.bin [simplify ratio 0.25]
// Output: suit.bin = [u32 headerLen][JSON header][per group: i16 xyz positions (quantized), u16/u32 indices].
import fs from 'fs';
import { MeshoptSimplifier } from 'meshoptimizer';
await MeshoptSimplifier.ready;
const [SRC, OUT, RATIO = '0.25'] = process.argv.slice(2);
const S = 1.4 / 1.439; // shoulder-to-sole 1.439 m -> cfg.comHeight 1.4 m
const sim = ([x, y, z]) => [x * S / 1000, (z - 1439) * S / 1000, -y * S / 1000];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (a) => Math.hypot(...a);
const norm = (a) => a.map((v) => v / len(a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Rotation matrix (rows) turning unit a onto unit b (Rodrigues, minimal twist). */
function fromTo(a, b) {
  const v = cross(a, b), c = dot(a, b), k = 1 / (1 + c);
  return [
    [v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1]],
    [v[1] * v[0] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0]],
    [v[2] * v[0] * k - v[1], v[2] * v[1] * k + v[0], v[2] * v[2] * k + c],
  ];
}
const mul = (R, p) => R.map((r) => dot(r, p));
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], DOWN = [0, -1, 0];

// Joints, right side (model mm); the left side mirrors x.
const J = { S: [-217, 19, 1439], E: [-306.3717, 37.6106, 1175.8407], W: [-401, -34, 941], H: [-122, 2, 918],
  K: [-141.1296, -28.1104, 512.2332], A: [-172.3634, 9.3701, 100.7288], N: [0, 8, 1605] };
const side = (p, sg) => (sg < 0 ? p : [-p[0], p[1], p[2]]);
// sg: -1 = right (-X, as modeled), +1 = left (mirrored)
const joints = (sg) => Object.fromEntries(Object.entries(J).map(([k, p]) => [k, sim(side(p, sg))]));

const fingers = ['index', 'middle', 'ring', 'pinky', 'thumb'].flatMap((f) => [1, 2, 3].flatMap((n) => [`${f}${n}`, `${f}${n}_d`]));
// [stl, segment]; segment: root, head, sh (shoulder, unrotated), ua (upper arm), fa (forearm + hand), cover, th, sn (shin), ft (foot)
const SIDED = [
  ...['core_chest_d', 'core_hips_d', 'core_spine_d', 'core_neck_d'].map((n) => [n, 'root']),
  ['core_head_d', 'head'],
  ...['shoulder', 'socket_d', 'core_shoulder_d'].map((n) => [n, 'sh']),
  ...['upperarm', 'core_upper_arm_d', 'elbow_t_d', 'elbowdisc'].map((n) => [n, 'ua']),
  ...['forearm', 'forearm_d', 'core_forearm_d', 'elbow_s_d', 'recess_d', 'wristdisc', 'wrist_d', 'core_forearm_twist_d', 'hand', 'hand_d', 'core_hand_d', 'thumbroot_d', ...fingers].map((n) => [n, 'fa']),
  ['cover', 'cover'],
  ...['thigh', 'thigh_d', 'core_thigh_d', 'kneecore_t_d', 'kneedisc', 'kneecap'].map((n) => [n, 'th']),
  ...['shin', 'shin_d', 'core_shin_d', 'kneecore_s_d', 'anklecore_t_d', 'ankledisc'].map((n) => [n, 'sn']),
  ...['foot', 'foot_d', 'core_foot_d', 'anklecore_s_d', 'toedisc'].map((n) => [n, 'ft']),
];
const CENTER = [...['pelvis', 'chest', 'chest_d', 'hip_d', 'waist', 'waist_d', 'neck', 'neck_d'].map((n) => [n, 'root']), ['head', 'head'], ['head_d', 'head']];

/** Segment -> bone name and a transform from sim world (rest) to that bone's local frame. */
function seg(segName, sg) {
  const j = joints(sg), s = sg > 0 ? 'L' : 'R';
  const R1 = fromTo(norm(sub(j.E, j.S)), DOWN), R2 = fromTo(norm(sub(j.W, j.E)), DOWN);
  const R3 = fromTo(norm(sub(j.K, j.H)), DOWN), R4 = fromTo(norm(sub(j.A, j.K)), DOWN);
  const ankle = [0, -len(sub(j.A, j.K)), 0];
  const T = (R, o, add = [0, 0, 0]) => (p) => mul(R, sub(p, o)).map((v, i) => v + add[i]);
  switch (segName) {
    case 'root': return ['root', (p) => p];
    case 'head': return ['head', T(I3, j.N)];
    case 'sh': return ['sh' + s, T(I3, j.S)];
    case 'ua': return ['sh' + s, T(R1, j.S)];
    case 'fa': return ['el' + s, T(R2, j.E)];
    case 'cover': return ['cover' + s, T(R2, j.E)];
    case 'th': return ['hip' + s, T(R3, j.H)];
    case 'sn': return ['kn' + s, T(R4, j.K)];
    case 'ft': return ['kn' + s, T(I3, j.A, ankle)]; // the foot stays flat under the straightened shin
  }
}

function readStl(name) {
  const b = Buffer.from(fs.readFileSync(`${SRC}/${name}.stl.txt`, 'utf8'), 'base64');
  const n = b.readUInt32LE(80), tri = [];
  for (let i = 0; i < n; i++) {
    const o = 84 + 50 * i + 12;
    tri.push([0, 1, 2].map((k) => [b.readFloatLE(o + 12 * k), b.readFloatLE(o + 12 * k + 4), b.readFloatLE(o + 12 * k + 8)]));
  }
  return tri;
}
const groups = new Map(); // key bone|mat -> triangles (sim, bone-local)
function add(name, segName, sg) {
  const [bone, f] = seg(segName, sg), mat = name.endsWith('_d') ? 'dark' : 'silver';
  const key = `${bone}|${mat}`;
  if (!groups.has(key)) groups.set(key, []);
  const out = groups.get(key);
  for (const t of readStl(name)) {
    const q = t.map((p) => f(sim(sg > 0 ? [-p[0], p[1], p[2]] : p)));
    out.push(sg > 0 ? [q[0], q[2], q[1]] : q); // a mirror flips the winding
  }
}
for (const [n, s] of CENTER) add(n, s, -1);
for (const [n, s] of SIDED) for (const sg of [-1, 1]) add(n, s, sg);

const header = { groups: [], bones: {} }, chunks = [];
let total = 0, offset = 0;
for (const [key, tris] of groups) {
  // weld (0.05 mm grid), then simplify
  const map = new Map(), pos = [], idx = [];
  for (const t of tris) for (const p of t) {
    const h = p.map((v) => Math.round(v * 2e4)).join(',');
    let i = map.get(h);
    if (i === undefined) { i = pos.length / 3; map.set(h, i); pos.push(...p); }
    idx.push(i);
  }
  const P = new Float32Array(pos), Iu = new Uint32Array(idx);
  const ratio = tris.length < 3000 ? Math.max(+RATIO, 0.5) : +RATIO;
  const [si] = MeshoptSimplifier.simplify(Iu, P, 3, Math.floor(Iu.length * ratio / 3) * 3, 0.004, ['LockBorder']);
  // compact the vertex list
  const remap = new Map(), vp = [];
  const ni = Array.from(si, (i) => { let r = remap.get(i); if (r === undefined) { r = vp.length / 3; remap.set(i, r); vp.push(P[3 * i], P[3 * i + 1], P[3 * i + 2]); } return r; });
  const mn = [0, 1, 2].map((k) => Math.min(...vp.filter((_, i) => i % 3 === k)));
  const mx = [0, 1, 2].map((k) => Math.max(...vp.filter((_, i) => i % 3 === k)));
  const q = new Int16Array(vp.length);
  for (let i = 0; i < vp.length; i++) { const k = i % 3, r = mx[k] - mn[k] || 1; q[i] = Math.round(((vp[i] - mn[k]) / r) * 65534 - 32767); }
  const big = vp.length / 3 > 65535, ib = big ? new Uint32Array(ni) : new Uint16Array(ni);
  const [bone, mat] = key.split('|');
  header.groups.push({ bone, mat, v: vp.length / 3, i: ni.length, big, min: mn, max: mx, offset });
  const qb = Buffer.from(q.buffer), pad = Buffer.alloc((4 - (qb.length % 4)) % 4);
  chunks.push(qb, pad, Buffer.from(ib.buffer));
  const ipad = Buffer.alloc((4 - (ib.byteLength % 4)) % 4);
  chunks.push(ipad);
  offset += qb.length + pad.length + ib.byteLength + ipad.length;
  total += ni.length / 3;
  console.log(key, tris.length, '->', ni.length / 3);
}
// bone rest positions (parent-relative)
for (const sg of [1, -1]) {
  const j = joints(sg), s = sg > 0 ? 'L' : 'R';
  header.bones['sh' + s] = j.S;
  header.bones['el' + s] = [0, -len(sub(j.E, j.S)), 0];
  header.bones['hip' + s] = j.H;
  header.bones['kn' + s] = [0, -len(sub(j.K, j.H)), 0];
  header.bones['sole' + s] = [0, -len(sub(j.A, j.K)) - J.A[2] * S / 1000, 0]; // knee-local sole y
  const R2 = fromTo(norm(sub(j.W, j.E)), DOWN), hm = side([-379.1302, 37.2861, 1066.3459], sg), am = side([0.2419, 0.2914, 0.9255], sg);
  header.bones['hinge' + s] = mul(R2, sub(sim(hm), j.E));
  header.bones['hingeAxis' + s] = mul(R2, [am[0], am[2], -am[1]]);
  header.bones['wrist' + s] = [0, -len(sub(j.W, j.E)), 0];
}
header.bones.head = joints(-1).N;
console.log('total tris', total, JSON.stringify(header.bones));
const hj = Buffer.from(JSON.stringify(header));
const hp = Buffer.alloc((4 - ((4 + hj.length) % 4)) % 4, 32);
const hl = Buffer.alloc(4); hl.writeUInt32LE(hj.length + hp.length);
fs.writeFileSync(OUT, Buffer.concat([hl, hj, hp, ...chunks]));
console.log('bytes', fs.statSync(OUT).size);
