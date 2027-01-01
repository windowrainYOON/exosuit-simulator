// Everything the flight remembers from one step to the next. The files next to it change it, one flight state each; the page only reads it
// (and sets `ask`, `faceLook`, `obstacles`, `water`).
import { Quaternion, Vector3 } from 'three';
import type { Input } from './sticks';
import { Y } from './sticks';
import type { Land } from './world';
import type { Desk } from './desk';

export type Mode = 'hover' | 'cruise' | 'flip' | 'ground' | 'fall';

export class State {
  pos = new Vector3(); // CoM (shoulders)
  vel = new Vector3();
  q = new Quaternion();
  w = new Vector3(); // angular velocity, world frame
  heading = 0; // rad about +Y; forward = (sin, 0, cos)
  mode: Mode = 'hover'; // flip = scripted superhero-landing tumble; ground = walking; fall = thrust cut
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
  free = new Vector3(); // the last place outside every wall
  crashed = false; // true for the step the suit hits a building wall hard
  wallBraking = false; // braking for a wall ahead
  obstacles: { x: number; z: number; hx: number; hz: number; h: number; y0?: number }[] = []; // buildings: box footprint (half sizes x / z), top; y0 = bottom, if there is a way under it (a bridge)
  softLanded = false; // true for the step a gentle touchdown happens
  onGround = false;
  desk: Desk | null = null; // set by the host while mouse and keys fly (desk.ts); null: the two sticks
  hollow: { hold(s: State): void } | null = null; indoors = false; barred = false; lowRoof = false; // set by the host: a cave with its walls and roof (canyon/cave.ts); he is in it: then only on foot; true for the step he flew against its gate / would have taken off in it
  land: Land | null = null; // set by the host: hills and cliffs instead of flat ground at 0
  wind: Vector3 | null = null; // set by the host: he flies beside an airliner, in air that comes from ahead (carried.ts); then only cruise
  skin: ((x: number, z: number) => number | null) | null = null; // its top side: height there
  cling = false; gripped = false; letGo = false; gripLatch = false; armLatch = false; station = false; gripT = 0; freeAt = 0; calmT = 0; // he holds on to it; true for the step he takes hold / lets go; hands not yet back in the middle; s of holding; when he may again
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
  stopV0 = 0; stopA = 0; // emergency stop under way: the speed it began at (0 = none), its push now (m/s^2)
  get stopping() { return this.stopV0 > 0; }
  autoLand = false; // coming down to land by itself
  rolling = 0; // ground: s since such a landing while it walks to a stop, 0 = not
  brakeT = 0; // s the brake has been held in cruise
  landV = 0; landA = 0; landLatch = false; slowT = 0; slowRate = 0; lastV = 0; fromFast = false;
  toSpent = false; // the press that launched is still down: it does not charge the next take-off
  launchLatch = false; // after a launch: arm throttle ignored until the sticks come back
  launchHoldT = 0; // s the arms stayed spread after a launch (vertical climb entry)
  altHold: number | null = null; // hover: altitude the launch settles at (cleared by any climb/descend input)
  running = false; // ground: stick past runStick
  runT = 0; // ground: s the stick has been held past runStick
  look = 0; // ground and hover: where the view faces (rad about +Y, like heading); the sticks are read in it, the body turns on its own to where it goes. Elsewhere = heading
  faceLook = false; // ground and hover, set by the attacks: the body turns to the view
  lastLook = 0; follow = false; runGap = 0; // follow: standing, the body is turning after the view; runGap: s the stick has been off full throw on a run
  groundLatch = false; // ground: input ignored after touchdown until the sticks come back to neutral
  vClimb = false; // cruise: steep climb held, body aligned straight up, gravity compensated; latched
  climbT = 0; // s spent climbing past vClimbDeg upright, not looping (vertical climb entry)
  looping = false; // cruise: full pull latched until the pull eases under half
  vcOut = false; // pushed out of the vertical climb: no re-entry until the path is below vClimbDeg
  vert = 0; // hover: +1 climb / -1 descent held (arms spread / pulled in): straight up or down, latched (see vertical())
  vertK = 0; // its throw 0..1: up at once, sagging slowly, so a thumb that slips for a moment does not stop it
  ask: 'stop' | 'cut' | null = null; // set by a pad button: emergency stop (in a free fall: thrust back), or thrust off; used by the next step
  stopLatch = false; // emergency stop: thumbs still up from the snap are no flight backward until they have come back
  downLatch = false; // came out of cruise: arms still pulled in from the stop or the airbrake are no descent until they have come back once
  standUp = false; // just out of cruise and still lying flat: no way back into it by a small lean (cfg.standTiltDeg)
  steerK = 0; // hover, flying forward: how much sideways steers, 0..1
  vertOff = 0; // s towards letting go of it
  inT = 0; rollOff = 0; vcT = 0; // s: arms last not pulled in; roll gesture lost; pull / push out of the vertical climb held
  launchAge = 9; // s since the last launch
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
  thumbs = false; // set by the host: flown on a touch screen (a sharper wheel, no barrel roll by hand)
  mean = 0; // both sticks' common y, smoothed
  rollArmed = false; rollThrow = 0; // barrel roll: y apart + both sticks pulled in (held); roll command, + = right
  handOn = [0, 0]; handOff = [9, 9]; // cruise: s each hand has been on its stick / away from it
  path = 0; climbOn = false; // cruise: path angle the hands have asked for (rad), and whether it stays when they let go
  wheelBank = 0; // cruise: bank from differential y alone (steering wheel), rad

  constructor() { this.reset(); }

  reset() {
    this.pos.set(0, 10, 0);
    this.vel.set(0, 0, 0);
    this.q.identity();
    this.w.set(0, 0, 0);
    this.heading = this.look = this.lastLook = 0; this.follow = this.faceLook = false;
    this.mode = 'hover'; this.stopV0 = this.stopA = this.rolling = this.slowT = 0; this.autoLand = this.fromFast = false;
    this.indoors = false; this.stun = 0; this.cling = this.gripLatch = this.armLatch = false; this.freeAt = this.calmT = 0;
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
    this.vert = this.vertK = this.vertOff = this.rollOff = this.vcT = this.climbT = this.wheelBank = this.path = 0; this.climbOn = false; this.handOn = [0, 0]; this.handOff = [9, 9];
    this.launchAge = 9; this.standUp = false;
    this.looping = this.vcLoop = this.vcOut = this.rollArmed = this.running = this.jumping = this.fallLatch = this.groundLatch = false;
    this.inv = this.bank = 0;
    this.ref.set(0, 0, 0);
  }

  up() { return Y.clone().applyQuaternion(this.q); }
}

/** One step in the air: the hands, the body, and what the flight state makes of them (`force` N, `target` attitude). */
export interface Frame {
  inp: Input; dt: number; ask: State['ask'];
  sx: number; sy: number; // both hands together: + = lean left / - = lean forward
  u: Vector3; hq: Quaternion; // head direction; the frame the sticks are read in (hover: the view)
  wasHover: boolean; boost: number; // agility for this throw
  heavy: number; // cruise: < 1 while the arms are spread to accelerate (duller roll)
  force: Vector3; target: Quaternion;
}
