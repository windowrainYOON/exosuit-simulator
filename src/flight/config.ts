// All tunable values. The G panel edits this object live.
export const cfg = {
  mass: 120, // kg, suit + pilot
  g: 9.81,
  comHeight: 1.439, // m, CoM (shoulders) above the feet (suit 1.80 m tall)

  // Stick -> tilt angle curve
  trim: 0.45, // inner zone boundary (fraction of stick travel)
  innerMaxDeg: 18, // log curve 0..18 deg inside trim
  outerMaxDeg: 82, // steep linear 18..82 deg outside trim
  logK: 9, // log curve bend
  backwardScale: 0.7, // backward tilt/thrust is 30% weaker

  // Attitude SAS (PD on quaternion error)
  attWn: 11, // rad/s natural frequency, critically damped
  agility: 2.6, // cruise response multiplier at full stick (ramps from the trim boundary)
  hoverWn: 6, // rad/s, hover SAS: calmer than cruise
  hoverAgility: 1.3, // hover response multiplier at full stick
  hoverAssist: 0.3, // share of counter-tilt braking kept while steering in hover
  yawRateMax: 1.8, // rad/s at full differential stick

  // Hover
  handAccel: 2, // m/s^2 per hand at full stick (reaction force)
  climbKick: 9, // m/s climb speed command the moment a climb starts, times the stick throw (push off the ground)
  downStick: 0.3, // hover: both arms pulled in at least this far start a descent (thumbs resting a little inward do not)
  downKeep: 0.12, // ...and it ends when they come back under this
  vsRamp: 7, // m/s^2: held trigger keeps raising the climb/descent speed
  vsMax: 20, // m/s climb/descent cap
  vsGain: 3, // 1/s vertical speed loop while a trigger is held
  vertGrace: 0.25, // s: a climb / descent survives a slipping thumb this long; also how long a clear other command takes to end it
  vertBrake: 1.2, // 1/s: sideways speed left over is braked this gently while climbing or descending (up to 5 m/s^2)
  vsStopGain: 5, // 1/s on release: fast stop back to hover
  minCos: 0.25, // feet thrust compensation floor (NaN guard)
  dragHover: 0.042, // 1/m, quadratic drag; ~20 m/s at 60 deg
  brakeDegPerMps: 4, // counter-tilt braking when stick released
  brakeMaxDeg: 35,
  hoverSideMaxDeg: 50, // sideways lean cap: sideways stays slower than forward
  maxDecelG: 5, // drag/airbrake deceleration cap

  // Mouse and keys (desk.ts)
  deskVsRamp: 30, // m/s^2: how fast a climb or descent by key gets to its speed
  deskTurn: 2.6, deskTurnMax: 80, deskBankMax: 81, // cruise: 1/s towards the view; deg/s; deg of bank at most
  deskPitch: 3.2, deskPitchMax: 76, deskG: 6, // the same up and down; steepest path (deg); g it may take

  // Hover <-> cruise
  cruiseEnterSpeed: 15, // m/s horizontal
  cruiseEnterTiltDeg: 60,
  cruiseExitSpeed: 8,
  brakeHoverTime: 2, brakeHoverSpeed: Infinity, // the brake held this long (s) goes over into hover, at whatever speed (m/s: or only below one). Below landHeight it lands instead
  brakeLead: 1, // it counts as the brake while the arms are pulled in at least this many times as far as up, down or apart: a loop, a roll, a turn with the thumbs swinging in is none

  standTiltDeg: 40, // out of cruise the suit stands up this far (deg from upright) before a lean can take it back in: still lying flat and fast, a hair of forward stick used to throw it straight back

  // Cruise
  brakePitchDz: 0.25, // braking: thumbs pulled inward swing up or down a little; up to this much is no dive or climb, the suit stays level and slows
  cruiseIdleAccel: 2.9, // m/s^2 feet thrust, arms released; settles ~25 m/s
  cruiseMaxAccel: 35, // extra with arms fully tucked; top ~90 m/s
  dragCruise: 0.0046, // 1/m; top speed ~90 m/s
  airbrake: 2, // drag multiplier at full brake
  // Steady hands: both hands = how fast the path tips up or down, held still = it stays there; one hand (or a gap) = how fast to turn, without climbing.
  climbRate: 58, climbExpo: 1.5, // deg/s with both hands all the way; below it the rate grows with this power of the pull
  climbFollow: 4, // 1/s: how closely the path follows the angle asked for
  climbG: 4, // g it may take for that (more with the pull itself, see pullMaxG)
  climbKeep: 10, // deg: let go both hands off, climbing or diving steeper than this: it goes on at that angle; nearer level the suit levels off
  climbSpeed: 30, // m/s: in a climb the feet carry the weight as the speed falls to this, so a held climb does not stall
  turnFull: 52, turnExpo: 1.4, // deg/s with one hand all the way down; below it the rate grows with this power of the throw
  turnMax: 75, // deg/s: no held bank turns faster, however slow the flight
  turnGapDz: 0.03, // half-gap between the hands that still means straight on
  turnGapPull: 0.25, // ...and this much more with both hands pulled far down (a hard pull is never quite even)
  pairTime: 0.2, // s after one hand lands or lifts in which the difference between the hands does not count yet
  evenX: 0.3, evenY: 0.25, // arms spread or pulled in: this share of it may be uneven sideways / up and down without turning, rolling or tipping the suit
  bankKeep: 25, // deg: a bank past this stays while both hands pull, push or spread together
  bankTrim: 15, bankBack: 260, // deg/s: rolling it back with the gap the other way round, from a hair of gap to all of it
  yawExpo: 1.8, // sideways: the turn grows with this power of the throw
  yawArc: 0.35, // share of a stick's y throw that its x may swing along without turning the path
  cruiseYawRate: 1.2, // rad/s path turn at full sideways stick (no bank)
  diagDz: 0.3, // cruise: a stick needs x and y both past this to count as diagonal (bank)
  diagArc: 0.5, // cruise: share of the y throw that sideways may reach before the stick counts as diagonal (thumbs swing in an arc)
  maxBankDeg: 75, // bank at full stick (diff-y roll can still go past)
  cruiseBankInnerDeg: 25, // bank at the trim boundary
  rollRateMax: 11.55, // rad/s continuous roll at full differential y
  throttleHeavy: 0.3, // 0..1: arms spread to accelerate make roll/bank this much duller (big rolls while speeding up)
  jinkAccel: 15, // m/s^2 sideways push toward a differential-y roll (evasive jink)
  pullInnerG: 1.5, // extra g at the trim boundary (pull = hands down)
  pullMaxG: 8, // extra g at full pull
  cornerSpeed: 30, // m/s: below this the pull g shrinks with V^2
  pushMaxG: 3, // max negative g (hands up)
  liftMaxG: 8, // total lift cap
  cruisePitchMaxDeg: 60, // wings-level pull stops at this flight path angle
  vClimbStick: 0.85, // full pull past this loops (latched until the pull eases under 0.5)
  cutStick: 0.95, // both arms snapped in past this, from neutral within brakeWindow (the marks of the emergency stop), cut the thrust (free fall); a slower pull never does
  relightStick: 0.5, // free fall: arms spread out past this relight the thrust
  fallVtArch: 55, // m/s terminal speed, belly-down arch
  fallVtDive: 90, // m/s terminal speed, head-down dive
  vClimbDeg: 60, // climbing upright past this for 1 s (not looping) = straight-up vertical climb
  vClimbOut: 0.35, // vertical climb: a pull or push past this...
  vClimbHold: 0.15, // s: ...held this long leaves it (pull = over the top, push = back to cruise)
  rollDiffMin: 0.7, // barrel roll: half the up/down gap held past this...
  rollInStick: 0.6, // ...and both sticks pulled inward past this (cruise, free fall)
  rollKeep: 0.6, // share of both marks that keeps a barrel roll going
  rollGrace: 0.15, // s: ...and how long it survives below that with both thumbs on
  rollLimitDeg: 90, // cruise: bank limit (from level, or inverted over the top) except during a barrel roll
  diffBankMaxDeg: 90, // cruise: differential y alone banks like a steering wheel, up to this at the full gap
  diffBankDz: 0.05, // ...past this half-gap
  diffBankFollow: 12, // ...following the sticks at this rate (1/s)
  touchBankFollow: 30, touchWheel: 520, touchPull: 170, touchWn: 20, // the same on a touch screen (`suit.thumbs`): follows the thumbs closely; a bank given back because the other hand is pulled in too; attitude rate
  touchFlick: 0.75, // touch: share of brakeStick / cutStick a flick must reach (the stick circle is 80 px instead of 60: the same way of the thumb)
  wheelIn: 260, wheelOut: 170, // ...but no faster than this, rolling in or back (deg/s)
  gOnset: 20, // g/s: how fast the pull g can build
  levelTurnAssist: 1, // 0..1: past 45 deg bank, spare pull lift turns instead of climbing
  aoaPerG: 2, // deg of visible nose-up per pull g (body leads the flight path)
  heroAlt: 30, // m: a steep dive that ground avoidance cannot save starts the superhero landing below this
  gcasLookahead: 0.6, // s to impact: ground avoidance decides here (save if the pull-out needs < gcasMaxG, else crash)
  gcasFloor: 3, // m: the auto pull-out bottoms out at this height
  gcasMaxG: 4, // ground avoidance saves only pull-outs under this g; at or over it the dive ends in a hard landing
  flipTime: 0.6, // s, tumble duration
  heroDropSpeed: 12, // m/s feet-first drop speed after the tumble
  climbGain: 2,
  brakeStick: 0.95, // emergency stop: both hands up past this...
  brakeFrom: 0, // ...coming from neutral or below...
  brakeWindow: 0.1, // ...within this many seconds
  // It takes a distance: the push builds up over stopOnset, is felt as at most stopMaxG (from stopFast m/s on; gentler when slower),
  // and eases off over about stopEase s at the end.
  stopMaxG: 9, stopMinG: 4, stopFast: 80, stopOnset: 0.35, stopEase: 0.75,

  // Landing
  hardLandSpeed: 3, // m/s vertical
  // Lands by itself, at whatever speed: the brake held in cruise for landAfter s, less than landHeight above the ground or a roof.
  // Reverse thrust brings it to landRun in about landTime s (never more than landMaxG), it drops at up to landDrop m/s, hits the ground
  // running and runs the rest off (rollDown m/s^2). Arms spread, or a fresh push on the sticks, calls it off.
  landAfter: 0.4, landHeight: 10, landRun: 40 / 3.6, landTime: 0.7, landMaxG: 8, landDrop: 11, rollDown: 5.5,
  crashSpeed: 8, // m/s into a building wall: slower scrapes along it, faster gets the wall brake
  wallLook: 0.8, // s: a wall this close ahead at more than crashSpeed brakes the suit to a stop in front of it
  wallBrakeG: 15, // max wall-brake deceleration in g; whatever is left at contact is a crash (stop, stun)
  walkSpeed: 1.5, // (5.4 km/h) m/s on the ground at the run threshold: the pace of the captured walk (scales with stick throw below it)
  runSpeed: 8.39, // (30.2 km/h) m/s on the ground with the stick past runStick
  runStick: 0.98, // ground: stick throw that switches walk to run (held runHold; near full throw)
  runHold: 0.3, // s past runStick before a walk becomes a run
  runGrace: 0.25, // s a run outlives the stick leaving full throw (flicking to another direction)
  steerRate: 1.5, // rad/s hover, flying forward: turn at full sideways difference of the arms
  steerDz: 0.1, // ...and the difference that still means straight on
  hoverTurnRate: 6, // rad/s the body turns in hover toward where it goes
  runUp: 10, // m/s^2: a run builds up over a few steps ...
  runDown: 14, // m/s^2: ... and brakes
  runTurn: 4.2, // rad/s the body turns at a run (turnRate standing): a curve, not a spin on the spot
  turnRate: 9, // rad/s the body turns on the ground toward where it goes
  walkStick: 0.9, // ground: up to this throw is always a walk (walkSpeed here); a run drops back to a walk under it
  lookRate: 2.5, // rad/s ground turn with the right stick
  launchStick: 0.7, // hover (in the air): both sticks pushed out past this charge a launch kick
  launchTime: 1, // s of that charge
  rocketReload: 2.5, chestReload: 4, // s after a shot until the next rocket / chest beam
  takeoffHold: 0.5, // ground: take-off button held this long = launch, by itself; a quicker tap = jump
  jumpSpeed: 4, // m/s up on a jump (~0.8 m high)
  runTakeoffSpeed: 25, // m/s along the run when a running take-off goes into cruise
  runTakeoffClimbDeg: 15, // its climb angle
  launchSpeed: 45, // m/s up at launch
  launchBrakeG: 5, // g the hands may push down to stop the launch at launchAlt
  launchAlt: 20, // m above the take-off point where the launch settles into hover
  launchCatch: 0.7, // s after a launch in which spreading the arms still counts as keeping them spread
  launchClimbHold: 1, // s: arms kept spread after a launch go straight into the vertical climb
  hardLandTime: 0.8, // s of frozen input
  groundSkid: 0.6, // speed kept when cruise grazes the ground
};

export const DT = 1 / 60;
