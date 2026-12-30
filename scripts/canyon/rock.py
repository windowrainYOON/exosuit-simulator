"""public/canyon/rock-a*.webp (colour, mean .25 linear, large patches evened out) and rock-b*.webp (normal x, normal y, light in the hollows): three layers one under
another: layered cliff (ambientCG Rock061), solid rock (ambientCG Rock029), stony ground (Poly Haven rocky_trail_02). All CC0, from the mirrors of github.com/zuujis-cc0.
Run: python3 scripts/canyon/rock.py <folder with the three> public/canyon"""
import sys, numpy as np
from PIL import Image
D, OUT = sys.argv[1:3]; A = lambda n, r: [f'{D}/{n}/{r}K-JPG/{n}_{r}K-JPG_{k}.jpg' for k in ('Color', 'NormalGL', 'AmbientOcclusion')]; f = f'{D}/rocky_trail_02/1k/rocky_trail_02_'
L = [A('Rock061', 2), A('Rock029', 1), [f + 'diff_1k.jpg', f + 'nor_gl_1k.jpg', f + 'ao_1k.jpg']]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
for tail, S, q in (('', 1024, 78), ('-low', 512, 78)):
    X, Y = [], []
    for c, n, o in L:
        g = lambda p: np.asarray(Image.open(p).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255; x = lin(g(c)); m = x.reshape(-1, 3).mean(0); w = np.hypot(*np.meshgrid(np.fft.fftfreq(S) * S, np.fft.fftfreq(S) * S))
        for k in range(3): F = np.fft.fft2(x[..., k]); F[(w > 0) & (w < 3)] *= .35; x[..., k] = np.fft.ifft2(F).real
        N = g(n); X.append(srgb(np.clip(x / m * .25, 0, 1))); Y.append(np.dstack([N[..., 0], N[..., 1], g(o)[..., 0]])); print(c, m.round(3))
    for nm, Z, k in (('a', X, q), ('b', Y, q + 6)): Image.fromarray((np.clip(np.vstack(Z), 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/rock-{nm}{tail}.webp', quality=k, method=6)
