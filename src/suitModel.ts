// Skinned low-poly suit: one faceted humanoid body per material, bound to a bone rig.
// Original design (not a copy of any film suit): graphite armor plates over a dark under-suit, teal lights.
// Bind pose = the sim's rest pose: arms hanging, legs straight. Origin at the CoM (shoulders), soles at -1.41.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Bones, named after the pose code that drives them. Index order is the skin index order. */
export function buildRig() {
  const B = (x: number, y: number, parent?: THREE.Bone) => {
    const b = new THREE.Bone();
    b.position.set(x, y, 0);
    parent?.add(b);
    return b;
  };
  const root = B(0, 0);
  const head = B(0, 0.12, root);
  const pivots = [B(0.3, 0, root), B(-0.3, 0, root)]; // shoulders: left (+X), right (-X)
  const elbows = pivots.map((p) => B(0, -0.32, p));
  const hips = [B(0.11, -0.62, root), B(-0.11, -0.62, root)];
  const knees = hips.map((h) => B(0, -0.4, h));
  // 0 root, 1 head, 2 shoulderL, 3 elbowL, 4 shoulderR, 5 elbowR, 6 hipL, 7 kneeL, 8 hipR, 9 kneeR
  const bones = [root, head, pivots[0], elbows[0], pivots[1], elbows[1], hips[0], knees[0], hips[1], knees[1]];
  return { root, head, pivots, elbows, hips, knees, skeleton: new THREE.Skeleton(bones) };
}

/** A body piece in bind-pose coordinates: bone index, and an optional parent bone it blends into above joint y. */
type Piece = { g: THREE.BufferGeometry; b: number; p?: number; j?: number; bl?: number };

/** Lathe from [radius, y] points (bottom to top), flattened front-to-back by sz, moved to (x, 0, z). */
const lathe = (pts: [number, number][], x = 0, sz = 1, z = 0, seg = 8) =>
  new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg).scale(1, 1, sz).translate(x, 0, z);
const box = (w: number, h: number, d: number, x: number, y: number, z = 0, rz = 0) => new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z);

/** Faceted (flat-normal) merged geometry with skin weights: each vertex follows its piece's bone, blending
 * linearly into the parent bone across joint y ± bl, so elbows, knees, shoulders and hips bend without tearing. */
function skin(pieces: Piece[]) {
  return mergeGeometries(pieces.map(({ g, b, p, j, bl = 0.04 }) => {
    const n = g.toNonIndexed();
    n.deleteAttribute('uv');
    n.computeVertexNormals(); // non-indexed = flat facets, the low-poly look
    const pos = n.attributes.position, si = new Uint16Array(pos.count * 4), sw = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const t = p === undefined || j === undefined ? 0 : THREE.MathUtils.clamp((pos.getY(i) - (j - bl)) / (2 * bl), 0, 1);
      si[4 * i] = b; sw[4 * i] = 1 - t;
      si[4 * i + 1] = p ?? 0; sw[4 * i + 1] = t;
    }
    n.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    n.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    return n;
  }))!;
}

export function buildBody(skeleton: THREE.Skeleton) {
  const armor: Piece[] = [], under: Piece[] = [], lights: Piece[] = [];
  // Torso: broad chest, narrow waist, hips.
  armor.push({ g: lathe([[0, -0.36], [0.17, -0.36], [0.215, -0.24], [0.235, -0.1], [0.215, 0], [0.12, 0.06], [0, 0.07]], 0, 0.6), b: 0 });
  under.push({ g: lathe([[0, -0.58], [0.135, -0.58], [0.125, -0.5], [0.13, -0.44], [0.15, -0.36], [0, -0.35]], 0, 0.7), b: 0 });
  armor.push({ g: lathe([[0, -0.72], [0.11, -0.72], [0.165, -0.64], [0.155, -0.56], [0, -0.55]], 0, 0.72), b: 0 });
  armor.push({ g: box(0.16, 0.05, 0.03, 0, -0.47, 0.085), b: 0 }, { g: box(0.14, 0.045, 0.03, 0, -0.53, 0.08), b: 0 }); // ab plates
  under.push({ g: box(0.26, 0.3, 0.08, 0, -0.18, -0.13), b: 0 }); // back pack
  under.push({ g: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8).translate(0, 0.1, 0), b: 0 }); // neck
  armor.push({ g: new THREE.TorusGeometry(0.058, 0.014, 6, 12).translate(0, -0.15, 0.135), b: 0 }); // reactor housing
  lights.push({ g: new THREE.CylinderGeometry(0.045, 0.045, 0.01, 12).rotateX(Math.PI / 2).translate(0, -0.15, 0.135), b: 0 });
  for (const s of [1, -1]) lights.push({ g: box(0.008, 0.16, 0.01, s * 0.12, -0.25, 0.115, s * 0.25), b: 0 });
  // Helmet: egg with a jaw flare, a face plate and two angled eye slits (front = +Z).
  armor.push({ g: lathe([[0, 0.12], [0.07, 0.12], [0.1, 0.16], [0.118, 0.24], [0.11, 0.32], [0.07, 0.38], [0, 0.395]], 0, 1.12), b: 1 });
  under.push({ g: box(0.15, 0.13, 0.04, 0, 0.21, 0.1), b: 1 });
  for (const s of [1, -1]) lights.push({ g: box(0.048, 0.014, 0.01, s * 0.036, 0.25, 0.122, s * -0.12), b: 1 });
  for (const [i, x] of [[0, 0.3], [1, -0.3]] as const) {
    const sh = 2 + 2 * i, el = 3 + 2 * i, s = Math.sign(x);
    armor.push({ g: new THREE.SphereGeometry(0.11, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.5, 1.1).translate(x, -0.05, 0), b: sh }); // pauldron
    under.push({ g: lathe([[0, -0.33], [0.045, -0.33], [0.055, -0.25], [0.062, -0.1], [0.058, 0.02], [0, 0.04]], x), b: sh, p: 0, j: 0 });
    armor.push({ g: lathe([[0, -0.25], [0.058, -0.25], [0.068, -0.13], [0.062, -0.05], [0, -0.04]], x, 0.9), b: sh }); // biceps plate
    under.push({ g: new THREE.SphereGeometry(0.048, 6, 4).translate(x, -0.32, 0), b: el, p: sh, j: -0.32 }); // elbow
    armor.push({ g: lathe([[0, -0.63], [0.045, -0.63], [0.06, -0.53], [0.067, -0.42], [0.05, -0.33], [0, -0.32]], x), b: el, p: sh, j: -0.32, bl: 0.02 }); // gauntlet
    under.push({ g: box(0.07, 0.07, 0.035, x, -0.665), b: el }); // hand
    lights.push({ g: box(0.006, 0.18, 0.01, x + s * 0.062, -0.48, 0.0), b: el }); // gauntlet light line
    lights.push({ g: new THREE.CylinderGeometry(0.02, 0.02, 0.01, 10).translate(x, -0.703, 0), b: el }); // palm repulsor
  }
  for (const [i, x] of [[0, 0.11], [1, -0.11]] as const) {
    const hp = 6 + 2 * i, kn = 7 + 2 * i, s = Math.sign(x);
    armor.push({ g: lathe([[0, -1.02], [0.062, -1.02], [0.08, -0.9], [0.095, -0.75], [0.09, -0.65], [0, -0.6]], x, 0.95), b: hp, p: 0, j: -0.62 });
    lights.push({ g: box(0.006, 0.2, 0.01, x + s * 0.085, -0.8, 0.02), b: hp });
    under.push({ g: new THREE.SphereGeometry(0.06, 6, 4).translate(x, -1.02, 0), b: kn, p: hp, j: -1.02 }); // knee joint
    armor.push({ g: box(0.075, 0.09, 0.03, x, -1.02, 0.065), b: kn }); // knee guard
    armor.push({ g: lathe([[0, -1.36], [0.05, -1.36], [0.068, -1.24], [0.073, -1.13], [0.06, -1.04], [0, -1.02]], x), b: kn, p: hp, j: -1.02, bl: 0.02 }); // shin
    under.push({ g: box(0.1, 0.06, 0.2, x, -1.38, 0.03), b: kn }); // boot
    lights.push({ g: new THREE.CylinderGeometry(0.035, 0.035, 0.01, 10).translate(x, -1.413, 0), b: kn }); // sole thruster
  }
  skeleton.bones[0].updateMatrixWorld(true);
  skeleton.calculateInverses(); // bind = the rest pose just built
  const mats = [
    new THREE.MeshStandardMaterial({ color: 0x6b7480, metalness: 0.85, roughness: 0.3, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x1d2126, metalness: 0.5, roughness: 0.6, flatShading: true }),
    new THREE.MeshBasicMaterial({ color: 0x40e0ff }),
  ];
  return [armor, under, lights].map((pieces, k) => {
    const m = new THREE.SkinnedMesh(skin(pieces), mats[k]);
    m.frustumCulled = false; // the bind-pose bounds do not follow the bones
    m.bind(skeleton);
    return m;
  });
}
