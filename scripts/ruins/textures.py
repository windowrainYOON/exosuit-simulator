"""Builds public/ruins/surf-{0,1,2}[-low].webp: 24 square surfaces, eight one under the other in each, worn down here (broken panes, streaks, rust, faded paint).
Sources: OpenGameArt (all CC0): 'Residential building' by Mixazzz, 'Soviet Panel Apartment House' by GGBotNet, 'PBR Industrial Asset Pack' by a52 / rubberduck; 'Reactor' by MidFag (CC BY 3.0);
ambientCG and Poly Haven (CC0) from the zuujis-cc0 mirrors. RUINS = folder with the unpacked downloads, CC0 = folder with the clones."""
import io, os, subprocess, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, label, zoom
R, C = os.environ.get('RUINS', '/home/claude/ruins'), os.environ.get('CC0', '/home/claude/cc0'); OUT = os.path.join(os.path.dirname(__file__), '../../public/ruins')
N = 1024; rng = np.random.default_rng(4)
def load(p): return np.asarray(Image.open(p).convert('RGB').resize((N, N), 3), np.float32) / 255
def acg(name):
    for r in sorted(os.listdir(C)):
        if not r.startswith('ambientcg-materials'): continue
        q = subprocess.run(['git', '-C', f'{C}/{r}', 'show', f'HEAD:{name}/1K-JPG/{name}_1K-JPG_Color.jpg'], capture_output=True)
        if q.returncode == 0: return np.asarray(Image.open(io.BytesIO(q.stdout)).convert('RGB').resize((N, N), 3), np.float32) / 255
    raise SystemExit(name)
def lum(a): return a @ np.array([.3, .59, .11], np.float32)
def noise(sx, sy, seed):  # tiles; -1..1
    g = np.random.default_rng(seed).normal(size=(N, N)).astype(np.float32); f = gaussian_filter(g, (sy, sx), mode='wrap'); return f / f.std() / 2.2
STAIN = lum(acg('Concrete034')); STAIN = gaussian_filter(STAIN, 3, mode='wrap'); STAIN = np.clip(1 + (STAIN - STAIN.mean()) * 1.7, .55, 1.25)
def worn(a, fade=.4, dirt=.6, seed=1, tint=(1, .98, .93)):
    g = lum(a)[..., None]; a = g + (a - g) * (1 - fade); s = np.clip(noise(3, 90, seed) - .25, 0, 1) * .55 + np.clip(noise(14, 200, seed + 50) - .1, 0, 1) * .4
    m = (1 - dirt * s) * (1 + (STAIN - 1) * dirt * 1.2); return np.clip(a * m[..., None] * np.array(tint, np.float32), 0, 1)
def ruin(a, rects, seed, keep=.22, frame=7):
    r = np.random.default_rng(seed); im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(im); streak = np.zeros((N, N), np.float32)
    for x0, y0, x1, y1 in rects:
        k = r.random(); x0, y0, x1, y1 = [int(v) for v in (x0, y0, x1, y1)]; ix0, iy0, ix1, iy1 = x0 + frame, y0 + frame, x1 - frame, y1 - frame
        for _ in range(r.integers(1, 4)):  # what ran down from the sill
            sx = r.integers(x0, x1); L = r.integers(40, 150); w = r.integers(2, 9); ys = np.arange(L); v = (1 - ys / L) * r.uniform(.25, .7); yy = (y1 + ys) % N; streak[yy, max(0, sx - w):sx + w] = np.maximum(streak[yy, max(0, sx - w):sx + w], v[:, None])
        if k < keep: d.rectangle((ix0, iy0, ix1, iy1), None); continue
        hole = tuple(int(v) for v in r.integers(7, 22, 3) + np.array([2, 1, 0]))
        if k < keep + .1:  # boarded up
            y = iy0
            while y < iy1: h = int(r.integers(9, 16)); c = r.integers(62, 98); d.rectangle((x0 + 1, y, x1 - 1, min(y + h - 2, iy1)), fill=(int(c), int(c * .84), int(c * .64))); y += h
            continue
        d.rectangle((ix0, iy0, ix1, iy1), fill=hole)
        if k > .55:  # what is left of the panes
            for _ in range(r.integers(1, 4)):
                e = r.integers(0, 4); w, h = ix1 - ix0, iy1 - iy0; cx, cy = [(ix0, iy0), (ix1, iy0), (ix0, iy1), (ix1, iy1)][e]; sx, sy = (1 if e in (0, 2) else -1), (1 if e < 2 else -1); g = int(r.integers(70, 120))
                d.polygon([(cx, cy), (cx + sx * w * r.uniform(.15, .6), cy), (cx + sx * w * r.uniform(.05, .25), cy + sy * h * r.uniform(.2, .5)), (cx, cy + sy * h * r.uniform(.2, .9))], fill=(int(g * .8), int(g * .93), g))
        if k > .35: d.line([((ix0 + ix1) // 2, iy0), ((ix0 + ix1) // 2, iy1)], fill=tuple(int(v) for v in r.integers(70, 120, 1).repeat(3)), width=5)
    o = np.asarray(im, np.float32) / 255; s = gaussian_filter(streak, (2, 1.2))[..., None]; return o * (1 - s * .8) + np.array([.13, .085, .05]) * s * .8
q = N / 245
WIN = [(x0 * q, y0 * q, x1 * q, y1 * q) for y0, y1 in ((8, 41), (69, 103), (130, 164), (191, 225)) for x0, x1 in ((8, 54), (77, 105), (138, 167), (192, 238))]
BAL = [(x0 * q, y0 * q, x1 * q, y1 * q) for y0, y1 in ((2, 43), (63, 105), (125, 166), (186, 228)) for x0, x1 in ((2, 60), (63, 121), (124, 182), (185, 243))]
M = f'{R}/residential-building-lowpoly-apartment-block/source/x'; I = f'{R}/oga_industrial_a52_version_0/OGA_industrial_a52_version'
def panel(seed):
    a = load(f'{R}/Soviet_Panel_Apartment_House_3D/spah9lvl.png'); wall = np.median(a[int(178 * q):int(240 * q), int(20 * q):int(150 * q)].reshape(-1, 3), 0); rects = []
    for y0, y1 in ((55, 101), (175, 243)):
        m = np.abs(a - wall).max(-1) > .2; m[:int(y0 * q)] = m[int(y1 * q):] = False; m[:, :int(14 * q)] = m[:, int(186 * q):] = False; m = gaussian_filter(m.astype(np.float32), 1.5) > .45; l, n = label(m)
        for i in range(1, n + 1):
            y, x = np.where(l == i); w, h = np.ptp(x), np.ptp(y)
            if 28 < w < 80 and 28 < h < 80: rects.append((x.min(), y.min(), x.max(), y.max()))
    rects += [(x * q, y * q, (x + 13) * q, (y + 12) * q) for y in range(105, 165, 15) for x in range(10, 138, 16)]
    return worn(ruin(a, rects, seed, .25, 5), .35, .55, seed)
def wins(n, s): return worn(ruin(load(f'{M}/my16wins{n}.png'), WIN, s), .35, .6, s)
def bal(n, s): return worn(ruin(load(f'{M}/balkons{n}.png'), BAL, s, .3, 6), .3, .55, s)
def glazing():  # steel windows of a works hall, most panes gone
    r = np.random.default_rng(9); a = np.zeros((N, N, 3), np.float32); im = Image.new('RGB', (N, N), (58, 44, 34)); d = ImageDraw.Draw(im); n = 8; c = N // n
    for j in range(n):
        for i in range(n):
            k = r.random(); x, y = i * c, j * c; g = r.integers(60, 105); col = (12, 13, 13) if k < .5 else (int(g * .82), int(g * .95), int(g * .92)); d.rectangle((x + 5, y + 5, x + c - 6, y + c - 6), fill=col)
            if .5 < k < .75: d.polygon([(x + r.integers(5, c - 5), y + r.integers(5, c - 5)) for _ in range(5)], fill=(12, 13, 13))
    return worn(np.asarray(im, np.float32) / 255, .1, .7, 77)
def bands():
    a = acg('Concrete042A') * 1.1; y = (np.arange(N) * 2 // N) % 2; red = np.array([.46, .13, .09]); wh = np.array([.62, .6, .55]); p = np.where(y[:, None, None] == 0, red, wh); k = np.clip((noise(9, 14, 5) + .75) * 4, 0, 1)[..., None]; return worn(a * (1 - k) + p * (.7 + .6 * lum(a)[..., None]) * k, .1, .7, 31)
def panels():  # precast slabs, two by two a tile: seams, each a little different, rust below the bolts
    a = acg('Concrete034') * .92; o = np.ones((N, N), np.float32); r = np.random.default_rng(6); h = N // 2
    for j in range(2):
        for i in range(2): o[j * h:(j + 1) * h, i * h:(i + 1) * h] *= r.uniform(.86, 1.1)
    d = np.minimum(np.arange(N) % h, h - np.arange(N) % h); m = np.minimum(d[:, None], d[None]); o *= .35 + .65 * np.clip((m - 1.5) / 5, 0, 1); o *= 1 + .12 * np.exp(-((m - 12) / 6.) ** 2); b = a * o[..., None]; s = np.zeros((N, N), np.float32)
    for y in (60, h + 60):
        for x in (60, h - 60, h + 60, N - 60): L_ = r.integers(60, 260); s[y:y + L_, x - 3:x + 4] = (1 - np.arange(L_) / L_)[:, None] * r.uniform(.4, .9)
    s = gaussian_filter(s, (3, 1.6))[..., None]; return worn(b * (1 - s * .7) + np.array([.24, .11, .05]) * s * .7, .15, .75, 14)
L = [wins(1, 1), wins(3, 2), wins(5, 3), wins(7, 4), bal(1, 5), bal(4, 6), panel(7), panel(8),
     worn(load(f'{M}/whiteplitka.png'), .3, .75, 11), worn(load(f'{M}/podezdwall.png'), .35, .7, 12), worn(load(f'{M}/krisha.png') * 1.1, .4, .5, 13), panels(), acg('Concrete042C'), worn(acg('Concrete036'), 0, .3, 15), acg('CorrugatedSteel007C'), acg('Rust005'),
     acg('MetalPlates010'), worn(acg('Bricks006'), .25, .5, 16), acg('PaintedPlaster016'), glazing(), bands(), load(f'{R}/media/reactor_tex01.png'), worn(load(f'{I}/container_2/container_2.JPG'), .3, .5, 17), acg('PaintedPlaster009')]
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True); A = (np.clip(np.stack(L), 0, 1) * 255).astype(np.uint8); print(A.shape, [round(float(a.mean()) / 255, 2) for a in A])
    for f in range(3):
        o = Image.fromarray(A[f * 8:f * 8 + 8].reshape(-1, N, 3)); o.save(f'{OUT}/surf-{f}.webp', quality=80, method=5); o.resize((512, 4096), 1).save(f'{OUT}/surf-{f}-low.webp', quality=78, method=5)
    S = Image.new('RGB', (1560, 1040))
    for i, a in enumerate(A): S.paste(Image.fromarray(a).resize((258, 258)), (260 * (i % 6), 260 * (i // 6)))
    S.save('/tmp/surf.jpg', quality=88)
