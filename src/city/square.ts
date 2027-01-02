// Times Square (user, 2027-01-01, "like the real one"): screens up the fronts of the houses, the slim tower at its south end covered with them, two round corners, red steps,
// the ball on its mast. Where they hang: scripts/city/square.py. Every name on the screens is made up. The many cars: `SQUARE.cars` in traffic.ts.
import * as THREE from 'three';
import * as S from './shaders';
import { hash3 } from './source';
import { BALL, STEPS3, WEDGE } from './squareplan';

type Mat = (name: string, v: string, f: string, extra?: THREE.ShaderMaterialParameters) => THREE.ShaderMaterial;
/** One sign as packed: a (left) x z, b (right) x z, bottom, top, kind, which, place inside the picture (x, y, w, h; y from below). */
type Sign = number[];
const TINT = [[1, 0.35, 0.3], [0.4, 0.6, 1], [1, 0.8, 0.45], [0.9, 0.9, 1], [1, 0.45, 0.8], [0.35, 0.9, 0.9]];
export function screens(signs: Sign[], flat: number) {
  const P: number[] = [], C: number[] = [], U: number[] = [], idx: number[] = [], G: number[] = [], T: number[] = [];
  signs.forEach((s, k) => {
    const [ax, az, bx, bz, y0, y1, kind, i, u, v, w, h] = s, L = Math.hypot(bx - ax, bz - az), ex = (bx - ax) / L, ez = (bz - az) / L, nx = -ez, nz = ex, own = k < flat ? hash3(k, 3, 7) : i * 0.11, m = k < flat ? 0.16 : 0; // n: out to the street
    const q = (x: number, y: number, o: number) => [ax + ex * x + nx * o, y, az + ez * x + nz * o], quad = (p: number[][], c: number[], uv: number[][]) => { const o = P.length / 3; for (let j = 0; j < 4; j++) { P.push(...p[j]); C.push(...c); U.push(...uv[j]); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }, no = [[0, 0], [0, 0], [0, 0], [0, 0]], F = [3, 0, 0, 0];
    quad([q(0, y0, 0), q(L, y0, 0), q(L, y1, 0), q(0, y1, 0)], [kind, i, own, k < flat ? 1 : 0], [[u, v], [u + w, v], [u + w, v + h], [u, v + h]]);
    const a = -m, b = L + m, c = y0 - 0.16, d = y1 + 0.16, f = -0.05, g = -0.55; quad([q(a, c, f), q(b, c, f), q(b, d, f), q(a, d, f)], F, no); quad([q(a, d, f), q(b, d, f), q(b, d, g), q(a, d, g)], F, no); quad([q(a, c, g), q(b, c, g), q(b, c, f), q(a, c, f)], F, no); if (k < flat) { quad([q(a, c, g), q(a, c, f), q(a, d, f), q(a, d, g)], F, no); quad([q(b, c, f), q(b, c, g), q(b, d, g), q(b, d, f)], F, no); }
    if (y0 < 26 && L * (y1 - y0) > 40) { const t = TINT[k % 6]; G.push((ax + bx) / 2 + nx * (5 + y0 * 0.5), (az + bz) / 2 + nz * (5 + y0 * 0.5), 9 + L * 0.7, 0.05); T.push(...t); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(C, 4)); g.setAttribute('aPut', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(idx); g.computeBoundingSphere();
  const s = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2).rotateX(Math.PI); s.index = p.index; s.setAttribute('position', p.getAttribute('position')); s.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(G), 4)); s.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(T), 3)); s.instanceCount = G.length / 4; return { g, s };
}
/** Boxes with a colour and a glow each. */
function pieces(l: [number, number, number, number, number, number, number, number][]) {
  const P: number[] = [], N: number[] = [], C: number[] = []; for (const [x, y, z, sx, sy, sz, c, glow] of l) { const b = new THREE.BoxGeometry(sx, sy, sz).translate(x, y + sy / 2, z).toNonIndexed(), p = b.getAttribute('position'), n = b.getAttribute('normal'), t = new THREE.Color().setHex(c, THREE.LinearSRGBColorSpace); for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(t.r, t.g, t.b, glow); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(C, 4)); return g;
}
export class Square {
  readonly root = new THREE.Group(); private ball: THREE.Group; private tex: THREE.Texture; private dead: { dispose(): void }[] = [];
  /** 0 = on top of its mast, 1 = down (the mission). */ drop = 0;
  constructor(data: { flat: number; signs: Sign[] }, ads: ImageBitmap, mat: Mat, aniso: number) {
    const t = (this.tex = new THREE.Texture(ads)); t.flipY = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
    const add = (g: THREE.BufferGeometry, m: THREE.ShaderMaterial, order = 0) => { const o = new THREE.Mesh(g, m); o.renderOrder = order; this.root.add(o); this.dead.push(g, m); return o; };
    const { g, s } = screens(data.signs, data.flat), sm = mat('city-screens', S.SCREEN_VERT, S.SCREEN_FRAG); sm.uniforms.uAds = { value: t }; add(g, sm);
    const sp = add(s, mat('city-spill', S.SPILL_VERT, S.SPILL_FRAG, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneMinusDstColorFactor, blendDst: THREE.OneFactor, toneMapped: false, side: THREE.DoubleSide }), 6); sp.frustumCulled = false; sp.userData.flat = true;
    const pm = mat('city-pieces', S.PIECE_VERT, S.PIECE_FRAG), red = [0xe2202e, 0xa8101c], l: Parameters<typeof pieces>[0] = [[BALL.x, BALL.y0, BALL.z, 0.5, BALL.y1 - BALL.y0 + 5, 0.5, 0xb9c0c8, 0]];
    for (let i = 0; i < STEPS3.n; i++) l.push([STEPS3.x, 0, STEPS3.z - i * STEPS3.deep, STEPS3.wide, STEPS3.rise * (i + 1), STEPS3.deep, red[i % 2], 0.5]); l.push([STEPS3.x, 0, WEDGE.z, STEPS3.wide, STEPS3.rise * STEPS3.n + 1, 0.3, 0x30343a, 0]);
    add(pieces(l), pm); this.ball = new THREE.Group(); { const b = new THREE.IcosahedronGeometry(2.6, 3), c: number[] = [], H = [[0.75, 0.92, 1], [1, 0.45, 0.75], [1, 0.85, 0.4], [0.5, 0.8, 1]], k = b.getAttribute('position').count; b.computeVertexNormals(); for (let i = 0; i < k; i++) { const h = H[Math.floor(hash3(Math.floor(i / 3), 1, 9) * 4)]; c.push(...h, 1.3); } b.setAttribute('aTone', new THREE.Float32BufferAttribute(c, 4)); const o = new THREE.Mesh(b, pm); this.ball.add(o); this.dead.push(b); } this.root.add(this.ball);
    this.update(0, new THREE.Vector3());
  }
  /** far: m from the square to the camera; what cannot be seen is left out. */
  update(dt: number, camera: THREE.Vector3) { const d = Math.hypot(camera.x + 50, camera.z - 1750); this.root.visible = d < 3600; this.ball.position.set(BALL.x, BALL.y1 - (BALL.y1 - BALL.y0 - 4) * this.drop, BALL.z); this.ball.rotation.y += dt * 0.4; }
  dispose() { this.dead.forEach((x) => x.dispose()); this.tex.dispose(); }
}
export async function createSquare(base: string, low: boolean, mat: Mat, aniso: number) {
  const get = async (n: string) => { const r = await fetch(base + n); if (!r.ok) throw new Error(`${n}: ${r.status}`); return r; };
  const [d, a] = await Promise.all([get('square.json').then((r) => r.json()), get(low ? 'ads-low.webp' : 'ads.webp').then(async (r) => createImageBitmap(await r.blob(), { premultiplyAlpha: 'none' }))]);
  return new Square(d, a, mat, aniso);
}
