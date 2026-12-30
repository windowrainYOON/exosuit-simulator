// Shared parts of the effect pack: options, seeded random numbers, two small textures made in code, shader chunks.
// Colours are written straight to the screen as premultiplied display values: the renderer's tone mapping does not touch them.
import * as THREE from 'three';

export type Quality = 'high' | 'low';
export type FxOptions = { quality?: Quality; seed?: number };

/** Every effect: advance with `update` (dt 0 = paused), move with a floating origin by `shift`, free with `dispose`. */
export interface Fx {
  update(dt: number, camera: THREE.Camera): void;
  shift(offset: THREE.Vector3): void;
  dispose(): void;
}

/** Small seeded generator (mulberry32): the same seed gives the same effect. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Frame step used by all effects: never negative, long hitches cut to 0.1 s. */
export const step = (dt: number) => (dt > 0 ? Math.min(dt, 0.1) : 0);

export const premultiplied = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, // (the game keeps in alpha what glows: post.ts)
} as const;

// ---- Textures (shared by all effects, freed with the last user) ----
const lattice = (r: () => number, n: number) => Float32Array.from({ length: n * n }, r);
/** Tiling value noise, octaves summed, 0..1. u, v in lattice cells. */
function fbm(g: Float32Array, n: number, u: number, v: number, oct: number) {
  let s = 0, a = 0.5, w = 0;
  for (let o = 0, f = 1; o < oct; o++, f *= 2, a *= 0.5) {
    const x = u * f, y = v * f, i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (p: number, q: number) => g[(((q % n) + n) % n) * n + (((p % n) + n) % n)];
    s += a * ((at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy);
    w += a;
  }
  return s / w;
}

/** 256 px: four puffs (2 x 2). R thickness, G / B surface slope for shading, A fine noise. */
export function puffPixels(size = 128) {
  const r = rng(11), W = size * 2, px = new Uint8Array(W * W * 4), n = 32, h = new Float32Array(size * size);
  for (let k = 0; k < 4; k++) {
    const g = lattice(r, n), ox = (k % 2) * size, oy = (k >> 1) * size, lumps = Array.from({ length: 9 }, () => {
      const a = r() * 6.283, d = 0.42 * Math.sqrt(r()); return [Math.cos(a) * d, Math.sin(a) * d, 0.26 + 0.2 * r()];
    });
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1, v = (y + 0.5) / size * 2 - 1;
      let b = 0;
      for (const [cx, cy, cr] of lumps) { const d = 1 - ((u - cx) ** 2 + (v - cy) ** 2) / (cr * cr); if (d > 0) b = Math.max(b, Math.sqrt(d) * cr * 2); }
      const e = 1 - Math.min(1, Math.hypot(u, v) / 0.97);
      h[y * size + x] = Math.max(0, Math.min(1, (0.62 * b + 0.5 * e) * (0.12 + 1.6 * fbm(g, n, u * 3.4 + 9 + fbm(g, n, u * 2 + 3, v * 2, 2) * 1.6, v * 3.4 + 9, 5)) * Math.min(1, e * 5)));
    }
    const at = (x: number, y: number) => h[Math.max(0, Math.min(size - 1, y)) * size + Math.max(0, Math.min(size - 1, x))];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = ((oy + y) * W + ox + x) * 4, s = 5;
      px[i] = at(x, y) * 255;
      px[i + 1] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (at(x - 2, y) - at(x + 2, y)) * s));
      px[i + 2] = 127.5 + 127.5 * Math.max(-1, Math.min(1, (at(x, y - 2) - at(x, y + 2)) * s));
      px[i + 3] = fbm(g, n, x / size * 8, y / size * 8, 3) * 255;
    }
  }
  return px;
}
/** 128 px tile. R raw noise, G the same shifted by (37, 17): one sample gives smooth 3D noise. B soft tiling noise. */
export function noisePixels(size = 128) {
  const r = rng(5), px = new Uint8Array(size * size * 4), a = lattice(r, size), g = lattice(r, 8);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4;
    px[i] = a[y * size + x] * 255;
    px[i + 1] = a[((y - 17 + size) % size) * size + ((x - 37 + size) % size)] * 255;
    px[i + 2] = Math.max(0, Math.min(1, (fbm(g, 8, x / size * 8, y / size * 8, 4) - 0.5) * 1.7 + 0.5)) * 255;
    px[i + 3] = 255;
  }
  return px;
}
let shared: { puff: THREE.DataTexture; noise: THREE.DataTexture } | null = null, users = 0;
export function acquireTextures() {
  users++;
  if (shared) return shared;
  const tex = (px: Uint8Array<ArrayBuffer>, n: number, repeat: boolean, mip: boolean) => {
    const t = new THREE.DataTexture(px, n, n, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mip;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  };
  return (shared = { puff: tex(puffPixels(), 256, false, true), noise: tex(noisePixels(), 128, true, false) });
}
export function releaseTextures() {
  if (--users > 0 || !shared) return;
  users = 0; shared.puff.dispose(); shared.noise.dispose(); shared = null;
}

// ---- Shader chunks ----
export const vertHead = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>`;
export const vertTail = /* glsl */ `
    #include <logdepthbuf_vertex>`;
export const fragHead = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D uNoise;
  float n2(vec2 p) { return texture2D(uNoise, p).b; }
  // Smooth 3D noise from one texture sample.
  float n3(vec3 x) {
    vec3 p = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    vec2 rg = texture2D(uNoise, (p.xy + vec2(37.0, 17.0) * p.z + f.xy + 0.5) / 128.0).yx;
    return mix(rg.x, rg.y, f.z);
  }`;
export const fragTop = /* glsl */ `
    #include <logdepthbuf_fragment>`;

/** x = near, y = far of the scene's linear fog; far 0 = no fog. */
export function readFog(scene: THREE.Object3D, out: THREE.Vector2) {
  const f = (scene as THREE.Scene).fog;
  if (f && (f as THREE.Fog).isFog) out.set((f as THREE.Fog).near, (f as THREE.Fog).far); else out.set(0, 0);
}
