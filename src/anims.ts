// Motion clips from Quaternius' Universal Animation Library (CC0), baked by scripts/anim2json.mjs into
// public/models/anims.json: limb directions in the body frame, ankle pitch, pelvis / chest rotation per frame.
import * as THREE from 'three';

type Clip = { dur: number; speed: number; frames: number[][] };
export type Anims = { legLen: number; clips: Record<string, Clip> };
export type Pose = { ua: THREE.Vector3[]; fa: THREE.Vector3[]; th: THREE.Vector3[]; sn: THREE.Vector3[]; ank: number[]; hips: THREE.Quaternion; chest: THREE.Quaternion };

export async function loadAnims(): Promise<Anims> {
  return (await fetch(`${import.meta.env.BASE_URL}models/anims.json`)).json();
}

const V = () => new THREE.Vector3(), Qi = () => new THREE.Quaternion(0, 0, 0, 0);
export const emptyPose = (): Pose => ({ ua: [V(), V()], fa: [V(), V()], th: [V(), V()], sn: [V(), V()], ank: [0, 0], hips: Qi(), chest: Qi() });

/** Adds clip `name` at phase p (0..1, wraps) with weight w into `out` (sums; call finish() after). */
export function addClip(out: Pose, a: Anims, name: string, p: number, w: number) {
  if (w <= 0) return;
  const c = a.clips[name], n = c.frames.length, x = (((p % 1) + 1) % 1) * n, k = Math.floor(x), f = x - k;
  const A = c.frames[k], B = c.frames[(k + 1) % n];
  const at = (i: number) => (A[i] + (B[i] - A[i]) * f) * w;
  const v3 = (o: THREE.Vector3, i: number) => o.add(new THREE.Vector3(at(i), at(i + 1), at(i + 2)));
  for (let s = 0; s < 2; s++) { v3(out.ua[s], 6 * s); v3(out.fa[s], 6 * s + 3); }
  for (let s = 0; s < 2; s++) { const o = 12 + 7 * s; v3(out.th[s], o); v3(out.sn[s], o + 3); out.ank[s] += at(o + 6); }
  const q = (o: THREE.Quaternion, i: number) => {
    const d = o.x * A[i] + o.y * A[i + 1] + o.z * A[i + 2] + o.w * A[i + 3] < 0 ? -1 : 1; // keep one hemisphere
    o.set(o.x + d * at(i), o.y + d * at(i + 1), o.z + d * at(i + 2), o.w + d * at(i + 3));
  };
  q(out.hips, 26); q(out.chest, 30);
}

/** Normalizes a summed pose (total weight W). */
export function finish(o: Pose, W: number) {
  for (const v of [...o.ua, ...o.fa, ...o.th, ...o.sn]) v.normalize();
  o.ank = o.ank.map((x) => x / W);
  o.hips.normalize(); o.chest.normalize();
  return o;
}
