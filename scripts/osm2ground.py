# Build public/maps/manhattan-ground.png (land / park / water / roads) and manhattan-roads.bin (road graph for ground targets)
# from OpenStreetMap (ODbL, credit "© OpenStreetMap contributors"). Same frame as osm2bin.py.
# Fetch (Overpass, out body geom): roads = highway ways, coast = natural=coastline in (40.60,-74.20,41.00,-73.70) so it runs past the texture, water = natural=water + leisure=park.
# Needs manhattan.bin (osm2bin.py) in the output folder: regions without buildings are water.
# Run: uv run --with numpy --with pillow --with scipy scripts/osm2ground.py roads.json coast.json water.json public/maps
import json, math, struct, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

roads_f, coast_f, water_f, out = sys.argv[1:5]
bld_f = f'{out}/manhattan.bin'
lat0, lon0, ang = 40.7716, -73.9750, math.radians(29.0)
s, c = math.sin(ang), math.cos(ang)
kx, ky = 111320 * math.cos(math.radians(lat0)), 110540
def local(lat, lon):
    e, n = (lon - lon0) * kx, (lat - lat0) * ky
    return e * c - n * s, -(e * s + n * c)
X0, X1, Z0, Z1 = -5000, 5000, -15000, 11000  # covers Manhattan and the rivers
W, H = 2048, 4096
RX, RZ = (X1 - X0) / W, (Z1 - Z0) / H  # ~4.9 m / 6.3 m per pixel
def px(lat, lon):
    x, z = local(lat, lon)
    return ((x - X0) / RX, (z - Z0) / RZ)
ways = lambda f: [e for e in json.load(open(f))['elements'] if e['type'] == 'way' and e.get('geometry')]

# Land / water: coastline lines are barriers; the regions holding river points are water.
bar = Image.new('L', (W, H), 0)
d = ImageDraw.Draw(bar)
for w in ways(coast_f):
    d.line([px(p['lat'], p['lon']) for p in w['geometry']], fill=1, width=3)
lab, n = ndimage.label(np.array(bar) == 0)
# A region is water when it holds (almost) no buildings (piers aside): count building centres per region.
bld = np.zeros(n + 1)
q = np.fromfile(bld_f, '<i2').reshape(-1, 5)
cols = ((q[:, 0] / 2 - X0) / RX).astype(int); rows = ((q[:, 1] / 2 - Z0) / RZ).astype(int)
ok = (cols >= 0) & (cols < W) & (rows >= 0) & (rows < H)
np.add.at(bld, lab[rows[ok], cols[ok]], 1)
size = np.bincount(lab.ravel(), minlength=n + 1)
water = (bld / np.maximum(size, 1) < 2e-3)[lab] & (lab > 0)
water |= np.array(bar) == 1  # the shore line itself
LAND, PARK, WATER, ROAD = (108, 112, 104), (88, 112, 78), (52, 84, 110), (58, 60, 64)
img = Image.new('RGB', (W, H), LAND)
d = ImageDraw.Draw(img)
for w in ways(water_f):
    g = w['geometry']
    if len(g) < 3 or g[0] != g[-1]: continue
    t = w.get('tags', {})
    d.polygon([px(p['lat'], p['lon']) for p in g], fill=WATER if t.get('natural') == 'water' else PARK)
a = np.array(img)
a[water] = WATER
img = Image.fromarray(a)
d = ImageDraw.Draw(img)
width = {'motorway': 24, 'trunk': 22, 'primary': 20, 'secondary': 18, 'tertiary': 15}
graph_nodes, edges = {}, []
for w in ways(roads_f):
    t = w.get('tags', {})
    hw = t['highway'].replace('_link', '')
    pts = [px(p['lat'], p['lon']) for p in w['geometry']]
    d.line(pts, fill=ROAD, width=max(2, round(width.get(hw, 11) / RX)), joint='curve')
    if t.get('tunnel') or t.get('bridge') or hw == 'motorway' or t['highway'].endswith('_link'): continue
    for nid, p in zip(w['nodes'], w['geometry']):
        graph_nodes[nid] = local(p['lat'], p['lon'])
    edges += [(a_, b_) for a_, b_ in zip(w['nodes'], w['nodes'][1:])]
img.save(f'{out}/manhattan-ground.png', optimize=True)
# Road graph: Uint32 node count, Int16 x / z per node (0.5 m), Uint32 node pairs per edge.
ids = {nid: i for i, nid in enumerate(graph_nodes)}
with open(f'{out}/manhattan-roads.bin', 'wb') as f:
    f.write(struct.pack('<I', len(ids)))
    for x, z in graph_nodes.values(): f.write(struct.pack('<2h', round(x * 2), round(z * 2)))
    for a_, b_ in edges: f.write(struct.pack('<2I', ids[a_], ids[b_]))
print(W, H, RX, RZ, len(ids), 'nodes', len(edges), 'edges')
