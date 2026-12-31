// Gamepad, keyboard and touch. The last source with non-zero input wins (no summing).
import { padStick } from './padcurve';
import { type Input, ZERO_INPUT } from './flight';
import { type Act, KEYS } from './pckeys';

type Source = 'pad' | 'key' | 'touch';
export let source: Source = 'key';

const DZ = 0.08;
const dz = (v: number) => (Math.abs(v) < DZ ? 0 : v);
const active = (i: Input) => Object.values(i).some((v) => v !== 0);

export function gamepad(): Gamepad | null {
  const all = [...(navigator.getGamepads?.() ?? [])].filter((p) => p) as Gamepad[];
  return all.find((p) => p.mapping === 'standard' || isPS(p)) ?? all[0] ?? null;
}

// PlayStation pads (DualShock 4 / DualSense) show up with the "standard" mapping in Chrome / Edge / Safari:
// same layout as Xbox (L2/R2 = buttons 6/7). Without it (Firefox, some macOS / Android builds) the raw HID layout is
// used: right stick on axes 2 / 5, L2 / R2 as axes 3 / 4 (-1 released .. 1 full).
const isXbox = (p: Gamepad) => /xbox|xinput|045e/i.test(p.id), isPS = (p: Gamepad) => !isXbox(p) && /054c|playstation|dualsense|dualshock|^wireless controller/i.test(p.id);
/** Which button faces to show while the pad is in use: only an Xbox pad says so by name, everything else gets the PlayStation ones. */
export const padKind = (): 'ps' | 'xbox' | null => { const p = source === 'pad' ? gamepad() : null; return p ? (isXbox(p) ? 'xbox' : 'ps') : null; };
let muted = false;
/** The take-off button was used in a menu: it does nothing in flight until it is let go. */
export function muteTakeoff() { muted = true; }
const trigSeen = [false, false]; // raw trigger axes read 0 (not -1) until first moved on some browsers
function readPad(): Input | null {
  const i = readPadRaw(); if (i && muted) { if (i.to) i.to = 0; else muted = false; } return i;
}
function readPadRaw(): Input | null {
  const p = gamepad();
  if (!p) return null;
  const a = p.axes, b = p.buttons;
  const sticks = (ry: number) => { const [lx, ly] = padStick(a[0] ?? 0, -(a[1] ?? 0)), [rx, y] = padStick(a[2] ?? 0, -ry); return { lx, ly, rx, ry: y }; };
  // Axes y are down-positive, so negate. Buttons 6/7 = L2/R2 (LT/RT).
  if (p.mapping === 'standard' || !isPS(p) || a.length < 6)
    return { ...sticks(a[3] ?? 0), lt: b[6]?.value ?? 0, rt: b[7]?.value ?? 0, to: b[0]?.pressed ? 1 : 0, rk: b[5]?.pressed ? 1 : 0, ms: b[4]?.pressed ? 1 : 0 }; // A / Cross = take-off
  const trig = (k: 0 | 1) => {
    const v = a[3 + k] ?? 0;
    if (v !== 0) trigSeen[k] = true;
    return Math.max(b[6 + k]?.value ?? 0, trigSeen[k] ? (v + 1) / 2 : 0);
  };
  return { ...sticks(a[5] ?? 0), lt: dz(trig(0)), rt: dz(trig(1)), to: b[1]?.pressed ? 1 : 0, rk: b[5]?.pressed ? 1 : 0, ms: b[4]?.pressed ? 1 : 0 }; // raw PS HID: Cross = 1
}

// Pad buttons in standard numbering: 0 cross / A, 1 circle / B, 2 square / X, 3 triangle / Y, 8 create, 9 options, 17 touchpad
// (raw PS HID: square 0, cross 1, circle 2, triangle 3, create 8, options 9, PS 12, pad 13).
const RAW: Record<number, number> = { 0: 2, 1: 0, 2: 1, 12: 16, 13: 17 };
/** Is that button (standard number) held? */
export function padHeld(std: number): boolean {
  const p = gamepad(); if (!p) return false;
  return p.buttons.some((b, i) => b.pressed && (p.mapping !== 'standard' && isPS(p) ? RAW[i] ?? i : i) === std);
}
const padWas = new Set<number>();
/** Standard-numbered pad buttons pressed since the last call (rising edge). */
export function padPressed(): number[] {
  const p = gamepad();
  if (!p) return [];
  const raw = p.mapping !== 'standard' && isPS(p);
  const out: number[] = [];
  p.buttons.forEach((btn, i) => {
    const std = raw ? RAW[i] ?? i : i;
    if (btn.pressed && !padWas.has(std)) out.push(std);
    if (btn.pressed) padWas.add(std); else padWas.delete(std);
  });
  return out;
}
/** D-pad as a small stick (standard buttons 12-15), x right / y up; raw PS pads report it as a hat axis 9. */
export function padDpad(): { x: number; y: number } {
  const p = gamepad();
  if (!p) return { x: 0, y: 0 };
  const b = (i: number) => (p.buttons[i]?.pressed ? 1 : 0);
  if (p.mapping === 'standard' || !isPS(p)) return { x: b(15) - b(14), y: b(12) - b(13) };
  const h = p.axes[9];
  if (h === undefined || h > 1) return { x: 0, y: 0 }; // hat: -1 up, clockwise in 1/7 steps; > 1 = centered
  const ang = Math.round((h + 1) * 3.5) * (Math.PI / 4); // step k = (h+1)*3.5, k * 45 deg clockwise from up
  return { x: Math.round(Math.sin(ang)), y: Math.round(Math.cos(ang)) };
}

// Mouse and keyboard (pckeys.ts makes a flight of them): which keys and mouse buttons are down. The mouse is caught (pointer lock) by main.ts, which calls `takeMouse`.
const keys = new Set<string>(), mouse = { x: 0, y: 0, buttons: 0 };
addEventListener('keydown', (e) => { if (e.target instanceof HTMLInputElement) return; keys.add(e.code); if (KEYS[e.code] && !e.ctrlKey && !e.metaKey && !(e.target instanceof HTMLButtonElement && e.code === 'Space')) e.preventDefault(); });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.buttons = 0; });
/** The mouse is caught: its moves and buttons fly. */
export const caught = () => !!document.pointerLockElement;
addEventListener('mousemove', (e) => { if (!caught()) return; if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) { mouse.x += e.movementX; mouse.y += e.movementY; } source = 'key'; }); // (some browsers send one wild jump now and then)
addEventListener('mousedown', (e) => { if (!caught()) return; e.preventDefault(); mouse.buttons |= 1 << e.button; source = 'key'; });
addEventListener('mouseup', (e) => { mouse.buttons &= ~(1 << e.button); });
document.addEventListener('pointerlockchange', () => { mouse.x = mouse.y = mouse.buttons = 0; });
/** px moved since the last call. */
export function takeMouse() { const m = { x: mouse.x, y: mouse.y }; mouse.x = mouse.y = 0; return m; }
/** What the keyboard and the mouse buttons ask for now. */
export function desk() { const on = new Set<Act>(); for (const k of keys) if (KEYS[k]) on.add(KEYS[k]); return { on, fire: { beam: !!(mouse.buttons & 1), rocket: !!(mouse.buttons & 4), missile: !!(mouse.buttons & 2) } }; }
/** Lets go of everything (a menu opened). */
export function dropKeys() { keys.clear(); mouse.buttons = 0; }

const touch: Input = { ...ZERO_INPUT };
const triggerHeld = { lt: false, rt: false, rk: false };
let cancelled = false; const over = new Set<string>(); // weapon buttons whose finger is on the cancel mark
/** A held weapon was let go on the cancel mark since the last call. */
export function takeCancel() { const c = cancelled; cancelled = false; return c; }
/** Weapon buttons held on the touch screen, and whether a finger is on the cancel mark. */
export const weaponTouch = () => ({ held: triggerHeld.lt || triggerHeld.rt || triggerHeld.rk || touch.ms > 0, over: over.size > 0 });
const stick = () => ({ x: 0, y: 0, set(x: number, y: number) { this.x = x; this.y = y; } });
/** Drag on a held BEAM or ROCKET button, x right / y up, -1..1 (fine aim). */
export const fireStick = { lt: stick(), rt: stick(), rk: stick() };
const recenters: (() => void)[] = [];

/** Held touch sticks: the finger's current spot becomes the new center (vertical-climb entry). */
export function recenterTouch() { recenters.forEach((f) => f()); }

/** Floating sticks: each screen half grabs its stick; the base jumps to the finger. */
export function setupTouch(root: HTMLElement) {
  const FULL = 80; // px, full deflection radius (user, 2026-12-31: a wider way that counts to its end)
  const DZ_PX = 6; // px, thumb wobble that reads as zero
  for (const side of ['l', 'r'] as const) {
    const zone = root.querySelector<HTMLElement>(`.zone.${side}`)!;
    const base = zone.querySelector<HTMLElement>('.base')!;
    const knob = base.querySelector<HTMLElement>('.knob')!;
    // Near a screen edge the way there is shorter, so full throw stays in reach.
    const reach = (room: number) => Math.max(48, Math.min(FULL, room - 10));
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
      base.classList.remove('on'); // back to its resting place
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
      const d = Math.hypot(dx, dy), Rx = reach(dx < 0 ? ox : innerWidth - ox), Ry = reach(dy < 0 ? oy : innerHeight - oy), far = Math.hypot(dx / Rx, dy / Ry);
      if (far > 1) { dx /= far; dy /= far; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`; // 1:1 with the finger
      // Radial dead zone: thumb wobble under DZ_PX reads as zero. Each axis is then clamped on its own (from the raw
      // pull, not the drawn knob), so y is the net vertical pull however far the thumb also went sideways.
      const rx = e.clientX - ox, ry = e.clientY - oy, f = d < DZ_PX ? 0 : (d - DZ_PX) / d;
      const c = (v: number) => Math.max(-1, Math.min(1, v));
      set(c((rx * f) / (Rx - DZ_PX)), c((-ry * f) / (Ry - DZ_PX)));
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
    zone.addEventListener('lostpointercapture', end); // hidden under the thumb (the right stick on touching down)
  }
  // Cancel: with a weapon held, a mark under each column of buttons; sliding the finger onto it and letting go there fires nothing.
  const marks = [...root.querySelectorAll<HTMLElement>('.cancel')];
  const slide = (id: string, e: PointerEvent) => {
    const on = marks.some((k) => { const r = k.getBoundingClientRect(); return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width / 2 + 10; });
    if (on) over.add(id); else over.delete(id);
  };
  const lift = (id: string) => { if (over.delete(id)) cancelled = true; };
  for (const t of ['lt', 'rt', 'rk'] as const) {
    const b = root.querySelector<HTMLElement>(`.trig.${t}`)!;
    const on = (v: boolean) => () => { triggerHeld[t] = v; b.classList.toggle('on', v); if (!v) fireStick[t].set(0, 0); };
    let x0 = 0, y0 = 0;
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); x0 = e.clientX; y0 = e.clientY; on(true)(); });
    // Held BEAM or ROCKET button doubles as a small joystick (sniper fine aim): drag from the press point, 60 px = full.
    b.addEventListener('pointermove', (e) => { if (triggerHeld[t]) slide(t, e); if (triggerHeld[t]) fireStick[t].set(Math.max(-1, Math.min(1, (e.clientX - x0) / 60)), Math.max(-1, Math.min(1, (y0 - e.clientY) / 60))); });
    b.addEventListener('pointerup', () => { lift(t); on(false)(); });
    b.addEventListener('pointercancel', () => { over.delete(t); on(false)(); });
  }
  const ms = root.querySelector<HTMLElement>('.msl')!;
  const setMs = (v: boolean) => () => { touch.ms = v ? 1 : 0; ms.classList.toggle('on', v); };
  ms.addEventListener('pointerdown', (e) => { ms.setPointerCapture(e.pointerId); setMs(true)(); });
  ms.addEventListener('pointermove', (e) => { if (touch.ms) slide('ms', e); });
  ms.addEventListener('pointerup', () => lift('ms'));
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) ms.addEventListener(t, setMs(false));
  const to = root.querySelector<HTMLElement>('.takeoff')!; // take-off button (shown on the ground only)
  const setTo = (v: number) => () => { touch.to = v; to.classList.toggle('on', v > 0); };
  to.addEventListener('pointerdown', (e) => { to.setPointerCapture(e.pointerId); setTo(1)(); });
  to.addEventListener('pointerup', setTo(0));
  to.addEventListener('pointercancel', setTo(0));
  to.addEventListener('lostpointercapture', setTo(0)); // hidden mid-press (left the ground)
}

let hadPad = false;
export function readInput(dt: number): Input {
  const on = !!gamepad(); // a pad that turns up is in use at once (browsers show it from its first button press on)
  if (on !== hadPad) { hadPad = on; if (on) source = 'pad'; else if (source === 'pad') source = matchMedia('(pointer: coarse)').matches ? 'touch' : 'key'; }
  // Touch triggers ramp 0 -> 1 over 0.3 s to approximate an analog trigger.
  for (const t of ['lt', 'rt', 'rk'] as const) touch[t] = triggerHeld[t] ? Math.min(1, touch[t] + dt / 0.3) : 0;
  if (desk().on.size) source = 'key';
  const all: [Source, Input | null][] = [['pad', readPad()], ['touch', { ...touch }]];
  for (const [s, v] of all) if (v && active(v)) source = s;
  return all.find(([s]) => s === source)?.[1] ?? ZERO_INPUT; // keys: main.ts asks `desk()`
}
