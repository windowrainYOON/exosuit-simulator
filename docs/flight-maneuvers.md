# Flight maneuvers and control algorithm

The hands below are touch and pad. Mouse and keyboard fly by the view (`src/pckeys.ts`); keys per manoeuvre: `docs/maneuvers.md`.

How each maneuver works, which input triggers it, and which code and tunables drive it.
Physics: `src/physics.ts` (`Suit.step`, fixed `DT = 1/60`). Tunables: `src/config.ts` (G panel edits them live).
Every sign rule has a test in `src/physics.test.ts`.

## 1. Conventions

- Three.js frame: +Y up, +Z forward, -X right, +X left.
- Stick y > 0 = pushed up. Touch sticks read only the pull from where the thumb lands. Each axis is clamped on its own, so y is the net vertical pull.
- Action-reaction: the hand exhaust `J` and the reaction `F = -J` are separate vectors (`JL/JR`, `FL/FR`).
- Attitude: quaternions only, PD (SAS) on the quaternion error, integrated implicitly.
- Derived inputs:
  - `sx = xL + xR`, `sy = yL + yR`. Attitude commands use the average y `(yL + yR) / 2`.
  - `armThrottle(xL, xR)`: opposite x. Arms spread out = +, pulled in = -.
  - `diff = (yL - yR) / 2`: the up/down gap (barrel roll).
- Stick curve `shape()`: log curve 0-18° inside `trim` (0.45), steep linear 18-82° outside it.

## 2. Modes

| Mode | Meaning | Enter | Leave |
|---|---|---|---|
| `hover` | attitude-commanded hover | start, slow cruise, landing | cruise entry, free fall, landing |
| `cruise` | bank-to-turn flight | hover > 15 m/s horizontal and > 60° forward lean, sticks down; held launch | near 60 km/h with the brake held, < 8 m/s, emergency stop, thrust cut |
| `fall` | thrust off | arms snapped in from neutral past `cutStick` (0.95) within `brakeWindow` (0.1 s), in cruise or in hover above 5 m | arms spread past `relightStick` (0.5) |
| `flip` | superhero landing tumble | steep unsavable dive under `heroAlt` (30 m) | hard landing |
| `ground` | walking | hover settled on the ground | launch, walked off a roof |

## 3. Hover

| Input | Result |
|---|---|
| Both sticks down / up | Lean forward / back (back 30% weaker), move |
| Stick right (sum x) | Reaction pushes left: body leans left (cap `hoverSideMaxDeg` 50°) |
| Left down + right up | Yaw right (`yawRateMax`) |
| Arms spread out (opposite x) | Climb, straight up on the hand jets, speed keeps building (`vsRamp`) to `vsMax`; starts with a kick (`climbKick` × throw) |
| Arms pulled in | Descend, straight down; snapped to the stop above 5 m: thrust off (free fall) |
| Released | Fast stop (`vsStopGain`), auto-level, counter-tilt brake |
| In the air: arms spread past `launchStick` (0.7) for `launchTime` (1 s), ring fills | Launch kick: `launchSpeed` 45 m/s up, brakes to `launchAlt` 20 m above; kept spread `launchClimbHold` 1 s = vertical climb |

- **Straight up and down** (arms apart / together): begins when that is at least 1.2 × any other command on the sticks. Then lean, slide and turn from uneven thumbs are ignored, the heading holds, and an existing slide is braked calmly (`vertBrake`). It ends when both thumbs lift, or when another command is clearly larger for `vertGrace` 0.25 s. The palms push straight down with 35-70% of the force, the feet do the rest; going down the palms ease to 22%.
- The launch charge starts at `launchStick` and survives dips to 70% of it. Once launched, the arms only have to stay apart; on touch, spreading them within `launchCatch` 0.7 s of a take-off counts as kept.
- Feet thrust `T = mg / max(cos θ, minCos)` holds altitude in a lean.
- Response: calmer `hoverWn` 6. Past the trim boundary it scales up to `hoverAgility` 1.3.

## 4. Cruise

Body moves opposite to the input.

### Pitch (both sticks together)
- Down = pull: a body-axis g command up to +`pullMaxG` 8 g. Total load is capped at `liftMaxG` 8 g. Up = push, to -3 g.
- Released: holds level flight.
- A partial pull stops at ±`cruisePitchMaxDeg` 60°. The pull g eases out over the last 10°.
- G builds at `gOnset`. It shrinks with (V / `cornerSpeed`)² at low speed.
- Lift is perpendicular to velocity, so it adds no speed.

### Turning
- **Sideways alone** (both sticks or one stick, no y): no roll. The reaction turns the path flat (`cruiseYawRate` 1.2 rad/s). Stick right = left turn.
- **Diagonal stick** (x and y both past `diagDz` 0.3, and x past `diagArc` 0.5 × y, so a thumb that swings a little while pulling down stays a pull): weight shift, banks by that stick's x (right = bank left, trim curve to `maxBankDeg` 75°).
- **Roll + pull = turn.** Bank with opposite hands, then let go of the raised hand only and keep the lowered one down: the suit stays banked and pulls round. Lowering both hands lets go of the wheel bank (about 34° of turn). The bank holds while pulling. Past 45° bank, `levelTurnAssist` turns the spare lift sideways (level turn).
- All sticks neutral: rolls back to level.

### Barrel roll
- Wheel first: `diff` alone banks like a steering wheel. The bank follows `diff` in proportion (full gap = `diffBankMaxDeg` 90°, dead zone `diffBankDz` 0.05, following at `diffBankFollow` 12/s), rocks with the sticks and returns to center with them. It never becomes a barrel roll.
- Barrel roll: hold `diff` past `rollDiffMin` (0.7), then pull both sticks inward past `rollInStick` (0.6). Held = continuous roll, at half to full `rollRateMax` (11.55 rad/s, about 0.54 s per turn) as the inward pull goes to full. While it is held, the inward pull is no airbrake and no thrust cut. The roll angle it leaves holds while pulling.
- Outside a barrel roll the bank (wheel + diagonal + held roll) stops at `rollLimitDeg` (90°) from level, or from inverted over the top, so a pull always lifts the nose. A barrel roll's leftover angle past 90° is cut back to 90° when it ends.
- Direction (user choice, reversed): left up + right down = roll right.
- Jink: a sideways push toward the roll (`jinkAccel`).
- The camera horizon holds during the roll.

### Throttle (opposite x)
- Arms spread out = accelerate (`cruiseMaxAccel`). Released = idle (~25 m/s). Pulled in = airbrake, all the way in too. Snapped in (`cutStick` within `brakeWindow`) = free fall.
- While accelerating the stick is heavier: bank and roll rate scale by 1 - `throttleHeavy` × throttle.

### Loop and vertical climb
- **Loop**: a full pull (≥ `vClimbStick` 0.85), wings level, latches until the pull eases under 0.5. There is no path limit. Over the top the carried reference flips, so the suit flies inverted.
- **Vertical climb entry**: climbing upright past `vClimbDeg` 60° for 1 s, not looping. The body aligns straight up and the feet carry the weight, so the speed holds hands-off.
- **On entry**: the sticks re-center. The held position becomes neutral and follows the thumbs slowly, so a loosening grip does nothing.
- **After entry**:
  - Pull (past `vClimbOut` 0.35, more with the arms spread, for `vClimbHold` 0.15 s) = loop over the top until released.
  - Push (same size) = back to cruise. There is no re-entry until the path drops under `vClimbDeg`.
  - Arms in = slow brake. Arms out = accelerate.

### Safety
- **Emergency stop**: both hands snapped from neutral to ≥ 0.95 within 0.1 s. The suit goes to hover. It needs a distance: the push builds up over `stopOnset` (0.35 s) and is felt as at most `stopMaxG` (9 g) from `stopFast` (80 m/s) up, gentler from slower speeds. About 15 m from 110 km/h, 60 m from 315 km/h, 270 m from 740 km/h, 510 m from 1,000 km/h. Height is kept. A wall ahead is still the wall brake's business.
- **Braking into hover**: hold the brake (arms pulled in) for 0.4 s (`brakeHoverTime`) and the suit goes over into hover when it is down near 60 km/h (`brakeHoverSpeed`, 64 to 72 km/h depending on how far the arms are pulled in), then stops there and keeps its height. Below 10 m it lands instead.
- **Landing by itself**: in cruise at any speed, below 10 m (`landHeight`, over the ground or a roof, not over water), hold the brake (arms pulled in) for 0.4 s (`landAfter`). Reverse thrust takes the speed to 40 km/h (`landRun`) in about 0.7 s (`landTime`, at most `landMaxG` 8 g), the suit drops at up to 11 m/s (`landDrop`), hits the ground running and runs it off (`rollDown`): about 1.3 s to the ground, 2 s and 11 m on foot. Arms spread, or a fresh push of the sticks after they were let go, calls it off. Pushing a stick or the take-off button ends the run-out.
- **Variety**: every manoeuvre has three ways or more (`src/variety.ts`), drawn at random, never the same twice running, the attacks included (three or four per weapon, others in cruise); some only at speed, the side follows a turn. Looks only, the flight is the same. The superhero landing: left knee down, left fist on the ground, right knee up, or its mirror image.
- **Ground avoidance (`gcas`)**: at 0.6 s to impact, the pull-out g is computed.
  - Under `gcasMaxG` 4 g: auto pull-out to level, then the pitch is held level until the sticks are neutral.
  - At or over it: the dive ends in a hard landing. Under 30 m it becomes the superhero landing.
- **Walls**: a wall within `wallLook` brakes the suit to a stop in front of it. What is left at contact is a crash (stun, then hover).

## 5. Free fall
- Gravity and body drag only. Terminal speed: 55 m/s in the arch, 90 m/s in the head-down dive (arms pulled in).
- Diagonal bank and the barrel roll (y apart + both pulled in) work as in cruise; no wheel bank in free fall.
- Arms spread past `relightStick` relight the thrust: cruise at 8 m/s or more, else hover.
- Near the ground the superhero tumble starts. It starts higher when the fall is faster. It always ends in a hard landing.

## 6. Ground
- Left stick picks the direction as seen on screen; the body turns there and always walks or runs forward (stick back = turns round and comes toward the camera). The view stays; the right stick turns it. Speed up to `walkSpeed` (5.4 km/h) at 90% throw; up to 90% is always a walk. Held past `runStick` (0.98) for `runHold` (0.3 s) it runs (`runSpeed`, 30.2 km/h); under 90% it walks again.
- Right stick x turns. Right stick y tilts the view.
- Take-off button (`TAKE OFF`, bottom right, shown only on the ground; keyboard Space; pad A / Cross). Hold it: the HUD ring fills over `takeoffHold` (0.5 s), and the suit crouches when standing. Full = launch by itself, no letting go needed; while running, straight into cruise along the run (`runTakeoffSpeed` 25 m/s, 15° up; pitch and wheel bank latched until the sticks return) (otherwise: `launchSpeed`, brakes to `launchAlt`; arms kept spread = vertical climb, as before). A quicker tap = jump (`jumpSpeed` 4 m/s, about 0.8 m; no hard landing). Walking and running go on while it is held. The sticks no longer launch on the ground.
- Walking off a roof switches to hover.

## 7. Camera (by state)

| State | Camera |
|---|---|
| Hover | ~1.8 m behind at eye level, out to 7 m at speed; the suit sits at the left third of the screen |
| Cruise | 7 m behind, wide angle, dolly zoom on hard maneuvers, horizon follows half the bank (held in a barrel roll) |
| Climb > 70°, loop, vertical climb | one wingman spot ~3 m to the side and 1 m above, looking at the suit |
| Free fall | above and behind, looking down |
| Attack / sniper | over the shoulder / body cam |

## 8. Tuning quick list
- Barrel roll feel: `rollDiffMin`, `rollInStick`, `rollRateMax`. Wheel bank: `diffBankMaxDeg`, `diffBankDz`, `diffBankFollow`.
- Turn feel: `cruiseYawRate`, `diagDz`, `maxBankDeg`, `pullMaxG`, `levelTurnAssist`.
- Speed: `cruiseIdleAccel`, `cruiseMaxAccel`, `dragCruise`.
- Vertical: `vClimbDeg`, `vClimbStick`, `launchStick`, `launchTime`. Ground take-off: `takeoffHold`, `jumpSpeed`.
- Steady hands: `vertGrace`, `vertBrake`, `cutHold`, `rollKeep`, `rollGrace`, `vClimbOut`, `vClimbHold`, `diagArc`.

## 9. Learning it
Every maneuver above is a mission of the flight training (목록 in the G panel or while paused): `src/missions.ts`.
