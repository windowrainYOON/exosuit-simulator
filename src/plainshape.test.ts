import * as THREE from 'three';
import { expect, test } from 'vitest';
import { plain, plainShadow } from './plainshape';

test('a fine ball becomes a plain one of the same size', () => {
  const g = new THREE.SphereGeometry(1, 64, 32), p = g.getAttribute('position').array, few = plain(p, g.index!.array, 0.25); expect(few.length).toBeGreaterThan(300); expect(few.length).toBeLessThan(g.index!.count / 2);
  let top = -1; for (const i of few) top = Math.max(top, p[i * 3 + 1]); expect(top).toBeGreaterThan(0.9);
});
test('only the shadow is drawn from it', () => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16)), n = m.geometry.index!.count, t = plainShadow(m, 0.3), at = () => [m.geometry.drawRange.start, m.geometry.drawRange.count]; expect(t).toBeGreaterThan(10); expect(at()).toEqual([0, n]);
  (m.onBeforeShadow as () => void)(); expect(at()).toEqual([n, t * 3]); (m.onAfterShadow as () => void)(); expect(at()).toEqual([0, n]);
});
