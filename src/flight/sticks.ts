// What the hands say, and how it is read: stick curve, response, arms out / in.
// Stick y > 0 = pushed up, x > 0 = right.
import { Vector3 } from 'three';
import { cfg } from './config';

export interface Input {
  lx: number; ly: number; rx: number; ry: number; // sticks, -1..1
  lt: number; rt: number; // triggers, 0..1
  to: number; // take-off button (ground), 0 / 1
  rk: number; // rocket button, 0 / 1 (weapons only)
  ms: number; // missile button, 0 / 1 (weapons only)
}
export const ZERO_INPUT: Input = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, to: 0, rk: 0, ms: 0 };

export const DEG = Math.PI / 180;
export const Y = new Vector3(0, 1, 0);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Stick deflection -> tilt degrees (signed). Log curve inside trim, steep outside. */
export function shape(a: number, i = cfg.innerMaxDeg, o = cfg.outerMaxDeg): number {
  const s = Math.min(Math.abs(a), 1);
  const { trim, logK: k } = cfg;
  const d = s <= trim
    ? (i * Math.log1p((k * s) / trim)) / Math.log1p(k)
    : i + ((o - i) * (s - trim)) / (1 - trim);
  return Math.sign(a) * d;
}

/** Response multiplier: 1 inside trim, up to cfg.agility at full stick. */
export function agility(inp: Input, max = cfg.agility): number {
  const a = Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry));
  return 1 + (max - 1) * clamp((a - cfg.trim) / (1 - cfg.trim), 0, 1);
}

/** Arms spread out (+, accelerate) / pulled in (-, brake): only when the sticks point in opposite x directions. */
export function armThrottle(xL: number, xR: number): number {
  return xL * xR < 0 ? Math.sign(xR) * Math.min(Math.abs(xL), Math.abs(xR)) : 0;
}
