// A place marked by hand on the map (user, 2027-01-01): one at a time, shown in the flight until he is there or takes it away.
export type Ping = { x: number; y: number; z: number };
type P = { x: number; y: number; z: number };
type Box = { x: number; z: number; hx: number; hz: number; h: number };
/** Height of what one sees from above at (x, z): the highest roof there, else `floor`. */
export const topAt = (x: number, z: number, solids: Box[], floor: number) => solids.reduce((y, b) => (Math.abs(x - b.x) <= b.hx && Math.abs(z - b.z) <= b.hz ? Math.max(y, b.h) : y), floor);
/** Is he there? `near` m sideways; flying far above it does not count. */
export const arrived = (p: Ping, at: P, near: number) => Math.hypot(at.x - p.x, at.z - p.z) < near && Math.abs(at.y - p.y) < near * 2;
/** Gone for good once he has been there; a ping right beside him stays until he has left and come back, or takes it away. */
export class Pings {
  at: Ping | null = null; private away = false;
  constructor(private near: number) {}
  set(p: Ping | null) { this.at = p; this.away = false; }
  /** True once, when he gets there. */
  update(s: P) { if (!this.at) return false; if (!arrived(this.at, s, this.near)) { this.away = true; return false; } if (!this.away) return false; this.set(null); return true; }
}
