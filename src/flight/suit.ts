// The suit's flight, one step at a time. Pure: no scene objects, three.js math only.
// Frame: +Y up, +Z forward, -X right, +X left. J = exhaust direction, F = -J = reaction force.
// A step: what the hands say (sticks, modes) -> the state it flies in (hover, cruise, fall, ground) -> stops and landings -> attitude, move, contact.
import { Quaternion, Vector3 } from 'three';
import { cfg, DT } from './config';
import { cruise } from './cruise';
import { fall } from './fall';
import { groundStep } from './ground';
import { hover, steerPath } from './hover';
import { flipStep, landForce, landWatch, startFlip, stopForce } from './landing';
import { clingStep, ease, grab, keepFlying } from './carried';
import { change, gestures, settled } from './modes';
import { type Frame, State } from './state';
import { agility, armThrottle, clamp, DEG, type Input, Y, ZERO_INPUT } from './sticks';
import { contact, groundAt, wallAhead } from './world';

export class Suit extends State {
  step(inp: Input, dt = DT) {
    this.hardLanded = false;
    this.crashed = this.barred = this.lowRoof = false;
    this.softLanded = false;
    this.braked = false;
    this.launched = false; this.gripped = this.letGo = false;
    this.jumped = this.jumpLanded = false;
    this.t += dt;
    if (this.stun > 0) { this.stun -= dt; inp = ZERO_INPUT; }
    if (this.slam) inp = ZERO_INPUT;
    if (this.wind) { if (this.cling) { clingStep(this, inp, dt); return; } keepFlying(this); ease(this, inp, dt); }
    if (!this.wind) landWatch(this, inp, dt);
    if (this.autoLand && !this.onGround) inp = ZERO_INPUT;
    // Steep dive ground avoidance cannot save: superhero landing (tumble, then feet-first slam).
    // Free fall: the landing tumble starts higher the faster the fall, so it has time to play out (0.5 s of fall + 12 m).
    if (this.mode === 'fall' && this.vel.y < -8 && this.pos.y - groundAt(this) < 12 + 0.5 * -this.vel.y) startFlip(this);
    if (this.mode === 'cruise' && this.gcasFail && this.pos.y - groundAt(this) < cfg.heroAlt && this.vel.y < -8 && this.vel.y < -this.vel.length() * Math.sin(25 * DEG)) startFlip(this);
    if (this.mode === 'flip') { flipStep(this, dt); return; }
    inp = settled(this, inp, dt);
    const { lx: xL, ly: yL, rx: xR, ry: yR } = inp, ask = this.ask; this.ask = null;
    // Settled on the ground (not climbing): walk. Off the ground again (roof edge, launch): hover.
    if (this.mode === 'hover' && this.onGround && this.stun <= 0 && !this.slam && armThrottle(xL, xR) <= 0) { this.mode = 'ground'; this.groundLatch = true; this.lastLook = this.look; this.follow = false; if (this.autoLand) this.rolling = 1e-6; this.autoLand = false; }
    if (this.mode === 'ground') { groundStep(this, inp, dt); return; }
    const wasHover = this.mode === 'hover', m = cfg.mass;
    const f: Frame = {
      inp, dt, ask, wasHover, boost: 1, heavy: 1, sx: clamp(xL + xR, -1, 1), sy: (yL + yR) / 2, // average: both thumbs need full throw for full command
      u: this.up(), hq: new Quaternion().setFromAxisAngle(Y, wasHover ? this.look : this.heading), force: new Vector3(0, -m * cfg.g, 0), target: this.q,
    };
    const cut = gestures(this, f);
    change(this, f, cut); if (this.wind) keepFlying(this);
    this.fly(f);
    this.turn(f);
    if (this.wind) this.vel.add(this.wind); // walls stand still, the air does not
    this.brakeForWall(f.force);
    this.vel.addScaledVector(f.force, dt / m);
    const py = this.pos.y;
    this.pos.addScaledVector(this.vel, dt);
    contact(this, py);
    if (this.wind) { this.vel.sub(this.wind); keepFlying(this); grab(this); }
  }

  /** The forces and the attitude of the state it is in now. */
  private fly(f: Frame) {
    const m = cfg.mass, g = cfg.g, { force, u, hq } = f, hovering = this.mode === 'hover';
    f.boost = agility(f.inp, hovering ? cfg.hoverAgility : cfg.agility);
    if (this.mode !== 'hover') this.vert = this.vertK = this.vertOff = 0, this.holdY = null;
    if (!f.wasHover && this.mode === 'hover') this.downLatch = true;
    if (!f.wasHover || this.mode !== 'hover') this.look = this.lastLook = this.heading, this.follow = false, hq.setFromAxisAngle(Y, this.heading);
    if (hovering) hover(this, f); else if (this.mode === 'fall') fall(this, f); else cruise(this, f);
    if (!this.vert) this.Ffeet.copy(u).multiplyScalar(this.thrust);
    force.add(this.Ffeet);
    if (hovering && this.steerK) steerPath(this, force);
    if (this.stopping) stopForce(this, force, f.dt); else if (this.autoLand && hovering) landForce(this, force);
    this.gLoad = force.clone().addScaledVector(Y, m * g).length() / (m * g);
    this.JL.copy(this.FL).negate();
    this.JR.copy(this.FR).negate();
  }

  /** Attitude: PD torque (unit inertia), critically damped. */
  private turn({ target, boost, heavy, dt }: Frame) {
    const e = new Quaternion().copy(target).multiply(this.q.clone().invert());
    if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w);
    const s = Math.sqrt(Math.max(0, 1 - e.w * e.w));
    const err = s < 1e-6 ? new Vector3() : new Vector3(e.x, e.y, e.z).multiplyScalar((2 * Math.acos(clamp(e.w, -1, 1))) / s);
    const wn = (this.mode === 'hover' ? cfg.hoverWn : this.thumbs && this.mode === 'cruise' ? cfg.touchWn : cfg.attWn) * (1 + (boost - 1) * heavy) * (0.5 + 0.5 * heavy);
    // Implicit PD step: stays stable at high wn*dt (explicit Euler blew up near wn = 30).
    this.w.addScaledVector(err, wn * wn * dt).divideScalar(1 + 2 * wn * dt + wn * wn * dt * dt);
    const wl = this.w.length();
    if (wl > 1e-9) this.q.premultiply(new Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * dt)).normalize();
  }

  /** Wall ahead at more than crashSpeed: brakes hard along the wall normal to stop just in front of it. */
  private brakeForWall(force: Vector3) {
    const m = cfg.mass, g = cfg.g;
    const wall = wallAhead(this);
    if (wall) {
      const vn = -this.vel.dot(wall.n);
      if (vn > cfg.crashSpeed) {
        force.addScaledVector(wall.n, m * Math.min((vn * vn) / (2 * Math.max(wall.t * vn - 1.5, 0.3)), cfg.wallBrakeG * g));
        if (!this.wallBraking) this.braked = true; // HUD BRAKE + haptic, once per brake
        this.wallBraking = true;
      } else this.wallBraking = false;
    } else this.wallBraking = false;
  }
}
