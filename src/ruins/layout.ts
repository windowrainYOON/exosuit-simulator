// Where everything stands in the ruined city (scripts/ruins/layout.py) and what of it is solid. No page code.
export interface Prop { name: string; at: number; v: number; i: number; wide: boolean; k: number; r: number; solid: [x0: number, x1: number, z0: number, z1: number, h: number][] }
export interface Layout { names: string[]; things: [name: number, x: number, z: number, turn: number, seed: number, scale: number][]; rect: [x: number, z: number, size: number]; nodes: [number, number][]; edges: [number, number][] }
export type Box = { x: number; z: number; hx: number; hz: number; h: number };
/** The solid parts of all things as boxes from the ground up. A quarter turn takes +z to +x. */
export function boxes(props: Prop[], l: Layout): Box[] {
  const by = new Map(props.map((p) => [p.name, p])), out: Box[] = [];
  for (const [n, x, z, turn, , k] of l.things) for (const s of by.get(l.names[n])!.solid) {
    let [x0, x1, z0, z1] = s; for (let q = 0; q < turn; q++) [x0, x1, z0, z1] = [z0, z1, -x1, -x0];
    out.push({ x: x + ((x0 + x1) / 2) * k, z: z + ((z0 + z1) / 2) * k, hx: ((x1 - x0) / 2) * k, hz: ((z1 - z0) / 2) * k, h: s[4] * k });
  }
  return out;
}
/** Where the core of the reactor lies. */
export const CORE: [x: number, y: number, z: number] = [130, 6, 1100];
