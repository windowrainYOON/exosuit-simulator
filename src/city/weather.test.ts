import { describe, expect, it } from 'vitest';
import { HOURS, ORDER } from './times';
import { isWeather, SKIES, under } from './weather';
describe('weather', () => {
  it('leaves a clear hour as it is', () => { for (const h of ORDER) expect(under(HOURS[h], 'clear')).toMatchObject(HOURS[h]); });
  it('rain and fog take the sun away, light the lamps earlier and shorten the view', () => {
    for (const h of ORDER) for (const w of SKIES.slice(1)) { const a = HOURS[h], b = under(a, w); expect(b.sunCol[0]).toBeLessThan(a.sunCol[0] * 0.1); expect(b.lights).toBeGreaterThanOrEqual(a.lights); expect(b.haze).toBeGreaterThanOrEqual(a.haze); expect(b.disc.size).toBe(0); expect([...b.skyCol, b.expose, b.haze].every(Number.isFinite)).toBe(true); }
  });
  it('knows its names', () => { expect(isWeather('rain')).toBe(true); expect(isWeather('toString')).toBe(false); });
});
