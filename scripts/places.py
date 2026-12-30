"""Bakes the background of the canyon and the ruined city (public/sounds/{gorge,insects,river,hollow}.mp3 and the single sounds there); sources: public/sounds/CREDITS.md.
Usage: python3 scripts/places.py <blanket checkout> <game-sound-effects npm package>/public/sounds public/sounds   (numpy, scipy, ffmpeg)"""
import subprocess, sys, json, os, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, iirpeak, lfilter
BLANKET, SFX, OUT = sys.argv[1:4]; SR = 44100; PAD = .12; rng = np.random.default_rng(11)
def rd(path, ch=1):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True); x = np.frombuffer(r.stdout, np.float32).astype(float); return x if ch == 1 else x.reshape(-1, ch).T
B = lambda n: rd(f'{BLANKET}/data/resources/sounds/{n}.ogg', 2); G = lambda n: rd(f'{SFX}/{n}.mp3')
filt = lambda x, k, f, o=2: sosfilt(butter(o, f, k, fs=SR, output='sos'), x); lp = lambda x, f, o=2: filt(x, 'lowpass', f, o); hp = lambda x, f, o=2: filt(x, 'highpass', f, o); bp = lambda x, a, b, o=1: filt(x, 'bandpass', [a, b], o)
norm = lambda x, p=1.: x * p / (np.abs(x).max() + 1e-9); rms = lambda x: np.sqrt((x ** 2).mean()); T = lambda d: np.arange(int(d * SR)) / SR
speed = lambda x, r: np.interp(np.arange(int(len(x) / r)) * r, np.arange(len(x)), x)
def seam(x, d, over=1.2): n, m = int(d * SR), int(over * SR); y = x[:, :n].copy(); w = np.linspace(0, np.pi / 2, m); y[:, :m] = y[:, :m] * np.sin(w) + x[:, n:n + m] * np.cos(w); return y
def even(x, f=.5, k=.6): l = np.sqrt(np.maximum(lp((np.atleast_2d(x) ** 2).mean(0), f), 0) + 1e-9); return x / np.maximum(l, np.median(l) * k)
def lvl(x, r=.085): return np.tanh(x * r / rms(x) * .8) / .8  # the same loudness for every loop: the mix is made in sound.ts
def slow(d, f, lo, hi): k = np.linspace(0, 2 * np.pi, int(d * SR), endpoint=False); y = sum(np.sin(k * n + rng.uniform(0, 6.3)) / n ** .5 for n in range(1, max(2, int(f * d)) + 1)); y = (y - y.min()) / (y.max() - y.min()); return lo + (hi - lo) * y
def echo(x, t60, wet, bright, slaps):
    n = int(t60 * SR); ir = lp(rng.standard_normal((2, n)) * 10 ** (-3 * np.arange(n) / n), bright); ir[:, :int(.03 * SR)] = 0; k = np.abs(ir).max()
    for d, g, p in slaps: ir[0, int(d * SR)] += g * k * (1 - p); ir[1, int(d * SR)] += g * k * p
    y = np.stack([fftconvolve(x, c) for c in ir]); return np.concatenate([np.stack([x, x]), np.zeros((2, n - 1))], 1) + norm(y, wet * np.abs(x).max())
loops = json.load(open(f'{OUT}/loops.json'))
def save(name, x, loop=False, kb=80, peak=.9):
    x = np.atleast_2d(x); n = x.shape[1]
    if loop: p = int(PAD * SR); loops[name] = [PAD, round(PAD + n / SR, 5)]; x = np.concatenate([x[:, -p:], x, x[:, :p]], 1)
    else: x = norm(x, peak); e = np.nonzero(np.abs(x).max(0) > 10 ** (-50 / 20))[0][-1]; x = x[:, :e + 1].copy(); m = min(int(.3 * SR), e // 3); x[:, -m:] *= np.linspace(1, 0, m); x[:, :60] *= np.linspace(0, 1, 60)
    f = f'{OUT}/{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kb}k', f], input=np.clip(x, -1, 1).T.astype(np.float32).tobytes(), check=True)
    print(name.ljust(10), '%.1fs' % (x.shape[1] / SR), 'peak %.2f rms %.3f' % (np.abs(x).max(), rms(x)), os.path.getsize(f) // 1024, 'KB')
def whistle(w, tones, q, d):  # wind finds the hollow places: a few narrow bands of the same recording that swell and fade on their own
    y = np.zeros((2, int(d * SR)))
    for f, g in tones:
        b, a = iirpeak(f, q, fs=SR)
        for c in (0, 1): t = lfilter(b, a, w[c]); y[c] += t / rms(t) * g * slow(d, .35, 0, 1) ** 2
    return y
D = 18.; long = lambda x: np.concatenate([seam(x, x.shape[1] / SR - 1.3)] * 3, 1)[:, :int(D * SR)]
w = hp(long(even(B('wind')[:, int(1.2 * SR):int(13.8 * SR)])), 130)
save('gorge', seam(lvl(lp(w, 900) / rms(lp(w, 900)) * slow(D, .3, .45, 1) + .7 * whistle(w, ((231, .8), (344, 1.), (517, .6)), 8, D)), 16), True)
save('hollow', seam(lvl(bp(w, 90, 620) / rms(bp(w, 90, 620)) * slow(D, .3, .3, 1) + .9 * whistle(w, ((196, .7), (277, 1.), (415, .9), (622, .45)), 20, D)), 16), True)
s = B('stream')[:, int(30 * SR):int(49 * SR)]; save('river', seam(lvl(even(lp(hp(s, 110), 7000), .6), .07), 17), True, 96)
c = G('opengameart/crickets-4'); c = hp(c, 1500); c2 = np.roll(c, len(c) // 2); save('insects', seam(lvl(np.stack([c + .4 * c2, c2 + .4 * c]) * slow(len(c) / SR, .3, .6, 1), .045), len(c) / SR - 1.3), True, 72)
# single sounds, each with the place around it: rock walls that answer late, or empty concrete rooms
ROCK = ((.31, 5, .8), (.47, 4, .2), (.83, 2.6, .65), (1.22, 1.5, .3)); HALL = ((.06, 6, .3), (.11, 5, .7), (.19, 3, .4))
for i, n in enumerate(('bird-3', 'bird-5'), 1): save(f'bird{i}', echo(hp(G(f'opengameart/{n}'), 1700), 2.4, .3, 4200, ROCK), kb=64)
caw = speed(G('opengameart/crow-1'), .94); q = np.zeros(int(2.4 * SR))
for at, r, g in ((0, 1, 1), (.62, 1.03, .85), (1.3, .97, .6)): y = speed(caw, r) * g; a = int(at * SR); q[a:a + len(y)] += y
save('crow', echo(q, 1.8, .3, 3000, HALL), kb=64)
for i, (n, r) in enumerate((('creak1', .5), ('creak3', .42)), 1): save(f'creak{i}', echo(lp(speed(G(f'rpg-audio/{n}'), r), 4200), 2.6, .5, 1800, HALL), kb=64)
save('clang', echo(lp(speed(G('opengameart/clang-2'), .55), 2600), 3., .6, 1500, HALL), kb=64)
json.dump(loops, open(f'{OUT}/loops.json', 'w'))
