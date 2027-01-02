"""Cuts the background music into loops for public/music. usage: python3 scripts/music.py <folder for the originals>   (missing ones are fetched)
All by Scott Buckley, CC BY 4.0 (www.scottbuckley.com.au), from the copies kept with their licence at https://github.com/Open-Historia/Open-historia-scenarios (MUSIC.md on its branch music-index). Needs numpy, librosa, ffmpeg, curl.
start, length (s): about where the loop is cut; the cut is moved by up to 22 s to where beat and harmony are the same as at the start, then its end fades into its own beginning. loud: LUFS."""
import json, subprocess, sys
from pathlib import Path
import librosa, numpy as np
SR, FADE, LIST = 44100, 3, 'https://raw.githubusercontent.com/Open-Historia/Open-historia-scenarios/music-index/music.json'
TRACKS = {  # name: (id in the list, start, length, loud): in a mission the quiet beginnings are left out, it is urgent from the first second
    'home': ('uprising', 2, 192, -19), 'city': ('nightfall', 8, 240, -19), 'canyon': ('emergent', 2, 200, -19), 'ruins': ('intervention', 8, 222, -20), 'sky': ('catalyst', 6, 250, -19),
    'race': ('escape-velocity', 30, 208, -16.5), 'fight': ('simulacra', 52, 168, -16.5), 'chase': ('goliath', 50, 300, -16.5), 'sneak': ('red', 52, 146, -17), 'search': ('resonance', 12, 236, -17.5), 'climax': ('terminus', 44, 206, -16), 'end': ('omega', 0, 200, -18),
}
def main(src):
    src = Path(src); src.mkdir(exist_ok=True, parents=True); out = Path(__file__).parent.parent / 'public/music'; out.mkdir(exist_ok=True)
    have = {t['id']: t for t in json.loads(subprocess.run(['curl', '-sL', LIST], capture_output=True, check=True).stdout)['tracks']}
    for name, (i, a, n, loud) in TRACKS.items():
        t, f = have[i], src / f'{i}.mp3'
        if not f.exists(): subprocess.run(['curl', '-sL', '-o', str(f), t['file']], check=True)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-af', f'loudnorm=I={loud}:TP=-1.5:LRA=8', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, 'f4').reshape(-1, 2); m = librosa.resample(x[a * SR:].mean(1), orig_sr=SR, target_sr=22050); hop = 256; fps = 22050 / hop
        on, ch = librosa.onset.onset_strength(y=m, sr=22050, hop_length=hop), librosa.feature.chroma_stft(y=m, sr=22050, hop_length=hop, n_fft=4096); w = int(5 * fps); N = min(len(on), ch.shape[1]); z = lambda v: (v - v.mean()) / (v.std() + 1e-6)
        s = [(float((z(on[:w]) * z(on[k:k + w])).mean() + (z(ch[:, :w]) * z(ch[:, k:k + w])).mean()), k) for k in range(int((n - 22) * fps), min(int((n + 12) * fps), N - w - 1))]; q, k = max(s); L = round(k / fps * SR); F = FADE * SR
        y = x[a * SR:a * SR + L].copy(); u = np.linspace(0, np.pi / 2, F)[:, None]; y[:F] = y[:F] * np.sin(u) + x[a * SR + L:a * SR + L + F] * np.cos(u); y *= 10 ** ((loud + 1.2) / 20) / np.sqrt((y ** 2).mean())
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-af', 'alimiter=limit=0.8:level=disabled', '-b:a', '96k', '-write_xing', '1', '-metadata', f"title={t['name']}", '-metadata', f"artist={t['artist']}", '-metadata', 'copyright=CC BY 4.0', str(out / f'{name}.mp3')], input=y.astype('f4').tobytes(), check=True); print(name, t['name'], round(L / SR), 's', 'seam', round(q, 2), flush=True)
if __name__ == '__main__': main(sys.argv[1])
