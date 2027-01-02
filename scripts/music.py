"""Cuts the background music into loops for public/music. usage: python3 scripts/music.py <folder with the original mp3 files>
The files: FreePD.com (CC0 1.0; the site closed in 2025), kept at https://github.com/SoundSafari/CC0-1.0-Music/tree/main/freepd.com. Needs numpy and ffmpeg.
start, length (s): where the loop is cut; its end fades into its own beginning over FADE s, so it goes round without a seam."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
SR, FADE = 44100, 4
TRACKS = {  # name: (file, by, start, length)
    'home': ('Inventing Flight', 'Bryan Teoh', 0, 130), 'city': ('Limit 70', 'Kevin MacLeod', 8, 170), 'canyon': ('Ambush in Rattlesnake Gulch', 'Brian Boyko', 30, 190), 'ruins': ('Aquatic City Vanished', 'Bryan Teoh', 4, 136),
    'sky': ('Infinite Wonder', 'Kevin MacLeod', 10, 170), 'sneak': ('Abstract Anxiety', 'Severed Personality', 10, 170), 'fight': ('Evil Incoming', 'Kevin MacLeod', 6, 156), 'climax': ('Honor Bound', 'Bryan Teoh', 20, 140), 'end': ('Journey of Hope', 'Alexander Nakarada', 0, 190),
}
def main(src):
    out = Path(__file__).parent.parent / 'public/music'; out.mkdir(exist_ok=True)
    for name, (title, by, a, n) in TRACKS.items():
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(Path(src) / f'{title}.mp3'), '-af', 'loudnorm=I=-19:TP=-2:LRA=9', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, 'f4').reshape(-1, 2)[a * SR:(a + n + FADE) * SR].copy(); k = FADE * SR; L = len(x) - k; u = np.linspace(0, np.pi / 2, k)[:, None]
        y = x[:L]; y[:k] = y[:k] * np.sin(u) + x[L:] * np.cos(u)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', '-b:a', '88k', '-write_xing', '1', '-metadata', f'title={title}', '-metadata', f'artist={by}', str(out / f'{name}.mp3')], input=y.astype('f4').tobytes(), check=True); print(name, title, round(L / SR), 's')
if __name__ == '__main__': main(sys.argv[1])
