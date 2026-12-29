"""Builds public/city/facade*.webp from ambientCG's Facade materials (CC0): six walls with their windows, laid out so that one
bay x one storey of the picture is one bay x one storey of a building (window from .18 to .85 of the storey, pier on the bay's edge).
Layers one under another; facade = colour, facade-n = normal x, normal y, glass. -low: 3 x 3 bays at 512 px instead of 6 x 6 at 1024.
Run: python3 scripts/city/facades.py <folder with ambientcg-materials-facade[-2] checkouts> public/city   (pillow, numpy; prints the mean wall colours for shaders.ts)"""
import sys, numpy as np
from PIL import Image
D, OUT = sys.argv[1:3]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
C, N = [], []; W = 2048
def gap(p):  # centre and length of the longest run without glass
    z, best, s = np.r_[p, p] < .03, (0, 0), None
    for i, b in enumerate(np.r_[z, False]):
        if b and s is None: s = i
        if not b and s is not None: best = max(best, (i - s, s)); s = None
    return (best[1] + best[0] / 2) / 64, best[0] / 64
for f, nx, ny in (('018A', 6, 6), ('020A', 6, 6), ('019A', 6, 6), ('022A', 12, 12), ('025A', 12, 12), ('024A', 8, 12)):
    rd = lambda m, k: np.asarray(Image.open(f'{D}/ambientcg-materials-facade{"-2" if f == "025A" else ""}/Facade{f}/2K-JPG/Facade{f}_2K-JPG_{m}.jpg').convert(k), float) / 255
    col, nor, ro = rd('Color', 'RGB'), rd('NormalGL', 'RGB'), rd('Roughness', 'L'); cx, cy = W / nx, W / ny
    glass = (ro < .16).astype(float)
    px = [glass[:, [int((i + j / 64) * cx) % W for i in range(nx)]].mean() for j in range(64)]; py = [glass[[int((i + j / 64) * cy) % W for i in range(ny)]].mean() for j in range(64)]
    (gx, _), (gy, wy) = gap(px), gap(py); sx, sy = round(gx * cx), round((gy + wy / 2 - .16) * cy)
    w, h = int(cx * 6), int(cy * 6); col, nor, ro, glass = (np.roll(a, (-sy, -sx), (0, 1))[:h, :w] for a in (col, nor, ro, glass))
    L = lin(col); wall = (ro > (.45 if nx == 6 else .42)) & (glass < .5); mean = L[wall].mean(0)
    m = (glass < .5) & (L[..., 2] > L[..., :2].max(-1) * 1.1) & (f == '020A'); L[m] = L[m].mean(-1, keepdims=True) * [1.05, 1, .94]  # its sills have a violet edge
    print(f, [round(float(v), 3) for v in mean]); C.append((srgb(L), glass)); N.append(nor)
def bake(S, cells, tail):
    def rs(x, y0=0): k = cells / 6; x = x[int(x.shape[0] * (1 - k)):, :int(x.shape[1] * k)]; return np.asarray(Image.fromarray((np.clip(x, 0, 1) * 255).astype('uint8')).resize((S, S), Image.LANCZOS))
    Image.fromarray(np.vstack([rs(c) for c, _ in C])).save(f'{OUT}/facade{tail}.webp', quality=82, method=6)
    Image.fromarray(np.vstack([np.dstack([rs(n)[..., :2], rs(g)]) for n, (_, g) in zip(N, C)])).save(f'{OUT}/facade-n{tail}.webp', quality=80, method=6)
bake(1024, 6, ''); bake(512, 3, '-low')
