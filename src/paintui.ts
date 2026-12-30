// The suit's colours: two colour wheels beside the suit, which stands in front of its own camera while they are open. Every move shows at once.
import { FIRST, hexToHsv, hsvToHex, type HSV, type Which } from './paint';

const NAME: Record<Which, string> = { main: '메인 컬러', accent: '포인트 컬러' };
interface Wheel { hsv: HSV; cv: HTMLCanvasElement; dot: HTMLElement; range: HTMLInputElement; chip: HTMLElement; seg: HTMLButtonElement[] }
export class PaintUI {
  open = false; yaw = 0.5; pitch = 0.05; zoom = 1; private el = document.createElement('div'); private wheels = {} as Record<Which, Wheel>; private last: Which = 'main'; private was = false;
  constructor(private h: { get: (w: Which) => string; set: (w: Which, c: string) => void; polished: (w: Which) => boolean; plate: (w: Which, on: boolean) => void; paused: () => boolean; pause: (v: boolean) => void; closed: () => void }) {
    const e = this.el; e.id = 'paint'; e.hidden = true; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', '슈트 색');
    e.innerHTML = '<div class="turn"><span>끌어서 돌려 보기</span></div><div class="panel"><div class="two"></div><div class="btns"><button type="button" class="first">처음 색으로</button><button type="button" class="go">완료</button></div></div>'; document.body.append(e);
    for (const w of ['main', 'accent'] as const) this.wheel(w);
    e.querySelector('.first')!.addEventListener('click', () => { for (const w of ['main', 'accent'] as const) { this.put(w, hexToHsv(FIRST[w])); this.finish(w, false); } });
    e.querySelector('.go')!.addEventListener('click', () => this.show(false));
    addEventListener('keydown', (k) => { if (this.open && k.code === 'Escape') this.show(false); });
    // turning the suit: one finger; two fingers or the mouse wheel: nearer, further
    const turn = e.querySelector<HTMLElement>('.turn')!, at = new Map<number, [number, number]>(); let gap = 0;
    turn.addEventListener('pointerdown', (p) => { turn.setPointerCapture(p.pointerId); at.set(p.pointerId, [p.clientX, p.clientY]); gap = 0; });
    turn.addEventListener('pointermove', (p) => {
      const o = at.get(p.pointerId); if (!o) return; const dx = p.clientX - o[0], dy = p.clientY - o[1]; at.set(p.pointerId, [p.clientX, p.clientY]);
      if (at.size === 1) { this.yaw -= dx * 0.009; this.pitch = Math.max(-0.5, Math.min(1.1, this.pitch + dy * 0.006)); }
      else { const [a, b] = [...at.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) this.near(gap / g); gap = g; }
    });
    for (const t of ['pointerup', 'pointercancel'] as const) turn.addEventListener(t, (p) => { at.delete(p.pointerId); gap = 0; });
    turn.addEventListener('wheel', (w) => { w.preventDefault(); this.near(Math.exp(w.deltaY * 0.001)); }, { passive: false });
  }
  private near(k: number) { this.zoom = Math.max(0.4, Math.min(1.5, this.zoom * k)); }
  private wheel(w: Which) {
    const d = document.createElement('div'); d.className = 'one'; d.innerHTML = `<b><i></i>${NAME[w]}</b><div class="disc" tabindex="0" role="slider" aria-label="${NAME[w]}: 색과 진하기" aria-valuemin="0" aria-valuemax="360"><canvas width="240" height="240"></canvas><s></s></div><input type="range" min="0" max="1" step="0.01" aria-label="${NAME[w]}: 밝기"><div class="seg" role="group" aria-label="${NAME[w]}: 표면"><button type="button">매트</button><button type="button">유광</button></div>`;
    this.el.querySelector('.two')!.append(d); const disc = d.querySelector<HTMLElement>('.disc')!, W = (this.wheels[w] = { hsv: [0, 0, 1], cv: d.querySelector('canvas')!, dot: d.querySelector('s')!, range: d.querySelector('input')!, chip: d.querySelector('i')!, seg: [...d.querySelectorAll('button')] }); W.seg.forEach((b, i) => b.addEventListener('click', () => this.finish(w, i === 1)));
    const pick = (p: PointerEvent) => { const r = disc.getBoundingClientRect(), x = (p.clientX - r.left) / r.width * 2 - 1, y = (p.clientY - r.top) / r.height * 2 - 1; this.put(w, [((Math.atan2(y, x) / (2 * Math.PI)) + 1) % 1, Math.min(1, Math.hypot(x, y) / 0.96), W.hsv[2]]); };
    disc.addEventListener('pointerdown', (p) => { disc.setPointerCapture(p.pointerId); pick(p); }); disc.addEventListener('pointermove', (p) => { if (disc.hasPointerCapture(p.pointerId)) pick(p); });
    disc.addEventListener('keydown', (k) => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k.code]; if (s) { k.preventDefault(); k.stopPropagation(); this.nudge(w, s[0] * 0.05, s[1] * 0.05); } });
    W.range.addEventListener('input', () => this.put(w, [W.hsv[0], W.hsv[1], +W.range.value]));
  }
  /** Matt or polished; without `on`: the other one. */
  finish(w: Which, on = !this.h.polished(w)) { this.h.plate(w, on); this.wheels[w].seg.forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === on))); }
  /** Moves the mark on the wheel (x right, y down, in radii). */
  private nudge(w: Which, dx: number, dy: number, dv = 0) {
    const [h, s, v] = this.wheels[w].hsv, a = h * 2 * Math.PI, x = Math.cos(a) * s + dx, y = Math.sin(a) * s + dy, m = Math.hypot(x, y);
    this.put(w, [m > 1e-4 ? ((Math.atan2(y, x) / (2 * Math.PI)) + 1) % 1 : h, Math.min(1, m), Math.max(0, Math.min(1, v + dv))]);
  }
  private put(w: Which, hsv: HSV, tell = true) {
    const W = this.wheels[w], dim = W.hsv[2] !== hsv[2] || !W.cv.dataset.on; W.hsv = hsv; this.last = w; const a = hsv[0] * 2 * Math.PI, hex = hsvToHex(hsv);
    W.dot.style.left = `${50 + Math.cos(a) * hsv[1] * 48}%`; W.dot.style.top = `${50 + Math.sin(a) * hsv[1] * 48}%`; W.dot.style.background = W.chip.style.background = hex; W.range.value = String(hsv[2]); W.range.style.setProperty('--c', hsvToHex([hsv[0], hsv[1], 1]));
    W.cv.parentElement!.setAttribute('aria-valuenow', String(Math.round(hsv[0] * 360))); W.cv.parentElement!.setAttribute('aria-valuetext', hex); if (dim) this.draw(W); if (tell) this.h.set(w, hex);
  }
  private draw(W: Wheel) { // the wheel at this brightness
    W.cv.dataset.on = '1'; const n = W.cv.width, g = W.cv.getContext('2d')!, im = g.createImageData(n, n), v = Math.max(W.hsv[2], 0.12) * 255;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x + 0.5) / n * 2 - 1, t = (y + 0.5) / n * 2 - 1, s = Math.hypot(u, t), o = (y * n + x) * 4; if (s > 1) continue; const h = ((Math.atan2(t, u) / (2 * Math.PI)) + 1) % 1 * 6, q = Math.min(1, s / 0.96);
      for (const [i, c] of [5, 3, 1].entries()) { const k = (c + h) % 6; im.data[o + i] = v * (1 - q * Math.max(0, Math.min(k, 4 - k, 1))); } im.data[o + 3] = Math.min(1, (1 - s) * n / 2) * 255;
    }
    g.putImageData(im, 0, 0);
  }
  show(v: boolean) {
    if (v === this.open) return; this.open = v; this.el.hidden = !v; document.body.classList.toggle('painting', v);
    if (v) { this.was = this.h.paused(); this.h.pause(true); this.zoom = 1; for (const w of ['accent', 'main'] as const) this.put(w, hexToHsv(this.h.get(w)), false), this.finish(w, this.h.polished(w)); this.el.querySelector<HTMLElement>('.go')!.focus({ preventScroll: true }); } else { this.h.pause(this.was); this.h.closed(); }
  }
  /** How much of the screen the panel takes: from the right (wide screens) or from below. */
  get room() { const r = this.el.querySelector('.panel')!.getBoundingClientRect(); return r.height >= innerHeight * 0.8 ? { x: r.width, y: 0 } : { x: 0, y: r.height }; }
  /** A pad: left stick = main colour, right stick = accent, up / down on the d-pad = brightness of the last one, left / right turns the suit (L1 / R1: matt or polished, main.ts). */
  pad(dt: number, i: { lx: number; ly: number; rx: number; ry: number }, d: { x: number; y: number }) {
    if (i.lx || i.ly) this.nudge('main', i.lx * dt * 1.1, -i.ly * dt * 1.1); if (i.rx || i.ry) this.nudge('accent', i.rx * dt * 1.1, -i.ry * dt * 1.1);
    if (d.y) this.nudge(this.last, 0, 0, d.y * dt * 0.7); if (d.x) this.yaw += d.x * dt * 1.8;
  }
}
