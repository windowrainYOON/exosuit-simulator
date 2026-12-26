// What a building looks like (walls, roof, storeys), from what the map says about it.
//
// Manhattan's pieces come with facts (scripts/nyc: use, age, storeys, painted colour from OpenStreetMap and NYC Open Data).
// The other boroughs have only boxes and heights: there use and age are GUESSED here from height, size and place, always
// the same way for the same box.
// Categories, palette and colour treatment are those of Procedural New York (MIT, see THIRD_PARTY_NOTICES.md).
import { BAY, CAT, WALL } from './constants';

export interface Facts {
  cat: number; old: boolean; storeys: number;
  /** 0..4095, the same for all pieces of a building. */
  seed: number;
  /** RGB565 of the walls as mapped; 0 = not mapped. Texture layer as mapped; 255 = not mapped. */
  paint: number; layer: number;
  /** Slot of the tile that draws the piece in detail (tileSlot). */
  tile?: number;
}
export interface Source {
  /** Collision box (m): centre, half sizes, height above the ground. */
  x: number; z: number; hx: number; hz: number; h: number;
  facts?: Facts;
}

export interface Finish {
  cat: number;
  /** Wall texture layer. */
  layer: number;
  /** Linear colours. */
  wall: [number, number, number]; roof: [number, number, number];
  /** 0..4095: the shader draws rooms, blinds and lamps from it. */
  seed: number;
  storeys: number;
  /** Masonry from before the war: stone base, bands and a cornice. */
  old: boolean;
}

export function hash3(a: number, b: number, c: number) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Deterministic random numbers of a building (by where it stands and how high it is). */
export function rng(b: Source) { return dice(Math.round(b.x * 2), Math.round(b.z * 2) * 7 + Math.round(b.h * 2)); }
export function dice(p: number, q: number) { let k = 0; return () => hash3(p, q, k++); }

// New York wall finishes per category: sRGB + texture layer.
type Paint = [number, number, number, number];
const PALETTE: Paint[][] = [
  [[0.42, 0.29, 0.23, WALL.BRICK], [0.36, 0.25, 0.2, WALL.PLASTER], [0.56, 0.3, 0.23, WALL.BRICK], [0.78, 0.72, 0.6, WALL.PLASTER],
    [0.62, 0.42, 0.32, WALL.BRICK], [0.82, 0.77, 0.66, WALL.TILE], [0.48, 0.33, 0.27, WALL.BRICK]],
  [[0.56, 0.3, 0.23, WALL.BRICK], [0.68, 0.55, 0.42, WALL.BRICK], [0.4, 0.26, 0.21, WALL.BRICK], [0.8, 0.76, 0.66, WALL.CONCRETE],
    [0.82, 0.8, 0.74, WALL.BRICK], [0.6, 0.38, 0.28, WALL.BRICK], [0.74, 0.66, 0.54, WALL.TILE]],
  [[0.58, 0.32, 0.24, WALL.BRICK], [0.7, 0.6, 0.47, WALL.BRICK], [0.78, 0.73, 0.63, WALL.CONCRETE], [0.44, 0.29, 0.23, WALL.BRICK]],
  [[0.76, 0.7, 0.6, WALL.CONCRETE], [0.82, 0.78, 0.7, WALL.TILE], [0.72, 0.56, 0.43, WALL.TILE], [0.55, 0.55, 0.56, WALL.CONCRETE],
    [0.34, 0.33, 0.34, WALL.CONCRETE], [0.66, 0.6, 0.52, WALL.CONCRETE], [0.6, 0.38, 0.29, WALL.BRICK]],
  [[0.8, 0.75, 0.65, WALL.CONCRETE], [0.66, 0.62, 0.56, WALL.TILE], [0.58, 0.36, 0.28, WALL.BRICK]],
  [[0.3, 0.38, 0.43, WALL.CONCRETE], [0.42, 0.48, 0.52, WALL.CONCRETE], [0.24, 0.28, 0.32, WALL.CONCRETE], [0.5, 0.55, 0.56, WALL.CONCRETE]],
];
export const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
// Generated colours are brought part of the way to the cool grey of a city seen from the air (the engine's `aerial`).
const aerial = (c: number[]) => {
  const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], to = 0.41 + 0.24 * Math.min(1, Math.max(0, (l - 0.3) / 0.6)), k = to / Math.max(l, 0.05);
  const grey = [to * 0.93, to * 1.02, to * 1.08];
  return c.map((v, i) => v * k + (grey[i] - v * k) * 0.3);
};

/** Guess of the use of a building from its box (map frame: +z downtown along the avenues, origin Sheep Meadow). */
export function guessCategory(b: Source, r: number): number {
  const area = 4 * b.hx * b.hz;
  const midtown = b.z > 600 && b.z < 3600 && b.x > -2200 && b.x < 1500, downtown = b.z > 7000 && b.z < 9800 && Math.abs(b.x) < 1600;
  if (b.h < 35 && area > 3500) return CAT.PUBLIC;
  if (b.h < 22) return area < 320 ? (r < 0.4 ? CAT.HOUSE : r < 0.8 ? CAT.APARTMENT : CAT.MIXED) : r < 0.5 ? CAT.APARTMENT : r < 0.75 ? CAT.MIXED : CAT.COMMERCIAL;
  if (midtown || downtown) {
    if (b.h > 110) return r < 0.6 ? CAT.GLASS : CAT.COMMERCIAL;
    return r < (b.h > 60 ? 0.28 : 0.1) ? CAT.GLASS : r < 0.8 ? CAT.COMMERCIAL : CAT.APARTMENT;
  }
  if (b.h > 90) return r < 0.35 ? CAT.GLASS : CAT.APARTMENT;
  return r < 0.78 ? CAT.APARTMENT : r < 0.9 ? CAT.MIXED : CAT.COMMERCIAL;
}

// A mapped colour is a word as often as a measurement ("red" comes as pure signal red, which no wall is): kept, but no more
// saturated and no brighter than paint in daylight (the engine's `paint`).
const mapped = (v: number) => {
  const c = [(v >> 11) / 31, ((v >> 5) & 63) / 63, (v & 31) / 31], top = Math.max(...c), low = Math.min(...c), sat = top ? (top - low) / top : 0, keep = sat > 0.36 ? 0.36 / sat : 1, to = Math.min(top, sat > 0.5 ? 0.56 : 0.74);
  const out = c.map((x) => (top ? (top - (top - x) * keep) * (to / top) : x)), l = 0.3 * out[0] + 0.59 * out[1] + 0.11 * out[2];
  return out.map((x, i) => x + (l * [0.95, 1.01, 1.05][i] - x) * 0.2); // a little of the greying that generated colours get
};
export function finishOf(b: Source): Finish {
  const f = b.facts, rnd = f ? dice(f.seed, 77) : rng(b), s = Math.floor(rnd() * 4096), seed = f ? f.seed : s, pick = rnd(), tone = 0.9 + 0.2 * rnd(), g = 0.3 + 0.24 * rnd(), tar = rnd(), age = rnd();
  const cat = f ? f.cat : guessCategory(b, rnd()), old = f ? f.old : cat !== CAT.GLASS && b.h > 9 && age < (cat === CAT.COMMERCIAL ? 0.55 : 0.7);
  const all = PALETTE[cat], some = f && f.layer < 6 ? all.filter((p) => p[3] === f.layer) : all, list = some.length ? some : all, p = list[Math.floor(pick * list.length)];
  const wall = (f?.paint ? mapped(f.paint) : aerial(p.slice(0, 3))).map((c) => lin(Math.min(1, c * tone))) as [number, number, number];
  // New York roofs: silver paint, grey gravel, black tar.
  const roof = (tar < 0.25 ? [0.66, 0.67, 0.67] : tar < 0.4 ? [0.2, 0.2, 0.21] : [g * 1.02, g, g * 0.96]).map(lin) as [number, number, number];
  return { cat, layer: f && f.layer < 6 ? f.layer : p[3], wall, roof, seed, old, storeys: f ? f.storeys : Math.max(1, Math.round(b.h / (cat === CAT.COMMERCIAL || cat === CAT.GLASS ? 3.7 : 3.2))) };
}
/** Floor height (m) of the window grid. */
export const floorHeight = (h: number, storeys: number) => Math.min(6, Math.max(2.5, h / storeys));
/** Window bays along a wall of length `len`; 0 = no windows. */
export const bays = (len: number, cat: number) => (len < 1.8 ? 0 : Math.max(1, Math.round(len / BAY[cat])));
/** A few cm of difference per building, so that overlapping boxes have no coplanar faces (render only). */
export function jitter(b: Source) {
  const j = (((b.x * 12.9898 + b.z * 78.233) % 1) + 1) % 1;
  return { hx: b.hx - j * 0.1, hz: b.hz - (1 - j) * 0.1, h: b.h + j * 0.3 };
}
