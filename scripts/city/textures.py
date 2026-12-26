# Builds public/city/surfaces.webp from CC0 textures (ambientCG, taken from OSM2World-default-style, CC0-1.0).
# One grey picture, 3 columns x 10 rows of 512 px tiles: normal x, normal y, light-and-dark detail (mean = 0.5 in linear light).
# The same at half the size for the low quality level: surfaces-low.webp.
# Run: python3 scripts/city/textures.py <OSM2World-default-style folder> public/city/surfaces.webp   (needs pillow, numpy)
import sys, glob
import numpy as np
from PIL import Image
src, out = sys.argv[1:3]
S = 512
# Order = WALL layers 0..5, then GROUND layers 6..9 (src/city/constants.ts).
LAYERS = ['Tiles036', 'Concrete034', 'Plaster002', 'Bricks029', 'CorrugatedSteel005', 'Gravel004', 'Asphalt003', 'Concrete034', 'Grass-2048', 'Plaster002']
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
rows = []
for n in LAYERS:
    col = (glob.glob(f'{src}/textures/cc0textures/{n}/{n}_Color.*') or [f'{src}/textures/{n}.JPG'])[0]
    im = Image.open(col).convert('RGB')
    a = lin(np.asarray(im.resize((S, S), Image.LANCZOS), float) / 255) @ [0.3, 0.59, 0.11]
    # even out large light and dark areas (they would show as a repeating pattern across a whole wall)
    f = np.fft.fft2(a); k = np.hypot(*np.meshgrid(np.fft.fftfreq(S) * S, np.fft.fftfreq(S) * S)); f[(k > 0) & (k < 3)] *= 0.25
    a = np.clip(np.fft.ifft2(f).real, 0, None)
    det = np.clip(a / a.mean() * 0.5, 0, 1)
    nm = glob.glob(f'{src}/textures/cc0textures/{n}/{n}_Normal.jpg')
    if nm: b = np.asarray(Image.open(nm[0]).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255; nx, ny = b[..., 0], b[..., 1]
    else:  # no normal map (grass): from the light and dark
        gy, gx = np.gradient(a / a.mean()); nx, ny = np.clip(0.5 - gx * 1.2, 0, 1), np.clip(0.5 + gy * 1.2, 0, 1)
    rows.append(np.hstack([nx, ny, det]))
im = Image.fromarray((np.vstack(rows) * 255 + 0.5).astype('uint8'), 'L')
im.convert('RGB').save(out, quality=55, method=6)
im.resize((im.width // 2, im.height // 2), Image.BOX).convert('RGB').save(out.replace('.webp', '-low.webp'), quality=78, method=6)
