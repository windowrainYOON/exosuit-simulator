// His hands on something heavy (user, 2027-01-01): a crate picked up, carried and set down, and the nose of a runaway train. Says where the trunk, the hands
// and the feet have to be; main.ts bends the limbs to it. Visual only: the missions' rules (railjobs.ts, sky/jobs.ts, race.ts) know nothing of it.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), X = V(1, 0, 0);
const cl = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b), ease = (x: number) => { const q = cl(x); return q * q * (3 - 2 * q); };
export type Hand = { p: THREE.Vector3; palm: THREE.Vector3; fingers: THREE.Vector3; pole: THREE.Vector3 }; // world: the wrist, the way the palm looks, the fingers point and the elbow goes
/** w: how far trunk and legs are there, arms: the hands; feet: on the ground (w of them in `plant`); legs: [hip, knee] while they hang. pitch: of the trunk, rad from upright. */
export type Hold = { w: number; arms: number; p: THREE.Vector3; q: THREE.Quaternion; pitch: number; hands: [Hand, Hand]; plant: number; feet: [THREE.Vector3, THREE.Vector3]; legs: [[number, number], [number, number]]; curl: number; prone: boolean; each?: [number, number] }; // each: one arm alone (left, right; times arms)
const hand = (): Hand => ({ p: V(), palm: V(), fingers: V(), pole: V() });
const hold = (): Hold => ({ w: 0, arms: 0, p: V(), q: new THREE.Quaternion(), pitch: 0, hands: [hand(), hand()], plant: 0, feet: [V(), V()], legs: [[0, 0], [0, 0]], curl: 0, prone: false });

// ---------------------------------------------------------------- the train
/** m from the middle of each engine to its flat front, or to the beam over its buffers where a platform with a railing stands before the front. */
const NOSE: Record<string, [m: number, high: number]> = { a: [8.15, 1.95], b: [8.33, 1.3], c: [7, 1.3], d: [7.46, 1.3] };
/** v: m/s under which the feet come down, and are down; step: m one foot is carried back; aside: m, so the coupler passes him. */
export const PUSH = { down: [10, 6.5], skid: 3.6, step: 0.62, aside: 0.4, reach: 0.4, low: 1.16, tie: -0.17 };
/** Against the nose of a train: lying in the air behind his flames while it is fast; then the feet come down, skid over the sleepers and at last step back, pushing. */
export class Push {
  readonly h = hold(); low = 0; skid = 0; private ph = 0; private t = 0;
  constructor() { this.h.prone = true; this.h.curl = 0.06; }
  /** at: the engine's middle on the rails; way: where it goes (unit, level enough); v: m/s. */
  update(dt: number, on: boolean, at: [number, number, number], way: [number, number, number], kind: string, v: number) {
    const h = this.h; h.w += ((on ? 1 : 0) - h.w) * (1 - Math.exp(-dt * (on ? 7 : 4))); if (!on && h.w < 0.004) { h.w = 0; this.low = 0; } h.arms = ease(h.w * 1.15); if (!on) return h; // lets go: from where he was
    this.t += dt; const P = PUSH, L = this.low = 1 - ease((v - P.down[1]) / (P.down[0] - P.down[1])), n = NOSE[kind] ?? NOSE.d, W = V(...way).normalize(), S = V().crossVectors(UP, W).normalize(), O = V(...at).addScaledVector(S, P.aside);
    const wall = n[0], strain = 0.012 * Math.sin(this.t * 31) + 0.01 * Math.sin(this.t * 19.3), y = THREE.MathUtils.lerp(n[1], P.low, L) + strain;
    h.pitch = THREE.MathUtils.lerp(1.42, 0.86, L) + 0.03 * Math.sin(this.t * 5.1); h.p.copy(O).addScaledVector(W, wall + P.reach - 0.05 * L).addScaledVector(UP, y);
    h.q.setFromAxisAngle(UP, Math.atan2(-W.x, -W.z)).multiply(new THREE.Quaternion().setFromAxisAngle(X, h.pitch));
    for (const i of [0, 1]) { const o = i ? 1 : -1, q = h.hands[i]; // facing the train his left is the train's ... -S
      q.p.copy(O).addScaledVector(W, wall + 0.065).addScaledVector(UP, y + THREE.MathUtils.lerp(0.05, 0.02, L) + (i ? 0.05 : -0.03)).addScaledVector(S, o * (0.27 + 0.03 * i)); q.palm.copy(W).negate(); q.fingers.copy(UP).addScaledVector(S, -o * 0.22).normalize(); q.pole.copy(S).multiplyScalar(o).addScaledVector(UP, -0.75).addScaledVector(W, 0.2); }
    // The feet: both dig in far behind while it is too fast to step; then one after the other.
    this.skid = L * ease((v - P.skid + 1.2) / 1.4); h.plant = ease((L - 0.35) / 0.6); this.ph += dt * Math.max(0, v) / (2 * P.step);
    for (const i of [0, 1]) { const u = (((this.ph + i * 0.5) % 1) + 1) % 1, down = u < 0.6, a = down ? u / 0.6 : 1 - ease((u - 0.6) / 0.4), lift = down ? 0 : 0.16 * Math.sin((Math.PI * (u - 0.6)) / 0.4); // on the ground the foot stays and he is pushed over it, back
      const stepB = 1.12 - a * P.step, skidB = i ? 1.08 : 0.72, k = this.skid, b = THREE.MathUtils.lerp(stepB, skidB, k);
      h.feet[i].copy(O).addScaledVector(W, wall + P.reach + b - 0.1).addScaledVector(UP, P.tie + lift * (1 - k) + 0.02 * k * Math.abs(Math.sin(this.t * 23 + i * 2))).addScaledVector(S, (i ? 1 : -1) * 0.17); }
    h.legs[0] = [0.1 + 0.05 * Math.sin(this.t * 7.3), 0.16 + 0.05 * Math.sin(this.t * 9.1)]; h.legs[1] = [-0.06 + 0.05 * Math.sin(this.t * 8.1 + 1), 0.3 + 0.06 * Math.sin(this.t * 6.7)]; return h;
  }
}

// ---------------------------------------------------------------- people
/** One by each hand (src/sky/people.ts): the arms out and back a little under him, the palms round another's hand. on: somebody hangs there (right, left). */
export class Grip {
  readonly h = hold(); private a = [0, 0];
  constructor() { this.h.curl = 0.45; this.h.arms = 1; this.h.each = [0, 0]; }
  update(dt: number, on: readonly number[], body: { p: THREE.Vector3; q: THREE.Quaternion }) {
    for (const i of [0, 1]) { const k = on[1 - i] ? 1 : 0; this.a[i] += (k - this.a[i]) * (1 - Math.exp(-dt * 7)); if (this.a[i] < 0.003 && !k) this.a[i] = 0; this.h.each![i] = ease(this.a[i]); const s = i ? -1 : 1, q = this.h.hands[i], b = (x: number, y: number, z: number) => V(s * x, y, z).applyQuaternion(body.q); // left first, as everywhere here
      q.p.copy(b(0.47, -0.16, 0.36)).add(body.p); q.palm.copy(b(-0.5, 0.1, 0.85)).normalize(); q.fingers.copy(b(0.35, -0.75, 0.55)).normalize(); q.pole.copy(b(0.6, -0.5, -0.5)); }
    return this.h;
  }
  get busy() { return (this.a[0] > 0.3 ? 0.5 : 0) + (this.a[1] > 0.3 ? 0.5 : 0); }
}

// ---------------------------------------------------------------- a crate
/** size: across; deep: along the way he looks; before: its middle in his arms, body frame; grip: a wrist from its middle; lift, let: s until it is at his chest, until he stands straight again. */
export type Box = { size: number; deep: number };
export const CARRY = { down: 0.3, gap: 0.2, grip: -0.02, edge: 0.125, lift: 0.75, let: 0.55, toss: 0.6,
  over: [0.48, 0.2], hands: 0.27, press: 0.6 }; // over his head: m from the shoulders to its underside and forward; half the way between the hands; s from the chest up there
const HIGH = 0.85; // m, both crates
/** The crate's middle in the body frame: at his chest (0), pressed up over his head (1), out and round his face on the way. */
const before = (b: Box, k: number) => { const c = CARRY, z = c.gap + b.deep / 2; return V(0, THREE.MathUtils.lerp(-c.down, c.over[0] + HIGH / 2, k), THREE.MathUtils.lerp(z, c.over[1], k * k) + 0.12 * Math.sin(Math.PI * k)); };
/** What the mission says now. rest: where it stands (before) or is to stand; k: 0..1, how far the picking up or setting down is; floor: height to stand on at the crate, null = in the air. */
export type Load = { at: 'take' | 'held' | 'set'; rest: THREE.Vector3; turn: THREE.Quaternion; k: number; floor: number | null; air?: boolean; toss?: THREE.Vector3 | null; v?: THREE.Vector3 }; // air: it comes flying, only the arms go for it; toss: where it goes when it is let go of
export class Carry {
  readonly h = hold(); /** Where to draw the crate. */ readonly p = V(); readonly q = new THREE.Quaternion();
  private was: Load['at'] | null = null; private t = 9; private fwd = V(0, 0, 1); private live = false; private old: { at: 'up' | 'off' | 'toss'; load: Load } | null = null; private g = 0; private press = 0;
  constructor(private box: Box) { this.h.curl = 0.08; }
  /** up: picked up just now, off: set down. */
  event: 'up' | 'off' | null = null;
  /** body: as it would be drawn without a load. */
  update(dt: number, l: Load | null, body: { p: THREE.Vector3; q: THREE.Quaternion }) {
    const h = this.h, b = this.box; this.event = null; this.t += dt; const now = l?.at ?? null;
    if (now === 'held' && this.was === 'take') { this.old = { at: 'up', load: this.frozen! }; this.t = 0; this.event = 'up'; }
    if (this.was === 'set' && (now === null || now === 'take')) { this.old = { at: 'off', load: this.frozen! }; this.t = 0; this.event = 'off'; }
    if (this.was === 'held' && now !== 'held' && now !== 'set' && this.toss) { this.old = { at: 'toss', load: { ...(l ?? this.frozen!), rest: this.toss.clone(), turn: this.q.clone(), air: true } }; this.t = 0; this.event = 'off'; } this.toss = l?.toss ?? null;
    if (this.old && this.t > (this.old.at === 'up' ? CARRY.lift : this.old.at === 'toss' ? CARRY.toss : CARRY.let)) this.old = null; this.was = now;
    if (this.old?.at === 'off' && this.old.load.v) this.old.load.rest.addScaledVector(this.old.load.v, dt); // it drives on with the train
    { const up = l?.air || this.old?.at === 'toss' ? 1 : now === 'held' && !this.old ? 1 : 0; this.press = l?.air || this.old?.at === 'toss' ? 1 : cl(this.press + (up ? dt / CARRY.press : -dt / 0.4)); }
    // The place to bend down to, and how far he is there.
    let m: Load | null = null, e = 0, arms = 0; const o = this.old;
    if (o?.at === 'toss') { m = o.load; e = ease(this.t / CARRY.toss); arms = 1 - ease((this.t - 0.25) / 0.35); }
    else if (o) { m = o.load; e = 1 - ease(this.t / (o.at === 'up' ? CARRY.lift : CARRY.let)); arms = o.at === 'up' ? 1 : 1 - ease(this.t / 0.3); if (o.at === 'off' && l && l.k > 0) { this.old = null; } }
    if (!this.old && l && now !== 'held') { m = l; this.g += (l.k - this.g) * (1 - Math.exp(-dt * 14)); e = ease(this.g); arms = now === 'take' ? ease(this.g * 2) : 1; } else if (!l || now === 'held') this.g = 0; if (now === 'held' && !o) arms = 1;
    if (now === 'set' || now === 'take') this.frozen = { ...l!, rest: l!.rest.clone(), turn: l!.turn.clone() }; // what he let go of or took hold of
    if (!m || e < 0.02) { const f = V(0, 0, 1).applyQuaternion(body.q).setY(0); if (f.lengthSq() < 0.05) f.copy(V(0, 1, 0).applyQuaternion(body.q)).setY(0); if (f.lengthSq() > 1e-4) this.fwd.copy(f.normalize()); }
    const B = m && !m.air ? e : 0; h.w = B; h.arms = arms; h.pitch = 0; h.plant = 0;
    if (m && !m.air) { // bent over it, the knees deep if there is ground to stand on
      const F = this.fwd, S = V().crossVectors(UP, F), stand = m.floor !== null; h.pitch = stand ? 0.66 : 0.5; h.p.copy(m.rest).addScaledVector(F, -(b.deep / 2 + 0.2)).addScaledVector(UP, stand ? 0.4 : 0.6);
      h.q.setFromAxisAngle(UP, Math.atan2(F.x, F.z)).multiply(new THREE.Quaternion().setFromAxisAngle(X, h.pitch)); h.plant = stand ? 1 : 0;
      for (const i of [0, 1]) h.feet[i].copy(h.p).setY(m.floor ?? 0).addScaledVector(F, i ? -0.42 : -0.12).addScaledVector(S, (i ? -1 : 1) * 0.21); h.legs = [[-0.5, 1.9], [-0.2, 1.75]];
    }
    // The crate: on its place, or in the arms of the body as it is now.
    const P = body.p.clone().lerp(h.p, B), Q = body.q.clone().slerp(h.q, B), inP = before(b, ease(this.press)).applyQuaternion(Q).add(P); this.live = now !== null || !!o;
    if (!l && !o) { this.p.set(0, -1e4, 0); return h; }
    const free = o?.at === 'off' || (now === 'take' && !o), up = m && !free ? (m.air ? e : ease((e - 0.55) / 0.45)) : 0; // comes into his arms before he is upright, leaves them last
    if (free) { this.p.copy(m!.rest); this.q.copy(m!.turn); } else { this.p.copy(inP); this.q.copy(Q); if (m && up > 0) { this.p.lerp(m.rest, up); this.q.slerp(near(m.turn, Q), up); } }
    const stood = free && !m!.air; for (const i of [0, 1]) { const s = i ? -1 : 1, q = h.hands[i], side = V(s, 0, 0).applyQuaternion(stood ? h.q : Q), fw = V(0, 0, 1).applyQuaternion(stood ? h.q : Q); if (stood || (up > 0.5 && !m!.air)) { side.setY(0).normalize(); fw.setY(0).normalize(); }
      const open = o?.at === 'off' ? 0.16 * ease(this.t / 0.25) : now === 'take' && !o ? 0.18 * (1 - ease(this.g * 1.4 - 0.3)) : 0, u = V().crossVectors(fw, side).multiplyScalar(s);
      q.p.copy(this.p).addScaledVector(side, b.size / 2 + 0.03 + open).addScaledVector(fw, -b.deep / 2 + CARRY.edge).addScaledVector(u, CARRY.grip + (m && !m.air && m.floor === null ? 0.22 * e : 0)); const k = ease((this.press - i * 0.3) / 0.7), b0 = Math.sin(Math.PI * k); // one hand after the other goes under it
      if (k > 0) q.p.lerp(V().copy(this.p).addScaledVector(side, CARRY.hands).addScaledVector(fw, 0.06).addScaledVector(u, -HIGH / 2 - 0.045), k).addScaledVector(side, 0.16 * b0).addScaledVector(u, -0.1 * b0);
      q.palm.copy(side).multiplyScalar(k - 1).addScaledVector(u, k).normalize(); q.fingers.copy(fw).multiplyScalar(1 - 1.95 * k).addScaledVector(side, 0.35 * k + 0.6 * b0).addScaledVector(u, -0.25 * (1 - k)).normalize(); q.pole.copy(side).addScaledVector(u, -0.9 * (1 - k) - 0.15 * k).addScaledVector(fw, 0.75 * k - 0.5 * (1 - k)); }
    return h;
  }
  private frozen: Load | null = null; private toss: THREE.Vector3 | null = null;
  /** Is there a crate to draw that this class has the place of? */
  get shown() { return this.live; }
  /** Has he got hold of it (also while it comes up to him)? */
  get holds() { return this.was === 'held' || this.was === 'set' || this.old?.at === 'up'; }
}
/** A cube looks the same after quarter turns: the one nearest to `q`. */
function near(t: THREE.Quaternion, q: THREE.Quaternion) { let best = t, d = -1; for (let i = 0; i < 4; i++) { const k = t.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, (i * Math.PI) / 2)), a = Math.abs(k.dot(q)); if (a > d) d = a, best = k; } return best; }

/** Shoulder at S, wrist wanted at W: the ways of the upper arm and forearm (unit, world). Out of reach: as far as it goes. */
export function bendArm(S: THREE.Vector3, W: THREE.Vector3, pole: THREE.Vector3, U: number, F: number, ua: THREE.Vector3, fa: THREE.Vector3) {
  const to = W.clone().sub(S), D = cl(to.length(), Math.abs(U - F) + 0.05, U + F - 0.003); to.normalize(); const p = pole.clone().addScaledVector(to, -pole.dot(to)); if (p.lengthSq() < 1e-6) p.set(0, -1, 0).addScaledVector(to, to.y); p.normalize();
  const c = (U * U + D * D - F * F) / (2 * U * D); ua.copy(to).multiplyScalar(c).addScaledVector(p, Math.sqrt(Math.max(0, 1 - c * c))).normalize(); fa.copy(to).multiplyScalar(D).addScaledVector(ua, -U).normalize();
}
