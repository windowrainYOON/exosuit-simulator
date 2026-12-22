# Build public/maps/manhattan.bin from OpenStreetMap (ODbL, credit "© OpenStreetMap contributors").
# Fetch: curl -o manhattan.json --data-urlencode 'data=[out:json][timeout:500][maxsize:1073741824];way["building"](40.700,-74.020,40.882,-73.906);out tags geom;' https://overpass.kumi.systems/api/interpreter
# Run:   python3 scripts/osm2bin.py manhattan.json public/maps/manhattan.bin
# Each building way becomes its bounding box in a frame turned to the street grid.
# OSM building ways -> axis-aligned boxes in a frame turned to the Manhattan street grid.
# Output Int16 LE, 5 per building, 0.5 m units: cx, cz, hx, hz, h.
import json, math, struct, sys, re
src, dst = sys.argv[1], sys.argv[2]
lat0, lon0 = 40.7716, -73.9750  # Sheep Meadow, Central Park (start point)
ang = math.radians(29.0)  # avenues run ~29 deg east of north
s, c = math.sin(ang), math.cos(ang)
kx, ky = 111320 * math.cos(math.radians(lat0)), 110540
def to_local(lat, lon):
    e, n = (lon - lon0) * kx, (lat - lat0) * ky
    # +Z = downtown along the avenues, +X = left of that (three.js: +X left when facing +Z)
    return e * c - n * s, -(e * s + n * c)
def num(v):
    m = re.match(r'\s*([0-9.]+)', v or '')
    return float(m.group(1)) if m else None
data = json.load(open(src))
out, skipped = [], 0
for el in data['elements']:
    g = el.get('geometry')
    if not g or len(g) < 3: continue
    t = el.get('tags', {})
    pts = [to_local(p['lat'], p['lon']) for p in g]
    xs, zs = [p[0] for p in pts], [p[1] for p in pts]
    hx, hz = (max(xs) - min(xs)) / 2, (max(zs) - min(zs)) / 2
    if hx < 1.5 or hz < 1.5: skipped += 1; continue
    h = num(t.get('height'))
    if h is None:
        lv = num(t.get('building:levels'))
        h = lv * 3.5 + 1 if lv else 10
    h = max(3, min(h, 600))
    cx, cz = (max(xs) + min(xs)) / 2, (max(zs) + min(zs)) / 2
    q = [round(v * 2) for v in (cx, cz, hx, hz, h)]
    if any(abs(v) > 32767 for v in q): skipped += 1; continue
    out.append(q)
with open(dst, 'wb') as f:
    for q in out: f.write(struct.pack('<5h', *q))
print(len(out), 'buildings,', skipped, 'skipped,', len(out) * 10, 'bytes')
