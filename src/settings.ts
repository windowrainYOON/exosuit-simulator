// The settings: everything that used to be a row of letter buttons, in words, behind one gear. The host says what there is.
export type Row = { name: string; key?: string } & (
  | { kind: 'do'; act: () => void; stay?: boolean } // stay: the panel remains open
  | { kind: 'flag'; get: () => boolean; set: (v: boolean) => void }
  | { kind: 'pick'; get: () => string; set: (v: string) => void; of: [id: string, name: string][] });
export type Group = { name: string; rows: Row[] };

export class Settings {
  open = false; private el = document.createElement('div'); private was = false;
  constructor(private groups: () => Group[], private h: { paused: () => boolean; pause: (v: boolean) => void; keys: () => boolean; home: () => boolean }) {
    this.el.id = 'set'; this.el.hidden = true; this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', '설정'); document.body.append(this.el);
    this.el.addEventListener('click', (e) => { if (e.target === this.el) this.show(false); });
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape') this.show(false); });
  }
  get box() { return this.el; }
  /** The flight waits while it is open. */
  show(v: boolean, resume = false) {
    if (v === this.open) return; this.open = v; this.el.hidden = !v;
    if (v) { this.was = this.h.paused(); this.h.pause(true); this.fill(); this.el.querySelector('button')?.focus({ preventScroll: true }); } else this.h.pause(resume ? false : this.was);
  }
  private fill() {
    const at = this.el.scrollTop, add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, cls: string, text = '') => { const e = document.createElement(tag); e.className = cls; e.textContent = text; to.append(e); return e; };
    const btn = (to: HTMLElement, cls: string, text: string, f: () => void) => { const b = add(to, 'button', cls, text); b.type = 'button'; b.addEventListener('click', f); return b; };
    this.el.textContent = ''; const card = add(this.el, 'div', 'card'), top = add(card, 'div', 'top'); add(top, 'b', '', '설정'); btn(top, 'go', this.h.home() ? '닫기' : '계속하기', () => this.show(false, true));
    const grid = add(card, 'div', 'grid');
    for (const g of this.groups()) {
      const box = add(grid, 'section', ''); add(box, 'h2', '', g.name);
      for (const r of g.rows) {
        const row = add(box, 'div', `row ${r.kind}`), key = r.key && this.h.keys() ? r.key : '';
        if (r.kind === 'do') { const b = btn(row, 'wide', r.name, () => { if (!r.stay) this.show(false, true); r.act(); }); if (key) add(b, 'kbd', '', key); continue; }
        const name = add(row, 'span', 'n', r.name); if (key) add(name, 'kbd', '', key);
        if (r.kind === 'flag') { const b = btn(row, 'sw', '', () => { r.set(!r.get()); this.again(b); }); b.setAttribute('role', 'switch'); b.setAttribute('aria-label', r.name); b.setAttribute('aria-checked', String(r.get())); add(b, 'i', ''); }
        else { const seg = add(row, 'div', 'seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', r.name); for (const [id, t] of r.of) { const b = btn(seg, '', t, () => { r.set(id); this.again(b); }); b.setAttribute('aria-pressed', String(r.get() === id)); } }
      }
    }
    this.el.scrollTop = at;
  }
  /** Drawn again after a change; the focus stays on the same control. */
  private again(b: HTMLElement) { const n = [...this.el.querySelectorAll('button')].indexOf(b as HTMLButtonElement); this.fill(); this.el.querySelectorAll('button')[n]?.focus({ preventScroll: true }); }
}
