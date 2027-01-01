// Keeps the chase cameras out of walls, roofs and the ground. View only: it moves the finished camera position, never its
// direction (so the aim stays put) and never the flight.
//
// Solids are upright prisms: the outlines the city draws (loaded tiles), else the collision boxes. The camera is held on a
// line from the suit: something in between pulls it in at once, a wall beside it pushes it off, and it eases back slowly.
import * as THREE from 'three';

export const CAM_WALL = {
  on: true,
  gap: 0.42, // m kept from a wall (the corner of the near plane is ~0.3 m off the camera)
  tight: 0.29, // m: closer than this is put right in the same frame
  line: 0.1, // m: half width of the free line from the suit to the camera
  liftFrom: 1.7, // m: pulled in closer than this it rises over the shoulder ...
  lift: 0.5, // ... by up to this much (m), if there is room
  in: 18, out: 2.6, hold: 0.18, // 1/s, 1/s, s before it lets go
  swing: 0.45, rise: 0.24, // rad: around a corner or a roof edge it swings aside this far instead of coming in
  peek: 0.12, // s the suit may be hidden while it swings
  fadeFar: 0.72, fadeNear: 0.42, // m from the body where the suit starts to fade, and is gone
  through: 1.6, // m: with a wall right behind the suit the camera stays this far back, in the wall: walls are drawn on their
  // outside only, so it looks through it. Not along a wall, and only with nothing else in the picture.
  reach: 16, // m around the suit that are looked at
};

/** An upright prism. rings: outline and holes (x, z pairs), or null for the plain box. */
export interface Solid { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; rings: Float32Array[] | null }

/** Signed distance (m) to a ring set in the plane, negative inside. */
function planar(x: number, z: number, rings: Float32Array[]) {
  let best = Infinity, inside = false;
  for (const r of rings) for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = r[j], az = r[j + 1], dx = r[i] - ax, dz = r[i + 1] - az, px = x - ax, pz = z - az, l = dx * dx + dz * dz;
    let t = l > 0 ? (px * dx + pz * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - dx * t, ez = pz - dz * t, d = ex * ex + ez * ez;
    if (d < best) best = d;
    if (r[i + 1] > z !== az > z && x < (dx * pz) / dz + ax) inside = !inside;
  }
  return inside ? -Math.sqrt(best) : Math.sqrt(best);
}

export class CameraWalls {
  /** Solids near the suit and the height of the floor; filled by the caller through `gather`. */
  readonly solids: Solid[] = [];
  floor = 0;
  /** Hills instead of a flat floor. */ ground: ((x: number, z: number) => number) | null = null;
  /** A cave: m from rock and roof, minus = in it. */ hollow: ((x: number, y: number, z: number) => number) | null = null;
  /** 0..1: how far it is pulled in; m moved aside; 1 = the suit is fully drawn. */
  pull = 0; readonly side = new THREE.Vector3(); alpha = 1;
  /** Pivot, wanted offset, target. */
  private readonly t = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly g = new THREE.Vector3();
  private readonly p = new THREE.Vector3(); private readonly n = new THREE.Vector3(); private readonly best = new THREE.Vector3(); private wait = 0; private blind = 0; private way = 0; private thru = 0;

  /** Signed distance to the nearest solid or the floor; nothing closer than `far` counts. */
  dist(x: number, y: number, z: number, far = 4): number {
    let best = Math.min(far, y - this.floor); const G = this.ground;
    if (G) { const h = y - G(x, z); best = Math.min(far, h > 12 ? h * 0.35 : h / Math.hypot(1, (G(x + 0.4, z) - G(x - 0.4, z)) / 0.8, (G(x, z + 0.4) - G(x, z - 0.4)) / 0.8)); }
    if (this.hollow) best = Math.min(best, this.hollow(x, y, z));
    for (const s of this.solids) {
      const bx = x < s.x0 ? s.x0 - x : x > s.x1 ? x - s.x1 : 0, bz = z < s.z0 ? s.z0 - z : z > s.z1 ? z - s.z1 : 0, dy = y > s.y1 ? y - s.y1 : y < s.y0 ? s.y0 - y : Math.max(s.y0 - y, y - s.y1);
      if (bx >= best || bz >= best || dy >= best) continue;
      const h = s.rings ? planar(x, z, s.rings) : bx || bz ? Math.hypot(bx, bz) : Math.max(s.x0 - x, x - s.x1, s.z0 - z, z - s.z1);
      const d = h > 0 && dy > 0 ? Math.hypot(h, dy) : Math.max(h, dy);
      if (d < best) best = d;
    }
    return best;
  }
  /** Free length (m) of the line o + dir * t up to `len`, `w` wide on each side. */
  free(o: THREE.Vector3, dir: THREE.Vector3, len: number, w: number): number {
    for (let t = 0, i = 0; i < 40; i++) {
      const d = this.dist(o.x + dir.x * t, o.y + dir.y * t, o.z + dir.z * t);
      if (d < w) return t;
      t += Math.max(d - w * 0.5, 0.02);
      if (t >= len) return len;
    }
    return len;
  }
  /** Pushes p off whatever is closer than r. */
  private push(p: THREE.Vector3, r: number) {
    const e = 0.02, g = this.g;
    for (let i = 0; i < 5; i++) {
      const d = this.dist(p.x, p.y, p.z);
      if (d >= r - 0.005) return;
      g.set(this.dist(p.x + e, p.y, p.z) - this.dist(p.x - e, p.y, p.z), this.dist(p.x, p.y + e, p.z) - this.dist(p.x, p.y - e, p.z), this.dist(p.x, p.y, p.z + e) - this.dist(p.x, p.y, p.z - e));
      const l = g.length(); if (l < 1e-6) return;
      p.addScaledVector(g, (r - d) / l);
    }
  }
  /** Is p far enough from everything, with a free line to the pivot? */
  private safe(pivot: THREE.Vector3, p: THREE.Vector3, r: number, w: number) {
    if (this.dist(p.x, p.y, p.z) < r) return false;
    const d = this.t.copy(p).sub(pivot), l = d.length(); if (l < 0.05) return true;
    return this.free(pivot, d.divideScalar(l), l, w) >= l;
  }

  private in(s: Solid, x: number, y: number, z: number) { return y > s.y0 && y < s.y1 && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && (!s.rings || planar(x, z, s.rings) < 0); }
  /** 0..1: may the camera stand in the wall behind the suit? `got` = where the line meets it. */
  private clear(pivot: THREE.Vector3, off: THREE.Vector3, got: number, D: number): number {
    if (this.hollow) return 0;
    const e = 0.02, n = this.n.copy(pivot).addScaledVector(off, got), x = n.x, y = n.y, z = n.z;
    const gx = this.dist(x + e, y, z) - this.dist(x - e, y, z), gy = this.dist(x, y + e, z) - this.dist(x, y - e, z), gz = this.dist(x, y, z + e) - this.dist(x, y, z - e), l = Math.hypot(gx, gy, gz);
    if (l < 1e-6 || Math.abs(gy) > 0.3 * l) return 0;
    const k = Math.min(1, Math.max(0, (-(gx * off.x + gy * off.y + gz * off.z) / l - 0.35) / 0.15)); if (!k) return 0;
    // From there to the suit and to the corners of the picture beside it: nothing may be entered on the way.
    const qx = pivot.x + off.x * D, qy = pivot.y + off.y * D, qz = pivot.z + off.z * D, h = Math.hypot(off.x, off.z) || 1, rx = off.z / h, rz = -off.x / h;
    if (qy < this.floor + CAM_WALL.tight) return 0;
    for (const s of this.solids) {
      if (s.x0 > Math.max(qx, pivot.x) + 2 || s.x1 < Math.min(qx, pivot.x) - 2 || s.z0 > Math.max(qz, pivot.z) + 2 || s.z1 < Math.min(qz, pivot.z) - 2) continue;
      for (let r = 0; r < 5; r++) {
        const a = r ? (r & 1 ? 1.7 : -1.7) : 0, b = r ? (r > 2 ? 0.8 : -0.9) : 0; let was = this.in(s, qx, qy, qz);
        for (let i = 1; i <= 10; i++) { const t = i / 10, now = this.in(s, qx + (pivot.x + rx * a - qx) * t, qy + (pivot.y + b - qy) * t, qz + (pivot.z + rz * a - qz) * t); if (now && !was) return 0; was = now; }
      }
    }
    return k;
  }
  /** The least turn of `off` (to the left, right or up) that sees the suit past a corner; into `best`. */
  private swing(pivot: THREE.Vector3, off: THREE.Vector3, len: number, w: number): boolean {
    const C = CAM_WALL, W = w + 0.12, n = this.n;
    const ok = (way: number, a: number) => {
      if (way === 3) { const h = Math.hypot(off.x, off.z), e = Math.atan2(off.y, h) + a, k = h > 1e-4 ? Math.cos(e) / h : 0; n.set(off.x * k, Math.sin(e), off.z * k); }
      else { const s = Math.sin(way === 1 ? a : -a), c = Math.cos(a); n.set(off.x * c + off.z * s, off.y, off.z * c - off.x * s); }
      return this.free(pivot, n, len, W) >= len && this.dist(pivot.x + n.x * len, pivot.y + n.y * len, pivot.z + n.z * len) >= C.tight;
    };
    let pick = 0, cost = Infinity;
    for (let way = 1; way <= 3; way++) {
      const max = way === 3 ? C.rise : C.swing; let a = 0;
      for (let i = 1; i <= 4; i++) if (ok(way, (max * i) / 4)) { a = (max * i) / 4; break; }
      if (!a) continue;
      let lo = a - max / 4; for (let i = 0; i < 4; i++) { const m = (lo + a) / 2; if (ok(way, m)) a = m; else lo = m; }
      const c = a / max - (way === this.way ? 0.35 : 0);
      if (c < cost) { cost = c; pick = way; ok(way, a); this.best.copy(n); }
    }
    this.way = pick;
    return pick > 0;
  }

  /** Moves `cam` (its wanted place) to a free one. pivot = the suit's shoulders; lift 0..1 = may it rise over the shoulder. */
  update(dt: number, pivot: THREE.Vector3, cam: THREE.Vector3, lift = 1): boolean {
    const C = CAM_WALL, off = this.p.copy(cam).sub(pivot), len = off.length();
    if (!C.on || len < 0.05) { this.reset(); return false; }
    off.divideScalar(len);
    // A suit that scrapes along a wall is closer to it than the usual margins: they shrink with it.
    const at = this.dist(pivot.x, pivot.y, pivot.z), w = Math.min(C.line, Math.max(at * 0.5, 0.01));
    const lost = at < 0.02; // the suit itself is in a drawn wall (its box is a little smaller): only the camera counts then
    const got = lost ? len : this.free(pivot, off, len, w); let L = got < len ? Math.max(0, got - C.gap) : len, want = 1 - L / len;
    const swung = got < len && this.dist(cam.x, cam.y, cam.z) >= C.tight && this.swing(pivot, off, len, w); // (hidden by a corner, not inside something)
    const D = Math.min(C.through, len), may = !lost && !swung && L < D - 0.01 ? this.clear(pivot, off, got, D) : 0;
    this.thru += (may - this.thru) * (1 - Math.exp(-dt * 9)); if (this.thru < 0.02 && !may) this.thru = 0;
    const through = this.thru > 0 && L < D;
    if (through) { L += (D - L) * this.thru; want = 1 - L / len; }
    if (swung) { L = len; want = 0; } else if (got >= len) this.way = 0;
    const T = this.s.copy(pivot).addScaledVector(off, L), tx = T.x, ty = T.y, tz = T.z;
    if (swung) T.copy(pivot).addScaledVector(this.best, len);
    else if (L < len && lift > 0 && L < C.liftFrom) {
      const up = this.t.set(0, 1, 0), h = (1 - this.thru) * lift * C.lift * Math.min(1, ((C.liftFrom - L) / C.liftFrom) * 1.4);
      T.y += Math.max(0, Math.min(h, this.free(T, up, h + C.gap, w) - C.gap));
    }
    if (!through) this.push(T, C.gap);
    if (!lost && !through && !this.safe(pivot, T, C.tight, w)) { // a corner: back along the line until it fits
      let l = L;
      for (let i = 0; i < 8; i++) { l *= 0.7; T.copy(pivot).addScaledVector(off, l); this.push(T, Math.min(C.gap, Math.max(at, C.tight))); if (this.safe(pivot, T, Math.min(C.tight, at), w)) break; }
      T.sub(pivot).addScaledVector(off, -L);
    } else T.set(T.x - tx, T.y - ty, T.z - tz);
    if (lost && T.lengthSq() > 9) T.set(0, 0, 0);
    // In quickly, out slowly after a moment.
    const near = want > this.pull + 1e-3 || T.lengthSq() > this.side.lengthSq() + 1e-4;
    this.wait = near ? C.hold : Math.max(0, this.wait - dt);
    const a = 1 - Math.exp(-dt * C.in), b = this.wait > 0 ? 0 : 1 - Math.exp(-dt * C.out);
    const oldPull = this.pull;
    this.pull += (want - this.pull) * (want > this.pull ? a : b);
    this.t.copy(this.side); this.side.lerp(T, near ? a : b);
    if (oldPull < 1e-4 && want === 0 && T.lengthSq() < 1e-10 && this.side.lengthSq() < 1e-6) { this.pull = 0; this.side.set(0, 0, 0); return false; }
    cam.copy(pivot).addScaledVector(off, len * (1 - this.pull)).add(this.side);
    this.blind = lost || through || this.safe(pivot, cam, 0, w) ? 0 : this.blind + dt;
    if (this.blind > C.peek || (!through || len * (1 - this.pull) > D + 0.02) && this.dist(cam.x, cam.y, cam.z) < Math.min(C.tight, Math.max(at, 0.05))) { this.pull = want; this.side.copy(T); cam.copy(pivot).addScaledVector(off, L).add(T); }
    return true;
  }
  /** How much of the suit is drawn: it fades when the camera had to come close. a, b = the ends of the body; scale = of the distances. */
  fade(dt: number, cam: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, scale = 1) {
    const C = CAM_WALL, d = this.t.copy(b).sub(a), k = Math.min(1, Math.max(0, this.s.copy(cam).sub(a).dot(d) / Math.max(d.lengthSq(), 1e-6)));
    const moved = this.pull > 0.02 || this.side.lengthSq() > 0.01, l = this.s.addScaledVector(d, -k).length();
    const to = moved ? Math.min(1, Math.max(0, (l / scale - C.fadeNear) / (C.fadeFar - C.fadeNear))) : 1;
    this.alpha += (to - this.alpha) * Math.min(1, dt * (to < this.alpha ? 25 : 8));
    if (this.alpha > 0.99) this.alpha = 1; else if (this.alpha < 0.02) this.alpha = 0;
    return this.alpha;
  }
  reset() { this.pull = this.wait = this.blind = this.way = this.thru = 0; this.side.set(0, 0, 0); this.alpha = 1; }
}
