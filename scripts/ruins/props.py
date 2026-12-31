"""Builds the things of the ruined city: public/ruins/props.bin.gz + props.json (run with python3 -I props.py; needs bpy). Metres, y up, front = +z.
Library shapes (see textures.py) scaled and dressed in the worn surfaces; the reactor block, cooling towers, chimney, wheel, fences, poles, rubble, trees are made here."""
import bpy, gzip, json, math, os, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); R = '/home/claude/ruins'; OUT = f'{HERE}/../../public/ruins'
rng = np.random.default_rng(11)
WIN, BAL, PANEL, TILE, OCHRE, ROOF, CONC, REBAR, MOSS, CORR, RUST, PLATE, BRICK, PEEL, GLASS, BAND, CORE, BOX, OLIVE = 0, 4, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23
class M:
    def __init__(s): s.p, s.n, s.u, s.l, s.solid = [], [], [], [], []
    def tri(s, P, U, L, N=None):
        P = np.asarray(P, float); n = np.cross(P[1] - P[0], P[2] - P[0]); k = np.linalg.norm(n)
        if k < 1e-9: return
        s.p.append(P); s.n.append(np.tile(n / k, (3, 1)) if N is None else np.asarray(N, float)); s.u.append(np.asarray(U, float)); s.l.append(L)
    def quad(s, a, b, c, d, L, U=None, t=4.0):  # counter-clockwise seen from outside
        P = [np.asarray(v, float) for v in (a, b, c, d)]
        if U is None: n = np.cross(P[1] - P[0], P[2] - P[0]); U = [plan(v, n, t) for v in P]
        s.tri([P[0], P[1], P[2]], [U[0], U[1], U[2]], L); s.tri([P[0], P[2], P[3]], [U[0], U[2], U[3]], L)
    def box(s, x0, y0, z0, x1, y1, z1, L, t=4.0, top=None, bottom=False, solid=False):
        s.quad((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1), L, t=t); s.quad((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0), L, t=t)
        s.quad((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1), L, t=t); s.quad((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0), L, t=t)
        s.quad((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0), L if top is None else top, t=t)
        if bottom: s.quad((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), L, t=t)
        if solid: s.solid.append((x0, x1, z0, z1, y1))
    def beam(s, a, b, w, L, t=2.0):
        a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; d /= np.linalg.norm(d); e = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); e /= np.linalg.norm(e); f = np.cross(d, e); q = [(-1, -1), (1, -1), (1, 1), (-1, 1)]; c = [(e * i + f * j) * w / 2 for i, j in q]
        for i in range(4): j = (i + 1) % 4; s.quad(a + c[j], a + c[i], b + c[i], b + c[j], L, t=t)
    def lathe(s, prof, seg, L, t=4.0, cx=0, cz=0, inside=False, a0=0, cut=None):  # prof: (radius, y)
        A = [a0 + 2 * math.pi * i / seg for i in range(seg + 1)]; run = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(prof, prof[1:])])]; rr = max(r for r, _ in prof); around = max(1, round(2 * math.pi * rr / t))
        for k in range(len(prof) - 1):
            (r0, y0), (r1, y1) = prof[k], prof[k + 1]; nn = np.array([y1 - y0, r0 - r1]); nn = nn / max(np.linalg.norm(nn), 1e-9)
            for i in range(seg):
                if cut is not None and y1 > cut[i % seg]: continue
                P = [(cx + r * math.sin(a), y, cz + r * math.cos(a)) for r, y, a in ((r0, y0, A[i]), (r0, y0, A[i + 1]), (r1, y1, A[i + 1]), (r1, y1, A[i]))]; N = [np.array((nn[0] * math.sin(a), nn[1], nn[0] * math.cos(a))) for a in (A[i], A[i + 1], A[i + 1], A[i])]
                U = [(i / seg * around, run[k] / t), ((i + 1) / seg * around, run[k] / t), ((i + 1) / seg * around, run[k + 1] / t), (i / seg * around, run[k + 1] / t)]; o = [(0, 1, 2), (0, 2, 3)] if not inside else [(0, 2, 1), (0, 3, 2)]
                for q in o: s.tri([P[j] for j in q], [U[j] for j in q], L, [N[j] * (-1 if inside else 1) for j in q])
    def add(s, o, x=0, y=0, z=0, k=1.0, turn=0, solid=True):
        c, d = math.cos(turn), math.sin(turn); T = np.array([[c, 0, d], [0, 1, 0], [-d, 0, c]])
        for P, N, U, L in zip(o.p, o.n, o.u, o.l): s.p.append(P @ T.T * k + (x, y, z)); s.n.append(N @ T.T); s.u.append(U); s.l.append(L)
        if solid:
            for x0, x1, z0, z1, h in o.solid:
                q = [(np.array((a, 0, b)) @ T.T) * k for a in (x0, x1) for b in (z0, z1)]; s.solid.append((min(v[0] for v in q) + x, max(v[0] for v in q) + x, min(v[2] for v in q) + z, max(v[2] for v in q) + z, h * k + y))
        return s
    def bounds(s): P = np.concatenate(s.p); return P.min(0), P.max(0)
def plan(v, n, t):
    a = np.abs(n); return (v[0] / t, -v[2] / t) if a[1] >= a[0] and a[1] >= a[2] else ((v[0] * (1 if n[2] > 0 else -1) / t, v[1] / t) if a[2] >= a[0] else (-v[2] * (1 if n[0] > 0 else -1) / t, v[1] / t))
def grab(names, pick, k=1.0, centre=True, plan_t=None, unit=None):
    """Blender objects -> M. pick(material name, uv centre) -> surface, None = leave out. plan_t: laid on anew, m a tile."""
    m = M(); dg = bpy.context.evaluated_depsgraph_get()
    for o in bpy.data.objects:
        if o.type != 'MESH' or (names and o.name not in names) or 'colonly' in o.name: continue
        me = o.evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); W = np.array(o.matrix_world); uv = me.uv_layers.active.data if me.uv_layers.active else None; NM = np.linalg.inv(W[:3, :3]).T; cn = me.corner_normals
        for t in me.loop_triangles:
            mat = me.materials[t.material_index].name if len(me.materials) and me.materials[t.material_index] else ''; U = np.array([uv[i].uv[:] for i in t.loops]) if uv else np.zeros((3, 2)); L = pick(mat, U.mean(0))
            if L is None: continue
            P = np.array([W[:3, :3] @ np.array(me.vertices[i].co) + W[:3, 3] for i in t.vertices]); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1) * k; N = np.array([NM @ np.array(cn[i].vector) for i in t.loops]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); N = np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1)
            if plan_t: g = np.cross(P[1] - P[0], P[2] - P[0]); U = np.array([plan(v, g, plan_t) for v in P])
            m.tri(P, U, L, N)
    lo, hi = m.bounds()
    if centre: c = np.array([(lo[0] + hi[0]) / 2, max(lo[1], -.5 * k) if centre != 'floor' else lo[1], (lo[2] + hi[2]) / 2]); m.p = [p - c for p in m.p]
    return m
def solid_all(m, inset=0, h=None): lo, hi = m.bounds(); m.solid = [(lo[0] + inset, hi[0] - inset, lo[2] + inset, hi[2] - inset, h or hi[1])]; return m
def ring(m, r, th, h, n=20, h2=None):
    for i in range(n): a = 2 * math.pi * (i + .5) / n; w = math.pi * r / n * .95; hx = abs(math.cos(a)) * w + abs(math.sin(a)) * th; hz = abs(math.sin(a)) * w + abs(math.cos(a)) * th; x, z = math.sin(a) * r, math.cos(a) * r; m.solid.append((x - hx, x + hx, z - hz, z + hz, h if h2 is None else h2[i]))
S = {}
# ---------------------------------------------------------------- library shapes
bpy.ops.wm.open_mainfile(filepath=f'{R}/Soviet_Panel_Apartment_House_3D/spah9lvl.blend'); S['panel'] = solid_all(grab(None, lambda m, u: PANEL, .0857), 0, 26.4)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.wm.obj_import(filepath=f'{R}/residential-building-lowpoly-apartment-block/source/x/my_panel16_14.obj')
def tall(m, u):
    for k, v in (('my16wins', WIN), ('balkons', BAL), ('whiteplitka', TILE), ('dombok', TILE), ('podezd', OCHRE), ('krisha', ROOF), ('blackplitka', ROOF), ('door', RUST), ('mysorn', RUST)):
        if k in m: return v
    return PLATE
S['tall'] = solid_all(grab(None, tall, 1.0, 'floor')); S['tall'].solid = [(-36, 36, -9.5, 7.5, 46.5)]
def unf(m, u):  # the atlas of 'Unfinished Buildings' by colour -> our surfaces
    x, y = u[0] % 1, u[1] % 1
    if y > .5: return CONC if x < .33 else REBAR if x < .66 else RUST
    return BRICK if x < .33 else PEEL if x < .66 else RUST if x < .78 else CONC
for n, k in ((2, 1.35), (4, 1.5), (5, 1.4), (7, 1.5), (8, 1.4)):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'{R}/unf/UnityFBX/Structures_{n}.fbx'); S[f'shell{n}'] = solid_all(grab([f'Structures_{n}'], unf, k, 'floor', 5.0), .4)
bpy.ops.wm.open_mainfile(filepath=f'{R}/oga_industrial_a52_version_0/OGA_industrial_a52_version/industrial_final_cycles.blend')
def ind(m, u):
    for k, v in (('container_2', BOX), ('concrete', CONC), ('brick', BRICK), ('struct_wall', CONC), ('metal_rust', RUST), ('red_metal', RUST), ('metal_orange', RUST), ('metal_plates', PLATE), ('container', CORR), ('duct', PLATE), ('scratchy', CORR), ('dirty', RUST), ('wire', RUST), ('ventx', GLASS)):
        if k in m: return v
    return PLATE
G = lambda n, k=1.0: grab([n], ind, k, True, 4.0)
S['mast'] = G('tower_mat', 2.2); S['mast'].solid = [(-1.6, 1.6, -1.6, 1.6, 84)]
S['watch'] = G('tower_2_mat', 1.0); S['watch'].solid = [(-5, 5, -5, 5, 24.5)]
S['silos'] = solid_all(G('big_tank_mat', 1.7), 1); S['stack'] = G('smokestack_mat', 2.3); S['stack'].solid = [(-4.2, 4.2, -4.2, 4.2, 70)]
S['hangar'] = solid_all(G('garage_mat', 1.5), .5); m = M(); [m.quad(*q, BOX, U=[(0, 0), (1, 0), (1, 1), (0, 1)]) for q in (((-6, 0, 1.25), (6, 0, 1.25), (6, 2.7, 1.25), (-6, 2.7, 1.25)), ((6, 0, -1.25), (-6, 0, -1.25), (-6, 2.7, -1.25), (6, 2.7, -1.25)))]; m.quad((6, 0, 1.25), (6, 0, -1.25), (6, 2.7, -1.25), (6, 2.7, 1.25), CORR, t=3); m.quad((-6, 0, -1.25), (-6, 0, 1.25), (-6, 2.7, 1.25), (-6, 2.7, -1.25), CORR, t=3); m.quad((-6, 2.7, 1.25), (6, 2.7, 1.25), (6, 2.7, -1.25), (-6, 2.7, -1.25), CORR, t=3); S['container'] = solid_all(m); S['capsule'] = solid_all(G('tank_capsule_mat', 2.0), 1); S['tank'] = solid_all(G('tank_mat', 2.0), .4)
S['sphere'] = M().add(G('tank_sphere_mat', 2.8), 0, 6.5, 0).add(G('tank_sphere_holder_mat', 2.8)); solid_all(S['sphere'], 1.5)
bpy.ops.wm.open_mainfile(filepath=f'{R}/factory.blend'); f = grab(None, lambda m, u: BRICK, 6.0, 'floor', 5.0)
for i, (p, n) in enumerate(zip(f.p, f.n)):  # its walls: glazing in the lower band, brick above; the chimneys bare concrete
    y = p[:, 1].mean(); f.l[i] = CONC if p[:, 1].max() > 27 else ROOF if n[:, 1].mean() > .6 else GLASS if 3 < y < 14 else BRICK
    if f.l[i] == GLASS: f.u[i] = f.u[i] * .5
S['plant'] = f; lo, hi = f.bounds(); f.solid = [(lo[0], hi[0], lo[2], hi[2], 12), (-1, 43, -19, 19, 24), (-40, -30, -16, -8, 72), (-24, -14, -16, -8, 72)]; P = np.concatenate(f.p); print('plant', lo, hi)
top = P[P[:, 1] > 50]; mid = P[(P[:, 1] > 17) & (P[:, 1] < 30)]; print('stacks', top[:, 0].min(), top[:, 0].max(), top[:, 2].min(), top[:, 2].max(), 'mid', mid.min(0), mid.max(0))
# ---------------------------------------------------------------- the 3ds of the reactor core
def core():
    b = open(f'{R}/media/reactor.3ds', 'rb').read(); m = M(); V = F = UV = None
    def walk(a, e):
        nonlocal V, F, UV
        while a < e - 6:
            i = int.from_bytes(b[a:a + 2], 'little'); n = int.from_bytes(b[a + 2:a + 6], 'little'); q = a + 6
            if i in (0x4d4d, 0x3d3d, 0x4100): walk(q, a + n)
            elif i == 0x4000: q = b.index(0, q) + 1; V = F = UV = None; walk(q, a + n); emit()
            elif i == 0x4110: k = int.from_bytes(b[q:q + 2], 'little'); V = np.frombuffer(b, '<f4', k * 3, q + 2).reshape(-1, 3)
            elif i == 0x4120: k = int.from_bytes(b[q:q + 2], 'little'); F = np.frombuffer(b, '<u2', k * 4, q + 2).reshape(-1, 4)[:, :3]
            elif i == 0x4140: k = int.from_bytes(b[q:q + 2], 'little'); UV = np.frombuffer(b, '<f4', k * 2, q + 2).reshape(-1, 2)
            a += max(n, 6)
    def emit():
        if V is None or F is None: return
        for t in F: m.tri(np.stack([V[t][:, 0], V[t][:, 2], -V[t][:, 1]], 1), UV[t] if UV is not None else np.zeros((3, 2)), CORE)
    walk(0, len(b)); lo, hi = m.bounds(); k = 26 / max(hi[0] - lo[0], hi[2] - lo[2]); c = np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); m.p = [(p - c) * k for p in m.p]; print('core', len(m.p), 'tris', (hi - lo) * k); return m
CORE_M = core()
# ---------------------------------------------------------------- made here
def rubble(n, r, h, seed, big=1.0):
    g = np.random.default_rng(seed); m = M()
    for _ in range(n):
        a, d = g.uniform(0, 6.28), r * math.sqrt(g.random()); y = h * (1 - d / r) * g.uniform(.3, 1); w = np.array(g.uniform(.4, 2.6, 3)) * big * (1, .35, 1); q = np.linalg.qr(g.normal(size=(3, 3)))[0]
        if np.linalg.det(q) < 0: q[:, 0] *= -1
        b = M(); b.box(-w[0] / 2, -w[1] / 2, -w[2] / 2, w[0] / 2, w[1] / 2, w[2] / 2, [CONC, REBAR, MOSS, BRICK][g.integers(0, 4)], 3.0, bottom=True); q = np.eye(3) * .4 + q * .6 if False else q
        for p, nn, u, l in zip(b.p, b.n, b.u, b.l): m.p.append(p @ q.T + (math.sin(a) * d, y, math.cos(a) * d)); m.n.append(nn @ q.T); m.u.append(u); m.l.append(l)
    return m
S['rubble'] = rubble(46, 7, 2.2, 3); S['rubble'].solid = []; S['heap'] = rubble(90, 14, 6.5, 5, 1.7); S['heap'].solid = [(-7, 7, -7, 7, 2.6)]
def cooling(broken):
    m = M(); H = 108; prof = [(math.sqrt(1 + ((y - 82) / 58) ** 2) * 27, y) for y in np.r_[np.linspace(9, H, 15)]]; g = np.random.default_rng(8); seg = 40; cut = None; h2 = None
    if broken: w = np.convolve(np.tile(g.normal(size=seg), 3), np.ones(7) / 7, 'same')[seg:2 * seg]; cut = np.clip(74 + w * 60 - 34 * np.exp(-((np.arange(seg) - 12) / 6.) ** 2), 22, H + 1); h2 = [float(max(18, min(cut[(2 * i) % seg], cut[(2 * i + 1) % seg]) - 4)) for i in range(20)]
    m.lathe(prof, seg, CONC, 14, cut=cut); m.lathe([(r - .8, y) for r, y in prof], seg, MOSS, 16, inside=True, cut=cut)
    if not broken: m.lathe([(prof[-1][0], H), (prof[-1][0] - .8, H)], seg, CONC, 6)
    r0 = prof[0][0]
    for i in range(40): a, b = 2 * math.pi * i / 40, 2 * math.pi * (i + 1) / 40; f = lambda q, r, y: (math.sin(q) * r, y, math.cos(q) * r); m.beam(f(a, r0 + 2.5, 0), f(b, r0, 9.4), 1.0, CONC); m.beam(f(b, r0 + 2.5, 0), f(a, r0, 9.4), 1.0, CONC)
    m.lathe([(r0 + 6, 0), (r0 + 6, 1.4), (r0 + 5, 1.4), (r0 + 5, 0)], seg, MOSS, 5); ring(m, r0 - 6, 5, H, 20, h2); return m
S['cooling'] = cooling(False); S['cooling2'] = cooling(True)
def jag(m, x0, x1, z, th, base, L, seed, t=8.0, flip=False, axis='x', in_l=None):  # a wall with a broken top along x (or z)
    g = np.random.default_rng(seed); x = x0
    while x < x1 - .01:
        w = min(g.uniform(3, 7), x1 - x); h = base * g.uniform(.72, 1.0) if g.random() < .8 else base * g.uniform(.45, .7); b = (x, 0, z - th / 2, x + w, h, z + th / 2) if axis == 'x' else (z - th / 2, 0, x, z + th / 2, h, x + w); m.box(*b, L, t, top=REBAR, solid=True); x += w
def reactor():
    m = M(); A = 24
    # the hall of the core, roof gone, one side torn open
    m.box(-A, 0, -A - 2, A, 58, -A, CONC, 9, solid=True); m.box(-A - 2, 0, -A - 2, -A, 52, A + 2, CONC, 9, solid=True); jag(m, -A, A, A + 1, 2, 47, CONC, 21); jag(m, -A, -9, A + 1, 2, 44, REBAR, 22, axis='z'); jag(m, 10, A, A + 1, 2, 38, REBAR, 23, axis='z')
    m.box(-A, 0, -A, A, .3, A, MOSS, 7)
    for y0, y1 in ((8, 20), (26, 38)): m.quad((-22, y0, A + 2.05), (22, y0, A + 2.05), (22, min(y1, 30), A + 2.05), (-22, min(y1, 30), A + 2.05), GLASS if y0 < 20 else REBAR, U=[(0, 0), (4.4, 0), (4.4, 1.2), (0, 1.2)])
    m.quad((-A, 1, -A + .06), (A, 1, -A + .06), (A, 52, -A + .06), (-A, 52, -A + .06), REBAR, t=11); m.quad((-A + .06, 1, A), (-A + .06, 1, -A), (-A + .06, 46, -A), (-A + .06, 46, A), REBAR, t=11)
    for i, (x, z) in enumerate(((-15, -15), (15, -15), (-15, 15), (15, 15))): m.box(x - 1.3, 0, z - 1.3, x + 1.3, [44, 30, 36, 21][i], z + 1.3, REBAR, 5, solid=True)
    for a, b in (((-24, 45, -10), (20, 34, -7)), ((-24, 41, 8), (12, 22, 16)), ((-10, 50, -24), (2, 30, 24)), ((14, 47, -24), (21, 16, 12))): m.beam(a, b, 1.3, RUST, 5)
    m.add(CORE_M, 0, .3, 0, 1); m.lathe([(17, .3), (17, 3), (15.6, 3), (15.6, .3)], 28, CONC, 5); ring(m, 0.1, 4.5, 11, 1)
    m.add(rubble(70, 12, 5, 31, 1.6), 25, 0, 3)
    # what is built around it: stepped blocks, the long turbine hall, the chimney on its frame
    m.box(-62, 0, -34, -A - 2, 34, 30, CONC, 10, top=ROOF, solid=True); m.box(-52, 34, -26, -A - 6, 44, 12, TILE, 8, top=ROOF, solid=True); m.box(A + 2, 0, -34, 64, 27, -9, CONC, 10, top=ROOF, solid=True); m.box(34, 27, -31, 56, 37, -14, PEEL, 8, top=ROOF, solid=True)
    m.box(-74, 0, -78, 104, 31, -36, BRICK, 6, top=ROOF, solid=True)
    for z, s in ((-35.9, 1), (-78.1, -1)):
        for x0 in range(-70, 100, 18): q = [(x0, 5, z), (x0 + 13, 5, z), (x0 + 13, 26, z), (x0, 26, z)]; q = q if s > 0 else [q[1], q[0], q[3], q[2]]; m.quad(*q, GLASS, U=[(0, 0), (1.3, 0), (1.3, 2.1), (0, 2.1)])
    for x, s in ((104.1, 1), (-74.1, -1)): q = [(x, 5, -41), (x, 5, -73), (x, 26, -73), (x, 26, -41)]; q = q if s > 0 else [q[1], q[0], q[3], q[2]]; m.quad(*q, GLASS, U=[(0, 0), (3.2, 0), (3.2, 2.1), (0, 2.1)])
    for x0 in range(-68, 100, 14): m.box(x0, 31, -72, x0 + 7, 34.5, -42, GLASS, 8, top=CORR)
    cx, cz, y0, y1 = -40, -7, 44, 142; m.lathe([(5, y0), (4.2, y1), (3.6, y1), (3.6, y1 - 4)], 20, BAND, 26, cx, cz); w = 8
    for q in ((-1, -1), (1, -1), (1, 1), (-1, 1)): m.beam((cx + q[0] * w, 34, cz + q[1] * w), (cx + q[0] * 5.4, 118, cz + q[1] * 5.4), .8, RUST)
    for i in range(7):
        a, b = i / 7, (i + 1) / 7; e = lambda k, q: (cx + q[0] * (w + (5.4 - w) * k), 34 + 84 * k, cz + q[1] * (w + (5.4 - w) * k)); Q = ((-1, -1), (1, -1), (1, 1), (-1, 1))
        for k in range(4): m.beam(e(a, Q[k]), e(b, Q[(k + 1) % 4]), .4, RUST); m.beam(e(b, Q[k]), e(b, Q[(k + 1) % 4]), .4, RUST)
    m.solid.append((cx - 5, cx + 5, cz - 5, cz + 5, y1))
    for y in (8, 12, 16): m.beam((64, y, -20), (96, y, -20), 1.6, PLATE, 3); m.beam((96, y, -20), (96, y, -36), 1.6, PLATE, 3)
    m.add(rubble(60, 11, 3, 33, 1.3), 48, 0, 10); m.add(rubble(40, 9, 2.4, 34), -20, 0, 36); return m
S['reactor'] = reactor()
def hall():  # house of culture
    m = M(); m.box(-34, 0, -16, 34, 13, 12, OLIVE, 6, top=ROOF, solid=True); m.box(-22, 13, -14, 22, 20, 6, PEEL, 6, top=ROOF, solid=True); m.box(-36, 12.6, 12, 36, 14.4, 19, CONC, 5, bottom=True)
    for i in range(10): x = -31.5 + i * 7; m.box(x - .6, 0, 16.4, x + .6, 12.6, 17.6, CONC, 3); m.solid.append((x - .6, x + .6, 16.4, 17.6, 12.6))
    m.quad((-32, 1.5, 12.1), (32, 1.5, 12.1), (32, 11.5, 12.1), (-32, 11.5, 12.1), GLASS, U=[(0, 0), (6.4, 0), (6.4, 1), (0, 1)])
    for i in range(4): m.box(-36, 0, 12 + i * .0, 36, .9 - i * .2, 19 + i * 1.2, CONC, 4)
    return m
S['hall'] = hall()
def school():
    m = M()
    for x0, z0, x1, z1, h in ((-38, -8, 38, 8, 12), (-38, 8, -22, 34, 12), (22, 8, 38, 28, 8)):
        m.box(x0, 0, z0, x1, h, z1, TILE, 6, top=ROOF, solid=True); w, d = x1 - x0, z1 - z0; e = .06; u, v = w / 12, h / 12
        m.quad((x0, 0, z1 + e), (x1, 0, z1 + e), (x1, h, z1 + e), (x0, h, z1 + e), WIN, U=[(0, 0), (u, 0), (u, v), (0, v)]); m.quad((x1, 0, z0 - e), (x0, 0, z0 - e), (x0, h, z0 - e), (x1, h, z0 - e), WIN, U=[(0, 0), (u, 0), (u, v), (0, v)])
    return m
S['school'] = school()
def wheel():
    m = M(); r, y = 12.5, 16; n = 16; P = lambda i, q=r, z=0: (math.sin(2 * math.pi * i / n + .1) * q, y + math.cos(2 * math.pi * i / n + .1) * q, z)
    for z in (-1.1, 1.1):
        for i in range(n): m.beam(P(i, r, z), P(i + 1, r, z), .22, RUST); m.beam((0, y, z), P(i, r, z), .16, RUST); m.beam(P(i, 7, z), P(i + 1, 7, z), .14, RUST)
        for x in (-6.5, 6.5): m.beam((x, 0, z * 3), (0, y, z), .5, PLATE)
    for i in range(n):
        x, h, _ = P(i, r + .1); m.beam(P(i, r, -1.1), P(i, r, 1.1), .16, RUST); m.lathe([(.1, h - 2.4), (1.15, h - 2.3), (1.2, h - 1.3)], 8, OLIVE, 3, x, 0); m.lathe([(1.6, h - .15), (.05, h + .3)], 8, OLIVE, 3, x, 0)
        for a in (0, 1.57, 3.14, 4.71): m.beam((x + math.sin(a) * 1.1, h - 1.4, math.cos(a) * 1.1), (x + math.sin(a) * 1.1, h - .1, math.cos(a) * 1.1), .07, RUST)
    m.solid = [(-6, 6, -3, 3, 16), (-13, 13, -1.3, 1.3, 28)]; return m
S['wheel'] = wheel()
m = M(); m.box(-3, 0, -.12, 3, 2.7, .12, CONC, 3); m.box(-3.15, 0, -.25, -2.85, 2.9, .25, MOSS, 3); m.solid = [(-3, 3, -.2, .2, 2.7)]; S['fence'] = m
m = M(); m.beam((0, 0, 0), (0, 9.5, 0), .34, CONC); m.beam((-1.3, 8.7, 0), (1.3, 8.7, 0), .14, RUST); m.beam((0, 8.9, 0), (0, 8.5, 2.2), .12, RUST); m.box(-.2, 8.3, 1.9, .2, 8.45, 2.9, PLATE, 2, bottom=True); S['pole'] = m
def pylon():
    m = M(); H = 36; Q = ((-1, -1), (1, -1), (1, 1), (-1, 1)); w = lambda y: 3.8 * (1 - y / H) + .5 if y < H else .5; e = lambda y, q: (q[0] * w(y), y, q[1] * w(y)); Y = [0, 8, 15, 21, 26, 30, 33, 36]
    for a, b in zip(Y, Y[1:]):
        for k in range(4): m.beam(e(a, Q[k]), e(b, Q[k]), .3, RUST); m.beam(e(a, Q[k]), e(b, Q[(k + 1) % 4]), .15, RUST); m.beam(e(b, Q[k]), e(b, Q[(k + 1) % 4]), .15, RUST)
    for y, x in ((26, 8), (30, 6.5), (34, 5)): m.beam((-x, y, 0), (x, y, 0), .32, RUST); m.beam((-x, y, 0), (0, y + 2.4, 0), .16, RUST); m.beam((x, y, 0), (0, y + 2.4, 0), .16, RUST)
    m.solid = [(-1.6, 1.6, -1.6, 1.6, 36)]; return m
S['pylon'] = pylon()
def bus():
    m = M(); m.box(-1.25, .55, -5, 1.25, 1.5, 5, OLIVE, 3); m.box(-1.2, 1.5, -4.95, 1.2, 2.5, 4.95, GLASS, 4.2); m.box(-1.25, 2.5, -5, 1.25, 2.95, 5, CORR, 3)
    for z in (-3.2, 3.1):
        for x in (-1.1, 1.1): m.box(x - .15, 0, z - .5, x + .15, .95, z + .5, ROOF, 2)
    m.solid = [(-1.25, 1.25, -5, 5, 2.95)]; return m
S['bus'] = bus()
def car():
    m = M(); m.box(-.8, .35, -2, .8, .92, 2, CORR, 2.6); m.box(-.7, .92, -1.3, .7, 1.42, .75, GLASS, 5.5, top=RUST)
    for z in (-1.25, 1.25):
        for x in (-.74, .74): m.box(x - .1, 0, z - .3, x + .1, .6, z + .3, ROOF, 2)
    m.solid = [(-.8, .8, -2, 2, 1.42)]; return m
S['car'] = car()
# ---------------------------------------------------------------- the road bridge: spans of 30 m, y = 0 is the road; solid with a bottom (6th number), so one can fly under it
def span(broken=False):
    m = M(); z1 = 15 if not broken else -2
    m.box(-5.5, -.5, -15, 5.5, 0, z1, CONC, 5, top=CONC, bottom=True)
    for x in (-4, 0, 4): m.box(x - .3, -2, -15, x + .3, -.5, z1, RUST, 3, bottom=True)
    for x in (-5.35, 5.35):
        m.box(x - .09, .95, -15, x + .09, 1.07, z1, RUST, 2, bottom=True); m.box(x - .05, .5, -15, x + .05, .57, z1, RUST, 2, bottom=True)
        for z in np.arange(-14.5, z1, 2.5): m.box(x - .07, 0, z - .07, x + .07, 1, z + .07, RUST, 2)
    m.box(-5, -3, -15.9, 5, -2, -14.1, CONC, 4, bottom=True)
    for x in (-3.4, 3.4): m.lathe([(1, -16), (1, -3)], 10, CONC, 4, cx=x, cz=-15)
    m.solid = [(-5.5, 5.5, -15, z1, 0, -2), (-5, 5, -16, -14, -2, -16)]
    if broken:  # the next piece hangs down into the water
        a = math.radians(32); d = lambda x, y, z: (x, y * math.cos(a) - z * math.sin(a), -2 + z * math.cos(a) + y * math.sin(a)); L = 16
        m.quad(d(-5.5, 0, L), d(5.5, 0, L), d(5.5, 0, .3), d(-5.5, 0, .3), CONC, t=5); m.quad(d(-5.5, -.5, .3), d(5.5, -.5, .3), d(5.5, -.5, L), d(-5.5, -.5, L), CONC, t=5); m.quad(d(-5.5, -.5, L), d(5.5, -.5, L), d(5.5, 0, L), d(-5.5, 0, L), REBAR, t=5)
        for x, q in ((-5.5, 1), (5.5, -1)): P = [d(x, -.5, .3), d(x, -.5, L), d(x, 0, L), d(x, 0, .3)]; m.quad(*(P if q > 0 else P[::-1]), CONC, t=5)
        g = np.random.default_rng(4)
        for _ in range(14): x = g.uniform(-5, 5); m.beam((x, -.25, -2), (x + g.uniform(-.4, .4), -.25 + g.uniform(-.7, .3), -2 + g.uniform(.5, 1.5)), .05, RUST)
    return m
S['span'] = span(); S['spanend'] = span(True)
# ---------------------------------------------------------------- trees: trunk (bark) and boughs (cards); surface 0 / 1 / 2 = the parts of public/city/tree-near.webp
def tree(seed, h, r, boughs, leafy, slim=1.0):
    g = np.random.default_rng(seed); m = M(); y = 0; p = np.zeros(3); d = np.array([0, 1., 0]); w = h * .028; path = [(p.copy(), w)]
    while p[1] < h * .92: d = d + g.normal(0, .07, 3); d[1] = abs(d[1]); d /= np.linalg.norm(d); p = p + d * h * .16; w *= .74; path.append((p.copy(), w))
    for (a, wa), (b, wb) in zip(path, path[1:]):
        for i in range(5): t0, t1 = 2 * math.pi * i / 5, 2 * math.pi * (i + 1) / 5; f = lambda q, c, k: c + np.array((math.sin(q) * k, 0, math.cos(q) * k)); m.quad(f(t0, a, wa), f(t1, a, wa), f(t1, b, wb), f(t0, b, wb), 2, U=[(i / 5, a[1] / 3), ((i + 1) / 5, a[1] / 3), ((i + 1) / 5, b[1] / 3), (i / 5, b[1] / 3)])
    for i in range(boughs):
        k = g.uniform(.24, 1); j = min(int(k * (len(path) - 1)), len(path) - 2); a = path[j][0] + (path[j + 1][0] - path[j][0]) * (k * (len(path) - 1) - j); q = i * 2.4 + g.uniform(-.4, .4); up = g.uniform(.25, .9) if slim > .9 else g.uniform(.9, 1.6); L = r * (1.15 - .55 * k) * g.uniform(.8, 1.2); e = np.array((math.sin(q), up, math.cos(q))); e /= np.linalg.norm(e); side = np.cross(e, (0, 1, 0)); side /= np.linalg.norm(side); s2 = np.cross(side, e)
        if not leafy: m.beam(a, a + e * L, .07, 2)
        W = L * .52 * (1 if leafy else .8)
        for v in ((side, s2) if leafy else (side,)): m.quad(a - v * W, a + v * W, a + e * L * 1.2 + v * W, a + e * L * 1.2 - v * W, int(g.integers(0, 2)), U=[(0, 0), (1, 0), (1, 1), (0, 1)])
    return m
T = {'tree0': tree(1, 11, 3.6, 17, True), 'tree1': tree(2, 14, 3.2, 20, True, .8), 'tree2': tree(5, 8, 3.2, 12, True), 'dead': tree(9, 9, 2.6, 13, False)}
# ---------------------------------------------------------------- write
def pack(ms):
    blob, info = b'', []
    for name, m in ms.items():
        P = np.concatenate(m.p).astype(np.float32); N = np.concatenate(m.n); U = np.concatenate(m.u).astype(np.float32); L = np.repeat(np.array(m.l), 3); n8 = np.round(N * 127).astype(np.int8); U[:] -= np.repeat(np.floor(U.reshape(-1, 3, 2).min(1)), 3, 0)
        K = np.concatenate([np.round(P * 200).astype(np.int32), n8.astype(np.int32), np.round(U * 4096).astype(np.int32), L[:, None].astype(np.int32)], 1); _, ix, inv = np.unique(K, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
        k = float(np.abs(P).max()) / 32767; v = len(ix); pos = np.zeros((v, 4), np.int16); pos[:, :3] = np.round(P[ix] / k); pos[:, 3] = L[ix]; nn = np.zeros((v, 4), np.int8); nn[:, :3] = n8[ix]; u16 = v < 65536; idx = inv.astype(np.uint16 if u16 else np.uint32)
        # vertices in the order of use, for a better squeeze
        parts = [pos.tobytes(), nn.tobytes(), np.round(np.clip(U[ix], 0, 63.9) * 1024).astype(np.uint16).tobytes(), idx.tobytes()]; at = len(blob)
        for q in parts: blob += q + b'\0' * (-len(q) % 4)
        lo, hi = P.min(0), P.max(0); info.append(dict(name=name, at=at, v=v, i=len(idx), wide=not u16, k=k, r=round(float(np.linalg.norm(P, axis=1).max()), 2), solid=[[round(float(x), 2) for x in s] for s in m.solid])); print(f'{name:10s} tris {len(idx)//3:6d} size {np.round(hi - lo, 1)} solids {len(m.solid)}')
    return blob, info
exec(open(f'{HERE}/more.py').read()); b, info = pack({**S, **T, **W}); os.makedirs(OUT, exist_ok=True)
open(f'{OUT}/props.bin.gz', 'wb').write(gzip.compress(b, 9, mtime=0)); json.dump(info, open(f'{OUT}/props.json', 'w'), separators=(',', ':')); print(len(b), os.path.getsize(f'{OUT}/props.bin.gz'), os.path.getsize(f'{OUT}/props.json'))
