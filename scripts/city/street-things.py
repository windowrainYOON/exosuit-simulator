"""Pictures for things.bin (street-things.mjs): public/city/cars*.webp, seven layers one under another (5 bodies, 4 wheels in one, lamps), and things-a/-b.webp.
Cars: "Generic passenger car pack" by Comrade1280, CC BY 4.0. Alpha (cars-m*.webp) says what it is: 0 rubber and plastic, .5 paint (rgb = its shade only, half = 1), 1 chrome.
Things: Poly Haven, CC0. a: colour, roughness in alpha (things-m.webp); b: normal x, y, metal.
Run: python3 scripts/city/street-things.py <cars.glb> <folder with the zuujis-cc0 checkouts> public/city"""
import sys, io, json, struct, numpy as np
from PIL import Image
G, CC, OUT = sys.argv[1:4]
def save(X, name, q):
    """The fourth channel goes into a grey picture of its own (-m): Safari loses the alpha of a picture read back through a canvas."""
    X = (np.clip(X, 0, 1) * 255 + .5).astype('uint8'); Image.fromarray(X[..., :3]).save(f'{OUT}/{name}.webp', quality=q, method=6)
    if X.shape[2] == 4: Image.fromarray(X[..., 3]).convert('RGB').save(f"{OUT}/{name.replace('cars', 'cars-m').replace('things-a', 'things-m')}.webp", quality=q, method=6)
b = open(G, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); raw = b[20 + n + 8:]
def pic(i, S):
    v = j['bufferViews'][j['images'][i]['bufferView']]; o = v.get('byteOffset', 0)
    return np.asarray(Image.open(io.BytesIO(raw[o:o + v['byteLength']])).convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
srgb = lambda c: np.clip(c, 0, 1) ** (1 / 2.2)
def layer(c, m, S, paint=True):
    C, M = pic(c, S) ** 2.2, pic(m, S); rough, metal = M[..., 1], M[..., 2]
    isp = np.clip((.3 - rough) / .1, 0, 1) * np.clip((.35 - metal) / .1, 0, 1) if paint else np.zeros((S, S)); chrome = np.clip((metal - .55) / .2, 0, 1) * (1 - isp)
    out = C.copy()
    if paint:
        L = C.max(-1); mid = np.percentile(L[isp > .9], 70); shade = np.clip(L / mid, 0, 1.6) * .5; out = C * (1 - isp[..., None]) + shade[..., None] * isp[..., None]; print(c, 'paint', (isp > .5).mean().round(2), 'level', mid.round(3))
    return np.dstack([srgb(out), isp * .5 + chrome])
for tail, S in (('', 1024), ('-low', 512)):
    L = [layer(c, m, S) for c, m in ((27, 28), (35, 36), (11, 12), (17, 18), (25, 26))]
    w = np.zeros((S, S, 4)); h = S // 2
    for k, c in enumerate((29, 23, 13, 15)): w[k // 2 * h:(k // 2 + 1) * h, k % 2 * h:(k % 2 + 1) * h] = layer(c, c + 1, h, False)
    o = pic(6, S); L += [w, np.dstack([o, np.full((S, S), 1.)])]
    save(np.vstack(L), f'cars{tail}', 80)
P = [('polyhaven-models-industrial-and-infrastructure', 'fire_hydrant'), ('polyhaven-models-containers-and-storage', 'metal_trash_can'), ('polyhaven-models-containers-and-storage', 'trashbag'), ('polyhaven-models-industrial-and-infrastructure', 'utility_box_01'), ('polyhaven-models-industrial-and-infrastructure', 'concrete_road_barrier_02'), ('polyhaven-models-lighting', 'street_lamp_01')]
A, B, S = [], [], 512
for r, d in P:
    f = lambda k: np.asarray(Image.open(f'{CC}/{r}/{d}/1k/textures/{d}_{k}_1k.jpg').convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
    c, a, m = f('diff'), f('arm'), f('nor_gl'); A.append(np.dstack([c * (0.45 + 0.55 * a[..., :1]), a[..., 1]])); B.append(np.dstack([m[..., 0], m[..., 1], a[..., 2]]))
for k, X in (('a', A), ('b', B)): save(np.vstack(X), f'things-{k}', 78)
