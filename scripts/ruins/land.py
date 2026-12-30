"""The land under the ruined city, from one elevation picture of the Susquehanna river where it cuts through the Appalachian ridges (USGS 3DEP, public domain):
float metres, 2048 x 2048, web mercator -8577600,4909900,-8556600,4930900 (7.81 m a sample on the ground), north up. Drawn together to 62 % sideways, heights as they are; river = 0.
grid(dem) -> heights in m, N x N, CELL m apart, x = z = 0 at sample ORG; under water negative. pack(h) -> the bytes of height.bin.gz (as scripts/canyon/land.py)."""
import gzip, struct, numpy as np, tifffile
from scipy.ndimage import gaussian_filter as G, label, distance_transform_edt as D, map_coordinates as M, binary_opening
N, CELL, ORG = 1024, 7.8107 * 2 * .62, (565, 379)
def grid(path):
    a = tifffile.imread(path).astype(np.float32); a = a.reshape(1024, 2, 1024, 2).mean((1, 3)); gy, gx = np.gradient(G(a, .7), 15.62)
    flat = binary_opening((np.hypot(gx, gy) < .012) & (a < 108), iterations=2); lab, _ = label(flat); sz = np.bincount(lab.ravel()); sz[0] = 0; riv = np.isin(lab, np.where(sz > 900)[0])
    d, (j, i) = D(~riv, return_indices=True); lev = G(np.where(riv, a, a[j, i]), 14); h = a - lev; land = np.maximum(h, 0) + np.minimum(d * CELL * .05, 2.2)  # the banks stand clear of the water
    # spurs and gullies on the mountain sides (the real ones are too fine or too even at this size)
    rng = np.random.default_rng(5); f = lambda s: (lambda q: q / q.std())(G(rng.standard_normal((N, N)), s, mode='mirror')); wx, wy = f(14) * 7, f(14) * 7; jj, ii = np.mgrid[0:N, 0:N]; w = lambda q: M(q, [jj + wy, ii + wx], order=1, mode='mirror')
    rib = 1 - np.abs(w(f(9))) * 1.1; fine = 1 - np.abs(w(f(3.6))) * 1.1; sl = np.hypot(*np.gradient(G(land, 5), CELL)); k = np.clip(sl / .32, 0, 1) * np.clip((land - 12) / 60, 0, 1); land = np.maximum(land + k * (rib * 17 + fine * 6 - 6), np.minimum(land, 3))
    return np.where(riv, -np.minimum(D(riv) * CELL * .06 + .4, 5), land).astype(np.float32)
def smooth_town(h, X, Z):
    """The town and the works stand on evened ground: the lie of the land stays, its gullies go."""
    far = lambda x0, x1, z0, z1: np.hypot(np.maximum(np.maximum(x0 - X, X - x1), 0), np.maximum(np.maximum(z0 - Z, Z - z1), 0)); d = np.minimum(far(-740, 740, -570, 690), far(-540, 600, 690, 1590)); k = np.clip(1 - d / 170, 0, 1); k = k * k * (3 - 2 * k)
    s = G(np.maximum(h, 3), 7.5); s = np.where(s > 66, 66 + (s - 66) * .2, s); s = G(s, 3)  # against the mountain it stops climbing: the slope stands right behind the last houses
    return np.where(h < 0, h, h * (1 - k) + s * k)
def pack(h, step=.125):
    lo = float(h.min()); q = np.round((h - lo) / step).astype(np.int64); p = np.zeros_like(q); p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]; p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]; d = q - p; z = np.where(d >= 0, 2 * d, -2 * d - 1).astype(np.uint32); assert z.max() < 65536
    return gzip.compress(struct.pack('<Ifff', len(h), CELL, lo, step) + (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes(), 9, mtime=0)
