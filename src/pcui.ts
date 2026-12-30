// Mouse and keyboard, the page side: catches the mouse for the view, lets it go for a menu, and shows the key card while the flight waits.
import { CARD } from './pckeys';

export interface PcHooks {
  /** Mouse and keys are the device in use (not on a phone). */ on: () => boolean;
  paused: () => boolean; pause: (v: boolean) => void;
  /** Some panel that needs the mouse is open. */ panel: () => boolean;
  settings: () => void; missions: () => void; say: (t: string) => void;
}
export class PcUI {
  open = false; private el = document.createElement('div'); private had = false; private tags: [HTMLElement, HTMLElement][] = [];
  constructor(private h: PcHooks, private view: HTMLElement) {
    const el = this.el; el.id = 'pc'; el.hidden = true; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '조작키');
    el.innerHTML = `<div class="card"><div class="top"><b></b><div><button type="button" class="ms">미션</button><button type="button" class="st">설정</button><button type="button" class="go"></button></div></div><p>화면을 클릭하면 마우스가 시점이 됩니다. Esc를 누르면 풀립니다.</p><div class="grid">${CARD.map(([n, r]) => `<section><h2>${n}</h2>${r.map(([k, t]) => `<div class="row"><kbd>${k}</kbd><span>${t}</span></div>`).join('')}</section>`).join('')}</div></div>`;
    document.body.append(el);
    el.querySelector('.st')!.addEventListener('click', (e) => { e.stopPropagation(); this.hide(); h.settings(); }); el.querySelector('.ms')!.addEventListener('click', (e) => { e.stopPropagation(); this.hide(); h.missions(); });
    el.addEventListener('click', () => { this.hide(); h.pause(false); });
    // any click that leaves the flight running catches the mouse
    addEventListener('click', (e) => { if ((e as PointerEvent).pointerType === 'touch') return; setTimeout(() => { if (h.on() && !this.open && !h.panel() && !h.paused()) this.grab(); }); });
    document.addEventListener('pointerlockchange', () => { const on = !!document.pointerLockElement; document.body.classList.toggle('caught', on); if (on) this.had = true; else if (h.on() && !h.panel() && !h.paused()) this.show(); });
    document.addEventListener('pointerlockerror', () => { if (!this.had) h.say('마우스를 잡지 못했습니다. 방향키로 시점을 움직이세요'); });
    addEventListener('contextmenu', (e) => { if (h.on() && !h.panel()) e.preventDefault(); });
    for (const [q, t] of [['.trig.rt', '왼쪽 버튼'], ['.trig.rk', '오른쪽 버튼'], ['.msl', 'F'], ['.trig.lt', 'R 가슴 빔'], ['.takeoff', 'Space']] as const) { const b = document.querySelector<HTMLElement>(q); if (!b) continue; const i = document.createElement('i'); i.className = 'pck'; i.textContent = t; b.append(i); this.tags.push([b, i]); }
  }
  private grab() { if (document.pointerLockElement) return; try { const p = this.view.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => { if (!this.had) this.h.say('마우스를 잡지 못했습니다. 방향키로 시점을 움직이세요'); }); } catch { /* no mouse to catch */ } }
  /** The key card; the flight waits. */
  show() { if (this.open) return; this.open = true; this.el.hidden = false; this.el.querySelector('.top b')!.textContent = this.had ? '일시 정지' : 'PC 조작'; this.el.querySelector('.go')!.textContent = this.had ? '계속하기' : '시작하기'; this.h.pause(true); if (document.pointerLockElement) document.exitPointerLock(); }
  hide() { this.open = false; this.el.hidden = true; }
  /** Each picture. */
  update() {
    const on = this.h.on(); document.body.classList.toggle('pc', on);
    if (this.open && !on) { this.hide(); this.h.pause(false); } // a pad or a finger took over
    if (this.open && !this.h.paused()) this.hide();
    if (document.pointerLockElement && (this.h.panel() || !on)) document.exitPointerLock();
  }
}
