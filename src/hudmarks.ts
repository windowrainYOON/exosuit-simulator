// Where the flight path marker (FPV) stands on the HUD, seen from the boresight (the nose, fixed at the HUD centre).
import type { Vector3 } from 'three';

/** Angle from the nose to the way the suit really moves, in the pilot's own axes: deg right, deg up. Null when it hardly moves. */
export function flightPath(nose: Vector3, up: Vector3, vel: Vector3, min = 1.5): { x: number; y: number } | null {
  if (vel.length() < min) return null;
  const r = nose.clone().cross(up).dot(vel), u = up.dot(vel), f = nose.dot(vel), side = Math.hypot(r, u);
  if (side < 1e-6) return { x: f < 0 ? 180 : 0, y: 0 };
  const a = Math.atan2(side, f) * 180 / Math.PI; return { x: (r / side) * a, y: (u / side) * a };
}
/** Kept inside the box ±w, ±h (px) on its way out from the centre; `held` = it really is further out. */
export function pin(x: number, y: number, w: number, h: number) { const k = Math.max(Math.abs(x) / w, Math.abs(y) / h, 1); return { x: x / k, y: y / k, held: k > 1 }; }
