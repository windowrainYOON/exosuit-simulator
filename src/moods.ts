// Times of day and weather of the maps outside Manhattan (which has its own, city/times.ts): canyon, ruined city, sky. Pure numbers in linear light; each map's shader
// reads them as uniforms (`uniforms`). `MOOD` = which hour and weather belong to which mission (user's wish, 2027-01-01).
import { HOURS, type Hour, type Light } from './city/times';
import { under, WEATHER, type Weather } from './city/weather';

export type RGB = [number, number, number];
export type WildMap = 'canyon' | 'ruins' | 'sky';
export interface Mood {
  /** Towards the light (unit). baked: the picture's own light, made for this direction, can be used. */
  sun: RGB; baked: boolean; light: RGB; sky: RGB; bounce: RGB;
  /** The sky at the horizon, above it, straight up; the light round the sun, wide and close. */
  low: RGB; mid: RGB; top: RGB; glow: RGB; core: RGB;
  /** The sun or moon itself; clouds: their shade, their lit side, how much of the sky they cover (0..1); stars. */
  disc: RGB; shade: RGB; lit: RGB; cover: number; stars: number;
  /** Air: how many times as thick as on the map's own hour; wet ground 0..1; rain falls. night: lamps on, 0..1. */
  thick: number; wet: number; rain: number; night: number;
  expose: number; bright: readonly [number, number];
  /** Fog of the things that are not the map's (m). */
  haze: [number, number];
  suit: Light['suit'];
}
const dir = (el: number, x: number, z: number): RGB => { const e = (el * Math.PI) / 180, l = Math.hypot(x, z); return [(x / l) * Math.cos(e), Math.sin(e), (z / l) * Math.cos(e)]; };
const mean = (c: RGB) => (c[0] + c[1] + c[2]) / 3, mul = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const NONE: RGB = [0, 0, 0];

const CANYON: Record<Hour, Mood> = {
  day: { sun: dir(50, -0.62, 0.55), baked: false, light: [4.5, 4.05, 3.35], sky: [0.52, 0.68, 0.96], bounce: [0.34, 0.24, 0.17], low: [0.58, 0.66, 0.76], mid: [0.17, 0.33, 0.66], top: [0.045, 0.13, 0.42], glow: [0.55, 0.5, 0.42], core: [1, 0.9, 0.72], disc: [34, 31, 26], shade: [0.62, 0.68, 0.78], lit: [1.5, 1.46, 1.4], cover: 0.32, stars: 0, thick: 0.8, wet: 0, rain: 0, night: 0, expose: 0.63, bright: [1.1, 0.62], haze: [700, 16000],
    suit: { sun: [1, 0.94, 0.84], sunMin: 0.12, sunAdd: 3.5, sky: [0.62, 0.78, 1], ground: [0.6, 0.42, 0.3], hemiMin: 0.8, hemiAdd: 0.3, env: 0.95 } },
  gold: { sun: [-0.89863, 0.29237, 0.32708], baked: true, light: [4.3, 3.1, 2.02], sky: [0.58, 0.64, 0.82], bounce: [0.46, 0.28, 0.19], low: [0.72, 0.4, 0.23], mid: [0.17, 0.27, 0.5], top: [0.04, 0.1, 0.31], glow: [1, 0.42, 0.13], core: [1, 0.62, 0.32], disc: [26, 19.5, 13], shade: [0.3, 0.2, 0.25], lit: [1.25, 0.56, 0.32], cover: 0.5, stars: 0, thick: 1, wet: 0, rain: 0, night: 0, expose: 0.76, bright: [1.1, 0.62], haze: [700, 14000],
    suit: { sun: [1, 0.72, 0.47], sunMin: 0.12, sunAdd: 3.3, sky: [0.6, 0.72, 1], ground: [0.62, 0.36, 0.24], hemiMin: 0.75, hemiAdd: 0.25, env: 0.95 } },
  dusk: { sun: dir(9, -0.9, 0.33), baked: true, light: [0.62, 0.27, 0.17], sky: [0.36, 0.35, 0.55], bounce: [0.12, 0.08, 0.08], low: [0.66, 0.25, 0.14], mid: [0.17, 0.14, 0.31], top: [0.018, 0.034, 0.12], glow: [0.9, 0.27, 0.07], core: [0.7, 0.25, 0.1], disc: NONE, shade: [0.085, 0.07, 0.13], lit: [0.75, 0.2, 0.13], cover: 0.5, stars: 0.35, thick: 1.1, wet: 0, rain: 0, night: 0.7, expose: 1.0, bright: [1.05, 0.85], haze: [700, 14000],
    suit: { sun: [1, 0.5, 0.35], sunMin: 0.25, sunAdd: 0.7, sky: [0.5, 0.48, 0.82], ground: [0.5, 0.27, 0.2], hemiMin: 0.75, hemiAdd: 0, env: 0.95 } },
  night: { sun: dir(42, 0.6, -0.62), baked: false, light: [0.2, 0.3, 0.5], sky: [0.135, 0.185, 0.3], bounce: [0.045, 0.04, 0.042], low: [0.035, 0.044, 0.07], mid: [0.0105, 0.0165, 0.036], top: [0.0028, 0.005, 0.0145], glow: [0.035, 0.045, 0.062], core: [0.09, 0.11, 0.14], disc: [5, 5.6, 6.4], shade: [0.012, 0.016, 0.027], lit: [0.075, 0.09, 0.125], cover: 0.35, stars: 1, thick: 0.7, wet: 0, rain: 0, night: 1, expose: 1.35, bright: [1.05, 0.9], haze: [700, 14000],
    suit: { sun: [0.66, 0.8, 1], sunMin: 0.15, sunAdd: 0.85, sky: [0.32, 0.42, 0.7], ground: [0.2, 0.17, 0.17], hemiMin: 0.4, hemiAdd: 0.1, env: 1.1 } },
};
const RUINS: Record<Hour, Mood> = {
  day: { sun: dir(40, -0.62, 0.697), baked: true, light: [2.9, 2.6, 2.1], sky: [0.66, 0.84, 1.08], bounce: [0.26, 0.26, 0.2], low: [0.62, 0.7, 0.78], mid: [0.2, 0.36, 0.62], top: [0.2, 0.36, 0.62], glow: [0.36, 0.31, 0.22], core: [0.7, 0.62, 0.48], disc: NONE, shade: NONE, lit: NONE, cover: 0.45, stars: 0, thick: 0.28, wet: 0, rain: 0, night: 0, expose: 0.76, bright: [1.05, 0.75], haze: [200, 6000],
    suit: { sun: [1, 0.94, 0.84], sunMin: 1.6, sunAdd: 0.6, sky: [0.75, 0.88, 1], ground: [0.42, 0.42, 0.34], hemiMin: 1.05, hemiAdd: 0.1, env: 0.95 } },
  gold: { sun: dir(15, -0.8, 0.52), baked: true, light: [4.3, 2.35, 1.02], sky: [0.5, 0.52, 0.66], bounce: [0.3, 0.2, 0.12], low: [0.86, 0.5, 0.28], mid: [0.23, 0.28, 0.44], top: [0.23, 0.28, 0.44], glow: [0.95, 0.42, 0.13], core: [1.1, 0.62, 0.28], disc: NONE, shade: NONE, lit: NONE, cover: 0.7, stars: 0, thick: 0.45, wet: 0, rain: 0, night: 0.1, expose: 0.78, bright: [1.05, 0.75], haze: [120, 5000],
    suit: { sun: [1, 0.7, 0.42], sunMin: 1.7, sunAdd: 0.6, sky: [0.7, 0.75, 1], ground: [0.5, 0.36, 0.24], hemiMin: 0.9, hemiAdd: 0.1, env: 0.95 } },
  dusk: { sun: dir(8, -0.8, 0.52), baked: true, light: [0.42, 0.2, 0.13], sky: [0.25, 0.28, 0.42], bounce: [0.07, 0.06, 0.06], low: [0.42, 0.22, 0.17], mid: [0.07, 0.1, 0.23], top: [0.07, 0.1, 0.23], glow: [0.55, 0.18, 0.06], core: [0.4, 0.15, 0.06], disc: NONE, shade: NONE, lit: NONE, cover: 0.8, stars: 0.15, thick: 0.55, wet: 0, rain: 0, night: 0.75, expose: 1.02, bright: [1.0, 0.85], haze: [100, 4500],
    suit: { sun: [1, 0.55, 0.4], sunMin: 0.45, sunAdd: 0.2, sky: [0.48, 0.52, 0.85], ground: [0.35, 0.27, 0.24], hemiMin: 0.8, hemiAdd: 0, env: 0.95 } },
  night: { sun: dir(38, 0.5, 0.62), baked: true, light: [0.24, 0.32, 0.46], sky: [0.062, 0.082, 0.13], bounce: [0.02, 0.022, 0.024], low: [0.036, 0.047, 0.07], mid: [0.007, 0.012, 0.028], top: [0.007, 0.012, 0.028], glow: [0.035, 0.045, 0.06], core: [0.16, 0.19, 0.24], disc: NONE, shade: NONE, lit: NONE, cover: 0.6, stars: 0.8, thick: 0.45, wet: 0, rain: 0, night: 1, expose: 1.35, bright: [1.0, 0.9], haze: [100, 4500],
    suit: { sun: [0.66, 0.8, 1], sunMin: 0.6, sunAdd: 0.2, sky: [0.34, 0.44, 0.7], ground: [0.16, 0.17, 0.16], hemiMin: 0.45, hemiAdd: 0, env: 1.1 } },
};
/** The grey morning the map was first drawn in: day with mist. */
const MISTY: Mood = { sun: [-0.62, 0.36, 0.697], baked: true, light: [2.0, 1.72, 1.36], sky: [0.98, 1.08, 1.16], bounce: [0.24, 0.25, 0.2], low: [0.5, 0.535, 0.535], mid: [0.36, 0.42, 0.47], top: [0.36, 0.42, 0.47], glow: [0.34, 0.27, 0.17], core: [0.4, 0.34, 0.24], disc: NONE, shade: NONE, lit: NONE, cover: 1, stars: 0, thick: 1, wet: 0.25, rain: 0, night: 0, expose: 0.8, bright: [1.0, 0.8], haze: [40, 2800],
  suit: { sun: [1, 0.93, 0.8], sunMin: 0.9, sunAdd: 0.3, sky: [0.88, 0.97, 1], ground: [0.42, 0.42, 0.34], hemiMin: 1.25, hemiAdd: 0.1, env: 0.95 } };
/** Above the clouds. low: far out over them; mid: over it; shade / lit: the clouds in the shadow, what comes back from them. */
const SKY: Record<Hour, Mood> = {
  day: { sun: [0.70825937, 0.43837115, -0.55335287], baked: true, light: [3.5, 3.15, 2.72], sky: [0.24, 0.42, 0.78], bounce: [0.62, 0.7, 0.8], low: [0.74, 0.8, 0.86], mid: [0.42, 0.62, 0.86], top: [0.016, 0.066, 0.25], glow: [1, 0.86, 0.66], core: [1, 0.95, 0.85], disc: [14, 13.3, 11.9], shade: [0.2, 0.29, 0.45], lit: [0.07, 0.05, 0.035], cover: 0, stars: 0, thick: 1, wet: 0, rain: 0, night: 0, expose: 0.84, bright: [1.1, 0.62], haze: [20000, 60000],
    suit: { sun: [1, 0.93, 0.82], sunMin: 0.2, sunAdd: 3.2, sky: [0.45, 0.62, 1], ground: [0.75, 0.82, 0.92], hemiMin: 0.8, hemiAdd: 0.2, env: 1 } },
  gold: { sun: dir(9, 0.86, 0.5), baked: false, light: [4.2, 2.2, 0.98], sky: [0.22, 0.28, 0.52], bounce: [0.62, 0.42, 0.36], low: [1.0, 0.6, 0.35], mid: [0.62, 0.46, 0.48], top: [0.02, 0.05, 0.19], glow: [1, 0.55, 0.22], core: [1, 0.7, 0.35], disc: [18, 12, 6.5], shade: [0.2, 0.17, 0.3], lit: [0.1, 0.05, 0.02], cover: 0, stars: 0, thick: 1.15, wet: 0, rain: 0, night: 0.25, expose: 0.82, bright: [1.1, 0.66], haze: [20000, 60000],
    suit: { sun: [1, 0.68, 0.4], sunMin: 0.2, sunAdd: 3.2, sky: [0.5, 0.56, 0.95], ground: [0.8, 0.56, 0.48], hemiMin: 0.7, hemiAdd: 0.2, env: 1 } },
  dusk: { sun: dir(4, 0.86, 0.5), baked: false, light: [0.95, 0.33, 0.17], sky: [0.09, 0.12, 0.3], bounce: [0.25, 0.17, 0.23], low: [0.68, 0.28, 0.2], mid: [0.2, 0.18, 0.34], top: [0.006, 0.014, 0.065], glow: [0.75, 0.25, 0.09], core: [0.5, 0.2, 0.1], disc: NONE, shade: [0.1, 0.095, 0.19], lit: [0.03, 0.012, 0.01], cover: 0, stars: 0.5, thick: 1.15, wet: 0, rain: 0, night: 0.85, expose: 1.05, bright: [1.05, 0.85], haze: [20000, 60000],
    suit: { sun: [1, 0.52, 0.36], sunMin: 0.2, sunAdd: 1.0, sky: [0.42, 0.46, 0.85], ground: [0.6, 0.4, 0.5], hemiMin: 0.65, hemiAdd: 0, env: 1 } },
  night: { sun: dir(38, 0.6, 0.72), baked: false, light: [0.42, 0.52, 0.72], sky: [0.018, 0.028, 0.062], bounce: [0.055, 0.07, 0.105], low: [0.042, 0.056, 0.088], mid: [0.02, 0.03, 0.055], top: [0.0016, 0.003, 0.0105], glow: [0.05, 0.062, 0.085], core: [0.11, 0.13, 0.16], disc: [6, 6.6, 7.4], shade: [0.02, 0.027, 0.046], lit: [0.004, 0.005, 0.007], cover: 0, stars: 1, thick: 1, wet: 0, rain: 0, night: 1, expose: 1.4, bright: [1.05, 0.9], haze: [20000, 60000],
    suit: { sun: [0.68, 0.82, 1], sunMin: 0.15, sunAdd: 0.95, sky: [0.3, 0.4, 0.7], ground: [0.42, 0.5, 0.66], hemiMin: 0.42, hemiAdd: 0, env: 1.1 } },
};
const OF = { canyon: CANYON, ruins: RUINS, sky: SKY };
/** The hour under a closed cover of cloud, in mist, or (canyon) with sand in the wind. */
export function moodOf(map: WildMap, h: Hour, w: Weather): Mood {
  const m = OF[map][h]; if (w === 'clear' || map === 'sky') return m; if (map === 'ruins' && h === 'day' && w === 'fog') return MISTY;
  const rain = w === 'rain', sand = map === 'canyon' && !rain, s = under(HOURS[h], w).suit, amb = mean(m.sky) * (rain ? 1.02 : 1.2) + mean(m.light) * m.sun[1] * (rain ? 0.075 : 0.12), tint: RGB = sand ? [1.32, 0.96, 0.62] : rain ? [0.93, 1, 1.08] : [0.95, 1.01, 1.04], late = h === 'night' ? 1.45 : 1, grey: RGB = [tint[0] * amb * late, tint[1] * amb * late, tint[2] * amb * late], air = mul(grey, map === 'ruins' ? (rain ? 0.42 : 0.52) : rain ? 0.62 : 0.8), warm = h === 'gold' || h === 'dusk' ? (rain ? 0.12 : 0.3) : 0.2;
  return { ...m, baked: m.baked, light: mul(m.light, rain ? 0.05 : sand ? 0.3 : 0.4), sky: grey, bounce: mul(m.bounce, rain ? 0.7 : 0.9), low: air, mid: mul(air, rain ? 0.86 : 0.92), top: mul(air, rain ? 0.66 : 0.8), glow: mul(m.glow, rain ? 0 : warm), core: mul(m.core, rain ? 0 : warm), disc: rain ? NONE : mul(m.disc, 0.012), shade: mul(air, 0.62), lit: mul(air, 1.12), cover: rain ? 1 : 0.15, stars: 0,
    thick: map === 'ruins' ? (rain ? 0.75 : 1.15) : rain ? 6 : 13, wet: rain ? 1 : map === 'ruins' ? 0.25 : 0, rain: rain ? 1 : 0, night: Math.max(m.night, rain ? 0.4 : 0.25), expose: m.expose * (rain ? 1.12 : 1.05), bright: [1, 0.9], haze: [40, map === 'ruins' ? 2600 : rain ? 4000 : 2200],
    suit: { ...m.suit, sunMin: m.suit.sunMin * 0.3, sunAdd: m.suit.sunAdd * (rain ? 0.05 : 0.25), sky: sand ? [1, 0.84, 0.66] : s.sky, hemiMin: m.suit.hemiMin * 1.25, hemiAdd: 0 } };
}
/** What this map's weather is called; a map with only one has none to choose. */
export const skiesOf = (map: string): Weather[] => (map === 'sky' ? ['clear'] : ['clear', 'rain', 'fog']);
export const skyName = (map: string, w: Weather) => (map === 'canyon' && w === 'fog' ? '모래바람' : WEATHER[w].name);
/** How each map looks at first. */
export const FIRST_MOOD: Record<string, [Hour, Weather]> = { manhattan: ['gold', 'clear'], canyon: ['gold', 'clear'], ruins: ['day', 'fog'], sky: ['day', 'clear'] };
/** The hour and weather of each mission, by its id. */
export const MOOD: Record<string, [Hour, Weather]> = {
  first: ['gold', 'clear'], midtown: ['day', 'clear'], skyline: ['gold', 'clear'], alarm: ['dusk', 'rain'], alley: ['night', 'rain'], trace: ['night', 'clear'], square: ['night', 'clear'],
  river: ['day', 'clear'], creek: ['gold', 'clear'], low: ['dusk', 'clear'], cave: ['gold', 'clear'], patrol: ['night', 'clear'], distress: ['day', 'fog'], escort: ['gold', 'clear'], rocks: ['day', 'rain'], train: ['dusk', 'clear'], deliver: ['day', 'clear'], bridges: ['gold', 'clear'],
  signs: ['day', 'fog'], town: ['gold', 'clear'], nest: ['dusk', 'clear'], fence: ['night', 'fog'],
  skyring: ['day', 'clear'], skycheck: ['day', 'clear'], skydrop: ['gold', 'clear'], skyace: ['gold', 'clear'], skyguard: ['dusk', 'clear'], skydeck: ['night', 'clear'],
};
type U = Record<string, { value: any }>;
/** The numbers as uniforms; `set` writes another mood into the same ones. */
export const MOOD_GLSL = /* glsl */ `uniform vec3 SUN, SUNLIGHT, SKYLIGHT, BOUNCE, hLow, hMid, hTop, hGlow, hCore, hDisc, hShade, hLit; uniform vec4 uAirK; uniform vec4 uMore; // uAirK: thick, wet, night, baked; uMore: cover, stars
float starry(vec3 d) { vec3 g = d * 190.0, i = floor(g); float r = fract(sin(dot(i, vec3(127.1, 311.7, 74.7))) * 43758.5453); return smoothstep(0.42, 0.0, length(fract(g) - 0.5)) * smoothstep(0.9945, 1.0, r) * smoothstep(0.02, 0.25, d.y); }`;
export function setMood(u: U, m: Mood) {
  const put = (k: string, v: ArrayLike<number>) => { (u[k] ??= { value: [] }).value = Array.from(v); };
  put('SUN', m.sun); put('SUNLIGHT', m.light); put('SKYLIGHT', m.sky); put('BOUNCE', m.bounce); put('hLow', m.low); put('hMid', m.mid); put('hTop', m.top); put('hGlow', m.glow); put('hCore', m.core); put('hDisc', m.disc); put('hShade', m.shade); put('hLit', m.lit);
  put('uAirK', [m.thick, m.wet, m.night, m.baked ? 1 : 0]); put('uMore', [m.cover, m.stars, 0, 0]);
}
