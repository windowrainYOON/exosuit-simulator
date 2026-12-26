// First of the three steps in README.md: run it in the folder that is to hold the raw data.
// Downloads public New York data (Manhattan only): NYC Open Data footprints, roadbed, sidewalks; OpenStreetMap buildings (ODbL).
import fs from 'node:fs'; import zlib from 'node:zlib';
const S = 40.698, N = 40.882, W = -74.022, E = -73.905, CAP = 600e6; let total = 0;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, init) {
  for (let a = 1; ; a++) try {
    const r = await fetch(url, { headers: { 'User-Agent': 'exosuit-simulator city compiler' }, signal: AbortSignal.timeout(280000), ...init });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const t = await r.text(); total += t.length; if (total > CAP) { console.log('STOP: over 600 MB'); process.exit(2); } return JSON.parse(t);
  } catch (e) { console.log('retry', a, e.message); if (a > 4) throw e; await wait(8000 * a); }
}
const save = (n, d) => { fs.writeFileSync(n, zlib.gzipSync(JSON.stringify(d))); console.log(n, Array.isArray(d) ? d.length : d.elements.length, (fs.statSync(n).size / 1e6).toFixed(1) + ' MB', 'read', (total / 1e6).toFixed(0) + ' MB'); };
const sets = [
  ['nyc_buildings.json.gz', '5zhs-2jue', { $where: "starts_with(base_bbl,'1')" }],
  ['nyc_roadbed.json.gz', 'i36f-5ih7', { $where: `within_box(the_geom, ${N}, ${W}, ${S}, ${E})` }],
  ['nyc_sidewalk.json.gz', '52n9-sdep', { $where: `within_box(the_geom, ${N}, ${W}, ${S}, ${E})` }]];
for (const [f, id, q] of sets) {
  if (fs.existsSync(f)) continue; const rows = [];
  for (let o = 0; ; o += 10000) { const p = await get(`https://data.cityofnewyork.us/resource/${id}.json?` + new URLSearchParams({ ...q, $limit: '10000', $offset: String(o), $order: ':id' })); rows.push(...p); if (p.length < 10000) break; }
  save(f, rows);
}
if (!fs.existsSync('osm_buildings.json.gz')) {
  const hosts = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'], seen = new Map(), K = 6;
  for (let i = 0; i < K; i++) {
    const s = S + (N - S) * i / K, n = S + (N - S) * (i + 1) / K, b = `(${s},${W},${n},${E})`;
    const q = `[out:json][timeout:240];(way["building"]${b};way["building:part"]${b};relation["building"]${b};relation["building:part"]${b};);out geom tags;`;
    let d; for (const h of hosts) try { d = await get(h, { method: 'POST', body: new URLSearchParams({ data: q }) }); break; } catch (e) { console.log(h, 'failed'); }
    if (!d) throw new Error('overpass unavailable'); for (const e of d.elements) seen.set(e.type + e.id, e); console.log('osm', i + 1, '/', K, seen.size); await wait(4000);
  }
  save('osm_buildings.json.gz', { elements: [...seen.values()] });
}
console.log('DONE');
