"""Bakes the sounds of the suit check: bay (loop: the hum he stands in), press (a cylinder pushes a plate open), latch (it falls shut and locks), sweep (all of them, one wave), surge (the power comes on).
Usage: python3 scripts/check_sounds.py public/sounds   (numpy, scipy, ffmpeg). Made from tones and noise, with the game's own servo, flaps, land, clang and reactor (CREDITS.md) laid under them."""
import subprocess, sys, json, os, numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
OUT = sys.argv[1]; SR = 44100; PAD = .12; rng = np.random.default_rng(21)
def rd(n): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{OUT}/{n}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def filt(x, k, f, o=2): return sosfilt(butter(o, f, k, fs=SR, output='sos'), x)
T = lambda d: np.arange(int(d * SR)) / SR; norm = lambda x, p=1.: x * p / (np.abs(x).max() + 1e-9); nz = lambda d: rng.standard_normal(int(d * SR)); env = lambda d, *k: np.interp(T(d), *zip(*k)); sat = lambda x, k: np.tanh(x * k) / np.tanh(k)
speed = lambda x, r: np.interp(np.arange(int(len(x) / r)) * r, np.arange(len(x)), x)
def mix(d, *L):
    y = np.zeros(int(d * SR))
    for x, g, at in L: a = int(at * SR); m = min(len(x), len(y) - a); y[a:a + m] += norm(x)[:m] * g
    return y
def room(x, t60=.9, wet=.16, bright=3000):
    n = int(t60 * SR); ir = filt(rng.standard_normal(n) * 10 ** (-3 * np.arange(n) / n), 'lowpass', bright); ir[:int(.012 * SR)] = 0; y = fftconvolve(x, ir); return np.concatenate([x, np.zeros(n - 1)]) + norm(y, wet * np.abs(x).max())
def fade(x, a=.002, b=.06): x = x.copy(); na, nb = int(a * SR), int(b * SR); x[:na] *= np.linspace(0, 1, na); x[-nb:] *= np.linspace(1, 0, nb); return x
def whine(d, f0, f1, h=(1, .55, .4, .22, .16, .1)):   # a pump under load: gear tone with its harmonics, a little rough
    t = T(d); f = f0 * (f1 / f0) ** (t / d) * (1 + .006 * np.sin(2 * np.pi * 27 * t)); p = 2 * np.pi * np.cumsum(f) / SR; return sum(a * np.sin((k + 1) * p + k) for k, a in enumerate(h)) * (1 + .25 * np.sin(p / 7))
def oil(d, lo, hi): x = filt(nz(d), 'bandpass', [lo, hi], 2); return x * (1 + .5 * np.sin(2 * np.pi * 41 * T(d)))   # fluid through a valve: narrow and dark, no open hiss
def clunk(f=(212, 388, 655, 1130, 1790), tau=.045, d=.35): t = T(d); return sum(np.sin(2 * np.pi * q * t + i) * np.exp(-t / (tau / (1 + .35 * i))) / (1 + .5 * i) for i, q in enumerate(f)) + .5 * filt(nz(d), 'bandpass', [900, 4200]) * np.exp(-t / .008)
def phone(x, low):   # a phone's speaker starts at about 200 Hz: below that at most this share of the energy
    b = sosfiltfilt(butter(4, 200, 'lowpass', fs=SR, output='sos'), x); h = x - b; return h + b * min(1, np.sqrt(low / (1 - low) * (h ** 2).sum() / (b ** 2).sum()))
def save(n, x, peak=.84, rate='112k'): x = filt(x, 'highpass', 38); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate, f'{OUT}/{n}.mp3'], input=norm(x, peak).astype(np.float32).tobytes(), check=True)
servo, land, clang, flaps, reactor = [rd(n) for n in ('servo', 'land', 'clang', 'flaps', 'reactor')]
# press: valve, the cylinder runs out against the load, a soft stop
d = .62; save('press', room(fade(mix(d, (clunk((340, 610, 1240, 2100), .016, .12), .42, 0), (whine(.40, 205, 330) * env(.40, (0, 0), (.05, 1), (.30, .8), (.40, 0)), .62, .02), (oil(.44, 520, 1900) * env(.44, (0, 0), (.03, 1), (.16, .55), (.44, 0)), .40, .015), (speed(servo, 1.15), .34, .01), (clunk((176, 342, 590, 980), .035, .25), .40, .31))), .5, .12))
# latch: it runs back, the plate meets its frame, the bolt goes in
d = .62; save('latch', room(fade(mix(d, (whine(.24, 300, 190) * env(.24, (0, 0), (.04, 1), (.24, .2)), .34, 0), (oil(.22, 420, 1400) * env(.22, (0, .2), (.1, 1), (.22, 0)), .22, 0), (clunk(), 1, .235), (speed(land, 1.5), .45, .235), (clunk((520, 930, 1710, 2600), .02, .15), .5, .33))), .6, .14))
# sweep: thirty cylinders from the soles up, each a little higher, and all back again
p, l = rd('press'), rd('latch'); L = [(speed(p, .8 + .45 * u + rng.normal(0, .04)), .30 + .1 * rng.random(), .02 + 1.45 * u) for u in np.linspace(0, 1, 26)] + [(speed(l, .85 + .4 * u + rng.normal(0, .04)), .22 + .1 * rng.random(), .86 + 1.45 * u) for u in np.linspace(0, 1, 26)]
d = 3.3; save('sweep', fade(sat(mix(d, *L, (whine(2.6, 92, 168) * env(2.6, (0, 0), (.5, .7), (1.5, 1), (2.6, 0)), .55, 0)), 1.5), .01, .3), .88)
# surge: the reactors come up and hold
d = 2.1; t = T(d); r = np.resize(reactor, int(d * SR) * 2); up = np.interp(np.cumsum(.55 + .75 * np.clip(t / .7, 0, 1) ** 2), np.arange(len(r)), r); ch = sum(np.sin(2 * np.pi * np.cumsum(f * (.5 + .5 * np.clip(t / .55, 0, 1) ** 1.5)) / SR) / (1 + i) for i, f in enumerate((220, 330.6, 441, 662)))
save('surge', phone(room(fade(mix(d, (up * env(d, (0, 0), (.6, 1), (1.2, .55), (d, 0)), 1, 0), (ch * env(d, (0, 0), (.55, 1), (.9, .5), (d, 0)), .55, 0), (clunk((150, 297, 520, 890), .09, .6), .7, .56)), .02, .3), 1.1, .2), .35))
# bay: mains hum and its overtones, the reactor at rest breathing under it, a pump far off, a relay now and then
N = 14.; d = N + 1.; t = T(d); x = .30 * sum(a * np.sin(2 * np.pi * 60 * k * t + k) for k, a in ((1, .5), (2, 1), (3, .5), (4, .75), (6, .4), (8, .22), (12, .12))) * (1 + .1 * np.sin(2 * np.pi * t / 7)); rr = np.resize(speed(reactor[int(.3 * SR):int(5 * SR)], .62), len(t)); x += .30 * filt(norm(rr), 'lowpass', 1400) * (.75 + .25 * np.sin(2 * np.pi * t / 3.5)); x += .16 * norm(filt(nz(d), 'bandpass', [180, 620])) 
for at in np.arange(.2, d - .6, .875): a = int(at * SR); q = oil(.34, 260, 760) * np.hanning(int(.34 * SR)); x[a:a + len(q)] += .10 * norm(q)
for at, f in ((1.9, 1480), (2.02, 1480), (6.4, 1180), (9.7, 1760), (9.79, 1760), (9.88, 1760), (12.6, 1320)): a = int(at * SR); q = np.sin(2 * np.pi * f * T(.05)) * np.hanning(int(.05 * SR)); x[a:a + len(q)] += .045 * q
n, m = int(N * SR), int(1. * SR); w = np.sqrt(np.linspace(0, 1, m)); y = x[:n].copy(); y[:m] = y[:m] * w + x[n:n + m] * w[::-1]; pad = int(PAD * SR); y = np.concatenate([y[-pad:], y, y[:pad]])
loops = json.load(open(f'{OUT}/loops.json')); loops['bay'] = [PAD, PAD + N]; json.dump(loops, open(f'{OUT}/loops.json', 'w')); save('bay', phone(y, .3), .7)
