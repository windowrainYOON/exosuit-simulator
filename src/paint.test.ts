import { readFileSync } from 'node:fs';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { describe, expect, it } from 'vitest';
import { FIRST, hexToHsv, hsvToHex, isColour, PLACE, plateData, PLATES } from './paint';

const bytes = gunzipSync(new Uint8Array(readFileSync('public/models/suit-parts.bin.gz')));
describe('the colours of the suit', () => {
  it('has a plate for every vertex of the body in the model', () => {
    const f = new Uint8Array(readFileSync('public/models/suit.glb')), g = JSON.parse(new TextDecoder().decode(f.subarray(20, 20 + new DataView(f.buffer, f.byteOffset).getUint32(12, true))));
    const m = g.materials.findIndex((x: { name: string }) => x.name === 'Suit'), p = g.meshes.flatMap((x: { primitives: unknown[] }) => x.primitives).find((x: { material: number }) => x.material === m);
    expect(bytes.length / 2).toBe(g.accessors[p.attributes.POSITION].count);
  });
  it('knows every plate and paints the ones chosen', () => {
    const seen = new Set<number>(); for (let i = 0; i < bytes.length; i += 2) seen.add(bytes[i]);
    expect(Math.max(...seen)).toBeLessThanOrEqual(PLATES.length);
    expect(PLATES.filter((p) => PLACE[p] === 2)).toEqual(['helm', 'backup', 'backlow', 'upper', 'thigh', 'thighfront']); expect(PLATES.filter((p) => PLACE[p] === 0)).toEqual(['disc']);
    const helm = PLATES.indexOf('helm') + 1, disc = PLATES.indexOf('disc') + 1;
    expect([...plateData(new Uint8Array([0, 0, helm, 40, disc, 40, 2, 30]))]).toEqual([0, 0, 0, 0, 2, 40, 1, 0, 0, 40, 0, 0, 1, 30, 0, 0]);
  });
  it('goes from a colour to the wheel and back', () => {
    for (const c of [FIRST.main, FIRST.accent, '#000000', '#ffffff', '#1f6f45', '#0033ff', '#ff00aa']) expect(hsvToHex(hexToHsv(c))).toBe(c);
    expect(isColour('#a3141c')).toBe(true); for (const c of ['red', '#fff', null, 3, '#a3141c;']) expect(isColour(c)).toBe(false);
  });
});
