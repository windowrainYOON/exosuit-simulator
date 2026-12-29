// Pure flight physics. No scene objects: three.js math only.
// Frame: +Y up, +Z forward, -X right, +X left.
// Stick y > 0 = pushed up. J = exhaust direction, F = -J = reaction force.
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { cfg, DT } from './config';

export interface Input {
  lx: number; ly: number; rx: number; ry: number; // sticks, -1..1
  lt: number; rt: number; // triggers, 0..1
  to: number; // take-off button (ground), 0 / 1
  rk: number; // rocket button, 0 / 1 (weapons only)
  ms: number; // missile button, 0 / 1 (weapons only)
}
export const ZERO_INPUT: Input = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, to: 0, rk: 0, ms: 0 };

const DEG = Math.PI / 180;
const Y = new Vector3(0, 1, 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Stick deflection -> tilt degrees (signed). Log curve inside trim, steep outside. */
export function shape(a: number, i = cfg.innerMaxDeg, o = cfg.outerMaxDeg): number {
  const s = Math.min(Math.abs(a), 1);
  const { trim, logK: k } = cfg;
  const d = s <= trim
    ? (i * Math.log1p((k * s) / trim)) / Math.log1p(k)
    : i + ((o - i) * (s - trim)) / (1 - trim);
  return Math.sign(a) * d;
}

/** Response multiplier: 1 inside trim, up to cfg.agility at full stick. */
export function agility(inp: Input, max = cfg.agility): number {
  const a = Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry));
  return 1 + (max - 1) * clamp((a - cfg.trim) / (1 - cfg.trim), 0, 1);
}

/** Arms spread out (+, accelerate) / pulled in (-, brake): only when the sticks point in opposite x directions. */
export function armThrottle(xL: number, xR: number): number {
  return xL * xR < 0 ? Math.sign(xR) * Math.min(Math.abs(xL), Math.abs(xR)) : 0;
}

export const WATER_FLOOR = 1; // m: lowest the feet go over water

export class Suit {
  pos = new Vector3(); // CoM (shoulders)
  vel = new Vector3();
  q = new Quaternion();
  w = new Vector3(); // angular velocity, world frame
  heading = 0; // rad about +Y; forward = (sin, 0, cos)
  mode: 'hover' | 'cruise' | 'flip' | 'ground' | 'fall' = 'hover'; // flip = scripted superhero-landing tumble; ground = walking; fall = thrust cut
  diveS = 0; // fall: 0 belly-down arch .. 1 head-down dive
  fallLatch = false; // fall: the inward pull that cut the thrust is ignored until the sticks return to neutral
  stun = 0; // hard-landing freeze timer
  // Telemetry, world frame, newtons.
  JL = new Vector3(); JR = new Vector3();
  FL = new Vector3(); FR = new Vector3();
  Ffeet = new Vector3();
  thrust = 0;
  bank = 0; // cruise bank, rad, + = right
  rollAcc = 0; // cruise roll from differential y, integrated while held
  inv = 0; // cruise: 0 or PI, inverted over the top of a loop (cleared when the sticks are released)
  gLoad = 1; // felt load factor (non-gravity force / mg)
  hardLanded = false; // true for the step a hard landing happens
  crashed = false; // true for the step the suit hits a building wall hard
  wallBraking = false; // braking for a wall ahead
  obstacles: { x: number; z: number; hx: number; hz: number; h: number }[] = []; // buildings: box footprint (half sizes x / z), height
  softLanded = false; // true for the step a gentle touchdown happens
  onGround = false;
  water = false; // set by the host: over water the feet stay WATER_FLOOR up and never touch down
  braked = false; // true for the step an emergency stop happens
  throttle = 0; // cruise arm throttle, -1..1
  pitchLatch = false; // cruise pitch ignored until sticks return to neutral
  holdY: number | null = null; // hover: the altitude it keeps while nothing asks for a climb or a descent
  vsCmd = 0; // hover vertical speed command, ramps while a trigger is held
  launchT = 0; // seconds the take-off charge has been held (ground: the take-off button; hover in the air: arms out)
  jumping = false; // ground: in the air after a jump
  jumped = false; jumpLanded = false; // true for the step a jump starts / lands
  launchKind: 'stand' | 'move' | 'run' = 'stand'; // ground launch: from standing, walking, or a run (a run takes off into cruise)
  launched = false; // true for the step the suit springs off the ground
  private stopV0 = 0; private stopA = 0; // emergency stop under way: the speed it began at (0 = none), its push now (m/s^2)
  get stopping() { return this.stopV0 > 0; }
  autoLand = false; // coming down to land by itself
  rolling = 0; // ground: s since such a landing while it walks to a stop, 0 = not
  private brakeT = 0; // s the brake has been held in cruise
  private landV = 0; private landA = 0; private landLatch = false; private slowT = 0; private slowRate = 0; private lastV = 0; private fromFast = false;
  private toSpent = false; // the press that launched is still down: it does not charge the next take-off
  launchLatch = false; // after a launch: arm throttle ignored until the sticks come back
  launchHoldT = 0; // s the arms stayed spread after a launch (vertical climb entry)
  altHold: number | null = null; // hover: altitude the launch settles at (cleared by any climb/descend input)
  running = false; // ground: stick past runStick
  runT = 0; // ground: s the stick has been held past runStick
  look = 0; // ground and hover: where the view faces (rad about +Y, like heading); the sticks are read in it, the body turns on its own to where it goes. Elsewhere = heading
  faceLook = false; // ground and hover, set by the attacks: the body turns to the view
  private lastLook = 0; private follow = false; private runGap = 0; // follow: standing, the body is turning after the view; runGap: s the stick has been off full throw on a run
  groundLatch = false; // ground: input ignored after touchdown until the sticks come back to neutral
  vClimb = false; // cruise: steep climb held, body aligned straight up, gravity compensated; latched
  climbT = 0; // s spent climbing past vClimbDeg upright, not looping (vertical climb entry)
  looping = false; // cruise: full pull latched until the pull eases under half
  vcOut = false; // pushed out of the vertical climb: no re-entry until the path is below vClimbDeg
  vert = 0; // hover: +1 climb / -1 descent held (arms spread / pulled in): straight up or down, latched (see vertical())
  vertK = 0; // its throw 0..1: up at once, sagging slowly, so a thumb that slips for a moment does not stop it
  ask: 'stop' | 'cut' | null = null; // set by a pad button: emergency stop (in a free fall: thrust back), or thrust off; used by the next step
  private stopLatch = false; // emergency stop: thumbs still up from the snap are no flight backward until they have come back
  private downLatch = false; // came out of cruise: arms still pulled in from the stop or the airbrake are no descent until they have come back once
  private steerK = 0; // hover, flying forward: how much sideways steers, 0..1
  private vertOff = 0; // s towards letting go of it
  private inT = 0; private rollOff = 0; private vcT = 0; // s: arms last not pulled in; roll gesture lost; pull / push out of the vertical climb held
  private launchAge = 9; // s since the last launch
  vcLoop = false; // looping started by a pull out of the vertical climb: latched until the pull is released
  ref = new Vector3(); // cruise: wings-level back direction, perpendicular to the velocity (carried along near vertical)
  anchorL = 0; anchorR = 0; // stick y at vertical-climb entry: that position reads as neutral until the stick comes back
  pullG = 0; // cruise pull g after the onset limit
  gcas = false; // cruise ground avoidance pulling out (inputs ignored, wings level)
  gcasFail = false; // pull-out needs >= gcasMaxG: this dive ends in a hard / superhero landing
  slam = false; // after the flip: feet-first drop into the ground, input ignored
  flipT = 0;
  flipQ0 = new Quaternion();
  flipAxis = new Vector3(1, 0, 0);
  flipAngle = 0;
  t = 0;
  lowT = 0; // last time hands-up input was <= 0.3
  rollArmed = false; rollThrow = 0; // barrel roll: y apart + both sticks pulled in (held); roll command, + = right
  wheelBank = 0; // cruise: bank from differential y alone (steering wheel), rad

  constructor() { this.reset(); }

  reset() {
    this.pos.set(0, 10, 0);
    this.vel.set(0, 0, 0);
    this.q.identity();
    this.w.set(0, 0, 0);
    this.heading = this.look = this.lastLook = 0; this.follow = this.faceLook = false;
    this.mode = 'hover'; this.stopV0 = this.stopA = this.rolling = this.slowT = 0; this.autoLand = this.fromFast = false;
    this.stun = 0;
    this.throttle = 0;
    this.pitchLatch = false;
    this.vsCmd = 0;
    this.rollAcc = 0;
    this.vClimb = false;
    this.anchorL = this.anchorR = 0;
    this.pullG = 0;
    this.gcas = this.gcasFail = false;
    this.slam = false;
    this.launchT = 0;
    this.launchLatch = false;
    this.launchHoldT = 0;
    this.altHold = this.holdY = null;
    this.vert = this.vertK = this.vertOff = this.rollOff = this.vcT = this.climbT = this.wheelBank = 0;
    this.launchAge = 9;
    this.looping = this.vcLoop = this.vcOut = this.rollArmed = this.running = this.jumping = this.fallLatch = this.groundLatch = false;
    this.inv = this.bank = 0;
    this.ref.set(0, 0, 0);
  }

  /** Hover climb / descent: a held state, so it survives shaky thumbs. It starts when the arms are opposed (spread or
   * pulled in) and that clearly outweighs any lean, slide or turn command. While it holds, everything else the sticks
   * say is ignored. It ends when both thumbs lift (0.06 s), or when the arms come back, are reversed, or another
   * command takes over clearly, for vertGrace. Returns the signed throw. */
  private vertical(inp: Input, dt: number): number {
    let thr = armThrottle(inp.lx, inp.rx);
    if (thr > -0.12) this.downLatch = false; else if (this.downLatch) thr = 0;
    const a = Math.abs(thr);
    const other = Math.max(Math.abs(inp.ly + inp.ry) / 2, Math.abs(inp.lx + inp.rx) / 2, Math.abs(inp.ly - inp.ry) / 2);
    if (this.vert) {
      const lifted = !inp.lx && !inp.ly && !inp.rx && !inp.ry, back = Math.sign(thr) === -this.vert && a >= 0.3;
      const held = Math.sign(thr) === this.vert && a >= (this.vert < 0 ? cfg.downKeep : 0.08) && !(other > 0.5 && other > 1.6 * a);
      this.vertOff = held ? 0 : this.vertOff + dt * (lifted ? cfg.vertGrace / 0.06 : back ? 2 : 1);
      this.vertK = Math.max(held ? a : 0, this.vertK * (1 - dt / cfg.vertGrace));
      if (this.vertOff >= cfg.vertGrace - 1e-9) this.vert = this.vertK = this.vertOff = 0;
    }
    if (!this.vert && a >= (thr < 0 ? cfg.downStick : 0.15) && a >= 1.2 * other) { this.vert = Math.sign(thr); this.vertK = a; this.vertOff = 0; }
    return this.vert * this.vertK;
  }

  up() { return Y.clone().applyQuaternion(this.q); }

  step(inp: Input, dt = DT) {
    const m = cfg.mass, g = cfg.g;
    this.hardLanded = false;
    this.crashed = false;
    this.softLanded = false;
    this.braked = false;
    this.launched = false;
    this.jumped = this.jumpLanded = false;
    this.t += dt;
    if (this.stun > 0) { this.stun -= dt; inp = ZERO_INPUT; }
    if (this.slam) inp = ZERO_INPUT;
    this.landWatch(inp, dt);
    if (this.autoLand && !this.onGround) inp = ZERO_INPUT;
    // Steep dive ground avoidance cannot save: superhero landing (tumble, then feet-first slam).
    // Free fall: the landing tumble starts higher the faster the fall, so it has time to play out (0.5 s of fall + 12 m).
    if (this.mode === 'fall' && this.vel.y < -8 && this.pos.y < 12 + 0.5 * -this.vel.y) this.startFlip();
    if (this.mode === 'cruise' && this.gcasFail && this.pos.y < cfg.heroAlt && this.vel.y < -8 && this.vel.y < -this.vel.length() * Math.sin(25 * DEG)) this.startFlip();
    if (this.mode === 'flip') { this.flipStep(dt); return; }
    // Vertical climb entry re-centers the sticks: the held position reads as neutral until the stick comes back.
    // The reference follows the thumb, slowly (a grip that slackens for a moment and tightens again is no
    // new pull); between it and the center the thumb gives nothing, so easing off is neither a pull nor a push.
    const ease = (an: number, y: number) => (an * y <= 0 || Math.abs(y) < 0.1 ? (Math.abs(an) < 0.05 ? 0 : an * Math.exp(-dt / 0.12)) : an + (y - an) * Math.min(1, dt / (Math.abs(y) > Math.abs(an) ? 1.2 : 0.8)));
    const past = (an: number, y: number) => (!an || an * y < 0 ? y : Math.sign(an) * Math.max(0, Math.abs(y) - Math.abs(an)));
    this.anchorL = ease(this.anchorL, inp.ly); this.anchorR = ease(this.anchorR, inp.ry);
    if (this.anchorL || this.anchorR) inp = { ...inp, ly: past(this.anchorL, inp.ly), ry: past(this.anchorR, inp.ry) };
    if (this.stopLatch) { if (Math.max(inp.ly, inp.ry) < 0.12 || this.mode !== 'hover') this.stopLatch = false; else inp = { ...inp, ly: Math.min(inp.ly, 0), ry: Math.min(inp.ry, 0) }; }
    const { lx: xL, ly: yL, rx: xR, ry: yR } = inp, ask = this.ask; this.ask = null;
    // Settled on the ground (not climbing): walk. Off the ground again (roof edge, launch): hover.
    if (this.mode === 'hover' && this.onGround && this.stun <= 0 && !this.slam && armThrottle(xL, xR) <= 0) { this.mode = 'ground'; this.groundLatch = true; this.lastLook = this.look; this.follow = false; if (this.autoLand) this.rolling = 1e-6; this.autoLand = false; }
    if (this.mode === 'ground') { this.groundStep(inp, dt); return; }
    const wasHover = this.mode === 'hover';
    const sx = clamp(xL + xR, -1, 1); // + = lean left
    const sy = (yL + yR) / 2; // - = lean forward. Average: both thumbs need full throw for full command.
    const handsUp = Math.min(yL, yR); // both hands must go up for the emergency stop
    if (handsUp <= cfg.brakeFrom) this.lowT = this.t;
    // Barrel roll (cruise, free fall): sticks held apart in y (half the gap past rollDiffMin), then both pulled inward
    // past rollInStick; held = rolling, faster the further in. While it is held, the inward pull is no airbrake or cut.
    const diffY = (yL - yR) / 2, inward = -armThrottle(xL, xR);
    // Once rolling, a looser gesture keeps it going (rollKeep of both marks, and rollGrace s below that with both thumbs on).
    const air = this.mode === 'cruise' || this.mode === 'fall', kp = cfg.rollKeep;
    if (air && Math.abs(diffY) >= cfg.rollDiffMin && inward >= cfg.rollInStick) this.rollArmed = true, this.rollOff = 0;
    else if (this.rollArmed) {
      const on = (xL || yL) && (xR || yR), same = Math.sign(diffY) === Math.sign(this.rollThrow);
      if (same && Math.abs(diffY) >= cfg.rollDiffMin * kp && inward >= cfg.rollInStick * kp) this.rollOff = 0; else this.rollOff += dt;
      if (!air || !on || Math.abs(diffY) < 0.2 || this.rollOff > cfg.rollGrace) this.rollArmed = false;
    }
    this.rollThrow = !this.rollArmed ? 0 : this.rollOff ? this.rollThrow : Math.sign(diffY) * (0.5 + 0.5 * clamp((inward - cfg.rollInStick) / (1 - cfg.rollInStick), 0, 1)); // + = right
    // Arms snapped in to the stop, as quick as the emergency stop, cut the thrust (a slower pull, however far, brakes or descends); not with the sticks far apart in y (that is a roll starting or ending).
    if (inward <= 0) this.inT = this.t;
    const cut = ask === 'cut' || (inward >= cfg.cutStick && this.t - this.inT <= cfg.brakeWindow && Math.abs(diffY) < 0.5 && !this.rollArmed);
    if (inp.to < 0.5) this.toSpent = false;
    if (!this.toSpent) this.launchAge += dt; // counted from letting go of the button: until then the thumb is busy
    if (this.mode !== 'cruise') this.wheelBank = 0;
    const u = this.up();
    const hq = new Quaternion().setFromAxisAngle(Y, wasHover ? this.look : this.heading); // hover: the frame of the view
    const hSpeed = Math.hypot(this.vel.x, this.vel.z);
    const tiltDeg = Math.acos(clamp(u.y, -1, 1)) / DEG;
    const fwdLean = u.dot(new Vector3(0, 0, 1).applyQuaternion(hq));

    if (this.mode === 'hover' && hSpeed > cfg.cruiseEnterSpeed && tiltDeg > cfg.cruiseEnterTiltDeg && fwdLean > 0 && sy < 0) {
      this.mode = 'cruise';
      this.pitchLatch = true; // sticks are still held down from the hover lean
    } else if (this.mode === 'cruise') {
      // Emergency stop: hands snapped up fast (not a slow full nose-down).
      this.braked = ask === 'stop' || (handsUp >= cfg.brakeStick && this.t - this.lowT <= cfg.brakeWindow);
      if (this.braked || this.vel.length() < cfg.cruiseExitSpeed || (this.brakeT >= cfg.brakeHoverTime && this.vel.length() <= cfg.brakeHoverSpeed * (this.slowRate > -1.2 ? 1.2 : 1))) {
        this.mode = 'hover'; this.stopLatch = this.braked;
        if (this.braked) this.stopV0 = this.vel.length(), this.stopA = 0, this.fromFast = false;
        if (Math.hypot(this.vel.x, this.vel.z) > 0.5) this.heading = Math.atan2(this.vel.x, this.vel.z);
      } else if (cut) { // arms pulled hard in: thrust off, free fall
        this.mode = 'fall';
        this.fallLatch = true;
        this.vClimb = this.looping = this.gcas = this.gcasFail = false;
        this.climbT = this.rollAcc = this.inv = 0;
      }
    } else if (this.mode === 'hover' && cut && !this.launchLatch && !this.slam && this.stun <= 0 && this.pos.y > 5) {
      this.mode = 'fall'; // hover too: arms pulled hard in cut the thrust (not in the last 5 m, so a fast descent still lands)
      this.fallLatch = true;
      this.altHold = null;
      this.rollAcc = 0;
    } else if (this.mode === 'fall' && (armThrottle(xL, xR) >= cfg.relightStick || ask === 'stop')) { // arms spread out: thrust back
      this.mode = this.vel.length() >= cfg.cruiseExitSpeed ? 'cruise' : 'hover';
      this.pitchLatch = true;
      this.ref.set(0, 0, 0);
      this.rollAcc = 0;
      this.vsCmd = 0;
    }

    if (this.mode === 'hover' && this.launchHoldT >= cfg.launchClimbHold) { // held launch: straight into the vertical climb
      this.mode = 'cruise';
      this.altHold = null;
      this.launchLatch = false;
      this.launchHoldT = 0;
      this.ref.set(0, 0, 0);
      this.vClimb = true;
      this.vcT = 0;
      this.anchorL = yL; this.anchorR = yR; // the thumbs as they are now read as neutral
    }
    const hover = this.mode === 'hover';
    const boost = agility(inp, hover ? cfg.hoverAgility : cfg.agility);
    let heavy = 1; // cruise: < 1 while the arms are spread to accelerate (duller roll)
    const force = new Vector3(0, -m * g, 0);
    let target: Quaternion;

    if (this.mode !== 'hover') this.vert = this.vertK = this.vertOff = 0, this.holdY = null;
    if (!wasHover && this.mode === 'hover') this.downLatch = true;
    if (!wasHover || this.mode !== 'hover') this.look = this.lastLook = this.heading, this.follow = false, hq.setFromAxisAngle(Y, this.heading);
    if (this.mode === 'hover') {
      let trig = this.vertical(inp, dt); // + = climb, - = descend
      const vert = this.vert !== 0;
      // Attitude command: reaction pushes the body, body leans the same way.
      let pitch = shape(-sy); // + = forward
      if (pitch < 0) pitch *= cfg.backwardScale;
      let lean = clamp(shape(sx), -cfg.hoverSideMaxDeg, cfg.hoverSideMaxDeg); // + = left (+X)
      const vH = this.vel.clone().applyQuaternion(hq.clone().invert());
      const brake = (v: number) => clamp(-cfg.brakeDegPerMps * v, -cfg.brakeMaxDeg, cfg.brakeMaxDeg);
      // Counter-tilt braking when released; a lighter share of it while steering keeps drift in check.
      pitch = Math.abs(sy) < 0.05 ? brake(vH.z) : pitch + cfg.hoverAssist * brake(vH.z);
      lean = Math.abs(sx) < 0.05 ? brake(vH.x) : lean + cfg.hoverAssist * brake(vH.x);
      // Flying forward (sticks down), sideways steers like a car: the arm pushed further out turns the suit away from it (left
      // arm out = right, right arm out = left). View, body and path turn together, the body leans into the turn; uneven thumbs
      // in y do nothing then. Without forward, sideways moves the suit sideways and the y difference turns the view.
      const steer = vert ? 0 : clamp((-sy - 0.12) / 0.25, 0, 1);
      this.steerK = steer;
      if (steer) {
        const w = Math.sign(sx) * Math.max(0, (Math.abs(sx) - cfg.steerDz) / (1 - cfg.steerDz)) ** 1.2 * cfg.steerRate * steer;
        this.look += w * dt; this.vel.applyAxisAngle(Y, w * dt);
        lean = lean * (1 - steer) + steer * (cfg.hoverAssist * brake(vH.x) + clamp((w * vH.z) / g / DEG, -30, 30));
      }
      if (vert) pitch = lean = 0; // straight up or down: upright, heading held
      else this.look += cfg.yawRateMax * boost * ((yL - yR) / 2) * (1 - steer) * dt; // yL<0, yR>0 -> right turn (-): the view turns
      // As on a run: the sticks move the suit in the view, the view stays, and the body turns to where it goes. Hands off
      // it keeps facing there until the view turns; an attack makes it face the view.
      const turn = (to: number) => { const e = wrapPi(to - this.heading); this.heading += Math.sign(e) * Math.min(Math.abs(e), cfg.hoverTurnRate * dt); return Math.abs(e) <= cfg.hoverTurnRate * dt; };
      if (Math.abs(wrapPi(this.look - this.lastLook)) > 1e-5) this.follow = true;
      this.lastLook = this.look;
      if (this.faceLook || (this.follow && Math.hypot(sx, sy) < 0.15)) { if (turn(this.look)) this.follow = false; }
      else if (!vert && Math.hypot(sx, sy) >= 0.15 && !(this.stopLatch && sy > 0)) { turn(this.look + Math.atan2(sx * (1 - steer), -sy)); this.follow = false; }
      if (this.stopping || this.autoLand) { // the body leans back against the push, feet ahead
        const back = this.stopping ? 10 + 45 * (this.stopA / (cfg.stopMaxG * g)) : clamp(6 + 6 * (Math.hypot(this.vel.x, this.vel.z) - cfg.landRun), 6, 30 + 3 * (this.landA / g));
        pitch = -back; lean = 0; trig = 0; this.vsCmd = 0;
      }
      // The lean is the view's (rotation.z < 0 leans the head toward +X, left), whichever way the body faces.
      target = new Quaternion().setFromEuler(new Euler(pitch * DEG, this.look, -lean * DEG, 'YXZ')).multiply(new Quaternion().setFromAxisAngle(Y, this.heading - this.look));

      // Hand reaction forces in the heading frame.
      const hand = (x: number, y: number) =>
        new Vector3(cfg.handAccel * x, 0, -cfg.handAccel * y * (y > 0 ? cfg.backwardScale : 1))
          .multiplyScalar(m).applyQuaternion(hq);
      if (vert) this.FL.copy(this.FR.set(0, 0, 0)); // set below: both palms push down
      else force.add(this.FL.copy(hand(xL, yL))).add(this.FR.copy(hand(xR, yR)));

      // Feet thrust along body up, compensated for tilt, plus vertical speed hold.
      // Arms spread out = climb, pulled in = descend (the triggers fire); held keeps accelerating, release stops fast.
      // A launch from the button counts as kept spread too when the arms go out within launchCatch s (the button takes a thumb).
      if (this.launched) this.launchAge = 0;
      if (trig > 0 && this.altHold !== null && this.launchAge < cfg.launchCatch) this.launchLatch = true;
      // Arms kept spread after a launch: keep rising (the stop point moves ahead); after launchClimbHold s, vertical climb.
      // Let go earlier and the launch brakes to a stop where it is.
      if (this.launchLatch && this.altHold !== null && trig > (this.launchHoldT > 0 ? 0.3 : 0.5)) {
        this.launchHoldT += dt;
        if (this.launchHoldT > 0.25) this.altHold = this.pos.y + 100; // still held: full launch speed on (a quick release still stops at launchAlt)
      } else if (this.launchHoldT > 0) { // let go: stop where the brake can, not below the normal launch height
        if (this.launchHoldT > 0.25 && this.altHold !== null) this.altHold = this.pos.y + Math.max(this.vel.y, 0) ** 2 / (2 * cfg.launchBrakeG * g);
        this.launchHoldT = 0;
      }
      // Arms held out past launchStick for launchTime (HUD ring): spring up like a ground launch.
      this.launchT = !this.launchLatch && this.altHold === null && !this.onGround && trig >= (this.launchT > 0 ? 0.7 : 1) * cfg.launchStick ? this.launchT + dt : 0; // on the ground: the take-off button
      if (this.launchT >= cfg.launchTime) {
        this.launchT = 0;
        this.vel.y = Math.max(this.vel.y, cfg.launchSpeed);
        this.altHold = this.pos.y + cfg.launchAlt;
        this.launchLatch = this.launched = true;
        this.launchAge = 0;
      }
      if (this.launchLatch) { if (trig < 0.1) this.launchLatch = false; else trig = 0; } // arms still out from the launch; pulled in at once they bring it down
      if (trig !== 0) this.altHold = null;
      if (this.altHold !== null) { // launch: fly the braking curve that stops right at the hold altitude
        const d = this.altHold - this.pos.y;
        this.vsCmd = Math.sign(d) * Math.min(Math.sqrt(2 * cfg.launchBrakeG * g * Math.abs(d)), cfg.launchSpeed);
        if (Math.abs(d) < 0.3 && Math.abs(this.vel.y) < 1) this.altHold = null;
      } else {
        if (trig === 0 || Math.sign(trig) !== Math.sign(this.vsCmd)) this.vsCmd = 0;
        if (trig > 0) this.vsCmd = Math.max(this.vsCmd, cfg.climbKick * trig); // climb start: kick in by the throw, no slow build-up
        this.vsCmd = clamp(this.vsCmd + cfg.vsRamp * trig * dt, -cfg.vsMax * Math.min(1, Math.abs(trig)) ** 1.5, cfg.vsMax); // down: the throw sets how fast at most
      }
      // Nothing asked: stop, then keep that altitude. What pushes the suit off it (a shot's recoil, a bump) is flown back.
      if (trig !== 0 || this.altHold !== null || this.onGround || this.slam || this.stun > 0) this.holdY = null;
      else if (this.holdY === null || Math.abs(this.holdY - this.pos.y) > 12) this.holdY = Math.abs(this.vel.y) < 0.4 ? this.pos.y : null;
      const back = this.holdY === null ? 0 : clamp(1.6 * (this.holdY - this.pos.y), -4, 4);
      let ay = (trig === 0 ? cfg.vsStopGain : trig > 0 ? cfg.vsGain * (1 + 2 * trig) : cfg.vsGain) * (this.vsCmd + back - this.vel.y); // climb: harder push, more with more throw
      if (this.altHold !== null) {
        ay = Math.max(8 * (this.vsCmd - this.vel.y), -cfg.launchBrakeG * g);
        if (g + ay < 0) force.y += m * (g + ay); // feet cannot pull down: the hands push the suit down to stop the launch
      }
      // Past minCos the thrust fades with u.y, so a body lying flat (just after an emergency stop) is not shoved forward.
      const uy = u.y >= cfg.minCos ? u.y : cfg.minCos ** 2 / Math.max(u.y, 1e-6);
      this.thrust = clamp((m * (g + ay)) / uy, 0, 6 * m * g);
      if (this.slam) this.thrust = 0.2 * m * g; // superhero landing: keep dropping until the feet hit
      if (vert) {
        // Straight up or down: the jets carry the weight and nothing else, whatever lean is left, and brake a slide calmly.
        // The hands take a bigger share the harder the climb; coming down they only steady the suit.
        const up = this.thrust * uy, share = this.vert > 0 ? 0.35 + 0.35 * this.vertK : 0.22, hs = Math.hypot(this.vel.x, this.vel.z);
        const side = Math.min(cfg.vertBrake, 5 / Math.max(hs, 1e-6)), jet = new Vector3(-this.vel.x * side * m, up, -this.vel.z * side * m);
        this.thrust = up;
        this.FL.copy(jet).multiplyScalar(share / 2); this.FR.copy(this.FL);
        this.Ffeet.copy(jet).multiplyScalar(1 - share);
        force.add(this.FL).add(this.FR);
      }
      force.addScaledVector(this.vel, -m * Math.min(cfg.dragHover * this.vel.length(), (cfg.maxDecelG * g) / Math.max(this.vel.length(), 1e-6)));
      this.bank = 0;
      this.rollAcc = 0;
      this.throttle = 0;
      this.pullG = 0;
      this.vClimb = false;
      this.climbT = 0;
      this.looping = false;
      this.ref.set(0, 0, 0);
      this.inv = 0;
      this.gcas = this.gcasFail = false;
    } else if (this.mode === 'fall') {
      // Free fall: no thrust, no lift, only gravity and body drag (terminal speed by pose).
      // Belly-down arch until the sticks are touched; arms pulled in = head-down dive. Rolls like cruise.
      if (Math.max(Math.abs(xL), Math.abs(yL), Math.abs(xR), Math.abs(yR)) < 0.15) this.fallLatch = false;
      const dive = !this.fallLatch && armThrottle(xL, xR) < -0.3 ? 1 : 0;
      this.diveS += (dive - this.diveS) * Math.min(1, dt * 3);
      const V = this.vel.length(), vt = cfg.fallVtArch + (cfg.fallVtDive - cfg.fallVtArch) * this.diveS;
      force.addScaledVector(this.vel, (-m * g * V) / (vt * vt)); // drag = g at terminal speed
      const rollThrow = this.rollThrow; // roll reversed, as in cruise
      this.rollAcc = rollThrow ? wrapPi(this.rollAcc + cfg.rollRateMax * shape(rollThrow, 0.25, 1) * dt) : 0;
      this.bank = wrapPi((Math.abs(sx) >= 0.05 ? shape(clamp(-sx, -1, 1), cfg.cruiseBankInnerDeg, cfg.maxBankDeg) * DEG : 0) + this.rollAcc);
      target = new Quaternion().setFromAxisAngle(Y, this.heading)
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2 + 0.45 * Math.PI * this.diveS))
        .multiply(new Quaternion().setFromAxisAngle(Y, this.bank));
      this.thrust = this.throttle = this.pullG = 0;
      this.FL.set(0, 0, 0); this.FR.set(0, 0, 0);
    } else {
      this.vsCmd = 0;
      // Cruise: body along velocity, belly down, lift from the back, bank-to-turn.
      const V = this.vel.length();
      const vd = this.vel.clone().divideScalar(V);
      const gamma = Math.asin(clamp(vd.y, -1, 1));
      if (Math.hypot(vd.x, vd.z) > 0.05) this.heading = Math.atan2(vd.x, vd.z); // undefined straight up: keep it
      // Attitude reference: the wings-level back direction. Heading/pitch angles are singular straight up (the
      // heading spins as the horizontal speed goes to 0), so the reference is carried along with the velocity
      // and only eased toward "world up, perpendicular to the path" away from vertical.
      const cosG = Math.cos(gamma);
      if (this.ref.lengthSq() < 0.5) this.ref.set(0, 0, -1).applyQuaternion(this.q); // entry: the body's back
      this.ref.addScaledVector(vd, -this.ref.dot(vd));
      // Back along the path (thrust relit in a straight-down fall): use the heading as the back, like a pushed-over dive.
      if (this.ref.lengthSq() < 1e-4) this.ref.set(Math.sin(this.heading), 0, Math.cos(this.heading)).addScaledVector(vd, -(Math.sin(this.heading) * vd.x + Math.cos(this.heading) * vd.z));
      this.ref.normalize();
      const upP = Y.clone().addScaledVector(vd, -vd.y);
      if (cosG > 0.1) {
        upP.normalize();
        // Over the top of a loop the carried reference points down: the suit is inverted, so carry that in the bank.
        if (this.ref.dot(upP) < 0) { this.ref.negate(); this.bank = wrapPi(this.bank + Math.PI); this.rollAcc = wrapPi(this.rollAcc + Math.PI); this.inv = wrapPi(this.inv + Math.PI); }
        this.ref.lerp(upP, clamp((cosG - 0.1) / 0.3, 0, 1)).normalize();
      }
      // Ground avoidance: at gcasLookahead s to impact, work out the pull-out g. Under gcasMaxG: take over and
      // pull out to level flight. At or over gcasMaxG: no save, the dive ends in a hard (or superhero) landing.
      const pullOut = () => (V * V * (1 - Math.cos(gamma))) / (Math.max(this.pos.y - cfg.gcasFloor, 0.1) * g) + Math.cos(gamma);
      if (this.vel.y >= 0) this.gcasFail = false;
      if (!this.gcas && !this.gcasFail && this.vel.y < -1 && this.pos.y / -this.vel.y < cfg.gcasLookahead) {
        if (pullOut() < cfg.gcasMaxG) this.gcas = true; else this.gcasFail = true;
      }
      // Near level ends it: the pull-out only approaches gamma = 0, so waiting for exactly 0 locked the controls.
      if (this.gcas && gamma >= -2 * DEG) this.gcas = false; // level: hand back, pitch held level until the sticks are neutral
      if (this.gcas) this.pitchLatch = true;
      const prevBank = this.gcas ? 0 : this.bank;
      // Bank: trim curve, so a big stick throw rolls much harder than a small one.
      // Accelerating (arms spread out): heavier stick, so uneven thumbs do not throw a big roll.
      heavy = 1 - cfg.throttleHeavy * Math.max(armThrottle(xL, xR), 0);
      // Sum-x dead zone: a stray hair of sideways must not count as a bank (held below, it would accumulate).
      const sxOn = Math.abs(sx) >= 0.05;
      // Only the differential roll is reversed (user choice): diagonal x right = left wing down (bank -); differential y left up, right down = right.
      // Sideways alone (both sticks together or one stick): no roll, the reaction turns the path (stick right = left turn).
      // Only a stick pushed diagonally (x and y both past diagDz) shifts the weight and banks, by that stick's x.
      // A thumb pulled straight down swings sideways a little: x within diagArc of the y throw is that arc, not a diagonal.
      const diag = (x: number, y: number) => (Math.abs(x) > Math.max(cfg.diagDz, cfg.diagArc * Math.abs(y)) && Math.abs(y) > cfg.diagDz ? x : 0);
      const bx = clamp(diag(xL, yL) + diag(xR, yR), -1, 1) * (this.pitchLatch && !this.gcas ? 0 : 1), bxOn = Math.abs(bx) >= 0.05;
      const yawIn = bxOn ? 0 : sxOn ? sx : 0;
      if (yawIn && !this.gcas) this.vel.applyAxisAngle(Y, shape(clamp(yawIn, -1, 1)) / 82 * cfg.cruiseYawRate * heavy * dt); // shape() tops out at 82
      this.bank = bxOn ? shape(clamp(-bx, -1, 1), cfg.cruiseBankInnerDeg, cfg.maxBankDeg) * DEG * heavy : 0;
      // Differential y (left up, right down = right) rolls continuously, faster with bigger throw.
      // Bank holds while pulling (roll, then pull = turn); all sticks back to neutral: rolls back to level.
      if (this.pitchLatch && Math.abs(sy) < 0.05) this.pitchLatch = false;
      const p = this.pitchLatch ? 0 : -sy;
      const diff = (yL - yR) / 2;
      const rollThrow = this.rollThrow * heavy; // + = right
      if (rollThrow) this.rollAcc = wrapPi(this.rollAcc + cfg.rollRateMax * shape(rollThrow, 0.25, 1) * dt);
      // Evasive jink: a differential-y roll also slides the suit sideways toward the roll.
      const side = vd.clone().cross(Y);
      if (rollThrow && side.lengthSq() > 1e-4) force.addScaledVector(side.normalize(), m * cfg.jinkAccel * rollThrow);
      // Wheel: differential y alone banks like turning a steering wheel, in proportion (full gap = diffBankMaxDeg),
      // rocking with the sticks and back to center with them; never a barrel roll (that needs the inward pull).
      const dd = Math.abs(diff) - cfg.diffBankDz, prevWheel = this.wheelBank;
      const wheelT = rollThrow || this.pitchLatch ? 0 : Math.sign(diff) * clamp(dd / (1 - cfg.diffBankDz), 0, 1) * cfg.diffBankMaxDeg * DEG * heavy;
      this.wheelBank += (wheelT - this.wheelBank) * Math.min(1, cfg.diffBankFollow * dt);
      if (rollThrow) { /* barrel roll: integrated above */ }
      // Pulling: a diagonal stick sets the bank (on top of a loop's inversion); released, the bank already rolled in holds.
      else if (p > 0.05) this.rollAcc = bxOn ? this.inv : wrapPi(prevBank - prevWheel);
      else this.rollAcc = this.inv = 0; // all released: roll back upright (over the top: half roll out)
      this.bank = wrapPi(this.bank + this.rollAcc + this.wheelBank);
      if (!this.rollArmed) { // only a barrel roll goes past rollLimitDeg (beyond it a pull would not lift the nose)
        const lim = cfg.rollLimitDeg * DEG, cl = (x: number) => wrapPi(this.inv + clamp(wrapPi(x - this.inv), -lim, lim));
        this.bank = cl(this.bank); this.rollAcc = cl(this.rollAcc);
      }
      if (this.gcas) this.bank = this.rollAcc = this.inv = this.wheelBank = 0; // wings level for the pull-out
      // Vertical climb: upright past vClimbDeg for 1 s without a full pull (a full pull loops); latched until a push.
      const upright = Math.abs(this.bank) < 25 * DEG;
      // Full pull, wings level (or inverted over the top) = loop, latched until the pull eases under half.
      if (!this.vClimb && p >= cfg.vClimbStick && Math.abs(Math.sin(this.bank)) < Math.sin(15 * DEG)) this.looping = true;
      // Leaving it takes a clear pull or push: past vClimbOut (more with the arms spread) for vClimbHold s.
      const out = Math.abs(p) > cfg.vClimbOut + 0.2 * Math.abs(armThrottle(xL, xR));
      this.vcT = this.vClimb && out && Math.sign(p) === (Math.sign(this.vcT) || Math.sign(p)) ? this.vcT + Math.sign(p) * dt : 0;
      const leave = Math.abs(this.vcT) >= cfg.vClimbHold ? Math.sign(this.vcT) : 0;
      if (leave > 0) { this.vClimb = false; this.looping = this.vcLoop = true; } // pull out of the vertical climb: over the top, no path limit
      if (p < (this.vcLoop ? 0.05 : 0.5) || this.vClimb) this.looping = this.vcLoop = false;
      if (this.vcOut && gamma < (cfg.vClimbDeg - 3) * DEG) this.vcOut = false;
      this.climbT = !this.vClimb && !this.vcOut && !this.looping && upright && gamma > (cfg.vClimbDeg - 3) * DEG ? this.climbT + dt : Math.max(0, this.climbT - 2 * dt); // the eased pull settles just under the path limit
      if (this.climbT >= 1) {
        this.vClimb = true;
        this.climbT = 0;
        this.vcT = 0;
        this.anchorL = inp.ly; this.anchorR = inp.ry;
      } else if (leave < 0) { this.vClimb = false; this.vcOut = true; } // push: back to cruise
      const aoa = Math.min(cfg.aoaPerG * Math.max(this.pullG, 0), 15) * DEG; // body leads the path: visible nose-up
      // Body axes: head (+Y) along the path, back (-Z) = the reference rolled by the bank (+ = right wing down).
      const left0 = vd.clone().cross(this.ref.clone().negate()); // body +X with wings level
      const backV = this.ref.clone().multiplyScalar(Math.cos(this.bank)).addScaledVector(left0, -Math.sin(this.bank));
      const zB = backV.negate(), xB = vd.clone().cross(zB);
      target = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(xB, vd, zB))
        .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -aoa)); // head toward the back = nose up

      // Aircraft pitch: hands down = nose up. Body moves opposite to the input.
      // Pitch is a body-axis g command (pull = lift along the back), so roll + pull = tight turn.
      // Released: hold level flight. A partial pull stops at ±cruisePitchMaxDeg.
      // Full pull, wings level (or inverted over the top): no limit, the suit loops.
      const maxGamma = DEG * (this.vClimb ? 88 : cfg.cruisePitchMaxDeg);
      let pull = p >= 0 ? shape(p, cfg.pullInnerG, cfg.pullMaxG) : Math.max(shape(p, cfg.pullInnerG, cfg.pullMaxG), -cfg.pushMaxG);
      // Ease the pull out over the last 10 deg before the path limit instead of cutting it.
      if (!this.looping) pull *= clamp((maxGamma - (pull > 0 ? gamma : -gamma)) / (10 * DEG), 0, 1);
      if (pull > 0) pull *= Math.min(1, (V / cfg.cornerSpeed) ** 2); // less g at low speed, like real lift
      // g builds at gOnset (no snap into the turn); easing off is immediate so the path limit is not overshot.
      this.pullG = Math.abs(pull) > Math.abs(this.pullG) ? this.pullG + clamp(pull - this.pullG, -cfg.gOnset * dt, cfg.gOnset * dt) : pull;
      const hold = this.vClimb && Math.abs(p) < 0.1 ? cfg.climbGain * V * (88 * DEG - gamma) : p === 0 && !(upright && gamma > (cfg.vClimbDeg - 3) * DEG) ? cfg.climbGain * V * -gamma : 0; // steep release holds the path (vertical climb entry)
      const aLift = clamp((g * Math.cos(gamma) * Math.cos(this.bank)) / Math.max(Math.cos(this.bank) ** 2, 0.0625) + this.pullG * g + hold, -cfg.pushMaxG * g, cfg.liftMaxG * g)
        * Math.min(1, (V / cfg.cruiseEnterSpeed) ** 2);
      // Lift is perpendicular to velocity: it turns the flight path but adds or removes no speed.
      const back = new Vector3(0, 0, -1).applyQuaternion(this.q);
      back.addScaledVector(vd, -back.dot(vd));
      if (back.lengthSq() > 1e-6) back.normalize();
      const lift = back.clone().multiplyScalar(aLift);
      // Level-turn assist: steep bank + pull, the lift past what holds the altitude goes into the turn.
      const w = cfg.levelTurnAssist * clamp((Math.abs(Math.sin(this.bank)) - 0.707) / 0.259, 0, 1) * (Math.cos(this.bank) > 0 && this.pullG > 0 ? 1 : 0);
      if (w > 0) {
        const upP = Y.clone().addScaledVector(vd, -vd.y).normalize();
        const h = back.clone().addScaledVector(upP, -back.dot(upP));
        const lv = g * Math.cos(gamma);
        if (h.lengthSq() > 1e-6 && aLift > lv) lift.lerp(upP.multiplyScalar(lv).addScaledVector(h.normalize(), Math.sqrt(aLift * aLift - lv * lv)), w);
      }
      if (this.gcas) lift.copy(Y).addScaledVector(vd, -vd.y).normalize().multiplyScalar(Math.min(pullOut(), cfg.liftMaxG) * g);
      force.addScaledVector(lift, m);
      // Arms spread out = accelerate, released = idle (slows to ~25 m/s), pulled in = airbrake.
      this.throttle = this.rollArmed ? 0 : armThrottle(xL, xR); // the barrel-roll inward pull is no airbrake
      this.thrust = m * (cfg.cruiseIdleAccel + cfg.cruiseMaxAccel * Math.max(this.throttle, 0));
      // Vertical climb (and the second before it): the feet carry the weight and the drag, so the speed holds hands-off;
      // arms in brake it slowly (airbrake), arms out still accelerate.
      if (this.vClimb || this.climbT > 0) this.thrust += m * (g * Math.sin(gamma) + Math.min(cfg.dragCruise * V, (cfg.maxDecelG * g) / V) * V - cfg.cruiseIdleAccel);
      const c = cfg.dragCruise * (1 + cfg.airbrake * Math.max(-this.throttle, 0));
      force.addScaledVector(this.vel, -m * Math.min(c * V, (cfg.maxDecelG * g) / V));
      // Arms follow the sticks (visual/telemetry only; thrust is carried by the feet term).
      // Body frame in cruise: +Z = chest (ground), -Y = feet (aft). Stick down = exhaust toward the ground.
      const hand = (x: number, y: number) =>
        new Vector3(x, 0, y).multiplyScalar(m * cfg.handAccel).applyQuaternion(this.q).addScaledVector(u, this.thrust * 0.1);
      this.FL.copy(hand(xL, yL));
      this.FR.copy(hand(xR, yR));
    }

    if (!this.vert) this.Ffeet.copy(u).multiplyScalar(this.thrust);
    force.add(this.Ffeet);
    if (hover && this.steerK) { // steering turns the path itself: the lean into the turn is for show, a side slip dies out
      const L = new Vector3(Math.cos(this.look), 0, -Math.sin(this.look));
      force.addScaledVector(L, this.steerK * (-force.dot(L) - 3 * m * this.vel.dot(L)));
    }
    if (this.stopping) { // against the way it goes, the weight carried: nothing else acts
      const V = this.vel.length();
      if (V < 0.8 || !hover || this.onGround) this.stopV0 = this.stopA = 0;
      else {
        const lim = (cfg.stopMinG + (Math.sqrt(cfg.stopMaxG ** 2 - 1) - cfg.stopMinG) * clamp((this.stopV0 - 15) / (cfg.stopFast - 15), 0, 1)) * g;
        this.stopA = Math.min(lim, this.stopA + (lim / cfg.stopOnset) * dt, Math.sqrt((2 * lim * V) / cfg.stopEase));
        this.push(force.copy(this.vel).multiplyScalar((-this.stopA * m) / V), m, 0.5);
      }
    } else if (this.autoLand && hover) {
      const h = Math.max(0, this.pos.y - cfg.comHeight - this.floorBelow()), hv = new Vector3(this.vel.x, 0, this.vel.z), hs = hv.length();
      const dir = hs > 0.3 ? hv.divideScalar(hs) : new Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)), braking = hs > cfg.landRun + 0.8;
      const drop = braking ? (h > 1.5 ? Math.min(cfg.landDrop, 2 * h) * clamp(1.7 - hs / 60, 0.45, 1) : 0.2) : Math.min(cfg.landDrop, 3.5 + 1.8 * h); // brakes first, then straight down onto the feet
      force.copy(dir).multiplyScalar(m * clamp(8 * (Math.min(cfg.landRun, this.landV) - hs), -this.landA, 3)); force.y = m * clamp(9 * (-drop - this.vel.y), -20, 32);
      this.push(force, m, 0);
      for (const [F, side] of [[this.FL, 1], [this.FR, -1]] as const) { // the palms hold it level: down, a little out and ahead
        F.set(-Math.cos(this.heading) * side, 0, Math.sin(this.heading) * side).multiplyScalar(0.45).addScaledVector(Y, 1).addScaledVector(dir, -0.35).multiplyScalar(0.14 * m * g); this.Ffeet.sub(F);
      }
    }
    this.gLoad = force.clone().addScaledVector(Y, m * g).length() / (m * g);
    this.JL.copy(this.FL).negate();
    this.JR.copy(this.FR).negate();

    // Attitude PD torque (unit inertia), critically damped.
    const e = new Quaternion().copy(target).multiply(this.q.clone().invert());
    if (e.w < 0) e.set(-e.x, -e.y, -e.z, -e.w);
    const s = Math.sqrt(Math.max(0, 1 - e.w * e.w));
    const err = s < 1e-6 ? new Vector3() : new Vector3(e.x, e.y, e.z).multiplyScalar((2 * Math.acos(clamp(e.w, -1, 1))) / s);
    const wn = (hover ? cfg.hoverWn : cfg.attWn) * (1 + (boost - 1) * heavy) * (0.5 + 0.5 * heavy);
    // Implicit PD step: stays stable at high wn*dt (explicit Euler blew up near wn = 30).
    this.w.addScaledVector(err, wn * wn * dt).divideScalar(1 + 2 * wn * dt + wn * wn * dt * dt);
    const wl = this.w.length();
    if (wl > 1e-9) this.q.premultiply(new Quaternion().setFromAxisAngle(this.w.clone().divideScalar(wl), wl * dt)).normalize();

    // Wall ahead at more than crashSpeed: brake hard along the wall normal to stop just in front of it.
    const wall = this.wallAhead();
    if (wall) {
      const vn = -this.vel.dot(wall.n);
      if (vn > cfg.crashSpeed) {
        force.addScaledVector(wall.n, m * Math.min((vn * vn) / (2 * Math.max(wall.t * vn - 1.5, 0.3)), cfg.wallBrakeG * g));
        if (!this.wallBraking) this.braked = true; // HUD BRAKE + haptic, once per brake
        this.wallBraking = true;
      } else this.wallBraking = false;
    } else this.wallBraking = false;
    this.vel.addScaledVector(force, dt / m);
    const py = this.pos.y;
    this.pos.addScaledVector(this.vel, dt);
    this.ground(py);
  }

  private startFlip() {
    this.mode = 'flip';
    this.flipT = 0;
    this.vClimb = false;
    this.flipQ0.copy(this.q);
    if (Math.hypot(this.vel.x, this.vel.z) > 0.5) this.heading = Math.atan2(this.vel.x, this.vel.z);
    // Turn from the dive attitude to upright, plus one full extra turn about the same axis.
    const d = new Quaternion().setFromAxisAngle(Y, this.heading).multiply(this.q.clone().invert());
    if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
    const sh = Math.sqrt(Math.max(0, 1 - d.w * d.w));
    if (sh < 1e-4) this.flipAxis.set(1, 0, 0).applyAxisAngle(Y, this.heading);
    else this.flipAxis.set(d.x / sh, d.y / sh, d.z / sh);
    this.flipAngle = 2 * Math.acos(clamp(d.w, -1, 1)) + 2 * Math.PI;
  }

  /** Scripted tumble: attitude follows a fixed rotation, speed bleeds to a controlled feet-first drop. */
  private flipStep(dt: number) {
    this.flipT += dt;
    const s = Math.min(this.flipT / cfg.flipTime, 1), e = s * s * (3 - 2 * s);
    this.q.copy(new Quaternion().setFromAxisAngle(this.flipAxis, e * this.flipAngle).multiply(this.flipQ0));
    this.w.set(0, 0, 0);
    const v0 = this.vel.clone();
    this.vel.lerp(new Vector3(this.vel.x * 0.2, -cfg.heroDropSpeed, this.vel.z * 0.2), 1 - Math.exp(-4 * dt));
    this.gLoad = v0.sub(this.vel).length() / dt / cfg.g;
    this.thrust = 0;
    this.FL.set(0, 0, 0); this.FR.set(0, 0, 0); this.JL.set(0, 0, 0); this.JR.set(0, 0, 0); this.Ffeet.set(0, 0, 0);
    const py = this.pos.y;
    this.pos.addScaledVector(this.vel, dt);
    if (s >= 1) { this.mode = 'hover'; this.slam = true; this.vsCmd = 0; }
    this.ground(py);
  }

  /** Walking: the left stick says where to go as seen in the view; the body turns there and walks or runs forward (never
   * sideways or backward). The view stays; right stick x turns it. The take-off button jumps or launches. */
  private groundStep(inp: Input, dt: number) {
    if (Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry)) < 0.15) this.groundLatch = false;
    const { lx: xL, ly: yL, rx: xR } = this.groundLatch ? ZERO_INPUT : inp; // sticks still held from the descent
    // Take-off button: held = the charge (crouch, HUD ring over takeoffHold); full = launch at once, no letting go needed;
    // let go sooner = a jump. Walking and running go on while it is held.
    let launch = false;
    if (inp.to > 0.5) {
      if (!this.jumping && !this.toSpent) this.launchT += dt;
      if (this.launchT >= cfg.takeoffHold) { launch = this.toSpent = true; this.launchT = 0; }
    } else {
      if (this.launchT > 0) { this.jumping = this.jumped = true; this.vel.y = cfg.jumpSpeed; this.launchT = 0; }
      this.toSpent = false;
    }
    if (this.rolling && (inp.to > 0.5 || Math.hypot(xL, yL) > 0.3 || this.rolling > 5)) this.rolling = 0;
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (launch) this.launchKind = this.running ? 'run' : hs > 0.5 ? 'move' : 'stand';
    if (launch && this.running) { // running take-off: lean into flight, straight into cruise along the run
      const f = new Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
      this.mode = 'cruise';
      this.vel.copy(f).multiplyScalar(cfg.runTakeoffSpeed).setY(cfg.runTakeoffSpeed * Math.tan(cfg.runTakeoffClimbDeg * DEG));
      this.ref.set(0, 1, 0).addScaledVector(this.vel.clone().normalize(), -this.vel.y / this.vel.length()).normalize(); // wings level, belly down
      this.pitchLatch = true; // the left stick is still pushed up from the run
      this.rollAcc = this.inv = 0;
      this.launched = true;
    } else if (launch) {
      this.mode = 'hover';
      this.vsCmd = 0;
      this.vel.y = cfg.launchSpeed;
      this.altHold = this.pos.y + cfg.launchAlt;
      this.launchLatch = this.launched = true; this.launchAge = 0;
    } else if (this.rolling) { // after an automatic landing: it runs the rest of the speed off
      this.rolling += dt; const w = this.wallAhead(), d = w ? w.t * hs - 1 : Infinity;
      const v = Math.max(0, hs - Math.max(cfg.rollDown, (hs * hs) / (2 * Math.max(d, 0.1))) * dt); this.running = v > 4.2;
      this.look -= cfg.lookRate * xR * dt; this.lastLook = this.look;
      this.vel.set(Math.sin(this.heading) * v, 0, Math.cos(this.heading) * v);
      if (v < 0.05) this.rolling = 0;
    } else {
      const mx = xL, my = yL, mag = Math.min(Math.hypot(mx, my), 1);
      this.look -= cfg.lookRate * xR * dt; // right stick right = view turns right
      // Run only after the stick is held near full throw (past runStick for runHold); it keeps running down to
      // walkStick, so up to walkStick (90%) is always a walk, reaching walkSpeed there.
      this.runT = mag >= cfg.runStick ? this.runT + dt : 0;
      // A flick to another direction passes the middle: the run lives on for runGrace.
      this.runGap = mag >= cfg.walkStick ? 0 : this.runGap + dt;
      this.running = this.running ? this.runGap < cfg.runGrace : this.runT >= cfg.runHold;
      const speed = mag < 0.1 ? 0 : this.running && mag >= cfg.walkStick ? cfg.runSpeed : cfg.walkSpeed * Math.min(mag / cfg.walkStick, 1);
      // Stick up = away from the camera, right = right of the view (-X at look 0). The body turns there and moves only
      // where it faces, so turning about brakes to a stop, then runs the other way.
      const go = this.look + Math.atan2(-mx, my), turn = (to: number, rate: number) => { const e = wrapPi(to - this.heading); this.heading += Math.sign(e) * Math.min(Math.abs(e), rate * dt); return Math.abs(e) <= rate * dt; };
      if (Math.abs(wrapPi(this.look - this.lastLook)) > 1e-5 || this.launchT > 0) this.follow = true; // standing: the body goes with the view, and faces it to take off
      this.lastLook = this.look;
      if (this.faceLook) turn(this.look, cfg.turnRate);
      else if (speed) { const v = Math.min(1, Math.max(0, (Math.hypot(this.vel.x, this.vel.z) - 1.2) / 3.5)); turn(go, 0.75 * cfg.turnRate * (1 - v) + cfg.runTurn * v); this.follow = false; }
      else if (this.follow && turn(this.look, cfg.turnRate)) this.follow = false;
      const want = new Vector3(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(speed * Math.max(0, Math.cos(wrapPi(go - this.heading))));
      // The suit has weight: a run builds up and brakes over a few steps and holds its speed through a curve; a walk follows the stick.
      const now = Math.hypot(this.vel.x, this.vel.z), aim = want.length();
      if (this.running || now > cfg.walkSpeed + 0.3) {
        const s = now + Math.min(cfg.runUp * dt, Math.max(-cfg.runDown * dt, aim - now)), k = now < 0.3 ? 1 : speed ? Math.min(1, dt * 12) : 0; // letting go: straight on until it stands
        want.set(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(now < 0.3 ? 1 : k * now).add(new Vector3(this.vel.x, 0, this.vel.z).multiplyScalar(now < 0.3 ? 0 : 1 - k));
        want.setLength(want.length() > 1e-6 ? s : 0);
      } else want.lerp(new Vector3(this.vel.x, 0, this.vel.z), 1 - Math.min(1, dt * 10));
      this.vel.set(want.x, this.jumping ? this.vel.y - cfg.g * dt : 0, want.z);
    }
    this.q.setFromAxisAngle(Y, this.heading);
    this.w.set(0, 0, 0);
    this.thrust = 0;
    this.gLoad = 1;
    this.FL.set(0, 0, 0); this.FR.set(0, 0, 0); this.JL.set(0, 0, 0); this.JR.set(0, 0, 0); this.Ffeet.set(0, 0, 0);
    const py = this.pos.y;
    this.pos.addScaledVector(this.vel, dt);
    this.ground(py);
    if (this.jumping && this.onGround && this.vel.y <= 0) this.jumping = false, this.jumpLanded = true;
    if (this.jumping && this.vel.y < -cfg.jumpSpeed - 1) this.jumping = false; // jumped off a roof: falls on as hover
    if (this.mode === 'ground' && !this.onGround && !this.jumping) { this.mode = 'hover'; this.vsCmd = this.rolling = 0; } // walked off a roof: hover there; its landing walk is over
  }

  /** Scripted flight: the jets that make `force` (N) while carrying the weight; the hands take `share` of it. */
  private push(force: Vector3, m: number, share: number) {
    this.Ffeet.copy(force).addScaledVector(Y, m * cfg.g); this.thrust = this.Ffeet.length();
    this.FL.copy(this.Ffeet).multiplyScalar(share / 2); this.FR.copy(this.FL); this.Ffeet.multiplyScalar(1 - share);
  }
  /** Height of what is under the feet: the ground, or a roof it is above. */
  private floorBelow() {
    let f = 0; for (const b of this.obstacles) if (Math.abs(this.pos.x - b.x) < b.hx && Math.abs(this.pos.z - b.z) < b.hz && b.h <= this.pos.y - cfg.comHeight + 0.5) f = Math.max(f, b.h);
    return f;
  }
  /** Watches for a slow-down that means landing, and for the hands that call the landing off. */
  private landWatch(inp: Input, dt: number) {
    const V = this.vel.length(); this.slowRate += ((V - this.lastV) / dt - this.slowRate) * Math.min(1, dt * 8); this.lastV = V;
    this.brakeT = this.mode === 'cruise' && !this.vClimb && armThrottle(inp.lx, inp.rx) < -0.15 ? this.brakeT + dt : 0;
    const h = this.pos.y - cfg.comHeight - this.floorBelow();
    if (this.water || this.slam || this.stun > 0 || this.stopping || this.onGround || (this.mode !== 'cruise' && this.mode !== 'hover')) { if (this.mode !== 'hover' || !this.onGround) this.autoLand = false; this.slowT = 0; this.fromFast = false; return; }
    if (this.autoLand) {
      const fwd = Math.max(Math.abs(inp.lx + inp.rx) / 2, Math.abs(inp.ly + inp.ry) / 2, Math.abs(inp.ly - inp.ry) / 2);
      if (this.landLatch && fwd < 0.15) this.landLatch = false;
      if (armThrottle(inp.lx, inp.rx) > 0.35 || (!this.landLatch && fwd > 0.3) || this.ask || h > cfg.landHeight + 8) { this.autoLand = this.fromFast = false; this.slowT = 0; this.pitchLatch = this.downLatch = true; }
      return;
    }
    // The brake is the arms pulled in. Begun in cruise it counts on through the change to hover.
    if (this.mode === 'cruise') this.fromFast = true;
    this.slowT = this.fromFast && this.slowRate < -0.3 && armThrottle(inp.lx, inp.rx) < -0.15 ? this.slowT + dt : 0;
    if (this.mode === 'hover' && !this.slowT) this.fromFast = false;
    if (this.slowT < cfg.landAfter || h > cfg.landHeight || h < 0.5) return;
    this.autoLand = this.landLatch = true; this.slowT = 0; this.landV = Math.hypot(this.vel.x, this.vel.z); this.landA = clamp((this.landV - cfg.landRun) / cfg.landTime, 1.5 * cfg.g, cfg.landMaxG * cfg.g);
    if (this.mode === 'cruise') { this.mode = 'hover'; this.vClimb = this.looping = this.gcas = this.gcasFail = false; this.rollAcc = this.inv = this.climbT = 0; this.altHold = null; }
    if (Math.hypot(this.vel.x, this.vel.z) > 0.5) this.heading = this.look = this.lastLook = Math.atan2(this.vel.x, this.vel.z);
  }

  /** First building wall the horizontal velocity runs into within wallLook s: time and outward normal. */
  private wallAhead(): { t: number; n: Vector3 } | null {
    const R = 0.4, drop = cfg.comHeight * Math.max(this.up().y, 0), vx = this.vel.x, vz = this.vel.z;
    let best: { t: number; n: Vector3 } | null = null;
    const slab = (p: number, c: number, e: number, v: number) => {
      if (Math.abs(v) < 1e-6) return Math.abs(p - c) < e ? [-Infinity, Infinity] : [Infinity, -Infinity];
      const a = (c - e - p) / v, b = (c + e - p) / v;
      return a < b ? [a, b] : [b, a];
    };
    for (const b of this.obstacles) {
      if (this.pos.y - drop >= b.h) continue; // above the roof
      const [x0, x1] = slab(this.pos.x, b.x, b.hx + R, vx), [z0, z1] = slab(this.pos.z, b.z, b.hz + R, vz);
      const t = Math.max(x0, z0);
      if (t < 0 || t > Math.min(x1, z1) || t > cfg.wallLook || (best && t >= best.t)) continue;
      best = { t, n: x0 > z0 ? new Vector3(-Math.sign(vx), 0, 0) : new Vector3(0, 0, -Math.sign(vz)) };
    }
    return best;
  }

  private ground(prevY: number) {
    // Buildings: a roof the suit came down onto is the floor; a wall pushes it out (scrape or crash).
    const R = 0.4, drop = cfg.comHeight * Math.max(this.up().y, 0); // body radius; CoM to feet height
    let floor = this.water ? WATER_FLOOR : 0;
    for (const b of this.obstacles) {
      const dx = this.pos.x - b.x, dz = this.pos.z - b.z, ex = b.hx + R - Math.abs(dx), ez = b.hz + R - Math.abs(dz);
      if (ex <= 0 || ez <= 0 || this.pos.y - drop >= b.h + 0.02) continue; // standing on the roof still counts
      if (prevY - drop >= b.h - 0.5) { floor = Math.max(floor, b.h); continue; } // came from above: roof
      const n = ex < ez ? new Vector3(Math.sign(dx), 0, 0) : new Vector3(0, 0, Math.sign(dz));
      this.pos.addScaledVector(n, Math.min(ex, ez)); // push out of the wall
      const vn = this.vel.dot(n);
      if (vn >= 0) continue;
      if (-vn > cfg.crashSpeed) { // crash (the wall brake could not stop it): stop, stunned, falls as hover
        this.vel.addScaledVector(n, -vn).multiplyScalar(0.3); // stops at the wall (no bounce), slides on a little
        this.crashed = true; this.stun = cfg.hardLandTime; this.mode = 'hover';
        this.gcas = this.gcasFail = this.vClimb = false;
      } else this.vel.addScaledVector(n, -vn).multiplyScalar(0.97); // scrape: slide along, a little friction
    }
    // Ground (or roof): feet may not go below the floor. Landing zeroes velocity.
    const feetY = this.pos.y - floor - cfg.comHeight * this.up().y;
    if (this.water && floor === WATER_FLOOR) { // water: a floor the suit skims over (no landing, no walking, no hard landing)
      this.onGround = false;
      if (feetY < 0) {
        this.pos.y -= feetY; this.slam = false;
        if (this.vel.y < 0) this.vel.y = 0;
        if (this.mode === 'flip' || this.mode === 'fall') this.mode = 'hover';
      }
      if (![this.pos.x, this.pos.y, this.pos.z, this.q.w].every(Number.isFinite)) this.reset();
      return;
    }
    const wasGround = this.onGround;
    this.onGround = feetY < 0.01;
    if (this.onGround && !wasGround && this.vel.y < -0.3 && (this.autoLand || this.vel.y >= -cfg.hardLandSpeed)) this.softLanded = true;
    if (feetY < 0) {
      this.pos.y -= feetY;
      this.slam = false;
      if ((this.vel.y < -cfg.hardLandSpeed && !this.jumping && !this.autoLand) || this.mode === 'fall') { this.stun = cfg.hardLandTime; this.hardLanded = true; } // a free fall always lands hard
      if (this.vel.y < 0) this.vel.y = 0;
      if (this.hardLanded || this.mode === 'flip' || this.mode === 'fall') { this.vel.set(0, 0, 0); this.mode = 'hover'; }
      else if (this.mode === 'cruise') { // grazing touch: skid on, slow down in hover
        this.vel.multiplyScalar(cfg.groundSkid);
        this.heading = Math.atan2(this.vel.x, this.vel.z);
        this.mode = 'hover';
      }
    }

    if (![this.pos.x, this.pos.y, this.pos.z, this.q.w].every(Number.isFinite)) this.reset();
  }
}
