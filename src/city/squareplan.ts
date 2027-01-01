// Times Square in numbers, without a scene: for the picture (square.ts), the traffic (traffic.ts), what one runs into (main.ts) and the mission (src/stay.ts).
/** The square: middle, half of it each way (m), and how high still counts as there. */
export const SQUARE = { x: -50, z: 1745, hx: 62, hz: 190, top: 95, /** share of the lanes' places that hold a car there, of the cars that are cabs */ cars: 0.84, cabs: 0.48 };
export const inSquare = (x: number, z: number, more = 0) => Math.abs(x - SQUARE.x) < SQUARE.hx + more && Math.abs(z - SQUARE.z) < SQUARE.hz + more;
/** The red steps: middle, front edge, how many, m each up and back. They rise to the north. */
export const STEPS3 = { x: -67.5, z: 1641, wide: 12.5, n: 12, rise: 0.42, deep: 1.25 };
export const WEDGE = { z: STEPS3.z - STEPS3.n * STEPS3.deep + 0.45 };
/** The ball over the slim tower: its mast. */
export const BALL = { x: -28.5, z: 1966, y0: 111, y1: 132 };
/** What one stands on and runs into: the steps, as boxes. */
export const squareBoxes = () => Array.from({ length: STEPS3.n }, (_, i) => ({ x: STEPS3.x, z: STEPS3.z - i * STEPS3.deep, hx: STEPS3.wide / 2, hz: STEPS3.deep / 2, h: STEPS3.rise * (i + 1) }));
