// The back jets (user, 2027-01-01): the plates over the shoulder blades open and two flames come out beside the spine, whenever he needs more push than
// hands and feet give: a run, a start from the ground, a climb, gaining speed in cruise, and against a train. Visual only, like the airbrake, whose plates
// these are: it reads the flight state and never changes it.
export const BACKJET = {
  open: 0.62, // how far the plates open for it (1 = the airbrake's full opening)
  run: 0.5, sprint: 1, // thrust on a steady run, and while it gains speed
  rise: 1.7, // s after a start from the ground
  climb: 0.75, gain: 2.5, // thrust on a climb; m/s² gained in cruise that is a push
  length: 0.95, // m of flame at full thrust
  at: [0.082, 0.205, -0.125] as const, // the left one in the chest frame (m)
};
export type JetState = { mode: string; onGround: boolean; running: boolean; launched: boolean; launchT: number; vert: number; vClimb: boolean; throttle: number; crashed: boolean; stun: number; slam: boolean; cling: unknown; vel: { x: number; y: number; z: number } };
const cl = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b), ease = (x: number) => { const q = cl(x); return q * q * (3 - 2 * q); };

export class BackJet {
  /** Plates 0..1, thrust asked for 0..1, thrust out of the nozzles 0..1 (only once the plates are out of the way). */
  s = 0; want = 0; k = 0;
  /** Which way it blows: 0 down along the back (lying in the air), 1 straight back (upright on his feet). */
  back = 0;
  /** Per plate, in the order of FLAPS. */
  readonly u = [0, 0, 0];
  private v = 0; private rise = 0; private gain = 0; private last = -1; private wait = 0; private was = '';
  /** One physics step. hold: he pushes against something; brake: the airbrake has the plates. */
  step(dt: number, st: JetState, hold = false, brake = false) {
    const V = Math.hypot(st.vel.x, st.vel.y, st.vel.z); this.gain += (cl(this.last < 0 ? 0 : (V - this.last) / dt, -40, 40) - this.gain) * Math.min(1, dt * 6); this.last = V;
    if (st.launched && (this.was === 'ground' || st.onGround || this.rise > 0)) this.rise = BACKJET.rise; else this.rise = Math.max(0, this.rise - dt); const foot = st.mode === 'ground'; this.was = st.mode;
    let w = 0;
    if (st.crashed || st.stun > 0 || st.slam || st.cling || st.mode === 'fall' || st.mode === 'flip') this.rise = 0;
    else if (hold) w = 1;
    else if (foot) w = st.launchT > 0 ? 0.3 : st.running && V > 2 ? BACKJET.run + (BACKJET.sprint - BACKJET.run) * cl(this.gain / 5) : 0;
    else if (brake) w = 0;
    else if (this.rise > 0) w = 0.55 + 0.45 * cl(this.rise / 0.8);
    else if (st.vClimb || (st.mode === 'hover' && st.vert > 0 && st.vel.y > 1)) w = BACKJET.climb;
    else if (st.mode === 'cruise' && st.throttle > 0.3 && this.gain > BACKJET.gain * (this.want > 0 ? 0.3 : 1)) w = 0.5 + 0.5 * cl(st.throttle);
    if (w > 0) this.want = w, this.wait = 0.35; else if ((this.wait -= dt) <= 0 || brake) this.want = 0; // no flutter between two pushes
    const to = this.want > 0 ? BACKJET.open * (0.82 + 0.18 * this.want) : 0, f = 15, z2 = 2 * 0.7 * f; // ~0.25 s, a small overshoot
    this.v = (this.v + f * f * (to - this.s) * dt) / (1 + z2 * dt + f * f * dt * dt); this.s = cl(this.s + this.v * dt); if (!to && this.s < 0.002) this.s = this.v = 0;
    const out = this.want * ease((this.s / BACKJET.open - 0.45) / 0.4); this.k += (out - this.k) * Math.min(1, dt * (out > this.k ? 14 : 9)); if (this.k < 0.004 && !out) this.k = 0;
    this.back += ((foot && !hold ? 1 : 0) - this.back) * Math.min(1, dt * 7);
    this.u[0] = ease((this.s - 0.06) / 0.6); this.u[1] = ease(this.s / 0.9); this.u[2] = 0.75 * ease((this.s - 0.05) / 0.9);
  }
}
