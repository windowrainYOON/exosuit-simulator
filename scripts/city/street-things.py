"""Pictures for things.bin (street-things.mjs): public/city/cars*.webp, seven layers one under another (5 bodies, the wheels, lamps), and things-a/-b.webp.
Cars: "Generic passenger car pack" by Comrade1280, CC BY 4.0. Alpha (cars-m*.webp) says what it is: 0 rubber and plastic, .5 paint (rgb = its shade only, half = 1), 1 chrome.
Things: Poly Haven, CC0. a: colour, roughness in alpha (things-m.webp); b: normal x, y, metal.
Run: python3 scripts/city/street-things.py <cars.glb> <folder with the zuujis-cc0 checkouts> public/city"""
import sys, io, json, struct, numpy as np
from PIL import Image
from scipy.ndimage import grey_opening, gaussian_filter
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
    C, M = pic(c, S) ** 2.2, pic(m, S)
    if paint: C = np.repeat(C.max(-1, keepdims=True), 3, -1)  # their own colour would show along the edges
    rough, metal = M[..., 1], M[..., 2]
    isp = np.clip((.3 - rough) / .1, 0, 1) * np.clip((.35 - metal) / .1, 0, 1) if paint else np.zeros((S, S)); chrome = np.clip((metal - .55) / .2, 0, 1) * (1 - isp)
    if paint: chrome = grey_opening(chrome, size=(S // 90, S // 90))  # not the hair lines along the gaps between the panels
    out = C.copy()
    if paint:
        L = C.max(-1); mid = np.percentile(L[isp > .9], 70); shade = np.clip(L / mid, 0, 1.6) * .5; out = C * (1 - isp[..., None]) + shade[..., None] * isp[..., None]; print(c, 'paint', (isp > .5).mean().round(2), 'level', mid.round(3))
    return np.dstack([srgb(out), isp * .5 + chrome])
def wheels(S):
    """Our own wheels (street-things.mjs `ownWheel` says what lies where): linear colour and mask."""
    v, u = np.mgrid[0:S, 0:S] / S + .5 / S; a = np.full((S, S, 3), .012); m = np.zeros((S, S)); rng = np.random.default_rng(5); noise = gaussian_filter(rng.random((S, S)), S / 200, mode='wrap'); noise = (noise - noise.mean()) / noise.std()
    band = lambda lo, hi: (v >= lo - .01) & (v < hi + .008)
    t = band(0, .24); w = (v - .02) / .22; gr = np.minimum.reduce([np.abs(w - k) for k in (.2, .4, .6, .8)]) < .025; cut = ((u * 40 + np.abs(w - .5) * 1.6) % 1 < .16) & (np.abs(w - .5) > .1)
    a[t] = (np.where(gr | cut, .004, .021) * (1 + .12 * noise))[t][:, None]
    t = band(.26, .49); w = (v - .26) / .23; ridge = .5 + .5 * np.cos(w * 2 * np.pi * 7); mark = (np.abs(w - .5) < .1) & ((u * 4) % 1 < .3) & ((u * 44) % 1 < .6); x = .016 + .005 * ridge * (np.abs(w - .5) > .2) + .008 * mark; a[t] = (x * (1 - .5 * (w > .93)) * (1 + .12 * noise))[t][:, None]
    alloy = np.array([.44, .45, .47])
    t = band(.51, .62); w = np.clip((v - .51) / .11, 0, 1); a[t] = (alloy * (1 - .55 * w ** 2)[..., None])[t]; m[t] = 1
    t = band(.635, .74); w = np.clip((v - .635) / .105, 0, 1); a[t] = (alloy * (.32 * (1 - w) ** 1.5 + .02)[..., None])[t]; m[t] = .3
    lo = v >= .75; k = np.minimum((u * 4).astype(int), 3); X, Y = (u * 4 - k - .5) / .46, (v - .875) * 4 / .46; q = np.hypot(X, Y); ang = np.arctan2(X, -Y)
    t = lo & (k == 0); a[t] = (alloy * (1 - .3 * np.clip(-Y, 0, 1) - .12 * np.abs(X))[..., None])[t]; m[t] = 1
    t = lo & (k == 1); ring = (np.abs(q - .52) < .05) | (q > .97); bolts = np.hypot(q - .76, ((ang / (2 * np.pi) * 5) % 1 - .5) * .95) < .085; a[t] = (alloy * np.where(ring | bolts, .1, 1)[..., None])[t]; m[t] = np.where(ring | bolts, 0, 1)[t]
    t = lo & (k == 2); d = (q > .34) & (q < .84); a[t] = (np.where(d, .11 + .02 * np.cos(q * 160), .012) * (1 - .3 * (q > .7)))[t][:, None]; m[t] = np.where(d, .45, 0)[t]
    t = lo & (k == 3); sp = np.abs(((ang / (2 * np.pi) * 6) % 1 - .5)) * q < .062; rim = (q > .64) & (q < .72); f = (sp & (q < .68)) | rim | (q < .16); a[t] = (np.where(f[..., None], alloy * .85, np.where(q < .64, .012, .018)[..., None]))[t]; m[t] = np.where(f, 1, 0)[t]
    return np.dstack([srgb(a), m])
for tail, S in (('', 1024), ('-low', 768)):
    L = [layer(c, m, S) for c, m in ((27, 28), (35, 36), (11, 12), (17, 18), (25, 26))]
    w = wheels(S * 2).reshape(S, 2, S, 2, 4).mean((1, 3))
    o = pic(6, S); L += [w, np.dstack([o, np.full((S, S), 1.)])]
    save(np.vstack(L), f'cars{tail}', 80)
P = [('polyhaven-models-industrial-and-infrastructure', 'fire_hydrant'), ('polyhaven-models-containers-and-storage', 'metal_trash_can'), ('polyhaven-models-containers-and-storage', 'trashbag'), ('polyhaven-models-industrial-and-infrastructure', 'utility_box_01'), ('polyhaven-models-industrial-and-infrastructure', 'concrete_road_barrier_02'), ('polyhaven-models-lighting', 'street_lamp_01')]
A, B, S = [], [], 512
for r, d in P:
    f = lambda k: np.asarray(Image.open(f'{CC}/{r}/{d}/1k/textures/{d}_{k}_1k.jpg').convert('RGB').resize((S, S), Image.LANCZOS), float) / 255
    c, a, m = f('diff'), f('arm'), f('nor_gl'); A.append(np.dstack([c * (0.45 + 0.55 * a[..., :1]), a[..., 1]])); B.append(np.dstack([m[..., 0], m[..., 1], a[..., 2]]))
for k, X in (('a', A), ('b', B)): save(np.vstack(X), f'things-{k}', 78)
