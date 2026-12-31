// Where everything stands in the ruined city (scripts/ruins/layout.py) and what of it is solid. No page code.
export interface Prop { name: string; at: number; v: number; i: number; wide: boolean; k: number; r: number; solid: [x0: number, x1: number, z0: number, z1: number, h: number, bottom?: number][] }
export interface Layout { names: string[]; things: [name: number, x: number, z: number, turn: number, seed: number, scale: number, y: number][]; rect: [x: number, z: number, size: number]; nodes: [number, number][]; edges: [number, number][]; core: [number, number, number]; origin: [number, number] }
/** The abandoned cars (scripts/ruins/wrecks.py): shapes from full to far. */
export interface Wreck { name: string; size: [number, number, number, number, number]; lod: { at: number; v: number; i: number; k: number }[] }
/** Which of the eight kinds a car with this seed is: the first four and the pickup often, one under its cover seldom. */
const KINDS = [0, 1, 2, 3, 0, 4, 1, 6, 3, 5, 2, 7, 0, 4, 6, 1];
export const wreck = (seed: number) => KINDS[((seed * 7 + (seed >> 4)) | 0) & 15];
/** Their roofs, m. */
const ROOF = [1.4, 1.25, 1.2, 1.2, 1.63, 2.2, 1.5, 1.3];
export type Box = { x: number; z: number; hx: number; hz: number; h: number; /** its bottom, if one can get under it */ y0?: number };
/** The solid parts of all things as boxes from the ground up (h = m above the river, as everything here). A quarter turn takes +z to +x. */
export function boxes(props: Prop[], l: Layout): Box[] {
  const by = new Map(props.map((p) => [p.name, p])), out: Box[] = [];
  for (const [n, x, z, turn, seed, k, y] of l.things) for (const s of by.get(l.names[n])!.solid) {
    let [x0, x1, z0, z1] = s; for (let q = 0; q < turn; q++) [x0, x1, z0, z1] = [z0, z1, -x1, -x0];
    out.push({ x: x + ((x0 + x1) / 2) * k, z: z + ((z0 + z1) / 2) * k, hx: ((x1 - x0) / 2) * k, hz: ((z1 - z0) / 2) * k, h: y + (l.names[n] === 'car' ? ROOF[wreck(seed)] : s[4]) * k, ...(s[5] === undefined ? {} : { y0: y + s[5] * k }) });
  }
  return out;
}
