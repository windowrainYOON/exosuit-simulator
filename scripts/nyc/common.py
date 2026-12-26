# Pieces of buildings -> cleaned polygons, facts, collision boxes. Used by compile.py.
import ctypes, json, math, sys
import numpy as np, shapely
from shapely.geometry import Polygon, MultiPolygon
from shapely.strtree import STRtree

TILE = 256
def load(work):
    P = []
    for b in json.load(open(f'{work}/buildings.json')):
        for p in b['polygons']:
            if len(p[0]) < 4: continue
            g = Polygon(p[0], [h for h in p[1:] if len(h) >= 4])
            if not g.is_valid: g = g.buffer(0)
            for q in (g.geoms if isinstance(g, MultiPolygon) else [g]):
                if q.is_empty or q.geom_type != 'Polygon' or q.area < 9: continue
                s = q.simplify(0.22)
                if s.is_empty or s.geom_type != 'Polygon' or not s.is_valid: s = q
                P.append(dict(b, polygons=None, g=s))
    return P

def fitter(so):
    lib = ctypes.CDLL(so)
    def fit(g, big=28):
        x0, z0, x1, z1 = g.bounds
        w, d = x1 - x0, z1 - z0
        if g.area > 0.965 * w * d: return [(x0, z0, x1, z1)]
        size = max(w, d); c = 0.5 if size < 60 else 1.0; tol = 0.45 if size < 25 else 0.8 if size < 60 else 1.1
        x0 -= 2 * c; z0 -= 2 * c; nx, nz = int(math.ceil((x1 - x0) / c)) + 2, int(math.ceil((z1 - z0) / c)) + 2
        X, Z = np.meshgrid(x0 + (np.arange(nx) + 0.5) * c, z0 + (np.arange(nz) + 0.5) * c)
        shapely.prepare(g); a = g.buffer(tol, quad_segs=2); shapely.prepare(a)
        I = shapely.contains_xy(g, X, Z).astype(np.uint8); A = shapely.contains_xy(a, X, Z).astype(np.uint8)
        out = (ctypes.c_int * (4 * big))(); I = np.ascontiguousarray(I); A = np.ascontiguousarray(A)
        n = lib.fit(I.ctypes.data_as(ctypes.c_char_p), A.ctypes.data_as(ctypes.c_char_p), nx, nz, big, max(int(4 / c / c), int(0.018 * I.sum())), out)
        return [(x0 + out[i * 4] * c, z0 + out[i * 4 + 1] * c, x0 + out[i * 4 + 2] * c, z0 + out[i * 4 + 3] * c) for i in range(n)]
    return fit
