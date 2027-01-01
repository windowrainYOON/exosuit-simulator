// Loose rock and bushes: where they lie. Pure, the same every time; cells of 64 m, filled when one comes near.
import { offPad } from './cave';
import { type CanyonLand, random } from './land';

export const CELL = 64, KINDS = 4; // boulders; bushes: 0..2 green, 3 dry
export const WIDE = [0.36, 0.33, 0.34, 0.33], TALL = [0.55, 0.48, 0.42, 0.55]; // of its size: how far a boulder reaches to the side, how high
export interface Stone { x: number; y: number; z: number; size: number; kind: number; yaw: number; tilt: [number, number] }
export interface Bush { x: number; y: number; z: number; size: number; kind: number; yaw: number }
export interface Cell { stones: Stone[]; bushes: Bush[] }

export function fillCell(land: CanyonLand, ci: number, cj: number): Cell {
  const stones: Stone[] = [], bushes: Bush[] = [];
  const clear = (x: number, z: number, m: number) => { const n = land.bed?.(x, z); return (!n || n[0] > m) && offPad(x, z) > m * 0.25; };
  const at = (k: number) => { const x = (ci + random(ci, cj, k)) * CELL, z = (cj + random(ci, cj, k + 1)) * CELL, y = land.at(x, z), gx = (land.at(x + 1.5, z) - land.at(x - 1.5, z)) / 3, gz = (land.at(x, z + 1.5) - land.at(x, z - 1.5)) / 3; return { x, y, z, gx, gz, g: Math.hypot(gx, gz) }; };
  for (let i = 0; i < 60; i++) {
    const k = i * 8, r = random(ci, cj, k + 2), p = at(k); if (land.water(p.x, p.z) || p.g > 1.15 || !clear(p.x, p.z, 5.5)) continue;
    const want = p.y < 45 ? 1 : p.y > 1240 ? 0.12 : p.g < 0.16 ? 0.22 : p.g < 0.35 ? 0.5 : 0.95; if (r > want) continue;
    const s = random(ci, cj, k + 3), size = 0.45 + 1.9 * s ** 4 + (s > 0.95 ? 1.2 + 4.2 * random(ci, cj, k + 4) : 0);
    stones.push({ x: p.x, y: p.y - 0.13 * size, z: p.z, size, kind: Math.floor(random(ci, cj, k + 5) * 3.999), yaw: random(ci, cj, k + 6) * 6.283, tilt: [p.gz * 0.6, -p.gx * 0.6] });
  }
  for (let i = 0; i < 90; i++) {
    const k = 1000 + i * 8, p = at(k); if (land.water(p.x, p.z) || p.g > 0.85 || !clear(p.x, p.z, 4)) continue; const rim = p.y > 1230, r = random(ci, cj, k + 2);
    if (r > (rim ? 0.75 : p.y < 30 ? 0.5 : p.y < 300 ? 0.4 : p.g < 0.4 ? 0.8 : 0.5)) continue;
    const s = random(ci, cj, k + 3), tree = rim && s > 0.35, dry = !tree && random(ci, cj, k + 4) < 0.55;
    bushes.push({ x: p.x, y: p.y - 0.06, z: p.z, size: tree ? 3 + 3.6 * s * s : 0.75 + (dry ? 0.8 : 2.1) * s * s, kind: dry ? 3 : Math.floor(random(ci, cj, k + 5) * 2.999), yaw: random(ci, cj, k + 6) * 3.1416 });
  }
  return { stones, bushes };
}
