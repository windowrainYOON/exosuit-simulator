// The suit's motion clips (retargeted from Quaternius' Universal Animation Library, CC0), baked by
// scripts/anim2json.mjs into public/models/anims.json: limb directions in the body frame, ankle pitch, pelvis / chest
// rotation, mean finger joint angle per hand and forearm cover (weapon bay lid) opening per arm, per frame.
import * as THREE from 'three';

type Clip = { dur: number; speed: number; frames: number[][]; v?: number[]; lead?: number[] }; // v: ground speed per frame (starts and stops), lead: left foot ahead of the right (m)
export type Anims = { legLen: number; fist: Record<string, number[]>; clips: Record<string, Clip> };
export type Pose = { ua: THREE.Vector3[]; fa: THREE.Vector3[]; th: THREE.Vector3[]; sn: THREE.Vector3[]; ank: number[]; hips: THREE.Quaternion; chest: THREE.Quaternion; curl: number[]; cov: number[] };

export async function loadAnims(): Promise<Anims> {
  const get = async (n: string) => (await fetch(`${import.meta.env.BASE_URL}models/${n}.json`)).json();
  const [a, g] = await Promise.all([get('anims') as Promise<Anims>, get('ground').catch(() => ({ clips: {} })) as Promise<Pick<Anims, 'clips'>>]);
  Object.assign(a.clips, g.clips); // motion capture for the ground (scripts/mocap.py) in place of the library's
  if (a.clips.Land_Hard) a.clips.Land_Hero = armsSwapped(a.clips.Land_Hard);
  return a;
}
/** The same clip with left and right arm (and the chest that carries them) exchanged, the legs as they are. */
export function armsSwapped(c: Clip): Clip {
  return { ...c, frames: c.frames.map((f) => { const g = f.slice(); for (let i = 0; i < 6; i++) { const s = i % 3 ? 1 : -1; g[i] = s * f[6 + i]; g[6 + i] = s * f[i]; } g[31] = -f[31]; g[32] = -f[32]; for (const i of [34, 36]) g[i] = f[i + 1], g[i + 1] = f[i]; return g; }) };
}

/** How far the left foot is ahead of the right in a frame (leg directions; ~m). */
export const leadOf = (f: number[]) => 0.41 * (f[14] - f[21]) + 0.41 * (f[17] - f[24]);
/** Phase of loop `name` whose feet stand and swing like frame k of clip `from`. */
export function matchPhase(a: Anims, name: string, from: string, k: number) {
  const L = a.clips[name].frames, F = a.clips[from].frames, n = L.length, j = Math.max(1, Math.min(F.length - 1, k));
  const x = leadOf(F[j]), d = (leadOf(F[j]) - leadOf(F[j - 1])) * (F.length - 1) / a.clips[from].dur;
  let best = 0, e0 = Infinity;
  for (let i = 0; i < n; i++) { const y = leadOf(L[i]), dy = (leadOf(L[(i + 1) % n]) - leadOf(L[(i + n - 1) % n])) * n / 2 / a.clips[name].dur, e = Math.abs(y - x) + 0.12 * Math.abs(dy - d); if (e < e0) e0 = e, best = i; }
  return best / n;
}
/** Second of clip `name` within [t0, t1] whose feet are like loop `from` at phase p. */
export function matchTime(a: Anims, name: string, from: string, p: number, t0: number, t1: number) {
  const C = a.clips[name], L = a.clips[from], n = L.frames.length, i = Math.round((((p % 1) + 1) % 1) * n) % n, r = (C.frames.length - 1) / C.dur;
  const x = leadOf(L.frames[i]), d = (leadOf(L.frames[(i + 1) % n]) - leadOf(L.frames[(i + n - 1) % n])) * n / 2 / L.dur;
  let best = t0, e0 = Infinity;
  for (let k = Math.max(1, Math.ceil(t0 * r)); k <= t1 * r && k < C.frames.length - 1; k++) { const e = Math.abs(leadOf(C.frames[k]) - x) + 0.12 * Math.abs((leadOf(C.frames[k + 1]) - leadOf(C.frames[k - 1])) * r / 2 - d); if (e < e0) e0 = e, best = k / r; }
  return best;
}

const V = () => new THREE.Vector3(), Qi = () => new THREE.Quaternion(0, 0, 0, 0);
export const emptyPose = (): Pose => ({ ua: [V(), V()], fa: [V(), V()], th: [V(), V()], sn: [V(), V()], ank: [0, 0], hips: Qi(), chest: Qi(), curl: [0, 0], cov: [0, 0] });

/** Adds clip `name` at phase p (0..1; wraps, or holds the last frame when `once`) with weight w into `out` (sums; call finish() after). */
export function addClip(out: Pose, a: Anims, name: string, p: number, w: number, once = false, mirror = false) {
  if (w <= 0) return;
  if (mirror) { // seen in a mirror: left and right exchanged
    const m = emptyPose(); addClip(m, a, name, p, w, once);
    for (const [o, i] of [[out.ua, m.ua], [out.fa, m.fa], [out.th, m.th], [out.sn, m.sn]] as const) for (const s of [0, 1]) o[s].add(i[1 - s].setX(-i[1 - s].x));
    for (const s of [0, 1]) { out.ank[s] += m.ank[1 - s]; out.curl[s] += m.curl[1 - s]; out.cov[s] += m.cov[1 - s]; }
    for (const [o, i] of [[out.hips, m.hips], [out.chest, m.chest]] as const) { i.set(i.x, -i.y, -i.z, i.w); const d = o.dot(i) < 0 ? -1 : 1; o.set(o.x + d * i.x, o.y + d * i.y, o.z + d * i.z, o.w + d * i.w); }
    return;
  }
  const c = a.clips[name], n = c.frames.length;
  const x = once ? THREE.MathUtils.clamp(p, 0, 1) * (n - 1) : (((p % 1) + 1) % 1) * n, k = Math.floor(x), f = x - k;
  const A = c.frames[k], B = c.frames[once ? Math.min(k + 1, n - 1) : (k + 1) % n];
  const at = (i: number) => (A[i] + (B[i] - A[i]) * f) * w;
  const v3 = (o: THREE.Vector3, i: number) => o.add(new THREE.Vector3(at(i), at(i + 1), at(i + 2)));
  for (let s = 0; s < 2; s++) { v3(out.ua[s], 6 * s); v3(out.fa[s], 6 * s + 3); }
  for (let s = 0; s < 2; s++) { const o = 12 + 7 * s; v3(out.th[s], o); v3(out.sn[s], o + 3); out.ank[s] += at(o + 6); }
  const q = (o: THREE.Quaternion, i: number) => {
    const d = o.x * A[i] + o.y * A[i + 1] + o.z * A[i + 2] + o.w * A[i + 3] < 0 ? -1 : 1; // keep one hemisphere
    o.set(o.x + d * at(i), o.y + d * at(i + 1), o.z + d * at(i + 2), o.w + d * at(i + 3));
  };
  q(out.hips, 26); q(out.chest, 30);
  out.curl[0] += at(34); out.curl[1] += at(35);
  out.cov[0] += at(36); out.cov[1] += at(37);
}

/** Normalizes a summed pose (total weight W). */
export function finish(o: Pose, W: number) {
  for (const v of [...o.ua, ...o.fa, ...o.th, ...o.sn]) v.normalize();
  o.ank = o.ank.map((x) => x / W);
  o.curl = o.curl.map((x) => x / W);
  o.cov = o.cov.map((x) => x / W);
  o.hips.normalize(); o.chest.normalize();
  return o;
}
