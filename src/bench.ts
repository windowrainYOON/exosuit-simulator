// Measuring screen (`?bench`): puts the suit at the same places every time, waits until everything there has loaded and times the drawing, one map after the other;
// the table at the end can be copied. `?spot=<id>` only goes to one of the places and stays, without the displays, to compare pictures. Nothing of this runs without one of the two.
import type { Hour } from './city/times';

export interface Spot { id: string; name: string; x: number; y: number; z: number; /** Where he looks (rad). */ h: number; hour?: Hour }
/** y = m above the floor of the map at x, z. Close to walls and things on purpose: there is where the detail goes. */
export const SPOTS: Record<'manhattan' | 'canyon' | 'ruins' | 'sky', Spot[]> = {
  manhattan: [
    { id: 'ts-day', name: '타임스스퀘어 낮', x: -50, y: 8.5, z: 1800, h: Math.PI, hour: 'day' },
    { id: 'ts-night', name: '타임스스퀘어 밤', x: -50, y: 8.5, z: 1800, h: Math.PI, hour: 'night' },
    { id: 'wall', name: '외벽 옆', x: -60, y: 30, z: 1290, h: 0, hour: 'day' },
    { id: 'avenue', name: '거리 위 45 m', x: -60, y: 45, z: 1500, h: 0, hour: 'day' },
    { id: 'high', name: '상공 300 m', x: -60, y: 300, z: 1000, h: 0, hour: 'day' },
  ],
  canyon: [{ id: 'cliff', name: '협곡 암벽', x: 100, y: 3, z: 100, h: 2 }, { id: 'canyon-high', name: '협곡 상공', x: 100, y: 330, z: 100, h: 3.7 }],
  ruins: [{ id: 'block', name: '폐허 건물 앞', x: 0, y: 3, z: 30, h: 0 }, { id: 'ruins-high', name: '폐허 상공', x: 0, y: 120, z: 0, h: 0 }],
  sky: [{ id: 'sky', name: '고고도', x: 0, y: NaN, z: 0, h: 0 }], // (there he stays where he starts)
};
const MAPS = Object.keys(SPOTS) as (keyof typeof SPOTS)[], WAIT = 7, FRAMES = 90;
export const mapOfSpot = (id: string | null) => MAPS.find((m) => SPOTS[m].some((s) => s.id === id));

export interface Row { name: string; ms: number; slow: number; fps: number; calls: number; tris: number }
/** Middle and the slowest twentieth of some times. */
export function sum(t: number[]): [number, number] { const s = [...t].sort((a, b) => a - b); return s.length ? [s[s.length >> 1], s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]] : [0, 0]; }
export function table(rows: Row[], head: string) { return [head, '장소\t그리기 ms\t느린 5% ms\tfps\t호출\t삼각형(만)', ...rows.map((r) => [r.name, r.ms.toFixed(1), r.slow.toFixed(1), Math.round(r.fps), r.calls, (r.tris / 1e4).toFixed(0)].join('\t'))].join('\n'); }

interface Hooks { map: string; gl: WebGL2RenderingContext; info: { calls: number; triangles: number }; /** Has all at this place arrived? */ settled(): boolean; hour(h: Hour): void; put(s: Spot): void; about(): string }
export class Bench {
  private spots: Spot[]; private i = -1; private t = 0; private draw: number[] = []; private gap: number[] = []; private t0 = 0; private was = 0; private hold: boolean; private px = new Uint8Array(4); private box = document.createElement('div'); private done = false;
  constructor(private k: Hooks, params: URLSearchParams) {
    const all = SPOTS[k.map as keyof typeof SPOTS] ?? [], one = all.find((s) => s.id === params.get('spot')); this.hold = !!one; this.spots = one ? [one] : all;
    document.body.classList.add('bench'); const st = document.createElement('style');
    st.textContent = 'body.bench > *:not(canvas:first-of-type):not(#bench) { display: none !important; } #bench { position: fixed; left: 12px; top: 12px; z-index: 99; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px); overflow: auto; padding: 10px 14px; border-radius: 10px; background: #0b1014d9; color: #e8eef2; font: 13px/1.5 system-ui, sans-serif; } #bench table { border-collapse: collapse; } #bench td, #bench th { padding: 2px 10px 2px 0; text-align: right; white-space: nowrap; } #bench td:first-child, #bench th:first-child { text-align: left; } #bench button { margin-top: 8px; padding: 8px 14px; border: 0; border-radius: 8px; background: #2f7d4f; color: #fff; font: inherit; }';
    document.head.append(st); this.box.id = 'bench'; if (!this.hold) document.body.append(this.box); this.next();
  }
  private next() { this.i++; this.t = 0; this.draw = []; this.gap = []; const s = this.spots[this.i]; if (!s) { this.end(); return; } if (s.hour) this.k.hour(s.hour); this.box.textContent = `측정 중: ${s.name}`; }
  /** Before the flight of this frame: back to the place. */
  before() { const s = this.spots[this.i]; if (s && !this.done) this.k.put(s); }
  start() { this.t0 = performance.now(); this.k.info.calls = this.k.info.triangles = 0; }
  /** After drawing. Reading one point back waits for the graphics card, so the time holds its work too, also when the screen caps the frames at 60. */
  after(now: number) {
    const gap = now - this.was; this.was = now; if (this.hold || this.done || document.hidden) return; this.t += gap / 1000;
    if (this.t < WAIT || (!this.k.settled() && this.t < 40)) return;
    const { gl, info } = this.k; gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.px); this.draw.push(performance.now() - this.t0); this.gap.push(gap);
    if (this.draw.length < FRAMES) return;
    const d = this.draw.slice(10), [, slow] = sum(d), rows = this.kept(); rows.push({ name: this.spots[this.i].name, ms: d.reduce((a, b) => a + b, 0) / d.length, slow, fps: 1000 / sum(this.gap.slice(10))[0], calls: info.calls, tris: info.triangles }); // (mean: Safari's clock has steps of 1 ms)
    sessionStorage.setItem('bench', JSON.stringify(rows)); this.next();
  }
  private kept(): Row[] { if (this.k.map === MAPS[0] && this.i === 0) return []; try { return JSON.parse(sessionStorage.getItem('bench') ?? '[]'); } catch { return []; } }
  private end() {
    this.done = true; const n = MAPS[MAPS.indexOf(this.k.map as (typeof MAPS)[number]) + 1]; if (n) { const u = new URL(location.href); u.searchParams.set('map', n); location.replace(u.href); return; }
    const rows = this.kept(), text = table(rows, this.k.about()), t = document.createElement('table'), b = document.createElement('button'); this.box.textContent = this.k.about();
    for (const [i, l] of text.split('\n').slice(1).entries()) { const r = t.insertRow(); for (const c of l.split('\t')) { const e = document.createElement(i ? 'td' : 'th'); e.textContent = c; r.append(e); } }
    b.textContent = '결과 복사'; b.onclick = () => navigator.clipboard.writeText(text).then(() => { b.textContent = '복사했습니다'; }, () => { b.textContent = '복사할 수 없습니다. 화면을 찍어 주세요'; }); this.box.append(t, b);
  }
}
