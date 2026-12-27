// The drone models that are our own (the others come from libraries, see bake.mjs). Civil, unarmed machines. Metres, +z is
// forward, y = 0 is the middle of an aircraft and the road under a vehicle.
import { Vector3 as V } from 'three';
import { Builder, LAYER, st, type Section, type Style } from './build.ts';

const PAINT = st(0xffffff, { paint: 1, layer: LAYER.panel, rough: 0.42 }), WHITE = st(0xd9dad6, { layer: LAYER.panel, rough: 0.45 }), DARK = st(0x2b2e32, { layer: LAYER.metal, rough: 0.6, metal: 0.3 }),
  STEEL = st(0x74797e, { layer: LAYER.metal, rough: 0.42, metal: 0.7 }), BLACK = st(0x141517, { rough: 0.55 }), GLASS = st(0x0b1016, { layer: LAYER.glass, rough: 0.06, metal: 0.2 }),
  HAZ = st(0xf2b21a, { layer: LAYER.hazard, rough: 0.55 }), VENT = st(0x6d7278, { layer: LAYER.vent, rough: 0.6, metal: 0.4 }), BLADE = st(0x1c1e21, { rough: 0.5 }), TIP = st(0xf0c419, { rough: 0.5 }), RUBBER = st(0x18191a, { rough: 0.9 }), GREY = st(0x9a9ea2, { layer: LAYER.panel, rough: 0.5 });
const lamp = (c: number, k = 1): Style => st(c, { glow: k, rough: 0.4 });

/** Heavy lifter: two girders with six big rotors, a machine house between them, a load of girders on cables. 11.6 m. */
export function lifter(far: boolean) {
  const b = new Builder(far), X = 3.05, Z = [3.7, 0, -3.7];
  // machine house
  b.home().loft([[2.75, 0.9, 0.34, 0.3, 4], [2.35, 1.5, 0.8, 0.36, 5], [1.5, 2, 1.12, 0.45, 6], [-1.6, 2, 1.12, 0.45, 6], [-2.3, 1.6, 0.8, 0.5, 6], [-2.5, 1.2, 0.5, 0.5, 6]], far ? 8 : 16, PAINT, (i, j, n) => (i === 1 && j / n > 0.06 && j / n < 0.44 ? GLASS : j / n > 0.55 && j / n < 0.95 ? DARK : i === 2 && j / n > 0.14 && j / n < 0.36 ? WHITE : null));
  if (!far) {
    b.both((s) => { b.at(s * 1.0, 0.5, -0.9).box(0.08, 0.6, 1.1, VENT, 0.02); b.at(s * 1.012, 0.62, 0.62, 0, (s * Math.PI) / 2).decal(4, 1.3, 0.62, 0xffffff, 2); b.at(s * 0.99, 0.14, 0.5).box(0.06, 0.16, 2.4, HAZ, 0.015); });
    b.at(0, 1.05, -0.5).box(1.1, 0.16, 1.5, DARK, 0.04); b.at(0, 1.15, -0.5).can(0.42, 0.42, 0.1, 14, VENT); b.at(0.55, 1.0, 1.0).can(0.03, 0.02, 0.7, 5, STEEL); b.at(-0.5, 1.0, 1.1).box(0.34, 0.16, 0.34, WHITE, 0.04);
  }
  // cross beams and girders
  for (const z of [1.55, -1.7]) { b.home().beam([-X, 0.42, z], [X, 0.42, z], 0.3, 0.42, DARK); if (!far) b.both((s) => b.home().beam([s * 0.9, 0.0, z], [s * (X - 0.4), 0.34, z], 0.12, 0.12, STEEL, 1, 3, 6)); }
  b.both((s) => {
    b.home().beam([s * X, 0.5, -4.35], [s * X, 0.5, 4.35], 0.36, 0.3, PAINT);
    if (!far) { b.home().beam([s * X, 0.02, -3.0], [s * X, 0.02, 3.0], 0.14, 0.12, STEEL, 1, 4, 6); for (let k = 0; k < 6; k++) { const z = -2.5 + k; b.home().beam([s * X, 0.05, z], [s * X, 0.42, z + (k % 2 ? 0.5 : -0.5)], 0.09, 0.09, STEEL, 1, 3, 4); } for (const z of [4.12, -4.12]) b.at(s * X, 0.5, z).box(0.42, 0.36, 0.5, HAZ, 0.03); }
    Z.forEach((z, k) => {
      const r = 1.72, turn = (k + (s > 0 ? 0 : 1)) % 2 ? 1 : -1;
      b.at(s * X, 0.55, z).can(0.36, 0.28, 0.34, far ? 6 : 12, DARK, 0.05); if (!far) b.at(s * X, 0.85, z).can(0.2, 0.2, 0.12, 10, STEEL);
      b.at(s * X, 0.97, z).rotor(r, far ? 2 : 3, turn * 34, BLADE, TIP, 0.3, 0.17);
    });
    b.at(s * X, 0.38, 4.42).box(0.2, 0.14, 0.1, lamp(s > 0 ? 0xff2a1c : 0x22e05a), 0.02); // right side of the machine is -x
    // legs
    for (const z of [2.6, -2.7]) { b.home().beam([s * X, 0.4, z], [s * (X + 0.25), -1.25, z], 0.16, 0.12, DARK, 0.8, 4, 6); }
    if (!far) b.home().beam([s * (X + 0.25), -1.28, -3.3], [s * (X + 0.25), -1.28, 3.2], 0.16, 0.1, RUBBER, 1, 4, 6);
  });
  // winch and load
  b.at(0, -0.22, 0).box(0.9, 0.3, 1.2, DARK, 0.05); if (!far) b.at(-0.35, -0.35, 0, 0, 0, -Math.PI / 2).can(0.16, 0.16, 0.7, 10, STEEL);
  for (const z of [1.5, -1.5]) for (const s of [1, -1]) b.home().beam([0, -0.4, 0], [s * 0.55, -1.5, z], 0.045, 0.045, BLACK, 1, 2, far ? 3 : 4);
  for (const [x, y] of [[-0.42, -1.75], [0.02, -1.75], [0.46, -1.75], [-0.2, -2.08], [0.24, -2.08]]) { // I-beams
    const c = st(0xa9563a, { layer: LAYER.metal, rough: 0.75 });
    if (far) { b.at(x, y, 0).box(0.36, 0.3, 4.6, c, 0); continue; }
    b.at(x, y + 0.13, 0).box(0.34, 0.05, 4.6, c, 0); b.at(x, y - 0.13, 0).box(0.34, 0.05, 4.6, c, 0); b.at(x, y, 0).box(0.05, 0.22, 4.6, c, 0);
  }
  if (!far) for (const z of [1.5, -1.5]) b.at(0.02, -1.9, z).box(1.36, 0.78, 0.09, HAZ, 0.01);
  b.at(0, 1.2, -1.75).can(0.09, 0.07, 0.13, 8, lamp(0xff3b20, 2)); // beacon
  return b.build();
}

/** Lies under a ground drone in place of its contact shadow. */
const SHADE = st(0x08080a, { layer: LAYER.plain, rough: 1 });
/** Broadcast drone: a round white body with a studio camera hanging below (filmHead turns by itself). 4.4 m. */
export function film(far: boolean) {
  const b = new Builder(far), R = 1.42;
  b.home().loft([[1.12, 0.5, 0.2, 0.08, 2.4], [0.98, 1.0, 0.42, 0.09, 2.6], [0.55, 1.5, 0.66, 0.12, 2.8], [-0.4, 1.56, 0.68, 0.12, 2.8], [-0.95, 1.06, 0.46, 0.14, 2.6], [-1.15, 0.5, 0.2, 0.15, 2.4]], far ? 8 : 18, WHITE, (i, j, n) => { const a = j / n; return i <= 1 && a > 0.1 && a < 0.4 ? GLASS : i === 3 && a > 0.1 && a < 0.4 ? PAINT : a > 0.52 && a < 0.98 ? DARK : null; });
  for (const [x, z, t] of [[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]]) {
    const px = x * R, pz = z * 1.22;
    b.home().beam([x * 0.5, 0.16, z * 0.42], [px, 0.3, pz], 0.34, 0.2, PAINT, 0.62, 4, 8);
    b.at(px, 0.14, pz).can(0.2, 0.17, 0.3, far ? 6 : 12, DARK, 0.04);
    b.at(px, 0.47, pz).rotor(0.8, 2, t * 46, BLADE, TIP, 0.17, 0.09);
    if (!far) { // guard hoop over the outer half
      const seg = 9, p: [number, number, number][] = Array.from({ length: seg + 1 }, (_, k) => { const a = Math.atan2(z, x) + (k / seg - 0.5) * 3.5; return [px + 0.9 * Math.cos(a), 0.44, pz + 0.9 * Math.sin(a)]; });
      for (let k = 0; k < seg; k++) b.home().beam(p[k], p[k + 1], 0.05, 0.11, PAINT, 1, 5, 4);
      b.home().beam([px, 0.3, pz], p[0], 0.045, 0.045, DARK, 1, 3, 4); b.home().beam([px, 0.3, pz], p[seg], 0.045, 0.045, DARK, 1, 3, 4);
    }
    b.at(px, 0.1, pz).can(0.05, 0.05, 0.05, 6, lamp(z > 0 ? 0xffffff : x > 0 ? 0xff2a1c : 0x22e05a));
  }
  if (!far) {
    b.at(0, 0.44, -0.18, -Math.PI / 2).decal(6, 0.95, 0.95, 0xe32222); // LIVE on the roof
    b.both((s) => { b.at(s * 0.795, 0.12, 0.05, 0, (s * Math.PI) / 2).decal(6, 0.62, 0.62, 0xe32222); b.home().beam([s * 0.42, -0.12, 0.5], [s * 0.86, -1.12, 0.62], 0.08, 0.08, DARK, 0.8, 3, 6); b.home().beam([s * 0.42, -0.12, -0.5], [s * 0.86, -1.12, -0.62], 0.08, 0.08, DARK, 0.8, 3, 6); b.home().beam([s * 0.86, -1.14, -0.95], [s * 0.86, -1.14, 0.95], 0.09, 0.09, RUBBER, 1, 3, 6); });
    b.at(0.3, 0.42, -0.72).can(0.02, 0.014, 0.75, 5, STEEL); b.at(-0.3, 0.42, -0.72, 0, 0, 0.12).can(0.02, 0.014, 0.6, 5, STEEL);
    b.at(0, -0.3, 0).can(0.24, 0.24, 0.12, 12, STEEL);
  }
  b.at(0, 0.5, -0.8).can(0.07, 0.05, 0.1, 8, lamp(0xff2418, 2));
  return b.build();
}
/** The studio camera with its yoke; origin = the gimbal point under the body, looks along +z. */
export function filmHead(far: boolean) {
  const b = new Builder(far), LENS = st(0x05070c, { layer: LAYER.glass, rough: 0.03, metal: 0.3 });
  b.at(0, -0.1, 0).box(0.98, 0.1, 0.24, DARK, 0.03); b.both((s) => b.at(s * 0.46, -0.36, 0).box(0.08, 0.5, 0.22, DARK, 0.02));
  b.at(0, -0.46, -0.12).box(0.64, 0.52, 0.92, st(0x35383d, { layer: LAYER.panel, rough: 0.5 }), 0.05); // body
  if (far) { b.at(0, -0.46, 0.55, Math.PI / 2).can(0.24, 0.27, 0.35, 8, BLACK); return b.build(); }
  b.at(0, -0.12, -0.2).box(0.12, 0.12, 0.6, BLACK, 0.03); b.at(0.2, -0.12, 0.1).box(0.05, 0.14, 0.05, BLACK, 0.01); // carrying handle
  b.at(0, -0.42, -0.66).box(0.5, 0.42, 0.18, st(0x222428, { layer: LAYER.vent, rough: 0.7 }), 0.03); // battery
  b.at(0, -0.46, 0.33, Math.PI / 2).lathe([[0, 0], [0.25, 0], [0.25, 0.16], [0.225, 0.18], [0.225, 0.26], [0.265, 0.28], [0.265, 0.44], [0.235, 0.46], [0.2, 0.4], [0, 0.36]], 20, (i) => (i >= 8 ? LENS : i === 3 || i === 7 ? st(0xb8bcc0, { rough: 0.3, metal: 0.8 }) : BLACK)); // lens: short, wide, glass front
  // square sun hood around the glass
  for (const [x, y, w, h] of [[0, -0.12, 0.76, 0.04], [0, -0.8, 0.76, 0.04], [-0.36, -0.46, 0.04, 0.68], [0.36, -0.46, 0.04, 0.68]]) b.at(x, y, 0.86).box(w, h, 0.26, BLACK, 0.008);
  b.at(0.323, -0.4, -0.1, 0, Math.PI / 2).decal(6, 0.4, 0.4, 0xffffff); b.at(-0.35, -0.42, -0.25).box(0.06, 0.26, 0.38, GLASS, 0.01); // monitor
  b.at(0.2, -0.17, 0.3).box(0.1, 0.08, 0.08, lamp(0xff1a10, 2), 0.02); // REC
  return b.build();
}

/** Winged courier: a stubby cargo plane with a high wing, two ducted fans on it and an H tail. 8.8 m span. */
export function courier(far: boolean) {
  const b = new Builder(far), n = far ? 8 : 18;
  const F: Section[] = [[3.05, 0.2, 0.18, -0.16, 2.2], [2.86, 0.62, 0.56, -0.12, 2.3], [2.35, 1.14, 1.08, -0.02, 2.6], [1.7, 1.4, 1.42, 0.08, 3], [0.7, 1.46, 1.54, 0.1, 3.4], [-0.9, 1.46, 1.52, 0.1, 3.4], [-1.9, 1.1, 1.06, 0.26, 3], [-3.1, 0.42, 0.44, 0.5, 2.6], [-3.5, 0.2, 0.26, 0.54, 2.4]];
  b.home().loft(F, n, WHITE, (i, j, m) => { const a = j / m; return i === 2 && a > 0.1 && a < 0.4 ? GLASS : i === 1 && a > 0.16 && a < 0.34 ? GLASS : a > 0.55 && a < 0.95 ? PAINT : i >= 5 ? PAINT : null; });
  // wing: airfoil sections along x
  const wing = (s: 1 | -1, x0: number, x1: number, c0: number, c1: number, y0: number, y1: number, z0: number, z1: number, style: Style, t = 0.13) => {
    const prof = far ? [[1, 0], [0.55, 1], [-0.0, 0.1], [0.55, -0.6]] : [[1, 0], [0.86, 0.62], [0.6, 1], [0.25, 0.62], [0, 0.06], [0.25, -0.3], [0.62, -0.62], [0.88, -0.45]];
    const P = (x: number, c: number, y: number, z: number) => prof.map(([u, v]) => [s * x, y + v * c * t * 0.6, z + (u - 0.6) * c]), A = P(x0, c0, y0, z0), B = P(x1, c1, y1, z1), q: number[] = [], N = prof.length;
    const f = (a: number[], d: number[], c: number[]) => (s > 0 ? q.push(...a, ...c, ...d) : q.push(...a, ...d, ...c));
    for (let k = 0; k < N; k++) { const m = (k + 1) % N; f(A[k], B[k], A[m]); f(A[m], B[k], B[m]); }
    for (let k = 1; k + 1 < N; k++) f(B[0], B[k + 1], B[k]);
    b.home().add(q, style);
  };
  b.both((s) => {
    wing(s, 0, 2.35, 1.42, 1.3, 0.9, 0.98, 0.5, 0.45, PAINT); wing(s, 2.35, 4.1, 1.3, 0.86, 0.98, 1.06, 0.45, 0.3, WHITE); wing(s, 4.1, 4.4, 0.86, 0.5, 1.06, 1.5, 0.3, 0.02, PAINT);
    // ducted fan
    const D = 0.92, at = () => b.at(s * 2.35, 0.86, 0.95, Math.PI / 2);
    at().lathe(far ? [[D - 0.1, -0.35], [D + 0.05, -0.05], [D + 0.05, 0.3], [D - 0.06, 0.42]] : [[D - 0.09, -0.4], [D + 0.02, -0.28], [D + 0.1, 0.05], [D + 0.1, 0.3], [D + 0.03, 0.42], [D - 0.06, 0.4], [D - 0.1, 0.2], [D - 0.1, -0.1]], far ? 10 : 26, (i) => (i === 3 || i === 4 ? PAINT : i >= 5 ? DARK : WHITE), true);
    at().lathe([[0.02, -0.75], [0.16, -0.5], [0.24, -0.1], [0.22, 0.2], [0, 0.42]], far ? 5 : 12, DARK);
    at(); b.m.multiply(b.m.clone().identity().makeTranslation(0, 0.12, 0)); b.rotor(D - 0.12, far ? 3 : 5, s * 52, BLADE, TIP, 0.26, 0.2);
    if (!far) for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.4; b.at(s * 2.35, 0.86, 0.95).beam([0.18 * Math.cos(a), 0.18 * Math.sin(a), -0.18], [(D - 0.08) * Math.cos(a), (D - 0.08) * Math.sin(a), -0.18], 0.04, 0.2, STEEL, 1, 3, 4); }
    b.at(s * 4.42, 1.52, 0.0).box(0.08, 0.08, 0.22, lamp(s > 0 ? 0xff2a1c : 0x22e05a), 0.02);
    // tail
    wing(s, 0, 1.55, 0.86, 0.72, 0.66, 0.66, -3.15, -3.15, PAINT, 0.12);
    b.home().loft([[-3.75, 0.05, 0.75, 0.9, 5, s * 1.55], [-3.3, 0.1, 1.15, 0.86, 5, s * 1.55], [-2.75, 0.07, 0.7, 0.72, 5, s * 1.55]], far ? 4 : 8, WHITE);
    if (far) return;
    b.at(s * 1.605, 0.92, -3.3, 0, (s * Math.PI) / 2).decal(1, 0.5, 0.5, 0x202225);
    b.at(s * 0.735, 0.3, -0.25, 0, (s * Math.PI) / 2).decal(7, 1.7, 1.2, 0x202225); // PARCEL
    b.at(s * 0.735, 0.1, 1.05).box(0.04, 0.9, 0.8, GREY, 0.02); b.at(s * 0.76, 0.12, 1.36).box(0.03, 0.05, 0.12, BLACK, 0.01); // door
    b.home().beam([s * 0.62, -0.5, -0.3], [s * 0.95, -0.98, -0.3], 0.14, 0.1, DARK, 0.8, 3, 6); b.at(s * 1.02 - 0.06, -1.05, -0.3, 0, 0, -Math.PI / 2).can(0.2, 0.2, 0.13, 12, RUBBER, 0.03);
  });
  if (!far) { b.at(0, -0.72, 1.9).box(0.12, 0.4, 0.14, DARK, 0.03); b.at(-0.05, -1.02, 1.9, 0, 0, -Math.PI / 2).can(0.17, 0.17, 0.11, 12, RUBBER, 0.03); b.at(0, 0.92, -1.0).box(0.5, 0.1, 0.8, DARK, 0.03); b.at(0, -0.17, 3.03).can(0.03, 0.02, 0.02, 5, STEEL); }
  b.at(0, 0.82, -3.45).can(0.06, 0.05, 0.1, 8, lamp(0xff3b20, 2)); b.at(0, -0.28, 2.98).box(0.2, 0.09, 0.06, lamp(0xffffff), 0.02);
  return b.build();
}

/** Wheel. Parts that turn about x are wheels: their angle follows the way driven (rad per metre), not the time. */
const tyre = (b: Builder, x: number, z: number, r: number, w: number) => {
  const s = Math.sign(x), n = b.far ? 7 : 14; b.spin = { at: new V(x, r, z), axis: new V(1, 0, 0), rate: 1 / r }; // rad per metre driven
  b.at(x - (s * w) / 2, r, z, 0, 0, (-s * Math.PI) / 2);
  if (b.far) b.can(r, r, w, n, RUBBER); else b.lathe([[0, 0], [r * 0.94, 0], [r, w * 0.15], [r, w * 0.85], [r * 0.93, w], [r * 0.62, w], [r * 0.56, w * 0.8], [r * 0.2, w * 0.8], [r * 0.16, w * 0.95], [0, w * 0.95]], n, (i) => (i < 5 ? RUBBER : i === 5 ? STEEL : i === 6 ? PAINT : DARK));
  b.spin = null;
};

/** Driverless parcel van: a rounded one-box body on six wheels, sensor band instead of a cab, roller shutter. 5.2 m. */
export function pod(far: boolean) {
  const b = new Builder(far), n = far ? 8 : 20;
  b.home().loft([[2.58, 1.5, 0.9, 1.06, 5], [2.42, 1.86, 1.5, 1.24, 5], [1.95, 2.04, 1.96, 1.44, 5.5], [1.2, 2.1, 2.1, 1.51, 6], [-2.3, 2.1, 2.1, 1.51, 6], [-2.52, 1.98, 1.98, 1.51, 6], [-2.6, 1.8, 1.8, 1.5, 6]], n, WHITE, (i, j, m) => { const a = j / m; return (i === 1 || i === 2) && a > 0.04 && a < 0.46 ? (i === 1 ? GLASS : PAINT) : i === 3 && (a > 0.95 || a < 0.02 || (a > 0.47 && a < 0.55)) ? PAINT : a > 0.6 && a < 0.9 ? DARK : i === 3 && a > 0.55 && a < 0.6 ? PAINT : null; });
  b.at(0, 0.5, 0).box(1.9, 0.3, 5.0, DARK, 0.05); b.at(0, 0.05, 0).box(1.75, 0.02, 4.5, SHADE);
  b.both((s) => {
    for (const z of [1.75, -0.95, -1.85]) { tyre(b, s * 0.98, z, 0.42, 0.28); if (!far) b.at(s * 1.03, 0.9, z).box(0.12, 0.1, 1.0, BLACK, 0.04); }
    b.at(s * 0.68, 0.98, 2.56).box(0.42, 0.12, 0.08, lamp(0xffffff), 0.02); b.at(s * 0.78, 1.0, -2.6).box(0.2, 0.3, 0.06, lamp(0xff2418), 0.02);
    if (far) return;
    b.at(s * 1.06, 1.62, -0.55, 0, (s * Math.PI) / 2).decal(7, 2.4, 1.7, 0x202225); b.at(s * 1.06, 2.28, -1.75, 0, (s * Math.PI) / 2).decal(15, 0.6, 0.42, 0xffffff);
    b.at(s * 0.98, 2.2, 2.0).box(0.2, 0.24, 0.24, BLACK, 0.05); // side sensor
  });
  b.at(0, 0.42, 2.58).box(1.86, 0.24, 0.16, HAZ, 0.03); b.at(0, 0.42, -2.62).box(1.86, 0.24, 0.12, HAZ, 0.03);
  b.at(0, 1.62, -2.6).box(1.5, 1.5, 0.06, st(0xb9bdc0, { layer: LAYER.ribs, turn: true, rough: 0.5, metal: 0.3 }), 0.01); // shutter
  b.at(0, 2.62, 1.5).box(0.66, 0.16, 0.5, DARK, 0.05); if (!far) { b.at(0, 2.68, 1.5).can(0.17, 0.17, 0.2, 14, GLASS, 0.03); b.at(0, 2.58, -0.9).box(1.2, 0.1, 1.6, VENT, 0.03); b.at(0, 1.02, 2.63).box(0.7, 0.1, 0.05, BLACK, 0.01); }
  b.at(0.5, 2.6, -2.0).can(0.09, 0.08, 0.14, 8, lamp(0xffa010, 2)); b.at(-0.5, 2.6, -2.0).can(0.09, 0.08, 0.14, 8, lamp(0xffa010, 2));
  return b.build();
}
/** Driverless hauler: a low six-wheel platform with a sensor arch in front and two small containers. 5.8 m. */
export function hauler(far: boolean) {
  const b = new Builder(far);
  b.at(0, 0.05, 0).box(1.8, 0.02, 4.9, SHADE); b.at(0, 0.72, 0).box(2.0, 0.3, 5.7, DARK, 0.06); b.at(0, 0.92, -0.45).box(2.1, 0.12, 4.7, STEEL, 0.03);
  b.home().loft([[2.98, 1.5, 0.42, 0.74, 5], [2.86, 1.96, 0.66, 0.82, 5], [2.3, 2.1, 0.92, 0.94, 5], [1.95, 2.1, 0.92, 0.94, 5]], far ? 8 : 16, PAINT, (i, j, m) => (i === 1 && j / m > 0.06 && j / m < 0.44 ? GLASS : j / m > 0.6 && j / m < 0.9 ? DARK : null));
  b.both((s) => {
    for (const z of [1.95, -1.1, -2.1]) { tyre(b, s * 0.98, z, 0.46, 0.32); if (!far) b.at(s * 1.0, 1.0, z).box(0.36, 0.06, 1.04, BLACK, 0.02); }
    b.home().beam([s * 0.92, 1.3, 2.15], [s * 0.8, 2.5, 1.95], 0.16, 0.12, PAINT, 0.9, 4, 6);
    b.at(s * 0.72, 0.92, 2.93).box(0.36, 0.11, 0.08, lamp(0xffffff), 0.02); b.at(s * 0.8, 0.8, -2.86).box(0.24, 0.14, 0.06, lamp(0xff2418), 0.02);
    if (!far) { b.at(s * 1.0, 0.72, 0.4).box(0.06, 0.2, 2.0, HAZ, 0.01); b.at(s * 1.0, 0.7, -0.05).box(0.12, 0.26, 0.7, VENT, 0.02); }
  });
  b.at(0, 2.52, 1.95).box(1.76, 0.18, 0.26, PAINT, 0.05); if (!far) b.at(0, 2.6, 1.95).can(0.16, 0.16, 0.2, 14, GLASS, 0.03); b.at(0.62, 2.6, 1.95).can(0.08, 0.07, 0.13, 8, lamp(0xffa010, 2));
  const crate = (z: number, d: number, h: number, c: Style) => {
    b.at(0, 0.98 + h / 2, z).box(1.96, h, d, c, 0.02); if (far) return;
    b.both((s) => { for (const e of [1, -1]) b.at(s * 0.95, 0.98 + h / 2, z + e * (d / 2 - 0.04)).box(0.13, h + 0.05, 0.13, STEEL, 0.01); b.at(s * 0.95, 0.98 + h, z).box(0.13, 0.1, d, STEEL, 0.01); b.at(s * 0.95, 1.02, z).box(0.13, 0.1, d, STEEL, 0.01); });
  };
  crate(0.72, 1.95, 1.35, st(0xffffff, { paint: 1, layer: LAYER.ribs, rough: 0.6 })); crate(-1.62, 2.2, 1.7, st(0x3f6f86, { layer: LAYER.ribs, rough: 0.6 }));
  if (!far) b.both((s) => { b.at(s * 0.992, 1.7, 0.72, 0, (s * Math.PI) / 2).decal(2, 1.5, 0.75, 0xffffff, 2); b.at(s * 0.992, 1.95, -1.62, 0, (s * Math.PI) / 2).decal(0, 0.8, 0.8, 0xffffff); });
  return b.build();
}
