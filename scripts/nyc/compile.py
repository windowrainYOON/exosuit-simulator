# Second step (after read.mjs): packs Manhattan for the simulator.
#   public/city/nyc.bin        every building piece's facts and collision boxes (all of the map; read before the first frame)
#   public/city/t/<x>_<z>.bin  one per 256 m tile, fetched on the way: exact outlines, roadbed, sidewalks, street lines
# All files are gzip. Run: python3 compile.py <work folder> <repo folder>     (needs numpy, shapely, gcc: see README.md)
import gzip, hashlib, os, struct, subprocess, sys, zlib
from collections import defaultdict
from common import *
from shapely.geometry import box as sbox, LineString
work, repo = sys.argv[1:3]
here = os.path.dirname(os.path.abspath(__file__))
subprocess.check_call(['gcc', '-O3', '-shared', '-fPIC', '-o', f'{work}/fit.so', f'{here}/fit.c'])
fit = fitter(f'{work}/fit.so')
P = load(work)
rnd = lambda s, k: int.from_bytes(hashlib.md5(f'{s}:{k}'.encode()).digest()[:4], 'little') / 2 ** 32

# ---- which pieces are on the island: near a footprint of the city's own Manhattan file (they carry the year)
C = 32
cell = lambda x, z: (int(x // C), int(z // C))
isl = set()
for p in P:
    c = p['g'].representative_point(); p['c'] = (c.x, c.y)
    if p['year']:
        i, j = cell(c.x, c.y); isl.update((i + a, j + b) for a in (-1, 0, 1) for b in (-1, 0, 1))
on_island = lambda x, z: cell(x, z) in isl
P = [p for p in P if p['year'] or on_island(*p['c'])]
old = np.fromfile(f'{repo}/public/maps/manhattan.bin', '<i2').reshape(-1, 5)
keep = np.array([not on_island(b[0] / 2, b[1] / 2) for b in old])
print(len(P), 'pieces on the island;', keep.sum(), 'boxes kept for the rest,', (~keep).sum(), 'replaced')

# a plain footprint under the detailed parts of another record of the same building would hide its setbacks
_part = [p for p in P if p['part']]; _t = STRtree([p['g'] for p in _part]); _drop = set()
for k, p in enumerate(P):
    if p['part'] or p['height'] < 60: continue
    near = [_part[i] for i in _t.query(p['g'], 'intersects') if _part[i]['group'] != p['group'] and _part[i]['height'] + _part[i]['minHeight'] > 30]
    if near and shapely.union_all([o['g'] for o in near]).intersection(p['g']).area > .7 * p['g'].area and max(o['height'] + o['minHeight'] for o in near) > .8 * p['height']: _drop.add(k)
print(len(_drop), 'plain footprints dropped for the parts drawn in their place'); P = [p for k, p in enumerate(P) if k not in _drop]

# ---- facts
HOUSE, APT, MIXED, COMM, PUBLIC, GLASS = range(6)
def guess(x, z, h, area, r):
    mid, down = 600 < z < 3600 and -2200 < x < 1500, 7000 < z < 9800 and abs(x) < 1600
    if h < 35 and area > 3500: return PUBLIC
    if h < 22: return (HOUSE if r < .4 else APT if r < .8 else MIXED) if area < 320 else APT if r < .5 else MIXED if r < .75 else COMM
    if mid or down: return COMM if r < .75 else APT
    return APT if r < .8 else MIXED if r < .9 else COMM
G = defaultdict(list)
for p in P: G[p['group']].append(p)
LAYER = {1: 0, 2: 1, 3: 2, 4: 3, 5: 4}  # the reader's materials -> texture layers
ROOF = {'pyramidal': 1, 'dome': 2, 'onion': 2, 'cone': 1, 'gabled': 3, 'hipped': 4, 'half-hipped': 4, 'side_hipped': 4, 'mansard': 4, 'skillion': 5, 'round': 3, 'double_saltbox': 3}
stats = defaultdict(float)
for gid, L in G.items():
    big = max(L, key=lambda p: p['g'].area); H = max(p['height'] + p['minHeight'] for p in L); area = sum(p['g'].area for p in L)
    r, q = rnd(gid, 1), rnd(gid, 2); year = max(p['year'] for p in L) if any(p['year'] for p in L) else 0
    u, zone = big['usage'], (600 < big['c'][1] < 3600 or 7000 < big['c'][1] < 9800)
    if u == 411: cat = HOUSE if H < 20 else APT
    elif u == 412: cat = APT
    elif u in (413, 414): cat = MIXED
    elif 401 <= u <= 404: cat = COMM
    elif 421 <= u <= 454: cat = PUBLIC if u not in (422, 441) else COMM
    else: cat = guess(*big['c'], H, area, r)
    if cat == APT and H < 19 and area < 260 and (year or 1900) < 1925 and q < .5: cat = HOUSE
    if H > 40 and year >= 1958 and (cat == COMM and q < (.85 if year >= 1985 else .6) or cat == APT and year >= 2000 and q < .55): cat = GLASS
    L.sort(key=lambda p: (p['height'] + p['minHeight'], -p['g'].area))
    for k, p in enumerate(L):
        mat = (p['hint'] >> 24) & 15; p['cat'] = GLASS if mat == 6 else cat
        p['old'] = p['cat'] != GLASS and (year < 1942 if year else rnd(gid, 3) < .7)
        p['top'] = p['height'] + p['minHeight']; p['min'] = p['minHeight'] if p['minHeight'] > 1 else 0
        p['seed'] = int(rnd(gid, 4) * 4096)
        p['storeys'] = min(255, max(1, p['storeys'] or round(p['top'] / (3.7 if p['cat'] in (COMM, GLASS) else 3.2))))
        if p['storeys'] and p['top'] / p['storeys'] > 6.5: p['storeys'] = max(1, round(p['top'] / 3.6))
        rgb = p['hint'] & 0xffffff
        p['paint'] = (((rgb >> 19) & 31) << 11 | ((rgb >> 10) & 63) << 5 | (rgb >> 3) & 31) or 1 if p['hint'] >> 31 else 0
        p['layer'] = LAYER.get(mat, 255)
        if H > 120 and not p['paint'] and mat == 0 and p['cat'] != GLASS: p['layer'] = 1 # towers are stone or concrete, not brick
        p['roofc'] = ROOF.get(p['roof'], 0); p['rh'] = min(p['roofH'] or (min(4, .45 * math.sqrt(p['g'].area)) if p['roofc'] in (3, 4, 5) else min(p['height'], .9 * math.sqrt(p['g'].area))), p['height']) if p['roofc'] else 0
        if p['roofc'] and p['rh'] < .4: p['roofc'] = 0; p['rh'] = 0
        # pieces of one building often share walls: the higher ones are drawn a few cm further in
        p['inset'] = min(k, 12) * .03 if len(L) > 1 else 0
        # a piece the map leaves hanging in the air reaches the ground, as its collision box does
        if p['min'] > 2.5:
            under = [o['g'] for o in L if o is not p and o['minHeight'] < p['min'] and o['height'] + o['minHeight'] >= p['min'] - 1.5]
            cov = shapely.union_all(under).intersection(p['g']).area / p['g'].area if under else 0
            if cov < .75: p['min'] = 0; stats['hanging'] += 1

# ---- collision boxes, 0.5 m grid
q5 = lambda v: round(v * 2)
def boxes(p):
    out = []
    steps = [(p['g'], p['top'])]
    if p['roofc'] in (1, 2) and p['rh'] > 3:  # a spire or dome: three steps
        c, e = p['g'].centroid, p['top'] - p['rh']
        k = (1, .66, .33) if p['roofc'] == 1 else (1, .85, .55); t = (.33, .66, 1) if p['roofc'] == 1 else (.5, .8, 1)
        steps = [(shapely.affinity.scale(p['g'], s, s, origin=c), e + p['rh'] * f) for s, f in zip(k, t)]
    elif p['roofc']: steps = [(p['g'], p['top'] - p['rh'] * .5)]
    for g, h in steps:
        for x0, z0, x1, z1 in fit(g):
            a, b, c, d = q5(x0), q5(z0), q5(x1), q5(z1)
            if c - a < 2: c = a + 2
            if d - b < 2: d = b + 2
            out.append((a, b, c - a, d - b, max(1, round(h * 10))))
    return out
import shapely.affinity
for p in P: p['box'] = boxes(p)
none = [p for p in P if not p['box']]; print(len(none), 'pieces without a box left out, areas', sorted(round(p['g'].area, 1) for p in none)[-8:])
P = [p for p in P if p['box']] # nothing is drawn that cannot be touched
nb = sum(len(p['box']) for p in P); print(nb, 'boxes for', len(P), 'pieces')

# ---- the far file: pieces in tile order, a struct of arrays
P.sort(key=lambda p: (int(p['c'][0] // TILE), int(p['c'][1] // TILE), p['group']))
rest = old[keep]
def u8(v): return np.array(v, np.uint8).tobytes()
def i16(v): return np.array(v, '<i2').tobytes()
def u16(v): return np.array(v, '<u2').tobytes()
B = [b for p in P for b in p['box']]
code = [p['cat'] | (8 if p['old'] else 0) for p in P]
body = b''.join([struct.pack('<4sIII', b'NYC1', len(P), len(B), len(rest)),
    u16([p['seed'] for p in P]), u16([p['paint'] for p in P]), i16([b[0] for b in B]), i16([b[1] for b in B]), u16([b[2] for b in B]), u16([b[3] for b in B]), u16([b[4] for b in B]),
    np.ascontiguousarray(rest.T).astype('<i2').tobytes(),
    u8(code), u8([p['storeys'] for p in P]), u8([p['layer'] for p in P]), u8([len(p['box']) for p in P])])
os.makedirs(f'{repo}/public/city/t', exist_ok=True)
for f in os.listdir(f'{repo}/public/city/t'): os.remove(f'{repo}/public/city/t/{f}')
gz = lambda b: gzip.compress(b, 9, mtime=0)
open(f'{repo}/public/city/nyc.bin', 'wb').write(gz(body)); print('nyc.bin', len(body), os.path.getsize(f'{repo}/public/city/nyc.bin'))

# ---- how far the drawn outline and the boxes differ
tot = over = under = 0.; worst = []
for p in P:
    if p['roofc'] in (1, 2): continue
    u = shapely.union_all([sbox(b[0] / 2, b[1] / 2, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2) for b in p['box']]); g = p['g']
    a, b = u.difference(g).area, g.difference(u).area; tot += g.area; over += a; under += b
    if len(P) < 3000 or rnd(p['group'], 9) < .15 and not u.is_empty: worst.append(shapely.hausdorff_distance(u, g))
worst = np.array(worst); print(f'boxes outside the outline {over / tot:.3%}, outline without a box {under / tot:.3%}; farthest corner: median {np.median(worst):.2f} m, 95% {np.percentile(worst, 95):.2f} m, 99.5% {np.percentile(worst, 99.5):.2f} m;', dict(stats))

# ---- streets
S = json.load(open(f'{work}/streets.json')); T = defaultdict(lambda: {'road': [], 'walk': []}); roads = []
for s in S:
    for p in s['polygons']:
        if len(p[0]) < 4: continue
        g = Polygon(p[0], [h for h in p[1:] if len(h) >= 4]); g = g if g.is_valid else g.buffer(0)
        if g.is_empty: continue
        c = g.representative_point()
        if not on_island(c.x, c.y) and not any(on_island(*q) for q in p[0][::25]): continue
        if s['kind'] == 'roadbed': roads.append(g); continue
        g = g.simplify(.18)
        x0, z0, x1, z1 = g.bounds
        for i in range(int(x0 // TILE), int(x1 // TILE) + 1):
            for j in range(int(z0 // TILE), int(z1 // TILE) + 1):
                q = g.intersection(sbox(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE))
                for h in getattr(q, 'geoms', [q]):
                    if h.geom_type == 'Polygon' and h.area > 1: T[i, j]['walk'].append(h)
tree = STRtree(roads)
# carriageways of a tile joined into one, so that only true kerbs are edges
for i in range(-40, 40):
    for j in range(-60, 50):
        t = sbox(i * TILE, j * TILE, (i + 1) * TILE, (j + 1) * TILE); hit = [roads[k] for k in tree.query(t) if roads[k].intersects(t)]
        if not hit: continue
        u = shapely.union_all([h.intersection(t.buffer(5)).buffer(.08, join_style=2) for h in hit]).buffer(-.08, join_style=2).simplify(.18).buffer(0).intersection(t)
        T[i, j]['road'] = [h for h in getattr(u, 'geoms', [u]) if h.geom_type == 'Polygon' and h.area > 1]
b = open(f'{repo}/public/maps/manhattan-roads.bin', 'rb').read(); n = struct.unpack('<I', b[:4])[0]
node = np.frombuffer(b, '<i2', n * 2, 4).reshape(-1, 2) / 2; edge = np.frombuffer(b, '<u4', -1, 4 + n * 4).reshape(-1, 2)
adj = [[] for _ in range(n)]
for k, (a, c) in enumerate(edge): adj[a].append((c, k)); adj[c].append((a, k))
used = np.zeros(len(edge), bool); chains = []
def walk(a, c, k):
    path = [a]
    while True:
        used[k] = True; path.append(c)
        if len(adj[c]) != 2 or c == path[0]: return path
        nx = [e for e in adj[c] if e[1] != k]
        if not nx or used[nx[0][1]]: return path
        c, k = nx[0]
for a in range(n):
    if len(adj[a]) != 2:
        for c, k in adj[a]:
            if not used[k]: chains.append(walk(a, c, k))
for k, (a, c) in enumerate(edge):
    if not used[k]: chains.append(walk(a, c, k))
streets = []
for ch in chains:
    pts = node[ch]
    if not on_island(*pts[len(pts) // 2]): continue
    L = LineString(pts)
    if L.length < 6: continue
    off, wid = [], []
    for d in np.arange(min(8, L.length / 2), L.length, 12):
        a, e = L.interpolate(max(0, d - 2)), L.interpolate(min(L.length, d + 2)); t = np.array([e.x - a.x, e.y - a.y]); t /= np.hypot(*t) or 1
        m = np.array([(a.x + e.x) / 2, (a.y + e.y) / 2]); nrm = np.array([-t[1], t[0]]); s = LineString([m - nrm * 22, m + nrm * 22])
        iv = []
        for i in tree.query(s):
            q = roads[i].intersection(s)
            for h in getattr(q, 'geoms', [q]):
                if h.geom_type == 'LineString' and h.length > .3: v = [float(np.dot(np.array(c) - m, nrm)) for c in h.coords]; iv.append((min(v), max(v)))
        iv.sort(); cur = None
        for lo, hi in iv:
            if cur and lo <= cur[1] + .15: cur[1] = max(cur[1], hi)
            else:
                if cur and cur[0] <= .8 and cur[1] >= -.8: break
                cur = [lo, hi]
        if cur and cur[0] <= .8 and cur[1] >= -.8: off.append((cur[0] + cur[1]) / 2); wid.append((cur[1] - cur[0]) / 2)
    if not wid: continue
    h = float(np.median(wid)); o = float(np.median([a for a, w in zip(off, wid) if abs(w - h) < 1.5] or [0]))
    if h < 1.8 or h > 16: continue
    if abs(o) < 8:
        q = L.offset_curve(-o) if False else None
        t = np.gradient(pts, axis=0); t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-6)[:, None]; pts = pts + np.stack([-t[:, 1], t[:, 0]], 1) * o
    streets.append((ch[0], ch[-1], h, np.array(LineString(pts).simplify(.15).coords)))
w1, w2, cnt = defaultdict(float), defaultdict(float), defaultdict(int)
for a, c, h, _ in streets:
    for v in (a, c):
        cnt[v] += 1
        if h > w1[v]: w2[v] = w1[v]; w1[v] = h
        elif h > w2[v]: w2[v] = h
SL = defaultdict(list)
for a, c, h, pts in streets:
    cut = lambda v: 0 if cnt[v] < 3 else (w2[v] if h >= w1[v] else w1[v]) + .4
    m = LineString(pts).interpolate(.5, normalized=True); SL[int(m.x // TILE), int(m.y // TILE)].append((h, cut(a), cut(c), pts))
print(len(streets), 'streets,', len(roads), 'roadbed polygons')

# ---- tiles
D = defaultdict(list)
for p in P:
    b = p['box'][0]; D[int((b[0] / 2 + b[2] / 4) // TILE), int((b[1] / 2 + b[3] / 4) // TILE)].append(p) # by its first box: readCity() finds it the same way
keys = sorted(set(D) | set(T) | set(SL)); total = 0; sizes = []
for i, j in keys:
    cx, cz = (i + .5) * TILE, (j + .5) * TILE
    pt = lambda r: np.clip(np.round((np.asarray(r)[:-1] - (cx, cz)) * 50), -32767, 32767).astype('<i2')
    def rings(g):
        g = shapely.geometry.polygon.orient(g, 1); rs = [pt(g.exterior.coords)] + [pt(h.coords) for h in g.interiors]
        return b''.join([struct.pack('<B', len(rs))] + [struct.pack('<H', len(r)) for r in rs]), [r for r in rs]
    heads, polys = [], []
    def add(g, extra):
        if len(g.interiors) > 200: return
        h, r = rings(g); heads.append(extra + h); polys.extend(r)
    for p in D[i, j]:
        g = p['g']
        if p['inset']:
            s = g.buffer(-p['inset'], join_style=2)
            if s.geom_type == 'Polygon' and not s.is_empty: g = s
        add(g, struct.pack('<BBHHBBHHHB', p['cat'] | (8 if p['old'] else 0), p['storeys'], p['seed'], p['paint'], p['layer'], p['roofc'],
            round(p['top'] * 10), round(p['min'] * 10), round(p['rh'] * 10), 255 if p['roofDir'] < 0 else int((p['roofDir'] % 360) / 1.5)))
    for k in ('road', 'walk'):
        for g in T[i, j][k]: add(g, b'')
    lines = SL[i, j]
    for h, a, c, pts in lines:
        heads.append(struct.pack('<HHHB', round(h * 100), round(a * 100), round(c * 100), min(255, len(pts)))); polys.append(np.clip(np.round((pts[:255] - (cx, cz)) * 50), -32767, 32767).astype('<i2'))
    pts = np.concatenate(polys) if polys else np.zeros((0, 2), '<i2')
    # points as steps from the one before (they compress better), x and z apart
    st = np.diff(pts.astype(np.int32), axis=0, prepend=0).astype(np.int64); st = ((st + 32768) % 65536 - 32768).astype('<i2')
    hd = b''.join(heads)
    b = gz(struct.pack('<4sHHHHII', b'TIL1', len(D[i, j]), len(T[i, j]['road']), len(T[i, j]['walk']), len(lines), len(hd), len(pts)) + hd + (b'\0' * (-len(hd) % 4)) + st[:, 0].tobytes() + st[:, 1].tobytes())
    open(f'{repo}/public/city/t/{i}_{j}.bin', 'wb').write(b); total += len(b); sizes.append(len(b))
open(f'{repo}/public/city/tiles.json', 'w').write(json.dumps(sorted([i, j] for i, j in keys), separators=(',', ':')))
print(len(keys), 'tiles', total, 'bytes; median', int(np.median(sizes)), 'largest', max(sizes))
