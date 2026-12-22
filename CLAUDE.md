# Exosuit Thrust Simulator

Browser flight-feel test bed (Vite + TypeScript + three.js), deployed to GitHub Pages by `.github/workflows/deploy.yml` on push to `main`. Tests gate the deploy. Graphics stay minimal: this is for testing flight and control feel.

## Coordinate System & Physics Conventions
- Three.js right-handed: +Y up, +Z forward (character facing), -X right, +X left.
- Stick y > 0 = pushed up. Gamepad axes are negated on read.
- Action-reaction: exhaust J and reaction F = -J are separate vectors in `physics.ts` (`JL/JR`, `FL/FR`).
- Right stick right (xR > 0): exhaust -X, reaction +X, body leans left (head to +X, `rotation.z < 0`).
- Left stick left (xL < 0): exhaust +X, reaction -X, body leans right (`rotation.z > 0`).
- Both sticks down (y < 0): exhaust -Z, reaction +Z, pitch forward (`rotation.x > 0`), accelerate forward.
- Left down + right up: yaw right (heading decreases).
- `F_x = +k_x(xL + xR)`, `F_z = -k_z(yL + yR)`, yaw rate `∝ (yL - yR)`.
- Hover uses an attitude command (PD/SAS on quaternion error), target tilt clamped to ±82°. Cruise (auto when > 15 m/s and > 60° lean, exit < 8 m/s or emergency stop) flies bank-to-turn.
- Cruise controls (body moves opposite to input): both hands down = pull (body-axis g command, up to +8g, total turn load capped at `liftMaxG` 8g; roll + pull = tight turn), up = push (to -3g); released = level flight hold; wings-level pull stops at ±60° flight path, except a full pull (≥ `vClimbStick`) that keeps going to a straight-up vertical climb (`vClimb`: body aligned up, feet carry the weight); pitch latched at entry until sticks return to neutral. Bank uses the trim curve up to 90°. Bank holds while pulling (roll, release the roll, pull = turn); all sticks neutral = roll back to level. Differential y under `rollDeadzone` (0.25) does not roll. Pull g builds at `gOnset` and eases out over the last 10° before the path limit. Past 45° bank, `levelTurnAssist` turns the spare pull lift sideways (level turn). The body pitches up `aoaPerG` per pull g (visual lead; lift unchanged). Vertical climb needs wings level (< 15° bank), is latched until a push, and its entry re-centers the sticks (held position = neutral; touch sticks re-center on the finger). Both hands snapped from neutral to ≥0.95 within 0.1 s = emergency stop to hover. Opposite x (`armThrottle`): arms spread out = accelerate, pulled in = airbrake, released = idle (~25 m/s). Arms pulled in are drawn at attention (they never cross the torso). Sum x = bank angle. Differential y (left down, right up = right) = continuous roll (`rollRateMax` 5.5 rad/s), rate grows with throw, and a sideways jink push toward the roll (`jinkAccel`); sticks back to neutral = roll back to level. Turn = roll + pull.
- Ground avoidance (`gcas`): in cruise, at `gcasLookahead` (0.6 s) to impact the pull-out g is computed (bottoming at `gcasFloor`). Under `gcasMaxG` (4 g): inputs are ignored, wings level, the suit pulls out until within 2° of level, then hands back with pitch latched level until the sticks return to neutral. At or over it (`gcasFail`): no save; the dive ends in a hard landing.
- Buildings (`Suit.obstacles`, square footprints from `main.ts`): a roof the suit comes down onto is the floor (landings work there); a wall pushes the suit out. Into a wall under `crashSpeed` (8 m/s) = scrape along it. Faster: a wall within `wallLook` s ahead brakes the suit along the wall normal (up to `wallBrakeG`) to stop just in front (`braked` once, HUD BRAKE); what is left at contact is a crash (`crashed`: stop at the wall, no bounce, stun, drop to hover).
- Superhero landing: a steep cruise dive avoidance cannot save (`gcasFail`, vy < -8, > 25° down) below `heroAlt` (30 m) starts mode `flip`: a scripted tumble to upright over `flipTime`, speed bleeds to a `heroDropSpeed` feet-first drop (`slam`, input ignored), ending in a hard landing.
- Agility: past the trim boundary the SAS frequency and yaw rate scale up to `cfg.agility` (2.6, cruise) or `cfg.hoverAgility` (1.3). Hover uses its own calmer `hoverWn` and keeps `hoverAssist` of the counter-tilt brake while steering. Roll rate is not boosted. PD is integrated implicitly so high gains stay stable.
- Attitude commands use the average of the two sticks' y (`(yL + yR) / 2`), so each thumb needs full throw for full command. Hand forces still use each stick.
- Cruise lift is projected perpendicular to velocity (no free speed). Pull g shrinks with (V / `cornerSpeed`)² at low speed. Drag and airbrake deceleration are capped at `maxDecelG`. Cruise grazing the ground skids into hover (`groundSkid`); hard landing still stops.
- Cruise arms follow the sticks (telemetry/visual only): stick down = exhaust toward the chest/ground (+Z body), stick right = exhaust -X.
- Quaternion integration only, fixed timestep `DT = 1/60`.
- Every sign rule above has a row in `src/physics.test.ts`. Change a sign only together with its test.

## Files
- `src/config.ts`: all tunables (edited live by the G panel).
- `src/physics.ts`: pure physics, three.js math only, no scene objects.
- `src/input.ts`: gamepad / keyboard / touch; last active source wins. Touch sticks read only the pull from where the thumb lands (80 ms settle re-anchor, 6 px radial dead zone).
- `src/main.ts`: render, chase camera (cruise wide-angle, dolly zoom on hard maneuvers, lead framing toward turns) / first-person (C), line-art fighter HUD (style ref: `docs/hud design ref*.jpg`), jointed limbs on springs (arms smaller than the sticks, wider in hard maneuvers; forearm and legs trail), hover camera ~1.8 m at eye level (over the right shoulder) out to 7 m at speed, hover center drag (`.look`): sideways turns the suit body directly (~630 px = full turn, at most 360° in 1.2 s); while dragging the camera steps aside so the aim point stays visible, and the hover camera offset orbits with the camera yaw, up/down tilts the view only (eases back on any input or cruise); hover camera trails the body's facing (body moves first, view follows), touch sticks re-center on hover-to-cruise entry, wingman view (low, off to the side) in steep cruise climbs, landing poses (soft: knee dip; hard: kneel with a hand planted; `Suit.softLanded` / `hardLanded`), hostiles (yellow points; aiming within ~8% of the screen height of one locks up to 4 at 100-500 m near the aim point with red boxes), radar (top right, heading-up, 1 km), audio, haptics, test tools (R P T G V C H).

## Commands
- `npm run dev` (LAN, for phones), `npm test`, `npm run build`.
