import { expect, test } from 'vitest';
import { mapOfSpot, SPOTS, sum, table } from './bench';

test('places of the measuring screen', () => {
  const ids = Object.values(SPOTS).flat().map((s) => s.id); expect(new Set(ids).size).toBe(ids.length);
  expect(mapOfSpot('cliff')).toBe('canyon'); expect(mapOfSpot('no')).toBeUndefined();
});
test('numbers', () => {
  expect(sum([3, 1, 2])).toEqual([2, 3]); expect(sum([])).toEqual([0, 0]);
  expect(table([{ name: 'a', ms: 9.04, slow: 12, fps: 59.9, calls: 130, tris: 1234567 }], 'h').split('\n')[2]).toBe('a\t9.0\t12.0\t60\t130\t123');
});
