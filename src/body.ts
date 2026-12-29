// How the body answers the flight, on top of the clips: the parts move one after another (head, chest, pelvis, legs), hang behind an
// acceleration, brace into it, trim with hands and feet to stay up, and every change of state winds up, bursts and settles.
// Presentation only and pure numbers: it reads the suit's motion, main.ts lays the result over the pose. Flight is untouched.
import * as THREE from 'three';

/** Angles (rad). Body frame: +Y up, +Z forward, +X left. */
export type BodyOut = {
  tx: number; ty: number; tz: number; // trunk: pitch (+ forward), twist (+ left), side bend (+ to the right)
  py: number; // pelvis twist
  hx: number; hy: number; // head: pitch (+ down), yaw (+ left), ahead of the trunk
  lp: number; lt: number; lr: number; kn: number; // legs: pitch (+ back), one forward one back (+ = left forward), roll (+ left), knees
  ax: number; ao: number; as: number; el: number; // arms: forward, out, both to the left, elbow bend
  sh: number; // shoulders up
  pu: number; // 0..1: both palms held out ahead, thrusting against the way it goes
};
const KEYS = ['tx', 'ty', 'tz', 'py', 'hx', 'hy', 'lp', 'lt', 'lr', 'kn', 'ax', 'ao', 'as', 'el', 'sh', 'pu'] as const;
type Key = (typeof KEYS)[number];
export const BODY = {
  strength: 1,
  // Spring (1/s) of each part: the head answers first, the legs last and with the most overshoot. That delay is the whip through the body.
  w: { hx: 17, hy: 17, tx: 11, ty: 12, tz: 10, py: 8, ax: 9, ao: 8, as: 8, el: 8, sh: 10, pu: 12, lp: 6.5, lt: 6, lr: 6, kn: 8 } as Record<Key, number>,
  zeta: { lp: 0.42, lr: 0.42, lt: 0.45, kn: 0.5, ax: 0.5, ao: 0.5 } as Partial<Record<Key, number>>, zeta0: 0.65,
  max: { tx: 0.4, ty: 0.4, tz: 0.3, py: 0.25, hx: 0.5, hy: 0.7, lp: 0.6, lt: 0.35, lr: 0.4, kn: 0.7, ax: 0.6, ao: 0.4, as: 0.5, el: 0.6, sh: 1, pu: 1 } as Record<Key, number>,
  accMax: 22, accTau: 0.07, accSlow: 0.9, wMax: 5, // m/s^2, s, s, rad/s: what counts as a push
  trim: 0.028, trimMore: 0.06, // rad: hand and foot corrections at rest, and more when disturbed
};
/** Attitude of the body in each state, over the clip: nobody holds still symmetrically. knee: left, right. */
const POSE: Record<string, Partial<Record<Key, number>> & { knee?: [number, number] }> = {
  hover: { tx: 0.05, kn: 0.05, ao: 0.05, el: 0.08, knee: [0.04, 0.2] },
  cruise: { tx: -0.13, hx: -0.12, lp: 0.05, ao: 0.03, knee: [0.03, 0.13] },
  fall: { tx: -0.14, hx: -0.1, knee: [0.1, 0] },
  approach: { tx: 0.1, hx: 0.16, kn: 0.1, ao: 0.2, el: 0.15, lp: -0.1, knee: [0.02, 0.32] }, // about to land: eyes on the ground, one leg ahead, arms out for balance
  stopping: { tx: 0.12, hx: 0.12, kn: 0.28, lp: -0.16, ao: 0.12, sh: 0.8, knee: [0.05, 0.2] }, // emergency stop under way: braced against the push
};
/** Wind-up, burst, settle: keys [s, value] per part, eased between. */
type Beat = Partial<Record<Key, [number, number][]>>;
export const BEATS: Record<string, Beat> = {
  cruise: { // hover -> cruise: curls up, then throws the arms back and stretches
    tx: [[0.1, 0.26], [0.3, -0.3], [0.62, -0.02], [1, 0]], hx: [[0.1, 0.12], [0.26, -0.3], [0.8, 0]], kn: [[0.12, 0.55], [0.36, -0.1], [0.7, 0.05], [1, 0]],
    lp: [[0.12, -0.4], [0.38, 0.26], [0.7, -0.05], [1.05, 0]], ax: [[0.1, 0.35], [0.3, -0.55], [0.75, 0.05], [1.05, 0]], ao: [[0.1, -0.1], [0.32, 0.3], [0.9, 0]], sh: [[0.1, 0.8], [0.35, 0], [0.4, 0]] },
  brake: { // emergency stop: the legs shoot ahead, arms thrown out in front, chest open, then it rocks back
    tx: [[0.07, 0.2], [0.26, -0.24], [0.62, 0.14], [1, -0.02], [1.3, 0]], hx: [[0.1, -0.1], [0.3, 0.22], [0.8, 0]], lp: [[0.06, 0.1], [0.28, -0.62], [0.7, 0.12], [1.1, -0.03], [1.4, 0]],
    kn: [[0.08, 0.1], [0.28, 0.5], [0.66, 0.1], [1.1, 0]], ax: [[0.06, -0.2], [0.2, 0]], ao: [[0.7, 0], [0.9, 0.12], [1.3, 0]], pu: [[0.05, 0], [0.2, 1], [0.62, 0.95], [1.05, 0]], sh: [[0.2, 1], [0.7, 0.2], [1, 0]], lt: [[0.28, 0.14], [0.8, 0]] },
  boost: { tx: [[0.09, 0.14], [0.26, -0.18], [0.75, 0]], kn: [[0.09, 0.22], [0.3, -0.04], [0.7, 0]], lp: [[0.09, -0.12], [0.3, 0.13], [0.8, 0]], ax: [[0.09, 0.12], [0.28, -0.26], [0.8, 0]], ao: [[0.09, -0.08], [0.3, 0.12], [0.8, 0]] },
  launch: { tx: [[0.14, -0.26], [0.45, 0.1], [0.95, 0]], hx: [[0.12, -0.35], [0.5, 0]], kn: [[0.14, -0.2], [0.48, 0.24], [1, 0]], lp: [[0.16, 0.2], [0.5, -0.1], [1, 0]], ax: [[0.14, -0.45], [0.5, 0.1], [1, 0]], ao: [[0.16, -0.12], [0.5, 0.04], [1.05, 0]], sh: [[0.12, 0.9], [0.5, 0]] },
  relight: { tx: [[0.1, 0.3], [0.3, -0.26], [0.7, 0.05], [1, 0]], kn: [[0.1, 0.6], [0.34, 0], [0.8, 0]], lp: [[0.1, -0.35], [0.36, 0.2], [0.9, 0]], ax: [[0.1, 0.35], [0.3, -0.4], [0.9, 0]], ao: [[0.1, 0.1], [0.32, 0.4], [1, 0]], sh: [[0.1, 1], [0.6, 0]] },
  cut: { tx: [[0.2, -0.12], [0.9, 0]], kn: [[0.22, 0.4], [1, 0]], ax: [[0.22, 0.3], [1, 0]], ao: [[0.25, 0.45], [1.1, 0]], el: [[0.25, 0.3], [1, 0]], lt: [[0.3, 0.2], [1.1, 0]], sh: [[0.2, 0.8], [0.9, 0]] }, // limp: everything floats up
  land: { tx: [[0.1, 0.24], [0.42, -0.04], [0.75, 0]], hx: [[0.1, 0.16], [0.4, -0.06], [0.7, 0]], ax: [[0.1, 0.22], [0.5, 0]], ao: [[0.12, 0.42], [0.5, 0.06], [0.8, 0]], el: [[0.1, 0.35], [0.6, 0]], sh: [[0.08, 0.9], [0.45, 0]] },
  jolt: { tx: [[0.05, -0.12], [0.3, 0.03], [0.5, 0]], hx: [[0.06, 0.1], [0.3, 0]], lp: [[0.08, -0.14], [0.35, 0.04], [0.6, 0]], kn: [[0.08, 0.14], [0.4, 0]] }, // a weapon's kick through the rest of the body
};
const ease = (x: number) => x * x * (3 - 2 * x), cl = THREE.MathUtils.clamp;
export function beatAt(keys: [number, number][], t: number) {
  let t0 = 0, v0 = 0;
  for (const [t1, v1] of keys) { if (t < t1) return v0 + (v1 - v0) * ease((t - t0) / (t1 - t0)); t0 = t1; v0 = v1; }
  return v0;
}
const zero = () => Object.fromEntries(KEYS.map((k) => [k, 0])) as BodyOut;

export type BodyState = {
  mode: string; q: THREE.Quaternion; vel: THREE.Vector3; onGround: boolean; bank: number; throttle: number; pullG: number;
  /** 0..1: how free the body is (0 = a scripted pose has it whole). */ free: number;
};
export class BodyMotion {
  readonly out = zero();
  /** Knee bend added per leg (asymmetry), ankle and hand trim per side (left, right), rad; plume 0.. = thrust share of each limb (hand L, R, foot L, R). */
  readonly knee = [0, 0]; readonly ank = [0, 0]; readonly hand = [[0, 0], [0, 0]]; readonly plume = [1, 1, 1, 1];
  private x = zero(); private v = zero(); private base = zero();
  private lastV = new THREE.Vector3(); private lastQ = new THREE.Quaternion(); private seen = false; private skip = 0;
  private fast = new THREE.Vector3(); private slow = new THREE.Vector3(); private w = new THREE.Vector3();
  private beats: { b: Beat; t: number; k: number; name: string }[] = [];
  private t = 0; private stir = 0; private fly = 0; private free = 1;

  /** Starts a beat; the same one again replaces it, another one takes over from it softly. */
  beat(name: string, k = 1) { this.beats = this.beats.filter((b) => b.name !== name); this.beats.push({ b: BEATS[name], t: 0, k, name }); if (this.beats.length > 3) this.beats.shift(); }
  reset() { for (const k of KEYS) this.x[k] = this.v[k] = this.out[k] = 0; this.beats = []; this.seen = false; this.fast.set(0, 0, 0); this.slow.set(0, 0, 0); this.w.set(0, 0, 0); }

  /** Once per drawn frame, dt = simulated seconds since the last. */
  step(dt: number, s: BodyState) {
    if (dt <= 0) return;
    dt = Math.min(dt, 0.1); this.t += dt;
    if (!this.seen) { this.lastV.copy(s.vel); this.lastQ.copy(s.q); this.seen = true; }
    // Acceleration and turning as the body feels them. A speed set in one step (a launch, a stop) is a push of a few frames, not infinite.
    const a = tmp.copy(s.vel).sub(this.lastV).divideScalar(dt); this.lastV.copy(s.vel);
    if (a.length() > BODY.accMax) a.setLength(BODY.accMax);
    this.fast.lerp(a, 1 - Math.exp(-dt / BODY.accTau)); this.slow.lerp(this.fast, 1 - Math.exp(-dt / BODY.accSlow));
    qi.copy(s.q).invert();
    const g = acc.copy(this.fast).addScaledVector(this.slow, -0.55).applyQuaternion(qi).divideScalar(9.81);
    dq.copy(this.lastQ).invert().multiply(s.q); this.lastQ.copy(s.q); if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const an = 2 * Math.acos(Math.min(1, dq.w)), sn = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w));
    rot.set(dq.x, dq.y, dq.z).multiplyScalar(an < 1e-6 ? 0 : an / sn / dt); if (rot.length() > BODY.wMax) rot.setLength(BODY.wMax);
    this.w.lerp(rot, 1 - Math.exp(-dt / 0.05));
    const w = this.w, air = !s.onGround && s.mode !== 'ground', cruise = s.mode === 'cruise', b = cruise ? cl(s.bank / (Math.PI / 2), -1, 1) : 0;
    this.fly += ((air ? 1 : 0) - this.fly) * Math.min(1, dt * 6); this.free += (s.free - this.free) * Math.min(1, dt * 9);
    this.stir += (Math.min(1, g.length() * 0.8 + w.length() * 0.35) - this.stir) * Math.min(1, dt * (this.stir < g.length() ? 8 : 1.6));

    // What each part wants. Turning: the head and chest go first, pelvis and legs are left behind. Pushed: the loose parts stay back,
    // the arms point their thrust against the way it speeds up. Lifted: it is pressed together; dropped: the limbs float.
    const T = this.base, P = POSE[s.mode] ?? {};
    for (const k of KEYS) T[k] = P[k] ?? 0;
    const up = Math.max(0, g.y), dn = Math.max(0, -g.y), L = cruise ? 0.45 : 1; // prone in cruise: along the body the push is taken by the frame
    T.hy += 0.17 * w.y; T.hx += 0.12 * w.x; T.ty += 0.09 * w.y; T.py += -0.05 * w.y; T.lt += -0.09 * w.y;
    T.tx += 0.08 * w.x - 0.1 * g.z * L + 0.09 * up; T.tz += 0.08 * g.x + 0.05 * w.z - 0.1 * b;
    T.lp += -0.13 * w.x + 0.24 * g.z * L - 0.12 * up; T.lr += -0.2 * g.x - 0.1 * w.z;
    T.kn += 0.32 * up + 0.1 * dn + 0.14 * Math.abs(g.z) * L;
    T.ax += -0.24 * g.z * L - 0.1 * up; T.as += -0.24 * g.x; T.ao += 0.05 * dn - 0.06 * up + 0.05 * Math.abs(w.y); T.el += 0.2 * dn; T.sh += 0.5 * up + 0.4 * dn;
    if (cruise) { T.kn += 0.1 * Math.max(0, -s.throttle); T.tx -= 0.03 * Math.max(0, s.pullG); T.hx -= 0.03 * Math.max(0, s.pullG); }
    if (s.mode === 'fall') for (const k of ['ax', 'ao', 'as', 'el', 'kn', 'sh'] as const) T[k] *= 0.35; // the wind holds the limbs, the fall does not swing them
    const ground = 1 - this.fly;
    for (const k of ['lp', 'lt', 'lr', 'kn', 'py'] as const) T[k] *= this.fly; // on the ground the feet decide
    for (const k of ['ax', 'as', 'ao', 'ty'] as const) T[k] *= 1 - 0.6 * ground;

    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (const k of KEYS) {
      const W = BODY.w[k], z = BODY.zeta[k] ?? BODY.zeta0, to = cl(T[k], -BODY.max[k], BODY.max[k]);
      for (let i = 0; i < n; i++) { this.v[k] += (W * W * (to - this.x[k]) - 2 * z * W * this.v[k]) * h; this.x[k] += this.v[k] * h; }
      let bt = 0;
      for (const [i, q] of this.beats.entries()) { const ks = q.b[k]; if (ks) bt += beatAt(ks, q.t) * q.k * (i < this.beats.length - 1 ? 0.5 : 1); }
      this.out[k] = (this.x[k] + bt * (ground > 0.5 && ['lp', 'lt', 'lr', 'kn'].includes(k) ? 0 : 1)) * BODY.strength * this.free;
    }
    for (const q of this.beats) q.t += dt;
    this.beats = this.beats.filter((q) => q.t < 1.5);

    // Trim: standing on four jets is balancing. Each limb corrects in its own time, harder while the body is disturbed; its flame answers.
    const A = (BODY.trim + BODY.trimMore * this.stir) * this.fly * this.free * (cruise ? 0.5 : 1), r = this.t, f = 1 + 0.5 * this.stir;
    const nz = (i: number) => 0.5 * Math.sin(r * f * (3.1 + 0.37 * i) + i * 2.4) + 0.33 * Math.sin(r * f * (7.3 - 0.41 * i) + i * 4.1) + 0.17 * Math.sin(r * (12.7 + 0.9 * i) + i);
    for (const i of [0, 1]) {
      this.hand[i][0] = 1.3 * A * nz(i); this.hand[i][1] = A * nz(i + 2); // forward, out
      this.ank[i] = 1.8 * A * nz(i + 4); this.knee[i] = (P.knee?.[i] ?? 0) * this.fly * this.free * 1 + 0.9 * A * nz(i + 6);
      this.plume[i] = 1 + 0.35 * this.fly * nz(i) * (0.6 + this.stir); this.plume[i + 2] = 1 + 0.3 * this.fly * nz(i + 4) * (0.6 + this.stir);
    }
    this.out.tz += 0.5 * A * Math.sin(r * 1.7); this.out.tx += 0.35 * A * Math.sin(r * 2.3 + 1);
  }
}
const tmp = new THREE.Vector3(), acc = new THREE.Vector3(), rot = new THREE.Vector3(), qi = new THREE.Quaternion(), dq = new THREE.Quaternion();

/** The shoulder joint goes with the arm (m, chest frame): up as the arm is raised past a third, forward as it reaches ahead, back
 * behind. d = upper arm direction (unit, chest frame), side +1 left; shrug 0..1. */
export function shoulderGive(d: THREE.Vector3, side: number, shrug: number, out: THREE.Vector3) {
  const lift = ease(cl((d.y + 0.75) / 1.6, 0, 1)), ahead = d.z;
  return out.set(side * (-0.012 * lift - 0.006 * Math.max(0, ahead)), 0.034 * lift + 0.014 * shrug, 0.022 * cl(ahead, -0.7, 1));
}

/** Holds a foot where it came down until it lifts, so no step slides. World positions of the sole. */
export class FootLock {
  private at = [new THREE.Vector3(), new THREE.Vector3()]; private last = [new THREE.Vector3(), new THREE.Vector3()];
  private on = [false, false]; private seen = false; readonly w = [0, 0];
  private still = [0, 0]; private s = [1, 1]; private from = [new THREE.Vector3(), new THREE.Vector3()]; // stood still for (s), closing step (0..1, 1 = none), where it starts
  reset() { this.on = [false, false]; this.w[0] = this.w[1] = 0; this.seen = false; this.still = [0, 0]; this.s = [1, 1]; }
  /** p = where the clip puts the sole, floor = its height, allow = may feet stick at all. Returns the target, blended (same object p). */
  step(i: number, dt: number, p: THREE.Vector3, floor: number, allow: boolean) {
    const v = this.seen && dt > 0 ? tmp.copy(p).sub(this.last[i]).setY(0).length() / dt : 9;
    this.last[i].copy(p); if (i === 1) this.seen = true;
    const h = p.y - floor, off = tmp.copy(this.at[i]).sub(p).setY(0).length();
    if (!this.on[i] && allow && h < 0.035 && v < 1.9) { this.on[i] = true; if (this.w[i] < 0.05) this.at[i].copy(p); else this.at[i].lerp(p, 1 - this.w[i]); }
    else if (this.on[i] && (!allow || h > 0.06 || off > 0.3)) this.on[i] = false;
    // Left standing in mid-stride: one foot after the other is lifted under the hips.
    this.still[i] = this.on[i] && v < 0.25 ? this.still[i] + dt : 0;
    if (this.s[i] < 1) { this.s[i] = this.on[i] ? Math.min(1, this.s[i] + dt / 0.38) : 1; this.at[i].copy(this.from[i]).lerp(p, ease(this.s[i])); }
    else if (this.still[i] > 0.25 && off > 0.07 && this.s[1 - i] >= 1) { this.s[i] = 0; this.from[i].copy(this.at[i]); }
    if (this.s[i] < 1) p.y += 0.055 * Math.sin(Math.PI * this.s[i]);
    this.w[i] += ((this.on[i] ? 1 : 0) - this.w[i]) * Math.min(1, dt * (this.on[i] ? 30 : 12));
    p.x += (this.at[i].x - p.x) * this.w[i]; p.z += (this.at[i].z - p.z) * this.w[i];
    return this.w[i];
  }
}

export const WEIGHT = {
  strength: 1,
  dip: 0, dipRun: 0.032, dipMax: 0.15, dipW: 22, // m: how far the hips sink into a footfall, walking and at full run; spring (1/s)
  nod: 0, nodRun: 0.03, nodW: 9.5, sway: 0, // rad: the chest arrives after the hips; sway would lean it over the foot that carries (0: that reads as a waddle)
  start: { dip: 0.06, dipT: 0.16, lean: 0.2, leanT: 0.42 }, // a motor suit sinks into its legs, then drives out all at once
  stop: { dip: 0.04, dipT: 0.4, lean: 0.2, leanT: 0.2 }, // the feet stop, the mass above goes on, then comes back
  cadence: 0.07, reach: 0.07, // at a full run: fewer steps, longer ones
};
/** Weight on the ground: heavy steel driven by strong motors. Speed and controls are untouched; what shows is where the force goes. */
export class Weight {
  /** m, down; rad: chest forward, chest to the right. */ dip = 0; nod = 0; sway = 0; steps = 0;
  private dv = 0; private nv = 0; private sv = 0; private up = [false, false]; private was = [0, 0]; private dig = { t: 9, dip: 0, dipT: 0.1, lean: 0, leanT: 0.1 };
  reset() { this.dip = this.nod = this.sway = this.dv = this.nv = this.sv = 0; this.up = [false, false]; this.dig.t = 9; }
  push(kind: 'start' | 'stop', k = 1) { const g = WEIGHT[kind]; this.dig = { t: 0, dip: g.dip * k, dipT: g.dipT, lean: g.lean * k, leanT: g.leanT }; }
  /** h = height of each sole over the lower one (left, right); run 0..1. on = stands on its feet and no scripted pose has it. ahead = how far each sole is in front of the body: a foot that skims the floor on its way forward has not landed yet. */
  step(dt: number, h: [number, number], speed: number, run: number, on: boolean, ahead: [number, number] = [0, 0]) {
    if (dt <= 0) return;
    const W = WEIGHT, go = on ? THREE.MathUtils.smoothstep(speed, 0.25, 0.9) : 0;
    for (const i of [0, 1]) {
      if (h[i] > 0.05) this.up[i] = true;
      else if (h[i] < 0.02 && this.up[i] && ahead[i] - this.was[i] < 0.25 * dt) { // down it comes: an impulse, sized so that the spring peaks at dip / nod
        this.up[i] = false; if (!go) continue;
        this.steps++; this.dv += (W.dip + (W.dipRun - W.dip) * run) * go * W.dipW * 1.8; this.nv += (W.nod + (W.nodRun - W.nod) * run) * go * W.nodW * 1.7;
      }
    }
    this.was = [...ahead];
    const d = this.dig; d.t += dt;
    const dT = on && d.t < d.dipT ? d.dip : 0, nT = on && d.t < d.leanT ? d.lean : 0, sT = go * (1 - 0.5 * run) * W.sway * cl((h[0] - h[1]) / 0.08, -1, 1); // left foot up: over the right one
    const n = Math.max(1, Math.ceil(dt * 240)), e = Math.min(dt, 0.1) / n;
    for (let i = 0; i < n; i++) {
      this.dv += (W.dipW ** 2 * (dT - this.dip) - 2 * 0.5 * W.dipW * this.dv) * e; this.dip = cl(this.dip + this.dv * e, -0.02, W.dipMax);
      this.nv += (W.nodW ** 2 * (nT - this.nod) - 2 * 0.45 * W.nodW * this.nv) * e; this.nod = cl(this.nod + this.nv * e, -0.2, 0.35);
      this.sv += (64 * (sT - this.sway) - 2 * 0.6 * 8 * this.sv) * e; this.sway += this.sv * e;
    }
  }
}
