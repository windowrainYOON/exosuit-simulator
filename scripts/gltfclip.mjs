// Minimal glTF / glb clip evaluator: world matrices of every node at time t.
import fs from 'fs';
import * as THREE from 'three';
export function load(path) {
  let g, bin;
  if (path.endsWith('.glb')) { // binary glTF: JSON chunk, then BIN chunk
    const b = fs.readFileSync(path), jl = b.readUInt32LE(12);
    g = JSON.parse(b.subarray(20, 20 + jl).toString());
    bin = b.subarray(20 + jl + 8, 20 + jl + 8 + b.readUInt32LE(20 + jl));
  } else {
    g = JSON.parse(fs.readFileSync(path));
    bin = fs.readFileSync(path.replace(/\.gltf$/, '.bin'));
  }
  const acc = (i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    return new Float32Array(bin.buffer.slice(bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0), bin.byteOffset + (v.byteOffset || 0) + (a.byteOffset || 0) + a.count * n * 4));
  };
  const parent = [];
  g.nodes.forEach((n, i) => (n.children || []).forEach((c) => (parent[c] = i)));
  const clips = Object.fromEntries((g.animations || []).map((a) => [a.name, a.channels.map((c) => {
    const s = a.samplers[c.sampler];
    return { node: c.target.node, path: c.target.path, t: acc(s.input), v: acc(s.output) };
  })]));
  const dur = (name) => Math.max(...clips[name].map((c) => c.t[c.t.length - 1]));
  function pose(name, time) {
    const trs = g.nodes.map((n) => ({ t: new THREE.Vector3().fromArray(n.translation || [0, 0, 0]), r: new THREE.Quaternion().fromArray(n.rotation || [0, 0, 0, 1]), s: new THREE.Vector3().fromArray(n.scale || [1, 1, 1]) }));
    for (const c of clips[name]) {
      const T = c.t; let k = 0; while (k < T.length - 2 && T[k + 1] <= time) k++;
      const f = T.length < 2 ? 0 : THREE.MathUtils.clamp((time - T[k]) / (T[k + 1] - T[k] || 1), 0, 1);
      if (c.path === 'rotation') { const a = new THREE.Quaternion().fromArray(c.v, 4 * k), b = new THREE.Quaternion().fromArray(c.v, 4 * Math.min(k + 1, T.length - 1)); trs[c.node].r.copy(a.slerp(b, f)); }
      else if (c.path === 'translation' || c.path === 'scale') { const a = new THREE.Vector3().fromArray(c.v, 3 * k), b = new THREE.Vector3().fromArray(c.v, 3 * Math.min(k + 1, T.length - 1)); trs[c.node][c.path === 'translation' ? 't' : 's'].copy(a.lerp(b, f)); }
    }
    const W = [];
    const world = (i) => W[i] ?? (W[i] = (parent[i] === undefined ? new THREE.Matrix4() : world(parent[i]).clone()).multiply(new THREE.Matrix4().compose(trs[i].t, trs[i].r, trs[i].s)));
    g.nodes.forEach((_, i) => world(i));
    return W;
  }
  const id = Object.fromEntries(g.nodes.map((n, i) => [n.name, i]));
  return { g, clips, dur, pose, id };
}
