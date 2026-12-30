// Hover: standing in the air, leaning to fly slowly, straight up and down, the launch kick.
import { Euler, Quaternion, Vector3 } from 'three';
import { cfg } from './config';
import { armThrottle, clamp, DEG, type Input, shape, wrapPi, Y } from './sticks';
import type { Frame, State } from './state';

/** Hover climb / descent: a held state, so it survives shaky thumbs. It starts when the arms are opposed (spread or
 * pulled in) and that clearly outweighs any lean, slide or turn command. While it holds, everything else the sticks
 * say is ignored. It ends when both thumbs lift (0.06 s), or when the arms come back, are reversed, or another
 * command takes over clearly, for vertGrace. Returns the signed throw. */
export function vertical(suit: State, inp: Input, dt: number): number {
  let thr = armThrottle(inp.lx, inp.rx);
  if (thr > -0.12) suit.downLatch = false; else if (suit.downLatch) thr = 0;
  const a = Math.abs(thr);
  const other = Math.max(Math.abs(inp.ly + inp.ry) / 2, Math.abs(inp.lx + inp.rx) / 2, Math.abs(inp.ly - inp.ry) / 2);
  if (suit.vert) {
    const lifted = !inp.lx && !inp.ly && !inp.rx && !inp.ry, back = Math.sign(thr) === -suit.vert && a >= 0.3;
    const held = Math.sign(thr) === suit.vert && a >= (suit.vert < 0 ? cfg.downKeep : 0.08) && !(other > 0.5 && other > 1.6 * a);
    suit.vertOff = held ? 0 : suit.vertOff + dt * (lifted ? cfg.vertGrace / 0.06 : back ? 2 : 1);
    suit.vertK = Math.max(held ? a : 0, suit.vertK * (1 - dt / cfg.vertGrace));
    if (suit.vertOff >= cfg.vertGrace - 1e-9) suit.vert = suit.vertK = suit.vertOff = 0;
  }
  if (!suit.vert && a >= (thr < 0 ? cfg.downStick : 0.15) && a >= 1.2 * other) { suit.vert = Math.sign(thr); suit.vertK = a; suit.vertOff = 0; }
  return suit.vert * suit.vertK;
}

export function hover(suit: State, f: Frame) {
  const { inp, dt, sx, sy, u, hq, boost, force } = f, { lx: xL, ly: yL, rx: xR, ry: yR } = inp, m = cfg.mass, g = cfg.g;
  let trig = vertical(suit, inp, dt); // + = climb, - = descend
  const desk = suit.desk, held = suit.launchLatch || armThrottle(xL, xR) > 0.9; if (desk && !held) { suit.vert = suit.vertK = 0; trig = desk.vs === null ? 0 : Math.sign(desk.vs) * 0.6; } // keys: up and down go together with any other move
  const vert = suit.vert !== 0;
  // Attitude command: reaction pushes the body, body leans the same way.
  let pitch = shape(-sy); // + = forward
  if (pitch < 0) pitch *= cfg.backwardScale;
  let lean = clamp(shape(sx), -cfg.hoverSideMaxDeg, cfg.hoverSideMaxDeg); // + = left (+X)
  const vH = suit.vel.clone().applyQuaternion(hq.clone().invert());
  const brake = (v: number) => clamp(-cfg.brakeDegPerMps * v, -cfg.brakeMaxDeg, cfg.brakeMaxDeg);
  // Counter-tilt braking when released; a lighter share of it while steering keeps drift in check.
  pitch = Math.abs(sy) < 0.05 ? brake(vH.z) : pitch + cfg.hoverAssist * brake(vH.z);
  lean = Math.abs(sx) < 0.05 ? brake(vH.x) : lean + cfg.hoverAssist * brake(vH.x);
  // Flying forward (sticks down), sideways steers like a car: the arm pushed further out turns the suit away from it (left
  // arm out = right, right arm out = left). View, body and path turn together, the body leans into the turn; uneven thumbs
  // in y do nothing then. Without forward, sideways moves the suit sideways and the y difference turns the view.
  const steer = vert || desk ? 0 : clamp((-sy - 0.12) / 0.25, 0, 1);
  suit.steerK = steer;
  if (steer) {
    const w = Math.sign(sx) * Math.max(0, (Math.abs(sx) - cfg.steerDz) / (1 - cfg.steerDz)) ** 1.2 * cfg.steerRate * steer;
    suit.look += w * dt; suit.vel.applyAxisAngle(Y, w * dt);
    lean = lean * (1 - steer) + steer * (cfg.hoverAssist * brake(vH.x) + clamp((w * vH.z) / g / DEG, -30, 30));
  }
  if (vert) pitch = lean = 0; // straight up or down: upright, heading held
  else suit.look += cfg.yawRateMax * boost * ((yL - yR) / 2) * (1 - steer) * dt; // yL<0, yR>0 -> right turn (-): the view turns
  // As on a run: the sticks move the suit in the view, the view stays, and the body turns to where it goes. Hands off
  // it keeps facing there until the view turns; an attack makes it face the view.
  const turn = (to: number) => { const e = wrapPi(to - suit.heading); suit.heading += Math.sign(e) * Math.min(Math.abs(e), cfg.hoverTurnRate * dt); return Math.abs(e) <= cfg.hoverTurnRate * dt; };
  if (Math.abs(wrapPi(suit.look - suit.lastLook)) > 1e-5) suit.follow = true;
  suit.lastLook = suit.look;
  if (suit.faceLook || (suit.follow && Math.hypot(sx, sy) < 0.15)) { if (turn(suit.look)) suit.follow = false; }
  else if (!vert && Math.hypot(sx, sy) >= 0.15 && !(suit.stopLatch && sy > 0)) { turn(suit.look + Math.atan2(sx * (1 - steer), -sy)); suit.follow = false; }
  if (suit.stopping || suit.autoLand) { // the body leans back against the push, feet ahead
    const back = suit.stopping ? 10 + 45 * (suit.stopA / (cfg.stopMaxG * g)) : clamp(6 + 6 * (Math.hypot(suit.vel.x, suit.vel.z) - cfg.landRun), 6, 30 + 3 * (suit.landA / g));
    pitch = -back; lean = 0; trig = 0; suit.vsCmd = 0;
  }
  // The lean is the view's (rotation.z < 0 leans the head toward +X, left), whichever way the body faces.
  f.target = new Quaternion().setFromEuler(new Euler(pitch * DEG, suit.look, -lean * DEG, 'YXZ')).multiply(new Quaternion().setFromAxisAngle(Y, suit.heading - suit.look));

  // Hand reaction forces in the heading frame.
  const hand = (x: number, y: number) =>
    new Vector3(cfg.handAccel * x, 0, -cfg.handAccel * y * (y > 0 ? cfg.backwardScale : 1))
      .multiplyScalar(m).applyQuaternion(hq);
  if (vert) suit.FL.copy(suit.FR.set(0, 0, 0)); // set below: both palms push down
  else force.add(suit.FL.copy(hand(xL, yL))).add(suit.FR.copy(hand(xR, yR)));

  // Feet thrust along body up, compensated for tilt, plus vertical speed hold.
  // Arms spread out = climb, pulled in = descend (the triggers fire); held keeps accelerating, release stops fast.
  // A launch from the button counts as kept spread too when the arms go out within launchCatch s (the button takes a thumb).
  if (suit.launched) suit.launchAge = 0;
  if (trig > 0 && suit.altHold !== null && suit.launchAge < cfg.launchCatch) suit.launchLatch = true;
  // Arms kept spread after a launch: keep rising (the stop point moves ahead); after launchClimbHold s, vertical climb.
  // Let go earlier and the launch brakes to a stop where it is.
  if (suit.launchLatch && suit.altHold !== null && trig > (suit.launchHoldT > 0 ? 0.3 : 0.5)) {
    suit.launchHoldT += dt;
    if (suit.launchHoldT > 0.25) suit.altHold = suit.pos.y + 100; // still held: full launch speed on (a quick release still stops at launchAlt)
  } else if (suit.launchHoldT > 0) { // let go: stop where the brake can, not below the normal launch height
    if (suit.launchHoldT > 0.25 && suit.altHold !== null) suit.altHold = suit.pos.y + Math.max(suit.vel.y, 0) ** 2 / (2 * cfg.launchBrakeG * g);
    suit.launchHoldT = 0;
  }
  // Arms held out past launchStick for launchTime (HUD ring): spring up like a ground launch.
  suit.launchT = !suit.launchLatch && suit.altHold === null && !suit.onGround && trig >= (suit.launchT > 0 ? 0.7 : 1) * cfg.launchStick ? suit.launchT + dt : 0; // on the ground: the take-off button
  if (suit.launchT >= cfg.launchTime) {
    suit.launchT = 0;
    suit.vel.y = Math.max(suit.vel.y, cfg.launchSpeed);
    suit.altHold = suit.pos.y + cfg.launchAlt;
    suit.launchLatch = suit.launched = true;
    suit.launchAge = 0;
  }
  if (suit.launchLatch) { if (trig < 0.1) suit.launchLatch = false; else trig = 0; } // arms still out from the launch; pulled in at once they bring it down
  if (trig !== 0) suit.altHold = null;
  if (suit.altHold !== null) { // launch: fly the braking curve that stops right at the hold altitude
    const d = suit.altHold - suit.pos.y;
    suit.vsCmd = Math.sign(d) * Math.min(Math.sqrt(2 * cfg.launchBrakeG * g * Math.abs(d)), cfg.launchSpeed);
    if (Math.abs(d) < 0.3 && Math.abs(suit.vel.y) < 1) suit.altHold = null;
  } else {
    if (trig === 0 || Math.sign(trig) !== Math.sign(suit.vsCmd)) suit.vsCmd = 0;
    if (trig > 0) suit.vsCmd = Math.max(suit.vsCmd, cfg.climbKick * trig); // climb start: kick in by the throw, no slow build-up
    if (desk && !held) suit.vsCmd = trig === 0 ? 0 : suit.vsCmd + clamp(desk.vs! - suit.vsCmd, -cfg.deskVsRamp * dt, cfg.deskVsRamp * dt); else
    suit.vsCmd = clamp(suit.vsCmd + cfg.vsRamp * trig * dt, -cfg.vsMax * Math.min(1, Math.abs(trig)) ** 1.5, cfg.vsMax); // down: the throw sets how fast at most
  }
  // Nothing asked: stop, then keep that altitude. What pushes the suit off it (a shot's recoil, a bump) is flown back.
  if (trig !== 0 || suit.altHold !== null || suit.onGround || suit.slam || suit.stun > 0) suit.holdY = null;
  else if (suit.holdY === null || Math.abs(suit.holdY - suit.pos.y) > 12) suit.holdY = Math.abs(suit.vel.y) < 0.4 ? suit.pos.y : null;
  const back = suit.holdY === null ? 0 : clamp(1.6 * (suit.holdY - suit.pos.y), -4, 4);
  let ay = (trig === 0 ? cfg.vsStopGain : trig > 0 ? cfg.vsGain * (1 + 2 * trig) : cfg.vsGain) * (suit.vsCmd + back - suit.vel.y); // climb: harder push, more with more throw
  if (suit.altHold !== null) {
    ay = Math.max(8 * (suit.vsCmd - suit.vel.y), -cfg.launchBrakeG * g);
    if (g + ay < 0) force.y += m * (g + ay); // feet cannot pull down: the hands push the suit down to stop the launch
  }
  // Past minCos the thrust fades with u.y, so a body lying flat (just after an emergency stop) is not shoved forward.
  const uy = u.y >= cfg.minCos ? u.y : cfg.minCos ** 2 / Math.max(u.y, 1e-6);
  suit.thrust = clamp((m * (g + ay)) / uy, 0, 6 * m * g);
  if (suit.slam) suit.thrust = 0.2 * m * g; // superhero landing: keep dropping until the feet hit
  if (vert) {
    // Straight up or down: the jets carry the weight and nothing else, whatever lean is left, and brake a slide calmly.
    // The hands take a bigger share the harder the climb; coming down they only steady the suit.
    const up = suit.thrust * uy, share = suit.vert > 0 ? 0.35 + 0.35 * suit.vertK : 0.22, hs = Math.hypot(suit.vel.x, suit.vel.z);
    const side = Math.min(cfg.vertBrake, 5 / Math.max(hs, 1e-6)), jet = new Vector3(-suit.vel.x * side * m, up, -suit.vel.z * side * m);
    suit.thrust = up;
    suit.FL.copy(jet).multiplyScalar(share / 2); suit.FR.copy(suit.FL);
    suit.Ffeet.copy(jet).multiplyScalar(1 - share);
    force.add(suit.FL).add(suit.FR);
  }
  force.addScaledVector(suit.vel, -m * Math.min(cfg.dragHover * suit.vel.length(), (cfg.maxDecelG * g) / Math.max(suit.vel.length(), 1e-6)));
  suit.bank = 0;
  suit.rollAcc = 0;
  suit.throttle = 0;
  suit.pullG = 0;
  suit.vClimb = false;
  suit.climbT = 0;
  suit.looping = false;
  suit.ref.set(0, 0, 0);
  suit.inv = 0;
  suit.gcas = suit.gcasFail = false;
}

/** Steering turns the path itself: the lean into the turn is for show, a side slip dies out. */
export function steerPath(suit: State, force: Vector3) {
  const m = cfg.mass;
  const L = new Vector3(Math.cos(suit.look), 0, -Math.sin(suit.look));
  force.addScaledVector(L, suit.steerK * (-force.dot(L) - 3 * m * suit.vel.dot(L)));
}
