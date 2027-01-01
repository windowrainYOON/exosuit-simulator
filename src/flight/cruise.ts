// Cruise: body along the path, lift from the back, bank to turn, loops, barrel rolls, the vertical climb, ground avoidance.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { cfg } from './config';
import { armThrottle, clamp, DEG, shape, wrapPi, Y } from './sticks';
import type { Frame, State } from './state';
import { both } from './modes';
import { groundAt, groundRise } from './world';

export function cruise(suit: State, f: Frame) {
  const { inp, dt, sx, sy, u, force } = f, { lx: xL, ly: yL, rx: xR, ry: yR } = inp, m = cfg.mass, g = cfg.g;
  suit.vsCmd = 0;
  // Cruise: body along velocity, belly down, lift from the back, bank-to-turn.
  const V = suit.vel.length();
  const vd = suit.vel.clone().divideScalar(V);
  const gamma = Math.asin(clamp(vd.y, -1, 1));
  if (Math.hypot(vd.x, vd.z) > 0.05) suit.heading = Math.atan2(vd.x, vd.z); // undefined straight up: keep it
  // Attitude reference: the wings-level back direction. Heading/pitch angles are singular straight up (the
  // heading spins as the horizontal speed goes to 0), so the reference is carried along with the velocity
  // and only eased toward "world up, perpendicular to the path" away from vertical.
  const cosG = Math.cos(gamma);
  if (suit.ref.lengthSq() < 0.5) suit.ref.set(0, 0, -1).applyQuaternion(suit.q); // entry: the body's back
  suit.ref.addScaledVector(vd, -suit.ref.dot(vd));
  // Back along the path (thrust relit in a straight-down fall): use the heading as the back, like a pushed-over dive.
  if (suit.ref.lengthSq() < 1e-4) suit.ref.set(Math.sin(suit.heading), 0, Math.cos(suit.heading)).addScaledVector(vd, -(Math.sin(suit.heading) * vd.x + Math.cos(suit.heading) * vd.z));
  suit.ref.normalize();
  const upP = Y.clone().addScaledVector(vd, -vd.y);
  if (cosG > 0.1) {
    upP.normalize();
    // Over the top of a loop the carried reference points down: the suit is inverted, so carry that in the bank.
    if (suit.ref.dot(upP) < 0) { suit.ref.negate(); suit.bank = wrapPi(suit.bank + Math.PI); suit.rollAcc = wrapPi(suit.rollAcc + Math.PI); suit.inv = wrapPi(suit.inv + Math.PI); }
    suit.ref.lerp(upP, clamp((cosG - 0.1) / 0.3, 0, 1)).normalize();
  }
  // Ground avoidance: at gcasLookahead s to impact, work out the pull-out g. Under gcasMaxG: take over and
  // pull out to level flight. At or over gcasMaxG: no save, the dive ends in a hard (or superhero) landing.
  // Over hills: all of it against the slope ahead (`up`: m/s at which the ground comes up; 0 where it is flat).
  const up = groundRise(suit), slope = up ? Math.min(Math.atan2(up, Math.hypot(suit.vel.x, suit.vel.z)), 60 * DEG) : 0, high = suit.pos.y - groundAt(suit);
  const pullOut = () => (V * V * (1 - Math.cos(gamma - slope))) / (Math.max(high - cfg.gcasFloor, 0.1) * g) + Math.cos(gamma);
  if (suit.vel.y >= up) suit.gcasFail = false;
  if (!suit.gcas && !suit.gcasFail && up - suit.vel.y > 1 && high / (up - suit.vel.y) < cfg.gcasLookahead) {
    if (pullOut() < cfg.gcasMaxG) suit.gcas = true; else suit.gcasFail = true;
  }
  // A dive holds its angle with the hands off, so nobody may be flying: then the suit pulls out while it still can, however early that is.
  if (!suit.gcas && !suit.desk && Math.max(Math.abs(xL), Math.abs(yL), Math.abs(xR), Math.abs(yR)) < 0.05 && gamma < slope - cfg.climbKeep * DEG && high > cfg.gcasFloor) { const need = pullOut(); if (need > cfg.gcasMaxG * 0.85 && need < cfg.gcasMaxG) suit.gcas = true; }
  // Near level ends it: the pull-out only approaches gamma = 0, so waiting for exactly 0 locked the controls.
  if (suit.gcas && gamma >= slope - 2 * DEG) suit.gcas = false; // level: hand back, pitch held level until the sticks are neutral
  if (suit.gcas) suit.pitchLatch = true;
  // Bank: trim curve, so a big stick throw rolls much harder than a small one.
  // Accelerating (arms spread out): heavier stick, so uneven thumbs do not throw a big roll.
  const heavy = f.heavy = 1 - cfg.throttleHeavy * Math.max(armThrottle(xL, xR), 0);
  // The hands hold a steering wheel (user rule 2026-12-31): the gap between them in y IS the bank, in proportion (left up, right down = right).
  // Sideways alone (both sticks together or one stick): no roll, the reaction turns the path (stick right = left turn).
  const step01 = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  // Two thumbs never land or lift at the same moment. For pairTime after one of them does, what tells the hands apart (turning, rolling,
  // sideways) is held back, so both hands meant together do not throw the suit round by whichever came first.
  const touch = (k: 0 | 1, x: number, y: number) => { if (Math.hypot(x, y) > 0.05) suit.handOn[k] += dt, suit.handOff[k] = 0; else if ((suit.handOff[k] += dt) > 0.1) suit.handOn[k] = 0; };
  touch(0, xL, yL); touch(1, xR, yR);
  const since = Math.min(...[0, 1].map((k) => (suit.handOff[k] ? (suit.handOn[k] || suit.handOff[k] < cfg.pairTime ? suit.handOff[k] : 9) : suit.handOn[k])));
  const pair = step01(cfg.pairTime * 0.3, cfg.pairTime, since), thr = Math.abs(armThrottle(xL, xR));
  // Sideways: only what goes beyond the arc of a thumb that pulls up or down counts; a small push is a small turn.
  const over = (x: number, y: number) => Math.sign(x) * Math.max(0, Math.abs(x) - cfg.yawArc * Math.abs(y)), sw = clamp(over(xL, yL) + over(xR, yR), -1, 1);
  const diff = (yL - yR) / 2, same = yL * yR > 0 ? Math.min(Math.abs(yL), Math.abs(yR)) : 0; // same: both hands up or both down, this far
  const even = cfg.turnGapDz + cfg.turnGapPull * step01(0.4, 0.7, same) + cfg.evenY * 0.7 * thr, open = clamp((Math.abs(diff) - even) / (1 - even), 0, 1), gap = open * (suit.rollArmed ? 1 : pair);
  // The turned wheel comes first: a thumb that swings sideways on its way up or down does not turn against it.
  const yaw = Math.sign(sw) * Math.max(0, (Math.abs(sw) - 0.04 - cfg.evenX * thr) / 0.96) ** cfg.yawExpo * (1 - step01(0.08, 0.3, open)) * pair; // arms spread or pulled in a little unevenly: still straight
  if (yaw && !suit.gcas) suit.vel.applyAxisAngle(Y, yaw * cfg.cruiseYawRate * heavy * dt);
  if (suit.pitchLatch && Math.abs(sy) < 0.05) suit.pitchLatch = false;
  const slack = suit.rollArmed || suit.vClimb || suit.looping ? 0 : Math.max(cfg.brakePitchDz * clamp(-2 * armThrottle(xL, xR), 0, 1), cfg.evenY * Math.max(0, armThrottle(xL, xR))); // arms pulled in or spread: the thumbs swing up or down a little
  const p = suit.pitchLatch ? 0 : -Math.sign(sy) * Math.max(0, Math.abs(sy) - slack) / (1 - slack);
  const rollThrow = suit.rollThrow * heavy; // + = right
  if (rollThrow) suit.rollAcc = wrapPi(suit.rollAcc + cfg.rollRateMax * shape(rollThrow, 0.25, 1) * dt);
  // Evasive jink: a differential-y roll also slides the suit sideways toward the roll.
  const side = vd.clone().cross(Y);
  if (rollThrow && side.lengthSq() > 1e-4) force.addScaledVector(side.normalize(), m * cfg.jinkAccel * rollThrow);
  // One hand further down than the other = turn that way, at a rate that depends on the gap alone; height and angle stay as they are.
  const rate = cfg.turnFull * DEG * Math.min(2 * gap, 1.25) ** cfg.turnExpo * heavy;
  // Mouse and keys: the path swings round to where the view points; the bank is the one that turn needs.
  const desk = suit.desk, off = desk ? wrapPi(desk.yaw - suit.heading) : 0, most = Math.min(cfg.deskTurnMax * DEG, (Math.tan(cfg.deskBankMax * DEG) * g) / (V * Math.max(cosG, 0.2)));
  const deskT = desk && !rollThrow ? -Math.atan((V * cosG * clamp(off * cfg.deskTurn, -most, most)) / (g * Math.max(cosG, 0.3))) : 0;
  const aim = desk ? deskT : rollThrow || suit.pitchLatch ? 0 : Math.sign(diff) * open * cfg.diffBankMaxDeg * DEG * heavy;
  const b = suit.wheelBank, on = Math.max(Math.abs(xL), Math.abs(yL), Math.abs(xR), Math.abs(yR)) >= 0.05;
  if (desk) suit.wheelBank += (aim - b) * Math.min(1, 9 * dt);
  // Both hands pulled (or spread, no gap between them) in a bank: they are at something else than the wheel, so the bank stays; more gap
  // rolls further, a gap or a sideways push the other way rolls it back.
  else if (on && Math.abs(b) > cfg.bankKeep * DEG && (same > 0.3 || (!open && thr > 0.3)) && aim * Math.sign(b) < Math.abs(b)) {
    if (aim * b < 0) { const w = (cfg.bankTrim + cfg.bankBack * open) * DEG * dt; suit.wheelBank += clamp(aim - b, -w, w); }
    else if (yaw * b > 0) suit.wheelBank -= Math.sign(b) * Math.min(Math.abs(b), cfg.bankBack * Math.abs(yaw) * DEG * dt);
  } else { // the wheel: in and out with the hands, never faster than a body rolls; a thumb just landing or lifting does not jerk it
    const back = aim * b >= 0 && Math.abs(aim) < Math.abs(b) && on, joins = Math.abs(yL + yR) / 2 > Math.abs(suit.mean) + 0.03; // joins: the gap closes because the other hand is pulled in too (a tight turn)
    const w = (suit.thumbs ? (back && joins ? cfg.touchPull : cfg.touchWheel) : back ? cfg.wheelOut : cfg.wheelIn) * DEG * dt; suit.wheelBank += clamp((aim - b) * Math.min(1, (suit.thumbs ? cfg.touchBankFollow : cfg.diffBankFollow) * dt), -w, w) * (on ? pair : 1);
  }
  suit.mean += ((yL + yR) / 2 - suit.mean) * Math.min(1, dt / 0.15);
  if (!on) suit.rollAcc = suit.inv = 0; // roll back upright (over the top: half roll out)
  else if (!rollThrow && !suit.rollArmed) { suit.wheelBank = wrapPi(suit.wheelBank + wrapPi(suit.rollAcc - suit.inv)); suit.rollAcc = suit.inv; } // what a barrel roll leaves is a bank like any other
  suit.bank = wrapPi(suit.rollAcc + suit.wheelBank);
  if (!suit.rollArmed) { // only a barrel roll goes past rollLimitDeg (beyond it a pull would not lift the nose)
    // Mouse and keys: slower, the same bank turns ever faster, so it is eased to what turns at turnMax.
    const lim = desk ? Math.max(cfg.bankKeep * DEG, Math.atan((V * cfg.turnMax * DEG) / g)) : cfg.rollLimitDeg * DEG; suit.wheelBank = clamp(suit.wheelBank, -lim, lim); suit.bank = wrapPi(suit.inv + suit.wheelBank);
  }
  if (suit.gcas) suit.bank = suit.rollAcc = suit.inv = suit.wheelBank = 0; // wings level for the pull-out
  // The bank shows the wheel; the turn is the one the hands ask for. What the lift of this bank does not give (or gives too much of) the feet add.
  if (!desk && !rollThrow && !suit.rollArmed && !suit.gcas && !suit.looping && !suit.vClimb && Math.abs(suit.inv) < 0.02 && cosG > 0.3) {
    const c0 = Math.cos(suit.bank), own = (g * Math.sin(suit.bank) * c0) / Math.max(c0 * c0, 0.02) / V, dir = Math.sign(suit.bank), want = dir === Math.sign(diff) && aim ? rate * Math.min(1, Math.abs(suit.bank / aim)) : 0;
    const add = Math.max(0, want - Math.abs(own)) - Math.max(0, Math.abs(own) - Math.max(want, cfg.turnMax * DEG)); if (add) suit.vel.applyAxisAngle(Y, -dir * add * dt); // + bank = right = heading falls
  }
  // Vertical climb: upright past vClimbDeg for 1 s without a full pull (a full pull loops); latched until a push.
  const upright = Math.abs(suit.bank) < 25 * DEG;
  // Full pull, wings level (or inverted over the top) = loop, latched until the pull eases under half.
  if (!suit.vClimb && p >= cfg.vClimbStick && Math.abs(Math.sin(suit.bank)) < Math.sin(15 * DEG)) suit.looping = true;
  // Leaving it takes a clear pull or push: past vClimbOut (more with the arms spread) for vClimbHold s.
  const out = Math.abs(p) > cfg.vClimbOut + 0.2 * Math.abs(armThrottle(xL, xR));
  suit.vcT = suit.vClimb && out && Math.sign(p) === (Math.sign(suit.vcT) || Math.sign(p)) ? suit.vcT + Math.sign(p) * dt : 0;
  const leave = Math.abs(suit.vcT) >= cfg.vClimbHold ? Math.sign(suit.vcT) : 0;
  if (leave > 0) { suit.vClimb = false; suit.looping = suit.vcLoop = true; } // pull out of the vertical climb: over the top, no path limit
  if (p < (suit.vcLoop ? 0.05 : 0.5) || suit.vClimb) suit.looping = suit.vcLoop = false;
  if (suit.vcOut && gamma < (cfg.vClimbDeg - 3) * DEG) suit.vcOut = false;
  if (desk && !desk.climb) suit.vClimb = false, suit.climbT = 0;
  suit.climbT = (!desk || desk.climb) && !suit.vClimb && !suit.vcOut && !suit.looping && upright && gamma > (cfg.vClimbDeg - 3) * DEG ? suit.climbT + dt : Math.max(0, suit.climbT - 2 * dt); // the eased pull settles just under the path limit
  if (suit.climbT >= 1) {
    suit.vClimb = true;
    suit.climbT = 0;
    suit.vcT = 0;
    suit.anchorL = suit.anchorR = both(inp.ly, inp.ry);
  } else if (leave < 0) { suit.vClimb = false; suit.vcOut = true; } // push: back to cruise
  const aoa = Math.min(cfg.aoaPerG * Math.max(suit.pullG, 0), 15) * DEG; // body leads the path: visible nose-up
  // Body axes: head (+Y) along the path, back (-Z) = the reference rolled by the bank (+ = right wing down).
  const left0 = vd.clone().cross(suit.ref.clone().negate()); // body +X with wings level
  const backV = suit.ref.clone().multiplyScalar(Math.cos(suit.bank)).addScaledVector(left0, -Math.sin(suit.bank));
  const zB = backV.negate(), xB = vd.clone().cross(zB);
  f.target = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(xB, vd, zB))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -aoa)); // head toward the back = nose up

  // Aircraft pitch: hands down = nose up. Body moves opposite to the input.
  // Pitch is a body-axis g command (pull = lift along the back), so roll + pull = tight turn.
  // Released: hold level flight. A partial pull stops at ±cruisePitchMaxDeg.
  // Full pull, wings level (or inverted over the top): no limit, the suit loops.
  const maxGamma = DEG * (suit.vClimb ? 88 : cfg.cruisePitchMaxDeg);
  // With the wings where the hands put them (no loop, no roll left over, not upside down): the hands tip the path up or down, slowly
  // for a small pull; whatever they do, the angle never comes back by itself while a hand is on a stick.
  // Both hands off: a climb or a dive steeper than climbKeep goes on at that angle (user rules 2026-12-30, -31), nearer level it levels off.
  // Both hands count as far as both are pulled: one hand alone turns and does not climb.
  const steady = !suit.looping && !suit.vClimb && !suit.vcOut && !suit.rollArmed && Math.abs(suit.inv) < 0.02
    && (!!desk && !suit.vClimb || !(upright && gamma > (cfg.vClimbDeg - 3) * DEG && p >= 0)); // that steep: held, and into the vertical climb
  const lo = Math.min(Math.abs(yL), Math.abs(yR)), hi = Math.max(Math.abs(yL), Math.abs(yR)), share = yL * yR > 0 ? clamp((lo / hi) * 1.7 - 0.35, 0, 1) : 0;
  const cy = suit.pitchLatch ? 0 : Math.sign(p) * Math.max(0, lo * (yL * yR > 0 ? 1 : 0) + ((lo + hi) / 2 - lo) * share - slack) / (1 - slack);
  const keep = cfg.climbKeep * DEG, top = cfg.cruisePitchMaxDeg * DEG;
  // Rolled in and pulled: the pull goes into the turn, not into the climb.
  const turnK = steady && cy > 0 && Math.cos(suit.bank) > 0 ? step01(0.5, 0.82, Math.abs(Math.sin(suit.bank))) : 0, tight = turnK * shape(cy, cfg.pullInnerG, cfg.pullMaxG) * Math.min(1, (V / cfg.cornerSpeed) ** 2);
  let tip = (1 - turnK) * Math.sign(cy) * cfg.climbRate * DEG * Math.abs(cy) ** cfg.climbExpo;
  if (!steady || suit.gcas) suit.path = gamma, suit.climbOn = steady ? false : !suit.gcas && upright && !suit.inv && p * gamma > 0 && Math.abs(gamma) > keep;
  else if (desk) { const lim = (desk.climb ? 87 : cfg.deskPitchMax) * DEG; suit.path = clamp(desk.climb ? lim : desk.pitch, -lim, lim); suit.climbOn = false; tip = 0; }
  else {
    if (on) suit.climbOn = Math.abs(suit.path) > keep; if (suit.pitchLatch) suit.climbOn = false;
    tip *= clamp((top - Math.sign(tip) * suit.path) / (10 * DEG), 0.1, 1);
    if (suit.pitchLatch || (!on && !suit.climbOn)) suit.path = 0; // the only levelling there is
    else if (!cy) suit.path = clamp(suit.path, gamma - 20 * DEG, gamma + 20 * DEG);
    else suit.path = clamp(clamp(suit.path + tip * dt, gamma - 4 * DEG, gamma + 4 * DEG), -top, top); // never far ahead of the suit: it stops where the hands stop
  }
  let pull = p >= 0 ? shape(p, cfg.pullInnerG, cfg.pullMaxG) : Math.max(shape(p, cfg.pullInnerG, cfg.pullMaxG), -cfg.pushMaxG);
  if (steady) pull = clamp((V * (tip + (desk ? cfg.deskPitch : cfg.climbFollow) * (suit.path - gamma))) / g, -cfg.pushMaxG, Math.max(desk ? cfg.deskG : cfg.climbG, cy > 0 ? pull : 0));
  // Ease the pull out over the last 10 deg before the path limit instead of cutting it.
  if (!suit.looping && !steady) pull *= clamp((maxGamma - (pull > 0 ? gamma : -gamma)) / (10 * DEG), 0, 1);
  if (pull > 0) pull *= Math.min(1, (V / cfg.cornerSpeed) ** 2); // less g at low speed, like real lift
  // g builds at gOnset (no snap into the turn); easing off is immediate so the path limit is not overshot.
  suit.pullG = Math.abs(pull) > Math.abs(suit.pullG) ? suit.pullG + clamp(pull - suit.pullG, -cfg.gOnset * dt, cfg.gOnset * dt) : pull;
  const hold = suit.vClimb && Math.abs(p) < 0.1 ? cfg.climbGain * V * (88 * DEG - gamma) : p === 0 && !steady && !(upright && gamma > (cfg.vClimbDeg - 3) * DEG) ? cfg.climbGain * V * -gamma : 0; // steep release holds the path (vertical climb entry)
  // Lift that carries the weight (and turns the path up or down) at this bank: 1 / cos of it, up to about 82 deg.
  const cb = Math.cos(suit.bank), carry = cb / Math.max(cb * cb, steady ? 0.02 : 0.0625);
  const aLift = clamp(steady ? (g * Math.cos(gamma) + suit.pullG * g) * carry + tight * g : g * Math.cos(gamma) * carry + suit.pullG * g + hold, -cfg.pushMaxG * g, cfg.liftMaxG * g)
    * Math.min(1, (V / cfg.cruiseEnterSpeed) ** 2);
  // Lift is perpendicular to velocity: it turns the flight path but adds or removes no speed.
  const back = new Vector3(0, 0, -1).applyQuaternion(suit.q);
  back.addScaledVector(vd, -back.dot(vd));
  if (back.lengthSq() > 1e-6) back.normalize();
  const lift = back.clone().multiplyScalar(aLift);
  // Level-turn assist: steep bank + pull, the lift past what holds the altitude goes into the turn.
  const w = cfg.levelTurnAssist * clamp((Math.abs(Math.sin(suit.bank)) - 0.707) / 0.259, 0, 1) * (Math.cos(suit.bank) > 0 && (steady ? tight : suit.pullG) > 0 ? 1 : 0);
  if (w > 0) {
    const upP = Y.clone().addScaledVector(vd, -vd.y).normalize();
    const h = back.clone().addScaledVector(upP, -back.dot(upP));
    const lv = g * Math.cos(gamma) + (steady ? suit.pullG * g : 0);
    if (h.lengthSq() > 1e-6 && aLift > Math.abs(lv)) lift.lerp(upP.multiplyScalar(lv).addScaledVector(h.normalize(), Math.sqrt(aLift * aLift - lv * lv)), w);
  }
  if (suit.gcas) lift.copy(Y).addScaledVector(vd, -vd.y).normalize().multiplyScalar(Math.min(pullOut(), cfg.liftMaxG) * g);
  force.addScaledVector(lift, m);
  // Arms spread out = accelerate, released = idle (slows to ~25 m/s), pulled in = airbrake.
  suit.throttle = suit.rollArmed || suit.armLatch ? 0 : armThrottle(xL, xR); // the barrel-roll inward pull is no airbrake
  suit.thrust = m * (cfg.cruiseIdleAccel + cfg.cruiseMaxAccel * Math.max(suit.throttle, 0));
  // Vertical climb (and the second before it): the feet carry the weight and the drag, so the speed holds hands-off;
  // arms in brake it slowly (airbrake), arms out still accelerate.
  if (suit.vClimb || suit.climbT > 0) suit.thrust += m * (g * Math.sin(gamma) + Math.min(cfg.dragCruise * V, (cfg.maxDecelG * g) / V) * V - cfg.cruiseIdleAccel);
  else if (steady && suit.throttle >= 0) suit.thrust += m * g * Math.max(0, Math.sin(gamma)) * (1 - step01(cfg.climbSpeed - 5, cfg.climbSpeed + 12, V));
  const c = cfg.dragCruise * (1 + cfg.airbrake * Math.max(-suit.throttle, 0));
  force.addScaledVector(suit.vel, -m * Math.min(c * V, (cfg.maxDecelG * g) / V));
  // Arms follow the sticks (visual/telemetry only; thrust is carried by the feet term).
  // Body frame in cruise: +Z = chest (ground), -Y = feet (aft). Stick down = exhaust toward the ground.
  const hand = (x: number, y: number) =>
    new Vector3(x, 0, y).multiplyScalar(m * cfg.handAccel).applyQuaternion(suit.q).addScaledVector(u, suit.thrust * 0.1);
  suit.FL.copy(hand(xL, yL));
  suit.FR.copy(hand(xR, yR));
}
