// Three or more ways to do each manoeuvre: a clip (or its mirror image) plus a "look": where the limbs go for a moment, eased in
// and out over the clip. Which one comes is decided by the situation (speed, side) and otherwise drawn, never the same twice running.
import * as THREE from 'three';
import type { Pose } from './anims';

type V3 = [number, number, number];
type Limb = [V3, V3]; // upper, lower part: direction in the body frame (+x left, +y up, +z ahead)
/** L, R arms; l, r legs; b the whole trunk from the pelvis, c chest over the clip: pitch (+ forward), yaw (+ left), roll, rad; t: s in, held until, gone. k weight. palms: push with the hands. */
export type Look = { L?: Limb; R?: Limb; l?: Limb; r?: Limb; c?: V3; b?: V3; t: V3; k?: number; palms?: boolean };
/** How the firing arm comes to the target: straight up to it, from the hip, whipped across the body, held by the other hand, brought down from above. */
export type ArmWay = 'straight' | 'hip' | 'sweep' | 'two' | 'chop';
export type Way = { arm?: ArmWay; auto?: boolean; cam?: V3; clip?: string; look?: Look; mirror?: boolean; rate?: number; t0?: number; fast?: boolean }; // mirror: false = never (the clip's side matters); fast: only at speed
const flip = (l?: Limb): Limb | undefined => l && [[-l[0][0], l[0][1], l[0][2]], [-l[1][0], l[1][1], l[1][2]]];
/** Both sides alike. */
const both = (a: Limb) => ({ L: a, R: flip(a)! }), legs = (a: Limb) => ({ l: a, r: flip(a)! });
const T = (a: number, b: number, c: number): V3 => [a, b, c];

export const WAYS: Record<string, Way[]> = {
  // --- take-off from standing, and the kick upward in the air
  takeoff: [ // both palms push at the ground, always
    { look: { ...both([[0.34, -0.93, 0.05], [0.26, -0.96, 0.1]]), ...legs([[0.06, -1, 0.02], [0.05, -0.98, -0.16]]), c: [0.03, 0, 0], t: T(0.12, 1, 1.7), palms: true } }, // arms down, straight up
    { look: { ...both([[0.68, -0.72, 0.12], [0.5, -0.85, 0.12]]), r: [[-0.08, -0.5, 0.86], [-0.08, -0.95, -0.3]], c: [0.06, 0, 0], t: T(0.12, 0.9, 1.6), palms: true } }, // braced wide on the thrust, one knee drawn
    { look: { ...both([[0.4, -0.86, -0.4], [0.34, -0.9, -0.24]]), ...legs([[0.04, -0.99, -0.1], [0.03, -0.95, -0.28]]), c: [-0.16, 0, 0], t: T(0.12, 0.95, 1.7), palms: true } }, // chest first, palms behind the hips
  ],
  // on the move, or out of a run: the clip leads with the foot that is down
  runoff: [
    { mirror: false },
    { mirror: false, look: { ...both([[0.5, -0.7, -0.65], [0.4, -0.75, -0.5]]), c: [0.05, 0, 0], t: T(0.2, 0.6, 1.2) } },
    { mirror: false, look: { ...both([[0.3, -0.9, -0.35], [0.22, -0.95, -0.2]]), c: [-0.08, 0, 0], t: T(0.15, 0.65, 1.3), palms: true } },
  ],
  // --- hover into cruise (body frame: +y is the way it flies)
  cruise: [
    {},
    { look: { ...both([[0.3, -0.95, -0.12], [0.22, -0.97, -0.05]]), r: [[-0.05, -0.92, 0.35], [-0.05, -0.75, -0.65]], c: [-0.14, 0, 0], t: T(0.18, 0.8, 1.5), palms: true } }, // both palms straight back
    { look: { ...both([[0.95, 0.1, -0.2], [0.95, -0.15, -0.1]]), ...legs([[0.22, -1, -0.05], [0.18, -1, -0.15]]), c: [-0.12, 0, 0], t: T(0.18, 0.55, 1.15) } }, // spread wide, then swept in
  ],
  // --- slowing out of cruise into hover
  stop: [
    {},
    { look: { L: [[0.35, -0.25, 0.9], [0.15, 0.2, 1]], R: [[-0.7, -0.65, -0.3], [-0.6, -0.7, 0.2]], r: [[-0.1, -0.5, 0.87], [-0.08, -0.93, -0.35]], c: [-0.04, -0.22, 0], t: T(0.2, 0.65, 1.3), palms: true } }, // one palm ahead, opposite knee up
    { look: { ...both([[0.92, -0.2, -0.05], [0.85, -0.1, 0.45]]), ...legs([[0.2, -0.85, 0.45], [0.15, -0.85, -0.5]]), c: [-0.12, 0, 0], t: T(0.2, 0.6, 1.25) } }, // arms wide, into the air like a sail
  ],
  // --- emergency stop: held for as long as it brakes (main.ts)
  emergency: [
    { look: { ...both([[0.38, -0.4, 0.9], [0.2, 0.15, 1]]), t: T(0.16, 0.5, 1.1), palms: true } }, // both palms against it
    { look: { L: [[0.28, -0.1, 1], [0.05, 0.12, 1]], R: [[-0.95, -0.25, -0.1], [-0.75, 0.1, 0.55]], l: [[0.12, -0.35, 0.92], [0.08, -0.85, 0.2]], r: [[-0.16, -0.9, 0.35], [-0.12, -0.75, -0.65]], c: [0.05, -0.4, 0], t: T(0.16, 0.5, 1.15), palms: true } }, // side-on behind one palm
    { fast: true, look: { ...both([[0.55, -0.8, 0.2], [0.3, -0.55, 0.85]]), l: [[0.16, -0.05, 1], [0.12, -0.7, 0.62]], r: [[-0.2, 0.12, 1], [-0.12, -0.95, 0.1]], c: [0.22, 0, 0], t: T(0.14, 0.5, 1.2), palms: true } }, // folded up small, palms at the hips: only at speed
  ],
  // --- about to land by itself: braking hard, then dropping onto the feet
  approach: [
    { look: { ...both([[0.38, -0.5, 0.85], [0.2, 0.05, 1]]), l: [[0.1, -0.55, 0.85], [0.06, -0.95, 0.1]], r: [[-0.1, -0.8, 0.6], [-0.08, -0.95, -0.25]], t: T(0.12, 0.55, 0.95), palms: true } }, // palms
    { look: { ...both([[0.95, -0.1, -0.2], [0.9, -0.2, 0.25]]), l: [[0.14, -0.6, 0.8], [0.1, -0.95, 0]], r: [[-0.14, -0.9, 0.4], [-0.1, -0.8, -0.6]], c: [-0.12, 0, 0], t: T(0.12, 0.6, 1) } }, // the airbrake's way: arms and chest into the wind
    { look: { L: [[0.3, -0.3, 0.95], [0.1, 0.1, 1]], R: [[-0.8, -0.4, -0.4], [-0.7, -0.5, 0.1]], l: [[0.1, -0.9, 0.4], [0.08, -0.7, -0.7]], r: [[-0.12, -0.45, 0.9], [-0.08, -0.98, 0.15]], c: [0, -0.3, 0], t: T(0.12, 0.55, 0.95), palms: true } },
  ],
  // --- thrust back in a free fall
  relight: [
    {},
    { look: { L: [[0.3, 0.5, 0.8], [0, 0.6, 0.8]], R: [[-0.55, -0.8, -0.2], [-0.4, -0.9, 0]], l: [[0.08, -0.5, 0.85], [0.06, -0.8, -0.55]], c: [0.1, 0.25, 0], t: T(0.15, 0.5, 1.1) } },
    { look: { ...both([[0.6, -0.75, -0.3], [0.5, -0.85, -0.1]]), ...legs([[0.25, -0.95, 0.1], [0.2, -0.95, -0.2]]), c: [-0.22, 0, 0], t: T(0.12, 0.55, 1.2) } },
  ],
  // --- thrust off: how the fall begins
  cut: [
    {},
    { look: { L: [[0.75, 0.55, 0.2], [0.5, 0.85, 0.1]], R: [[-0.95, -0.1, 0.1], [-0.8, 0.5, 0.2]], l: [[0.15, -0.6, 0.8], [0.1, -0.6, -0.8]], c: [0.05, 0.25, 0.15], t: T(0.25, 0.5, 1.2) } }, // caught off balance
    { look: { ...both([[0.35, 0.3, 0.9], [0.1, 0.6, 0.8]]), ...legs([[0.14, -0.45, 0.9], [0.1, -0.6, -0.8]]), c: [0.25, 0, 0], t: T(0.25, 0.5, 1.2) } }, // curls up, then opens
  ],
  // --- jump
  jump: [
    {},
    { look: { ...both([[0.5, 0.1, 0.8], [0.25, 0.4, 0.9]]), ...legs([[0.12, -0.25, 0.97], [0.08, -0.75, -0.65]]), c: [0.1, 0, 0], t: T(0.2, 0.42, 0.7) } }, // knees up
    { fast: true, look: { L: [[0.35, -0.7, -0.75], [0.2, -0.9, 0]], R: [[-0.25, 0.1, 0.95], [-0.05, 0.6, 0.8]], l: [[0.08, -0.3, 0.95], [0.06, -0.85, 0.3]], r: [[-0.08, -0.55, -0.85], [-0.06, -0.5, -0.85]], t: T(0.18, 0.45, 0.72) } }, // a long stride: only on the run
  ],
  jumpLand: [
    {},
    { look: { ...both([[0.5, -0.7, -0.6], [0.35, -0.9, -0.1]]), c: [0.18, 0, 0], t: T(0.08, 0.2, 0.6), k: 0.8 } },
    { look: { L: [[0.75, -0.6, 0.2], [0.6, -0.5, 0.6]], R: [[-0.35, -0.9, 0.1], [-0.2, -0.75, 0.6]], c: [0.1, 0.15, 0], t: T(0.08, 0.22, 0.6), k: 0.8 } },
  ],
  // --- soft landing, feet first
  land: [
    {},
    { look: { L: [[0.8, -0.55, 0.15], [0.6, -0.55, 0.55]], R: [[-0.5, -0.8, 0.25], [-0.25, -0.7, 0.65]], l: [[0.1, -0.75, 0.65], [0.08, -0.97, -0.22]], r: [[-0.1, -0.95, 0.2], [-0.08, -0.75, -0.66]], c: [0.12, 0, 0], t: T(0.1, 0.25, 0.85) } }, // one foot ahead, a deep give
    { look: { ...both([[0.45, -0.75, -0.55], [0.35, -0.9, -0.15]]), ...legs([[0.2, -0.75, 0.62], [0.12, -0.9, -0.42]]), c: [0.24, 0, 0], t: T(0.1, 0.25, 0.85) } }, // sits into it, arms back
  ],
  // --- the superhero landing. The left knee is down, the left fist hits the ground beside it, the right knee stands up in front (or mirrored).
  hero: [
    { clip: 'Land_Hero', t0: 0.05, look: { R: [[-0.62, 0.3, -0.72], [-0.6, 0.55, -0.58]], t: T(0.1, 0.85, 1.35) } }, // the free arm thrown up behind
    { clip: 'Land_Hero', t0: 0.05, look: { R: [[-0.35, -0.72, 0.6], [0.35, -0.12, 0.93]], c: [-0.04, 0.1, 0], t: T(0.16, 0.95, 1.4) } }, // the free forearm on the standing knee
    { clip: 'Land_Hero', t0: 0.05, look: { R: [[-0.95, -0.12, -0.3], [-0.85, 0.05, 0.5]], c: [0.06, 0, 0], t: T(0.1, 0.8, 1.35) } }, // out to the side, low
  ],
  // --- a hard landing without the drop: down on both feet
  hard: [
    { clip: 'Jump_Land', rate: 0.8, look: { ...both([[0.75, -0.6, 0.3], [0.45, -0.6, 0.65]]), ...legs([[0.24, -0.35, 0.9], [0.12, -0.92, -0.38]]), c: [0.3, 0, 0], t: T(0.08, 0.4, 1.1) } },
    { clip: 'Jump_Land', rate: 0.8, look: { L: [[0.6, -0.75, -0.3], [0.5, -0.8, 0.1]], R: [[-0.4, -0.75, 0.5], [0, -0.75, 0.65]], l: [[0.18, -0.15, 0.98], [0.1, -0.97, -0.2]], r: [[-0.16, -0.75, 0.6], [-0.1, -0.35, -0.93]], c: [0.28, 0.2, 0], t: T(0.08, 0.4, 1.15) } },
    { clip: 'Jump_Land', rate: 0.8, look: { ...both([[0.5, -0.55, -0.7], [0.45, -0.65, -0.55]]), l: [[0.2, -0.3, 0.93], [0.1, -0.95, -0.28]], r: [[-0.2, -0.5, 0.85], [-0.12, -0.85, -0.5]], c: [0.38, 0, 0], t: T(0.08, 0.35, 1.05) } },
  ],
  // --- barrel roll: held while it turns (main.ts)
  roll: [
    {},
    { look: { ...both([[0.3, -0.75, 0.6], [-0.65, 0.35, 0.65]]), ...legs([[0.03, -1, 0], [0.02, -1, -0.08]]), t: T(0.15, 0.7, 1) } }, // arms folded on the chest
    { look: { L: [[0.2, 1, 0.1], [0.05, 1, 0.05]], R: [[-0.2, -1, 0], [-0.12, -1, 0.08]], t: T(0.18, 0.7, 1.05) } }, // corkscrew behind one fist
  ],
  // --- over the shoulders, before the superhero landing
  tumble: [
    {},
    { look: { ...both([[0.35, -0.5, 0.8], [-0.3, -0.75, 0.55]]), t: T(0.1, 0.4, 0.65) } }, // hugs the knees
    { look: { ...both([[0.95, 0.1, 0.1], [0.9, 0.2, 0.3]]), l: [[0.1, 0.1, 1], [0.06, -0.8, -0.6]], r: [[-0.1, -0.6, 0.8], [-0.06, -0.6, -0.8]], t: T(0.1, 0.4, 0.65) } }, // arms out, one leg after the other
  ],
  // === attacks. Written for the left side firing (mirrored for the right); R is the other arm. auto: only at a lock, not in the held aim
  // view; cam: the shoulder camera's place for it, m outward, up, back.
  palm: [
    { arm: 'straight', look: { R: [[-0.6, -0.72, -0.45], [-0.5, -0.7, 0.45]], l: [[0.12, -0.88, 0.46], [0.08, -0.99, -0.1]], r: [[-0.22, -0.9, -0.36], [-0.16, -0.85, -0.5]], c: [0.06, 0, 0], t: T(0.12, 9, 9.35) } }, // side-on behind the hand
    { arm: 'hip', auto: true, cam: [0.12, -0.22, 0.45], look: { R: [[-0.4, -0.3, 0.87], [0.6, 0.5, 0.6]], l: [[0.16, -0.42, 0.9], [0.08, -0.99, -0.12]], r: [[-0.24, -0.82, -0.52], [-0.14, -0.55, -0.82]], c: [0.26, 0, 0.08], t: T(0.12, 9, 9.35) } }, // low lunge, fired from the hip, the other arm for a shield
    { arm: 'sweep', cam: [0.1, 0.1, 0.35], look: { R: [[-0.95, -0.02, -0.35], [-0.88, 0.12, -0.45]], l: [[0.4, -0.88, 0.22], [0.26, -0.95, -0.2]], r: [[-0.4, -0.88, -0.12], [-0.28, -0.92, -0.28]], c: [-0.06, 0, 0], t: T(0.16, 9, 9.35) } }, // whipped out from the far shoulder, arms end wide apart
    { arm: 'two', cam: [-0.12, 0.12, 0.25], look: { R: [[0.02, -0.42, 0.9], [0.62, 0.12, 0.78]], ...legs([[0.24, -0.75, 0.6], [0.14, -0.9, -0.42]]), c: [0.14, 0, 0], t: T(0.12, 9, 9.35) } }, // square and low, the other hand under the wrist
  ],
  palmCruise: [
    { arm: 'straight', look: { R: [[-0.22, -1, 0], [-0.15, -1, 0.1]], t: T(0.12, 9, 9.35) } },
    { arm: 'sweep', cam: [0, 0.05, 0.2], look: { R: [[-0.95, -0.15, -0.05], [-0.9, -0.25, 0.1]], r: [[-0.1, -0.95, 0.25], [-0.05, -0.75, -0.65]], c: [0, 0, 0.12], t: T(0.12, 9, 9.35) } },
    { arm: 'two', cam: [-0.08, 0.05, 0.15], look: { R: [[-0.05, 0.75, 0.65], [0.5, 0.85, 0.1]], ...legs([[0.04, -1, 0], [0.03, -1, -0.08]]), c: [-0.08, 0, 0], t: T(0.12, 9, 9.35) } },
  ],
  rocket: [
    { arm: 'straight', look: { R: [[-0.65, -0.7, -0.35], [-0.5, -0.65, 0.5]], l: [[0.14, -0.86, 0.48], [0.1, -0.99, -0.08]], r: [[-0.24, -0.88, -0.4], [-0.16, -0.85, -0.5]], t: T(0.12, 9, 9.4) } },
    { arm: 'two', cam: [-0.1, 0.1, 0.25], look: { R: [[0.05, -0.38, 0.92], [0.7, 0.1, 0.7]], l: [[0.2, -0.55, 0.8], [0.1, -0.95, -0.28]], r: [[-0.28, -0.62, 0.7], [-0.16, -0.8, -0.58]], c: [0.2, 0, 0], t: T(0.12, 9, 9.4) } }, // dug in low, the forearm held in the other hand
    { arm: 'chop', cam: [0.08, 0.12, 0.45], look: { R: [[-0.85, -0.35, 0.4], [-0.7, -0.2, 0.7]], l: [[0.14, -0.48, 0.87], [0.08, -0.98, -0.15]], r: [[-0.2, -0.86, -0.46], [-0.12, -0.7, -0.7]], c: [0.08, 0, 0], t: T(0.14, 9, 9.4) } }, // raised overhead and brought down on the target
  ],
  rocketCruise: [
    { arm: 'straight', look: { R: [[-0.22, -1, 0], [-0.15, -1, 0.1]], t: T(0.12, 9, 9.35) } },
    { arm: 'two', cam: [-0.08, 0.05, 0.15], look: { R: [[-0.05, 0.75, 0.65], [0.5, 0.85, 0.1]], c: [-0.08, 0, 0], t: T(0.12, 9, 9.35) } },
    { arm: 'sweep', cam: [0, 0.05, 0.25], look: { R: [[-0.95, -0.15, -0.05], [-0.9, -0.25, 0.1]], r: [[-0.1, -0.95, 0.25], [-0.05, -0.75, -0.65]], c: [0, 0, 0.12], t: T(0.12, 9, 9.35) } },
  ],
  // The missile leaves from behind the shoulder: the body makes room for it.
  missile: [
    { look: { ...both([[0.42, -0.72, -0.62], [0.36, -0.8, -0.45]]), ...legs([[0.2, -0.72, 0.64], [0.12, -0.88, -0.46]]), c: [0.4, 0, 0], b: [0.5, 0, 0], t: T(0.1, 0.5, 1) } }, // ducks under it
    { look: { L: [[0.3, -0.85, 0.42], [-0.3, -0.5, 0.8]], R: [[-0.9, 0.32, -0.1], [-0.82, 0.55, 0.1]], l: [[0.32, -0.7, 0.62], [0.16, -0.92, -0.35]], r: [[-0.42, -0.88, -0.1], [-0.36, -0.92, -0.1]], c: [0.12, -0.3, -0.32], b: [0.12, -0.2, -0.38], t: T(0.1, 0.5, 1.05) } }, // drops that shoulder, the far arm thrown up
    { look: { ...both([[0.8, -0.55, 0.1], [0.7, -0.4, 0.55]]), r: [[-0.14, -0.9, -0.4], [-0.1, -0.65, -0.75]], l: [[0.12, -0.92, 0.38], [0.08, -0.99, -0.05]], c: [-0.28, 0.12, 0], b: [-0.36, 0, 0], t: T(0.1, 0.5, 1.05) } }, // rears back, chest open
  ],
  missileCruise: [
    { look: { ...both([[0.35, -0.95, -0.1], [0.25, -0.97, 0]]), c: [-0.3, 0, 0], t: T(0.1, 0.5, 0.95) } },
    { look: { L: [[0.3, -0.9, 0.35], [0.1, -0.85, 0.5]], R: [[-0.95, -0.05, -0.1], [-0.9, -0.1, 0.1]], c: [0, -0.35, 0], b: [0, -0.5, 0], t: T(0.1, 0.5, 0.95) } },
    { look: { ...both([[0.9, -0.3, -0.1], [0.85, -0.4, 0.05]]), ...legs([[0.18, -0.98, 0], [0.14, -0.98, -0.12]]), c: [0.2, 0, 0], t: T(0.1, 0.5, 0.95) } },
  ],
  chest: [
    { look: { ...legs([[0.22, -0.9, 0.36], [0.16, -0.94, -0.28]]), t: T(0.2, 9, 9.5) } },
    { cam: [0, 0, 0.25], look: { ...both([[0.96, 0.12, -0.22], [0.86, 0.36, -0.2]]), ...legs([[0.14, -0.98, 0.12], [0.1, -0.95, -0.3]]), c: [-0.24, 0, 0], t: T(0.25, 9, 9.5) } }, // arms thrown wide, the reactor pushed out
    { cam: [0.1, -0.12, 0.1], look: { ...both([[0.52, -0.62, -0.6], [0.12, -0.12, 0.98]]), ...legs([[0.44, -0.62, 0.64], [0.12, -0.97, -0.2]]), c: [0.2, 0, 0], t: T(0.22, 9, 9.5) } }, // horse stance, fists at the ribs, leaning into it
  ],
};

const last: Record<string, number> = {};
export type Pick = { kind: string; i: number; way: Way; mirror: boolean };
/** Draws a way for `kind`: not the last one again. fast: at speed; side: +1 left, -1 right wins over chance; rnd for tests. */
export function pick(kind: keyof typeof WAYS & string, o: { fast?: boolean; side?: number; aim?: boolean } = {}, rnd = Math.random): Pick {
  const W = WAYS[kind], can = W.map((_, i) => i).filter((i) => i !== last[kind] && (!W[i].fast || o.fast !== false) && !(o.aim && W[i].auto)), ok = can.length ? can : [0], i = ok[Math.min(ok.length - 1, Math.floor(rnd() * ok.length))];
  last[kind] = i;
  return { kind, i, way: W[i], mirror: W[i].mirror === false ? false : o.side ? o.side < 0 : rnd() < 0.5 };
}

const smooth = (x: number) => { const q = Math.min(Math.max(x, 0), 1); return q * q * (3 - 2 * q); };
/** Weight of a look t s after it began; hold keeps it from easing out. */
export const lookW = (l: Look, t: number, hold = false) => (l.k ?? 1) * smooth(t / l.t[0]) * (hold ? 1 : 1 - smooth((t - l.t[1]) / (l.t[2] - l.t[1])));
export const mirrored = (l: Look): Look => ({ ...l, L: flip(l.R), R: flip(l.L), l: flip(l.r), r: flip(l.l), c: l.c && [l.c[0], -l.c[1], -l.c[2]], b: l.b && [l.b[0], -l.b[1], -l.b[2]] });
const a = new THREE.Vector3(), e = new THREE.Euler(), q = new THREE.Quaternion();
export const toward = (d: THREE.Vector3, v: V3, w: number) => d.lerp(a.set(...v).normalize(), w).normalize();
/** Legs and chest of a look over the clip pose (the arms are laid on in main.ts, after everything else that moves them). */
export function lay(p: Pose, l: Look, w: number) {
  if (w <= 0.001) return;
  [l.l, l.r].forEach((g, i) => { if (g) toward(p.th[i], g[0], w), toward(p.sn[i], g[1], w); });
  if (l.b) p.hips.premultiply(q.setFromEuler(e.set(l.b[0] * w, l.b[1] * w, l.b[2] * w)));
  if (l.c) p.chest.multiply(q.setFromEuler(e.set(l.c[0] * w, l.c[1] * w, l.c[2] * w)));
}

/** The firing arm's way to the target. tD: to the target; k 0..1: progress of the aim; o: +1 left arm. Changes dir (upper arm) and fore. */
export function armWay(arm: ArmWay | undefined, o: number, tD: THREE.Vector3, k: number, dir: THREE.Vector3, fore: THREE.Vector3) {
  const from = (u: V3, f: V3, e: number) => { dir.lerp(a.set(o * u[0], u[1], u[2]).normalize(), 1 - e).normalize(); fore.lerp(a.set(o * f[0], f[1], f[2]).normalize(), 1 - e).normalize(); };
  if (arm === 'hip') { const h = a.set(o * 0.34, -0.86, -0.38).normalize(), w = smooth((h.dot(tD) + 0.75) / 0.3); dir.lerp(h, w).normalize(); fore.lerp(a.copy(tD).add(e3.set(-o * 0.05, 0.04, 0)), w).normalize(); }
  else if (arm === 'two') dir.add(a.set(-o * 0.3, -0.1, 0)).normalize();
  else if (arm === 'sweep') from([-0.62, -0.05, 0.78], [-0.9, 0.35, 0.25], smooth((k - 0.4) / 0.42));
  else if (arm === 'chop') from([0.2, 0.97, -0.05], [0.05, 0.75, -0.65], smooth((k - 0.45) / 0.35));
}
const e3 = new THREE.Vector3();
