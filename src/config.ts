// All tunable values. The G panel edits this object live.
export const cfg = {
  mass: 120, // kg, suit + pilot
  g: 9.81,
  comHeight: 1.4, // m, CoM (shoulders) above the feet

  // Stick -> tilt angle curve
  trim: 0.45, // inner zone boundary (fraction of stick travel)
  innerMaxDeg: 18, // log curve 0..18 deg inside trim
  outerMaxDeg: 82, // steep linear 18..82 deg outside trim
  logK: 9, // log curve bend
  backwardScale: 0.7, // backward tilt/thrust is 30% weaker

  // Attitude SAS (PD on quaternion error)
  attWn: 6, // rad/s natural frequency, critically damped
  agility: 1.8, // response multiplier at full stick (ramps from the trim boundary)
  yawRateMax: 1.5, // rad/s at full differential stick

  // Hover
  handAccel: 2, // m/s^2 per hand at full stick (reaction force)
  vsRamp: 4, // m/s^2: held trigger keeps raising the climb/descent speed
  vsMax: 20, // m/s climb/descent cap
  vsGain: 3, // 1/s vertical speed loop while a trigger is held
  vsStopGain: 5, // 1/s on release: fast stop back to hover
  minCos: 0.25, // feet thrust compensation floor (NaN guard)
  dragHover: 0.042, // 1/m, quadratic drag; ~20 m/s at 60 deg
  brakeDegPerMps: 3, // counter-tilt braking when stick released
  brakeMaxDeg: 25,

  // Hover <-> cruise
  cruiseEnterSpeed: 15, // m/s horizontal
  cruiseEnterTiltDeg: 60,
  cruiseExitSpeed: 8,

  // Cruise
  cruiseIdleAccel: 2, // m/s^2 feet thrust, arms released; settles ~25 m/s
  cruiseMaxAccel: 23, // extra with arms fully tucked; top ~90 m/s
  dragCruise: 0.0031, // 1/m; top speed ~90 m/s
  airbrake: 3, // drag multiplier at full brake
  maxBankDeg: 70,
  cruisePitchInnerDeg: 15, // flight path angle at the trim boundary
  cruisePitchMaxDeg: 60, // flight path angle at full stick
  climbGain: 2,
  brakeStick: 0.85, // emergency stop: hands-up input above this...
  brakeFrom: 0.3, // ...coming from below this...
  brakeWindow: 0.15, // ...within this many seconds

  // Landing
  hardLandSpeed: 3, // m/s vertical
  hardLandTime: 0.8, // s of frozen input
};

export const DT = 1 / 60;
