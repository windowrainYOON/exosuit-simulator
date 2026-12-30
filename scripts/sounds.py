"""Bakes public/sounds/*.mp3 from free recordings, layered and shaped here (sources and licences: public/sounds/CREDITS.md).
Usage: python3 scripts/sounds.py <atomcut-library checkout> <blanket checkout> <more> public/sounds   (numpy, scipy, ffmpeg)
<more>: a folder with hydraulic_press.ogg and charge_fire.ogg (space-station-14, Resources/Audio/Effects) and Hydraulic2.wav (Retro Arcade Sounds Pack).
Loops carry PAD s of their own other end on both sides, so a decoder's delay cannot open a gap: loop from PAD to PAD + length."""
import subprocess, sys, json, os, numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
SRC, BLANKET, MORE, OUT = sys.argv[1:5]; SR = 44100; PAD = .12; rng = np.random.default_rng(7); os.makedirs(OUT, exist_ok=True)
def rd(path, ch=1):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(r.stdout, np.float32).astype(float); return x if ch == 1 else x.reshape(-1, ch).T
K = lambda n: rd(f'{SRC}/packs/kenney-sci-fi-sounds/audio/{n}.m4a'); I = lambda n: rd(f'{SRC}/packs/kenney-impact-sounds/audio/{n}.m4a')
O = lambda p, n: rd(f'{SRC}/packs/opengameart-{p}/audio/{n}.m4a')
SC, S2, B25 = '50-cc0-sci-fi-sfx', '100-cc0-sfx-2', '25-cc0-bang-firework-sfx'
def filt(x, kind, f, order=2): return sosfilt(butter(order, f, kind, fs=SR, output='sos'), x)
lp = lambda x, f, o=2: filt(x, 'lowpass', f, o); hp = lambda x, f, o=2: filt(x, 'highpass', f, o); bp = lambda x, a, b, o=1: filt(x, 'bandpass', [a, b], o)
def speed(x, r): n = int(len(x) / r); return np.interp(np.arange(n) * r, np.arange(len(x)), x)  # pitch and time together
def glide(x, r0, r1, dur):
    n = int(dur * SR); r = r0 * (r1 / r0) ** np.linspace(0, 1, n); return np.interp(np.cumsum(r) % (len(x) - 1), np.arange(len(x)), x)
T = lambda d: np.arange(int(d * SR)) / SR
nz = lambda d: rng.standard_normal(int(d * SR)); norm = lambda x, p=1.: x * p / (np.abs(x).max() + 1e-9)
def env(d, *keys): return np.interp(T(d), *zip(*keys))
def mix(d, *layers):
    y = np.zeros(int(d * SR))
    for x, g, at in layers: a = int(at * SR); m = min(len(x), len(y) - a); y[a:a + m] += norm(x)[:m] * g
    return y
def sat(x, k): return np.tanh(x * k) / np.tanh(k)
def room(x, t60, wet, bright=3500):  # city: a few slaps off the fronts, then a dark tail
    n = int(t60 * SR); ir = rng.standard_normal(n) * 10 ** (-3 * np.arange(n) / n); ir = lp(ir, bright); ir[:int(.02 * SR)] = 0
    for d, g in ((.071, 9), (.13, 6), (.21, 4)): ir[int(d * SR)] += g * np.abs(ir).max()
    y = fftconvolve(x, ir); return np.concatenate([x, np.zeros(n - 1)]) + norm(y, wet * np.abs(x).max())
def fade(x, a=.002, b=.05):
    x = x.copy(); na, nb = int(a * SR), max(1, int(b * SR)); x[..., :na] *= np.linspace(0, 1, na); x[..., -nb:] *= np.linspace(1, 0, nb); return x
def boom(d, f0, f1, tau, drop=.09):  # the push in the stomach
    t = T(d); f = f1 + (f0 - f1) * np.exp(-t / drop); return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / tau) * np.minimum(1, t / .004)
def crackle(d, rate, lo=1500, hi=9000):  # electricity: random snaps in bursts
    n = int(d * SR); gate = np.repeat(rng.random(int(d * 30) + 2), SR // 30)[:n] ** 2; p = (rng.random(n) < rate / SR * gate * 3) * rng.normal(0, 1, n) * rng.random(n); return bp(p, lo, hi)
def phone(x, low=.34, high=.07):
    """A phone's speaker starts at about 200 Hz: the push below may take at most `low` of the energy, the snap over 2 kHz at least `high`."""
    so = lambda k, f: sosfiltfilt(butter(4, f, k, fs=SR, output='sos'), x); a, c = so('lowpass', 190), so('highpass', 2000); b = x - a - c; E = lambda y: (y ** 2).sum() + 1e-12
    ga = min(1, np.sqrt(low / (1 - low) * (E(b) + E(c)) / E(a))); gc = np.clip(np.sqrt(high / (1 - high) * (E(b) + ga ** 2 * E(a)) / E(c)), 1, 3.5); return hp(ga * a + b + gc * c, 32)
meta = {}
def save(name, x, loop=False, peak=.9, kb=96):
    x = np.atleast_2d(x if loop or name == 'lock' else sat(norm(phone(x)), 1.5)); x = x * peak / np.abs(x).max(); n = x.shape[1]
    if not loop: e = np.nonzero(np.abs(x).max(0) > 10 ** (-52 / 20))[0][-1]; x = fade(x[:, :e + 1], 0, min(.15, e / SR / 4)); n = x.shape[1]
    if loop: p = int(PAD * SR); x = np.concatenate([x[:, -p:], x, x[:, :p]], 1); meta[name] = [PAD, round(PAD + n / SR, 5)]
    raw = x.T.astype(np.float32).tobytes(); f = f'{OUT}/{name}.mp3'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(x.shape[0]), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kb}k', '-ar', str(SR), f], input=raw, check=True)
    print(name.ljust(12), '%.2fs' % (n / SR), 'loop' if loop else '', '%dKB' % (os.path.getsize(f) // 1024))
def seam(x, d, over=.8):  # a loop of d s out of a longer take: the end dissolves into the start, equal power
    n, m = int(d * SR), int(over * SR); x = np.atleast_2d(x); y = x[:, :n].copy(); w = np.linspace(0, np.pi / 2, m); y[:, :m] = y[:, :m] * np.sin(w) + x[:, n:n + m] * np.cos(w); return y
rep = lambda x, d: np.tile(x, int(np.ceil(d * SR / len(x))))[:int(d * SR)]
# --- engines. Thrust: low fire, torn air over it, uneven like a real jet; the reactor and its turbine are separate, their pitch follows the power.
D = 9.2; tear = bp(nz(D), 120, 900) * (1 + .55 * norm(lp(nz(D), 11))) * (1 + .35 * norm(lp(nz(D), 1.3)))
skew = np.maximum(0, bp(nz(D), 90, 700)) ** 2.2  # crackle of a full thrust: one-sided bursts
fire = sum(rep(speed(K(f'thruster-fire-00{i}'), r), D) for i, r in ((0, 1.), (1, .84), (3, .71)))
save('thrust', seam(lp(mix(D, (lp(fire, 1400), .8, 0), (tear, .75, 0), (skew, .35, 0), (lp(nz(D), 70), .5, 0)), 5200), 8), True, kb=112)
save('reactor', seam(mix(6.2, (rep(K('space-engine-low-000'), 6.2), .8, 0), (rep(speed(K('space-engine-003'), .5), 6.2), .6, 0), (rep(lp(K('engine-circular-002'), 900), 6.2), .3, 0)), 5, .6), True)
save('turbine', seam(mix(6.2, (rep(bp(K('engine-circular-000'), 700, 6000), 6.2), .5, 0), (rep(bp(speed(K('engine-circular-003'), 1.5), 900, 7000), 6.2), .5, 0)), 5, .6), True, kb=80)
# --- air: a real wind, and the rush of speed: gusts torn off the edges of the armour
w = rd(f'{BLANKET}/data/resources/sounds/wind.ogg', 2); n = int(12.5 * SR); w = w[:, int(1.2 * SR):][:, :n]
lvl = np.sqrt(lp((w ** 2).mean(0), .8) + 1e-6); save('wind', seam(w / np.maximum(lvl, np.median(lvl) * .5), 11.5, .9), True)
D = 8.2; gust = 1 + .5 * norm(lp(nz(D), 2.2)) + .3 * norm(lp(nz(D), 9))
save('rush', seam(np.stack([mix(D, (bp(nz(D), 180, 1100) * gust, .8, 0), (bp(nz(D), 60, 260) * np.roll(gust, 9000), .9, 0), (bp(nz(D), 1200, 3200) * gust ** 2, .22, 0)) for _ in 'LR']), 7), True)
# --- city
city = rd(f'{BLANKET}/data/resources/sounds/city.ogg', 2); save('city', seam(city, city.shape[1] / SR - 1.2, 1.1), True)
hw = rd(f'{SRC}/packs/opengameart-{S2}/audio/sfx100v2-loop-highway.m4a', 2); save('traffic', seam(lp(hw, 5500), hw.shape[1] / SR - .9, .8), True)
# --- weapons. Charge: a rising loop, its pitch is played by the game; fire: snap, body, push, city tail.
c = sum(np.sin(2 * np.pi * f * T(4)) / k for k, f in enumerate((110, 165, 220.5, 330.25, 441, 659.5), 1)); c *= 1 + .3 * np.sin(2 * np.pi * 27 * T(4))
# The charge: the whine of a real electric charger. It climbs in the recording; played at the inverse of its own pitch it stands still, so that it loops.
seg = rd(f'{MORE}/charge_fire.ogg')[int(.05 * SR):int(1. * SR)]; n, hop, tr = 4096, 512, []
for i in range(0, len(seg) - n, hop):
    P = np.abs(np.fft.rfft(seg[i:i + n] * np.hanning(n), 4 * n)); f = np.fft.rfftfreq(4 * n, 1 / SR); w = (f > (1700 if not tr else tr[-1] * .96)) & (f < (9000 if not tr else tr[-1] * 1.06)); tr.append(f[w][P[w].argmax()])
pit = np.interp(np.arange(len(seg)), np.arange(len(tr)) * hop + n / 2, tr); at, q = [], 0.
while q < len(seg) - 2: at.append(q); q += tr[0] / pit[int(q)]
x = hp(np.interp(at, np.arange(len(seg)), seg), 700); x = seam(x, len(x) / SR - .32, .3)[0]; save('charge', seam(np.tile(x, 8), len(x) * 6 / SR, .05), True, 0.37)
for i, (a, r) in enumerate((('laser-large-002', .82), ('laser-large-003', .86), ('laser-large-004', .78)), 1):
    x = mix(.9, (speed(K(a), r), .75, 0), (hp(O(B25, 'shot-02'), 500), .35, 0), (boom(.5, 210, 58, .11), .75, 0), (speed(O(SC, 'explosion-02'), 1.25), .4, .01), (crackle(.5, 220) * np.exp(-T(.5) / .12), .3, .01)); save(f'palm{i}', fade(room(sat(x, 1.6), 1.1, .30), b=.4))
x = mix(2.6, (speed(K('laser-large-000'), .5), .7, 0), (K('low-frequency-explosion-000'), .9, 0), (speed(K('explosion-crunch-004'), .8), .6, .02), (O(B25, 'cannon-01'), .6, 0), (boom(1.4, 170, 34, .42, .16), 1., 0)); save('chest', fade(room(sat(x, 2.), 2.4, .42, 2200), b=.8), kb=112)
save('sizzle', seam(mix(3.4, (crackle(3.4, 420, 900, 8000), .5, 0), (rep(bp(speed(K('engine-circular-004'), .7), 90, 2600), 3.4) * (1 + .5 * np.sin(2 * np.pi * 46 * T(3.4))), .8, 0), (rep(lp(speed(K('laser-large-001'), .3), 300), 3.4), .1, 0)), 2.8, .4), True)
x = mix(2.4, (O(B25, 'cannon-04'), .6, 0), (speed(K('explosion-crunch-003'), 1.1), .6, 0), (boom(.8, 190, 46, .2), .8, 0), (hp(lp(nz(2), 3800), 200) * env(2, (0, 1), (.15, .7), (2, 0)), .4, .02)); save('rocket', fade(room(sat(x, 1.7), 1.6, .34), b=.6))
jet = lp(mix(2.8, (rep(K('thruster-fire-002'), 2.8), .7, 0), (tear[:int(2.8 * SR)], .8, 0)), 4200) * env(2.8, (0, 0), (.03, 1), (.35, .8), (2.8, 0))
x = mix(3.2, (O(S2, 'sfx100v2-air-02'), .16, 0), (O(B25, 'shot-01'), .5, 0), (boom(.3, 160, 70, .07), .5, 0), (K('impact-metal-001'), .3, 0), (jet, .8, .3), (O(SC, 'rocket-01'), .5, .3), (boom(.6, 130, 48, .16), .6, .3)); save('missile', fade(room(sat(x, 1.5), 1.4, .28), b=.8))
for i, (a, b, r) in enumerate((('explosion-crunch-001', 'explosion-01', .8), ('explosion-crunch-003', 'explosion-01', .7), ('explosion-crunch-000', 'explosion-02', .66)), 1):
    th = O(S2, 'sfx100v2-thunder-01')[int(1.2 * SR):]; x = mix(3.6, (O(B25, f'cannon-0{i}'), .6, 0), (speed(K(a), r), .9, 0), (speed(O(SC, b), .7), .7, 0), (boom(1.2, 120, 32, .34, .12), .9, 0), (lp(th, 700), .35, .12), (hp(lp(nz(3) * (rng.random(3 * SR) < .002) * 1., 4200), 700) * env(3, (0, 0), (.2, 1), (3, 0)), .16, .15)); save(f'boom{i}', fade(room(sat(x, 1.9), 2.2, .36, 2400), b=1.), kb=80)
# --- body: ignition, landings, steps, flaps, the bang of the vapour ring, a lock
x = mix(1.9, (boom(1., 130, 36, .26, .12), 1., 0), (speed(K('low-frequency-explosion-001'), .8), .6, 0), (lp(mix(1.8, (rep(K('thruster-fire-003'), 1.8), .6, 0), (tear[:int(1.8 * SR)], .9, 0)), 3600) * env(1.8, (0, 0), (.02, 1), (.25, .7), (1.8, 0)), .9, 0)); save('ignite', fade(sat(x, 1.6), b=.5))
x = mix(2.2, (I('impact-plate-heavy-001'), .8, 0), (I('impact-metal-heavy-001'), .5, .004), (O(B25, 'bang-03'), .6, 0), (boom(1., 125, 30, .28, .1), 1., 0), (hp(O(S2, 'sfx100v2-stones-01'), 300), .4, .06), (O(S2, 'sfx100v2-stones-02'), .3, .22)); save('slam', fade(room(sat(x, 1.8), 1.5, .26, 2600), b=.5))
x = mix(.8, (I('impact-plate-medium-000'), .7, 0), (I('impact-metal-medium-001'), .22, .003), (boom(.4, 110, 45, .09), .7, 0)); save('land', fade(sat(x, 1.4), b=.2), kb=80)
for i, m in enumerate(('plate-light-000', 'plate-light-001', 'plate-medium-001'), 1):
    x = mix(.34, (I(f'impact-{m}'), .7, 0), (I(f'footstep-concrete-00{i - 1}'), .7, 0), (bp(I(f'impact-metal-light-00{i % 2}'), 900, 4500), .1, .012), (boom(.2, 95, 52, .05), .5, 0)); save(f'step{i}', fade(x, b=.12), kb=64)
# one motor per stride: a hydraulic press winds up, carries the leg over and runs down, the oil hissing as the foot lands
D = .46; r = np.interp(T(D) / D, (0, .6, 1), (1, 1.05, .6)); press = rd(f'{MORE}/hydraulic_press.ogg')[:int(.8 * SR)]
x = mix(D, (hp(np.interp(np.cumsum(r) % (len(press) - 1), np.arange(len(press)), press), 160), 1, 0), (hp(rd(f'{MORE}/Hydraulic2.wav')[-int(.38 * SR):], 900) * env(.38, (0, 0), (.05, .5), (.38, 0)), .18, .2)) * env(D, (0, 0), (.05, .9), (.3, 1), (D, 0))
save('servo', fade(x, .004, .08), kb=80, peak=.85)
save('flaps', fade(mix(.7, (lp(O(S2, 'sfx100v2-air-01')[:int(.6 * SR)], 2600), .12, 0), (I('impact-metal-medium-000'), .3, .02), (speed(I('impact-metal-light-001'), .8), .25, .09), (lp(nz(.5), 900) * env(.5, (0, 0), (.08, 1), (.5, 0)), .5, .04)), b=.25), kb=64)
save('ring', fade(room(mix(2.2, (O(B25, 'cannon-02'), .5, 0), (boom(1.2, 110, 28, .3, .08), 1., 0), (lp(O(S2, 'sfx100v2-thunder-01')[int(1.2 * SR):], 500), .6, .05)), 2.2, .4, 1500), b=1.), kb=80)
t = T(.11); save('lock', fade(np.sin(2 * np.pi * 1320 * t) * np.exp(-t / .03) + np.r_[np.zeros(int(.045 * SR)), np.sin(2 * np.pi * 1980 * t[:len(t) - int(.045 * SR)]) * np.exp(-t[:len(t) - int(.045 * SR)] / .025)], b=.02), kb=64, peak=.5)
# --- rain: a real one; drops on the armour, dense and small, now and then one that rings; a foot in water (at the end: the noise of the others stays the same)
w = rd(f'{BLANKET}/data/resources/sounds/rain.ogg', 2)[:, int(66 * SR):int(81 * SR)]; lvl = np.sqrt(lp((w ** 2).mean(0), .6) + 1e-9)
save('rain', seam(np.stack([hp(c, 90) for c in np.clip(w / np.maximum(lvl, np.median(lvl) * .7), -5, 5)]), 13, 1.2), True, kb=112)
def drops(d, rate, tone, k):
    x = np.zeros(int((d + .2) * SR))
    for t in rng.uniform(0, d, int(d * rate)):
        i = int(t * SR); y = tone() * min(rng.pareto(2.2) + .15, 5) * k; x[i:i + len(y)] += y[:len(x) - i]
    return x[:int(d * SR)]
def tick(): n = int(.03 * SR); f = rng.uniform(1500, 5200); t = np.arange(n) / SR; return (np.sin(2 * np.pi * f * (t + 1.5 * t * t)) * .5 + rng.standard_normal(n) * .5) * np.exp(-t / rng.uniform(.0015, .006))
metal = [hp(speed(I(f'impact-metal-light-00{i}'), 2.1), 1600)[:int(.12 * SR)] for i in range(5)]
save('patter', seam(np.stack([mix(8.2, (drops(8.2, 90, tick, .1), 1, 0), (drops(8.2, 5, lambda: fade(metal[rng.integers(5)], 0, .06) * .5, .12), 1, 0), (hp(nz(8.2), 3500), .035, 0)) for _ in 'LR']), 7), True)
D = .34; x = mix(D, (bp(nz(D), 700, 5200) * env(D, (0, 0), (.012, 1), (.06, .35), (.11, .5), (D, 0)), .7, 0), (hp(nz(D), 3000) * env(D, (0, 0), (.03, .5), (.12, .25), (D, 0)), .4, 0), (boom(.16, 240, 110, .03), .5, 0), (drops(D, 60, tick, .2), .6, .05)); save('splash', fade(x, .002, .1), kb=64)
json.dump(meta, open(f'{OUT}/loops.json', 'w')); print(sum(os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)) // 1024, 'KB')
