// The map: where he is, where the missions begin, what is still to do in the one being flown. A picture of the land made once when it is first opened.
import type { Suit } from './flight';
import { den, MOUTH, outward, ROOMS } from './canyon/cave';
import type { RaceMap, Run } from './race';
import { COURSES, type Course, medal, readBest } from './race';
import type { Story } from './storyui';
import { bestKey } from './level';
import { type Pings, topAt } from './ping';

type Box = { x: number; z: number; hx: number; hz: number; h: number };
export type MapHooks = {
  map: string; suit: Suit; at: (x: number, z: number) => number; water: (x: number, z: number) => boolean; solids: () => Box[]; ground: () => CanvasImageSource | null; rail: () => [number, number][]; train: () => [number, number] | null;
  ping: Pings; floor: (x: number, z: number) => number; run: () => Run | null; open: (c: Course) => void; story: Story; paused: () => boolean; pause: (v: boolean) => void; store: { get(k: string): string | null }; say: (t: string) => void;
};
/** x0, z0, x1, z1 (m) of the picture; north (-z) is up, east (+x) is right. */
export const AREA: Record<RaceMap, [number, number, number, number]> = { manhattan: [-1500, -900, 1700, 2700], canyon: [-2700, -2750, 4200, 2700], ruins: [-1600, -1300, 1500, 1950], sky: [-150, -170, 150, 170] };
const NAMES: Partial<Record<string, [string, number, number][]>> = { sky: [['기수', 0, 45], ['꼬리', 0, -54]], manhattan: [['센트럴파크', 150, -250], ['타임스스퀘어', -46, 1640], ['브라이언트 파크', 330, 2060], ['콜럼버스 서클', -250, 520]], canyon: [['강', 300, -60], ['옆 골짜기', 640, -1560], ['철길', 217, 957]], ruins: [['광장', 0, 40], ['놀이공원', -860, 75], ['경기장', 850, -180], ['연구소', 130, 1100], ['전파망원경', -232, -835]] };
/** Where a search is told to look: a circle around the place, not its middle. */
export const NEARBY = 130;
export const about = (x: number, z: number): [number, number] => { const a = (Math.abs(x * 7.3 + z * 3.1) % 6.283), r = NEARBY * 0.55; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };
const E = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, cls = '', text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; if (e instanceof HTMLButtonElement) e.type = 'button'; to.append(e); return e; };

export class MapUI {
  open = false; readonly board = document.createElement('div'); private cv: HTMLCanvasElement; private side: HTMLElement; private base: HTMLCanvasElement | null = null; private was = false;
  private k = 0.1; private cx = 0; private cz = 0; private sel: string | null = null; private fingers = new Map<number, [number, number]>(); private t = 0;
  readonly here: Course[];
  constructor(private h: MapHooks) {
    this.here = COURSES.filter((c) => c.map === h.map); this.board.id = 'mapb'; this.board.hidden = true; this.board.setAttribute('role', 'dialog'); this.board.setAttribute('aria-label', '지도');
    const view = E(this.board, 'div', 'view'); this.cv = E(view, 'canvas'); const z = E(view, 'div', 'zoom'); for (const [t, l, f] of [['+', '확대', 1.5], ['−', '축소', 1 / 1.5]] as [string, string, number][]) { const b = E(z, 'button', '', t); b.setAttribute('aria-label', l); b.addEventListener('click', () => this.zoom(f)); }
    const me = E(z, 'button', 'me', '나'); me.setAttribute('aria-label', '내 위치로'); me.addEventListener('click', () => { this.cx = h.suit.pos.x; this.cz = h.suit.pos.z; });
    this.side = E(this.board, 'div', 'side'); document.body.append(this.board);
    const cv = this.cv; let moved = 0;
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); this.fingers.set(e.pointerId, [e.offsetX, e.offsetY]); if (this.fingers.size === 1) moved = 0; });
    cv.addEventListener('pointermove', (e) => {
      const a = this.fingers.get(e.pointerId); if (!a) return; const b: [number, number] = [e.offsetX, e.offsetY], other = [...this.fingers].find(([i]) => i !== e.pointerId)?.[1]; moved += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (other) this.zoom(Math.max(0.5, Math.min(2, Math.hypot(b[0] - other[0], b[1] - other[1]) / Math.max(20, Math.hypot(a[0] - other[0], a[1] - other[1])))));
      const s = other ? 0.5 : 1; this.cx -= ((b[0] - a[0]) * s) / this.k; this.cz -= ((b[1] - a[1]) * s) / this.k; this.fingers.set(e.pointerId, b); this.clamp();
    });
    const up = (e: PointerEvent) => { if (this.fingers.delete(e.pointerId) && moved < 8 && !this.fingers.size && e.type === 'pointerup') this.tap(e.offsetX, e.offsetY); }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') { e.stopPropagation(); this.show(false); } });
  }
  private get area() { return AREA[this.h.map as RaceMap]; }
  private clamp() { const a = this.area; this.cx = Math.max(a[0], Math.min(a[2], this.cx)); this.cz = Math.max(a[1], Math.min(a[3], this.cz)); }
  private get fit() { const a = this.area; return Math.min(this.cv.clientWidth / (a[2] - a[0]), this.cv.clientHeight / (a[3] - a[1])); }
  private zoom(f: number) { this.k = Math.max(this.fit * 0.95, Math.min(this.h.map === 'sky' ? 8 : den.now ? 5 : 1.2, this.k * f)); this.clamp(); }
  show(v: boolean) {
    if (v === this.open || !this.area) return; this.open = v; this.board.hidden = !v; if (!v) { this.fingers.clear(); this.h.pause(this.was); return; }
    this.was = this.h.paused(); this.h.pause(true); this.base ??= this.paint(); this.sel = this.h.story.target?.id ?? null; const a = this.area; this.cx = (a[0] + a[2]) / 2; this.cz = (a[1] + a[3]) / 2; this.k = this.fit; if (this.h.suit.indoors) { const p = outward(62, 8); this.cx = p[0]; this.cz = p[1]; this.k = Math.min(5, Math.min(this.cv.clientWidth, this.cv.clientHeight) / 150); } this.fill(); this.draw();
  }
  private fill() {
    const s = this.side, r = this.h.run(), g = this.h.story.target; s.textContent = ''; const head = E(s, 'div', 'head'); E(head, 'h2', '', '지도'); const x = E(head, 'button', '', '닫기'); x.addEventListener('click', () => this.show(false)); let first: HTMLElement = x;
    { const p = this.h.ping.at, q = E(s, 'div', 'ping'); if (!p) E(q, 'span', '', '지도를 누르면 핑을 찍습니다'); else { E(q, 'b', '', `핑 ${this.far(p)}`); const b = E(q, 'button', '', '지우기'); b.addEventListener('click', () => { this.h.ping.set(null); this.fill(); }); } }
    if (r && !r.done && !r.failed) { E(s, 'b', '', r.c.name); E(s, 'p', '', `${Math.min(r.gate + 1, r.c.m.course!.length)}/${r.c.m.course!.length}  ${r.c.m.course![r.gate]?.text ?? '고리를 따라가세요'}`); if (r.c.kind === 'search') E(s, 'p', '', '원 안 어딘가에 있습니다.'); x.focus({ preventScroll: true }); return; }
    this.here.forEach((c, i) => {
      const b = readBest(this.h.store.get(bestKey(c.id)), c), md = b && medal(c, b.t), on = this.sel === c.id, row = E(s, 'div', `row${on ? ' on' : ''}`), e = E(row, 'button', 'name'); E(e, 'i', md !== null ? `m${md}` : '', String(i + 1)); E(e, 'span', '', c.name); if (this.h.story.now(c)) E(e, 'em', '', '이야기');
      e.addEventListener('click', () => { this.sel = on ? null : c.id; this.cx = c.m.start.at![0]; this.cz = c.m.start.at![1]; this.clamp(); this.fill(); });
      if (!on) return; first = e; const w = E(row, 'div', 'act'), go = E(w, 'button', 'go', '바로 시작'), to = E(w, 'button', '', g?.id === c.id ? '안내 중' : '안내');
      go.addEventListener('click', () => { this.show(false); this.h.open(c); }); to.addEventListener('click', () => { this.h.story.goal = c.id; this.show(false); this.h.say('목적지를 표시했습니다'); });
    });
    first.focus({ preventScroll: true }); (this.side.querySelector('.row.on') as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }
  private far(p: { x: number; z: number }) { const d = Math.hypot(p.x - this.h.suit.pos.x, p.z - this.h.suit.pos.z); return d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`; }
  /** On the ping: away with it. On a mission (not while one is flown): chosen. Anywhere else: the ping goes there. */
  private tap(x: number, y: number) {
    let best: Course | null = null, d = 30; const old = this.h.ping.at; if (old) { const [a, b] = this.to(old.x, old.z), q = Math.hypot(a - x, b - 12 - y); if (q < 26) { this.h.ping.set(null); this.fill(); return; } }
    if (!this.h.run()) for (const c of this.here) { const [a, b] = this.to(c.m.start.at![0], c.m.start.at![1]), q = Math.hypot(a - x, b - y); if (q < d) d = q, best = c; }
    if (best) { this.sel = best.id; this.fill(); return; }
    const a = this.area, px = this.cx + (x - this.cv.clientWidth / 2) / this.k, pz = this.cz + (y - this.cv.clientHeight / 2) / this.k; if (px < a[0] || px > a[2] || pz < a[1] || pz > a[3]) return;
    this.h.ping.set({ x: px, y: topAt(px, pz, this.h.solids(), this.h.floor(px, pz)), z: pz }); this.fill();
  }
  private to(x: number, z: number): [number, number] { return [this.cv.clientWidth / 2 + (x - this.cx) * this.k, this.cv.clientHeight / 2 + (z - this.cz) * this.k]; }
  /** The land from above, lit from the north-west. */
  private paint() {
    const [x0, z0, x1, z1] = this.area, W = this.h.map === 'manhattan' ? 1100 : 760, m = (x1 - x0) / W, H = Math.round((z1 - z0) / m), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
    if (this.h.map === 'manhattan') { // its picture of the ground: x -5..5 km, z -15..11 km
      const im = this.h.ground() as (CanvasImageSource & { width: number; height: number }) | null; g.fillStyle = '#4a5560'; g.fillRect(0, 0, W, H); if (im) { const px = im.width / 10000, pz = im.height / 26000; g.drawImage(im, (x0 + 5000) * px, (z0 + 15000) * pz, (x1 - x0) * px, (z1 - z0) * pz, 0, 0, W, H); g.fillStyle = 'rgba(12, 22, 34, 0.35)'; g.fillRect(0, 0, W, H); }
      for (const b of this.h.solids()) { if (b.x < x0 || b.x > x1 || b.z < z0 || b.z > z1 || b.h < 6) continue; const v = Math.round(62 + Math.min(1, b.h / 260) ** 0.6 * 150); g.fillStyle = `rgb(${v - 14}, ${v}, ${v + 14})`; g.fillRect((b.x - b.hx - x0) / m, (b.z - b.hz - z0) / m, (2 * b.hx) / m, (2 * b.hz) / m); }
      return c;
    }
    if (this.h.map === 'sky') { // the airliner from above, its nose down as it flies: +z
      const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, '#5f8db8'); l.addColorStop(1, '#a9c4da'); g.fillStyle = l; g.fillRect(0, 0, W, H); g.fillStyle = '#f4f7fa'; for (const b of this.h.solids()) g.fillRect((b.x - b.hx - x0) / m - 0.5, (b.z - b.hz - z0) / m - 0.5, (2 * b.hx) / m + 1, (2 * b.hz) / m + 1); return c;
    }
    const h = new Float32Array((W + 1) * (H + 1)); let lo = Infinity, hi = -Infinity; for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) { const v = (h[j * (W + 1) + i] = this.h.at(x0 + i * m, z0 + j * m)); if (v < lo) lo = v; if (v > hi) hi = v; }
    const im = g.createImageData(W, H), low = this.h.map === 'canyon' ? [150, 92, 62] : [66, 78, 56], top = this.h.map === 'canyon' ? [214, 178, 138] : [150, 150, 132];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = h[j * (W + 1) + i], dx = (h[j * (W + 1) + i + 1] - a) / m, dz = (h[(j + 1) * (W + 1) + i] - a) / m, l = Math.max(0.3, Math.min(1.35, (1 + 0.75 * (dx + dz)) / Math.sqrt(1 + dx * dx + dz * dz))), f = (a - lo) / (hi - lo), k = (j * W + i) * 4, wet = this.h.water(x0 + (i + 0.5) * m, z0 + (j + 0.5) * m); for (let q = 0; q < 3; q++) im.data[k + q] = wet ? [52, 104, 128][q] : (low[q] + (top[q] - low[q]) * f) * l; im.data[k + 3] = 255; }
    g.putImageData(im, 0, 0); g.fillStyle = '#c9ccc4'; if (this.h.map === 'ruins') for (const b of this.h.solids()) if (b.hx > 3 && b.hz > 3) g.fillRect((b.x - b.hx - x0) / m, (b.z - b.hz - z0) / m, (2 * b.hx) / m, (2 * b.hz) / m);
    const r = this.h.rail(); if (r.length) { g.beginPath(); r.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x - x0) / m, (z - z0) / m)); g.strokeStyle = 'rgba(20, 16, 12, 0.85)'; g.lineWidth = 3; g.stroke(); g.setLineDash([4, 4]); g.strokeStyle = '#efe6d2'; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]); }
    return c;
  }
  private plan: { c: HTMLCanvasElement; m: number; u0: number; v0: number } | null = null;
  /** The floor of the cave, one point for every 0.25 m. */
  private cave() {
    const w = den.now!.walk, c = document.createElement('canvas'); c.width = w.nu; c.height = w.nv; const g = c.getContext('2d')!, im = g.createImageData(w.nu, w.nv);
    for (let i = 0; i < w.nu; i++) for (let j = 0; j < w.nv; j++) { const o = i * w.nv + j, k = (j * w.nu + i) * 4, open = w.roof[o] > 24, free = w.way[o] > 1; im.data.set(open ? (free ? [206, 176, 138, 255] : [120, 98, 76, 255]) : [30, 20, 14, 150], k); } g.putImageData(im, 0, 0); return { c, m: w.s, u0: w.u, v0: w.v };
  }
  /** Once per picture while it is open. */
  update(dt: number) { if (this.open) { this.t += dt; this.draw(); } }
  private draw() {
    const cv = this.cv, w = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!w || !this.base) return; if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(H * dpr); }
    const g = cv.getContext('2d')!, a = this.area, [px, py] = this.to(a[0], a[1]); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0a141c'; g.fillRect(0, 0, w, H); g.imageSmoothingQuality = 'high'; g.drawImage(this.base, px, py, (a[2] - a[0]) * this.k, (a[3] - a[1]) * this.k);
    g.textAlign = 'center'; g.textBaseline = 'middle'; const word = (t: string, x: number, y: number, col: string, f = 13) => { g.font = `600 ${f}px system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`; g.lineWidth = 3.5; g.strokeStyle = 'rgba(0, 0, 0, 0.8)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
    for (const [t, x, z] of NAMES[this.h.map] ?? []) { const p = this.to(x, z); word(t, p[0], p[1], 'rgba(255, 255, 255, 0.8)', 12); }
    if (den.now && this.k > 0.9) { // the base in the rock, from above
      this.plan ??= this.cave(); const q = this.to(...outward(this.plan.u0, this.plan.v0)), A = MOUTH.a, m = this.plan.m * this.k, S = Math.sin(A), C = Math.cos(A); g.save(); g.transform(S * m, C * m, -C * m, S * m, q[0], q[1]); g.drawImage(this.plan.c, 0, 0); g.restore();
      for (const r of ROOMS) { const p = this.to(...outward(...r.at)); word(r.name, p[0], p[1], '#ffe2b0', 12); }
    } else if (den.now && this.k > 0.25) { const p = this.to(...outward(0, 0)); word('동굴 기지', p[0], p[1], '#ffe2b0', 12); }
    const train = this.h.train(); if (train) { const p = this.to(...train); g.fillStyle = '#ffb347'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.rect(p[0] - 9, p[1] - 5, 18, 10); g.fill(); g.stroke(); word('열차', p[0], p[1] - 14, '#ffb347', 12); }
    const s = this.h.suit.pos, me = this.to(s.x, s.z), r = this.h.run(), beat = 0.5 + 0.5 * Math.sin(this.t * 4); let goal: [number, number] | null = null;
    if (r && !r.done && !r.failed) {
      const way = r.c.m.course!; if (r.c.kind !== 'search' && !way[0].live) { g.beginPath(); g.moveTo(...me); for (const q of way.slice(r.gate)) g.lineTo(...this.to(q.x, q.z)); g.strokeStyle = 'rgba(127, 255, 159, 0.55)'; g.lineWidth = 2; g.stroke(); }
      for (let i = way.length - 1; i >= r.gate; i--) { const q = way[i], now = i === r.gate; if (q.live && !now || (r.comb && !r.comb.shown)) continue; if (r.c.kind === 'search') { const p = this.to(...about(q.x, q.z)); g.beginPath(); g.arc(p[0], p[1], Math.max(9, NEARBY * this.k), 0, 7); g.fillStyle = now ? `rgba(255, 210, 74, ${0.25 + 0.2 * beat})` : 'rgba(255, 210, 74, 0.13)'; g.fill(); g.strokeStyle = '#ffd24a'; g.lineWidth = now ? 2.5 : 1.2; g.stroke(); word(String(i + 1), p[0], p[1], '#fff', 13); if (now) goal = p; }
        else { const p = this.to(q.x, q.z), R = now ? 8 + 2 * beat : 4; g.beginPath(); g.arc(p[0], p[1], R, 0, 7); g.fillStyle = now ? '#7fff9f' : 'rgba(200, 235, 255, 0.85)'; g.fill(); if (now) goal = p; } }
    } else {
      this.here.forEach((c, i) => { const p = this.to(c.m.start.at![0], c.m.start.at![1]), on = this.sel === c.id, next = this.h.story.target === c; if (next) goal = p; g.beginPath(); g.arc(p[0], p[1], (on ? 14 : 11) + (next ? 2 * beat : 0), 0, 7); g.fillStyle = next ? '#ffd24a' : on ? '#7fff9f' : '#12303c'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.font = '700 13px system-ui'; g.fillStyle = next || on ? '#062014' : '#fff'; g.fillText(String(i + 1), p[0], p[1] + 0.5); if (on) word(c.name, p[0], p[1] - 24, '#fff', 14); });
    }
    const pin = this.h.ping.at; if (pin) { const p = this.to(pin.x, pin.z); goal ??= p; g.beginPath(); g.moveTo(p[0], p[1]); g.bezierCurveTo(p[0] - 4, p[1] - 9, p[0] - 11, p[1] - 13, p[0] - 11, p[1] - 21); g.arc(p[0], p[1] - 21, 11, Math.PI, 0); g.bezierCurveTo(p[0] + 11, p[1] - 13, p[0] + 4, p[1] - 9, p[0], p[1]); g.fillStyle = '#ff8ad8'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fill(); g.stroke(); g.beginPath(); g.arc(p[0], p[1] - 21, 4, 0, 7); g.fillStyle = '#3a0a2c'; g.fill(); word(this.far(pin), p[0], p[1] + 12, '#ffb3e6', 13); }
    if (goal) { g.setLineDash([5, 5]); g.strokeStyle = 'rgba(255, 255, 255, 0.7)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(...me); g.lineTo(goal[0], goal[1]); g.stroke(); g.setLineDash([]); }
    g.save(); g.translate(Math.max(12, Math.min(w - 12, me[0])), Math.max(12, Math.min(H - 12, me[1]))); g.rotate(Math.atan2(Math.sin(this.h.suit.heading), -Math.cos(this.h.suit.heading))); g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.fillStyle = '#ff4d4d'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.fill(); g.stroke(); g.restore();
  }
}
