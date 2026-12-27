// Render, camera, HUD, feel (audio/haptics) and test tools. Physics lives in physics.ts.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRig, loadSuit, RIG } from './suitModel';
import { addClip, emptyPose, finish, loadAnims, type Anims } from './anims';
import { Airbrake, BRAKE_CAM } from './airbrake';
import { CAM_WALL, CameraWalls, type Solid } from './camwall';
import { FEEL, ThrustFeel } from './feel';
import { ThrustAudio } from './thrustAudio';
import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { cfg, DT } from './config';
import { fireStick, gamepad, missileHeld, padDpad, padPressed, readInput, recenterTouch, setupTouch, source } from './input';
import { armThrottle, type Input, Suit, WATER_FLOOR, ZERO_INPUT } from './physics';
import { type Kind, stage } from './missions';
import { Training } from './onboarding';
import { Effects, Nozzle, vapourStrength } from '../effect';
import { createCity, softToneMapping, type CityInput } from './city/city';
import { nextStep, slower, OLD, PHONE, remembered, SlowWatch, STEPS } from './city/auto';
import { readCity } from './city/data';
import { Drones, FILMS, World } from './drones';
import { easeDir, SHOTCAM, ShotCam } from './shotcam';
import './style.css';

const mobile = matchMedia('(pointer: coarse)').matches;

// Look of the Manhattan map: 'low' / 'high' = the city (src/city/), 'old' = plain grey boxes. From ?gfx=, the tuning panel, or
// 'auto': by device, then a step down (STEPS) whenever frames stay slow. The step is remembered for three days.
const params = new URLSearchParams(location.search);
const mapName = params.get('map') === 'blocks' ? 'blocks' : 'manhattan';
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const gfxAsked = params.get('gfx') ?? store.get('gfx') ?? 'auto', gfxAuto = mapName === 'manhattan' && !['low', 'high', 'old'].includes(gfxAsked);
let gfxStep = mapName === 'blocks' || gfxAsked === 'old' ? OLD : gfxAsked === 'low' ? PHONE : gfxAsked === 'high' ? 0 : remembered(store.get('gfxStep2'), Date.now()) ?? (mobile ? PHONE : 0);
// If the browser itself died within seconds of the last two starts (out of memory on a small phone), start a step lower.
if (gfxAuto && STEPS[gfxStep].look !== 'old') {
  const died = +(store.get('gfxBoot') || 0); // starts in a row that ended within seconds; one alone can be a quick reload or a closed app
  if (died >= 2) { gfxStep = nextStep(gfxStep, devicePixelRatio); store.set('gfxStep2', `${gfxStep}:${Date.now()}`); }
  store.set('gfxBoot', String(died >= 2 ? 1 : died + 1));
  addEventListener('pagehide', () => store.set('gfxBoot', ''));
  addEventListener('visibilitychange', () => { if (document.hidden) store.set('gfxBoot', ''); });
}
/** The old look, chosen or fallen back to. */
let old = STEPS[gfxStep].look === 'old';
const pixels = () => Math.min(devicePixelRatio, mapName === 'blocks' || gfxAsked === 'old' ? 2 : STEPS[gfxStep].px);

// --- Scene ---
// Log depth: with a 0.1 m near plane the plain depth buffer could not separate the map from the base ground 0.3 m below
// (or overlapping building boxes) past ~700 m, so they flickered.
const renderer = new THREE.WebGLRenderer({ antialias: !mobile, logarithmicDepthBuffer: true });
renderer.setPixelRatio(pixels());
if (!old) softToneMapping(renderer); // rolls off the sun and its glints, leaves other colors as they are
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
/** Color of the far air: fog, and what smoke, spray and dust fade into. */
const sky = new THREE.Color(0x9fb4c8);
scene.background = sky;
scene.fog = new THREE.Fog(sky, 200, 1800);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 6000); // far: sniper locks out to 5 km
const hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 2.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(100, 200, 50);
scene.add(sun);
// Studio reflections for the suit's metal (Lambert world materials ignore it).
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(camera); // camera children (speed streaks) render
// Effect pack (effect/): thrust nozzles, beams, vapour trails, landing dust, explosions; fx.update runs just before render.
const fx = new Effects(scene, { quality: mobile ? 'low' : 'high', seed: 1 });

// World: 4 km ground, grid, instanced box buildings (collide: roofs are floors, walls scrape or crash).
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x5d6b55 }));
ground.rotation.x = -Math.PI / 2;
const gridLines = new THREE.GridHelper(4000, 200, 0x333333, 0x4a5545);
scene.add(ground, gridLines);
type Building = { x: number; z: number; hx: number; hz: number; h: number };
const buildings: Building[] = [];
// Map: Manhattan (OpenStreetMap buildings as boxes, roads / parks / water on the ground texture; scripts/osm2bin.py, osm2ground.py),
// or ?map=blocks (procedural). M toggles.
/** Road graph for ground targets (Manhattan only): node x / z, neighbours. */
const road = { x: [] as number[], z: [] as number[], adj: [] as number[][] };
let waterAt = (_x: number, _z: number) => false;
let city: Awaited<ReturnType<typeof createCity>> | null = null, buildCity = async () => {}, oldLook = () => {};
if (mapName === 'manhattan') {
  const load = async (f: string) => { const r = await fetch(import.meta.env.BASE_URL + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  // The city's boxes, fitted to the outlines that are drawn (src/city/data.ts); without them the old map.
  let tiles = new Int16Array(0);
  if (!old) try {
    const [b, t] = await Promise.all([load('city/nyc.bin').then((r) => r.arrayBuffer()), load('city/tiles.json').then((r) => r.json() as Promise<number[][]>)]);
    for (const q of readCity(b)) buildings.push(q);
    tiles = Int16Array.from(t.flat());
  } catch (e) { console.error('city data:', e); old = true; buildings.length = 0; }
  if (old) {
    // Int16 LE, 5 per building in 0.5 m: centre x / z, half sizes x / z, height. Frame turned to the street grid, origin Sheep Meadow.
    const d = new Int16Array(await (await load('maps/manhattan.bin')).arrayBuffer());
    for (let i = 0; i < d.length; i += 5) buildings.push({ x: d[i] / 2, z: d[i + 1] / 2, hx: d[i + 2] / 2, hz: d[i + 3] / 2, h: d[i + 4] / 2 });
  }
  ground.visible = false;
  gridLines.visible = false;
  // Ground texture: x -5..5 km, z -15..11 km; image top row = -z (uptown).
  const tex = await new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}maps/manhattan-ground.png`);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  // Water mask from the same image (water is the blue (52, 84, 110); ~10 m cells): the suit skims over it.
  const MW = 1024, MH = 2048, cv = document.createElement('canvas');
  cv.width = MW; cv.height = MH;
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(tex.image as CanvasImageSource, 0, 0, MW, MH);
  const px = g.getImageData(0, 0, MW, MH).data, mask = new Uint8Array(MW * MH);
  for (let k = 0; k < mask.length; k++) mask[k] = px[k * 4 + 2] - px[k * 4] > 30 ? 2 : px[k * 4 + 1] - px[k * 4] > 15 && px[k * 4 + 1] - px[k * 4 + 2] > 20 ? 1 : 0; // 2 water, 1 park
  waterAt = (x, z) => {
    const c = Math.floor(((x + 5000) / 10000) * MW), r = Math.floor(((z + 15000) / 26000) * MH);
    return c >= 0 && c < MW && r >= 0 && r < MH && mask[r * MW + c] === 2;
  };
  // Road graph: Uint32 node count, Int16 x / z per node (0.5 m), Uint32 node pairs per edge.
  const rb = await (await fetch(`${import.meta.env.BASE_URL}maps/manhattan-roads.bin`)).arrayBuffer();
  const n = new Uint32Array(rb, 0, 1)[0], nd = new Int16Array(rb, 4, n * 2), ed = new Uint32Array(rb, 4 + n * 4);
  for (let i = 0; i < n; i++) { road.x.push(nd[i * 2] / 2); road.z.push(nd[i * 2 + 1] / 2); road.adj.push([]); }
  for (let i = 0; i < ed.length; i += 2) { road.adj[ed[i]].push(ed[i + 1]); road.adj[ed[i + 1]].push(ed[i]); }
  const plain = { near: 200, far: 1800, env: scene.environment };
  oldLook = () => {
    old = true;
    ground.visible = true; ground.scale.setScalar(8); // 32 km of plain land past the texture
    ground.position.y = -0.3;
    ground.renderOrder = -1; // drawn first without depth, so the map always covers it
    (ground.material as THREE.MeshLambertMaterial).depthWrite = false;
    (ground.material as THREE.MeshLambertMaterial).color.set(0x6c7068);
    tex.colorSpace = THREE.SRGBColorSpace; tex.needsUpdate = true;
    const land = new THREE.Mesh(new THREE.PlaneGeometry(10000, 26000), new THREE.MeshLambertMaterial({ map: tex }));
    land.rotation.x = -Math.PI / 2;
    land.position.set(0, 0, -2000);
    scene.add(land);
    plainBoxes();
    renderer.toneMapping = THREE.NoToneMapping;
    sky.set(0x9fb4c8); scene.background = sky; (scene.fog as THREE.Fog).near = plain.near; (scene.fog as THREE.Fog).far = plain.far;
    scene.environment = plain.env; scene.environmentIntensity = 1;
    sun.position.set(100, 200, 50); sun.color.set(0xffffff); sun.intensity = 1.5; hemi.color.set(0xffffff); hemi.groundColor.set(0x445544); hemi.intensity = 2.5;
  };
  const input: CityInput = { buildings, tiles, nodeX: Float32Array.from(road.x), nodeZ: Float32Array.from(road.z), edges: ed.slice(), image: tex, rect: [-5000, -15000, 10000, 26000], mask, mw: MW, mh: MH };
  buildCity = async () => { // (again after a lost graphics context, or for another level)
    const { look } = STEPS[gfxStep], c = await createCity(renderer, scene, input, look === 'high' ? 'high' : 'low');
    city?.dispose(); city = c;
    if (look === 'lite') c.lite();
    // The light on the suit and everything else that is not the city.
    scene.background = c.background; sky.copy(c.horizon);
    (scene.fog as THREE.Fog).near = 700; (scene.fog as THREE.Fog).far = 6500;
    scene.environment = c.environment; scene.environmentIntensity = 0.9;
    sun.position.copy(c.sunDir).multiplyScalar(200); sun.color.setRGB(1, 0.78, 0.52);
    hemi.color.setRGB(0.72, 0.84, 1); hemi.groundColor.setRGB(0.42, 0.36, 0.3);
  };
  if (!old) try { await buildCity(); } catch (e) { console.error('city:', e); old = true; }
  const credit = document.createElement('div');
  credit.innerHTML = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' + (old ? '' : ' · <a href="https://opendata.cityofnewyork.us" target="_blank" rel="noopener">NYC Open Data</a>');
  credit.className = 'credit';
  credit.style.cssText = 'position:fixed;left:6px;bottom:4px;font:10px sans-serif;color:#fff;opacity:.7;text-shadow:0 0 3px #000;z-index:5';
  document.body.append(credit);
} else {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0, n = mobile ? 300 : 600; i < n; i++) {
    // Clusters around a few centers so there is something to fly past.
    const c = i % 12, a = c * 0.52, r = 300 + (c % 3) * 400;
    const x = Math.cos(a) * r + (rnd() - 0.5) * 300, z = Math.sin(a) * r + (rnd() - 0.5) * 300;
    const w = 10 + rnd() * 25, h = 15 + rnd() ** 2 * 150;
    if (Math.hypot(x, z) >= 60) buildings.push({ x, z, hx: w / 2, hz: w / 2, h }); // keep the start clear
  }
}
// Spatial grid (100 m cells; a building is listed in every cell it covers) for collision, line of sight and hostiles.
const CELL = 100, grid = new Map<number, Building[]>();
const cellKey = (i: number, j: number) => i * 65536 + j;
for (const b of buildings)
  for (let i = Math.floor((b.x - b.hx) / CELL); i <= Math.floor((b.x + b.hx) / CELL); i++)
    for (let j = Math.floor((b.z - b.hz) / CELL); j <= Math.floor((b.z + b.hz) / CELL); j++) {
      const k = cellKey(i, j), list = grid.get(k);
      if (list) list.push(b); else grid.set(k, [b]);
    }
// Solids for the chase camera (camwall.ts): the drawn outlines where the city has them, else these boxes. Gathered again
// every few metres, kept in between.
const camWalls = new CameraWalls(), boxSolid = new Map<Building, Solid>(), camAt = new THREE.Vector3(1e9, 0, 0);
let camSlots = 0; // walls are gathered again when a tile comes or goes
function gatherWalls(p: THREE.Vector3, dt: number) {
  camSlots -= dt;
  if (camSlots > 0 && camAt.distanceToSquared(p) < 9) return;
  camSlots = 0.25; camAt.copy(p);
  const r = CAM_WALL.reach, out = camWalls.solids; out.length = 0;
  city?.walls(p.x, p.z, r, out);
  for (let i = Math.floor((p.x - r) / CELL); i <= Math.floor((p.x + r) / CELL); i++)
    for (let j = Math.floor((p.z - r) / CELL); j <= Math.floor((p.z + r) / CELL); j++) for (const b of grid.get(cellKey(i, j)) ?? []) {
      if (Math.abs(b.x - p.x) > b.hx + r || Math.abs(b.z - p.z) > b.hz + r) continue;
      const slot = (b as { facts?: { tile?: number } }).facts?.tile;
      if (city && slot !== undefined && city.drawn(slot)) continue;
      let s = boxSolid.get(b); if (!s) boxSolid.set(b, (s = { x0: b.x - b.hx, x1: b.x + b.hx, z0: b.z - b.hz, z1: b.z + b.hz, y0: -1, y1: b.h + (city ? 1.4 : 0.3), rings: null }));
      if (!out.includes(s)) out.push(s);
    }
}
/** Buildings in the cells within r of (x, z). */
function nearBuildings(x: number, z: number, r: number): Building[] {
  const out = new Set<Building>();
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) grid.get(cellKey(i, j))?.forEach((b) => out.add(b));
  return [...out];
}
const tileMeshes: { m: THREE.InstancedMesh; x: number; z: number }[] = []; // tiles past the fog are hidden each frame
function plainBoxes() {
  // One instanced mesh per 1 km tile, so tiles off screen or past the far plane are culled.
  const tiles = new Map<number, Building[]>();
  for (const b of buildings) {
    const k = cellKey(Math.floor(b.x / 1000), Math.floor(b.z / 1000));
    const t = tiles.get(k);
    if (t) t.push(b); else tiles.set(k, [b]);
  }
  const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshLambertMaterial({ color: 0x8a8f96 });
  const mtx = new THREE.Matrix4(), col = new THREE.Color();
  for (const t of tiles.values()) {
    const box = new THREE.InstancedMesh(geo, mat, t.length);
    t.forEach((b, i) => {
      // A few cm of jitter per building so overlapping boxes have no coplanar faces to z-fight (render only).
      const j = (((b.x * 12.9898 + b.z * 78.233) % 1) + 1) % 1;
      box.setMatrixAt(i, mtx.makeScale(b.hx * 2 - j * 0.2, b.h + j * 0.5, b.hz * 2 - (1 - j) * 0.2).setPosition(b.x, (b.h + j * 0.5) / 2, b.z));
      box.setColorAt(i, col.setHSL(0.6, 0.05, 0.4 + (((b.x * 7.3 + b.z * 3.1) % 1) + 1) % 1 * 0.3));
    });
    box.computeBoundingSphere();
    scene.add(box);
    tileMeshes.push({ m: box, x: (Math.floor(t[0].x / 1000) + 0.5) * 1000, z: (Math.floor(t[0].z / 1000) + 0.5) * 1000 });
  }
}

if (mapName === 'blocks') plainBoxes(); else if (old) oldLook();

// Suit: skinned low-poly humanoid on a bone rig (src/suitModel.ts), origin at the CoM (shoulders), feet at -comHeight.
// The pose code below drives the bones (shoulder pivots, elbows, hips, knees, head) exactly as it drove the old groups.
const glow = new THREE.MeshBasicMaterial({ color: 0x40e0ff });
const rocketMat = new THREE.MeshLambertMaterial({ color: 0xd8d8d8 }), rocketTip = new THREE.MeshBasicMaterial({ color: 0xff5533 });
const suitObj = new THREE.Group();
const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
};
const rig = buildRig();
suitObj.add(rig.root);
const animsP = loadAnims();
loadSuit(rig, animsP);
const head = rig.head;
// Thrust: one nozzle (effect pack) per hand and foot; the flame leaves the bone's -Y from y below it. set(length m).
const nozzles: Nozzle[] = [];
const flame = (parent: THREE.Object3D, y: number, r: number) => {
  const n = fx.nozzle(parent, { radius: r });
  n.group.position.y = y;
  nozzles.push(n);
  return n;
};
// Jointed limbs: shoulder -> elbow -> hand, hip -> knee -> foot. Poses are springs, so a released
// stick lets the arm swing back and settle instead of snapping; the forearm trails the upper arm.
const DOWN0 = new THREE.Vector3(0, -1, 0);
const arms = [0.3, -0.3].map((x, i) => { // left (+X), right (-X)
  const pivot = rig.pivots[i], elbow = rig.elbows[i]; // shoulder, elbow bones
  const f = flame(elbow, -RIG.forearm - 0.07, 0.05); // exhaust leaves the palm along the forearm
  // Weapon bay on the outer side of the forearm: the lid swings open on a hinge along the forearm and a rack of
  // three mini rockets slides out (sniper aim), then folds back in.
  const sg = Math.sign(x), bay = new THREE.Group();
  bay.position.copy(rig.covers[i].position).add(new THREE.Vector3(-sg * 0.015, 0, 0.012)); // under the forearm cover
  const lid = rig.covers[i], axis = rig.hingeAxes[i]; // the model's forearm cover is the bay lid
  const rack = new THREE.Group();
  rack.add(part(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 8), rocketMat, 0, 0)); // one rocket per shot
  rack.add(part(new THREE.ConeGeometry(0.014, 0.04, 8), rocketTip, 0, -0.1).rotateX(Math.PI)); // nose toward the hand
  bay.add(rack);
  elbow.add(bay);
  return { pivot, elbow, f, dir: DOWN0.clone(), v: new THREE.Vector3(), fore: DOWN0.clone(), fv: new THREE.Vector3(), sg, lid, axis, rack, bayS: 0, fired: false };
});
const legs = [0, 1].map((i) => {
  const hip = rig.hips[i], knee = rig.knees[i];
  const f = flame(knee, -RIG.shin, 0.075); // feet thrust leaves the soles
  // q = [hip pitch, hip roll, knee bend] with spring velocities qv.
  return { hip, knee, f, q: [0, 0, 0], qv: [0, 0, 0] };
});
let footIk = 0, footPar = 0;
// Motion clips (src/anims.ts): every state has its clip, picked by mode, sticks and events (see the clip pose block).
let anims: Anims | null = null;
animsP.then((a) => (anims = a));
let vertS = 0; // hover straight up / down: share of the arms-down pose
let locoPh = 0, animT = 0, animW = 0, gSpd = 0, shotW = 0, chestFireT = 0;
const CRUISE_LEGS_OUT = 0.025; // rad of hip roll away from the midline in cruise: the clip's soles are 2.3 cm apart, this makes ~6.5 cm (legs ~3 cm)
let shot: { name: string; t: number; mode: string; rate: number } | null = null; // one-shot clip after an event (landing, launch, jump, ...)
const startShot = (name: string, rate = 1, t0 = 0) => { shot = { name, t: t0, mode: suit.mode, rate }; };
// Weapon arm clips after a shot, per arm (0 = left): the fire, recoil and lower clips play in turn, the arm still on `at`.
const armSeq: ({ names: string[]; t: number; at: THREE.Vector3 } | null)[] = [null, null];
const armSfx = (side: number) => (side === 1 ? '_L' : '_R'), wpnPre = () => (suit.mode === 'cruise' ? 'Cruise_' : '');
// Hands (motion folder clips): a fist on the ground (standing, walking, running) and with the thrust off, the palm open
// toward the thrust in flight, open on the target for a hand beam. A change plays its transition clip; a settled state
// holds that clip's end frame. The clip hand is carried onto the real forearm (finger direction + palm normal).
type HandState = 'fist' | 'thrust' | 'beam';
const handS = [0, 1].map(() => ({ state: 'fist' as HandState, next: 'fist' as HandState, clip: '', t: 0 }));
const handCurl: (number | null)[] = [null, null], handThr = [false, false]; // handThr: this hand is thrusting (hysteresis)
let hand0: THREE.Matrix4[] | null = null; // per hand: transpose of the rest basis (finger dir, palm normal, cross) in hand-local
function handFrame(name: string, p: number, i: number) {
  const c = anims!.clips[name], n = c.frames.length, x = THREE.MathUtils.clamp(p, 0, 1) * (n - 1), k = Math.floor(x), f = x - k;
  const A = c.frames[k], B = c.frames[Math.min(k + 1, n - 1)], at = (j: number) => A[j] + (B[j] - A[j]) * f;
  const v = (j: number) => new THREE.Vector3(at(j), at(j + 1), at(j + 2)).normalize();
  return { fa: v(6 * i + 3), fd: v(38 + 6 * i), pn: v(41 + 6 * i), curl: at(34 + i) };
}
function handClip(from: HandState, to: HandState, sfx: string) {
  const cr = suit.mode === 'cruise' || suit.mode === 'fall';
  if (to === 'beam') return (from === 'fist' ? 'Fist_To_Palm_Aim' : 'Hand_Open_Beam') + sfx;
  if (from === 'beam') return 'Hand_Close_Beam' + sfx; // back to a fist (then on to the thrust hand if flying)
  return (to === 'thrust' ? (cr ? 'Cruise_Hand_Open_Thrust' : 'Hand_Open_Thrust') : cr ? 'Cruise_Hand_Close' : 'Hand_Close_Thrust') + sfx;
}
const takeoffBtn = document.querySelector<HTMLElement>('.takeoff')!, missileBtn = document.querySelector<HTMLElement>('.msl')!;
const ankleS = [0, 0], curlS = [0.4, 0.4]; // ankle angle and finger curl (0 open .. 1 fist) per side
const FWD = new THREE.Vector3(0, 0, 1), ARM_SPREAD = 0.14; // rad (~8°): flight arms ride wider
/** Two-bone leg IK in the hip's frame: d = sole target from the hip. Returns [hip pitch, hip roll, knee bend]
 * for hip.rotation (x, z) and knee.rotation.x (knee bends forward: shin back = +). */
function legIk(d: THREE.Vector3): [number, number, number] {
  const A = RIG.thigh, B = RIG.shin; // thigh, shin to sole
  const L = THREE.MathUtils.clamp(d.length(), 0.2, A + B - 1e-3);
  const roll = Math.asin(THREE.MathUtils.clamp(d.x / L, -0.5, 0.5));
  const dir = Math.atan2(-d.z, -d.y); // angle from straight down; + = back
  const alpha = Math.acos(THREE.MathUtils.clamp((A * A + L * L - B * B) / (2 * A * L), -1, 1));
  const knee = Math.PI - Math.acos(THREE.MathUtils.clamp((A * A + B * B - L * L) / (2 * A * B), -1, 1));
  return [dir - alpha, roll, knee];
}
/** Damped spring step (zeta 0.6: a little overshoot reads as natural settling). Substeps keep it stable. */
function spring(p: number, v: number, target: number, w: number, dt: number): [number, number] {
  v += (w * w * (target - p) - 2 * 0.6 * w * v) * dt;
  return [p + v * dt, v];
}
scene.add(suitObj);


// Debug vectors (V): exhaust J orange, reaction F blue, feet red, velocity green.
const arrow = (c: number) => new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1, c);
const dbg = { JL: arrow(0xff9933), JR: arrow(0xff9933), FL: arrow(0x3399ff), FR: arrow(0x3399ff), feet: arrow(0xff3333), vel: arrow(0x33ff66) };
const dbgGroup = new THREE.Group();
dbgGroup.add(...Object.values(dbg));
dbgGroup.visible = false;
scene.add(dbgGroup);

// --- State & tools ---
const suit = new Suit();
const calmMotion = matchMedia('(prefers-reduced-motion: reduce)').matches; // no extra camera moves when the system asks for calm
const thrustFeel = new ThrustFeel(); // weight of thrust (camera, flames, body, sound, rumble): FEEL in feel.ts
let brakeCam = 0; // camera share of the airbrake, eased
const shotCam = new ShotCam(); // camera motion of the attacks: SHOTCAM in shotcam.ts
const airbrake = new Airbrake(); // back flaps: visual only, driven by the real slowdown and the brake input

// Hostiles: unarmed cargo, taxi, film and ground drones (src/drones/; yellow points until their models are there). Every one on screen within CONTACT gets a green box (dashed
// while something hides it). Aiming at one in sight within LOCK_RANGE for 1 s (bright box) locks up to 4 near the aim point (red). LT / RT fire the left / right hand: one shot per press at the lock closest to the aim (repulsor under
// 300 m, homing missile beyond). A hit flashes, the hostile vanishes and respawns elsewhere 5 s later. Radar on the HUD.
const enemies: THREE.Vector3[] = [], respawnAt: number[] = [];
let eseed = 11;
const ernd = () => (eseed = (eseed * 16807) % 2147483647) / 2147483647;
// Inside a building footprint (plus margin m), below its roof + m.
const inBuilding = (x: number, z: number, y: number, m: number) => nearBuildings(x, z, m).some((b) => Math.abs(x - b.x) < b.hx + m && Math.abs(z - b.z) < b.hz + m && y < b.h + m);
const placeEnemy = (v: THREE.Vector3, near: boolean, cx = 0, cz = 0) => {
  do {
    const a = near ? (ernd() - 0.5) * 2 : ernd() * Math.PI * 2, r = near ? 150 + ernd() * 300 : 300 + ernd() * 4700;
    v.set(cx + Math.sin(a) * r, 15 + ernd() * 140, cz + Math.cos(a) * r);
  } while (inBuilding(v.x, v.z, v.y, 5));
  return v;
};
for (let i = 0; i < 18; i++) { enemies.push(placeEnemy(new THREE.Vector3(), i < 6)); respawnAt.push(0); } // 6 ahead of the start
// Ground targets (Manhattan): drive the road graph at ~40 km/h, node to node, turning at random at junctions.
const GROUND_N = road.x.length ? 6 : 0, GROUND_SPEED = 11, AIR_N = enemies.length;
const gFrom: number[] = [], gTo: number[] = [], gT: number[] = []; // per ground target: edge nodes, metres along it
const isGround = (i: number) => i >= AIR_N;
/** A random road node 200 m to 1.2-5 km from (cx, cz); the target heads to one of its neighbours. */
function placeGround(k: number, cx: number, cz: number) {
  let a = 0;
  const rmax = 1200 + ernd() * 3800;
  for (let t = 0; t < 400; t++) {
    a = Math.floor(ernd() * road.x.length);
    const d = Math.hypot(road.x[a] - cx, road.z[a] - cz);
    if (d > 200 && d < rmax && road.adj[a].length) break;
  }
  gFrom[k] = a; gTo[k] = road.adj[a][Math.floor(ernd() * road.adj[a].length)] ?? a; gT[k] = 0;
}
for (let k = 0; k < GROUND_N; k++) { placeGround(k, 0, 0); enemies.push(new THREE.Vector3(road.x[gFrom[k]], 1, road.z[gFrom[k]])); respawnAt.push(0); }
const drones = new Drones(scene, new World(grid, road), fx, AIR_N, GROUND_N), star = { pos: suit.pos, vel: suit.vel, eye: camera.position, look: 0, rise: 0 };
enemies.forEach((e, i) => (isGround(i) ? drones.road(i, gFrom[i - AIR_N], gTo[i - AIR_N], e) : drones.place(i, e, star)));
for (let k = 0; k < FILMS; k++) { enemies[AIR_N - 1 - k].set(0, -1000, 0); respawnAt[AIR_N - 1 - k] = performance.now() + 9000 + k * 22000; } // the film drones come one after another
const drawn = () => { // credit for the two library models
  let c = document.querySelector<HTMLElement>('.credit'); if (!c) { c = document.createElement('div'); c.className = 'credit'; c.style.cssText = 'position:fixed;left:6px;bottom:4px;font:10px sans-serif;color:#fff;opacity:.7;text-shadow:0 0 3px #000;z-index:5'; document.body.append(c); } else c.append(' · ');
  c.insertAdjacentHTML('beforeend', 'drones: <a href="https://github.com/amvlab/aircraft-models" target="_blank" rel="noopener">amvlab</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, modified');
};
drones.load(`${import.meta.env.BASE_URL}models/drones.bin.gz`, mobile || STEPS[gfxStep].look === 'low' ? 'low' : 'high').then(drawn).catch((e) => console.error('drones:', e));
/** Respawn hostile i near the suit. */
function respawnEnemy(i: number) {
  if (drill && i < DRILL_N && placeTarget(i)) return;
  if (isGround(i)) { const k = i - AIR_N; placeGround(k, suit.pos.x, suit.pos.z); drones.road(i, gFrom[k], gTo[k], enemies[i]); }
  else drones.place(i, placeEnemy(enemies[i], false, suit.pos.x, suit.pos.z), star);
}
// Practice targets of the flight training: the first DRILL_N hostiles stand near the aim, at the range of the attack to learn, in
// plain sight; the first ones still, later ones drifting. Out of sight or left behind, they come back in front. All others are
// away while one attack is taught; in the free practice ('hunt') they are back, the first few still easy.
const DRILL_N = 4, DRILL = { beam: [120, 190, 3], missile: [650, 950, 3], chest: [110, 130, 3], rocket: [800, 1200, 1], hunt: [130, 260, 4] } as const; // m from, to, how many
const EASY_HUNT = 8; // of the 15 in the free practice
let drill: Kind | 'hunt' | null = null, drillKills = 0, drillN = 0; // drillN: placed so far
const lostT = [0, 0, 0, 0], easy = enemies.map(() => 1); // s out of reach; 1 = flies its rounds, less = practice target: share of 28 m/s
/** Straight through the aim point, from the camera. */
const aimRay = () => { camera.updateMatrixWorld(); return new THREE.Vector3(0, 0.1, 0.5).unproject(camera).sub(camera.position).normalize(); };
function placeTarget(i: number) {
  if (!drill || i >= DRILL[drill][2] || (drill === 'hunt' && drillKills >= EASY_HUNT)) return false;
  const [d0, d1] = DRILL[drill], ray = aimRay(), e = enemies[i], n = drillN++, mate = drill === 'chest' ? enemies.findIndex((_, k) => k < 3 && k !== i && alive(k)) : -1;
  easy[i] = drill === 'hunt' ? 0.25 : drill === 'beam' && drillKills > 0 ? 0.1 : 0;
  const show = () => { // a rotor craft: they can hang still
    drones.place(i, e, star, drill === 'rocket' || (drill !== 'chest' && n % 3 === 1) ? 'lifter' : 'quad');
    const d = drones.list[i]; d.easy = easy[i]; d.face = Math.atan2(ray.x, ray.z) + (n % 2 ? 1 : -1) * Math.PI / 2; d.yaw = d.face + (easy[i] ? 0 : 0.6); // drifts across the view
    return true;
  };
  if (mate >= 0) { e.copy(enemies[mate]).add(new THREE.Vector3(-ray.z, 0, ray.x).setLength(i > mate ? 7.5 : -7.5)).setY(enemies[mate].y + (i % 2 ? 2 : -1.5)); return show(); } // the chest beam takes a group
  const el = THREE.MathUtils.clamp(Math.asin(ray.y), -0.12, 0.2), yaw = Math.atan2(ray.x, ray.z), side = n % 2 ? 1 : -1, step = drill === 'missile' ? 0.07 : drill === 'rocket' ? 0.022 : drill === 'hunt' ? 0.3 : 0.17;
  for (let t = 0; t < 40; t++) { // the first one right at the aim, the next ones beside it; further aside or higher while something is in the way
    const a = yaw + (n === 0 && t === 0 ? 0 : side * (t % 2 ? -1 : 1) * step * (0.6 + 0.5 * (n % 3) + t * 0.12)), d = d0 + (d1 - d0) * ernd();
    e.set(camera.position.x + Math.sin(a) * d, Math.max(10, camera.position.y + Math.tan(el) * d + (t > 12 ? (t - 12) * 6 : 0)), camera.position.z + Math.cos(a) * d);
    if (!inBuilding(e.x, e.z, e.y, 8) && clearLine(camera.position, e) && clearLine(suit.pos, e)) return show();
  }
  return show();
}
function setDrill(k: Kind | 'hunt' | null) {
  const was = drill, now = performance.now(); drill = k; drillKills = drillN = 0; lostT.fill(0);
  if (!k && !was) return;
  for (const q of [locked, detected, hidden]) q.clear();
  missiles.length = rockets.length = 0;
  enemies.forEach((e, i) => {
    easy[i] = 1;
    if (k && i < DRILL[k][2]) { e.set(0, -1000, 0); respawnAt[i] = now + 700 + i * 60; } // once the camera has settled
    else if (k && k !== 'hunt') { e.set(0, -1000, 0); respawnAt[i] = Infinity; }
    else if (drones.isFilm(i)) { if (!alive(i) || !k) { e.set(0, -1000, 0); respawnAt[i] = now + 3000 + (AIR_N - 1 - i) * (k ? 7000 : 20000); } }
    else if (!alive(i)) { respawnAt[i] = 0; respawnEnemy(i); }
  });
}
/** Lost targets come back in front: behind the view, out of range or hidden for 3 s. A press for the sniper shot brings its target to the zoomed view. */
function tendDrill(dt: number) {
  if (!drill || drill === 'hunt') return;
  const f = camera.getWorldDirection(new THREE.Vector3()), [d0, d1, n] = DRILL[drill], aim = aimRay();
  for (let i = 0; i < n; i++) {
    if (!alive(i)) { lostT[i] = 0; continue; }
    const to = enemies[i].clone().sub(camera.position), d = to.length(); to.divideScalar(d);
    const gone = to.dot(f) < 0.5 || d > d1 * 1.45 || d < d0 * 0.4 || !clearLine(camera.position, enemies[i]);
    lostT[i] = gone ? lostT[i] + dt : 0;
    const zoom = drill === 'rocket' && snipe && snipe.t > 0.6 && snipeLock === null && to.dot(aim) < Math.cos(0.07);
    if (lostT[i] > 3 || zoom) { lostT[i] = 0; drillN = zoom ? 1 : 0; locked.delete(i); detected.delete(i); placeTarget(i); }
  }
}
// Each kind moves in its own way (drones/fly.ts), at about 100 km/h in the air and 40 on the road; far from the suit they turn back
// toward it, past 5 km they reappear near it (so most stay around the player). Film drones come to the player by themselves, not while a lesson is flown.
function moveEnemies(dt: number) {
  tendDrill(dt);
  const f = camera.getWorldDirection(new THREE.Vector3()); star.pos = suit.pos; star.vel = suit.vel; star.look = Math.atan2(f.x, f.z); const ray = aimRay(); star.rise = ray.y / Math.max(0.2, Math.hypot(ray.x, ray.z));
  enemies.forEach((e, i) => {
    if (!alive(i)) return;
    if (drones.isFilm(i) && training.now && drill !== 'hunt') { e.set(0, -1000, 0); respawnAt[i] = performance.now() + 3000; return; }
    drones.step(i, e, star, dt, easy[i] < 1);
    const d = Math.hypot(e.x - suit.pos.x, e.z - suit.pos.z);
    if (d > (drones.isFilm(i) ? 900 : 5000) && (!drones.isFilm(i) || suit.vel.length() < 40)) respawnEnemy(i); // a film drone left behind catches up once he is slower
  });
}
const enemyGeo = new THREE.BufferGeometry().setFromPoints(enemies);
// Air hostiles yellow, ground targets orange.
enemyGeo.setAttribute('color', new THREE.Float32BufferAttribute(enemies.flatMap((_, i) => (isGround(i) ? [1, 0.45, 0.1] : [1, 0.87, 0.2])), 3));
// Geometries below are rewritten every frame, so their bounding spheres go stale: never frustum-cull them.
const points = (g: THREE.BufferGeometry, m: THREE.PointsMaterial) => Object.assign(new THREE.Points(g, m), { frustumCulled: false });
const enemyDots = points(enemyGeo, new THREE.PointsMaterial({ vertexColors: true, size: 7, sizeAttenuation: false, fog: false }));
scene.add(enemyDots); // until the models are there
const alive = (i: number) => respawnAt[i] === 0;
const LOCK_MIN = 0, LOCK_N = 4, LOCK_TIME = 1;
let aimDist: number[] = []; // px from the aim point per hostile, refreshed each frame (fire picks the closest)
const CONTACT = 4000, LOCK_RANGE = 3000; // m: radar contacts (green boxes, radar disc); lock-on, in every mode
const lockMax = () => (drill === 'rocket' ? 300 : LOCK_RANGE); // the sniper lesson needs a target that does not lock
const detected = new Map<number, number>(); // enemy -> seconds detected
const locked = new Set<number>();
// Missiles: homing, white points; flashes on hit.
const missiles: { p: THREE.Vector3; v: THREE.Vector3; t: number; age: number }[] = [];
// Fixed-size buffers + draw range (geometry that starts empty and is replaced each frame did not draw).
const pool = (n: number, color = false) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
  if (color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setDrawRange(0, 0);
  return g;
};
const fill = (g: THREE.BufferGeometry, ps: THREE.Vector3[], cs?: THREE.Color[], alpha?: number[]) => {
  const pa = g.getAttribute('position') as THREE.BufferAttribute, n = Math.min(ps.length, pa.count);
  for (let i = 0; i < n; i++) { pa.setXYZ(i, ps[i].x, ps[i].y, ps[i].z); if (cs) (g.getAttribute('color') as THREE.BufferAttribute).setXYZW(i, cs[i].r, cs[i].g, cs[i].b, alpha ? alpha[i] : 1); }
  pa.needsUpdate = true;
  if (cs) g.getAttribute('color').needsUpdate = true;
  g.setDrawRange(0, n);
};
const missileGeo = pool(64);
scene.add(points(missileGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 5, sizeAttenuation: false })));
const flashes: { m: THREE.Mesh; age: number; s?: number }[] = []; // s: size multiplier
// Smoke trail: puffs every ~1.5 m along each missile path, fading into the sky color over SMOKE_LIFE s.
const SMOKE_LIFE = 1.6, smoke: { p: THREE.Vector3; age: number }[] = [];
const smokeGeo = pool(6000, true);
const puff = (() => { // soft round sprite so near puffs are not big squares
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g = cv.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,0.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(cv);
})();
scene.add(points(smokeGeo, new THREE.PointsMaterial({ size: 1.4, map: puff, vertexColors: true, transparent: true, depthWrite: false })));
const smokeNew = new THREE.Color(0xe8e8e8);
// Puffs that fly, fall and fade into the sky color: spray / dust (world-size) and explosion debris (pixel-size).
type Puff = { p: THREE.Vector3; v: THREE.Vector3; age: number; life: number; c: THREE.Color };
const spray: Puff[] = [];
const sprayGeo = pool(3000, true);
scene.add(points(sprayGeo, new THREE.PointsMaterial({ size: 1.7, map: puff, vertexColors: true, transparent: true, depthWrite: false })));
const WHITE = new THREE.Color(0xffffff), DUST = new THREE.Color(old ? 0xcfc6b4 : 0x8f8674), FIRE = new THREE.Color(0xffa040);
function stepPuffs(list: Puff[], geo: THREE.BufferGeometry, dt: number) {
  for (let j = list.length - 1; j >= 0; j--) {
    const f = list[j];
    f.age += dt;
    if (f.age > f.life) { list.splice(j, 1); continue; }
    f.v.y -= 6 * dt; f.v.multiplyScalar(1 - 1.2 * dt);
    f.p.addScaledVector(f.v, dt);
    if (f.p.y < 0.2) { f.p.y = 0.2; f.v.y = 0; }
  }
  const max = (geo.getAttribute('position') as THREE.BufferAttribute).count;
  if (list.length > max) list.splice(0, list.length - max);
  fill(geo, list.map((f) => f.p), list.map((f) => f.c.clone().lerp(sky, old || f.c !== DUST ? f.age / f.life : 0)), old ? undefined : list.map((f) => (f.c === DUST ? 0.32 : 0.6) * (1 - f.age / f.life)));
}
// Hover downwash within 20 m: over water, rings spread out from under the suit at a steady beat; on land, dust blows out.
// A low, fast cruise pass over water throws a wake of spray out to both sides (a V behind the suit) and up.
const rings = Array.from({ length: 8 }, () => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0, depthWrite: false }));
  m.visible = false; scene.add(m);
  return { m, age: 0, k: 0 };
});
let ringT = 0;
function updateSpray(dt: number) {
  const alt = suit.pos.y - cfg.comHeight, hv = new THREE.Vector3(suit.vel.x, 0, suit.vel.z), hs = hv.length();
  const wash = suit.mode === 'hover' && alt < 20 ? 1 - alt / 20 : 0;
  ringT -= dt;
  if (suit.water && wash > 0 && ringT <= 0) { // a new ring every 0.25-0.45 s, stronger when lower
    ringT = 0.45 - 0.2 * wash;
    const r = rings.reduce((a, b) => (a.m.visible && (!b.m.visible || b.age > a.age) ? b : a));
    r.age = 0; r.k = wash; r.m.visible = true; r.m.position.set(suit.pos.x, 0.15, suit.pos.z);
  }
  for (const r of rings) {
    if (!r.m.visible) continue;
    r.age += dt;
    r.m.scale.setScalar(1 + r.age * (8 + 10 * r.k)); // out to ~30 m, past what the hover camera sees under the suit
    (r.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.4 + r.k) * (1 - r.age / 2.5);
    r.m.visible = r.age < 2.5;
  }
  if (!suit.water && wash > 0) { // dust
    for (let q = 0; q < wash * 200 * dt + Math.random(); q++) {
      const a = Math.random() * Math.PI * 2, r = 0.5 + wash * 1.5 + Math.random(), out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
      spray.push({ p: new THREE.Vector3(suit.pos.x + out.x * r, 0.2, suit.pos.z + out.z * r), v: out.multiplyScalar(5 + 12 * wash * Math.random()).setY(0.5 + 2.5 * wash * Math.random()), age: 0, life: 1.2, c: DUST });
    }
  }
  if (suit.water && suit.mode === 'cruise' && alt < 30 && hs > 25) { // wake
    const k = (1 - alt / 30) * Math.min(1, (hs - 25) / 40), f = hv.divideScalar(hs), side = new THREE.Vector3(f.z, 0, -f.x);
    for (let q = 0; q < k * 500 * dt + Math.random() * k; q++) {
      const sg = Math.random() < 0.5 ? 1 : -1, back = Math.random() * hs * dt;
      spray.push({ p: new THREE.Vector3(suit.pos.x, 0.2, suit.pos.z).addScaledVector(f, -back),
        v: side.clone().multiplyScalar(sg * (6 + 14 * k * Math.random())).addScaledVector(f, hs * (0.3 + 0.4 * Math.random())).setY(1 + 9 * k * Math.random()), age: 0, life: 1.2, c: WHITE }); // dragged along by the pass a moment
    }
  }
  stepPuffs(spray, sprayGeo, dt);
}
/** Rocket hit: the effect pack's explosion, plus a fog-free flash that still reads far away (sniper hits out to 5 km). */
function explode(at: THREE.Vector3) {
  const f = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffcc66, transparent: true, fog: false }));
  f.position.copy(at); scene.add(f); flashes.push({ m: f, age: 0, s: Math.max(3, at.distanceTo(camera.position) / 250) });
  fx.explode(at, { size: 8, floorY: 0 });
}
let simInput: Input = ZERO_INPUT, keyed = false;
addEventListener('keydown', () => (keyed = true), { once: true });
// Vapor cone: accelerating through 300-310 km/h, a pale shell wraps the shoulders, apex forward along the velocity.
const vapor = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 24, 1, true).rotateX(Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
scene.add(vapor);
let vaporS = 0, lastSpeed = 0;
// Speed streaks (camera space) and an edge wash (CSS) for the sense of speed.
const STREAKS = 90, streakP = Array.from({ length: STREAKS }, () => new THREE.Vector3(0, 0, 99));
const streakSpawn = (p: THREE.Vector3, vc: THREE.Vector3) => { // upstream of the camera, off the view center
  const a = Math.random() * Math.PI * 2, r = 1.2 + Math.random() * 5;
  p.set(Math.cos(a) * r, Math.sin(a) * r, -5 - Math.random() * 60).addScaledVector(vc, Math.random() * 0.1);
};
const streaks = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(STREAKS * 6), 3)),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
streaks.frustumCulled = false;
camera.add(streaks);
const speedFx = document.getElementById('speedfx')!;
// Sonic boom: as the vapor cone forms, a shock ring breaks off the suit and spreads out to 80 m in 1 s, fading.
const boom = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
boom.visible = false;
scene.add(boom);
let boomT = -1;
const BEAM_RANGE = 300; // m: closer locks get the hand repulsor (instant), farther ones a homing missile
const beams: { l: THREE.Line | THREE.Mesh; age: number; life?: number }[] = [];
// Chest reactor beam (hover only): both fire buttons held: the body turns to the target (CHEST_AIM s), charges 0.8 s, fires. Wide beam toward the lock closest to the aim (or straight
// ahead), destroys every hostile within CHEST_R m of it out to CHEST_LEN m, and kicks the suit back CHEST_RECOIL m/s.
const CHEST_AIM = 0.3, CHEST_T = CHEST_AIM + 0.8, CHEST_R = 6, CHEST_LEN = 600, CHEST_RECOIL = 6, CHEST = new THREE.Vector3(0, -0.2, 0.16);
const held: Record<number, boolean> = { 1: false, [-1]: false };
let chestT = 0, chestFired = false, chestPose = 0, chestAt: THREE.Vector3 | null = null;
// Beams (effect pack): one per hand (0 = left) and one for the chest reactor; each charges, fires, fades.
const palmBeams = [fx.beam({ radius: 0.035 }), fx.beam({ radius: 0.035 })], chestBeam = fx.beam({ radius: 0.075 });
const palmTo = [new THREE.Vector3(), new THREE.Vector3()], chestTo = new THREE.Vector3();
const palmPos = (k: number) => rig.hands[k].localToWorld(new THREE.Vector3(0, -0.09, 0)); // palm centre
const chestPos = () => CHEST.clone().applyQuaternion(suit.q).add(suit.pos);
function fireChest() {
  const from = CHEST.clone().applyQuaternion(suit.q).add(suit.pos);
  const dir = chestAt ? chestAt.clone().sub(from).normalize() : camera.getWorldDirection(new THREE.Vector3());
  const len = chestAt ? Math.max(chestAt.distanceTo(from) + 50, 150) : CHEST_LEN;
  enemies.forEach((e, i) => {
    if (!alive(i)) return;
    const t = e.clone().sub(from).dot(dir);
    if (t > 0 && t < len && e.clone().sub(from).addScaledVector(dir, -t).length() < CHEST_R + drones.hit(i)) kill(i, 'chest');
  });
  chestTo.copy(from).addScaledVector(dir, len);
  chestBeam.aim(from, chestTo); chestBeam.fire(0.45);
  suit.vel.addScaledVector(dir, -CHEST_RECOIL);
  leanV -= 6; // chest kicked back, the brace pushes it forward again
  shotCam.shoot('chest'); atkHold = 0.8; // the view stays on the beam while it burns
  navigator.vibrate?.([40, 30, 60]);
}
// Repulsor shot: the arm snaps up to point at the target (0.15 s), then charges CHARGE_T s (a glow grows in the palm), fires,
// holds a moment, then springs back.
// Recoil: each beam pushes the suit back RECOIL m/s and jolts the torso; in hover the suit then holds a braced
// stance (feet apart, torso forward) for STANCE_T s after the last shot, or until a stick moves.
const RECOIL = 2, STANCE_T = 2.5;
let stance = 0, brace = 0, lean = 0, leanV = 0, walkPh = 0, walkAmp = 0, runS = 0; // runS: 0 walk .. 1 run
const runDir = new THREE.Vector3(0, 0, 1), runAxis = new THREE.Vector3(1, 0, 0); // body-frame travel direction on a run; torso tilt axis
// The moment of a kill: time slows for a blink and the view leans towards the falling drone, then back. Real seconds; one per `gap`
// (a chest beam takes several at once). Not with reduced motion; the view does not lean in first person.
const KILL = { slow: 0.3, hold: 0.3, out: 0.25, look: 0.95, turn: 0.13, reach: 0.9, gap: 1.5 }; // time factor, s, s, s, rad at most, rad off the view, s
let killT = 99, killAt: THREE.Vector3 | null = null;
const killSlow = () => 1 - (1 - KILL.slow) * (1 - THREE.MathUtils.smoothstep(killT, KILL.hold, KILL.hold + KILL.out));
const AIM_T = 0.45, AIM_HOLD = 0.2, CHARGE_T = 0.3, aims: { side: 1 | -1; i: number; t: number; at: THREE.Vector3 }[] = [];
const shoulder = (side: number) => new THREE.Vector3(RIG.shoulder[0] * side, 0, 0).applyQuaternion(suit.q).add(suit.pos);
function kill(i: number, by: Kind) {
  const near = 1 - enemies[i].distanceTo(suit.pos) / 220; if (near > 0) shotCam.shoot('blast', Math.random() < 0.5 ? 1 : -1, near); // a hit close by is felt
  const at = enemies[i].clone();
  training.hit(by); if (drill) drillKills++;
  const wreck = drones.renderer ? drones.crash(i, suit.pos, by === 'missile' || by === 'rocket') : null;
  if (!calmMotion && killT > KILL.gap) { killT = 0; killAt = wreck?.pos ?? at; }
  if (!wreck) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffaa33, transparent: true }));
    f.position.copy(enemies[i]);
    scene.add(f); flashes.push({ m: f, age: 0 });
  }
  respawnAt[i] = performance.now() + (drill && i < DRILL[drill][2] ? 900 : drones.isFilm(i) ? (drill ? 4000 : 9000) + Math.random() * 6000 : 5000); easy[i] = 1; enemies[i].set(0, -1000, 0);
  locked.delete(i); detected.delete(i); hidden.delete(i);
}
/** One shot per click at the lock closest to the aim point that no missile is already chasing. side: +1 = left (LT), -1 = right (RT). */
function fire(side: 1 | -1) {
  const busy = new Set([...missiles.map((m) => m.t), ...aims.map((a) => a.i)]);
  const i = [...locked].filter((j) => alive(j) && !busy.has(j)).sort((a, b) => (aimDist[a] ?? 1e9) - (aimDist[b] ?? 1e9))[0];
  if (i === undefined) { if (!snipe && !aims.length && (!drill || drill === 'rocket' || drill === 'hunt')) snipe = { side, t: 0, adj: false }; return; } // nothing locked: sniper mode (not while another attack is taught)
  // Under BEAM_RANGE a press starts a repulsor charge (letting go early drops it); the missile button sends a missile there
  // instead. Beyond BEAM_RANGE FIRE sends a missile at once. The same in every mode.
  if (enemies[i].distanceTo(suit.pos) < BEAM_RANGE) aims.push({ side, i, t: 0, at: enemies[i].clone() });
  else launchMissile(i, side);
  navigator.vibrate?.(30);
}
/** The lock within beam range closest to the aim that no missile is chasing yet: what the missile button would hit. */
function nearLock(): number | undefined {
  if (snipe || (drill && drill !== 'missile' && drill !== 'hunt')) return undefined; // not while another attack is taught
  return [...locked].filter((j) => alive(j) && enemies[j].distanceTo(suit.pos) < BEAM_RANGE && !missiles.some((m) => m.t === j)).sort((a, b) => (aimDist[a] ?? 1e9) - (aimDist[b] ?? 1e9))[0];
}
let mslSide: 1 | -1 = -1;
/** Missile button: one missile per press at a near lock, the shoulders in turn. A hand already charging for that target stands down. */
function fireNearMissile() {
  const i = nearLock(); if (i === undefined) return;
  for (let j = aims.length - 1; j >= 0; j--) if (aims[j].i === i && aims[j].t < AIM_T) aims.splice(j, 1);
  launchMissile(i, mslSide); mslSide = mslSide === 1 ? -1 : 1; navigator.vibrate?.(30);
}
/** Hand repulsor shot from that hand to `to`: short cyan beam, recoil, torso jolt, braced stance; kills hostile i. */
function shootBeam(side: 1 | -1, to: THREE.Vector3, i?: number) {
  const from = shoulder(side).addScaledVector(to.clone().sub(shoulder(side)).normalize(), 0.65);
  const k = side === 1 ? 0 : 1;
  palmTo[k].copy(to); palmBeams[k].aim(palmPos(k), to, true); palmBeams[k].fire(0.25);
  suit.vel.addScaledVector(to.clone().sub(from).normalize(), -RECOIL); // pushed back along the beam
  atkAt.copy(to);
  armSeq[side === 1 ? 0 : 1] = { names: [wpnPre() + 'Palm_Fire' + armSfx(side), wpnPre() + 'Palm_Lower' + armSfx(side)], t: 0, at: to.clone() };
  startShot('Recoil_Control_' + (suit.mode === 'cruise' ? 'Cruise' : 'Hover') + armSfx(side)); // the body takes the kick
  if (i !== undefined) kill(i, 'beam');
  shotCam.shoot('palm', side);
  leanV -= 4; // torso jolts back, the brace pulls it forward again
  if (suit.mode === 'hover' || suit.mode === 'ground') stance = STANCE_T;
  navigator.vibrate?.(20);
}
// Sniper mode (weapon bay, no beam charge): a trigger pressed with nothing locked moves the view to a body cam over the
// aiming shoulder (the arm and its open bay low at the side of the frame) and slows time 4x while held. The aim held
// close to a hostile in sight within SNIPE_LOCK_RANGE locks it (`snipeLock`, double red box); letting go fires the one
// rocket in the bay (ROCKET_SPEED, chest-beam recoil). Nothing locked: the rocket folds back in.
// Fine aim: dragging the held FIRE button turns the aim (rate by throw); once used, it auto-fires after SNIPE_LONG s.
const SNIPE_FOV = 35, SNIPE_LONG = 15, SNIPE_RATE = 0.25; // rad/s at full throw
const SNIPE_LOCK_RANGE = 5000, ROCKET_SPEED = 5000; // m, m/s
let snipe: { side: 1 | -1; t: number; adj: boolean } | null = null, snipeS = 0, snipeYaw = 0, snipePitch = 0, snipeHold = 0, snipeSide = 1, snipeT = 0;
let snipeLock: number | null = null;
const rockets: { p: THREE.Vector3; t: number; age: number }[] = [];
/** World position of that forearm's weapon bay (side +1 = left arm). */
const bayPos = (side: 1 | -1) => arms[side === 1 ? 0 : 1].elbow.localToWorld(new THREE.Vector3(side * 0.06, -0.15, 0));
function fireRocket(side: 1 | -1, i: number) {
  const p = bayPos(side);
  rockets.push({ p, t: i, age: 0 });
  arms[side === 1 ? 0 : 1].fired = true; // the rocket left the bay
  armSeq[side === 1 ? 0 : 1] = { names: [wpnPre() + 'Forearm_Recoil' + armSfx(side), wpnPre() + 'Forearm_Lower' + armSfx(side)], t: 0, at: enemies[i].clone() };
  startShot('Recoil_Control_' + (suit.mode === 'cruise' ? 'Cruise' : 'Hover') + armSfx(side));
  suit.vel.addScaledVector(enemies[i].clone().sub(p).normalize(), -CHEST_RECOIL); // kicks like the chest beam
  leanV -= 6;
  shotCam.shoot('rocket', side); snipeHold = Math.min(1.1, 0.45 + enemies[i].distanceTo(p) / ROCKET_SPEED); // stays in the scope until the hit is seen
  navigator.vibrate?.([40, 30, 60]);
}
/** Missile off that shoulder (body +X is the left), kicked outward, then it turns in. */
function launchMissile(i: number, side: 1 | -1) {
  const p = new THREE.Vector3(0.35 * side, 0.1, 0.2).applyQuaternion(suit.q).add(suit.pos);
  const out = new THREE.Vector3(side, 0.5, 0).applyQuaternion(suit.q).multiplyScalar(6);
  missiles.push({ p, v: suit.vel.clone().add(out), t: i, age: 0 });
  shotCam.shoot('missile', side);
}
function updateMissiles(dt: number) {
  for (let j = missiles.length - 1; j >= 0; j--) {
    const m = missiles[j], e = enemies[m.t];
    m.age += dt;
    const to = e.clone().sub(m.p), d = to.length();
    if (alive(m.t) && d < 4) { // hit
      kill(m.t, 'missile');
      missiles.splice(j, 1); continue;
    }
    if (m.age > 16 || !alive(m.t)) { missiles.splice(j, 1); continue; }
    const speed = Math.min(40 + m.age * 200, 180 + 270 * THREE.MathUtils.clamp((d - 500) / 1500, 0, 1)); // boosts to 180 m/s; up to 450 while the target is far (3 km in about 11 s)
    m.v.lerp(to.multiplyScalar(speed / Math.max(d, 1e-3)), Math.min(1, dt * (m.age < 0.25 ? 1 : 6))); // steers in after launch
    const from = m.p.clone();
    m.p.addScaledVector(m.v, dt);
    const n = Math.min(20, Math.ceil(from.distanceTo(m.p) / 1.5));
    if (m.age > 0.15) for (let q = 1; q <= n; q++) smoke.push({ p: from.clone().lerp(m.p, q / n), age: (1 - q / n) * dt });
  }
  for (let j = rockets.length - 1; j >= 0; j--) { // straight to the lock at ROCKET_SPEED: smoke line and a bright streak
    const r = rockets[j];
    r.age += dt;
    if (!alive(r.t) || r.age > 3) { rockets.splice(j, 1); continue; }
    const from = r.p.clone(), to = enemies[r.t].clone().sub(r.p), d = to.length(), step = ROCKET_SPEED * dt;
    const hit = d <= step;
    if (hit) r.p.copy(enemies[r.t]); else r.p.addScaledVector(to, step / d);
    const len = from.distanceTo(r.p), n = Math.min(40, Math.ceil(len / 6));
    for (let q = 1; q <= n; q++) smoke.push({ p: from.clone().lerp(r.p, q / n), age: (1 - q / n) * dt });
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, r.p]), new THREE.LineBasicMaterial({ color: 0xffd9a0, transparent: true }));
    scene.add(l); beams.push({ l, age: 0, life: 0.12 });
    if (hit) { explode(r.p.clone()); kill(r.t, 'rocket'); rockets.splice(j, 1); }
  }
  for (let j = smoke.length - 1; j >= 0; j--) {
    const f = smoke[j]; f.age += dt; f.p.y += dt * 0.8; // drifts up a little
    if (f.age > SMOKE_LIFE) smoke.splice(j, 1);
  }
  fill(smokeGeo, smoke.map((f) => f.p), smoke.map((f) => smokeNew.clone().lerp(sky, f.age / SMOKE_LIFE)));
  fill(missileGeo, missiles.map((m) => m.p));
  for (let j = aims.length - 1; j >= 0; j--) {
    const a = aims[j], was = a.t;
    if (alive(a.i)) a.at.copy(enemies[a.i]); // the arm tracks the target live (after the hit it holds the last spot)
    // The charge needs its button held; both buttons held means a chest charge instead.
    const chestOk = suit.mode === 'hover' || suit.mode === 'ground';
    if (a.t < AIM_T && (!held[a.side] || (chestOk && held[1] && held[-1]))) {
      aims.splice(j, 1); continue;
    }
    a.t += dt;
    // Target ran (or the suit flew) out of beam range during the charge: a missile instead of a beam.
    if (was < AIM_T && a.t >= AIM_T && alive(a.i) && enemies[a.i].distanceTo(suit.pos) > BEAM_RANGE * 1.1) { launchMissile(a.i, a.side); aims.splice(j, 1); continue; }
    if (was < AIM_T && a.t >= AIM_T && alive(a.i)) { // fire from the pointing hand: short cyan beam, instant hit
      shootBeam(a.side, enemies[a.i].clone(), a.i);
    }
    if (a.t > AIM_T + AIM_HOLD) aims.splice(j, 1);
  }
  // Palm charge: grows over the last CHARGE_T s before the shot; a firing beam keeps leaving the palm.
  palmBeams.forEach((b, k) => {
    const a = aims.filter((x) => x.side === (k === 0 ? 1 : -1) && x.t < AIM_T).pop();
    if (a && alive(a.i)) { palmTo[k].copy(a.at); b.charge(THREE.MathUtils.clamp(1 - (AIM_T - a.t) / CHARGE_T, 0, 1)); } else b.charge(0);
    if (b.state !== 'idle') b.aim(palmPos(k), palmTo[k], true);
  });
  for (let j = beams.length - 1; j >= 0; j--) {
    const b = beams[j], life = b.life ?? 0.15; b.age += dt;
    (b.l.material as THREE.Material).opacity = 1 - b.age / life;
    if (b.age > life) { scene.remove(b.l); b.l.geometry.dispose(); beams.splice(j, 1); }
  }
  // Chest reactor: both buttons held CHEST_T s charges it (glow grows), then a wide beam fires once.
  if (held[1] && held[-1] && (suit.mode === 'hover' || suit.mode === 'ground')) {
    if (chestT === 0) { // aim first: pick the lock closest to the aim and turn the body to face it
      const i = [...locked].filter(alive).sort((a, b) => (aimDist[a] ?? 1e9) - (aimDist[b] ?? 1e9))[0];
      chestAt = i !== undefined ? enemies[i].clone() : null;
      if (chestAt) dragYaw = THREE.MathUtils.euclideanModulo(Math.atan2(chestAt.x - suit.pos.x, chestAt.z - suit.pos.z) - (suit.mode === 'ground' ? suit.look : suit.heading) + Math.PI, 2 * Math.PI) - Math.PI;
    }
    chestT += dt;
  } else chestT = 0, chestFired = false; // hover / ground only
  if (chestT >= CHEST_T && !chestFired) { chestFired = true; fireChest(); }
  // Chest charge over the last CHEST_T - CHEST_AIM s (toward the lock, else straight ahead); the beam follows the chest.
  chestBeam.charge(chestT > CHEST_AIM && !chestFired ? (chestT - CHEST_AIM) / (CHEST_T - CHEST_AIM) : 0);
  if (chestBeam.state === 'charge') chestTo.copy(chestAt ?? chestPos().addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 50));
  if (chestBeam.state !== 'idle') chestBeam.aim(chestPos(), chestTo);
  chestPose = chestT > 0 ? 1 : Math.max(0, chestPose - dt / 0.6); // braced pose through the charge, 0.6 s after
  for (let j = flashes.length - 1; j >= 0; j--) {
    const f = flashes[j]; f.age += dt;
    f.m.scale.setScalar((2 + f.age * 40) * (f.s ?? 1)); (f.m.material as THREE.MeshBasicMaterial).opacity = 1 - f.age / 0.4;
    if (f.age > 0.4) { scene.remove(f.m); f.m.geometry.dispose(); flashes.splice(j, 1); }
  }
  const now = performance.now();
  enemies.forEach((_, i) => { if (respawnAt[i] && now > respawnAt[i]) { if (drones.isFilm(i) && training.now && drill !== 'hunt') { respawnAt[i] = now + 3000; return; } respawnEnemy(i); respawnAt[i] = 0; } });
  moveEnemies(dt);
  enemyDots.visible = !drones.renderer;
  if (enemyDots.visible) enemyGeo.setFromPoints(enemies);
}
let ltWas = false, rtWas = false, msWas = false;
let paused = false, slow = false, fpv = false, acc = 0, landShake = 0, brakeFlash = 0;
let atkS = 0, atkHold = 0, atkSide = 1; // repulsor attack camera blend; cruise hold after the shot; firing hand
const atkAt = new THREE.Vector3(), atkDir = new THREE.Vector3(0, 0, 1), chestDir = new THREE.Vector3(0, 0, 1);
let killYaw = 0, killPitch = 0; const tmpQ = new THREE.Quaternion();
const BODY_FOV = 44; // body cam of the hand beam: narrow, so the hand is large in the picture
let atkV = 0, bodyCam = 0, atkSideS = 1, chestS = 0, atkChest = false; // eased shoulder, eased chest framing; the last attack was the chest beam
let hardPose = 0, softDip = 0, climbS = 0, vcS = 0, sideS = 0, camTilt = 0; // landing pose timers, smoothed wingman-camera blend
let gui: GUI | null = null;
const camOff = new THREE.Vector3(0, 3, -8), camVel = new THREE.Vector3(); // offset from the suit
let camYaw = 0; // hover camera direction, trails the body's facing
let dragS = 0; // smoothed 0..1 while dragging to turn: the camera steps aside so the aim point stays visible
let lastMode = suit.mode;
let man = 0, lead = 0, fovS = 60, lastHeading = 0; // smoothed camera drama state

function resetAll() {
  suit.reset();
  snipe = null;
  camOff.set(0, 3, -8);
  camVel.set(0, 0, 0);
  camYaw = 0;
  thrustFeel.reset();
  fx.trails.clear();
}
resetAll();

function toggleGui() {
  if (gui) { gui.destroy(); gui = null; return; }
  gui = new GUI({ title: 'Tuning (G)' });
  // Kept for the next visit; changing it loads the page again. Auto forgets the steps it had taken.
  if (mapName === 'manhattan') gui.add({ gfx: gfxAuto ? 'auto' : gfxAsked }, 'gfx', { [`자동 (지금 ${{ high: '높음', low: '낮음', lite: '최소', old: '이전 그래픽' }[old ? 'old' : STEPS[gfxStep].look]})`]: 'auto', 낮음: 'low', 높음: 'high', '이전 그래픽': 'old' }).name('그래픽 품질').onChange((v: string) => {
    store.set('gfx', v); store.set('gfxStep2', '');
    const u = new URL(location.href); u.searchParams.delete('gfx'); location.href = u.href;
  });
  gui.add({ go: () => { toggleGui(); training.show(true); } }, 'go').name('비행 훈련 목록');
  for (const k of Object.keys(cfg) as (keyof typeof cfg)[]) {
    const v = cfg[k];
    gui.add(cfg, k, 0, Math.max(1, v * 3));
  }
  gui.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify(cfg, null, 2)) }, 'copy').name('Copy JSON');
}

const actions: Record<string, () => void> = {
  KeyR: resetAll,
  KeyP: () => (paused = !paused),
  KeyT: () => (slow = !slow),
  KeyG: toggleGui,
  KeyV: () => (dbgGroup.visible = !dbgGroup.visible),
  KeyH: () => document.body.classList.toggle('nohud'),
  KeyM: () => { const u = new URL(location.href); if (mapName === 'blocks') u.searchParams.delete('map'); else u.searchParams.set('map', 'blocks'); location.href = u.href; },
  KeyC: () => (fpv = !fpv),
};
addEventListener('keydown', (e) => { if (!e.repeat) actions[e.code]?.(); });
// Pad tools (standard numbering; Xbox / PlayStation): Options/Menu = pause, Create/View = reset, Triangle/Y = camera
// view (C), touchpad = HUD. Polled each frame.
const padActions: Record<number, string> = { 9: 'KeyP', 8: 'KeyR', 3: 'KeyC', 17: 'KeyH' };
for (const b of document.querySelectorAll<HTMLElement>('[data-k]')) {
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); actions[b.dataset.k!]?.(); });
}
setupTouch(document.getElementById('ui')!);
// Hover center drag: sideways turns the suit (the camera follows after), up/down tilts the view only.
let lookPitch = 0, lookId = -1, lookX = 0, lookY = 0, dragYaw = 0; // dragYaw: turn still to apply
const lookEl = document.querySelector<HTMLElement>('.look')!;
lookEl.addEventListener('pointerdown', (e) => { if (lookId !== -1) return; lookId = e.pointerId; lookEl.setPointerCapture(lookId); lookX = e.clientX; lookY = e.clientY; });
lookEl.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId) return;
  const fine = snipe ? 0.25 : 1; // sniper zoom: finer drag
  if (suit.mode === 'hover' || suit.mode === 'ground') dragYaw -= (e.clientX - lookX) * 0.01 * fine; // ~630 px swipe = full turn
  lookPitch = THREE.MathUtils.clamp(lookPitch - (e.clientY - lookY) * 0.005 * fine, -1.2, 1.2);
  lookX = e.clientX; lookY = e.clientY;
});
for (const t of ['pointerup', 'pointercancel']) lookEl.addEventListener(t, (e) => { if ((e as PointerEvent).pointerId === lookId) lookId = -1; });
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// --- Audio: synthesized thrust (noise + low saw), started on first gesture ---
let audio: ThrustAudio | null = null; // thrustAudio.ts
function startAudio() { audio ??= new ThrustAudio(new AudioContext()); }
const firstGesture = () => {
  startAudio();
  if (mobile) {
    document.documentElement.requestFullscreen?.().catch(() => {});
    (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => {});
  }
};
addEventListener('pointerdown', firstGesture, { once: true });
addEventListener('keydown', firstGesture, { once: true });

let lastRumble = 0;
/** A boost, launch or climb begins: flash at the nozzles, the body leans into it, a thump and a short pulse. */
function thrustOnset(k: number) {
  for (const n of nozzles) if (n.length > 0.06) n.kick(k);
  leanV += FEEL.lean * k;
  audio?.thump(k);
  if (!suit.launched) navigator.vibrate?.(Math.round(15 + 25 * k)); // a launch has its own
  gamepad()?.vibrationActuator?.playEffect('dual-rumble', { duration: 130, strongMagnitude: Math.min(0.35 + 0.6 * k, 1), weakMagnitude: 0.3 });
  lastRumble = performance.now() + 40; // the steady rumble waits for the pulse
}
function feel(now: number, ratio: number, speed: number) {
  audio?.update(ratio, speed, paused);
  const act = gamepad()?.vibrationActuator;
  if (suit.braked) {
    act?.playEffect('dual-rumble', { duration: 150, strongMagnitude: 0.8, weakMagnitude: 0.4 });
    navigator.vibrate?.(80);
  } else if (suit.hardLanded) {
    act?.playEffect('dual-rumble', { duration: 300, strongMagnitude: 1, weakMagnitude: 1 });
    navigator.vibrate?.(200);
  } else if (act && now - lastRumble > 100) {
    lastRumble = now;
    act.playEffect('dual-rumble', { duration: 120, strongMagnitude: Math.min(ratio * 0.15, 0.6), weakMagnitude: Math.min(speed / 90, 1) * 0.4 });
  }
  if (suit.mode !== lastMode) {
    navigator.vibrate?.(40);
    lastMode = suit.mode;
    document.body.classList.toggle('cruise', suit.mode === 'cruise'); // dims LT/RT
  }
}

// --- Loop ---
let sunK = 1;
const Y = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const hud = document.getElementById('hud')!;
const hudc = document.getElementById('hudc') as HTMLCanvasElement, hctx = hudc.getContext('2d')!;
const hudDpr = Math.min(devicePixelRatio, 2);
// Over a bright city the thin green lines need a dark edge: every stroke and text is drawn twice, the first time wider and dark.
if (!old) {
  const stroke = hctx.stroke.bind(hctx) as () => void, text = hctx.fillText.bind(hctx);
  const edge = (draw: () => void) => {
    const { strokeStyle, lineWidth, globalAlpha } = hctx;
    hctx.strokeStyle = 'rgba(0,20,10,.5)'; hctx.lineWidth = lineWidth + 2; draw();
    hctx.strokeStyle = strokeStyle; hctx.lineWidth = lineWidth; hctx.globalAlpha = globalAlpha;
  };
  hctx.stroke = () => { edge(stroke); stroke(); };
  hctx.fillText = (t: string, x: number, y: number) => { edge(() => hctx.strokeText(t, x, y)); text(t, x, y); };
}
const sizeHud = () => { hudc.width = innerWidth * hudDpr; hudc.height = innerHeight * hudDpr; };
sizeHud();
addEventListener('resize', sizeHud);

/** Pilot frame: hover = facing +Z with head up; cruise = head first (+Y) with the back (-Z) up. */
function attitude() {
  const cruise = suit.mode === 'cruise';
  const nose = new THREE.Vector3(0, cruise ? 1 : 0, cruise ? 0 : 1).applyQuaternion(suit.q);
  const up = new THREE.Vector3(0, cruise ? 0 : 1, cruise ? -1 : 0).applyQuaternion(suit.q);
  const right = new THREE.Vector3().crossVectors(nose, up); // +Z x +Y = -X = right
  return {
    nose, up,
    pitch: Math.asin(THREE.MathUtils.clamp(nose.y, -1, 1)), // + = nose up
    roll: Math.atan2(-right.y, up.y), // + = right wing down
    hdg: (Math.atan2(-nose.x, nose.z) * 57.3 + 360) % 360, // 0 = +Z, increases to the right
  };
}

// Line-art HUD (fighter style, see docs/): open center, thin strokes only, no fills.
// Horizon + pitch ladder turn with roll; speed left, altitude right, heading tape and bank arc low.
function drawHud(pitch: number, roll: number, hdg: number, left: string[], right: string[]) {
  const c = hctx, W = innerWidth, H = innerHeight;
  c.setTransform(hudDpr, 0, 0, hudDpr, 0, 0);
  c.clearRect(0, 0, W, H);
  const fs = Math.max(12, Math.round(H / 32)), k = H / 160; // px per degree of pitch
  // Center symbols use a smaller size and stay inside the middle ~20% of the screen.
  const s = Math.max(10, Math.round(fs * 0.7)), font = (px: number) => (c.font = `${px}px ui-monospace, Menlo, monospace`);
  c.strokeStyle = c.fillStyle = 'rgba(120,255,160,0.9)';
  c.lineWidth = 1.5;
  font(s);
  c.textBaseline = 'middle';
  const cx = W / 2, cy = H * 0.45;
  const line = (x1: number, y1: number, x2: number, y2: number) => { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };

  // Pitch ladder, clipped to a band so the sides stay clear.
  c.save();
  c.beginPath(); c.rect(cx - W * 0.1, cy - H * 0.14, W * 0.2, H * 0.28); c.clip();
  c.translate(cx, cy); c.rotate(-roll); c.translate(0, pitch * 57.3 * k);
  const gap = W * 0.02;
  line(-W * 0.1, 0, -gap, 0); line(gap, 0, W * 0.1, 0); // horizon with an open center
  c.textAlign = 'left';
  for (let d = -80; d <= 80; d += 10) if (d) {
    const y = -d * k, w = W * 0.035, tick = d > 0 ? s * 0.4 : -s * 0.4;
    c.setLineDash(d < 0 ? [6, 5] : []); // below the horizon: dashed
    line(-gap - w, y, -gap, y); line(gap, y, gap + w, y);
    c.setLineDash([]);
    line(-gap - w, y, -gap - w, y + tick); line(gap + w, y, gap + w, y + tick);
    c.fillText(String(Math.abs(d)), gap + w + 3, y);
  }
  c.restore();

  // Fixed suit marker at the center: small circle with wings.
  c.beginPath(); c.arc(cx, cy, s * 0.3, 0, 2 * Math.PI); c.stroke();
  line(cx - s * 1.2, cy, cx - s * 0.3, cy); line(cx + s * 0.3, cy, cx + s * 1.2, cy); line(cx, cy - s * 0.3, cx, cy - s * 0.8);

  // Speed (left) and altitude (right) boxes, extra readouts under them.
  const box = (x: number, txt: string, alignRight: boolean) => {
    const tw = c.measureText(txt).width + fs, bh = fs * 1.6, bx = alignRight ? x - tw : x;
    c.strokeRect(bx, cy - bh / 2, tw, bh);
    c.textAlign = 'center'; c.fillText(txt, bx + tw / 2, cy);
  };
  font(fs);
  const lx = W * 0.1, rx = W * 0.9;
  box(lx, left[0], false); box(rx, right[0], true);
  c.textAlign = 'left'; left.slice(1).forEach((t, i) => c.fillText(t, lx, cy + fs * (2 + i * 1.3)));
  c.textAlign = 'right'; right.slice(1).forEach((t, i) => c.fillText(t, rx, cy + fs * (2 + i * 1.3)));

  // Heading tape: ticks every 10 deg over +-40, current heading boxed.
  font(s);
  const ty = H - s * 5, px = (W * 0.1) / 30; // +-30 deg over the middle 20%
  c.textAlign = 'center';
  for (let d = Math.ceil((hdg - 30) / 10) * 10; d <= hdg + 30; d += 10) {
    const x = cx + (d - hdg) * px;
    line(x, ty - s * 1.3, x, ty - s * 0.8);
    if (Math.abs(d - hdg) > 8) c.fillText(String(((d % 360) + 360) % 360 / 10 | 0).padStart(2, '0'), x, ty);
  }
  const hb = String(Math.round(hdg) % 360).padStart(3, '0');
  c.strokeRect(cx - s * 1.3, ty - s * 0.7, s * 2.6, s * 1.4); c.fillText(hb, cx, ty);

  // Bank arc under the tape (smile shape, ticks hang outward), pointer moves with the roll.
  const ar = s * 3.5, ccy = ty + s * 3 - ar; // circle center above the arc
  const at = (a: number, r: number) => [cx + Math.cos(a) * r, ccy + Math.sin(a) * r] as const;
  for (const b of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const a = Math.PI / 2 + (b * Math.PI) / 180, l = b % 30 ? s * 0.35 : s * 0.6;
    line(...at(a, ar), ...at(a, ar + l));
  }
  const ra = Math.PI / 2 - THREE.MathUtils.clamp(roll, -Math.PI / 3, Math.PI / 3), d = 0.12; // pinned at the scale end past 60 deg
  c.beginPath(); c.moveTo(...at(ra, ar - s * 0.15)); c.lineTo(...at(ra - d, ar - s * 0.8)); c.lineTo(...at(ra + d, ar - s * 0.8)); c.closePath(); c.stroke();
}

let last = performance.now(), hudT = 0, frames = 0, fps = 0;

function setArrow(a: THREE.ArrowHelper, origin: THREE.Vector3, v: THREE.Vector3, scale: number) {
  const l = v.length() * scale;
  a.position.copy(origin);
  a.visible = l > 0.01;
  if (a.visible) a.setDirection(tmp2.copy(v).normalize()), a.setLength(l, Math.min(0.4, l * 0.3), 0.2);
}

/** Lock-on (aim point = HUD waterline) and radar, drawn over the HUD canvas. */
let realDt = 0;
const hidden = new Map<number, number>(); // locked hostile -> seconds out of sight
/** Buildings in the grid cells the segment a-b passes (sampled every 1/8 cell). */
function buildingsAlong(a: THREE.Vector3, b: THREE.Vector3): Set<Building> {
  const out = new Set<Building>(), n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (CELL / 8)));
  let last = NaN;
  for (let s = 0; s <= n; s++) {
    const x = a.x + ((b.x - a.x) * s) / n, z = a.z + ((b.z - a.z) * s) / n, k = cellKey(Math.floor(x / CELL), Math.floor(z / CELL));
    if (k !== last) grid.get(k)?.forEach((q) => out.add(q));
    last = k;
  }
  return out;
}
/** Line of sight: the segment a-b misses the ground and every building box. */
function clearLine(a: THREE.Vector3, b: THREE.Vector3) {
  if (a.y < 0 || b.y < 0) return false;
  const d = b.clone().sub(a);
  for (const k of buildingsAlong(a, b)) {
    let t0 = 0, t1 = 1;
    for (const [p, v, lo, hi] of [[a.x, d.x, k.x - k.hx, k.x + k.hx], [a.y, d.y, 0, k.h], [a.z, d.z, k.z - k.hz, k.z + k.hz]]) {
      if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) { t0 = 2; break; } continue; }
      const u = (lo - p) / v, w = (hi - p) / v;
      t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
      if (t0 > t1) break;
    }
    if (t0 <= t1) return false;
  }
  return true;
}
function drawTargets() {
  const c = hctx, W = innerWidth, H = innerHeight, ax = W / 2, ay = H * 0.45;
  camera.updateMatrixWorld();
  const scr = enemies.map((e) => {
    const p = e.clone().project(camera), d = e.distanceTo(suit.pos);
    const on = p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
    const x = ((p.x + 1) / 2) * W, y = ((1 - p.y) / 2) * H;
    const seen = on && clearLine(camera.position, e); // behind a building (or the ground) = not seen
    return { x, y, d, view: on, on: seen, aim: Math.hypot(x - ax, y - ay), ok: seen && d >= LOCK_MIN && d <= lockMax() };
  });
  aimDist = scr.map((s) => (s.on ? s.aim : 1e9));
  if (suit.launchT > 0) { // take-off charge (ground: button, takeoffHold; hover: arms out, launchTime): a ring around the aim point fills
    const f = Math.min(suit.launchT / (suit.mode === 'ground' ? cfg.takeoffHold : cfg.launchTime), 1), r = Math.max(22, H * 0.05);
    c.lineWidth = 4;
    c.strokeStyle = 'rgba(120,255,160,0.25)';
    c.beginPath(); c.arc(ax, ay, r, 0, 2 * Math.PI); c.stroke();
    c.strokeStyle = '#7fff9f';
    c.beginPath(); c.arc(ax, ay, r, -Math.PI / 2, -Math.PI / 2 + f * 2 * Math.PI); c.stroke();
    c.lineWidth = 1;
  }
  const dt = paused ? 0 : realDt;
  // A lock holds until the hostile is out of sight (off screen or hidden) for more than a second.
  for (const i of locked) {
    hidden.set(i, scr[i].on ? 0 : (hidden.get(i) ?? 0) + dt);
    if (hidden.get(i)! > 1 || !alive(i)) { locked.delete(i); hidden.delete(i); }
  }
  // Detection: kept while in range near the aim; new ones start only when the aim is on a hostile.
  for (const [i, t] of detected) {
    if (!scr[i].ok || scr[i].aim > H * 0.3 || !alive(i)) detected.delete(i);
    else if (t + dt >= LOCK_TIME) {
      detected.delete(i);
      if (locked.size >= LOCK_N) { const k = [...locked].sort((a, b) => scr[b].aim - scr[a].aim)[0]; if (scr[k].aim > scr[i].aim) { locked.delete(k); hidden.delete(k); } } // the one aimed at goes first
      if (locked.size < LOCK_N) { locked.add(i); shotCam.lock(); }
    }
    else detected.set(i, t + dt);
  }
  if (scr.some((t, i) => alive(i) && t.ok && t.aim < H * 0.08)) {
    scr.map((t, i) => [t, i] as const).filter(([t, i]) => alive(i) && t.ok && t.aim < H * 0.3 && !locked.has(i) && !detected.has(i))
      .sort((a, b) => a[0].aim - b[0].aim).slice(0, Math.max(0, LOCK_N - locked.size - detected.size) || (detected.size ? 0 : 1)) // all taken: the one nearest the aim may take a place
      .forEach(([, i]) => detected.set(i, 0));
  }
  c.lineWidth = 1.5;
  c.font = `${Math.max(10, Math.round(H / 45))}px ui-monospace, Menlo, monospace`;
  c.textAlign = 'center';
  const box = (i: number, color: string, rkt = false, min = 13, label = true) => {
    const t = scr[i], b = Math.max(min, Math.min(H * 0.3, (0.85 * drones.reach(i) / camera.position.distanceTo(enemies[i])) * (H / 2) / Math.tan(camera.fov * Math.PI / 360) + 5)); // as big as the drone looks
    c.strokeStyle = c.fillStyle = color;
    c.strokeRect(t.x - b, t.y - b, b * 2, b * 2);
    if (rkt) c.strokeRect(t.x - b - 6, t.y - b - 6, b * 2 + 12, b * 2 + 12);
    if (label) c.fillText(t.d < 1000 ? `${Math.round(t.d)}` : `${(t.d / 1000).toFixed(1)}km`, t.x, t.y + b + (rkt ? 17 : 9));
    return b;
  };
  // Radar contacts: dashed while a building hides them. Distance only near the aim, so the picture stays clear.
  scr.forEach((t, i) => {
    if (!t.view || t.d > CONTACT || !alive(i) || detected.has(i) || locked.has(i)) return;
    if (!t.on) c.setLineDash([3, 3]);
    c.lineWidth = 4; box(i, 'rgba(0,30,15,0.5)', false, 9, false); // dark edge: stands out against bright walls and sky
    c.lineWidth = 1.75; box(i, t.on ? 'rgba(90,255,140,1)' : 'rgba(90,255,140,0.75)', false, 9, t.on && t.aim < H * 0.2);
    c.setLineDash([]);
  });
  c.lineWidth = 2.5; // being locked
  for (const i of detected.keys()) box(i, 'rgba(120,255,160,0.95)');
  c.lineWidth = 1.5;
  for (const i of locked) box(i, 'rgba(255,60,60,0.95)');
  // Sniper lock: the aim held within 5% of the screen height of a hostile in sight, up to SNIPE_LOCK_RANGE. Kept until it is lost.
  if (snipe) {
    if (snipeLock !== null && (!alive(snipeLock) || !scr[snipeLock].on)) snipeLock = null;
    if (snipeLock === null) snipeLock = scr.map((t, i) => [t, i] as const).filter(([t, i]) => alive(i) && t.on && t.d <= SNIPE_LOCK_RANGE && t.aim < H * 0.05)
      .sort((a, b) => a[0].aim - b[0].aim)[0]?.[1] ?? null;
  } else snipeLock = null;
  for (const r of rockets) if (scr[r.t].on) { // a rocket's target keeps its lock until the hit
    box(r.t, 'rgba(255,60,60,0.95)', true);
  }
  if (snipeLock !== null) {
    const b = box(snipeLock, 'rgba(255,60,60,0.95)', true);
    c.fillText('RKT', scr[snipeLock].x, scr[snipeLock].y - b - 11);
  }
  // Radar: heading-up (camera), CONTACT range, top right.
  const boxTop = H * 0.45 - Math.max(12, Math.round(H / 32)) * 0.8; // altitude box top edge (drawHud)
  const R = Math.max(24, Math.min(56, H * 0.13, (boxTop - 78) / 2)), cx = W - R - 16, cy = 70 + R, range = CONTACT; // stays above the box
  const f = camera.getWorldDirection(new THREE.Vector3()), ang = Math.atan2(f.x, f.z);
  c.strokeStyle = 'rgba(120,255,160,0.9)';
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
  c.setLineDash([3, 4]); c.beginPath(); c.arc(cx, cy, R / 2, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  c.beginPath(); c.moveTo(cx, cy - 5); c.lineTo(cx - 4, cy + 4); c.lineTo(cx + 4, cy + 4); c.closePath(); c.stroke();
  enemies.forEach((e, i) => {
    const dx = e.x - suit.pos.x, dz = e.z - suit.pos.z;
    const fw = dx * Math.sin(ang) + dz * Math.cos(ang), rt = -dx * Math.cos(ang) + dz * Math.sin(ang);
    if (Math.hypot(fw, rt) > range) return;
    if (!alive(i)) return;
    c.fillStyle = locked.has(i) ? 'rgba(255,60,60,1)' : detected.has(i) ? 'rgba(120,255,160,1)' : 'rgba(255,221,51,1)';
    c.fillRect(cx + (rt / range) * R - 2, cy - (fw / range) * R - 2, 4, 4);
  });
}

// Flight training (first visit, ?onboarding, G panel, pause): missions.ts says what to fly, onboarding.ts shows it; here the suit is
// put where a mission begins, and the practice targets stand where its attack can reach them.
const roofs = () => buildings.filter((b) => b.hx >= 14 && b.hz >= 14 && b.h >= 22 && b.h <= 80 && Math.hypot(b.x, b.z) < 1800)
  .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).find((b) => nearBuildings(b.x, b.z, 60).every((q) => q === b || q.h < b.h + 6 || Math.abs(q.x - b.x) > q.hx + b.hx + 25 || Math.abs(q.z - b.z) > q.hz + b.hz + 25));
let roof: Building | undefined;
const training = new Training({
  suit, input: () => simInput, store, calm: calmMotion,
  device: () => (source === 'key' && mobile && !keyed ? 'touch' : source), // a phone before its first touch
  floor: () => suit.obstacles.reduce((f, b) => (Math.abs(suit.pos.x - b.x) < b.hx && Math.abs(suit.pos.z - b.z) < b.hz && b.h <= suit.pos.y - cfg.comHeight + 0.5 ? Math.max(f, b.h) : f), suit.water ? WATER_FLOOR : 0),
  lock: () => { let m = 0; for (const t of detected.values()) m = Math.max(m, t / LOCK_TIME); return Math.min(m, 1); },
  locks: () => locked.size, sniped: () => snipeLock !== null,
  near: () => {
    let k = -1, best = Infinity;
    const f = camera.getWorldDirection(new THREE.Vector3());
    enemies.forEach((e, i) => { // closest; while an attack is taught, the one that takes the smallest turn
      if (!alive(i)) return;
      const q = drill && drill !== 'hunt' ? e.clone().sub(camera.position).angleTo(f) : e.distanceTo(suit.pos); if (q < best) best = q, k = i;
    });
    if (k < 0) return null;
    const d = enemies[k].distanceTo(suit.pos), dx = enemies[k].x - suit.pos.x, dz = enemies[k].z - suit.pos.z;
    return { d, up: enemies[k].y - suit.pos.y, right: Math.atan2(-dx * f.z + dz * f.x, dx * f.x + dz * f.z) }; // same axes as the radar
  },
  fits: (m) => {
    const st = m.start, y = suit.pos.y - cfg.comHeight, v = suit.vel.length();
    if (m.shoot || st.up || st.spot === 'roof' || st.mode === 'fall' || suit.mode !== st.mode || suit.stun > 0 || waterAt(suit.pos.x, suit.pos.z)) return false;
    if (st.mode === 'ground') return suit.pos.y < 3 && !nearBuildings(suit.pos.x, suit.pos.z, 15).some((b) => Math.abs(b.x - suit.pos.x) < b.hx + 15 && Math.abs(b.z - suit.pos.z) < b.hz + 15);
    if (y < st.y * 0.6 || y > st.y * (st.mode === 'hover' ? 2.5 : 1.8) || inBuilding(suit.pos.x, suit.pos.z, 0, st.mode === 'hover' ? 12 : 0)) return false;
    if (st.mode === 'hover') return clearLine(suit.pos, suit.pos.clone().add(new THREE.Vector3(Math.sin(suit.heading), 0, Math.cos(suit.heading)).multiplyScalar(60)));
    return v > st.v! * 0.75 && v < st.v! * 1.5 && Math.abs(suit.vel.y) < 0.2 * v && Math.abs(suit.bank) < 0.3 && !suit.looping && !suit.vClimb && !suit.gcas
      && [-60, 0, 60].every((a) => clearLine(suit.pos, suit.pos.clone().add(suit.vel.clone().setLength(900).applyAxisAngle(Y, a / 400))));
  },
  stage: (m) => { // over Sheep Meadow, the park's 3 km ahead of a cruise and of far targets; or above the closest good roof
    resetAll();
    roof ??= roofs();
    const top = m.start.spot === 'roof' ? roof : undefined, far = m.start.mode === 'cruise' || m.start.mode === 'fall' || !!m.shoot || m.start.y > 60, hd = far && mapName === 'manhattan' ? Math.PI : 0;
    stage(suit, m.start, top?.x ?? 0, top?.z ?? 0, hd, top?.h ?? 0);
    suit.obstacles = nearBuildings(suit.pos.x, suit.pos.z, 200); suit.water = waterAt(suit.pos.x, suit.pos.z);
    camOff.applyAxisAngle(Y, hd); camYaw = lastHeading = hd; acc = dragYaw = lookPitch = 0; shot = null; shotCam.reset(); killT = 99; killYaw = killPitch = snipeHold = atkHold = atkS = atkV = 0; hardPose = softDip = landShake = 0; lastMode = suit.mode;
    aims.length = 0; chestT = 0; chestFired = false; recenterTouch();
  },
  drill: setDrill,
  pause: (v) => (paused = v),
});

// Automatic quality, and the look itself if it cannot be drawn.
const watch = new SlowWatch();
if (gfxAuto) setTimeout(() => store.set('gfxBoot', ''), 8000);
let changing = false;
/** Goes to a step without a reload; the flight goes on. If the city cannot be built: the old look. */
async function takeStep(i: number) {
  if (changing || old) return;
  changing = true;
  const was = STEPS[gfxStep].look, { look } = STEPS[i];
  gfxStep = i; if (gfxAuto) store.set('gfxStep2', `${i}:${Date.now()}`);
  renderer.setPixelRatio(pixels());
  try {
    if (look === 'old') { city?.dispose(); city = null; oldLook(); }
    else if (look === 'lite') city?.lite();
    else if (look !== was) await buildCity();
  } catch (e) { console.error('city:', e); city?.dispose(); city = null; oldLook(); }
  changing = false; watch.reset();
}
renderer.domElement.addEventListener('webglcontextrestored', async () => { // everything on the graphics card is gone; three brings back only what it still has
  if (old || changing) return;
  changing = true;
  try { await buildCity(); } catch (e) { console.error('city:', e); city?.dispose(); city = null; oldLook(); }
  changing = false; watch.reset();
});
document.addEventListener('visibilitychange', () => watch.reset(2000));

function frame(now: number) {
  if (gfxAuto && !old && !changing) { const n = slower(gfxStep, devicePixelRatio); if (n !== null && watch.add(now - last)) void takeStep(n); }
  requestAnimationFrame(frame);
  const real = Math.min((now - last) / 1000, 0.1);
  last = now;
  const inp = { ...training.hands(readInput(real), real) }; // copy: the cruise sniper remaps it (readInput can return the shared ZERO_INPUT)
  realDt = real;
  // Fire: R1 on a pad, or RT while cruising (RT climbs in hover). Rising edge only.
  // LT fires the left hand / shoulder, RT the right: one shot per press.
  // Hand repulsors charge only while their button stays held (see the aims loop).
  for (const btn of padPressed()) actions[padActions[btn]]?.();
  if (inp.lt > 0 && !ltWas) fire(1);
  if (inp.rt > 0 && !rtWas) fire(-1);
  const ms = missileHeld(); if (ms && !msWas && !paused) fireNearMissile(); msWas = ms;
  ltWas = held[1] = inp.lt > 0; rtWas = held[-1] = inp.rt > 0;
  if (snipe && !paused) { // charge runs in real time; both buttons in hover / ground = chest beam instead
    snipe.t += real;
    if (held[1] && held[-1] && (suit.mode === 'hover' || suit.mode === 'ground')) snipe = null;
    else if (!held[snipe.side] || (snipe.adj && snipe.t >= SNIPE_LONG)) {
      if (snipeLock !== null && alive(snipeLock)) fireRocket(snipe.side, snipeLock); // nothing locked: the rocket folds back in
      else armSeq[snipe.side === 1 ? 0 : 1] = { names: [wpnPre() + 'Forearm_Lower' + armSfx(snipe.side)], t: 0, at: camera.position.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 200) };
      snipe = null;
    }
    else {
      const fs = source === 'pad' ? padDpad() : fireStick[snipe.side === 1 ? 'lt' : 'rt']; // pad: D-pad fine aim
      if (Math.hypot(fs.x, fs.y) > 0.1) {
        snipe.adj = true;
        snipeYaw -= fs.x * SNIPE_RATE * real; snipePitch = THREE.MathUtils.clamp(snipePitch + fs.y * SNIPE_RATE * real, -0.6, 0.6);
      }
    }
  }
  if (snipe) snipeHold = 0, snipeSide = snipe.side;
  else if (!paused) { snipeHold = Math.max(0, snipeHold - real); if (!snipeHold) snipeYaw *= Math.exp(-real * 7), snipePitch *= Math.exp(-real * 7); if (snipeS < 0.01) snipeYaw = snipePitch = 0; } // eases back to the body's view after the shot
  // Cruise sniper: the free thumb flies alone. Its stick feeds both hands (full pitch, sum-x bank, no differential
  // roll, no throttle), so one stick steers the attitude and the path, and with it the chase-cam aim.
  if (snipe && suit.mode === 'cruise') {
    const x = snipe.side === 1 ? inp.rx : inp.lx, y = snipe.side === 1 ? inp.ry : inp.ly;
    Object.assign(inp, { lx: x / 2, rx: x / 2, ly: y, ry: y });
  }
  if (!paused) killT += real;
  const ts = (slow ? 0.25 : 1) * (snipe ? 0.25 : killSlow());
  if (!paused) updateMissiles(real * ts);
  for (const t of tileMeshes) t.m.visible = Math.hypot(t.x - camera.position.x, t.z - camera.position.z) < 2600; // past the fog
  if (!paused) {
    acc += real * ts;
    // Drag turn: the body itself turns (not just the SAS target), up to a full turn in 1.2 s; the camera trails it.
    if (suit.mode !== 'hover' && suit.mode !== 'ground') dragYaw = 0;
    const turn = THREE.MathUtils.clamp(dragYaw, -5.2 * real, 5.2 * real);
    if (turn && suit.mode === 'ground') { dragYaw -= turn; suit.look += turn; } // the view; a standing body goes with it
    else if (turn) { dragYaw -= turn; suit.heading += turn; suit.q.premultiply(new THREE.Quaternion().setFromAxisAngle(Y, turn)); }
    suit.obstacles = nearBuildings(suit.pos.x, suit.pos.z, 200); // covers the wall look-ahead at top speed
    suit.water = waterAt(suit.pos.x, suit.pos.z);
    suit.faceLook = aims.length > 0 || chestT > 0 || !!snipe || stance > 0;
    for (let n = 0; acc >= DT && n < 8; n++) {
      const wasVClimb = suit.vClimb, wasMode = suit.mode, vy0 = suit.vel.y; // vy0: the fall speed before a touchdown
      suit.step(inp);
      airbrake.step(DT, suit);
      const push = thrustFeel.step(DT, suit);
      if (push) thrustOnset(push);
      training.tick();
      if (suit.jumped) startShot('Jump_Start', 1.6); // the clip's air time squeezed into the ~0.8 s jump
      if (suit.jumpLanded) startShot('Jump_Land');
      if (suit.launched) { // sprung off the ground (clip from the take-off: run = into cruise, on the move = into hover, standing = soft lift); in the air: launch kick
        landShake = Math.max(landShake, 0.35); navigator.vibrate?.(60);
        if (wasMode !== 'ground') startShot('Launch');
        else if (suit.launchKind === 'run') startShot(((locoPh % 1) + 1) % 1 < 0.5 ? 'Run_Takeoff' : 'Run_Takeoff_M', 1, 0.8); // past the run-up steps; _M leads with the other foot
        else startShot(suit.launchKind === 'move' ? 'Run_Takeoff_Hover' : 'Takeoff_Soft', 1, suit.launchKind === 'move' ? 0.8 : 1); // past the crouch (the charge did it)
      }
      if (suit.mode === 'cruise' && wasMode === 'hover') startShot('Hover_To_Cruise');
      else if (suit.mode === 'hover' && wasMode === 'cruise' && !suit.braked && !suit.crashed) startShot(suit.pos.y < 15 ? 'Cruise_Brake_Land' : 'Hover_Stop'); // low: flare upright, legs down to land
      else if (wasMode === 'fall' && suit.mode !== 'fall' && !suit.onGround) startShot('Relight');
      if ((suit.vClimb && !wasVClimb) || (suit.mode === 'cruise' && wasMode === 'hover')) recenterTouch(); // held thumbs become the new neutral
      acc -= DT;
      if (suit.softLanded || suit.hardLanded) fx.landing(new THREE.Vector3(suit.pos.x, suit.pos.y - cfg.comHeight, suit.pos.z), -vy0, { drift: suit.vel });
      if (suit.hardLanded) landShake = 0.4, hardPose = 1.3, startShot('Land_Hard');
      if (suit.crashed) { startShot('Stagger'); landShake = 0.6; navigator.vibrate?.(200); gamepad()?.vibrationActuator?.playEffect('dual-rumble', { duration: 300, strongMagnitude: 1, weakMagnitude: 1 }); }
      if (suit.softLanded) softDip = 0.45, startShot('Land_Soft');
      if (suit.braked) brakeFlash = 1, startShot('Emergency_Stop');
    }
  }

  simInput = inp; training.update(real, paused);
  const mg = cfg.mass * cfg.g, ratio = suit.thrust / mg, speed = suit.vel.length();
  if (!paused) {
    updateSpray(real * ts);
    // Vapor cone only while accelerating through 300-310 km/h (not when slowing, not outside the band).
    const vaporOn = suit.mode === 'cruise' && suit.throttle > 0.05 && speed > lastSpeed && speed > 300 / 3.6 && speed < 310 / 3.6;
    lastSpeed = speed;
    if (vaporOn && vaporS < 0.02 && boomT < 0) { // vapor cone forming: boom
      boomT = 0;
      boom.position.copy(suit.pos);
      boom.lookAt(suit.pos.clone().add(suit.vel));
      landShake = Math.max(landShake, 0.5);
      navigator.vibrate?.(120);
    }
    vaporS += ((vaporOn ? 1 : 0) - vaporS) * Math.min(1, real * 10);
    if (boomT >= 0) boomT = (boomT += real) > 1 ? -1 : boomT;
  }
  boom.visible = boomT >= 0;
  if (boom.visible) {
    boom.scale.setScalar(2 + 78 * Math.sqrt(boomT)); // fast at first, slowing as it spreads
    (boom.material as THREE.MeshBasicMaterial).opacity = 0.6 * (1 - boomT);
  }
  vapor.visible = vaporS > 0.02;
  if (vapor.visible) {
    const d = suit.vel.clone().divideScalar(Math.max(speed, 1));
    vapor.position.copy(suit.pos).addScaledVector(d, 0.2);
    vapor.lookAt(vapor.position.clone().add(d));
    vapor.scale.setScalar(0.9 + 0.2 * Math.random());
    (vapor.material as THREE.MeshBasicMaterial).opacity = vaporS * (0.22 + 0.12 * Math.random());
  }
  suitObj.position.copy(suit.pos);
  suitObj.quaternion.copy(suit.q);
  takeoffBtn.hidden = !(suit.mode === 'ground' || (suit.onGround && suit.mode === 'hover')); // on the ground only, in the place of the right stick
  document.body.classList.toggle('grounded', !takeoffBtn.hidden);
  missileBtn.classList.toggle('ready', nearLock() !== undefined);
  // Braced stance: released by time, any stick, or leaving hover. Lean is a spring so the recoil jolt settles.
  if ((suit.mode !== 'hover' && suit.mode !== 'ground') || Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry)) > 0.2) stance = 0;
  stance = Math.max(0, stance - real);
  brace += ((stance > 0 ? 1 : 0) - brace) * Math.min(1, real * 6);
  for (let k = 0, m = Math.max(1, Math.ceil(real * 240)); k < m; k++) [lean, leanV] = spring(lean, leanV, (0.2 * brace + 0.15 * chestPose) * (1 - animW) - 0.45 * airbrake.pose, 12, real / m); // clips carry their own lean; hard braking in cruise rears the body up into the air
  suitObj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lean)); // + = torso forward (visual only)
  const vLoc = suit.vel.clone().applyQuaternion(suit.q.clone().invert()).setY(0);
  // Clip pose. Layers, top first: tumble / slam, a one-shot after an event, the chest beam, the braced stance, then the
  // mode's blend (ground: idle / walk / jog / run by speed; hover: thrust direction from the sticks; cruise: throttle,
  // bank, flat turn, pull / push, barrel roll; fall: arch / dive). Each layer takes its share of what the ones above leave.
  const ap = emptyPose();
  let apOn = false;
  animT += real;
  {
    const A = anims;
    animW += ((A ? 1 : 0) - animW) * Math.min(1, real * 10);
    if (A && animW > 0.01) {
      apOn = true;
      const c = A.clips, L: [string, number, number, boolean][] = []; // name, phase, weight, one-shot
      const add = (n: string, p: number, w: number, once = false) => { if (w > 1e-3) L.push([n, p, w, once]); };
      const loop = (n: string) => animT / c[n].dur;
      // The base takes what the parts leave; parts past a total of 1 are scaled down.
      const blend = (base: string, parts: [string, number][], k: number) => {
        const tot = parts.reduce((t, [, w]) => t + Math.max(0, w), 0), sc = tot > 1 ? 1 / tot : 1;
        for (const [n, w] of parts) add(n, loop(n), Math.max(0, w) * sc * k);
        add(base, loop(base), (1 - Math.min(1, tot)) * k);
      };
      gSpd += ((suit.mode === 'ground' ? Math.hypot(suit.vel.x, suit.vel.z) : 0) - gSpd) * Math.min(1, real * 8);
      let rem = 1;
      if (suit.mode === 'flip') add('Tumble', loop('Tumble'), rem), rem = 0;
      else if (suit.slam) add('Slam', loop('Slam'), rem), rem = 0;
      if (shot) { // one-shot: ends a little before its last frame, or early when the state it belongs to is left
        shot.t += real * shot.rate;
        const land = shot.name.startsWith('Land_') || shot.name === 'Jump_Land', d = c[shot.name].dur;
        const gone = land ? !suit.onGround || gSpd > 0.5 : shot.name === 'Launch' ? suit.mode !== 'hover' : suit.mode !== shot.mode;
        shotW += ((gone || shot.t > d - 0.2 ? 0 : 1) - shotW) * Math.min(1, real * 10);
        if (shot.t > 0.1 && shotW < 0.01) shot = null;
        else { const w = shotW * rem; add(shot.name, shot.t / d, w, true); rem -= w; }
      }
      if (chestPose > 0) { // chest beam: charge after the turn to the target, fire, then hold while the buttons stay down
        const g = suit.onGround ? '_Ground' : '', w = chestPose * rem;
        if (chestT > 0 && !chestFired) chestFireT = 0, add('Chest_Charge' + g, (chestT - CHEST_AIM) / (CHEST_T - CHEST_AIM), w, true);
        else if ((chestFireT += real) < c['Chest_Fire' + g].dur) add('Chest_Fire' + g, chestFireT / c['Chest_Fire' + g].dur, w, true);
        else add('Chest_Hold' + g, loop('Chest_Hold' + g), w);
        rem -= w;
      }
      if (brace > 0.01) { const w = brace * rem; add('Brace', loop('Brace'), w); rem -= w; }
      const nv = suit.vert ? 0 : 1, sy = nv * (inp.ly + inp.ry) / 2, sx = nv * (inp.lx + inp.rx) / 2, yaw = nv * (inp.ly - inp.ry) / 2, thr = suit.vert ? suit.vert * suit.vertK : armThrottle(inp.lx, inp.rx); // straight up / down: only that pose
      let wL = 0, ang = 0, kLoco = 0;
      if (rem > 0.001 && (suit.mode === 'ground' || (suit.onGround && suit.mode === 'hover'))) {
        const crouch = suit.launchT > 0 ? Math.min(1, suit.launchT / 0.3) * (1 - THREE.MathUtils.smoothstep(gSpd, 0.5, 2)) : 0; // no crouch on the move
        add('Launch_Charge', loop('Launch_Charge'), crouch * rem);
        const wS = runS, wJ = (1 - wS) * THREE.MathUtils.smoothstep(gSpd, 1.2, 2.3), wW = (1 - wS - wJ) * THREE.MathUtils.smoothstep(gSpd, 0.05, 0.5);
        const loco: [string, number][] = [['Walk', wW], ['Jog', wJ], ['Run', wS]];
        wL = wW + wJ + wS;
        // Strafe / back-pedal: the legs swing toward the travel direction (up to 90° off), backward plays the loop reversed.
        let back = 1;
        ang = suit.mode === 'ground' ? 0 : Math.atan2(vLoc.x, vLoc.z); // walking: always forward, the body turns there
        if (Math.abs(ang) > 1.75) { ang -= Math.sign(ang) * Math.PI; back = -1; }
        ang = THREE.MathUtils.clamp(ang, -Math.PI / 2, Math.PI / 2);
        if (wL > 0) locoPh += back * real * loco.reduce((r, [n, w]) => r + (w / wL) / c[n].dur, 0); // each clip at its own cadence
        kLoco = rem * (1 - crouch);
        for (const [n, w] of loco) add(n, locoPh, w * kLoco);
        const turn = gSpd < 0.3 ? THREE.MathUtils.clamp(inp.rx, -1, 1) : 0; // turning on the spot (right stick right = turn right)
        blend('Idle', [['Turn_R', turn], ['Turn_L', -turn]], (1 - wL) * kLoco);
      } else if (rem > 0.001 && suit.mode === 'hover') {
        const hs = Math.hypot(suit.vel.x, suit.vel.z), still = 1 - Math.min(1, Math.abs(sx) + Math.abs(sy) + Math.abs(yaw) + Math.abs(thr));
        blend('Hover_Idle', [['Hover_Fwd', -sy], ['Hover_Back', sy], ['Hover_Left', sx], ['Hover_Right', -sx], ['Hover_Up', thr], ['Hover_Down', -thr],
          ['Hover_Yaw_R', -yaw], ['Hover_Yaw_L', yaw], ['Hover_Stop', still * THREE.MathUtils.smoothstep(hs, 2, 8)]], rem);
      } else if (rem > 0.001 && suit.mode === 'cruise') {
        if (suit.vClimb) add('VClimb', loop('VClimb'), rem);
        else if (suit.rollArmed) add(inp.ly - inp.ry > 0 ? 'Barrel_Roll_R' : 'Barrel_Roll_L', loop('Barrel_Roll_R'), rem); // left up + right down = roll right
        else {
          const b = suit.bank / (Math.PI / 2), pull = suit.gcas || suit.looping ? 1 : suit.pullG / 5;
          const bp = airbrake.pose; // strong braking: the full brake pose takes over from the light airbrake one, and eases out as the thrust comes back
          blend('Cruise_Idle', [['Cruise_Boost', suit.throttle * (1 - bp)], ['Cruise_Airbrake', -suit.throttle * (1 - bp)], ['Cruise_Brake_Loop', 0.8 * bp], ['Cruise_Bank_R', b], ['Cruise_Bank_L', -b],
            ['Cruise_Turn_L', sx], ['Cruise_Turn_R', -sx], ['Cruise_Pull', pull], ['Cruise_Push', -suit.pullG / 2]], rem);
        }
      } else if (rem > 0.001 && suit.mode === 'fall') blend('Fall_Arch', [['Fall_Dive', suit.diveS]], rem);
      for (const [n, p, w, once] of L) addClip(ap, A, n, p, w, once);
      finish(ap, L.reduce((t, x) => t + x[2], 0) || 1);
      if (wL > 0) { const yq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang * wL * kLoco); for (const d of [...ap.th, ...ap.sn]) d.applyQuaternion(yq); }
    }
  }
  // Running: torso leans ~20 deg toward the travel direction (strafing leans sideways); a clip carries its own lean.
  runDir.set(0, 0, 1); // a run is always forward
  if (runDir.lengthSq() > 1e-4) runAxis.set(runDir.z, 0, -runDir.x).normalize(); // Y x travel: tips the head toward it
  const runLean = 0.35 * runS * (1 - animW);
  suitObj.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(runAxis, runLean));

  // Spine: a run twists the chest against the stride (shoulders swing with the arms) and leans it forward a little;
  // the waist takes 40% of it, the chest the rest. A clip drives the pelvis and chest itself.
  const twist = suit.mode === 'ground' ? 0.12 * (1 + runS) * walkAmp * Math.sin(walkPh) * (1 - animW) : 0;
  rig.waist.rotation.set(0.04 * runS * (1 - animW), 0.4 * twist, 0);
  rig.chest.rotation.set(0.08 * runS * (1 - animW), 0.6 * twist, 0);
  rig.root.quaternion.identity();
  if (apOn) { rig.root.quaternion.slerp(ap.hips, animW); rig.chest.quaternion.slerp(ap.chest, animW); }
  const chestQ = rig.root.quaternion.clone().multiply(rig.waist.quaternion).multiply(rig.chest.quaternion); // chest in the body frame
  const chestQi = chestQ.clone().invert();
  // Arms point along their exhaust (body frame); flames scale with thrust.
  const inv = suit.q.clone().invert();
  // Arms move less than the sticks: small inputs barely twitch (power curve), hard maneuvers (camera
  // drama `man`) swing them wide. Cruise arms pulled inward stop at attention instead of crossing the torso.
  const armGain = 0.35 + 0.65 * man, armCurve = (v: number) => Math.sign(v) * Math.abs(v) ** 1.5 * armGain;
  const n = Math.max(1, Math.ceil(real * 240)), h = real / n, armW = 10 + 8 * man;
  const wpnOn = [false, false], wpnCov = [0, 0], wpnPalm = [false, false]; // weapon arm clip on, its hand and bay lid, a palm (beam) clip
  const wpnClip: [string, number][] = [['', 0], ['', 0]];
  if (!hand0 && rig.fingers.length) hand0 = [1, -1].map((sd) => {
    const p = (n: string) => rig.fingers.find((f) => f.side === sd && f.name.startsWith(n))!.pos;
    const fd = p('middle_1').clone().normalize(), pn = p('index_1').clone().sub(p('pinky_1')).cross(fd);
    pn.addScaledVector(fd, -pn.dot(fd)).normalize();
    return new THREE.Matrix4().makeBasis(fd, pn, fd.clone().cross(pn)).transpose();
  });
  vertS += ((suit.vert ? 1 : 0) - vertS) * Math.min(1, real * 9);
  [suit.JL, suit.JR].forEach((J, i) => {
    const a = arms[i];
    const jb = tmp.copy(J).applyQuaternion(inv).divideScalar(cfg.mass * cfg.handAccel);
    // Hover climb/descend (arms spread / pulled in) moves the suit, not the arms: drop that part of the pose.
    if (suit.mode === 'hover' && !suit.vert) jb.x += (i === 0 ? -1 : 1) * armThrottle(inp.lx, inp.rx);
    const pose = jb.clone().setX(armCurve(jb.x)).setZ(armCurve(jb.z));
    if (suit.mode === 'cruise') pose.x = i === 0 ? Math.max(pose.x, 0) : Math.min(pose.x, 0); // left arm sits at +X
    let dir = pose.multiplyScalar(2.5).add(DOWN).normalize();
    // Hard landing: right hand plants on the ground ahead, left arm swings back for balance.
    if (hardPose > 0) dir = (i === 1 ? new THREE.Vector3(-0.35, -1, 0.7) : new THREE.Vector3(0.7, -0.5, -0.6)).normalize();
    else if (softDip > 0) dir.x += i === 0 ? 0.25 : -0.25, dir.normalize(); // arms open a little to balance
    else if (suit.mode === 'flip') dir = new THREE.Vector3(i === 0 ? -0.2 : 0.2, -0.4, 1).normalize(); // tucked, hugging the knees
    else if (suit.slam) dir = new THREE.Vector3(i === 0 ? 0.9 : -0.9, 0.5, -0.3).normalize(); // arms flung up and out for the drop
    else if (suit.vClimb) dir.set(i === 0 ? 0.05 : -0.05, -1, 0).normalize(); // arms pressed to the sides, rocket straight up
    else if (suit.mode === 'fall') dir.set(i === 0 ? 1 : -1, 0.6, -0.5).normalize().lerp(new THREE.Vector3(i === 0 ? 0.1 : -0.1, -1, -0.15).normalize(), suit.diveS).normalize(); // free fall: arms out in the arch, along the body in a dive
    // In flight the arms ride ~8° wider (away from the body), not on the ground or in scripted poses.
    if (!suit.onGround && suit.mode !== 'ground' && hardPose <= 0 && suit.mode !== 'flip' && !suit.slam) dir.applyAxisAngle(FWD, (i === 0 ? 1 : -1) * ARM_SPREAD);
    // Chest beam: arms pulled back and a little out, chest pushed forward, to take the kick.
    if (chestPose > 0 && hardPose <= 0 && suit.mode !== 'flip' && !suit.slam) dir.lerp(new THREE.Vector3(i === 0 ? 0.35 : -0.35, -1, -0.6).normalize(), chestPose).normalize();
    const aim = aims.filter((x) => x.side === (i === 0 ? 1 : -1)).pop()
      ?? (snipe?.side === (i === 0 ? 1 : -1) ? { side: snipe.side, at: camera.position.clone().addScaledVector(camera.getWorldDirection(new THREE.Vector3()), 200) } : undefined); // sniper: arm along the aim
    if (aim && hardPose <= 0) dir = aim.at.clone().sub(shoulder(aim.side)).applyQuaternion(inv).normalize(); // arm points at the target
    else if (suit.mode === 'ground') dir.set(0, -1, -(i === 0 ? 1 : -1) * walkAmp * (0.6 + 0.9 * runS) * Math.sin(walkPh)).normalize(); // arms swing against the legs, big pumps on a run
    const foreT = aim ? dir.clone() : dir.clone().add(new THREE.Vector3(0, 0, 0.25 + 1.2 * runS)).normalize(); // aiming: straight arm; else relaxed elbow bends slightly forward; running: bent ~90 deg
    if (apOn && !aim) { // clip arm pose; in flight the arms still ride ~8° wider
      dir.lerp(ap.ua[i], animW).normalize(); foreT.lerp(ap.fa[i], animW).normalize();
      if (!suit.onGround && suit.mode !== 'ground' && suit.mode !== 'flip' && !suit.slam) for (const d of [dir, foreT]) d.applyAxisAngle(FWD, (i === 0 ? 1 : -1) * ARM_SPREAD * animW);
    }
    // Straight up / down: both arms reach down, a hand's width off the hips, and the palms carry the suit.
    if (vertS > 0.01 && !aim && chestPose <= 0 && hardPose <= 0 && !suit.onGround && suit.mode === 'hover') for (const d of [dir, foreT]) d.lerp(tmp2.set((i === 0 ? 1 : -1) * 0.16, -1, 0.05).normalize(), vertS).normalize();
    // Weapon arm clips (motion folder): repulsor = aim, hold through the charge, then fire and lower; sniper = forearm
    // aim and hold (bay open), then recoil / lower. The clip arm is turned so its pointing forearm (the hold pose) lies
    // on the target: fully once aimed, easing off while lowering.
    if (anims && hardPose <= 0) {
      const C = anims.clips, sd = i === 0 ? 1 : -1, sfx = armSfx(sd), pre = wpnPre(), ae = aims.filter((x) => x.side === sd).pop();
      let wc: [string, number, boolean] | null = null, ref = '', cw = 1, wAt: THREE.Vector3 | undefined;
      if (snipe?.side === sd) {
        const d = C[pre + 'Forearm_Aim' + sfx].dur;
        ref = pre + 'Forearm_Hold' + sfx; wc = snipe.t < d ? [pre + 'Forearm_Aim' + sfx, snipe.t / d, true] : [ref, (snipe.t - d) / C[ref].dur, false];
        cw = Math.min(1, snipe.t / d); wAt = aim?.at;
      } else if (ae && ae.t < AIM_T) {
        const d = Math.min(C[pre + 'Palm_Aim' + sfx].dur, AIM_T);
        ref = pre + 'Palm_Hold' + sfx; wc = ae.t < d ? [pre + 'Palm_Aim' + sfx, ae.t / d, true] : [ref, (ae.t - d) / C[ref].dur, false];
        cw = Math.min(1, ae.t / d); wAt = ae.at;
      } else if (armSeq[i]) {
        const q = armSeq[i]!;
        let t = (q.t += real), k = 0;
        while (k < q.names.length - 1 && t > C[q.names[k]].dur) t -= C[q.names[k++]].dur;
        const nm = q.names[k], d = C[nm].dur;
        if (k === q.names.length - 1 && t > d) armSeq[i] = null;
        else { wc = [nm, t / d, true]; ref = nm.replace(/Fire|Lower|Recoil/, 'Hold'); cw = nm.includes('Lower') ? 1 - t / d : 1; wAt = q.at; }
      }
      if (wc && wAt) {
        const wp = emptyPose();
        addClip(wp, anims, wc[0], wc[1], 1, wc[2]); finish(wp, 1);
        const f0 = C[ref].frames[0], rd = new THREE.Vector3(f0[6 * i + 3], f0[6 * i + 4], f0[6 * i + 5]).normalize();
        const tD = wAt.clone().sub(shoulder(sd)).applyQuaternion(inv).normalize();
        const corr = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(rd, tD), cw);
        dir = wp.ua[i].applyQuaternion(corr); foreT.copy(wp.fa[i].applyQuaternion(corr));
        wpnOn[i] = true; wpnCov[i] = wp.cov[i];
        wpnPalm[i] = wc[0].includes('Palm'); wpnClip[i] = [wc[0], wc[2] ? wc[1] : ((wc[1] % 1) + 1) % 1];
      }
    }
    const aw = aim || wpnOn[i] ? 30 : apOn && suit.mode === 'ground' ? 40 : armW; // aiming: the arm snaps up fast; ground clips: stiff, so a stride is not lagged
    for (let k = 0; k < n; k++) {
      for (const [p, v, t, w] of [[a.dir, a.v, dir, aw], [a.fore, a.fv, foreT, aw * 0.6]] as const) {
        v.addScaledVector(t.clone().sub(p), w * w * h).addScaledVector(v, -2 * 0.6 * w * h);
        p.addScaledVector(v, h).normalize();
      }
    }
    a.pivot.quaternion.copy(chestQi).multiply(new THREE.Quaternion().setFromUnitVectors(DOWN, a.dir)); // shoulders ride the chest
    a.elbow.quaternion.setFromUnitVectors(DOWN, a.fore.clone().applyQuaternion(chestQ.clone().multiply(a.pivot.quaternion).invert()));
    handCurl[i] = null;
    if (anims && hand0) {
      const hs = handS[i], sfx = armSfx(i === 0 ? 1 : -1);
      const fist = suit.mode === 'ground' || suit.onGround || suit.mode === 'fall' || suit.mode === 'flip' || suit.slam || hardPose > 0 || chestPose > 0;
      handThr[i] = !!suit.vert || jb.length() > (handThr[i] ? 0.08 : 0.2); // open only while the hand thrusts; hover idle keeps a fist
      const want: HandState = wpnOn[i] && wpnPalm[i] ? 'beam' : fist || (!handThr[i] && suit.mode !== 'cruise') ? 'fist' : 'thrust'; // cruise: always open
      if (!hs.clip && want !== hs.state) { hs.clip = handClip(hs.state, want, sfx); hs.next = hs.state === 'beam' ? 'fist' : want; hs.t = 0; }
      let h;
      if (hs.clip) {
        const d = anims.clips[hs.clip].dur;
        h = handFrame(hs.clip, (hs.t += real) / d, i);
        if (hs.t >= d) { hs.state = hs.next; hs.clip = ''; }
      } else if (wpnOn[i]) h = handFrame(wpnClip[i][0], wpnClip[i][1], i); // the weapon clip's own hand (palm on target, forearm bay)
      else h = handFrame(hs.state === 'thrust' ? (suit.mode === 'cruise' ? 'Cruise_Hand_Open_Thrust' : 'Hand_Open_Thrust') + sfx
        : hs.state === 'beam' ? 'Fist_To_Palm_Aim' + sfx : 'Hand_Close_Thrust' + sfx, 1, i);
      const q1 = new THREE.Quaternion().setFromUnitVectors(h.fa, a.fore); // the clip's hand carried onto the real forearm
      const fd = h.fd.applyQuaternion(q1), pn = h.pn.applyQuaternion(q1);
      pn.addScaledVector(fd, -pn.dot(fd)).normalize();
      const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fd, pn, fd.clone().cross(pn)).multiply(hand0[i]));
      const qE = chestQ.clone().multiply(a.pivot.quaternion).multiply(a.elbow.quaternion).invert();
      rig.hands[i].quaternion.slerp(qE.multiply(R), Math.min(1, real * 20));
      handCurl[i] = h.curl;
    }
    const fistNow = !!anims && (handS[i].clip ? handS[i].next === 'fist' : handS[i].state === 'fist'); // a fist fires no palm plume
    a.f.set(fistNow ? 0 : (0.05 + (suit.vert ? Math.min(jb.length(), 4) * 0.55 : Math.min(jb.length(), 2) * 0.6)) * thrustFeel.plume);
    // Weapon bay: open while this arm aims in sniper mode, folds back in after.
    a.bayS += ((snipe?.side === (i === 0 ? 1 : -1) ? 1 : 0) - a.bayS) * Math.min(1, real * 8);
    a.lid.quaternion.setFromAxisAngle(a.axis, -a.sg * (wpnOn[i] ? wpnCov[i] : 1.75 * a.bayS)); // the clip's lid, else opens up to 100° on the model's hinge
    a.rack.position.x = a.sg * 0.045 * a.bayS;
    if (a.bayS < 0.05) a.fired = false; // reloaded once the bay is shut
    a.rack.visible = a.bayS > 0.05 && !a.fired;
  });
  // Walking: stride phase advances with ground speed; amplitude grows to a run.
  const gSpeed = suit.mode === 'ground' ? Math.hypot(suit.vel.x, suit.vel.z) : 0;
  walkPh += gSpeed * real * (2.4 - 0.9 * runS); // longer strides when running
  walkAmp += ((gSpeed / cfg.runSpeed) * (0.5 + 0.55 * runS) - walkAmp) * Math.min(1, real * 8);
  runS += ((suit.running && suit.mode === 'ground' && gSpeed > cfg.walkSpeed ? 1 : 0) - runS) * Math.min(1, real * 6);
  // Legs: knees a little bent in hover, straight in cruise, crouch on a hard landing,
  // and they lag behind body rotation (swing opposite to the angular velocity).
  const wb = suit.w.clone().applyQuaternion(inv), hoverPose = suit.mode === 'hover';
  hardPose = Math.max(0, hardPose - real);
  softDip = Math.max(0, softDip - real);
  const kneeT = softDip > 0 ? 0.3 + 1.2 * Math.sin((Math.PI * softDip) / 0.45) : hoverPose ? 0.3 : 0.05; // soft: quick knee dip
  const legT = [-kneeT / 2 + THREE.MathUtils.clamp(-wb.x * 0.12, -0.5, 0.5), THREE.MathUtils.clamp(-wb.z * 0.12, -0.4, 0.4), kneeT];
  for (const [li, l] of legs.entries()) {
    // Hard landing: kneel on the left knee (thigh down, shin back), right foot planted forward.
    const t = hardPose > 0 ? (li === 0 ? [0.05, 0, 1.6] : [-1.35, 0, 1.4])
      : suit.mode === 'flip' ? [-1.5, 0, 2.1] // tuck
      : suit.slam ? [li === 0 ? 0.1 : -0.3, 0, 0.25] // feet first, ready to take the hit
      : suit.vClimb ? [0, 0, 0]
      : suit.mode === 'fall' ? [0.3 * (1 - suit.diveS), (li === 0 ? 0.3 : -0.3) * (1 - suit.diveS), 1.1 * (1 - suit.diveS)] // arch: legs spread, knees bent; dive: straight
      : suit.mode === 'ground' && chestPose === 0 && brace < 0.05 ? [-walkAmp * Math.sin(walkPh + li * Math.PI), 0, 0.15 + walkAmp * (0.9 + 1.1 * runS) * Math.max(0, Math.sin(walkPh + li * Math.PI + Math.PI / 2))]
      : legT.map((v, j) => v + brace * [0, li === 0 ? 0.28 : -0.28, 0.35][j] + chestPose * [0.35, 0, 0.2][j]); // brace: feet apart, knees bent; chest beam: legs back
    if (apOn) { // clip leg: thigh / shin directions -> hip pitch, hip roll, knee bend in the pelvis frame
      const hq = rig.root.quaternion.clone().invert(), d = ap.th[li].clone().applyQuaternion(hq);
      const hr = Math.asin(THREE.MathUtils.clamp(d.x, -1, 1)), hp = Math.atan2(-d.z, -d.y);
      const sl = ap.sn[li].clone().applyQuaternion(hq).applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(hp, 0, hr)).invert());
      const kb = Math.max(0, Math.atan2(-sl.z, -sl.y));
      for (const [j, x] of [hp, hr, kb].entries()) t[j] += (x - t[j]) * animW;
      if (suit.mode === 'cruise') t[1] += (li === 0 ? 1 : -1) * CRUISE_LEGS_OUT * animW; // cruise: the clip's legs, spread a little so they do not touch
    }
    t[0] -= lean + runLean * runAxis.x; t[1] -= runLean * runAxis.z; // thighs stay under the body as the torso leans
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) [l.q[j], l.qv[j]] = spring(l.q[j], l.qv[j], t[j], apOn && suit.mode === 'ground' ? 40 : hardPose > 0 || suit.mode === 'flip' ? 16 : 9, h);
    l.hip.rotation.set(l.q[0], 0, l.q[1]);
    l.knee.rotation.set(l.q[2], 0, 0);
    l.f.set(suit.mode === 'ground' || suit.mode === 'fall' ? 0 : (suit.vert ? 0.12 + Math.min(suit.Ffeet.length() / mg, 4) * (suit.vert > 0 ? 0.35 : 0.5) : 0.3 + Math.min(ratio, 4) * 0.4) * thrustFeel.plume); // no feet flame while walking
  }
  // On the ground, bent knees lower the body so the feet stay planted (visual only).
  if (suit.onGround) suitObj.position.y -= 0.4 * THREE.MathUtils.clamp((Math.max(legs[0].q[2], legs[1].q[2]) - 0.3) / 1.3, 0, 1) * (1 - animW);
  if (apOn && suit.onGround) { // clip on the ground: the lowest sole rests on the floor (bob and crouch come from the legs)
    suitObj.updateMatrixWorld(true);
    const floorY = suit.pos.y - cfg.comHeight * suit.up().y;
    const low = Math.min(...legs.map((l) => l.knee.localToWorld(new THREE.Vector3(0, -RIG.shin, 0)).y));
    suitObj.position.y += (floorY - low) * animW;
  }
  // Foot planting (two-bone IK): standing on the ground, each sole is solved onto the floor under its hip, so body
  // lean, the recoil jolt and the crouch bend the knees instead of pushing the feet through or off the floor.
  footIk += ((suit.onGround && hardPose <= 0 && (suit.mode === 'hover' || (suit.mode === 'ground' && gSpeed < 0.3)) ? 1 : 0) - footIk) * Math.min(1, real * 8);
  if (footIk > 0.01) {
    suitObj.updateMatrixWorld();
    const floorY = suit.pos.y - cfg.comHeight * suit.up().y;
    for (const [li, l] of legs.entries()) {
      const hipW = rig.root.localToWorld(l.hip.position.clone());
      const d = rig.root.worldToLocal(new THREE.Vector3(hipW.x, floorY, hipW.z)).sub(l.hip.position);
      d.x += (li === 0 ? 1 : -1) * 0.1 * brace; // braced: feet apart
      const [hx, hz, kb] = legIk(d);
      l.hip.rotation.set(THREE.MathUtils.lerp(l.q[0], hx, footIk), 0, THREE.MathUtils.lerp(l.q[1], hz, footIk));
      l.knee.rotation.set(THREE.MathUtils.lerp(l.q[2], kb, footIk), 0, 0);
    }
  }

  // Ankles: on the ground the sole stays parallel to the floor (in a step's swing the toes hang down); in flight
  // the feet point (cruise, dive, vertical climb). Limited to the model's ankle range (-25..45°).
  const bodyPitch = lean + runLean * runAxis.x;
  for (const [li, l] of legs.entries()) {
    const flat = -(l.hip.rotation.x + l.knee.rotation.x + bodyPitch);
    const swing = suit.mode === 'ground' ? Math.max(0, Math.cos(walkPh + li * Math.PI)) * Math.min(1, walkAmp * 3) : 0;
    const t0 = suit.onGround || suit.mode === 'ground' ? flat * (1 - 0.6 * swing)
      : suit.vClimb ? 0.5 : suit.mode === 'cruise' ? 0.45 : suit.mode === 'fall' ? 0.15 + 0.4 * suit.diveS : 0.2;
    const t = apOn ? t0 + (ap.ank[li] - t0) * animW * (1 - footIk) : t0; // clip ankle while stepping; planted feet stay flat
    ankleS[li] += (THREE.MathUtils.clamp(t, -0.44, 0.79) - ankleS[li]) * Math.min(1, real * 20);
    rig.ankles[li].rotation.set(ankleS[li], 0, 0); // + = toes down
    rig.kneecaps[li].rotation.x = l.knee.rotation.x / 2; // the kneecap slides at half the knee angle
  }
  // Cruise: both feet turn (about the shin) so their soles, and the two plumes, face the same way (the mean of the shins).
  footPar += ((suit.mode === 'cruise' ? 1 : 0) - footPar) * Math.min(1, real * 6);
  for (const l of legs) l.f.group.quaternion.identity();
  if (footPar > 0.01) {
    suitObj.updateMatrixWorld(true);
    const kq = legs.map((l) => l.knee.getWorldQuaternion(new THREE.Quaternion()));
    const dw = kq.map((q) => DOWN.clone().applyQuaternion(q)), avg = dw[0].clone().add(dw[1]).normalize();
    legs.forEach((l, li) => {
      const loc = kq[li].clone().invert().multiply(new THREE.Quaternion().setFromUnitVectors(dw[li], avg)).multiply(kq[li]); // in the knee frame
      const c = new THREE.Quaternion().slerp(loc, footPar);
      l.f.group.quaternion.copy(c);
      rig.ankles[li].quaternion.premultiply(c);
    });
  }
  // Fingers: open palms to aim or fire, relaxed open in flight, fists on a run or bracing for the chest beam.
  const fistMean = [1, -1].map((sd) => { const f = rig.fingers.filter((x) => x.side === sd); return f.reduce((t, x) => t + Math.abs(x.fist), 0) / (f.length || 1) || 1; });
  for (const sd of [1, -1]) {
    const k = sd > 0 ? 0 : 1, aiming = aims.some((x) => x.side === sd) || snipe?.side === sd;
    const t = aiming || (hardPose > 0 && sd < 0) ? 0 : chestPose > 0 ? 0.9 : suit.mode === 'ground' ? 0.35 + 0.65 * runS
      : suit.onGround ? 0.4 : 0.15;
    const hc = handCurl[k], tc = hc !== null ? hc / fistMean[k] : apOn && !aiming ? t + (ap.curl[k] / fistMean[k] - t) * animW : t; // the hand layer's clip, else the body clip's
    curlS[k] += (THREE.MathUtils.clamp(tc, 0, 1) - curlS[k]) * Math.min(1, real * 10);
  }
  for (const f of rig.fingers) f.bone.quaternion.setFromAxisAngle(f.axis, curlS[f.side > 0 ? 0 : 1] * f.fist);

  // Nozzles: the air bends the slow tail; the flame spreads over the ground (roofs only once standing on one).
  const floorN = suit.onGround ? suit.pos.y - cfg.comHeight * suit.up().y : suit.water ? WATER_FLOOR : 0;
  for (const nz of nozzles) { nz.wind.copy(suit.vel).negate(); nz.floorY = floorN; }
  // Thrust buzz: the airframe shivers a little with the feet thrust (not on the ground).
  // At an onset it also sinks against the push for a moment.
  if (!suit.onGround && suit.mode !== 'fall') {
    if (FEEL.on) suitObj.position.add(thrustFeel.vib(tmp, ratio, 3).multiplyScalar(FEEL.bodyVib * (mobile ? FEEL.phone : 1))).addScaledVector(suit.up(), -thrustFeel.dip);
    else suitObj.position.add(tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.006 * Math.min(ratio, 3)));
  }
  // Head look (body frame, on a spring): toward the newest aim, else ahead along the path in cruise, else into the turn.
  const aimH = aims[aims.length - 1], hd = new THREE.Vector3();
  if (aimH) hd.copy(aimH.at).sub(suit.pos).applyQuaternion(inv);
  else if (suit.mode === 'cruise') hd.set(0, 0.7, 1);
  else hd.set(THREE.MathUtils.clamp(wb.y * 0.35, -0.6, 0.6), -0.1, 1);
  hd.normalize();
  if (hd.z < 0.3) hd.z = 0.3, hd.normalize(); // the neck cannot turn all the way round
  head.quaternion.slerp(chestQi.clone().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), hd)), Math.min(1, real * 7)); // look in the body frame; the head rides the chest
  rig.sync(suit.onGround || suit.mode === 'ground' ? suit.pos.y - cfg.comHeight * suit.up().y : undefined); // the model's skeleton follows the rig
  rig.flaps(airbrake.u);

  // Trail from the feet.
  const feet = tmp.copy(DOWN).multiplyScalar(cfg.comHeight).applyQuaternion(suit.q).add(suit.pos).clone();
  // Vapour trails off both hands and feet, in cruise only (strength by speed and load).
  const vap = suit.mode === 'cruise' ? vapourStrength(speed, Math.abs(suit.pullG)) : 0;
  [...rig.hands, ...rig.ankles].forEach((b, k) => fx.trails.set(k, b.getWorldPosition(tmp), vap));

  // Chase camera: spring-damper on the offset from the suit, so speed adds no lag distance.
  // Hover: the body turns first, the camera swings after it (trails the body's facing). Cruise follows velocity.
  const cruise = suit.mode === 'cruise';
  const face = new THREE.Vector3(0, 0, 1).applyQuaternion(suit.q);
  // Tumble, slam and the hard-landing stun: the camera ignores the body's spin (keeps the travel heading) and eases in.
  const settling = suit.mode === 'flip' || suit.slam || suit.stun > 0;
  const bodyYaw = suit.mode === 'ground' && !settling ? suit.look : cruise || settling || suit.mode === 'fall' || Math.hypot(face.x, face.z) < 0.2 ? suit.heading : Math.atan2(face.x, face.z);
  dragS += ((lookId !== -1 && !cruise ? 1 : 0) - dragS) * Math.min(1, real * 6);
  // Steep cruise climb past 70 deg, the vertical climb, and a loop until the nose points down again:
  // sit low and off to the side like a wingman instead of trailing under the feet.
  const vyN = suit.vel.y / Math.max(speed, 1), inverted = Math.cos(suit.bank) < 0;
  const climbWant = cruise && (suit.vClimb || (!inverted && vyN > Math.sin(70 * Math.PI / 180)) || (inverted && vyN > 0 && suit.pullG > 1)) ? 1 : 0;
  if (!paused) climbS += (climbWant - climbS) * Math.min(1, real * 2);
  if (!paused) vcS += ((suit.vClimb ? 1 : 0) - vcS) * Math.min(1, real * 1.5);
  if (!paused && suit.vClimb) camYaw += 0.3 * real; // vertical climb: the camera slowly circles the rising suit
  // Cruise: the camera yaw holds through the wingman phase and while inverted (the heading flips 180 deg over the top),
  // then swings back smoothly. Ground: locked to the view direction (suit.look), whatever way the body runs.
  const yawK = cruise ? (climbS > 0.02 || inverted ? 0 : Math.min(1, real * 4)) : suit.mode === 'ground' && lookId === -1 ? 1 : Math.min(1, real * 6);
  const dYaw = paused ? 0 : Math.atan2(Math.sin(bodyYaw - camYaw), Math.cos(bodyYaw - camYaw)) * yawK;
  camYaw += dYaw;
  if (!cruise) { camOff.applyAxisAngle(Y, dYaw); camVel.applyAxisAngle(Y, dYaw); } // hover: orbit with camYaw, no chord cut past the suit
  const back = cruise ? suit.vel.clone().normalize().negate() : new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  // Drama: cruise goes wide-angle for speed; hard maneuvers (high g, fast rotation) narrow the FOV
  // and pull back (dolly zoom) to flatten depth; hover sits closer.
  const manWant = THREE.MathUtils.clamp((suit.gLoad - 1.5) / 5 + suit.w.length() / 4, 0, 1);
  if (!paused) man += (manWant - man) * Math.min(1, real * 4);
  const walk = suit.mode === 'ground';
  const baseFov = cruise ? 75 + Math.min(speed, 90) * 0.2 : walk ? 60 + 14 * runS : 55 + Math.min(speed, 20) * 0.3; // running: wide angle
  if (!paused) snipeS += ((snipe || snipeHold > 0 ? 1 : 0) - snipeS) * Math.min(1, real * (snipe ? 9 : 5)), snipeT += ((snipe ? Math.min(snipe.t / 1.5, 1) * 4 + (snipeLock !== null ? 3 : 0) : 0) - snipeT) * Math.min(1, real * 8);
  fovS += (baseFov - 30 * man - fovS) * Math.min(1, real * 3);
  const fovView = fovS + (SNIPE_FOV - snipeT - fovS) * snipeS; // sniper: narrower, closing in slowly and a notch more on a lock; the aiming arm stays at the frame edge
  const dolly = Math.tan(Math.PI / 6) / Math.tan((fovS * Math.PI) / 360); // keeps the suit size as FOV changes
  // Lead framing: the suit drifts off-center so there is open space toward the turn / sideways motion.
  const rightV = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw)); // from heading (cruise) / camera yaw (hover): stays valid in steep climbs
  const viewYaw = suit.mode === 'ground' ? suit.look : suit.heading, turnRate = Math.atan2(Math.sin(viewYaw - lastHeading), Math.cos(viewYaw - lastHeading)) / Math.max(real, 1e-3);
  lastHeading = viewYaw;
  const leadWant = THREE.MathUtils.clamp(-turnRate * 0.8 + (cruise || suit.mode === 'ground' ? 0 : suit.vel.dot(rightV) * 0.15), -1, 1);
  if (!paused) lead += (leadWant - lead) * Math.min(1, real * 2);
  // Hover: close behind the suit, ~1.8 m at rest out to 7 m at speed. Cruise: 7 m scaled by the dolly zoom.
  // Walking: thighs up in frame (~3 m); running: further out (~4.5 m).
  const camB = BRAKE_CAM.on && !calmMotion && (cruise || suit.mode === 'hover') ? Math.min(airbrake.s, 1) * (1 - atkS) : 0; // airbrake open: closer and higher; the attack camera has its own framing
  if (!paused) brakeCam += (camB - brakeCam) * Math.min(1, real * (camB > brakeCam ? BRAKE_CAM.in : BRAKE_CAM.out));
  const dist0 = cruise ? 7 * dolly : walk ? 3 + 1.5 * runS : THREE.MathUtils.clamp((1.8 + 5.2 * Math.min(speed / 20, 1)) * dolly, 1.7, 7);
  const bcNear = (innerWidth > innerHeight && innerHeight < BRAKE_CAM.wideHeight ? BRAKE_CAM.nearWide : BRAKE_CAM.near) * brakeCam;
  const dist = Math.max(Math.min(dist0, BRAKE_CAM.minDist), dist0 * (1 - bcNear));
  const want = back.clone().multiplyScalar(dist).add(new THREE.Vector3(0, BRAKE_CAM.up * brakeCam + (cruise ? 1.5 * dolly * (1 - bcNear) : 0.22 + Math.max(0, dist - 2) * 0.15 + (suit.mode === 'fall' ? 0.7 * dist : 0)), 0)) // hover: eye level up close; free fall: above, looking down
    .addScaledVector(rightV, cruise ? 0 : (walk ? 0.55 * THREE.MathUtils.clamp((3 - dist) / 2, 0, 1) : 0) + 0.5 * dragS) // walking close in: over the right shoulder; drag turn: further aside
    // Steep climb, loop, vertical climb: one wingman spot ~3 m to the side, 1 m above (one target, so the hand-over is smooth).
    .lerp(new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw)).addScaledVector(rightV, 3).addScaledVector(Y, 1), Math.max(climbS, vcS));
  // Attack camera: looks at the target and keeps what fires in the picture. Hand beam: body cam at the firing shoulder (below);
  // chest beam: the upper body from behind, creeping in with the charge.
  // The way to the target (`atkDir`) and the shoulder (`atkSideS`) are eased: a new target or the other hand is no jump.
  const aimNow = aims[aims.length - 1], chestCam = chestT > 0 || (atkChest && atkHold > 0);
  if (aimNow) { atkAt.copy(alive(aimNow.i) ? enemies[aimNow.i] : aimNow.at); atkSide = aimNow.side; atkHold = cruise ? 0.6 : 1; atkChest = false; }
  else if (chestT > 0) { // no lock: straight on, where the view was at the press
    if (!atkChest || chestT <= real * 1.5) camera.getWorldDirection(chestDir);
    atkChest = true; if (chestAt) atkAt.copy(chestAt); else atkAt.copy(suit.pos).addScaledVector(chestDir, 100);
  }
  if (!paused) atkHold = Math.max(0, atkHold - real);
  const atkOn = !fpv && !settling && !snipe && !snipeHold && (cruise || suit.mode === 'hover' || suit.mode === 'ground') && (atkHold > 0 || chestCam);
  const toT = atkAt.clone().sub(suit.pos).normalize();
  if (!paused) {
    if (atkS < 0.02) atkDir.copy(toT), atkSideS = atkSide, chestS = chestCam ? 1 : 0; else { easeDir(atkDir, toT, 1 - Math.exp(-real * SHOTCAM.dirRate)); atkSideS += (atkSide - atkSideS) * Math.min(1, real * SHOTCAM.sideRate); chestS += ((chestCam ? 1 : 0) - chestS) * Math.min(1, real * 6); }
    for (let t = real, w = atkOn ? 17 : 7; t > 1e-6; t -= 1 / 120) { const h = Math.min(t, 1 / 120); atkV += (w * w * ((atkOn ? 1 : 0) - atkS) - 2 * w * atkV) * h; atkS = THREE.MathUtils.clamp(atkS + atkV * h, 0, 1); } // in quickly, out softly, no jerk at either end
  }
  if (atkS > 0.001) {
    const side = atkDir.clone().cross(Y).normalize(), load = chestT > 0 ? Math.min(chestT / CHEST_T, 1) : 0;
    // Until the body cam below takes over (hand beam), a close spot behind the suit; the chest beam keeps this one: the upper body from behind.
    const hand = atkDir.clone().multiplyScalar(-0.75).addScaledVector(side, -0.5 * atkSideS).addScaledVector(Y, 0.35);
    const chest = atkDir.clone().multiplyScalar(-1.25 - 0.35 * (1 - load)).addScaledVector(side, 0.3).addScaledVector(Y, 0.34);
    want.lerp(hand.lerp(chest, chestS), atkS);
  }
  const k = settling ? 8 : 40; // settling: soft follow into the hover framing
  for (let t = real; t > 1e-6; t -= 1 / 60) { // sub-stepped so a slow frame cannot throw the spring off
    const h = Math.min(t, 1 / 60);
    camVel.addScaledVector(want.clone().sub(camOff), k * h).addScaledVector(camVel, -2 * Math.sqrt(k) * h);
    camOff.addScaledVector(camVel, h);
  }
  camera.position.copy(suit.pos).add(camOff);
  // Hand beam = body cam, like a first-person shooter: behind, above and a little outside the firing shoulder, so the arm and
  // its hand run into the picture towards the target. The other hand: over the head to that shoulder.
  bodyCam = THREE.MathUtils.smoothstep(atkS, 0, 0.9) * (1 - chestS) * (fpv ? 0 : 1);
  for (const b of palmBeams) b.close = bodyCam;
  if (bodyCam > 0.001) {
    const right = atkDir.clone().cross(Y).normalize(), over = 1 - atkSideS * atkSideS;
    camera.position.lerp(shoulder(-1).lerp(shoulder(1), (atkSideS + 1) / 2).addScaledVector(atkDir, -0.58 - 0.5 * over).addScaledVector(right, -0.45 * atkSideS).addScaledVector(Y, 0.07 + 0.4 * over), bodyCam);
  }
  const att = attitude();
  landShake = Math.max(0, landShake - real);
  brakeFlash = Math.max(0, brakeFlash - real);
  const shake = Math.max(0, (speed - 40) / 50) * 0.05 + landShake * 0.5;
  camera.position.add(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, 0).multiplyScalar(shake));
  // Cruise: follow half of the bank so the horizon does not spin.
  if (cruise) {
    // Tilt the horizon up to 45 deg with the bank (sin keeps it continuous through full rolls).
    const fwd = suit.vel.clone().normalize(), left = new THREE.Vector3().crossVectors(Y, fwd).normalize();
    const b = new THREE.Vector3(0, 0, -1).applyQuaternion(suit.q);
    // Barrel roll: the horizon holds (the camera does not roll with it); afterwards it eases to the bank.
    if (!suit.rollArmed && !paused) camTilt += ((Math.PI / 4) * Math.sin(Math.atan2(-b.dot(left), b.dot(Y))) - camTilt) * Math.min(1, real * 8);
    const t = camTilt;
    camera.up.copy(Y).multiplyScalar(Math.cos(t)).addScaledVector(left, -Math.sin(t));
  } else camera.up.copy(Y);
  const lookP = suit.pos.clone().addScaledVector(back, -2).addScaledVector(rightV, lead * (cruise ? 2 : 1.2 * (1 - dragS))).add(new THREE.Vector3(0, (cruise ? 0 : 0.22) + BRAKE_CAM.low * brakeCam, 0));
  if (atkS > 0.001) { // view held on the target
    const d0 = lookP.clone().sub(camera.position).normalize(), d1 = atkDir.clone().multiplyScalar(Math.max(20, atkAt.distanceTo(suit.pos))).add(suit.pos).sub(camera.position).normalize();
    lookP.copy(camera.position).add(d0.lerp(d1, atkS));
  }
  if (Math.max(climbS, vcS) > 0.01) lookP.lerp(suit.pos, Math.max(climbS, vcS)); // wingman: look straight at the suit
  camera.lookAt(lookP);
  // Weight of thrust: the camera lags the suit's acceleration. It moves along its own axes after the look-at, so the view
  // direction (and with it the aim) does not change. Off for calm motion and wherever another camera frames the shot.
  const feelGate = calmMotion || settling || fpv || suit.mode === 'ground' ? 0 : (1 - atkS) * (1 - snipeS) * (1 - Math.max(climbS, vcS)) * (stance > 0 ? 0 : 1);
  if (!paused) thrustFeel.camera(real * ts, camera.quaternion, camOff.length(), feelGate, brakeCam);
  if (feelGate > 0 || Math.abs(thrustFeel.back) > 1e-3) {
    const e = tmp.set(thrustFeel.side, thrustFeel.up, thrustFeel.back).add(thrustFeel.vib(tmp2, ratio).multiplyScalar(suit.onGround ? 0 : feelGate * FEEL.camVib * (mobile ? FEEL.phone : 1))).applyQuaternion(camera.quaternion);
    e.y = Math.max(e.y, Math.min(0, floorN + 0.35 - camera.position.y)); // never sinks into the floor
    camera.position.add(e);
  }
  if (snipeS > 0.01 && !fpv) { // sniper, keeping the view direction: body cam behind and above the aiming shoulder,
    // a little outside it, so the aiming arm and the open bay on its outer side sit low at the side of the frame.
    const d = camera.getWorldDirection(new THREE.Vector3()), at = attitude();
    const side = d.clone().cross(at.up).normalize().multiplyScalar(snipeSide);
    camera.position.lerp(suit.pos.clone().addScaledVector(d, -0.9).addScaledVector(side, -0.55).addScaledVector(at.up, 0.25), snipeS);
    camera.lookAt(camera.position.clone().add(d));
    camera.rotateY(snipeYaw * snipeS); camera.rotateX(snipePitch * snipeS); // fine aim from the FIRE button drag
  }
  // Kick of a shot and push-in of a charge (shotcam.ts), on top of whichever camera frames it.
  const kickOn = !calmMotion && !settling, ph = mobile ? SHOTCAM.phoneRumble : 1;
  if (!paused) {
    const a = aims.find((x) => x.t < AIM_T), load = chestT > 0 && !chestFired ? chestT / CHEST_T : a ? a.t / AIM_T : 0;
    shotCam.step(real, Math.min(load, 1), chestT > 0 ? 'chest' : 'palm', snipe || atkS > 0.5 || !detected.size ? 0 : Math.min(1, Math.max(...detected.values()) / LOCK_TIME));
  }
  if (kickOn && !fpv) {
    const e = shotCam.offset(tmp, ph).applyQuaternion(camera.quaternion);
    e.y = Math.max(e.y, Math.min(0, floorN + 0.35 - camera.position.y));
    camera.position.add(e);
  }
  // Out of the walls (camwall.ts): only the position moves, so the aim stays put; the climb camera looks back at the suit.
  if (!fpv) {
    gatherWalls(suit.pos, real);
    camWalls.floor = suit.water ? WATER_FLOOR : 0;
    if (camWalls.update(paused ? 0 : real, suit.pos, camera.position, (1 - snipeS) * (1 - atkS)) && Math.max(climbS, vcS) > 0.01) camera.lookAt(tmp.copy(lookP).lerp(suit.pos, Math.max(climbS, vcS)));
    rig.fade(camWalls.fade(real, camera.position, tmp.set(0, 0.25, 0).applyQuaternion(suit.q).add(suit.pos), tmp2.set(0, -1.3, 0).applyQuaternion(suit.q).add(suit.pos), 1 - 0.55 * Math.max(snipeS, atkS))); // (the aiming cameras are close on purpose)
  } else if (camWalls.alpha !== 1) { camWalls.reset(); rig.fade(1); }
  if (fpv) { // first person: eyes just ahead of the visor, looking along the pilot nose (on the ground: along the view)
    const nose = suit.mode === 'ground' ? new THREE.Vector3(Math.sin(suit.look), 0, Math.cos(suit.look)) : att.nose;
    camera.position.copy(suit.pos).addScaledVector(att.up, cruise ? 0.25 : 0.2).addScaledVector(nose, cruise ? 0.45 : 0.2);
    camera.up.copy(att.up);
    camera.lookAt(camera.position.clone().add(nose));
  }
  // View tilt holds while hovering hands-off; any stick/trigger input or cruise eases it back to level.
  // Ground: the right stick y tilts the view (held). Otherwise the tilt holds while hovering hands-off.
  if (suit.mode === 'ground') lookPitch = THREE.MathUtils.clamp(lookPitch + inp.ry * 1.8 * real, -1.2, 1.2);
  else if (lookId === -1 && !snipe && !snipeHold && (cruise || atkS > 0.5 || Object.values(inp).some((v) => v !== 0))) lookPitch *= Math.max(0, 1 - real * 6);
  if (lookPitch) camera.rotateX(lookPitch);
  if (!paused) { // lean towards the falling drone, right and up angles in the view
    const e = kickOn && !fpv && killAt && killT < KILL.look ? tmp.copy(killAt).sub(camera.position).applyQuaternion(tmpQ.copy(camera.quaternion).invert()) : null;
    const off = e ? Math.atan2(Math.hypot(e.x, e.y), -e.z) : 9, g = e && off < KILL.reach && off > 1e-3 ? Math.min(off * 0.6, KILL.turn) / Math.hypot(e.x, e.y) : 0;
    const f = Math.min(1, real * (g ? 6 : 4)); killYaw += ((e ? -e.x * g : 0) - killYaw) * f; killPitch += ((e ? e.y * g : 0) - killPitch) * f;
  }
  if (Math.abs(killYaw) + Math.abs(killPitch) > 1e-4 && !fpv) { camera.rotateY(killYaw); camera.rotateX(killPitch); }
  if (kickOn) { const [p, y, z] = shotCam.turn(ph), g = fpv ? 0.6 : 1; camera.rotateX(p * g); camera.rotateY(y * g); camera.rotateZ(z * g); }
  camera.fov = THREE.MathUtils.lerp(fovView, BODY_FOV, bodyCam) + thrustFeel.fov * feelGate * (1 - man) + (kickOn ? shotCam.fov * (1 - 0.5 * snipeS) : 0); // the kick of an onset; hard g narrows the view instead
  // Hover: the suit sits at the left third of the screen (view window shifted by 1/6 of the width).
  if (!paused) sideS += ((suit.mode === 'hover' && !fpv && snipeS < 0.01 && atkS < 0.01 ? 1 : 0) - sideS) * Math.min(1, real * 3);
  if (sideS > 0.001) camera.setViewOffset(innerWidth, innerHeight, (innerWidth / 6) * sideS, 0, innerWidth, innerHeight); else camera.clearViewOffset();
  camera.updateProjectionMatrix();

  if (dbgGroup.visible) {
    const s = 2 / mg, hands = [0.3, -0.3].map((x) => new THREE.Vector3(x, -0.65, 0).applyQuaternion(suit.q).add(suit.pos));
    setArrow(dbg.JL, hands[0], suit.JL, s * 5);
    setArrow(dbg.JR, hands[1], suit.JR, s * 5);
    setArrow(dbg.FL, hands[0], suit.FL, s * 5);
    setArrow(dbg.FR, hands[1], suit.FR, s * 5);
    setArrow(dbg.feet, feet, suit.Ffeet, s);
    setArrow(dbg.vel, suit.pos, suit.vel, 0.2);
  }

  drawHud(att.pitch, att.roll, suit.mode === 'ground' ? (360 - ((suit.look * 57.3) % 360)) % 360 : att.hdg,
    [(speed * 3.6).toFixed(0), `G ${suit.gLoad.toFixed(1)}`, `T ${ratio.toFixed(2)}`],
    [suit.pos.y.toFixed(1), `VS ${suit.vel.y.toFixed(1)}`]);
  drawTargets();
  feel(now, ratio, speed);
  // Speed: streaks rush past the camera along the relative wind, and the screen edges wash out, from ~110 km/h.
  const sp = THREE.MathUtils.clamp((speed - 30) / 70, 0, 1);
  (streaks.material as THREE.LineBasicMaterial).opacity = 0.45 * sp;
  streaks.visible = sp > 0.01 && !paused;
  if (streaks.visible) {
    const vc = suit.vel.clone().applyQuaternion(camera.quaternion.clone().invert());
    const pa = streaks.geometry.attributes.position as THREE.BufferAttribute;
    streakP.forEach((p, i) => {
      p.addScaledVector(vc, -real * ts);
      if (p.z > 1 || p.z < -70 || Math.abs(p.x) > 8 || Math.abs(p.y) > 8) streakSpawn(p, vc);
      pa.setXYZ(2 * i, p.x, p.y, p.z);
      pa.setXYZ(2 * i + 1, p.x - vc.x * 0.05, p.y - vc.y * 0.05, p.z - vc.z * 0.05); // tail upstream, longer when faster
    });
    pa.needsUpdate = true;
  }
  speedFx.style.opacity = String(0.6 * sp);
  fx.update(paused ? 0 : real * ts, camera);
  if (city) {
    // Sun on the suit: dimmed in the shadow of a building, over ~0.15 s.
    const lit = city.sunAt(suit.pos);
    sunK += (lit - sunK) * Math.min(1, real * 7);
    sun.intensity = 0.35 + 2.75 * sunK; hemi.intensity = 0.75 + 0.35 * sunK;
    const floor = suit.obstacles.reduce((f, b) => (Math.abs(suit.pos.x - b.x) < b.hx && Math.abs(suit.pos.z - b.z) < b.hz && b.h <= suit.pos.y ? Math.max(f, b.h) : f), 0);
    city.update(paused ? 0 : real * (slow ? 0.25 : 1), camera, suit, suit.pos.y - cfg.comHeight - floor, suitObj);
  }
  drones.draw(alive, camera, paused ? 0 : real * ts, now / 1000, renderer.domElement.height, city ? sun.intensity / 3.1 : 1, city?.sunAt);
  renderer.render(scene, camera);

  frames++;
  if (now - hudT > 250) {
    fps = Math.round((frames * 1000) / (now - hudT));
    frames = 0;
    hudT = now;
    const tilt = Math.round(Math.acos(Math.min(1, suit.up().y)) * 57.3);
    const ang = cruise
      ? `BANK ${Math.round(att.roll * 57.3)}° PITCH ${Math.round(att.pitch * 57.3)}°`
      : `TILT ${tilt}°`;
    const cr = suit.mode === 'cruise' ? ` THR ${suit.throttle >= 0 ? '+' : ''}${suit.throttle.toFixed(1)}${suit.pitchLatch ? ' LATCH' : ''}` : '';
    hud.textContent = `${suit.vClimb ? 'VCLIMB' : suit.mode.toUpperCase()}${cr}${brakeFlash > 0 ? ' BRAKE' : ''}${paused ? ' PAUSED' : ''}${slow ? ' x0.25' : ''}${snipe ? ' SNIPER' : ''}${fpv ? ' FPV' : ''} | ${ang} | ${source} | ${fps} fps`;
  }
}
requestAnimationFrame(frame);
