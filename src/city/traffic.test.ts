import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readTile } from './data';
import { lanesOf, Traffic } from './traffic';

const DIR = 'public/city/t/', tile = (tx: number, tz: number) => { const b = readFileSync(`${DIR}${tx}_${tz}.bin`); return readTile(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, (tx + 0.5) * 256, (tz + 0.5) * 256).lines; };
const have = new Set(readdirSync(DIR));

it('lanes lie where they are painted and keep off the parked cars', () => {
  for (const h of [3.6, 4.4, 5.2, 6, 8, 9.5]) for (const c of lanesOf(h)) expect(Math.abs(c) + 0.95).toBeLessThan(h - 1.15 - 0.95 + 0.35);
});
it('cars drive on real streets: they flow, do not jump, do not run into each other, stop for the suit', () => {
  const t = new Traffic(), cx = -300, cz = 900;
  for (let i = -3; i < 1; i++) for (let j = 1; j < 6; j++) if (have.has(`${i}_${j}.bin`)) t.add(i * 128 + j, tile(i, j));
  expect(t.cars.length).toBeGreaterThan(40);
  const R = 200, was = new Map<number, [number, number]>(), seen = () => t.cars.filter((c) => Math.hypot(c.x - cx, c.z - cz) < R * 0.75); let moved = 0, hits = 0, pairs = 0, jump = 0, still = 0, n = 0;
  for (let k = 0; k < 60 * 150; k++) {
    t.step(1 / 60, cx, cz, R, null);
    const s = seen(); n += s.length;
    for (const c of s) { const w = was.get(c.id); if (w) { const d = Math.hypot(c.x - w[0], c.z - w[1]); moved += d; jump = Math.max(jump, d); } if (c.v < 0.1) still++; }
    was.clear(); for (const c of s) was.set(c.id, [c.x, c.z]);
    if (k % 30 === 0 && k > 600) for (let a = 0; a < s.length; a++) for (let b = a + 1; b < s.length; b++) { const d = Math.hypot(s[a].x - s[b].x, s[a].z - s[b].z); if (d < 12) pairs++; if (d < 1.7) hits++; }
  }
  const speed = moved / (n / 60); console.log('cars seen', (n / 9000).toFixed(1), 'mean speed', speed.toFixed(1), 'standing', (still / n).toFixed(2), 'jump', jump.toFixed(2), 'hits', hits, '/', pairs);
  expect(n / 9000).toBeGreaterThan(12); expect(speed).toBeGreaterThan(2.5); expect(jump).toBeLessThan(0.8); expect(hits).toBeLessThan(pairs * 0.02 + 2);
  const c = seen().find((o) => o.v > 5 && !o.bend)!, me = { x: c.x + Math.sin(c.h) * 22, z: c.z + Math.cos(c.h) * 22 }; let near = 99;
  for (let k = 0; k < 240; k++) { t.step(1 / 60, cx, cz, R, me); near = Math.min(near, Math.hypot(c.x - me.x, c.z - me.z)); }
  expect(near).toBeGreaterThan(2.3);
  for (let i = -3; i < 1; i++) for (let j = 1; j < 6; j++) t.remove(i * 128 + j); expect(t.cars.length).toBe(0);
});
