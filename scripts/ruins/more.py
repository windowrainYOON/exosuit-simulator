"""Big landmarks and small things made for this project (run by props.py, which gives M, S, the surfaces, ring, rubble)."""
def rot(m, axis, deg, at=(0, 0, 0)):  # turns all of m about an axis through `at`
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); R = {'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[axis]; R = np.array(R); at = np.array(at, float)
    m.p = [(p - at) @ R.T + at for p in m.p]; m.n = [n @ R.T for n in m.n]; return m
def cells(m, step, pick=lambda c: True, y0=0.):  # solid boxes from the picture itself: columns of a grid, with a way under them
    P = np.concatenate(m.p).reshape(-1, 3, 3); C = P.mean(1); q = {}
    for t, c in zip(P, C):
        if pick(c): q.setdefault((int(c[0] // step), int(c[2] // step)), []).append((t[:, 1].min(), t[:, 1].max()))
    return [(i * step, (i + 1) * step, j * step, (j + 1) * step, max(b for _, b in v), *((min(a for a, _ in v),) if min(a for a, _ in v) > y0 + 3 else ())) for (i, j), v in q.items()]
def lattice(m, a, b, wa, wb, n, w, L=RUST, thin=.55):  # a square braced mast from a to b
    a, b = np.array(a, float), np.array(b, float); Q = ((-1, -1), (1, -1), (1, 1), (-1, 1)); e = lambda k, q: a + (b - a) * k + np.array((q[0], 0, q[1])) * (wa + (wb - wa) * k)
    for i in range(n):
        u, v = i / n, (i + 1) / n
        for k in range(4): m.beam(e(u, Q[k]), e(v, Q[k]), w, L); m.beam(e(u, Q[k]), e(v, Q[(k + 1) % 4]), w * thin, L); m.beam(e(v, Q[k]), e(v, Q[(k + 1) % 4]), w * thin, L)
def monument():
    m = M(); H = 74
    for i, (r, h) in enumerate(((17, 1), (15, 2), (13, 3))): m.box(-r, 0, -r, r, h, r, CONC, 5, solid=True)
    for s, H1 in ((-1, 74), (1, 61)):  # two blades that lean together, one broken off
        x0, x1 = (-7, -1.2) if s < 0 else (1.2, 7); top = (-1.6, -1.2) if s < 0 else (1.2, 2.6); d = 4.6; P = lambda x, y, z: (x, y, z)
        A = [P(x0, 3, d), P(x1, 3, d), P(top[1], H1, 1.5), P(top[0], H1, 1.5)]; B = [P(x1, 3, -d), P(x0, 3, -d), P(top[0], H1, -1.5), P(top[1], H1, -1.5)]; m.quad(*A, CONC, t=7); m.quad(*B, CONC, t=7)
        m.quad(P(x0, 3, -d), P(x0, 3, d), P(top[0], H1, 1.5), P(top[0], H1, -1.5), MOSS, t=7); m.quad(P(x1, 3, d), P(x1, 3, -d), P(top[1], H1, -1.5), P(top[1], H1, 1.5), REBAR, t=7); m.quad(A[3], A[2], B[3], B[2], REBAR, t=4)
    for i, y in enumerate(range(12, 60, 9)): w = 6.6 * (1 - y / 95); m.box(-w, y, -1, w, y + 1.4, 1, RUST, 4, bottom=True)
    lp = [(9.6 * math.sin(a), 66 + 9.6 * math.cos(a), 0) for a in np.linspace(-2.3, 2.5, 20)]  # a broken ring at the top
    for a, b in zip(lp, lp[1:]): m.beam(a, b, 1.1, RUST, 3)
    m.add(rubble(34, 6, 2, 71), 12, 3, 9); m.solid += [(-7, 7, -4.6, 4.6, 30), (-4, 4, -3, 3, 60), (-2.2, 1.4, -1.6, 1.6, 74)]; return m
S['monument'] = monument()
def bigwheel():
    m = M(); r, y, n = 31, 36, 24; g = np.random.default_rng(3); gone = {5, 6, 13, 19}; P = lambda i, q=r, z=0.: (math.sin(2 * math.pi * i / n) * q, y + math.cos(2 * math.pi * i / n) * q, z)
    for z in (-2, 2):
        for i in range(n):
            if i not in (5,): m.beam(P(i, r, z), P(i + 1, r, z), .42, RUST); m.beam(P(i, r - 3, z), P(i + 1, r - 3, z), .26, RUST); m.beam(P(i, r - 3, z), P(i + 1, r, z), .2, RUST)
            if i % 2 == 0: m.beam((0, y, z), P(i, r, z), .3, RUST)
        for x in (-15, 15): m.beam((x, 0, z * 4), (0, y, z), 1.1, PLATE); m.beam((x * .55, y * .45, z * 2.6), (-x * .55, y * .45, z * 2.6), .5, PLATE) if x > 0 else None
    m.beam((0, y, -3.4), (0, y, 3.4), 1.8, PLATE)
    for i in range(n):
        m.beam(P(i, r, -2), P(i, r, 2), .24, RUST)
        if i in gone: continue
        x, h, _ = P(i, r + .1); t = g.uniform(-.5, .5); m.box(x - 2.3 + t, h - 5.2, -2.2, x + 2.3 + t, h - 3.1, 2.2, [OCHRE, OLIVE, PEEL][i % 3], 4, bottom=True); m.box(x - 2.6 + t, h - 1.3, -2.5, x + 2.6 + t, h - .8, 2.5, RUST, 3, bottom=True)
        for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): m.beam((x + a * 2.1 + t, h - 3.1, b * 2), (x + a * 2.1 + t, h - 1.2, b * 2), .2, RUST)
    rot(m, 'z', 0); m.box(-19, 0, -10, 19, 1, 10, CONC, 5, solid=True); m.box(-3, 1, 9, 3, 4, 13, OCHRE, 3, top=RUST, solid=True); m.add(rubble(20, 5, 1.6, 77), 12, 0, 12)
    m.solid += [(-15, 15, -8, 8, 5), (-9, 9, -5, 5, 20)] + [(q[0], q[1], -2.4, 2.4, q[4], *q[5:]) for q in [(x, x + 4, 0, 0, y + math.sqrt(max(r * r - min(abs(x), abs(x + 4)) ** 2, 1)) + .5, max(y - math.sqrt(max(r * r - min(abs(x), abs(x + 4)) ** 2, 1)) - 3.4, 3.1)) for x in range(-32, 32, 4)]]; return m
S['bigwheel'] = bigwheel()
def coaster():
    m = M(); n = 132; f = lambda t: np.array((62 * math.sin(t) + 14 * math.sin(3 * t), 5 + 13 * (1 + math.sin(2 * t + .6)) * (.55 + .45 * math.cos(t - .4)) + 3 * math.sin(5 * t), 30 * math.cos(t) + 10 * math.sin(2 * t)))
    for i in range(n):
        if 47 < i < 58 or i in (90, 91): continue
        a, b = f(2 * math.pi * i / n), f(2 * math.pi * (i + 1) / n); d = b - a; s = np.cross(d, (0, 1, 0)); s /= np.linalg.norm(s)
        for k in (-1, 1): m.beam(a + s * k * .9, b + s * k * .9, .24, RUST)
        m.beam(a + s * 1.3, a - s * 1.3, .16, PLATE); m.beam(a + (0, -.9, 0), b + (0, -.9, 0), .3, RUST)
        if i % 3 == 0:
            for k in (-1, 1): m.beam(a + s * k * 1.1 + (0, -.6, 0), (a + s * k * (1.1 + a[1] * .16)) * (1, 0, 1), .32, PEEL if i % 2 else RUST)
            for h in np.arange(4, a[1] - 1, 5.): u = 1.1 + (a[1] - h) * .16; p, q = a + s * u, a - s * u; p[1] = q[1] = h; m.beam(p, q, .18, RUST)
    for i in (46, 45): a = f(2 * math.pi * i / n)
    m.solid = cells(m, 4., lambda c: c[1] > 1); m.box(-10, 0, 20, 14, 4.2, 30, OCHRE, 4, top=CORR, solid=True); m.add(rubble(26, 7, 2, 79), 40, 0, -14); return m
S['coaster'] = coaster()
def dish():
    m = M(); D, f = 27, 21; g = np.random.default_rng(6); seg, k = 36, 9; B = M(); hole = {(int(g.integers(0, seg)), int(g.integers(3, k))) for _ in range(34)}
    P = lambda i, j: (math.sin(2 * math.pi * i / seg) * D * j / k, (D * j / k) ** 2 / (4 * f), math.cos(2 * math.pi * i / seg) * D * j / k)
    for i in range(seg):
        for j in range(k):
            if (i, j) in hole or (j > 6 and 14 < i < 19): continue
            B.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), PLATE if (i // 3 + j) % 5 else RUST, t=5) if j else B.tri([P(0, 0), P(i, 1), P(i + 1, 1)], [(0, 0), (1, 0), (1, 1)], PLATE)
    for i in range(0, seg, 3):
        u = lambda j, dy: np.array(P(i, j)) - (0, dy, 0)
        for j in range(1, k): B.beam(u(j, .3), u(j + 1, .3), .22, RUST); B.beam(u(j, 3.4 - j * .3), u(min(j + 1, k), 3.1 - j * .3), .22, RUST); B.beam(u(j, .3), u(j, 3.4 - j * .3), .16, RUST)
    for j in (4, 7, 9):
        for i in range(seg): B.beam(np.array(P(i, j)) - (0, .3, 0), np.array(P(i + 1, j)) - (0, .3, 0), .2, RUST)
    for a in (0, 2.09, 4.19): B.beam((math.sin(a) * 17, 17 ** 2 / 84, math.cos(a) * 17), (math.sin(a) * 1.4, 21.5, math.cos(a) * 1.4), .4, RUST)
    B.lathe([(.1, 19.5), (1.9, 20), (1.9, 23), (.1, 23.4)], 10, PLATE, 3)
    rot(B, 'x', 38); m.add(B, 0, 27, 0); m.lathe([(11, 0), (10, 9), (8.4, 9), (8.4, 11)], 24, CONC, 6); m.lathe([(8.4, 11), (.1, 11)], 24, ROOF, 6)
    for s in (-1, 1):
        for z in (-6, 6): m.beam((s * 7, 11, z), (s * 8.5, 27, 0), 1.0, RUST)
        m.beam((s * 7, 11, -6), (s * 7, 11, 6), 1, RUST); m.beam((s * 8.5, 27, 0), (s * 2, 26, 0), 1.2, RUST)
    m.box(-2.5, 14, -9, 2.5, 26, -5, PLATE, 4, bottom=True); m.box(15, 0, -8, 33, 6, 6, BRICK, 5, top=ROOF, solid=True); m.add(rubble(22, 5, 1.6, 73), -15, 0, 9)
    m.solid = [(-10, 10, -10, 10, 11), (15, 33, -8, 6, 6), (-8.5, 8.5, -6, 6, 28)] + cells(B, 5., lambda c: c[1] > -12); m.solid = m.solid[:3] + [(a, b, c, d, h + 27, max(h + 27 - 6, (v[0] if v else 0) + 27)) for a, b, c, d, h, *v in m.solid[3:]]; return m
S['dish'] = dish()
def array():  # a wall of old receiving aerials: masts, girders, a veil of wires with cages
    m = M(); n, W, H = 9, 21, 62
    for i in range(n):
        x = (i - (n - 1) / 2) * W; h = H * (1 if i < 6 else .82); lattice(m, (x, 0, 0), (x, h, 0), 1.7, 1.2, 9, .3); m.beam((x, h * .55, 0), (x, 0, -17), .3, RUST); m.solid.append((x - 1.8, x + 1.8, -1.8, 1.8, h))
    for i in range(n - 1):
        x0, x1 = (i - (n - 1) / 2) * W, (i + 1 - (n - 1) / 2) * W; top = H * (1 if i < 5 else .82)
        for q, y in enumerate(np.arange(9, top, 7.5)):
            if i == 6 and q > 4 or i == 3 and q == 2: continue
            for z in (-.7, .7): m.beam((x0, y, z), (x1, y, z), .22, RUST)
            for k in range(5): u = x0 + (k + .5) * W / 5; m.beam((u - 1.5, y - .1, 1.6), (u + 1.5, y - .1, 1.6), .5, PLATE); m.beam((u, y, .7), (u, y, 1.6), .14, RUST)
        for k in range(1, 15): u = x0 + k * W / 15; m.beam((u, 6, -2.2), (u, top - 2, -2.2), .13, RUST)
        m.solid.append((x0, x1, -1.4, 1.8, top - 2, 8))
    m.box(-14, 0, -34, 14, 5.5, -23, BRICK, 5, top=ROOF, solid=True); return m
S['array'] = array()
def observatory():
    m = M(); m.box(-19, 0, -8, 19, 7, 8, PEEL, 5, top=ROOF, solid=True); g = np.random.default_rng(9)
    m.quad((-18, 1.5, 8.06), (18, 1.5, 8.06), (18, 5.5, 8.06), (-18, 5.5, 8.06), GLASS, U=[(0, 0), (4, 0), (4, .6), (0, .6)]); m.lathe([(11, 0), (11, 13), (10.2, 13), (10.2, 12)], 28, CONC, 6); seg = 28; R = 10.8
    for i in range(seg):
        if i in (12, 13, 14): continue  # the slit
        for j in range(8):
            if g.random() < .13 and j > 1: continue
            a, b, u, v = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg, math.pi / 2 * j / 8, math.pi / 2 * (j + 1) / 8; P = lambda q, w: (math.sin(q) * math.cos(w) * R, 13.2 + math.sin(w) * R, math.cos(q) * math.cos(w) * R); m.quad(P(a, u), P(b, u), P(b, v), P(a, v), PLATE if (i + j) % 7 else RUST, t=4)
    B = M(); B.lathe([(1.3, -5), (1.3, 7), (1.6, 7), (1.6, 8.5), (.1, 8.4)], 12, RUST, 3); rot(B, 'x', 42); m.add(B, 0, 16, 0); m.solid += [(-10, 10, -10, 10, 14), (-9, 9, -9, 9, 19), (-5.5, 5.5, -5.5, 5.5, 23.6)]; return m
S['observatory'] = observatory()
def turbine(kind):
    m = M(); H = 58; m.lathe([(2.1, 0), (1.2, H)], 14, PLATE, 5); m.box(-1.6, H - .6, -3.6, 1.6, H + 2.4, 4.2, PLATE, 3, bottom=True); hub = np.array((0, H + 1, 5.2)); m.lathe([(.1, H - .2), (1.2, H + .4), (1.2, H + 1.6), (.1, H + 2.2)], 8, RUST, 2, 0, 5.1)
    for i in range(3):
        a = 2 * math.pi * i / 3 + .35; L = 26 if (kind, i) not in ((1, 1), (2, 0), (2, 2)) else 8; d = np.array((math.sin(a), math.cos(a), 0)); s = np.array((math.cos(a), -math.sin(a), .35)); q = [hub + s * 1.1, hub - s * 1.1, hub + d * L - s * .4, hub + d * L + s * .4]
        m.quad(*q, PLATE, t=5); m.quad(*q[::-1], PLATE, t=5)
    m.solid = [(-2, 2, -2, 2, H), (-1.6, 1.6, -3.6, 5.2, H + 2.4, H - 1)]
    if kind == 2: m.quad((6, .4, 3), (8, .6, 3), (24, 1.4, 14), (23, 1.2, 15), PLATE, t=5)
    return m
S['turbineA'], S['turbineB'] = turbine(1), turbine(2)
def power():  # a coal power station: boiler house, turbine hall, three chimneys, bunker with its belt
    m = M(); m.box(-46, 0, -20, 46, 36, 6, BRICK, 7, top=ROOF, solid=True); m.box(-52, 0, 6, 52, 21, 34, CONC, 8, top=ROOF, solid=True); m.box(-30, 36, -14, 30, 44, 0, CORR, 5, top=ROOF, solid=True)
    for x0 in range(-44, 44, 15): m.quad((x0, 6, 34.06), (x0 + 11, 6, 34.06), (x0 + 11, 18, 34.06), (x0, 18, 34.06), GLASS, U=[(0, 0), (1.2, 0), (1.2, 1.2), (0, 1.2)]); m.quad((x0 + 11, 9, -20.06), (x0, 9, -20.06), (x0, 31, -20.06), (x0 + 11, 31, -20.06), GLASS, U=[(0, 0), (1.2, 0), (1.2, 2), (0, 2)])
    for x, h in ((-30, 104), (0, 104), (30, 63)):
        m.lathe([(4.6, 0), (3.2, h), (2.6, h), (2.6, h - 4)], 18, BAND if h > 70 else CONC, 22, x, -34); m.solid.append((x - 4, x + 4, -38, -30, h)); m.beam((x, 26, -20), (x, 20, -31), 3.4, PLATE, 4)
    m.add(rubble(60, 10, 4, 91, 1.6), 30, 0, -48); m.beam((46, 34, -8), (92, 4, -8), 4, CORR, 4); m.box(84, 0, -18, 104, 9, 2, CONC, 5, top=CORR, solid=True); m.solid.append((50, 66, -11, -5, 32, 18)); lattice(m, (68, 0, -8), (68, 18, -8), 2.2, 2.2, 3, .35)
    for i in range(3): x = -78; z = -20 + i * 18; m.lathe([(7, 0), (7, 11), (.1, 13)], 20, RUST, 6, x, z); m.solid.append((x - 6, x + 6, z - 6, z + 6, 12.5))
    return m
S['power'] = power()
def yard():  # a switchyard: gantries, transformers, posts
    m = M()
    for z in (-14, 0, 14):
        for x in (-24, -8, 8, 24): lattice(m, (x, 0, z), (x, 13, z), .8, .5, 4, .16)
        m.beam((-24, 13, z), (24, 13, z), .5, RUST)
        for x in range(-20, 24, 4): m.beam((x, 13, z), (x, 11, z), .16, OCHRE)
    for x in (-16, 0, 16): m.box(x - 2.4, .4, -9, x + 2.4, 4.6, -5, PLATE, 3, solid=True); [m.lathe([(.35, 4.6), (.35, 6.4), (.1, 6.4)], 6, OCHRE, 2, x + q, -7) for q in (-1.4, 0, 1.4)]; m.box(x + 2.5, .8, -8.6, x + 3.4, 4, -5.4, RUST, 2, bottom=True)
    m.solid += [(-24.8, 24.8, z - .6, z + .6, 13.4, 12.4) for z in (-14, 0, 14)]; return m
S['yard'] = yard()
def ship():
    m = M(); L = 46; st = [(-L, 1.2, 0), (-L + 8, 6.6, 0), (-20, 8, 0), (20, 8, 0), (L - 12, 5.4, .6), (L, .4, 2.2)]
    for (z0, w0, u0), (z1, w1, u1) in zip(st, st[1:]):
        for s in (-1, 1):
            a = [(s * w0 * .55, -4 + u0, z0), (s * w1 * .55, -4 + u1, z1), (s * w1, 6 + u1, z1), (s * w0, 6 + u0, z0)]; a = a if s > 0 else a[::-1]; m.quad(*a[::-1], RUST, t=7)
        m.quad((-w0, 5 + u0, z0), (-w1, 5 + u1, z1), (w1, 5 + u1, z1), (w0, 5 + u0, z0), PLATE, t=5)
    m.box(-6.4, 5, -38, 6.4, 10, -20, PEEL, 4, top=RUST); m.box(-5, 10, -36, 5, 14, -23, PEEL, 4, top=RUST); m.box(-6.6, 14, -30, 6.6, 17, -24, GLASS, 5, top=RUST); m.lathe([(1.8, 14), (1.6, 21)], 12, BAND, 8, 0, -34)
    for z in (-10, 6, 22): m.box(-5, 5, z - 5, 5, 6.4, z + 5, CORR, 3)
    for z in (-2, 14): lattice(m, (0, 5, z), (0, 20, z), .7, .4, 5, .22); m.beam((0, 8, z), (7, 18, z + 2), .3, RUST)
    rot(m, 'z', 13); rot(m, 'x', -3); m.solid = [(-8.5, 8.5, -L + 3, L - 8, 6), (-7, 6, -38, -20, 13), (-6, 4, -36, -22, 17)]; return m
S['ship'] = ship()
def crane():
    m = M(); lattice(m, (0, 0, 0), (0, 52, 0), 1.1, 1.1, 14, .2, OCHRE); lattice(m, (0, 52, 0), (0, 61, 0), 1.1, .2, 2, .2, OCHRE)
    for i in range(16): a, b = 1 + i * 2.8, 3.8 + i * 2.8; y = lambda q: 53 - max(0, q - 30) * .5; m.beam((a, y(a), -.8), (b, y(b), -.8), .2, OCHRE); m.beam((a, y(a), .8), (b, y(b), .8), .2, OCHRE); m.beam(((a + b) / 2, y((a + b) / 2) + 1.7, 0), (b, y(b), .8), .13, OCHRE); m.beam(((a + b) / 2, y((a + b) / 2) + 1.7, 0), (a, y(a), -.8), .13, OCHRE)
    m.beam((-14, 53, 0), (0, 53, 0), 1.1, OCHRE); m.box(-15, 50.6, -1.4, -10, 53, 1.4, CONC, 3, bottom=True); m.beam((0, 61, 0), (28, 54.6, 0), .12, RUST); m.beam((0, 61, 0), (-12, 53.6, 0), .12, RUST); m.box(-1, 50, 1, 1, 52.4, 3, GLASS, 3, bottom=True); m.beam((22, 52, 0), (22, 20, 0), .08, RUST); m.box(-3.4, 0, -3.4, 3.4, 1.4, 3.4, CONC, 3)
    m.solid = [(-1.3, 1.3, -1.3, 1.3, 58), (-15, 30, -1.1, 1.1, 54.5, 50.5)]; return m
S['crane'] = crane()
def stadium():
    m = M(); g = np.random.default_rng(4); seg = 44; cut = np.where(np.isin(np.arange(seg), (9, 10, 11, 30)), 3, 99); m.lathe([(33, .4), (46, 9), (46, 11), (56, 19)], seg, MOSS, 6, inside=True, cut=cut); m.lathe([(57, 0), (57, 21), (56, 21), (56, 19)], seg, CONC, 8, cut=cut)
    for i in range(seg):
        if cut[i] < 9: continue
        a = 2 * math.pi * i / seg; p = np.array((math.sin(a), 0, math.cos(a))); m.beam(p * 58.4, p * 58.4 + (0, 24, 0), .9, CONC)
        if g.random() < .6: b = a + 2 * math.pi / seg; q = np.array((math.sin(b), 0, math.cos(b))); m.quad(p * 60 + (0, 24, 0), q * 60 + (0, 24, 0), q * 45 + (0, 27, 0), p * 45 + (0, 27, 0), CORR, t=5)
    m.p = [p * (1.35, 1, 1) for p in m.p]
    for x, z in ((-70, -52), (70, -52), (-70, 52), (70, 52)): lattice(m, (x, 0, z), (x, 40, z), 1.4, .8, 8, .24); m.box(x - 4, 40, z - .5, x + 4, 46, z + .5, GLASS, 3, bottom=True); m.solid.append((x - 1.5, x + 1.5, z - 1.5, z + 1.5, 46))
    for i in range(seg):
        if cut[i] < 9: continue
        a = 2 * math.pi * (i + .5) / seg
        for r, h in ((38, 6), (45, 12), (54, 22)): x, z = math.sin(a) * r * 1.35, math.cos(a) * r; m.solid.append((x - 5, x + 5, z - 4, z + 4, h))
    return m
S['stadium'] = stadium()
def gondola():  # a stay of the cable car: post, wheels, and the cabin beside it
    m = M(); lattice(m, (0, 0, 0), (0, 22, 0), 1.6, .7, 6, .24); m.beam((-5, 22, 0), (5, 22, 0), .5, RUST); m.solid = [(-1.5, 1.5, -1.5, 1.5, 22.4)]; return m
S['stay'] = gondola()
m = M(); m.box(-1.5, -5.2, -2.2, 1.5, -4.2, 2.2, OCHRE, 3, bottom=True); m.box(-1.45, -4.2, -2.15, 1.45, -2.9, 2.15, GLASS, 4, bottom=True); m.box(-1.5, -2.9, -2.2, 1.5, -2.6, 2.2, RUST, 3); m.beam((0, -2.6, 0), (0, 0, 0), .2, RUST); m.solid = [(-1.5, 1.5, -2.2, 2.2, -2.6, -5.2)]; S['cabin'] = m
m = M(); m.lathe([(3.4, 0), (2.4, 5), (2.4, 25), (8.5, 32), (8.5, 38), (.1, 40)], 24, CONC, 7); m.solid = [(-2.6, 2.6, -2.6, 2.6, 26), (-7.5, 7.5, -7.5, 7.5, 39, 28)]; S['mushroom'] = m
# ---- small things
def lamp(kind):
    m = M(); m.lathe([(.2, 0), (.2, .8), (.1, .8), (.07, 8)], 6, RUST, 2)
    for s in ((-1, 1) if kind == 0 else (1,)):
        a = (0, 8, 0)
        for q in np.linspace(.2, 1, 5): b = (s * 2.1 * q, 8 + 1.1 * math.sin(q * 2.2), 0); m.beam(a, b, .1, RUST); a = b
        m.box(a[0] - .55, a[1] - .2, -.2, a[0] + .55, a[1], .2, PLATE, 1, bottom=True)
    return rot(m, 'z', 0 if kind == 0 else 11)
S['lampA'], S['lampB'] = lamp(0), lamp(1)
m = M(); m.box(-1, .42, -.25, 1, .5, .25, PEEL, 1, bottom=True); m.box(-1, .7, .25, 1, 1.05, .31, PEEL, 1, bottom=True); [m.box(x - .06, 0, -.22, x + .06, .72, .28, RUST, 1) for x in (-.8, .8)]; S['bench'] = m
m = M(); m.box(-2.2, 0, -1.6, 2.2, 2.6, 1.6, OCHRE, 3, top=RUST, solid=True); m.box(-2.6, 2.6, -1.6, 2.6, 2.8, 2.9, CORR, 2, bottom=True); m.quad((-1.8, 1, 1.66), (1.8, 1, 1.66), (1.8, 2.2, 1.66), (-1.8, 2.2, 1.66), ROOF, t=2); S['kiosk'] = m
m = M(); [m.beam((x, 0, z), (x * .9, 3, 0), .12, RUST) for x in (-2.4, 2.4) for z in (-1, 1)]; m.beam((-2.3, 3, 0), (2.3, 3, 0), .12, RUST); [(m.beam((x - .25, 3, 0), (x - .25, .6, d), .04, RUST), m.beam((x + .25, 3, 0), (x + .25, .6, d), .04, RUST), m.box(x - .3, .55, d - .15, x + .3, .62, d + .15, PEEL, 1, bottom=True)) for x, d in ((-1.1, .5), (1.1, -.3))]; S['swing'] = m
m = M(); [m.beam((x, 0, z), (x, 3, z), .12, OCHRE) for x in (-.8, .8) for z in (-.8, .8)]; m.box(-.9, 1.9, -.9, .9, 2, .9, RUST, 1, bottom=True); m.quad((-.45, 2, .9), (-.45, .3, 4), (.45, .3, 4), (.45, 2, .9), PLATE, t=2); m.lathe([(2.4, 3), (.1, 4.2)], 4, OLIVE, 2); m.lathe([(1.5, .25), (1.5, .35), (.1, .4)], 10, OCHRE, 2, 4.4, -1.5); S['slide'] = m
m = M(); [m.lathe([(.32, 0), (.32, .95), (.05, .95)], 8, [RUST, OCHRE, OLIVE][i % 3], 1, x, z) for i, (x, z) in enumerate(((0, 0), (.75, .1), (.3, .7), (-.7, .5), (1.4, .8)))]; B = M(); B.lathe([(.32, 0), (.32, .95), (.05, .95)], 8, RUST, 1); rot(B, 'x', 90); m.add(B, -1.2, .32, -.6); S['barrels'] = m
m = M(); [m.lathe([(.45, y), (.52, y + .12), (.45, y + .24), (.25, y + .22)], 9, ROOF, 1, x, z) for x, z, n in ((0, 0, 5), (1, .2, 3), (.4, .95, 4), (-.9, .7, 2)) for y in np.arange(n) * .24]; S['tyres'] = m
m = M(); [m.box(-1.2 + i * 2.7, 0, -.35, 1.2 + i * 2.7, .3, .35, CONC, 2) or m.box(-1.2 + i * 2.7, .3, -.14, 1.2 + i * 2.7, 1, .14, CONC, 2) for i in (-1, 0, 1)]; S['block'] = m
m = M(); [m.box(-2 , 0, z - .1, 2, 2.6, z + .1, CONC, 2) if z < 0 else None for z in (-1.1,)]; m.box(-2.3, 2.6, -1.3, 2.3, 2.8, 1.2, CORR, 2, bottom=True); [m.beam((x, 0, 1), (x, 2.6, 1), .12, RUST) for x in (-2, 2)]; m.box(-1.6, .4, -.9, 1.6, .5, -.4, PEEL, 1, bottom=True); m.solid = [(-2, 2, -1.2, -1, 2.6)]; S['stop'] = m
m = M(); [m.lathe([(.9, 0), (.9, 5.5)], 12, CONC, 3) for _ in (0,)]; rot(m, 'x', 90, (0, 0, 0)); m.p = [p + (0, .9, 0) for p in m.p]; q = M().add(m); m.add(q, 1.9, 0, .5); m.add(q, .95, 1.6, .2); m.solid = [(-.9, 2.8, 0, 5.5, 1.8)]; S['pipes'] = m
m = M(); m.box(-1.25, .7, -4, 1.25, 1, 4, RUST, 3, bottom=True); m.box(-1.2, 1, 1.9, 1.2, 2.7, 3.9, OLIVE, 2.5, top=RUST); m.quad((-1, 1.8, 3.96), (1, 1.8, 3.96), (1, 2.5, 3.96), (-1, 2.5, 3.96), GLASS, t=3); m.box(-1.25, 1, -4, 1.25, 1.9, 1.6, PLATE, 3, top=RUST); [m.box(x - .18, 0, z - .5, x + .18, 1, z + .5, ROOF, 1) for x in (-1.1, 1.1) for z in (-2.9, -1.8, 2.8)]; m.solid = [(-1.25, 1.25, -4, 4, 2.7)]; S['lorry'] = m
m = M(); [m.beam((x, 0, 0), (x, 6.6, 0), .3, RUST) for x in (-9, 9)]; m.beam((-9, 6.4, 0), (9, 6.4, 0), .35, RUST); m.box(-6, 5.4, .2, -.5, 7.6, .3, PLATE, 3, bottom=True); m.box(.8, 5.4, .2, 6, 7.6, .3, CORR, 3, bottom=True); m.solid = [(-9.3, -8.7, -.3, .3, 6.6), (8.7, 9.3, -.3, .3, 6.6), (-9, 9, -.3, .4, 7.6, 5.4)]; S['gantry'] = m
# ---- the wood: bare old trees, scrub, fallen trunks (surfaces 0/1 = boughs, 2 = bark)
def limb(m, a, b, wa, wb):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; d /= np.linalg.norm(d); e = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); e /= np.linalg.norm(e); f = np.cross(d, e); c = [e * math.sin(q) + f * math.cos(q) for q in (0, 2.09, 4.19)]
    for i in range(3): j = (i + 1) % 3; m.quad(a + c[j] * wa, a + c[i] * wa, b + c[i] * wb, b + c[j] * wb, 2, U=[(0, 0), (.4, 0), (.4, .5), (0, .5)])
def gnarl(seed, h, lean, depth=4):
    g = np.random.default_rng(seed); m = M()
    def grow(p, d, L, w, k):
        n = 3 if k == depth else 2
        for _ in range(n): d = d + g.normal(0, .2, 3) + (0, .06, 0); d /= np.linalg.norm(d); q = p + d * L / n; limb(m, p, q, w, w * .84); p = q; w *= .84
        if k == 0: return
        for i in range(3 if k > 1 else 2):
            a = g.uniform(0, 6.28); e = d * .7 + np.array((math.sin(a), g.uniform(-.15, .5), math.cos(a))) * .85; grow(p, e / np.linalg.norm(e), L * g.uniform(.55, .78), w * .62, k - 1)
    grow(np.zeros(3), np.array((lean, 1, .1)), h * .4, h * .036, depth); return m
def bush(seed, r, n):
    g = np.random.default_rng(seed); m = M()
    for i in range(n): a = i * 2.4; e = np.array((math.sin(a), g.uniform(.5, 1.5), math.cos(a))); e /= np.linalg.norm(e); s = np.cross(e, (0, 1, 0)); s /= np.linalg.norm(s); L = r * g.uniform(.8, 1.3); W = L * .5; b = np.array((math.sin(a), 0, math.cos(a))) * r * .15; m.quad(b - s * W, b + s * W, b + e * L + s * W, b + e * L - s * W, int(g.integers(0, 2)), U=[(0, 0), (1, 0), (1, 1), (0, 1)])
    return m
def twigs(seed, r):
    g = np.random.default_rng(seed); m = M()
    for i in range(11):
        a = i * 2.4; p = np.zeros(3); d = np.array((math.sin(a) * .7, 1, math.cos(a) * .7)); w = .035
        for _ in range(3): d = d + g.normal(0, .35, 3); d[1] = abs(d[1]); d /= np.linalg.norm(d); q = p + d * r * .42; limb(m, p, q, w, w * .6); p = q; w *= .6
    return m
def fallen():
    m = gnarl(31, 11, .0, 2); rot(m, 'x', 84); m.p = [p + (0, .45, 0) for p in m.p]; m.lathe([(.7, 0), (.45, 1.1)], 7, 2, 2, 1.6, -1.4); return m
W = {'gnarlA': gnarl(3, 13, .1, 3), 'gnarlB': gnarl(8, 10, .5, 3), 'gnarlC': gnarl(17, 16, -.15, 3), 'bushA': bush(1, 1.7, 7), 'bushB': bush(5, 2.6, 8), 'scrub': twigs(2, 1.9), 'fallen': fallen()}

# what marks a place worth looking at
def capsule_down():
    m = M(); B = M(); B.lathe([(.1, 0), (2.6, .5), (2.9, 1.2), (1.1, 4.2), (.1, 4.4)], 16, ROOF, 3); rot(B, 'z', 24); m.add(B, 0, .2, 0); m.box(-.7, 1.6, 1.7, .7, 2.9, 2.3, GLASS, 2, bottom=True); g = np.random.default_rng(12); P = lambda i, j: (7 + math.sin(2 * math.pi * i / 24) * j * 2.1, .25 + 2.4 * math.sin(j / 4 * 2.6) * (.6 + .4 * math.sin(i * 2.1 + j)), -5 + math.cos(2 * math.pi * i / 24) * j * 1.8)
    for i in range(24):
        for j in range(4): m.quad(P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), BAND, U=[(.3, (.1 if i // 3 % 2 else .6)), (.4, (.1 if i // 3 % 2 else .6)), (.4, (.14 if i // 3 % 2 else .64)), (.3, (.14 if i // 3 % 2 else .64))])
    for i in range(0, 24, 3): m.beam((1, 4, 0), P(i, 4), .05, RUST)
    m.solid = [(-2.6, 2.6, -2.6, 2.6, 3.6)]; return m
S['lander'] = capsule_down()
def balloon():
    m = M(); m.lathe([(.1, 15.4), (2.2, 16.6), (4.2, 19), (4.8, 22), (4, 25), (2, 27), (.1, 27.6)], 20, BAND, 24); [m.beam((math.sin(a) * 2.2, 0, math.cos(a) * 2.2), (math.sin(a) * .5, 15.7, math.cos(a) * .5), .06, PLATE) for a in (0, 2.1, 4.2)]; m.box(-.8, 13.6, -.8, .8, 14.8, .8, PLATE, 1, bottom=True); m.box(-1.8, 0, -1.2, 1.8, 1.6, 1.2, OCHRE, 2); m.lathe([(1.2, 0), (1.2, 1)], 10, RUST, 2, 3.6, 1); m.solid = [(-1.8, 1.8, -1.2, 1.2, 1.6), (-4, 4, -4, 4, 27, 16)]; return m
S['balloon'] = balloon()
def camp():
    m = M()
    for x, L in ((-4.4, OCHRE), (4.6, OLIVE)): [m.quad(*q, L, t=3) for q in (((x - 2.6, 0, 3), (x, 3, 3), (x, 3, -3), (x - 2.6, 0, -3)), ((x, 3, 3), (x + 2.6, 0, 3), (x + 2.6, 0, -3), (x, 3, -3)))]; m.tri([(x - 2.6, 0, -3), (x, 3, -3), (x + 2.6, 0, -3)], [(0, 0), (.5, 1), (1, 0)], L)
    lattice(m, (0, 0, -5), (0, 14, -5), .8, .4, 6, .14, BAND); [m.box(x - .7, 13.6, -5.4, x + .7, 14.8, -5.1, GLASS, 1, bottom=True) for x in (-1.1, 1.1)]
    for i, (x, z) in enumerate(((0, 2), (1, 2.3), (.4, 3.2), (-1.3, 1.4))): m.box(x - .45, 0, z - .35, x + .45, .7, z + .35, [OCHRE, PLATE][i % 2], 1)
    m.solid = [(-.9, .9, -5.9, -4.1, 14.5)]; return m
S['camp'] = camp()
def heli():  # a small rescue helicopter that came down long ago
    m = M(); B = M(); B.lathe([(.1, -3.4), (1, -3), (1.5, -1.4), (1.6, .6), (.8, 2.4), (.35, 3.2), (.28, 8.4), (.1, 8.6)], 12, OCHRE, 4); rot(B, 'x', 90); m.add(B, 0, 1.6, 0); m.box(-.12, 1.5, 7.6, .12, 4.4, 8.6, OCHRE, 2, bottom=True); m.box(-1.1, 1.7, -3, 1.1, 2.9, -1.5, GLASS, 3); m.box(-.4, 3, -.8, .4, 3.7, .8, RUST, 1)
    for a, L in ((.5, 6.6), (3.5, 5.2), (2.1, 2.2)): d = np.array((math.sin(a), -.12, math.cos(a))); m.beam((0, 3.7, 0), np.array((0, 3.7, 0)) + d * L, .3, PLATE)
    [m.beam((x, .15, -2.6), (x, .15, 2.2), .14, RUST) for x in (-1.5, 1.5)]; rot(m, 'z', 14); m.p = [p + (0, .3, 0) for p in m.p]; m.solid = [(-1.7, 1.7, -3.2, 3, 3.4)]; return m
S['heli'] = heli()
def ropeway():  # the cable car up the ridge, due north from its foot: made for this very slope
    sys.path.insert(0, HERE); from land import CELL, N, ORG, grid, smooth_town
    LZ, LX = np.mgrid[0:N, 0:N].astype(np.float32); LX = (LX - ORG[0]) * CELL; LZ = (LZ - ORG[1]) * CELL; H = smooth_town(grid(f'{R}/hills-dem.tif'), LX, LZ); X, Z0, Z1 = -330, -580, -905
    at = lambda z: float(H[int(round(z / CELL)) + ORG[1], int(round(X / CELL)) + ORG[0]]); y0 = at(Z0); m = M(); Z = [Z0, -640, -710, -780, -845, Z1]; top = []
    for i, z in enumerate(Z):
        y = at(z) - y0; h = 11 if i in (0, 5) else 24; z -= Z0
        if i in (0, 5): m.box(-9, y - 4, z - 9, 9, y + 8, z + 9, CONC, 5, top=ROOF, solid=True); m.box(-8, y + 8, z - 8 + 3 * (i == 0), 8, y + 14, z + 8 - 11 * (i == 5), CORR, 4, top=RUST); m.quad((-7, y + 2, z + 9.05), (7, y + 2, z + 9.05), (7, y + 6, z + 9.05), (-7, y + 6, z + 9.05), GLASS, U=[(0, 0), (2, 0), (2, 1), (0, 1)])
        else: lattice(m, (0, y - 3, z), (0, y + h, z), 1.8, .8, 7, .26); m.beam((-5, y + h, z), (5, y + h, z), .5, RUST); m.solid.append((-1.6, 1.6, z - 1.6, z + 1.6, y + h))
        top.append(np.array((0, y + h, z)))
    for s in (-1, 1):
        for i, (a, b) in enumerate(zip(top, top[1:])):
            if s == 1 and i == 3: q = a + (4.5, 0, 0); m.beam(q, q + (1, -22, -6), .12, RUST); continue  # torn
            f = lambda t: a + (b - a) * t + np.array((s * 4.5, -4 * t * (1 - t) * 5, 0))
            for k in range(8): m.beam(f(k / 8), f((k + 1) / 8), .13, RUST)
            if (s, i) in ((-1, 1), (-1, 3), (1, 2)): m.add(S['cabin'], *f(.45), solid=False); c = f(.45); m.solid.append((c[0] - 1.5, c[0] + 1.5, c[2] - 2.2, c[2] + 2.2, c[1] - 2.6, c[1] - 5.2))
    return m
S['ropeway'] = ropeway()
