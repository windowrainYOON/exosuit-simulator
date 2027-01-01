// The helper jets (user, 2027-01-01), each behind a plate that opens first and blowing along under it, wherever it points: one under each shoulder blade (the
// whole plate lifts), three under each side of the breast (like ribs, one lifting under the other), two in each calf. Hands and feet carry him; back and calves
// only join in when his hands are not free (aiming, a load, a train) or when it takes more push than they give (a start from the ground, a full climb, a full
// boost, a run); in a hover the back pair idles along. The ribs never push him along or up: they throw his chest round, in a hard turn and when he pulls the
// nose up hard, and shut as soon as he flies straight. Visual only, like the airbrake.
export const BACKJET = {
  idle: 0.17, // back, in any hover
  run: 0.5, sprint: 1, // back, on a steady run, and while it gains speed
  rise: 1.7, // s after a start from the ground
  full: 0.8, // stick or throttle from which on it is all he has
  gain: 2.5, // m/s² gained in cruise that is a boost
  pull: [2.6, 1.7, 6], // g toward his back (gravity not counted): the ribs light above the first, go out under the second, full at the third
};
/** In cruise one looks along the back flames from behind: the flat fan would be a line, so it fills out (user, 2027-01-01). wide and deep as in `PLATE`, m longer. */
export const CRUISE_FAN = { wide: 2, deep: 1.15, longer: 0.07 };
/** The plates over the jets, by name (src/jetplates.json has hinge, full angle and nozzle of each): m of flame, radius of the nozzle, its width along the hinge and its depth (times the radius), how much it flares toward its end, and how far the plate opens for a jet (1 = its full angle). The calves (user, 2027-01-01): plate half open, a short flat fan from under its edge, down the leg toward the foot; the two of a leg run into one. */
export const PLATE: Record<string, { length: number; r: number; wide: number; deep?: number; flare?: number; open: number }> = {
  rib0: { length: 0.16, r: 0.017, wide: 1.5, deep: 0.6, flare: 2, open: 1 }, rib1: { length: 0.17, r: 0.017, wide: 1.5, deep: 0.6, flare: 2, open: 1 }, rib2: { length: 0.18, r: 0.017, wide: 1.5, deep: 0.6, flare: 2, open: 1 },
  hatch: { length: 0.4, r: 0.028, wide: 2.1, deep: 0.38, flare: 2.8, open: 0.8 }, calfin: { length: 0.25, r: 0.022, wide: 1.1, deep: 0.45, flare: 3, open: 0.55 }, calfout: { length: 0.25, r: 0.022, wide: 1.1, deep: 0.45, flare: 3, open: 0.55 },
};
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
  /** How far the back plates lift: little in a hover (the flame stays at his back), wide on a run (it blows straight back). */
  hatch = 0;
  /** How far the back flames have filled out for cruise, 0..1. */
  full = 0;
  /** The three ribs of a side, from the top: one after the other. */
  readonly ribs = [0, 0, 0];
  private rise = 0; private gain = 0; private last = -1; private was = ''; private pull = 0; private lift = 0.55; private v0 = { x: 0, y: 0, z: 0 };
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
    this.full += ((st.mode === 'cruise' ? 1 : 0) - this.full) * Math.min(1, dt * 5);
    this.back.step(dt, back, brake > 0.05); this.chest.step(dt, chest); this.calf.step(dt, calf);
    this.lift += ((foot ? 1.2 : 0.55 + 0.45 * cl(this.back.want / 0.6)) - this.lift) * Math.min(1, dt * 6); this.hatch = this.back.s * this.lift;
    for (let i = 0; i < 3; i++) this.ribs[i] = ease((this.chest.s - 0.16 * i) / 0.68);
  }
}
