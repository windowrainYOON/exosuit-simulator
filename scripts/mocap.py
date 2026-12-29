"""Bakes takes of the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free to use; BVH conversion by Bruce Hahne)
into the suit's ground clips: public/models/ground.json, same frame layout as anims.json (scripts/anim2json.mjs).
Usage: python3 scripts/mocap.py <cmu-mocap checkout> public/models/anims.json public/models/ground.json   (numpy, scipy)"""
import os, sys, json, numpy as np
from scipy.spatial.transform import Rotation as R
from scipy.ndimage import gaussian_filter1d
SRC, ANIMS, OUT = sys.argv[1:4]
FPS = 30
def load(f):
    L = open(f).read().split('\n'); names, par, off, ch, st, i, cur = [], [], [], [], [], 0, None
    while not L[i].strip().startswith('MOTION'):
        t = L[i].split(); i += 1
        if not t: continue
        if t[0] in ('ROOT', 'JOINT'): names.append(t[1]); par.append(st[-1] if st else -1); ch.append([]); off.append(None); cur = len(names) - 1
        elif t[0] == 'End': cur = None
        elif t[0] == '{': st.append(cur if cur is not None else -2)
        elif t[0] == '}': st.pop()
        elif t[0] == 'OFFSET' and st[-1] != -2: off[st[-1]] = [float(x) for x in t[1:4]]
        elif t[0] == 'CHANNELS': ch[st[-1]] = t[2:]
    dt = float(L[i + 2].split()[-1]); D = np.array([[float(x) for x in l.split()] for l in L[i + 3:] if l.strip()])[1:]  # frame 0 is the T-pose
    q, p, c = [], [], 0
    for j in range(len(names)):
        pos = np.tile(off[j], (len(D), 1)).astype(float); ax, an = '', []
        for k, x in enumerate(ch[j]):
            if x.endswith('position'): pos[:, 'XYZ'.index(x[0])] = D[:, c + k]
            else: ax += x[0]; an.append(D[:, c + k])
        c += len(ch[j]); r = R.from_euler(ax, np.stack(an, 1), degrees=True)  # moving axes in channel order (upper case = intrinsic)

        q.append(r if par[j] < 0 else q[par[j]] * r); p.append(pos if par[j] < 0 else p[par[j]] + q[par[j]].apply(pos))
    return dt, {n: x * 0.056444 for n, x in zip(names, p)}, dict(zip(names, q))
A = json.load(open(ANIMS)); HAND = A['clips']['Idle']['frames'][0][38:50]
def frames(name, t0, t1, mirror=False, smooth=0.012):
    dt, P, Q = load(f'{SRC}/data/{int(name.split("_")[0]):03d}/{name}.bvh')
    n = len(P['Hips']); a, b = round(t0 / dt), min(n - 1, round(t1 / dt))
    h = P['Hips']; way = h[min(n - 1, a + round(.4 / dt))] - h[a] if t0 >= 0 else 0
    if np.hypot(way[0], way[2]) < .15: d = h[b] - h[a]; way = d if np.hypot(d[0], d[2]) > .3 else Q['Hips'][a].apply([0, 0, 1])
    yaw = np.arctan2(way[0], way[2]); inv = R.from_euler('y', -yaw)
    idx = np.round(np.linspace(a, b, max(2, round((b - a) * dt * FPS) + 1))).astype(int)
    P = {k: inv.apply(gaussian_filter1d(v, max(.01, smooth / dt), axis=0))[idx] for k, v in P.items()}; q = lambda k: inv * Q[k][idx]
    d = lambda u, v: (lambda w: w / np.linalg.norm(w, axis=1, keepdims=True))(P[v] - P[u])
    out = np.zeros((len(idx), 50)); hips = q('Hips') ; chest = hips.inv() * q('Spine1')
    # the rest pose of the skeleton faces +Z upright, so these are rotations from standing straight, as in the suit's clips
    for s, S in enumerate(('Left', 'Right')):
        out[:, 6*s:6*s+3] = d(S + 'Arm', S + 'ForeArm'); out[:, 6*s+3:6*s+6] = d(S + 'ForeArm', S + 'Hand')
        o = 12 + 7 * s; out[:, o:o+3] = d(S + 'UpLeg', S + 'Leg'); out[:, o+3:o+6] = d(S + 'Leg', S + 'Foot')
        # ankle: the sole's pitch (foot to toe base) against the shin, 0 = at right angles
        toe = d(S + 'Foot', S + 'ToeBase'); sn = out[:, o+3:o+6]
        out[:, o+6] = np.pi / 2 - np.arccos(np.clip((toe * -sn).sum(1), -1, 1)) if False else np.arccos(np.clip((toe * -sn).sum(1), -1, 1)) - np.pi / 2
    out[:, 26:30] = hips.as_quat(); out[:, 30:34] = chest.as_quat(); out[:, 34:36] = .75; out[:, 38:50] = HAND
    v = np.linalg.norm(np.gradient(gaussian_filter1d(P['Hips'][:, [0, 2]], 1.2, axis=0), axis=0), axis=1) * FPS
    foot = [P[S + 'Foot'] - P['Hips'] for S in ('Left', 'Right')]
    if mirror:
        m = out.copy(); sx = np.array([-1, 1, 1])
        for u, w in ((0, 6), (3, 9), (12, 19), (15, 22), (38, 44), (41, 47)): m[:, u:u+3] = out[:, w:w+3] * sx; m[:, w:w+3] = out[:, u:u+3] * sx
        m[:, 18], m[:, 25] = out[:, 25], out[:, 18]
        for u in (26, 30): m[:, u:u+4] = out[:, u:u+4] * np.array([1, -1, -1, 1])
        out = m; foot = [f * sx for f in foot[::-1]]
    return out, v, foot, P
def clean(f):
    for u in (0, 3, 6, 9, 12, 15, 19, 22): f[:, u:u+3] /= np.linalg.norm(f[:, u:u+3], axis=1, keepdims=True)
    for u in (26, 30):
        for i in range(1, len(f)):
            if f[i, u:u+4] @ f[i-1, u:u+4] < 0: f[i, u:u+4] *= -1
        f[:, u:u+4] /= np.linalg.norm(f[:, u:u+4], axis=1, keepdims=True)
    return f
def wide(f, arm=.13, leg=.03):  # the armour is wider than the actor: arms and legs a little out
    for u, s, a in ((0, 1, arm), (3, 1, arm * .8), (6, -1, arm), (9, -1, arm * .8), (12, 1, leg), (15, 1, leg), (19, -1, leg), (22, -1, leg)):
        f[:, u:u+3] = R.from_euler('z', s * a).apply(f[:, u:u+3])
    return f
clips = {}
def manly(f, hip_roll=.45, hip_yaw=.75, chest=1.1, legs=-.012, arms=.10, elbow=.12, lean=.03):
    """A big man in armour: the pelvis stays level and square, the shoulders do the work, feet under the hips, arms just clear of the body."""
    e = lambda q: R.from_quat(q).as_euler('yxz'); h = e(f[:, 26:30]); w = (R.from_quat(f[:, 26:30]) * R.from_quat(f[:, 30:34])).as_euler('yxz'); m = h.mean(0); mw = w.mean(0)
    h2 = np.c_[(h[:, 0] - m[0]) * hip_yaw, m[1] * .5 + lean + (h[:, 1] - m[1]) * .6, (h[:, 2] - m[2]) * hip_roll]
    w2 = np.c_[(w[:, 0] - mw[0]) * chest, lean * 1.5 + (w[:, 1] - mw[1]) * .7, (w[:, 2] - mw[2]) * 1.1]
    H = R.from_euler('yxz', h2); f[:, 26:30] = H.as_quat(); f[:, 30:34] = (H.inv() * R.from_euler('yxz', w2)).as_quat()
    for s, u, k in ((1, 0, 12), (-1, 6, 19)):
        for a, g in ((u, arms), (u + 3, arms * .7), (k, legs), (k + 3, legs)): f[:, a:a+3] = R.from_euler('z', s * g).apply(f[:, a:a+3])
        f[:, u+3:u+6] = R.from_euler('x', -elbow).apply(f[:, u+3:u+6])
    return f
def pace(f):
    """Ground speed at which the standing foot of the suit's own legs does not slide (its legs are longer than the actor's)."""
    p = [f[:, k:k+3] * .4073 + f[:, k+3:k+6] * .5146 for k in (12, 19)]; low = p[0][:, 1] < p[1][:, 1]
    v = [-(np.roll(q[:, 2], -1) - np.roll(q[:, 2], 1)) * FPS / 2 for q in p]; return float(np.median(np.where(low, v[0], v[1])))
def put(name, f, sp, dur, arm=.13, leg=.03, **k):
    f = clean(wide(f, arm, leg)); clips[name] = dict(dur=round(dur, 3), speed=round(float(np.mean(sp)), 3), **k, frames=[[round(float(x), 3) for x in r] for r in f])
    print(name.ljust(12), 'dur %.2f' % dur, 'frames', len(f), 'speed %.2f..%.2f' % (sp.min(), sp.max()))
def loop(name, take, t0, t1, seam=.18, **k):
    """One stride (left foot furthest forward to the same again), the seam blended over, phase 0 = left foot forward."""
    f, v, foot, _ = frames(take, t0, t1); f = clean(f); z = foot[0][:, 2]
    best = None
    for a in range(len(f)):
        for b in range(a + round(.45 * FPS), min(len(f), a + round(1.4 * FPS))):
            e = np.abs(f[a, :26] - f[b, :26]).sum() + 6 * np.abs(f[a, 26:34] - f[b, 26:34]).sum()
            if a and b < len(f) - 1: e += np.abs((f[a+1, :26] - f[a-1, :26]) - (f[b+1, :26] - f[b-1, :26])).sum()
            else: e += 1
            if best is None or e < best[0]: best = (e, a, b)
    e, a, b = best; g = f[a:b].copy(); n = b - a; w = max(2, round(n * seam)); d = f[b] - f[a]
    for i in range(n): g[i] -= d * (i / n)  # the drift between the ends, spread over the stride
    r = int(np.argmax(foot[0][a:b, 2] - foot[1][a:b, 2])); g = np.roll(g, -r, axis=0); print('  seam %.2f' % e, take, a, b)
    put(name, g, np.full(n, pace(g)), n / FPS, **k)
def half(name, take, t0, t1, step=(9, 13), **st):
    """A stride made of one step and its mirror image: an even gait from a short take, one small seam instead of a long one."""
    f, v, foot, _ = frames(take, t0, t1); m, _, _, _ = frames(take, t0, t1, mirror=True); f, m = clean(f), clean(m); lead = (foot[0] - foot[1])[:, 2]
    diff = lambda x, y: np.abs(x[:26] - y[:26]).sum() + 6 * min(np.abs(x[26:30] - y[26:30]).sum(), np.abs(x[26:30] + y[26:30]).sum()) + 6 * min(np.abs(x[30:34] - y[30:34]).sum(), np.abs(x[30:34] + y[30:34]).sum())
    e, a, b = min((diff(f[b], m[a]) + diff(f[b] - f[b-1], m[a] - m[a-1]), a, b) for a in range(3, len(f)) for b in range(a + step[0], min(len(f) - 2, a + step[1])))
    for u in (26, 30):
        if f[b, u:u+4] @ m[a, u:u+4] < 0: m[:, u:u+4] *= -1
    d, n = f[b] - m[a], b - a; s = np.linspace(0, 1, n, endpoint=False)[:, None]
    dm = d.copy(); dm[[*range(0, 3)]], dm[[*range(6, 9)]] = d[6:9] * [-1, 1, 1], d[0:3] * [-1, 1, 1]
    g = np.concatenate([f[a:b] - d * s * .5, m[a:b] + d * (1 - s) * .5]); g2 = np.concatenate([g[-4:], g, g[:4]]); g = (g2[3:-5] + 2 * g2[4:-4] + g2[5:-3]) / 4
    z = np.concatenate([lead[a:b], -lead[a:b]]); g = np.roll(g, -int(np.argmax(z)), axis=0); print('  half seam %.2f' % e, take, a, b)
    put(name, manly(clean(g), **st), v[a:b], 2 * n / FPS)
def shot(name, take, t0, t1, lean=((0, 0), (1, 0)), gain=1, **k):
    """lean: (share of the clip, rad) keys: the heavy suit throws its weight further than the actor did; gain: bigger strides."""
    f, v, foot, P = frames(take, t0, t1, **k); f = clean(f)
    l = gaussian_filter1d(np.interp(np.linspace(0, 1, len(f)), *zip(*lean)), 2); rx = lambda x, a: R.from_euler('x', a[:, None]).apply(x)
    f[:, 26:30] = (R.from_euler('x', l[:, None]) * R.from_quat(f[:, 26:30])).as_quat()
    for u in (0, 3, 6, 9): f[:, u:u+3] = rx(f[:, u:u+3], l)
    for u in (12, 19):
        a = np.arctan2(f[:, u+2], -f[:, u+1]); f[:, u:u+3] = rx(f[:, u:u+3], -a * (gain - 1))
    put(name, f, v, (len(f) - 1) / FPS, v=[round(float(x), 2) for x in v], lead=[round(float(x), 2) for x in (foot[0] - foot[1])[:, 2]])
# The walk is the actor's own: one steady stride, nothing restyled, only the arms held clear of the armour. The suit walks at its speed (cfg.walkSpeed).
W = os.environ.get('WALK', '43_01:.6:3.2').split(':'); loop('Walk', W[0], float(W[1]), float(W[2]), arm=float(os.environ.get('ARM', .16)), leg=float(os.environ.get('LEG', .03)))
half('Jog', '16_35', 0, 1.3, step=(9, 14), hip_roll=.6, chest=1.1, legs=-.035, arms=.10, elbow=.25, lean=.12); # (the run itself stays the library's: 143_01 is a relaxed run, too upright for 30 km/h in armour; half('Run', '143_01', 0, .8) would bake it)
shot('Run_Start', '143_03', .85, 2.0, lean=((0, .1), (.25, .42), (.6, .36), (1, .22)), gain=1.25)
shot('Run_Stop', '143_02', .2, 1.7, lean=((0, .15), (.18, -.16), (.45, -.2), (.7, .1), (1, 0)), gain=1.1)
SK = ((0, .12), (.2, -.12), (.55, -.16), (.8, .06), (1, 0))
shot('Run_Skid_L', '127_05', .45, 1.75, lean=SK); shot('Run_Skid_R', '127_05', .45, 1.75, lean=SK, mirror=True)
shot('Walk_Stop', '16_33', .9, 2.4); shot('Land_Soft', '143_06', 1.55, 2.7)
json.dump(dict(source='CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)', clips=clips), open(OUT, 'w'), separators=(',', ':'))
