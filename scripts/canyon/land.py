"""public/canyon/height.bin.gz, light*.webp from one elevation picture of the Grand Canyon (USGS 3DEP, public domain):
float metres, 2048 x 2048, web mercator -12486519,4306786,-12471311,4321994 = 6 m a sample, 12.3 km a side, north up.
height: uint32 n, float32 metres a sample, float32 height of step 0, float32 metres a step, then n*n uint16 (low bytes, then high bytes) as differences to
left + up - upper left. light: three grey pictures one under another: how much of the low sun gets there, how open the sky is, the river.
Run: python3 scripts/canyon/land.py dem.tif public/canyon"""
import sys, gzip, struct, numpy as np, tifffile
from scipy.ndimage import gaussian_filter as G, map_coordinates as M, label
from PIL import Image
a = tifffile.imread(sys.argv[1]).astype(np.float32); OUT = sys.argv[2]; N = 2048; c = 6.0; STEP = .125
gy, gx = np.gradient(a, c); fl = (np.hypot(gx, gy) < .05) & (a < 790); lab, k = label(fl); sz = np.bincount(lab.ravel()); sz[0] = 0
riv = np.isin(lab, np.where(sz > 350)[0]) & (a < 752); s = G(a, 3); a = np.where(riv, np.minimum(a, s), a); rv = G(riv.astype(np.float32), .8)
lo = float(a.min()); q = np.round((a - lo) / STEP).astype(np.int64); p = np.zeros_like(q); p[0, 1:] = q[0, :-1]; p[1:, 0] = q[:-1, 0]; p[1:, 1:] = q[1:, :-1] + q[:-1, 1:] - q[:-1, :-1]
d = q - p; z = np.where(d >= 0, 2 * d, -2 * d - 1).astype(np.uint32); assert z.max() < 65536; b = struct.pack('<Ifff', N, c, lo, STEP) + (z & 255).astype(np.uint8).tobytes() + (z >> 8).astype(np.uint8).tobytes()
g = gzip.compress(b, 9, mtime=0); open(f'{OUT}/height.bin.gz', 'wb').write(g); print('height', len(g) // 1024, 'KB', lo, a.max())
az, el = np.radians(250), np.radians(17); sx, sy = np.sin(az), -np.cos(az); te = np.tan(el); yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); sh = np.full((N, N), 1e9, np.float32); st = 1.; t = 0
while t < 900: t += st; st = min(1 + t * .03, 5); sh = np.minimum(sh, (a + t * c * te - M(a, [yy + sy * t, xx + sx * t], order=1, mode='mirror')) / (t * c))
lit = G(np.clip(sh / .012 + .4, 0, 1), .6); ao = 1.
for s, w in ((2, .20), (6, .25), (18, .3), (50, .3)): ao = ao - w * np.clip((G(a, s) - a) / (s * c * .55), 0, 1)
im = Image.fromarray((np.clip(np.vstack([lit, np.clip(ao, .15, 1), rv]), 0, 1) * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/light.webp', quality=82, method=6); im.resize((1024, 3072), Image.LANCZOS).save(f'{OUT}/light-low.webp', quality=84, method=6)
print('sun', sx * np.cos(el), np.sin(el), sy * np.cos(el))
