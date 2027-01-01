// The helper jets (user, 2027-01-01): two beside the spine under the airbrake's plates, two in each calf behind plates of their own, and one under the ribs on
// each side. Hands and feet carry him; back and calves only join in when his hands are not free (aiming, a load, a train) or when it takes more push than they
// give (a start from the ground, a full climb, a full boost, a run); in a hover the back pair idles along. The pair under the ribs never pushes him along or up:
// it throws his chest round, in a hard turn and when he pulls the nose up hard, and is out as soon as he flies straight. Visual only, like the airbrake.
export const BACKJET = {
  open: 0.62, // how far the back plates open for it (1 = the airbrake's full opening)
  idle: 0.17, // back, in any hover
  run: 0.5, sprint: 1, // back, on a steady run, and while it gains speed
  rise: 1.7, // s after a start from the ground
  full: 0.8, // stick or throttle from which on it is all he has
  gain: 2.5, // m/s² gained in cruise that is a boost
  pull: [2.6, 1.7, 6], // g toward his back (gravity not counted): the ribs light above the first, go out under the second, full at the third
  length: 0.95, // m of flame at full thrust
  at: [0.082, 0.205, -0.125] as const, // the left one in the chest frame (m)
};
/** Under the ribs: the left one in the chest frame (m), just below the edge of the breastplate; in: how far it stands back in there while it is out; the way it blows. */
export const RIB = { at: [0.132, -0.064, 0.082] as const, in: [-0.012, 0.045, -0.035] as const, way: [0.16, -0.8, 0.58] as const, length: 0.6, r: 0.026 };
/** The plates in the calves: full angle (rad), m of flame, and the way it blows: from straight down the limb (0) out to the plate's own side (1). */
export const PLATE = { calf: { angle: 0.8, length: 0.5, out: 0.38, r: 0.022 } };
export type JetState = { mode: string; onGround: boolean; running: boolean; launched: boolean; launchT: number; vert: number; vClimb: boolean; throttle: number; crashed: boolean; stun: number; slam: boolean; cling: unknown; vel: { x: number; y: number; z: number } };
const cl = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b), ease = (x: number) => { const q = cl(x); return q * q * (3 - 2 * q); };

/** One plate and the flame behind it: open 0..1, thrust 0..1 (only once the plate is out of the way). */
export class Flap {
  s = 0; k = 0; want = 0; private v = 0; private wait = 0;
  step(dt: number, w: number, shut = false) {
    if (w > 0) this.want = w, this.wait = 0.35; else if ((this.wait -= dt) <= 0 || shut) this.want = 0; // no flutter between two pushes
    const to = this.want > 0 ? 0.74 + 0.26 * this.want : 0, f = 15, z2 = 2 * 0.7 * f; // ~0.25 s, a small overshoot
    this.v = (this.v + f * f * (to - this.s) * dt) / (1 + z2 * dt + f * f * dt * dt); this.s = cl(this.s + this.v * dt); if (!to && this.s < 0.002) this.s = this.v = 0;
    const out = this.want * ease((this.s - 0.45) / 0.27); this.k += (out - this.k) * Math.min(1, dt * (out > this.k ? 14 : 9)); if (this.k < 0.004 && !out) this.k = 0;
  }
}
/** hold: he pushes against a train; busy: how far his hands are not free for flying, 0..1; brake: how far the airbrake is open. */
export type Need = { hold?: boolean; busy?: number; brake?: number; up?: { x: number; y: number; z: number } }; // up: the way his back looks
export class BackJet {
  readonly back = new Flap(); readonly chest = new Flap(); readonly calf = new Flap();
  /** Which way the back pair blows: 0 down along the back (in the air), 1 straight back (upright on his feet). */
  aft = 0;
  /** Per back plate, in the order of FLAPS. */
  readonly u = [0, 0, 0];
  private rise = 0; private gain = 0; private last = -1; private was = ''; private pull = 0; private v0 = { x: 0, y: 0, z: 0 };
  /** All of them together 0..1, for the sound. */
  get k() { return Math.min(1, Math.max(this.back.k, 0.8 * this.chest.k, 0.8 * this.calf.k)); }
  step(dt: number, st: JetState, { hold = false, busy = 0, brake = 0, up }: Need = {}) {
    const V = Math.hypot(st.vel.x, st.vel.y, st.vel.z); this.gain += (cl(this.last < 0 ? 0 : (V - this.last) / dt, -40, 40) - this.gain) * Math.min(1, dt * 6); this.last = V;
    if (st.launched && (this.was === 'ground' || st.onGround || this.rise > 0)) this.rise = BACKJET.rise; else this.rise = Math.max(0, this.rise - dt); const foot = st.mode === 'ground'; this.was = st.mode;
    { const w = this.v0, a = [(st.vel.x - w.x) / dt, (st.vel.y - w.y) / dt, (st.vel.z - w.z) / dt]; w.x = st.vel.x; w.y = st.vel.y; w.z = st.vel.z; let g = up && Math.hypot(...a) < 250 ? (a[0] * up.x + a[1] * up.y + a[2] * up.z) / 9.81 : 0; if (st.mode !== 'cruise') g = 0; this.pull += (g - this.pull) * Math.min(1, dt * 12); }
    let back = 0, chest = 0, calf = 0; const all = (b: number, l: number) => { back = Math.max(back, b); calf = Math.max(calf, l); }, B = BACKJET, fast = cl(this.gain / 5);
    if (st.crashed || st.stun > 0 || st.slam || st.cling || st.mode === 'fall' || st.mode === 'flip') this.rise = 0;
    else if (hold) all(1, 1);
    else if (foot) { if (st.launchT > 0) all(0.3, 0.25); else if (st.running && V > 2) all(B.run + (B.sprint - B.run) * fast, fast > 0.25 ? 0.7 * fast : 0); }
    else {
      if (this.rise > 0) { const r = 0.55 + 0.45 * cl(this.rise / 0.8); all(r, r); }
      if (st.mode === 'hover') { back = Math.max(back, B.idle); if (busy > 0) all(0.25 + 0.4 * busy, 0.3 + 0.3 * busy); if (st.vert > B.full && st.vel.y > 1) all(0.75, 0.6); }
      if (st.vClimb) all(0.85, 0.8);
      if (st.mode === 'cruise') { const t = cl(st.throttle); if (busy > 0) all(0.3 + 0.5 * t * busy, 0.3 + 0.5 * t * busy); if (t > B.full && this.gain > B.gain * (this.calf.want > 0 ? 0.3 : 1)) all(1, 1);
        if (this.pull > B.pull[this.chest.want > 0 ? 1 : 0]) chest = 0.5 + 0.5 * cl((this.pull - B.pull[0]) / (B.pull[2] - B.pull[0])); }
      if (brake > 0.05) back = calf = 0; // the back plates brake
    }
    this.back.step(dt, back, brake > 0.05); this.chest.step(dt, chest); this.calf.step(dt, calf);
    this.aft += ((foot && !hold ? 1 : 0) - this.aft) * Math.min(1, dt * 7); const s = this.back.s * B.open;
    this.u[0] = ease((s - 0.06) / 0.6); this.u[1] = ease(s / 0.9); this.u[2] = 0.75 * ease((s - 0.05) / 0.9);
  }
}
