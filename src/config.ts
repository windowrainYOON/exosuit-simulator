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
  yawRateMax: 1.5, // rad/s at full differential stick

  // Hover
  handAccel: 2, // m/s^2 per hand at full stick (reaction force)
  vsMax: 5, // m/s climb/descent at full trigger
  vsGain: 3, // 1/s vertical speed loop
  minCos: 0.25, // feet thrust compensation floor (NaN guard)
  dragHover: 0.042, // 1/m, quadratic drag; ~20 m/s at 60 deg
  brakeDegPerMps: 3, // counter-tilt braking when stick released
  brakeMaxDeg: 25,

  // Hover <-> cruise
  cruiseEnterSpeed: 15, // m/s horizontal
  cruiseEnterTiltDeg: 60,
  cruiseExitSpeed: 8,

  // Cruise
  cruiseIdleAccel: 5, // m/s^2 feet thrust at neutral stick
  cruiseMaxAccel: 20, // extra at full throttle
  dragCruise: 0.0031, // 1/m; top speed ~90 m/s
  airbrake: 3, // drag multiplier at full brake
  maxBankDeg: 70,
  climbMaxDeg: 30, // flight path angle at full trigger
  climbGain: 2,

  // Landing
  hardLandSpeed: 3, // m/s vertical
  hardLandTime: 0.8, // s of frozen input
};

export const DT = 1 / 60;
