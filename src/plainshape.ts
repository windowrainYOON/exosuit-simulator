// A plainer shape of a model for its own shadow: corners closer together than `cell` become one, what has no surface left falls away. The corners themselves stay
// (with their bones), only which ones make a triangle changes, so it moves with the model. Made at the start, so a new model needs nothing.
import * as THREE from 'three';

/** Triangles between the corners that stand for all others near them. */
export function plain(pos: ArrayLike<number>, index: ArrayLike<number>, cell: number): number[] {
  const of = new Map<string, number>(), rep = new Int32Array(pos.length / 3), out: number[] = [], seen = new Set<string>();
  for (let i = 0; i < rep.length; i++) { const k = `${Math.round(pos[i * 3] / cell)},${Math.round(pos[i * 3 + 1] / cell)},${Math.round(pos[i * 3 + 2] / cell)}`; let r = of.get(k); if (r === undefined) of.set(k, (r = i)); rep[i] = r; }
  for (let i = 0; i < index.length; i += 3) { const a = rep[index[i]], b = rep[index[i + 1]], c = rep[index[i + 2]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((p, q) => p - q).join(); if (seen.has(k)) continue; seen.add(k); out.push(a, b, c); }
  return out;
}
/** The shadow of `m` is drawn from the plainer shape, which lies behind the full one in the same index. `cell` in the model's own measure. */
export function plainShadow(m: THREE.Mesh, cell: number) {
  const g = m.geometry, ix = g.index, p = g.getAttribute('position'); if (!ix || g.groups.length || g.drawRange.count !== Infinity) return 0;
  const pos = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { pos[i * 3] = p.getX(i); pos[i * 3 + 1] = p.getY(i); pos[i * 3 + 2] = p.getZ(i); }
  const few = plain(pos, ix.array, cell), n = ix.count, all = p.count > 65535 ? new Uint32Array(n + few.length) : new Uint16Array(n + few.length); if (!few.length) return 0; all.set(ix.array); all.set(few, n);
  g.setIndex(new THREE.BufferAttribute(all, 1)); g.setDrawRange(0, n); m.onBeforeShadow = () => g.setDrawRange(n, few.length); m.onAfterShadow = () => g.setDrawRange(0, n); return few.length / 3;
}
/** The triangles of the full shape alone: behind them in the index lie the ones of the shadow, which join what is apart. */
export const fullFaces = (g: THREE.BufferGeometry) => { const a = g.index!.array, n = g.drawRange.count; return Number.isFinite(n) ? a.subarray(g.drawRange.start, g.drawRange.start + n) : a; };
