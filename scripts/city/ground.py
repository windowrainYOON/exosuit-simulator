"""Builds public/city/ground-a*.webp (colour) and ground-b*.webp (normal x, normal y, roughness): the ground seen from close by, six layers one under
another: worn asphalt, newer asphalt, concrete, lawn, fallen leaves, manhole cover (alpha-free: black corners = none). All CC0: ambientCG Asphalt026B, Asphalt025C,
Concrete042A, Grass004; Poly Haven forest_leaves_02, water_manhole_cover (mh_*.png: its top, rendered by manhole.html).
And tree-near.webp: leaves of oak and ash, bark and its normals (ez-tree, MIT; bark: Poly Haven bark_brown_02, CC0).
Run: python3 scripts/city/ground.py <folder with the zuujis-cc0 checkouts> <folder with ez-tree and mh_*.png> public/city"""
import sys, numpy as np
from PIL import Image
D, E, OUT = sys.argv[1:4]
a = lambda r, n: [f'{D}/{r}/{n}/1K-JPG/{n}_1K-JPG_{k}.jpg' for k in ('Color', 'NormalGL', 'Roughness')]
f = f'{D}/polyhaven-textures-ground-and-terrain-2/forest_leaves_02/1k/forest_leaves_02_'
L = [a('ambientcg-materials-asphalt-2', 'Asphalt026B'), a('ambientcg-materials-asphalt-2', 'Asphalt025C'), a('ambientcg-materials-concrete-2', 'Concrete042A'), a('ambientcg-materials-grass', 'Grass004'),
     [f + 'diffuse_1k.jpg', f + 'nor_gl_1k.jpg', f + 'rough_1k.jpg'], [f'{E}/mh_c.png', f'{E}/mh_n.png', f'{E}/mh_r.png']]
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
for tail, S, q in (('', 1024, 72), ('-low', 512, 74)):
    A, B = [], []
    for i, (c, n, r) in enumerate(L):
        g = lambda p: np.asarray(Image.open(p).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
        x = lin(g(c)); m = x.reshape(-1, 3).mean(0)
        if i < 5:  # large light and dark areas would show as a repeating pattern; mean = middle grey of each channel, the shader multiplies its own tone
            for k in range(3):
                F = np.fft.fft2(x[..., k]); w = np.hypot(*np.meshgrid(np.fft.fftfreq(S) * S, np.fft.fftfreq(S) * S)); F[(w > 0) & (w < 3)] *= .3; x[..., k] = np.fft.ifft2(F).real
            x = np.clip(x / m * .25, 0, 1)
        A.append(srgb(x)); N = g(n); B.append(np.dstack([N[..., 0], N[..., 1], g(r)[..., 0]])); print(i, S, 'mean', m.round(3), 'rough', g(r)[..., 0].mean().round(2))
    for nm, X, Q in (('a', A, q), ('b', B, q + 6)): Image.fromarray((np.clip(np.vstack(X), 0, 1) * 255 + .5).astype('uint8')).save(f'{OUT}/ground-{nm}{tail}.webp', quality=Q, method=6)
T = f'{E}/node_modules/@dgreenheck/ez-tree/src/lib/assets/'; from scipy import ndimage as nd
o = np.zeros((512, 512, 4), 'uint8')
for i, n in enumerate(('oak', 'ash')):
    x = np.asarray(Image.open(f'{T}leaves/{n}_color.png').convert('RGBA').resize((256, 256), Image.LANCZOS)).copy(); k = nd.distance_transform_edt(x[..., 3] < 128, return_distances=False, return_indices=True); x[..., :3] = x[..., :3][k[0], k[1]]; o[:256, i * 256:(i + 1) * 256] = x
for i, n in enumerate(('color', 'normal')): o[256:, i * 256:(i + 1) * 256] = np.asarray(Image.open(f'{T}bark/oak_{n}_1k.jpg').convert('RGBA').resize((256, 256), Image.LANCZOS))
Image.fromarray(o).save(f'{OUT}/tree-near.webp', quality=84, method=6, exact=True)
# The pavement, in more detail: ambientCG PavingStones112 (slabs of 0.6 m, 3 m a side) and PavingStones109 (bricks, 2 m), CC0. a: colour (mean .25 linear); b: normal x, y, roughness * ambient light in the joints
R = f'{D}/ambientcg-materials-paving-stones-5/'
for tail, S, q in (('', 2048, 74), ('-low', 1024, 76)):
    A, B = [], []
    for n in (112, 109):
        g = lambda k: np.asarray(Image.open(f'{R}PavingStones{n}/2K-JPG/PavingStones{n}_2K-JPG_{k}.jpg').convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
        x = lin(g('Color')) * (0.35 + 0.65 * g('AmbientOcclusion')[..., :1]); x = x / x.reshape(-1, 3).mean(0).mean() * .25; N = g('NormalGL'); A.append(srgb(np.clip(x, 0, 1))); B.append(np.dstack([N[..., 0], N[..., 1], g('Roughness')[..., 0]])); print(n, 'mean', x.reshape(-1, 3).mean(0).round(3), 'rough', g('Roughness')[..., 0].mean().round(2))
    for nm, X, Q in (('a', A, q), ('b', B, q + 4)): Image.fromarray((np.clip(np.vstack(X), 0, 1) * 255 + .5).astype('uint8')).save(f'{OUT}/paving-{nm}{tail}.webp', quality=Q, method=6)
