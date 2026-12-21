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
- Hover uses an attitude command (PD/SAS on quaternion error), target tilt clamped to ±82°. Cruise (auto when > 15 m/s and > 60° lean, exit < 8 m/s or flare) flies bank-to-turn.
- Quaternion integration only, fixed timestep `DT = 1/60`.
- Every sign rule above has a row in `src/physics.test.ts`. Change a sign only together with its test.

## Files
- `src/config.ts`: all tunables (edited live by the G panel).
- `src/physics.ts`: pure physics, three.js math only, no scene objects.
- `src/input.ts`: gamepad / keyboard / touch; last active source wins.
- `src/main.ts`: render, chase camera, HUD, audio, haptics, test tools (R P T G V H).

## Commands
- `npm run dev` (LAN, for phones), `npm test`, `npm run build`.
