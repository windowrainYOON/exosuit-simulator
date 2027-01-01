// On foot: walking, running, jumping, taking off.
import { Vector3 } from 'three';
import { cfg } from './config';
import { DEG, type Input, wrapPi, Y, ZERO_INPUT } from './sticks';
import type { State } from './state';
import { contact, wallAhead } from './world';

/** Walking: the left stick says where to go as seen in the view; the body turns there and walks or runs forward (never
 * sideways or backward). The view stays; right stick x turns it. The take-off button jumps or launches. */
export function groundStep(suit: State, inp: Input, dt: number) {
  if (Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry)) < 0.15) suit.groundLatch = false;
  const { lx: xL, ly: yL, rx: xR } = suit.groundLatch ? ZERO_INPUT : inp; // sticks still held from the descent
  // Take-off button: held = the charge (crouch, HUD ring over takeoffHold); full = launch at once, no letting go needed;
  // let go sooner = a jump. Walking and running go on while it is held.
  let launch = false;
  if (inp.to > 0.5) {
    if (!suit.jumping && !suit.toSpent) suit.launchT += dt;
    if (suit.indoors && suit.launchT >= cfg.takeoffHold) { suit.lowRoof = suit.toSpent = true; suit.launchT = 0; }
    if (suit.launchT >= cfg.takeoffHold) { launch = suit.toSpent = true; suit.launchT = 0; }
  } else {
    if (suit.launchT > 0) { suit.jumping = suit.jumped = true; suit.vel.y = cfg.jumpSpeed; suit.launchT = 0; }
    suit.toSpent = false;
  }
  if (suit.rolling && (inp.to > 0.5 || Math.hypot(xL, yL) > 0.3 || suit.rolling > 5)) suit.rolling = 0;
  const hs = Math.hypot(suit.vel.x, suit.vel.z);
  if (launch) suit.launchKind = suit.running ? 'run' : hs > 0.5 ? 'move' : 'stand';
  if (launch && suit.running) { // running take-off: lean into flight, straight into cruise along the run
    const f = new Vector3(Math.sin(suit.heading), 0, Math.cos(suit.heading));
    suit.mode = 'cruise';
    suit.vel.copy(f).multiplyScalar(cfg.runTakeoffSpeed).setY(cfg.runTakeoffSpeed * Math.tan(cfg.runTakeoffClimbDeg * DEG));
    suit.ref.set(0, 1, 0).addScaledVector(suit.vel.clone().normalize(), -suit.vel.y / suit.vel.length()).normalize(); // wings level, belly down
    suit.pitchLatch = true; // the left stick is still pushed up from the run
    suit.rollAcc = suit.inv = 0;
    suit.launched = true;
  } else if (launch) {
    suit.mode = 'hover';
    suit.vsCmd = 0;
    suit.vel.y = cfg.launchSpeed;
    suit.altHold = suit.pos.y + cfg.launchAlt;
    suit.launchLatch = suit.launched = true; suit.launchAge = 0;
  } else if (suit.rolling) { // after an automatic landing: it runs the rest of the speed off
    suit.rolling += dt; const w = wallAhead(suit), d = w ? w.t * hs - 1 : Infinity;
    const v = Math.max(0, hs - Math.max(cfg.rollDown, (hs * hs) / (2 * Math.max(d, 0.1))) * dt); suit.running = v > 4.2;
    suit.look -= cfg.lookRate * xR * dt; suit.lastLook = suit.look;
    suit.vel.set(Math.sin(suit.heading) * v, 0, Math.cos(suit.heading) * v);
    if (v < 0.05) suit.rolling = 0;
  } else {
    const mx = xL, my = yL, mag = Math.min(Math.hypot(mx, my), 1);
    suit.look -= cfg.lookRate * xR * dt; // right stick right = view turns right
    // Run only after the stick is held near full throw (past runStick for runHold); it keeps running down to
    // walkStick, so up to walkStick (90%) is always a walk, reaching walkSpeed there.
    suit.runT = mag >= cfg.runStick ? suit.runT + dt : 0;
    // A flick to another direction passes the middle: the run lives on for runGrace.
    suit.runGap = mag >= cfg.walkStick ? 0 : suit.runGap + dt;
    suit.running = suit.running ? suit.runGap < cfg.runGrace : suit.runT >= cfg.runHold;
    const speed = mag < 0.1 ? 0 : suit.running && mag >= cfg.walkStick ? cfg.runSpeed : cfg.walkSpeed * Math.min(mag / cfg.walkStick, 1);
    // Stick up = away from the camera, right = right of the view (-X at look 0). The body turns there and moves only
    // where it faces, so turning about brakes to a stop, then runs the other way.
    const go = suit.look + Math.atan2(-mx, my), turn = (to: number, rate: number) => { const e = wrapPi(to - suit.heading); suit.heading += Math.sign(e) * Math.min(Math.abs(e), rate * dt); return Math.abs(e) <= rate * dt; };
    if (Math.abs(wrapPi(suit.look - suit.lastLook)) > 1e-5 || suit.launchT > 0) suit.follow = true; // standing: the body goes with the view, and faces it to take off
    suit.lastLook = suit.look;
    if (suit.faceLook) turn(suit.look, cfg.turnRate);
    else if (speed) { const v = Math.min(1, Math.max(0, (Math.hypot(suit.vel.x, suit.vel.z) - 1.2) / 3.5)); turn(go, 0.75 * cfg.turnRate * (1 - v) + cfg.runTurn * v); suit.follow = false; }
    else if (suit.follow && turn(suit.look, cfg.turnRate)) suit.follow = false;
    const want = new Vector3(Math.sin(suit.heading), 0, Math.cos(suit.heading)).multiplyScalar(speed * Math.max(0, Math.cos(wrapPi(go - suit.heading))));
    // The suit has weight: a run builds up and brakes over a few steps and holds its speed through a curve; a walk follows the stick.
    const now = Math.hypot(suit.vel.x, suit.vel.z), aim = want.length();
    if (suit.running || now > cfg.walkSpeed + 0.3) {
      const s = now + Math.min(cfg.runUp * dt, Math.max(-cfg.runDown * dt, aim - now)), k = now < 0.3 ? 1 : speed ? Math.min(1, dt * 12) : 0; // letting go: straight on until it stands
      want.set(Math.sin(suit.heading), 0, Math.cos(suit.heading)).multiplyScalar(now < 0.3 ? 1 : k * now).add(new Vector3(suit.vel.x, 0, suit.vel.z).multiplyScalar(now < 0.3 ? 0 : 1 - k));
      want.setLength(want.length() > 1e-6 ? s : 0);
    } else want.lerp(new Vector3(suit.vel.x, 0, suit.vel.z), 1 - Math.min(1, dt * 10));
    suit.vel.set(want.x, suit.jumping ? suit.vel.y - cfg.g * dt : 0, want.z);
  }
  suit.q.setFromAxisAngle(Y, suit.heading);
  suit.w.set(0, 0, 0);
  suit.thrust = 0;
  suit.gLoad = 1;
  suit.FL.set(0, 0, 0); suit.FR.set(0, 0, 0); suit.JL.set(0, 0, 0); suit.JR.set(0, 0, 0); suit.Ffeet.set(0, 0, 0);
  const py = suit.pos.y;
  suit.pos.addScaledVector(suit.vel, dt);
  contact(suit, py);
  if (suit.jumping && suit.onGround && suit.vel.y <= 0) suit.jumping = false, suit.jumpLanded = true;
  if (suit.jumping && suit.vel.y < -cfg.jumpSpeed - 1) suit.jumping = false; // jumped off a roof: falls on as hover
  if (suit.mode === 'ground' && !suit.onGround && !suit.jumping) { suit.mode = 'hover'; suit.vsCmd = suit.rolling = 0; } // walked off a roof: hover there; its landing walk is over
}
