"""Bakes the canyon's big river and its train: public/sounds/{river,rails,diesel,horn}.mp3; sources and licences: public/sounds/CREDITS.md.
Usage: python3 scripts/canyon/sounds.py <VistulaShort.mp3> <blanket checkout>/data/resources/sounds public/sounds   (numpy, scipy, ffmpeg)"""
import subprocess, sys, json, os, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
VIS, BL, OUT = sys.argv[1:4]; SR = 44100; PAD = .12; rng = np.random.default_rng(4)
rd = lambda p: np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float).reshape(-1, 2).T
filt = lambda x, k, f, o=2: sosfilt(butter(o, f, k, fs=SR, output='sos'), x); lp = lambda x, f, o=2: filt(x, 'lowpass', f, o); hp = lambda x, f, o=2: filt(x, 'highpass', f, o)
rms = lambda x: np.sqrt((x ** 2).mean()); lvl = lambda x, r: np.tanh(x * r / rms(x) * .8) / .8
def speed(x, r): t = np.arange(int(x.shape[1] / r)) * r; return np.stack([np.interp(t, np.arange(x.shape[1]), c) for c in x])
def even(x, f, k): l = np.sqrt(np.maximum(lp((x ** 2).mean(0), f), 0) + 1e-9); return x / np.maximum(l, np.median(l) * k)
def seam(x, d, over=1.5): n, m = int(d * SR), int(over * SR); y = x[:, :n].copy(); w = np.linspace(0, np.pi / 2, m); y[:, :m] = y[:, :m] * np.sin(w) + x[:, n:n + m] * np.cos(w); return y
loops = json.load(open(f'{OUT}/loops.json'))
def save(name, x, loop=True, kb=96):
    n = x.shape[1]
    if loop: p = int(PAD * SR); loops[name] = [PAD, round(PAD + n / SR, 5)]; x = np.concatenate([x[:, -p:], x, x[:, :p]], 1)
    f = f'{OUT}/{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kb}k', f], input=np.clip(x, -1, 1).T.astype(np.float32).tobytes(), check=True)
    print(name.ljust(8), '%.1fs' % (n / SR), 'peak %.2f rms %.3f' % (np.abs(x).max(), rms(x)), os.path.getsize(f) // 1024, 'KB')
# The river: four stretches of the same recording over each other, two of them slowed down, so that no single wave stands out and the body of water gets heavy.
v = rd(VIS); D = 24.; cut = lambda a, r: (lambda q: q / rms(q))(even(speed(v[:, int(a * SR):int((a + (D + 3) * r) * SR)], r), .25, .8)[:, :int((D + 2) * SR)])
r = cut(48, 1) + 1.1 * cut(145, .62)[::-1] + .9 * cut(180, .8) + 1.0 * lp(cut(228, .45), 900); save('river', seam(lvl(hp(r, 45), .085), D))
# Wheels over the joints of the rails (the recording is from inside a coach: opened up again with its own upper half, brightened).
t = rd(f'{BL}/train.ogg'); t = np.concatenate([seam(t, 5.6, 1.2)] * 3, 1); hiss = hp(rng.standard_normal(t.shape), 900); env = lp(np.abs(t).mean(0), 25); hiss = lp(hiss, 5200) * env / env.max(); w = t / rms(t) + 1.2 * hp(t, 500) / rms(hp(t, 500)) * .6 + .55 * hiss / rms(hiss); save('rails', lvl(w, .1)[:, :int(11.2 * SR)])
# The engine: a slow big diesel. Pulses of 16 cylinders, each a little different, through the silencer; the blower's note above.
D = 8.; n = int(D * SR); f0 = 11.; T = np.arange(n) / SR; x = np.zeros(n); per = SR / f0; cyl = .75 + .5 * rng.random(8); k = np.exp(-np.arange(int(.05 * SR)) / (.007 * SR)) * np.sin(2 * np.pi * 74 * np.arange(int(.05 * SR)) / SR)
for c in range(int(D * f0)):
    for j in range(8): a = int((c + j / 8) * per + rng.normal(0, 14)) % n; i = (a + np.arange(len(k))) % n; np.add.at(x, i, k * cyl[j] * (.9 + .2 * rng.random()))
no = np.fft.irfft(np.fft.rfft(rng.standard_normal(n)) * np.exp(-(np.fft.rfftfreq(n, 1 / SR) / 700)), n); m = np.abs(x) / np.abs(x).max(); x = x / rms(x) + .55 * no / rms(no) * (.3 + 1.2 * m); wh = sum(g * np.sin(2 * np.pi * round(f * D) / D * T + rng.uniform(0, 6)) for f, g in ((622, .05), (633, .04), (1244, .02))); y = np.tanh(x * .55) + wh; save('diesel', lvl(np.stack([y, np.roll(y, int(.011 * SR))]), .11))
# The horn: three chimes, long, long, short, long; the rock answers.
def blow(d): q = np.arange(int(d * SR)) / SR; e = np.minimum(q / .07, 1) * np.minimum((d - q) / .16, 1); s = sum(np.tanh(2.2 * sum(np.sin(2 * np.pi * f * h * q * (1 - .012 * np.exp(-q * 9))) / h ** 1.1 for h in range(1, 8))) * g for f, g in ((277.2, 1), (329.6, .9), (415.3, .85))); return hp(lp(s, 2600), 190) * e
s = np.zeros(int(7.2 * SR)); at = 0
for d, g in ((1.35, .28), (1.35, .28), (.42, .24), (2.0, 0)): b = blow(d); s[int(at * SR):int(at * SR) + len(b)] += b; at += d + g
ir = lp(rng.standard_normal((2, int(3 * SR))) * 10 ** (-3 * np.arange(int(3 * SR)) / (3 * SR)), 1800); ir[:, :int(.1 * SR)] = 0
for dl, g, p in ((.42, 6, .8), (.71, 5, .2), (1.15, 3, .6)): ir[0, int(dl * SR)] += g * (1 - p); ir[1, int(dl * SR)] += g * p
wet = np.stack([fftconvolve(s, c) for c in ir]); dry = np.concatenate([np.stack([s, s]), np.zeros((2, wet.shape[1] - len(s)))], 1); o = dry / np.abs(s).max() + .4 * wet / np.abs(wet).max(); o[:, -int(.5 * SR):] *= np.linspace(1, 0, int(.5 * SR)); save('horn', o / np.abs(o).max() * .85, False, 80)
json.dump(loops, open(f'{OUT}/loops.json', 'w'))
