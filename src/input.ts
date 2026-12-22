// Gamepad, keyboard and touch. The last source with non-zero input wins (no summing).
import { type Input, ZERO_INPUT } from './physics';

type Source = 'pad' | 'key' | 'touch';
export let source: Source = 'key';

const DZ = 0.08;
const dz = (v: number) => (Math.abs(v) < DZ ? 0 : v);
const active = (i: Input) => Object.values(i).some((v) => v !== 0);

export function gamepad(): Gamepad | null {
  return navigator.getGamepads?.().find((p) => p) ?? null;
}

function readPad(): Input | null {
  const p = gamepad();
  if (!p) return null;
  const a = p.axes, b = p.buttons;
  // Standard mapping: axes y are down-positive, so negate. Buttons 6/7 = LT/RT.
  return { lx: dz(a[0] ?? 0), ly: -dz(a[1] ?? 0), rx: dz(a[2] ?? 0), ry: -dz(a[3] ?? 0), lt: b[6]?.value ?? 0, rt: b[7]?.value ?? 0 };
}

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function readKeys(): Input {
  const k = (c: string) => (keys.has(c) ? 1 : 0);
  // Keys give 0.4 (inside trim, fine control); Shift gives full stick.
  const s = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0.4;
  return {
    lx: s * (k('KeyD') - k('KeyA')), ly: s * (k('KeyW') - k('KeyS')),
    rx: s * (k('KeyL') - k('KeyJ')), ry: s * (k('KeyI') - k('KeyK')),
    lt: k('KeyQ'), rt: k('KeyE'),
  };
}

const touch: Input = { ...ZERO_INPUT };
const triggerHeld = { lt: false, rt: false };
/** Drag on a held touch FIRE button, x right / y up, -1..1 (sniper fine aim). */
export const fireStick = { lt: { x: 0, y: 0, set(x: number, y: number) { this.x = x; this.y = y; } }, rt: { x: 0, y: 0, set(x: number, y: number) { this.x = x; this.y = y; } } };
const recenters: (() => void)[] = [];

/** Held touch sticks: the finger's current spot becomes the new center (vertical-climb entry). */
export function recenterTouch() { recenters.forEach((f) => f()); }

/** Floating sticks: each screen half grabs its stick; the base jumps to the finger. */
export function setupTouch(root: HTMLElement) {
  const R = 60; // px, full deflection radius
  const DZ_PX = 6; // px, thumb wobble that reads as zero
  for (const side of ['l', 'r'] as const) {
    const zone = root.querySelector<HTMLElement>(`.zone.${side}`)!;
    const base = zone.querySelector<HTMLElement>('.base')!;
    const knob = base.querySelector<HTMLElement>('.knob')!;
    let id = -1, ox = 0, oy = 0, fx = 0, fy = 0, t0 = 0;
    const set = (x: number, y: number) => {
      touch[`${side}x`] = x;
      touch[`${side}y`] = y;
    };
    const moveBase = () => {
      const r = zone.getBoundingClientRect();
      base.style.left = `${ox - r.left}px`;
      base.style.top = `${oy - r.top}px`;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      set(0, 0);
      base.style.cssText = '';
      knob.style.transform = '';
    };
    zone.addEventListener('pointerdown', (e) => {
      id = e.pointerId; // a new thumb always takes over (a lost pointerup must not leave the stick stuck)
      t0 = e.timeStamp;
      zone.setPointerCapture(id); // keeps the drag even when the finger leaves the zone
      ox = fx = e.clientX; oy = fy = e.clientY;
      moveBase();
      base.style.bottom = 'auto';
      base.style.right = 'auto';
      base.classList.add('on');
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      fx = e.clientX; fy = e.clientY;
      // Thumb landing: the contact point settles for a moment; re-anchor so only the deliberate pull counts.
      if (e.timeStamp - t0 < 80) { ox = fx; oy = fy; moveBase(); }
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`; // 1:1 with the finger
      // Radial dead zone: thumb wobble under DZ_PX reads as zero; the rest rescales to 0..1.
      const k = d < DZ_PX ? 0 : (Math.min(d, R) - DZ_PX) / (R - DZ_PX) / Math.min(d, R);
      set(dx * k, -dy * k);
    });
    recenters.push(() => {
      if (id === -1) return;
      ox = fx; oy = fy;
      moveBase();
      knob.style.transform = '';
      set(0, 0);
    });
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }
  for (const t of ['lt', 'rt'] as const) {
    const b = root.querySelector<HTMLElement>(`.trig.${t}`)!;
    const on = (v: boolean) => () => { triggerHeld[t] = v; b.classList.toggle('on', v); if (!v) fireStick[t].set(0, 0); };
    let x0 = 0, y0 = 0;
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); x0 = e.clientX; y0 = e.clientY; on(true)(); });
    // Held FIRE button doubles as a small joystick (sniper fine aim): drag from the press point, 60 px = full.
    b.addEventListener('pointermove', (e) => { if (triggerHeld[t]) fireStick[t].set(Math.max(-1, Math.min(1, (e.clientX - x0) / 60)), Math.max(-1, Math.min(1, (y0 - e.clientY) / 60))); });
    b.addEventListener('pointerup', on(false));
    b.addEventListener('pointercancel', on(false));
  }
}

export function readInput(dt: number): Input {
  // Touch triggers ramp 0 -> 1 over 0.3 s to approximate an analog trigger.
  for (const t of ['lt', 'rt'] as const) touch[t] = triggerHeld[t] ? Math.min(1, touch[t] + dt / 0.3) : 0;
  const all: [Source, Input | null][] = [['pad', readPad()], ['key', readKeys()], ['touch', { ...touch }]];
  for (const [s, v] of all) if (v && active(v)) source = s;
  return all.find(([s]) => s === source)?.[1] ?? ZERO_INPUT;
}
