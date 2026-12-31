"""Lays out the ruined city: public/ruins/layout.json (things: prop, x, z, quarter turns, seed, scale), height.bin.gz (land.py, evened under the big houses), trees.bin (Int16 x, z in 0.5 m; Uint8 kind, size), ground[-low].webp (R asphalt, G slabs, B light left by the houses) over RECT. x east, z south; the start is the square at 0, 0."""
import json, math, os, sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/ruins'); P = {p['name']: p for p in json.load(open(f'{OUT}/props.json'))}; g = np.random.default_rng(12)
from land import CELL, N, ORG, grid, pack, smooth_town
LZ, LX = np.mgrid[0:N, 0:N].astype(np.float32); LX = (LX - ORG[0]) * CELL; LZ = (LZ - ORG[1]) * CELL; H = smooth_town(grid(sys.argv[1] if len(sys.argv) > 1 else '/home/claude/ruins/hills-dem.tif'), LX, LZ)
def at(x, z, h=None):
    h = H if h is None else h; u, v = x / CELL + ORG[0], z / CELL + ORG[1]; i, j = int(u), int(v); a, b = u - i, v - j; return float((h[j, i] * (1 - a) + h[j, i + 1] * a) * (1 - b) + (h[j + 1, i] * (1 - a) + h[j + 1, i + 1] * a) * b)
X0, Z0, W = -1400, -1100, 3000; I = []; taken = []; roads = []; pave = []
def rect(name, x, z, q, k=1.0):
    r = [];
    for x0, x1, z0, z1, h, *_ in P[name]['solid']:
        for _ in range(q % 4): x0, x1, z0, z1 = z0, z1, -x1, -x0
        r.append((x + x0 * k, x + x1 * k, z + z0 * k, z + z1 * k, h * k))
    return r
def put(name, x, z, q=0, k=1.0, force=False, gap=3):
    R = rect(name, x, z, q, k)
    if not force:
        for a in R:
            for b in taken:
                if a[0] - gap < b[1] and a[1] + gap > b[0] and a[2] - gap < b[3] and a[3] + gap > b[2]: return False
            for (x0, z0, x1, z1, w) in roads:
                if a[0] < max(x0, x1) + w / 2 + 2 and a[1] > min(x0, x1) - w / 2 - 2 and a[2] < max(z0, z1) + w / 2 + 2 and a[3] > min(z0, z1) - w / 2 - 2: return False
    taken.extend(R); I.append([name, round(float(x), 1), round(float(z), 1), int(q) % 4, int(g.integers(0, 256)), k]); return True
def road(x0, z0, x1, z1, w=14): roads.append((x0, z0, x1, z1, w))
# streets
XS, ZS = [-690, -510, -330, -165, 165, 330, 510, 690], [-520, -340, -165, 120, 300, 470, 640]
for x in XS: road(x, -520, x, 640)
for z in ZS: road(-690, z, 690, z)
road(0, 95, 0, 800, 34); road(0, 800, 0, 860, 20); road(0, 860, 160, 860, 16); road(-500, 860, 560, 860, 16); road(160, 860, 160, 990, 16); road(-500, 860, -500, 1560, 12); road(-500, 1560, 560, 1560, 12); road(560, 860, 560, 1560, 12); road(-690, 120, -1400, 120, 12); road(690, 300, 880, 300, 12); road(-690, 640, -690, 1700, 12); road(-165, -520, -165, -700, 10); road(330, -520, 330, -760, 10)
pave += [(-150, -110, 150, 95), (-140, 1000, 330, 1170), (-420, 1190, -20, 1540)]
# the square and its houses
put('hall', 0, -92, 0); put('tall', -108, -40, 1); put('tall', 108, -40, 1); put('panel', -60, 82, 0, force=False); put('bus', 34, 40, 1); put('bus', -48, 30, 0); put('car', 20, -20, 1); put('car', -26, 54, 0)
put('wheel', -248, 30, 0); put('school', 250, 0, 2); put('school', -250, -430, 0); put('school', 420, 210, 0)
for x in (-60, -20, 40): put('car', x, 100, 1)
def row(x, z, n, along, seedq=0, name='panel'):  # n sections of a block in a line
    L = 25.1
    for i in range(n):
        o = (i - (n - 1) / 2) * L
        if g.random() < .045 and n > 2: put('heap', x + (o if along else 0), z + (0 if along else o), 0, 1, gap=-8); continue
        put(name, x + (o if along else 0), z + (0 if along else o), (0 if along else 1) + 2 * seedq, gap=-.5)
cells = [(a, b, c, d) for a, b in zip(XS, XS[1:]) for c, d in zip(ZS, ZS[1:])]
for (x0, x1, z0, z1) in cells:
    cx, cz, w, d = (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 - 34, z1 - z0 - 34; mid = abs(cx) < 10
    if mid and z0 > -200 and z1 < 200: continue
    if mid:  # along the avenue: towers in pairs, long blocks behind
        for s in (-1, 1): put('tall', s * 46, cz, 1); row(s * 118, cz, 5, False)
        continue
    t = g.random(); edge = abs(cx) > 550 or abs(cz) > 540
    if t < .3: row(cx, z0 + 26, 5, True); row(cx, z1 - 26, 5, True, 1); row(x0 + 26, cz, 3, False) if d > 100 else None
    elif t < .55: row(x0 + 27, cz, 4, False); row(x1 - 27, cz, 4, False, 1); row(cx, cz, 2, True)
    elif t < .72: put('tall', cx, z0 + 34, 0); row(cx - 30, z1 - 28, 3, True); put('tall', cx + 40, cz + 30, 1)
    elif t < .88 or edge: n = ['shell8', 'shell2', 'shell5'][g.integers(0, 3)]; put(n, cx - 34, cz, g.integers(0, 4)); put(['shell5', 'shell4', 'shell7'][g.integers(0, 3)], cx + 38, cz - 26, g.integers(0, 4)); put('shell7', cx + 40, cz + 34, 0); put('rubble', cx, cz + 20, 0); put('container', cx + 10, cz - 44, g.integers(0, 2))
    else: row(cx, cz - 30, 5, True); row(cx, cz + 30, 4, True, 1)
    for _ in range(3): put('car', g.uniform(x0 + 14, x1 - 14), g.choice([z0 + 11, z1 - 11]), 1)
    if g.random() < .5: put('rubble', g.uniform(x0 + 30, x1 - 30), g.uniform(z0 + 30, z1 - 30), 0)
# the institute behind its wall, the works beyond
put('reactor', 130, 1100, 0); put('cooling', -270, 1010, 0); put('cooling2', -285, 1150, 0); put('plant', -230, 1330, 0); put('stack', 300, 1250, 0); put('stack', 335, 1290, 0); put('silos', 420, 1180, 0); put('silos', 420, 1210, 0)
for x, z in ((380, 980), (405, 980), (380, 1005), (405, 1005)): put('sphere', x, z)
for i in range(4): put('capsule', 470, 1000 + i * 18); put('tank', 500, 1000 + i * 16, 1)
put('hangar', 60, 1380, 0); put('hangar', 100, 1380, 0); put('hangar', 140, 1380, 0); put('shell8', 330, 1420, 0); put('shell2', -60, 1450, 1); put('school', 240, 920, 2); put('mast', -420, 1480); put('mast', 480, 1500); put('mast', 640, -600)
for i in range(16): put('container', g.uniform(-160, 520), g.uniform(1190, 1530), g.integers(0, 2))
# up the slope behind the town: small houses along two lanes
for x, z in ((-140, -570), (-196, -600), (-138, -640), (-196, -668), (362, -570), (290, -600), (364, -650), (364, -730), (-655, 800), (-725, 900), (-655, 1010), (-725, 1120)): put(['shell7', 'shell4', 'shell5'][g.integers(0, 3)], x, z, g.integers(0, 4))
put('mast', -430, -760, force=True)
# the bridge to the island: gone in the middle
BY = 7.; z = 1400.
while at(-690, z) > BY - .3: z += 1
z += 13; SP = [z + 30 * i for i in range(40) if z + 30 * i < 2300 and (at(-690, z + 30 * i) < BY - 1.5 or i == 0)]; k = next(i for i, q in enumerate(SP) if q > 1900 and at(-690, q + 15) > 0)
SP = SP[:k + 1]; print('bridge', SP[0], SP[-1], len(SP)); BRIDGE = []
for i, q in enumerate(SP):
    if i in (6, 7, 8): continue
    BRIDGE.append((['span', 'spanend'][i in (5, 9)], q, 2 if i == 9 else 0))
for n, q, t in BRIDGE: put(n, -690, q, t, force=True)
for x, z in ((-480, 880), (540, 880), (-480, 1540), (540, 1540), (30, 885)): put('watch', x, z)
for x in np.arange(-483, 548, 6.0):
    if abs(x) > 13 and g.random() > .06: put('fence', x, 874, 0, force=True)
    if g.random() > .1: put('fence', x, 1548, 0, force=True)
for z in np.arange(880, 1546, 6.0):
    for x in (-488, 548):
        if g.random() > .07: put('fence', x, z, 1, force=True)
for _ in range(9): put('heap', g.uniform(-420, 520), g.uniform(900, 1520), 0)
for i in range(9): put('pylon', 640 + i * 20 * (i % 2 == 9), 900 + i * 0 + 0, 0) if False else None
for i in range(8): put('pylon', 610 + i * 118, 1130 - i * 46, 1, force=True)
for x in XS:
    for z in range(-500, 640, 46): I.append(["pole", x + 9, z, 3, int(g.integers(0, 256)), 1.0])
for z in range(130, 800, 40):
    for s in (-1, 1): I.append(['pole', s * 20, z, 1 if s < 0 else 3, int(g.integers(0, 256)), 1.0])
# 2026-12-31: landmarks, things on the ridges, small things everywhere
g2 = np.random.default_rng(41); FIXY = {}
def big(name, x, z, q=0, k=1.0): ok = put(name, x, z, q, k, gap=1); print('' if ok else 'NO ROOM', name, x, z, round(at(x, z))); return ok
big('monument', 74, 48); big('bigwheel', -880, 40, 1); big('coaster', -905, 190, 1); big('stadium', 850, -180); big('crane', 800, 330); big('shell5', 772, 340); big('shell8', 862, 402); big('mushroom', 800, 60); big('mushroom', -790, 520)
big('dish', -232, -872); big('array', 470, -1120); big('observatory', -987, -590); big('power', 1185, 250, 1); big('yard', 1100, 330); big('mast', 1240, 90)
for i, (x, z) in enumerate(((-1230, -520), (-1370, -470), (-1510, -425), (-1650, -370), (-1790, -310))): big(['turbineA', 'turbineB'][i % 2], x, z)
for x, z in ((-96, 2915), (-300, 2965)): big('mast', x, z)
big('ropeway', -330, -580); FIXY[len(I) - 1] = round(at(-330, -580), 2); I.append(['ship', 150.0, 1840.0, 1, 77, 1.0]); taken.extend(rect('ship', 150, 1840, 1)); FIXY[len(I) - 1] = 1.2
for i in range(6): put('pylon', 1060 - i * 85, 420 + i * 95, 1, force=True)
for z in (-430, 60, 420): big('gantry', 0 if z > 95 else 330, z, 0) if False else None
# (the marks of the survey are placed by src/ruins/sites.ts)
for x in XS:
    for z in range(-477, 640, 46): I.append([['lampA', 'lampB', 'lampB'][g2.integers(0, 3)], x - 9.0, float(z), int(g2.integers(0, 4)), int(g2.integers(0, 256)), 1.0])
for z in ZS:
    for x in range(-660, 690, 52):
        if min(abs(x - q) for q in XS) > 16 and abs(x) > 20: I.append([['lampA', 'lampB'][g2.integers(0, 2)], float(x), z + 9.0, int(g2.integers(0, 4)), int(g2.integers(0, 256)), 1.0])
def near_free(name, x, z): return put(name, x, z, int(g2.integers(0, 4)), gap=.6)
for (x0, x1, z0, z1) in cells:
    for name, n in (('bench', 3), ('swing', 1), ('slide', 1), ('barrels', 2), ('tyres', 2), ('kiosk', 1), ('pipes', 1), ('lorry', 1), ('rubble', 2), ('car', 2)):
        for _ in range(n):
            for _ in range(6):
                x, z = g2.uniform(x0 + 13, x1 - 13), g2.uniform(z0 + 13, z1 - 13)
                if all(not (a[0] - 2 < x < a[1] + 2 and a[2] - 2 < z < a[3] + 2) for a in taken) and near_free(name, x, z): break
    if g2.random() < .8: near_free('stop', x0 + 12, g2.uniform(z0 + 30, z1 - 30))
for _ in range(26): I.append(['block', round(float(g2.choice(XS) + g2.uniform(-4, 4)), 1), round(float(g2.uniform(-500, 620)), 1), 0, int(g2.integers(0, 256)), 1.0])
for name, n in (('barrels', 26), ('tyres', 16), ('pipes', 14), ('lorry', 9), ('rubble', 14)):
    for _ in range(n): near_free(name, g2.uniform(-470, 530), g2.uniform(885, 1540))
for _ in range(16): near_free(['bench', 'kiosk', 'car', 'lorry', 'barrels'][g2.integers(0, 5)], g2.uniform(-960, -800), g2.uniform(-60, 260))
# 2027-01-01 (user: the town too sparse for its size): courtyards filled, quarters all round it, more works, small things everywhere
g3 = np.random.default_rng(77); FIRST = len(I); KEEP = [(0, -20, 34), (-248, 52, 16), (46, 210, 8), (-250, -400, 26), (-230, -370, 26), (-285, 1150, 14), (74, 75, 16), (-860, 75, 18), (850, -180, 60), (130, 960, 24), (804, 313, 14), (270, 55, 26), (250, 45, 14), (-440, 1000, 14), (200, 1400, 14), (200, 1370, 28), (1185, 310, 14), (235, -30, 20), (165, 100, 20), (300, -90, 18), (200, 35, 18), (-505, -260, 16), (-460, -410, 18), (-420, -475, 18), (-380, -540, 18), (640, -205, 18), (-200, 858, 16), (-490, 740, 18), (-500, 670, 18)]
LANES = [(690, 470, 1080, 470, 10), (690, -420, 1080, -420, 10), (690, 60, 760, 60, 10), (-690, -340, -1060, -340, 10), (-690, 470, -1060, 470, 10), (-690, 300, -1060, 300, 10), (-690, -165, -800, -165, 10), (960, -420, 960, 470, 10), (-1060, -340, -1060, 470, 10), (-420, 640, -420, 800, 10), (330, 640, 330, 800, 10)]
for r in LANES:
    if any(min(r[0], r[2]) - 7 < b[1] and max(r[0], r[2]) + 7 > b[0] and min(r[1], r[3]) - 7 < b[3] and max(r[1], r[3]) + 7 > b[2] for b in taken): print('lane blocked', r); continue
    roads.append(r)
def flat(x, z, r=14, most=4.0): h = [at(x + a, z + b) for a in (-r, 0, r) for b in (-r, 0, r)]; return max(h) - min(h) < most and min(h) > 1.5
def fill(name, x, z, q=None, gap=5.0):
    q = int(g3.integers(0, 4)) if q is None else q; R = rect(name, x, z, q)
    if any(a[0] - k < kx < a[1] + k and a[2] - k < kz < a[3] + k for a in R for kx, kz, k in KEEP): return False
    m = max([1.] + [max(a[1] - x, x - a[0], a[3] - z, z - a[2]) for a in R])
    return (m < 8 or flat(x, z, min(m, 22), 3.0 + m * .16)) and put(name, x, z, q, gap=gap)
def pack_in(x0, x1, z0, z1, kinds, tries, gap):
    n = 0; names = [k for k, w in kinds]; w = np.array([w for k, w in kinds], float); w /= w.sum()
    for _ in range(tries): n += fill(str(g3.choice(names, p=w)), g3.uniform(x0, x1), g3.uniform(z0, z1), gap=gap)
    return n
HOMES = [('panel', 5), ('shell4', 1.2), ('shell5', .9), ('shell7', 1.6), ('shell2', .35), ('school', .25), ('tall', .5)]; YARD = [('heap', 1), ('container', 2), ('kiosk', .6), ('pipes', .8), ('lorry', .8), ('tank', .4), ('car', 2), ('stop', .3)]
def blocks(x0, x1, z0, z1, turn, p=.86): # straight rows of slabs, as they were built there
    for x in np.arange(x0, x1, 25.1 if not turn else 27):
        for z in np.arange(z0, z1, 27 if not turn else 25.1):
            if g3.random() < p: fill('panel' if g3.random() < .88 else 'heap', x, z, (1 if turn else 0) + 2 * int(g3.integers(0, 2)), gap=-.6 if g3.random() < .7 else 4)
N0 = len(I)
for (x0, x1, z0, z1) in cells:
    if abs(x0 + x1) < 20 and z0 > -200 and z1 < 200: pack_in(x0 + 16, x1 - 16, z0 + 14, z1 - 14, [('panel', 2), ('shell7', 1), ('kiosk', .7), ('container', 1)], 60, 7); continue
    pack_in(x0 + 16, x1 - 16, z0 + 14, z1 - 14, HOMES, 130, 7); pack_in(x0 + 13, x1 - 13, z0 + 13, z1 - 13, YARD, 60, 2.5)
print('in the town', len(I) - N0); N0 = len(I)
# quarters outside of the grid
for x0, x1, z0, z1, t in ((712, 945, -400, -260, 0), (712, 945, -500, -440, 0), (720, 790, 90, 280, 1), (712, 945, 330, 455, 0), (712, 945, 490, 620, 0), (975, 1075, -400, 30, 1), (975, 1060, 100, 450, 1), (-1045, -712, -500, -355, 0), (-1045, -940, -325, 280, 1), (-1045, -712, 320, 455, 0), (-1045, -712, 490, 620, 0), (-660, -440, 665, 780, 0), (-400, -40, 665, 790, 0), (45, 310, 665, 790, 0), (350, 690, 665, 790, 0), (-660, -200, -690, -545, 0), (-120, 300, -640, -545, 0), (380, 690, -660, -545, 0)):
    blocks(x0 + 12, x1 - 8, z0 + 10, z1, t, .5); pack_in(x0, x1, z0, z1, HOMES, 90, 6); pack_in(x0, x1, z0, z1, YARD, 50, 2.5)
print('round it', len(I) - N0); N0 = len(I)
pack_in(-470, 540, 885, 1535, [('hangar', 2), ('tank', 2), ('sphere', 1.2), ('capsule', 1.2), ('silos', .8), ('container', 4), ('shell7', 1), ('shell4', .8), ('shell8', .4), ('stack', .25), ('heap', 1), ('pipes', 2), ('lorry', 1.5), ('panel', .8)], 700, 7)
pack_in(-480, 545, 1580, 1660, [('container', 3), ('shell7', 1), ('tank', 1), ('pipes', 1), ('heap', 1)], 120, 6); print('works', len(I) - N0); N0 = len(I)
def on_road(name, x, z, q):
    if all(math.hypot(x - a, z - b) > 20 for a, b in ((0, 120),)): I.append([name, round(float(x), 1), round(float(z), 1), int(q), int(g3.integers(0, 256)), 1.0]); taken.extend(rect(name, x, z, q))
for z in np.arange(150, 790, 9.):  # the day they left: a queue out of the town
    for x in (-11, -7, 7, 11):
        if g3.random() < .34: on_road('car' if g3.random() < .85 else 'lorry', x + g3.uniform(-.5, .5), z + g3.uniform(-1.5, 1.5), 2 * int(g3.integers(0, 2)))
for x0, z0, x1, z1, w in roads:
    L = math.hypot(x1 - x0, z1 - z0)
    if w > 20 or L < 60: continue
    for t in np.arange(12, L - 12, 21.):
        if g3.random() < .38:
            s = g3.choice([-1, 1]) * (w / 2 - 2.2); along = abs(x1 - x0) > abs(z1 - z0); x = x0 + (x1 - x0) * t / L + (0 if along else s); z = z0 + (z1 - z0) * t / L + (s if along else 0); on_road('car', x, z, 1 if along else 0)
for (x0, x1, z0, z1) in cells + [(712, 1075, -500, 620), (712, 1075, -500, 620), (-1045, -712, -500, 620), (-1045, -712, -500, 620), (-660, 690, 660, 800), (-660, 690, 660, 800), (-470, 540, 885, 1540), (-470, 540, 885, 1540)]:
    for name, n in (('barrels', 4), ('tyres', 3), ('rubble', 5), ('bench', 2), ('swing', 1), ('slide', 1), ('car', 3), ('pipes', 1)):
        for _ in range(n):
            for _ in range(5):
                x, z = g3.uniform(x0 + 13, x1 - 13), g3.uniform(z0 + 13, z1 - 13)
                if all(not (a[0] - 1.5 < x < a[1] + 1.5 and a[2] - 1.5 < z < a[3] + 1.5) for a in taken) and fill(name, x, z, gap=.6): break
print('small', len(I) - N0)
# trees: a wood all round, and it has come in
def clear(x, z, r):
    for a in near.get((int(x // 60), int(z // 60)), ()):
        if a[0] - r < x < a[1] + r and a[2] - r < z < a[3] + r: return False
    return True
near = {}
for a in taken:
    for i in range(int((a[0] - 8) // 60), int((a[1] + 8) // 60) + 1):
        for j in range(int((a[2] - 8) // 60), int((a[3] + 8) // 60) + 1): near.setdefault((i, j), []).append(a)
T = []
for x in np.arange(X0 - 300, X0 + W + 300, 15.):
    for z in np.arange(Z0 - 300, Z0 + W + 300, 15.):
        px, pz = x + g.uniform(-7, 7), z + g.uniform(-7, 7); town = -720 < px < 720 and -550 < pz < 670; works = -500 < px < 560 and 860 < pz < 1560; m = math.sin(px * .013 + 2) * math.sin(pz * .011) + math.sin(px * .031) * math.cos(pz * .027 + 1); p = (.52 + .25 * m) if town else (.16 + .12 * m) if works else (.8 + .3 * m)
        if -75 < px < 75 and -78 < pz < 95: p *= .22
        p = min(1, p * 1.55 + .06)
        if g.random() > p or not clear(px, pz, 4.0): continue
        if at(px, pz) < .7 or abs(px + 690) < 12 and pz > 1500: continue
        if any(min(a, c) - w / 2 - 1.5 < px < max(a, c) + w / 2 + 1.5 and min(b, d) - w / 2 - 1.5 < pz < max(b, d) + w / 2 + 1.5 for a, b, c, d, w in roads) and g.random() > .1: continue
        dead = g.random() < (.75 if (px - 130) ** 2 + (pz - 1100) ** 2 < 420 ** 2 else .3); T.append((px, pz, [3, 4, 5, 6, 6][g2.integers(0, 5)] if dead or g2.random() < .18 else int(g.integers(0, 3)), int(g.integers(120, 255) if not town else g.integers(90, 230))))
for x in np.arange(-900, 900, 7.):
    for z in np.arange(-720, 1640, 7.):
        px, pz = x + g2.uniform(-3.4, 3.4), z + g2.uniform(-3.4, 3.4); q = .30 + .30 * math.sin(px * .021 + 1) * math.sin(pz * .017) + .2 * math.sin(px * .06) * math.cos(pz * .07); wall = not clear(px, pz, 5)
        if g2.random() > q + .35 * wall or not clear(px, pz, 1.2) or at(px, pz) < .7 or math.hypot(px, pz + 20) < 26: continue
        if any(min(a, c) - w / 2 < px < max(a, c) + w / 2 and min(b, d) - w / 2 < pz < max(b, d) + w / 2 for a, b, c, d, w in roads) and g2.random() > .1: continue
        T.append((px, pz, [7, 7, 8, 9, 9, 8, 7, 10][g2.integers(0, 8)] if g2.random() < .9 else 9, int(g2.integers(110, 230))))
T.sort(key=lambda t: (t[0] // 60, t[1] // 60)); a = np.zeros(len(T), dtype=[('x', '<i2'), ('z', '<i2'), ('k', 'u1'), ('s', 'u1')]); a['x'] = [round(t[0] * 2) for t in T]; a['z'] = [round(t[1] * 2) for t in T]; a['k'] = [t[2] for t in T]; a['s'] = [t[3] for t in T]; a.tofile(f'{OUT}/trees.bin')
nodes = [(x, z) for x in XS + [0] for z in ZS if x or z >= 120] + [(0, 860), (-500, 860), (560, 860), (560, 1560), (-500, 1560)]; nid = {n: i for i, n in enumerate(nodes)}; E = []
for z in ZS: L = [n for n in nodes if n[1] == z and n[1] <= 640]; L.sort(); E += [(nid[a], nid[b]) for a, b in zip(L, L[1:])]
for x in XS + [0]: L = [n for n in nodes if n[0] == x and n[1] <= 640]; L.sort(key=lambda n: n[1]); E += [(nid[a], nid[b]) for a, b in zip(L, L[1:])]
for a, b in (((0, 640), (0, 860)), ((0, 860), (-500, 860)), ((0, 860), (560, 860)), ((560, 860), (560, 1560)), ((560, 1560), (-500, 1560)), ((-500, 1560), (-500, 860))): E.append((nid[a], nid[b]))
# even ground under the big ones; every thing gets its height
BIG = {'reactor', 'cooling', 'cooling2', 'hall', 'school', 'plant', 'wheel', 'hangar', 'silos', 'shell2', 'shell4', 'shell5', 'shell7', 'shell8', 'tall', 'watch', 'stack', 'tank', 'sphere', 'capsule', 'monument', 'bigwheel', 'coaster', 'stadium', 'crane', 'mushroom', 'dish', 'array', 'observatory', 'power', 'yard', 'turbineA', 'turbineB'}; h0 = H.copy(); PAD = {}
for i, t in enumerate(I):
    if t[0] not in BIG: continue
    R = rect(t[0], t[1], t[2], t[3], t[5]); a, b, c, d = min(r[0] for r in R), max(r[1] for r in R), min(r[2] for r in R), max(r[3] for r in R); y = round(float(np.mean([at(x, z, h0) for x in np.linspace(a, b, 6) for z in np.linspace(c, d, 6)])) * 8) / 8
    q = np.hypot(np.maximum(np.maximum(a - LX, LX - b), 0), np.maximum(np.maximum(c - LZ, LZ - d), 0)); w = np.clip((30 - q) / 18, 0, 1); w = w * w * (3 - 2 * w); H = H * (1 - w) + y * w; PAD[i] = (y, q)
for y, q in PAD.values(): w = np.clip((17 - q) / 8, 0, 1); H = H * (1 - w) + y * w  # (a neighbour may have pulled at it)
for i, t in enumerate(I):
    if t[0] in ('span', 'spanend'): t.append(BY); continue
    if i in FIXY: t.append(FIXY[i]); continue
    R = rect(t[0], t[1], t[2], t[3], t[5]) or [(t[1] - 1, t[1] + 1, t[2] - 1, t[2] + 1, 0)]; t.append(round(min(at(x, z) for r in R for x in (r[0], (r[0] + r[1]) / 2, r[1]) for z in (r[2], (r[2] + r[3]) / 2, r[3])) - (.05 if i in PAD else .1), 2))
drop = {i for i, t in enumerate(I) if (i >= FIRST or t[0] == 'panel') and (P[t[0]]['solid'] and i >= FIRST and (t[1] > 1035 or t[2] < -635) or P[t[0]]['solid'] and not .06 < at(t[1], t[2]) - t[6] + (.05 if i in PAD else 0) < 2.3)}; print('too steep', len(drop)); I = [t for i, t in enumerate(I) if i not in drop]
CORE = [130, round(6 + next(t[6] for t in I if t[0] == 'reactor'), 2), 1100]; g0 = pack(H); open(f'{OUT}/height.bin.gz', 'wb').write(g0); print('land', len(g0) // 1024, 'KB; core', CORE, '; steepest street', max(abs(at(x, z) - at(x, z + 10)) / 10 for x in XS for z in range(-520, 630, 10)), max(abs(at(x, z) - at(x + 10, z)) / 10 for z in ZS for x in range(-690, 680, 10)))
names = sorted({i[0] for i in I}); json.dump(dict(names=names, things=[[names.index(i[0])] + i[1:] for i in I], rect=[X0, Z0, W], core=CORE, origin=list(ORG), nodes=nodes, edges=E), open(f'{OUT}/layout.json', 'w'), separators=(',', ':'))
# the ground from above
n = 2048; k = n / W; px = lambda x, z: ((x - X0) * k, (z - Z0) * k); A, B, S = [Image.new('L', (n, n), v) for v in (0, 0, 255)]; da, db, ds = map(ImageDraw.Draw, (A, B, S))
for a in pave: db.rectangle((*px(a[0], a[1]), *px(a[2], a[3])), fill=235)
for x0, z0, x1, z1, w in roads: q = w / 2 + 3; db.rectangle((*px(min(x0, x1) - q, min(z0, z1) - q), *px(max(x0, x1) + q, max(z0, z1) + q)), fill=200)
for x0, z0, x1, z1, w in roads: q = w / 2; da.rectangle((*px(min(x0, x1) - q, min(z0, z1) - q), *px(max(x0, x1) + q, max(z0, z1) + q)), fill=255)
for r in taken:
    if r[4] > 3 and not r[2] > 1650: db.rectangle((*px(r[0] - 2.5, r[2] - 2.5), *px(r[1] + 2.5, r[3] + 2.5)), fill=170); ds.rectangle((*px(r[0], r[2]), *px(r[1], r[3])), fill=40 if r[4] > 8 else 120)
S = Image.blend(S.filter(ImageFilter.GaussianBlur(7)), S.filter(ImageFilter.GaussianBlur(2.2)), .5); im = Image.merge('RGB', (A.filter(ImageFilter.GaussianBlur(.6)), B.filter(ImageFilter.GaussianBlur(.6)), S)); im.save(f'{OUT}/ground.webp', quality=88, method=6); im.resize((1024, 1024), 1).save(f'{OUT}/ground-low.webp', quality=88, method=6); im.save('/tmp/ground.png')
from collections import Counter
print(len(I), Counter(i[0] for i in I)); print('trees', len(T), 'tris', sum(P[i[0]]['i'] // 3 for i in I))
