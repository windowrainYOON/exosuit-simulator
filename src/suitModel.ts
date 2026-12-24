// Skinned low-poly suit: one faceted humanoid body per material, bound to a bone rig.
// Original design after the user's own turnaround sheet: silver armor over a dark under-suit, teal lights.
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
  // Ellipsoid (muscle mass), rotated about z then x, moved to (x, y, z).
  const ell = (rx: number, ry: number, rz: number, x: number, y: number, z = 0, rotZ = 0, rotX = 0, ws = 10, hs = 7) =>
    new THREE.SphereGeometry(1, ws, hs).scale(rx, ry, rz).rotateZ(rotZ).rotateX(rotX).translate(x, y, z);
  const disc = (r: number, h: number, x: number, y: number, z: number, axis: 'x' | 'z', seg = 10) => {
    const g = new THREE.CylinderGeometry(r, r, h, seg);
    return (axis === 'x' ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2)).translate(x, y, z);
  };
  // Torso (layout after the user's turnaround sheet): rib cage, pecs, traps, lats, six ab plates, obliques.
  armor.push({ g: lathe([[0, -0.4], [0.15, -0.4], [0.2, -0.28], [0.225, -0.12], [0.215, -0.02], [0.15, 0.05], [0, 0.07]], 0, 0.62, 0, 12), b: 0 });
  for (const s of [1, -1]) {
    armor.push({ g: ell(0.11, 0.075, 0.05, s * 0.085, -0.1, 0.12, s * 0.12), b: 0 }); // pec
    armor.push({ g: ell(0.12, 0.045, 0.07, s * 0.11, 0.05, -0.02, s * -0.38), b: 0 }); // trapezius slope
    armor.push({ g: ell(0.09, 0.15, 0.05, s * 0.12, -0.17, -0.09, s * 0.15), b: 0 }); // lat
    armor.push({ g: ell(0.062, 0.14, 0.085, s * 0.118, -0.44, 0.0), b: 0 }); // oblique
    for (const y of [-0.3, -0.36, -0.42, -0.48]) armor.push({ g: box(0.068, 0.05, 0.03, s * 0.038, y, 0.1), b: 0 }); // abs
    under.push({ g: box(0.035, 0.03, 0.13, s * 0.245, 0.035, 0), b: 0 }); // dark shoulder joint strap
  }
  armor.push({ g: ell(0.14, 0.07, 0.045, 0, -0.48, -0.075), b: 0 }); // lower back
  under.push({ g: lathe([[0, -0.6], [0.135, -0.6], [0.125, -0.5], [0.13, -0.44], [0.15, -0.36], [0, -0.35]], 0, 0.7, 0, 12), b: 0 }); // waist
  for (let k = 0; k < 5; k++) armor.push({ g: box(0.075 - k * 0.006, 0.034, 0.03, 0, -0.08 - k * 0.07, -0.125 + k * 0.004), b: 0 }); // spine plates
  under.push({ g: new THREE.CylinderGeometry(0.05, 0.062, 0.11, 10).translate(0, 0.1, 0), b: 0 }); // neck
  for (const y of [0.08, 0.115]) armor.push({ g: new THREE.TorusGeometry(0.058, 0.008, 4, 10).rotateX(Math.PI / 2).translate(0, y, 0), b: 0 }); // neck rings
  // Pelvis: brief plate with a V front, glutes.
  armor.push({ g: lathe([[0, -0.74], [0.1, -0.74], [0.16, -0.66], [0.16, -0.56], [0, -0.54]], 0, 0.75, 0, 12), b: 0 });
  armor.push({ g: new THREE.ConeGeometry(0.075, 0.13, 4).rotateX(Math.PI).rotateY(Math.PI / 4).scale(1, 1, 0.45).translate(0, -0.69, 0.09), b: 0 });
  for (const s of [1, -1]) armor.push({ g: ell(0.085, 0.09, 0.07, s * 0.075, -0.66, -0.07), b: 0 });
  // Chest emitter (the chest beam's source), small, between the pecs.
  armor.push({ g: new THREE.TorusGeometry(0.026, 0.008, 6, 12).translate(0, -0.19, 0.14), b: 0 });
  lights.push({ g: disc(0.02, 0.01, 0, -0.19, 0.14, 'z', 12), b: 0 });
  // Helmet (front = +Z): rounded skull, a faceplate narrowing to a pointed chin, V brow over a dark visor, side discs.
  armor.push({ g: lathe([[0, 0.13], [0.065, 0.135], [0.088, 0.18], [0.102, 0.25], [0.102, 0.32], [0.078, 0.375], [0, 0.395]], 0, 1.18, 0, 12), b: 1 });
  armor.push({ g: new THREE.ConeGeometry(0.08, 0.18, 6).rotateX(Math.PI).scale(1, 1, 0.55).translate(0, 0.2, 0.08), b: 1 });
  under.push({ g: box(0.14, 0.03, 0.03, 0, 0.255, 0.112), b: 1 }); // visor band
  for (const s of [1, -1]) {
    armor.push({ g: box(0.075, 0.016, 0.03, s * 0.036, 0.278, 0.118, s * -0.3), b: 1 }); // brow V
    lights.push({ g: box(0.045, 0.008, 0.01, s * 0.036, 0.255, 0.128, s * -0.12), b: 1 }); // eye slit
    armor.push({ g: disc(0.04, 0.012, s * 0.103, 0.25, -0.005, 'x', 12), b: 1 }); // side disc
    under.push({ g: disc(0.024, 0.016, s * 0.103, 0.25, -0.005, 'x', 12), b: 1 });
  }
  for (const [i, x] of [[0, 0.3], [1, -0.3]] as const) {
    const sh = 2 + 2 * i, el = 3 + 2 * i, s = Math.sign(x);
    armor.push({ g: ell(0.085, 0.095, 0.09, x, -0.04, 0), b: sh }); // deltoid
    under.push({ g: lathe([[0, -0.33], [0.045, -0.33], [0.055, -0.25], [0.062, -0.1], [0.058, 0.02], [0, 0.04]], x), b: sh, p: 0, j: 0 });
    armor.push({ g: ell(0.07, 0.135, 0.068, x, -0.17, 0.014), b: sh }); // biceps
    armor.push({ g: ell(0.066, 0.125, 0.062, x, -0.16, -0.022), b: sh }); // triceps
    under.push({ g: new THREE.SphereGeometry(0.048, 8, 5).translate(x, -0.32, 0), b: el, p: sh, j: -0.32 }); // elbow
    armor.push({ g: disc(0.03, 0.015, x + s * 0.05, -0.32, 0, 'x'), b: el }); // elbow disc
    under.push({ g: new THREE.CylinderGeometry(0.058, 0.05, 0.07, 10).translate(x, -0.36, 0), b: el, p: sh, j: -0.32, bl: 0.02 }); // dark forearm band
    armor.push({ g: lathe([[0, -0.61], [0.042, -0.61], [0.05, -0.56], [0.064, -0.46], [0.062, -0.4], [0, -0.39]], x, 0.95, 0, 10), b: el }); // forearm
    // Hand: palm facing the thigh, fingers down, thumb forward.
    under.push({ g: box(0.04, 0.09, 0.08, x, -0.655, 0.005), b: el });
    for (const z of [-0.025, -0.008, 0.009, 0.026]) armor.push({ g: box(0.026, 0.075, 0.018, x - s * 0.004, -0.735, z), b: el });
    armor.push({ g: box(0.02, 0.06, 0.02, x - s * 0.012, -0.645, 0.05), b: el });
    lights.push({ g: disc(0.022, 0.01, x - s * 0.021, -0.655, 0.005, 'x'), b: el }); // palm repulsor
  }
  for (const [i, x] of [[0, 0.11], [1, -0.11]] as const) {
    const hp = 6 + 2 * i, kn = 7 + 2 * i, s = Math.sign(x);
    under.push({ g: lathe([[0, -1.03], [0.06, -1.03], [0.075, -0.9], [0.085, -0.7], [0.08, -0.62], [0, -0.6]], x, 0.95, 0, 10), b: hp, p: 0, j: -0.62 });
    armor.push({ g: ell(0.098, 0.215, 0.08, x + s * 0.006, -0.81, 0.018), b: hp, p: 0, j: -0.66, bl: 0.06 }); // quad
    armor.push({ g: ell(0.088, 0.18, 0.075, x, -0.81, -0.022), b: hp, p: 0, j: -0.66, bl: 0.06 }); // hamstring
    under.push({ g: new THREE.SphereGeometry(0.06, 8, 5).translate(x, -1.02, 0), b: kn, p: hp, j: -1.02 }); // knee joint
    armor.push({ g: disc(0.046, 0.03, x, -1.0, 0.07, 'z', 8), b: kn }); // octagonal kneecap
    for (const t of [1, -1]) armor.push({ g: disc(0.034, 0.015, x + t * 0.066, -1.02, 0, 'x'), b: kn }); // knee side discs
    armor.push({ g: lathe([[0, -1.36], [0.045, -1.36], [0.055, -1.3], [0.07, -1.16], [0.072, -1.08], [0.06, -1.04], [0, -1.03]], x, 1, 0, 10), b: kn, p: hp, j: -1.02, bl: 0.02 }); // shin
    armor.push({ g: ell(0.058, 0.12, 0.058, x, -1.14, -0.035), b: kn }); // calf
    for (const t of [1, -1]) armor.push({ g: disc(0.028, 0.012, x + t * 0.05, -1.355, 0, 'x'), b: kn }); // ankle discs
    armor.push({ g: box(0.1, 0.055, 0.22, x, -1.38, 0.035), b: kn }); // boot
    under.push({ g: box(0.106, 0.02, 0.23, x, -1.405, 0.035), b: kn }); // sole
    lights.push({ g: new THREE.CylinderGeometry(0.035, 0.035, 0.01, 10).translate(x, -1.416, 0.02), b: kn }); // sole thruster
  }
  skeleton.bones[0].updateMatrixWorld(true);
  skeleton.calculateInverses(); // bind = the rest pose just built
  const mats = [
    new THREE.MeshStandardMaterial({ color: 0xa9b1ba, metalness: 0.8, roughness: 0.32, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x2a2e33, metalness: 0.5, roughness: 0.6, flatShading: true }),
    new THREE.MeshBasicMaterial({ color: 0x40e0ff }),
  ];
  return [armor, under, lights].map((pieces, k) => {
    const m = new THREE.SkinnedMesh(skin(pieces), mats[k]);
    m.frustumCulled = false; // the bind-pose bounds do not follow the bones
    m.bind(skeleton);
    return m;
  });
}
