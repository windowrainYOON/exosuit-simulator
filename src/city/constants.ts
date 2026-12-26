// Indices shared by the mesher (worker) and the shaders.
// Ported from Procedural New York (aiaal03) / Procedural Tokyo (Yong Su), MIT: see THIRD_PARTY_NOTICES.md.

/** Surface kinds within the building mesh. */
export const KIND = { WALL: 0, FLAT_ROOF: 1, SOLID: 2 };
/** Facade categories. */
export const CAT = { HOUSE: 0, APARTMENT: 1, MIXED: 2, COMMERCIAL: 3, PUBLIC: 4, GLASS: 5 };
/** Texture layers (scripts/city/textures.py): walls 0-5, ground 6-9. */
export const WALL = { TILE: 0, CONCRETE: 1, PLASTER: 2, BRICK: 3, SIDING: 4, ROOF: 5 };
/** Metres per texture repeat and how strongly the texture's own light and dark shows, per layer. */
export const LAYER_SCALE = [1.5, 3.2, 2.6, 1.1, 1.6, 2.6, 5.0, 3.2, 3.0, 4.0];
export const LAYER_DETAIL = [0.8, 0.75, 0.3, 0.8, 0.6, 0.4, 0.8, 0.7, 0.8, 0.6];
/** Window bay width (m) per category; a whole number of bays is fitted to each wall. */
export const BAY = [3.4, 3.3, 3.2, 3.0, 3.4, 1.5];
/** Streaming tile (m). A building belongs to the tile its centre is in. */
export const TILE = 256;
/** Tiles -64..63 each way: the size of the texture that says which tiles are drawn in detail. */
export const TILE_SPAN = 128;
/** Towards the sun (world, unit): late afternoon, low in the west-north-west of the street grid. */
export const SUN: [number, number, number] = (() => {
  const el = (14 * Math.PI) / 180, az = [-0.93, -0.37], l = Math.hypot(az[0], az[1]);
  return [(az[0] / l) * Math.cos(el), Math.sin(el), (az[1] / l) * Math.cos(el)];
})();
/** Where a tile is in that texture. */
export const tileSlot = (tx: number, tz: number) => (tz + TILE_SPAN / 2) * TILE_SPAN + tx + TILE_SPAN / 2;
/** What a street triangle is (RoadMesh.way.x); above 0: paint, and half the width of the carriageway. */
export const STREET = { ASPHALT: -1, WALK: -2, KERB: -3 };
