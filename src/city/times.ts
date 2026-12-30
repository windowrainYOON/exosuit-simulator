// Times of day. Each is a light of its own: where it comes from, its colour, the colour of its shadows, the sky, how much of
// the city is lit, and a grade (white balance, contrast, saturation) as a camera set for that hour would give.
export type Hour = 'day' | 'gold' | 'dusk' | 'night';
type RGB = readonly [number, number, number];
export interface Light {
  name: string;
  sun: RGB; // towards the light (unit): the sun, or the moon
  sunCol: RGB; skyCol: RGB; bounce: RGB; // linear: the light itself, the sky into the shadows, the light thrown back by streets and walls
  haze: number; // 1 / m
  lights: number; // 0..1: windows, street lamps, headlights
  lamp: RGB; // the street's own light on walls and ground
  gain: RGB; contrast: number; sat: number; // the grade; it and the colours of streets and trees were set beside photographs of Manhattan at each hour
  expose: number; // how long the camera's shutter is open
  disc: { col: RGB; size: number }; // the sun or moon in the sky; size 0 = none
  /** Bright sky: three's scattering model. Otherwise painted: straight up, the horizon away from the sun and towards it, clouds, stars. */
  sky: { gain: number; rayleigh: number; mie: number; clouds: number } | { top: RGB; mid: RGB; low: RGB; glow: RGB; cloud: RGB; clouds: number; stars: number };
  /** Light on the suit and the drones: colour of the sun, least and added strength; of the sky, of the ground, strengths; reflections. */
  suit: { sun: RGB; sunMin: number; sunAdd: number; sky: RGB; ground: RGB; hemiMin: number; hemiAdd: number; env: number };
}
const dir = (el: number, x: number, z: number): RGB => { const e = (el * Math.PI) / 180, l = Math.hypot(x, z); return [(x / l) * Math.cos(e), Math.sin(e), (z / l) * Math.cos(e)]; };

export const HOURS: Record<Hour, Light> = {
  // late morning, 5600 K: hard light from high up, blue shadows
  day: {
    name: '낮', sun: dir(47, 0.62, 0.78), sunCol: [2.35, 2.2, 1.95], skyCol: [0.46, 0.53, 0.66], bounce: [0.38, 0.36, 0.32], haze: 1 / 13000, lights: 0, lamp: [0, 0, 0],
    gain: [1.03, 1.0, 0.96], contrast: 1.03, sat: 0.95, expose: 1.04, disc: { col: [1.7, 1.6, 1.4], size: 0.62 }, sky: { gain: 0.3, rayleigh: 1.7, mie: 0.005, clouds: 0.42 },
    suit: { sun: [1, 0.95, 0.87], sunMin: 0.35, sunAdd: 2.75, sky: [0.68, 0.83, 1], ground: [0.4, 0.39, 0.36], hemiMin: 0.8, hemiAdd: 0.35, env: 0.9 },
  },
  // the last hour of sun, 3400 K
  gold: {
    name: '노을', sun: dir(14, -0.93, -0.37), sunCol: [3.5, 2.05, 0.98], skyCol: [0.52, 0.5, 0.57], bounce: [0.5, 0.38, 0.29], haze: 1 / 6800, lights: 0.12, lamp: [0, 0, 0],
    gain: [1.02, 1.0, 0.97], contrast: 1.05, sat: 1.02, expose: 1.2, disc: { col: [1.6, 1.25, 0.85], size: 1 }, sky: { gain: 0.6, rayleigh: 2.5, mie: 0.013, clouds: 0.42 },
    suit: { sun: [1, 0.76, 0.48], sunMin: 0.35, sunAdd: 2.75, sky: [0.7, 0.83, 1], ground: [0.42, 0.36, 0.3], hemiMin: 0.75, hemiAdd: 0.35, env: 0.9 },
  },
  // half an hour after sunset: no sun, all the light comes from a blue sky with an ember in the west
  dusk: {
    name: '해질녘', sun: dir(9, -0.93, -0.37), sunCol: [0.2, 0.1, 0.075], skyCol: [0.215, 0.27, 0.36], bounce: [0.13, 0.125, 0.125], haze: 1 / 6200, lights: 0.78, lamp: [0.18, 0.142, 0.1],
    gain: [1.01, 1.0, 0.99], contrast: 1.06, sat: 1.02, expose: 1.45, disc: { col: [0, 0, 0], size: 0 },
    sky: { top: [0.05, 0.15, 0.42], mid: [0.13, 0.27, 0.56], low: [0.27, 0.36, 0.52], glow: [1.0, 0.43, 0.17], cloud: [0.17, 0.2, 0.3], clouds: 0.4, stars: 0.12 },
    suit: { sun: [1, 0.55, 0.4], sunMin: 0.35, sunAdd: 0.35, sky: [0.42, 0.52, 0.85], ground: [0.42, 0.28, 0.17], hemiMin: 0.62, hemiAdd: 0, env: 0.85 },
  },
  // a clear night: a cold moon, the city lit from below and from its windows
  night: {
    name: '밤', sun: dir(38, 0.55, -0.83), sunCol: [0.085, 0.11, 0.165], skyCol: [0.03, 0.037, 0.062], bounce: [0.036, 0.034, 0.034], haze: 1 / 12000, lights: 1, lamp: [0.36, 0.305, 0.245],
    gain: [1.0, 1.0, 1.04], contrast: 1.07, sat: 1.02, expose: 1.45, disc: { col: [0.95, 1.0, 1.1], size: 0.34 },
    sky: { top: [0.0028, 0.0048, 0.0125], mid: [0.0065, 0.0085, 0.017], low: [0.021, 0.0195, 0.024], glow: [0.034, 0.026, 0.024], cloud: [0.017, 0.0155, 0.02], clouds: 0.35, stars: 0.6 },
    suit: { sun: [0.62, 0.78, 1], sunMin: 0.18, sunAdd: 0.85, sky: [0.3, 0.38, 0.62], ground: [0.6, 0.38, 0.2], hemiMin: 0.34, hemiAdd: 0, env: 0.95 },
  },
};
export const ORDER: Hour[] = ['day', 'gold', 'dusk', 'night'];
export const isHour = (v: unknown): v is Hour => typeof v === 'string' && Object.hasOwn(HOURS, v);
