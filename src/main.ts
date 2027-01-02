// Render, camera, HUD, feel (audio/haptics) and test tools. Physics lives in src/flight/.
import { flightPath, pin } from './hudmarks';
import { HOURS, isHour, ORDER, type Hour } from './city/times';
import { CourseView } from './course';
import { Settings } from './settings';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRig, loadSuit, RIG } from './suitModel';
import { FIRST, isColour, setPolish, setPaint, type Which } from './paint';
import { power, setReactors } from './reactors';
import { TwistView } from './twistview';
import { Film } from './film';
import { CheckView } from './checkview';
import { FIRST as FIRST_FLIGHT } from './firstflight';
import { descent, sceneOf, DOWN as HOMEWARD } from './scenes';
import { courseOf } from './race';
import { LOUD, loudness, type Moment, Music, scoreFor } from './music';
import { FLAME } from '../effect/thrust';
import { FLAMES, REACTORS, wear } from './rewards';
import { GhostView } from './ghostview';
import { PaintUI } from './paintui';
import { armed, RaceUI } from './raceui';
import { Story } from './storyui';
import type { Sky } from './sky/sky';
import { airspeed, BASE, blow, boxesOf, CONE, FLOOR, FLOW, HOME, jets, SEA, send, skinOf, step as jetStep } from './sky/craft';
import { MapUI } from './mapui';
import { JAM, RULE } from './rules';
import { DELIVER } from './railjobs';
import { Pings } from './ping';
import { BackJet, CRUISE_FAN, PLATE } from './backjet';
import { bendArm, Carry, Grip, type Hold, type Load, Push } from './haul';
import { isLevel, LEVEL_NAMES, LEVELS, level, setLevel } from './level';
import { FIRST_MOOD, MOOD, skiesOf, skyName } from './moods';
import { at as railAt, STATION } from './canyon/line';
import { traffic as trainNow } from './canyon/train';
import { HOME as HOMES, LocalDrones, manner } from './drones/local';
import { JobView } from './jobview';
import { canyonLand, createCanyon, type Place } from './canyon/canyon';
import { den, MOUTH, over as overCave } from './canyon/cave';
import { loadCave } from './canyon/cavepicture';
import { COMB } from './canyon/comb';
import { CombView } from './combview';
import { ride, traffic } from './canyon/train';
import { SITES, survey } from './ruins/sites';
import { createRuins, ruinsPlan } from './ruins/ruins';
import { addClip, emptyPose, finish, loadAnims, matchPhase, matchTime, type Anims } from './anims';
import { Airbrake, BRAKE_CAM } from './airbrake';
import { CAM_WALL, CameraWalls, type Solid } from './camwall';
import { isPadLevel, padFeel } from './padcurve';
import { FEEL, steadyRumble, ThrustFeel } from './feel';
import { Sound } from './sound';
import GUI from 'three/examples/jsm/libs/lil-gui.module.min.js';
import { cfg, DT } from './flight/config';
import { PcPilot } from './pckeys';
import { PcUI } from './pcui';
import { desk, takeMouse, fireStick, gamepad, muteTakeoff, padDpad, padHeld, padKind, padPressed, readInput, recenterTouch, setupTouch, source, takeCancel, weaponTouch } from './input';
import { armThrottle, HEAD, type Input, over, Suit, WATER_FLOOR, ZERO_INPUT } from './flight';
import { type Drill, type Gate, type Kind, type Mission, mission, stage, type Start } from './missions';
import { Training } from './onboarding';
import { Effects, Kind as Puff, Nozzle, SMOKE_SLOTS, vapourStrength } from '../effect';
import { createCity, softToneMapping, type CityInput } from './city/city';
import { Eye, glowInAlpha, Post } from './city/post';
import { isWeather, WEATHER, type Weather } from './city/weather';
import { LITE, nextStep, slower, OLD, PHONE, PixelTuner, remembered, SlowWatch, STEPS } from './city/auto';
import { readCity } from './city/data';
import { StayView } from './stayview';
import { BALL, squareBoxes, STEPS3 } from './city/squareplan';
import { Drones, FILMS, HillWorld, LandWorld, World } from './drones';
import { PadUI } from './padui';
import { type ArmWay, armWay, lay, type Look, lookW, mirrored, pick, toward } from './variety';
import { MoveCam, place } from './movecam';
import { plainShadow } from './plainshape';
import { Bench, mapOfSpot } from './bench';
import { BodyMotion, FootLock, shoulderGive, Weight, WEIGHT } from './body';
import { easeDir, SHOTCAM, ShotCam } from './shotcam';
import './style.css';

const mobile = matchMedia('(pointer: coarse)').matches;

// Look of the Manhattan map: 'lite' / 'low' / 'high' = the city (src/city/), 'old' = plain grey boxes. From ?gfx=, the tuning panel, or
// 'auto': by device, then a step down (STEPS) whenever frames stay slow. The step is remembered for three days.
const params = new URLSearchParams(location.search);
const mapName = (['blocks', 'canyon', 'ruins', 'sky'] as const).find((m) => m === (params.get('map') ?? mapOfSpot(params.get('spot')))) ?? 'manhattan', MAPS: [string, string][] = [['manhattan', '뉴욕'], ['canyon', '협곡'], ['ruins', '폐허 도시'], ['sky', '고고도'], ['blocks', '연습장']];
/** Maps without lessons. */
const wild = mapName === 'canyon' || mapName === 'ruins' || mapName === 'sky';
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const gfxAsked = params.get('gfx') ?? store.get('gfx') ?? 'auto', gfxAuto = mapName !== 'blocks' && !['lite', 'low', 'high', 'old'].includes(gfxAsked);
let gfxStep = mapName === 'blocks' || gfxAsked === 'old' ? OLD : gfxAsked === 'low' ? PHONE : gfxAsked === 'lite' ? LITE : gfxAsked === 'high' ? 0 : remembered(store.get('gfxStep4'), Date.now()) ?? (mobile ? PHONE : 0);
// If the browser itself died within seconds of the last two starts (out of memory on a small phone), start a step lower.
if (gfxAuto && STEPS[gfxStep].look !== 'old') {
  const died = +(store.get('gfxBoot') || 0); // starts in a row that ended within seconds; one alone can be a quick reload or a closed app
  if (died >= 2) { gfxStep = nextStep(gfxStep); store.set('gfxStep4', `${gfxStep}:${Date.now()}`); }
  store.set('gfxBoot', String(died >= 2 ? 1 : died + 1));
  addEventListener('pagehide', () => store.set('gfxBoot', ''));
  addEventListener('visibilitychange', () => { if (document.hidden) store.set('gfxBoot', ''); });
}
if (wild && STEPS[gfxStep].look === 'old') gfxStep = LITE; // has no old look
/** The old look, chosen or fallen back to. */
let old = STEPS[gfxStep].look === 'old';
const fixedPx = mapName === 'blocks' || (gfxAsked === 'old' && !wild);
const tuner = new PixelTuner(STEPS[gfxStep].px, STEPS[gfxStep].min, Math.min(devicePixelRatio, STEPS[gfxStep].max));
const pixels = () => Math.min(devicePixelRatio, fixedPx ? 2 : tuner.px);

// --- Scene ---
// Log depth: with a 0.1 m near plane the plain depth buffer could not separate the map from the base ground 0.3 m below
// (or overlapping building boxes) past ~700 m, so they flickered.
const renderer = new THREE.WebGLRenderer({ antialias: old, logarithmicDepthBuffer: true, reversedDepthBuffer: !old && params.get('depth') !== 'log' });
// Reversed depth (2027-01-02) wherever the browser has it: as exact as log depth, but no shader has to write its depth, so the graphics card skips what is
// hidden and smooths edges from one depth a point. Needs float depth (post.ts). Else log depth as before; `?depth=log` forces that.
(THREE.Camera.prototype as unknown as { updateProjectionMatrix(): void }).updateProjectionMatrix = () => {}; // three asks for it on the plain cameras of full-screen passes too; the real ones have their own
renderer.setPixelRatio(pixels());
if (!old) { softToneMapping(renderer); glowInAlpha(); } // rolls off the sun and its glints, leaves other colors as they are
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
/** Bright light that bleeds, the eye that gets used to it. Not for the old look. */
const post = old ? null : new Post(renderer, STEPS[gfxStep].look === 'lite' ? 2 : 4), eye = new Eye();
const scene = new THREE.Scene();
/** Color of the far air: fog, and what smoke, spray and dust fade into. */
const sky = new THREE.Color(0x9fb4c8);
scene.background = sky;
scene.fog = new THREE.Fog(sky, 200, 1800);
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, mapName === 'canyon' || mapName === 'sky' ? 20000 : 6000); // far: sniper locks out to 5 km
const hemi = new THREE.HemisphereLight(0xffffff, 0x445544, 2.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.position.set(100, 200, 50);
scene.add(sun, sun.target);
const lampLights = old ? [] : [0, 1].map(() => { const l = new THREE.PointLight(0xffc48c, 0, 26, 2); scene.add(l); return l; }); // the two street lamps nearest to the suit
/** The suit's shadow on itself (arms on the body, one leg on the other): the light goes with it, only the suit takes part. On the city: city.ts. */
function selfShadow() {
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.002; sun.shadow.normalBias = 0.012; sun.shadow.radius = 2;
  const c = sun.shadow.camera; c.left = c.bottom = -1.5; c.right = c.top = 1.5; c.near = 1; c.far = 20; c.updateProjectionMatrix();
  suitObj.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) { o.castShadow = o.receiveShadow = true; if (!params.has('fullshade')) plainShadow(o as THREE.Mesh, 0.02); } }); // (the shadow from a plainer shape: nobody sees the difference, and it is half of what the suit costs)
}
// Studio reflections for the suit's metal (Lambert world materials ignore it).
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(camera); // camera children (speed streaks) render
// Effect pack (effect/): thrust nozzles, beams, vapour trails and cone, missile smoke, dust, spray, explosions. The only
// source of effects here: nothing in this file draws a second version of one. fx.update runs just before render.
const fx = new Effects(scene, { quality: mobile ? 'low' : 'high', seed: 1 });

// World: 4 km ground, grid, instanced box buildings (collide: roofs are floors, walls scrape or crash).
const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: 0x5d6b55 }));
ground.rotation.x = -Math.PI / 2;
const gridLines = new THREE.GridHelper(4000, 200, 0x333333, 0x4a5545);
scene.add(ground, gridLines);
type Building = { x: number; z: number; hx: number; hz: number; h: number; y0?: number };
const buildings: Building[] = [];
// Map: Manhattan (OpenStreetMap buildings as boxes, roads / parks / water on the ground texture; scripts/osm2bin.py, osm2ground.py),
// or ?map=blocks (procedural). M toggles.
/** Road graph for ground targets (Manhattan only): node x / z, neighbours. */
const road = { x: [] as number[], z: [] as number[], adj: [] as number[][] };
let waterAt = (_x: number, _z: number) => false;
/** Time of day: ?time=, else the one chosen last. */
const HOME_MOOD = FIRST_MOOD[mapName] ?? FIRST_MOOD.manhattan, OWN = mapName === 'canyon' || mapName === 'ruins' || mapName === 'sky' ? `.${mapName}` : ''; // every map keeps its own
let hour: Hour = [params.get('time'), store.get(`hour${OWN}`)].find(isHour) ?? HOME_MOOD[0], setHour = (h: Hour) => { store.set(`hour${OWN}`, h); lent = null; relight(h, weather); };
let weather: Weather = [params.get('weather'), store.get(`weather${OWN}`)].find((w): w is Weather => isWeather(w) && skiesOf(mapName).includes(w)) ?? HOME_MOOD[1], setWeather = (w: Weather) => { store.set(`weather${OWN}`, w); lent = null; relight(hour, w); }, wetSkin = () => {};
let city: Place | null = null, buildCity = async () => {}, oldLook = () => {};
/** The canyon's land: hills instead of flat ground at 0. */
const within = { now: false }; // he is in the cave base: its floor is the ground there
const land = mapName === 'canyon' ? (await Promise.all([canyonLand(), loadCave()]))[0] : null, hills = mapName === 'ruins' ? (await ruinsPlan()).land : null, terra = land ?? hills, landY = (x: number, z: number) => (within.now && overCave(x, z) ? MOUTH.y : terra ? terra.at(x, z) : 0); // terra: uneven ground of either kind
let mapPicture: CanvasImageSource | null = null;
let air: Sky | null = null, washed = 0, suitSkin: Suit['skin'] = null; // the sky map
let siteSolids: Building[][] = []; // ruins: the marks of the survey
let boulders = (_x: number, _z: number, _r: number, _y: number): Building[] => [], layRocks: ((l: { x: number; y: number; z: number; size: number; yaw: number; roll: number }[]) => void) | null = null; // the canyon's: big stones, bridges, cars of the train
/** Another hour and weather. `lent`: what the player had chosen, while a mission has its own (MOOD). */
let lent: [Hour, Weather] | null = null; let dustLight = () => {};
function relight(h: Hour, w: Weather) {
  const h0 = hour, w0 = weather; hour = h; weather = w; if (!city || old) return;
  if (city.mood) { city.mood(h, w).then(() => city && cityLight()); cityLight(); return; }
  if (w !== w0) city.setWeather!(w); if (h !== h0) city.setHour!(h); cityLight();
}
/** The light on the suit and everything else that is not the city. */
const cityLight = () => {
  const c = city!, l = c.suit;
  scene.background = c.background; sky.copy(c.horizon);
  [(scene.fog as THREE.Fog).near, (scene.fog as THREE.Fog).far] = c.haze ?? (c.foggy ? [40, 900] : [700, 6500]);
  wetSkin(); dustLight();
  scene.environment = c.environment; scene.environmentIntensity = l.env;
  sun.position.copy(c.sunDir).multiplyScalar(200); sun.color.setRGB(...l.sun);
  hemi.color.setRGB(...l.sky); hemi.groundColor.setRGB(...l.ground);
};
if (mapName === 'sky') {
  ground.visible = gridLines.visible = false; buildings.push(...boxesOf(await fetch(`${import.meta.env.BASE_URL}sky/jumbo.json`).then((r) => r.json())));
  suitSkin = skinOf(await fetch(`${import.meta.env.BASE_URL}sky/skin.bin`).then((r) => r.arrayBuffer()));
  buildCity = async () => { const { look } = STEPS[gfxStep]; city?.dispose(); city = air = null; city = air = await (await import('./sky/sky')).createSky(renderer, scene, look === 'high' ? 'high' : look === 'lite' ? 'lite' : 'low', hour); if (post) post.strength = look === 'lite' ? 0 : 1; cityLight(); };
  await buildCity();
  const credit = document.createElement('div'); credit.innerHTML = 'airliner: <a href="https://github.com/FGMEMBERS/747-8i" target="_blank" rel="noopener">FlightGear 747-8</a> (<a href="https://github.com/windowrainYOON/exosuit-simulator/tree/main/public/sky" target="_blank" rel="noopener">GPL 2.0, modified</a>)'; credit.className = 'credit';
  credit.style.cssText = 'position:fixed;left:6px;bottom:4px;font:10px sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%;white-space:nowrap;color:#fff;opacity:.7;text-shadow:0 0 3px #000;z-index:5'; document.body.append(credit);
} else if (land) {
  ground.visible = gridLines.visible = false; waterAt = (x, z) => land.water(x, z);
  buildCity = async () => { const { look } = STEPS[gfxStep]; city?.dispose(); city = null; const c = await createCanyon(renderer, scene, look === 'high' ? 'high' : look === 'lite' ? 'lite' : 'low', hour, weather); city = c; boulders = c.solids; layRocks = c.rocks; if (post) post.strength = look === 'lite' ? 0 : 1; cityLight(); };
  await buildCity();
  const credit = document.createElement('div'); credit.innerHTML = 'terrain: <a href="https://www.usgs.gov/3d-elevation-program" target="_blank" rel="noopener">USGS 3DEP</a>'; credit.className = 'credit';
  credit.style.cssText = 'position:fixed;left:6px;bottom:4px;font:10px sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%;white-space:nowrap;color:#fff;opacity:.7;text-shadow:0 0 3px #000;z-index:5'; document.body.append(credit);
} else if (mapName === 'ruins') {
  ground.visible = gridLines.visible = false; waterAt = (x, z) => hills!.water(x, z); const { solid, layout, marks } = await ruinsPlan(); siteSolids = marks; buildings.push(...solid); layout.nodes.forEach(([x, z]) => { road.x.push(x); road.z.push(z); road.adj.push([]); }); for (const [a, b] of layout.edges) { road.adj[a].push(b); road.adj[b].push(a); }
  buildCity = async () => { const { look } = STEPS[gfxStep]; city?.dispose(); city = null; city = await createRuins(renderer, scene, look === 'high' ? 'high' : look === 'lite' ? 'lite' : 'low', hour, weather); if (post) post.strength = look === 'lite' ? 0 : 1; cityLight(); };
  await buildCity();
  const credit = document.createElement('div'); credit.innerHTML = 'terrain: <a href="https://www.usgs.gov/3d-elevation-program" target="_blank" rel="noopener">USGS 3DEP</a> · reactor core: <a href="https://opengameart.org/content/reactor-0" target="_blank" rel="noopener">MidFag</a> (<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, modified) · wrecks: <a href="https://github.com/windowrainYOON/exosuit-simulator/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noopener">R. Ibrahimli, Renafox, Giallovero</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, modified)'; credit.className = 'credit';
  credit.style.cssText = 'position:fixed;left:6px;bottom:4px;font:10px sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%;max-width:calc(100vw - 12px);white-space:normal;color:#fff;opacity:.7;text-shadow:0 0 3px #000;z-index:5'; document.body.append(credit);
} else if (mapName === 'manhattan') {
  const load = async (f: string) => { const r = await fetch(import.meta.env.BASE_URL + f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  // The city's boxes, fitted to the outlines that are drawn (src/city/data.ts); without them the old map.
  let tiles = new Int16Array(0);
  if (!old) try {
    const [b, t] = await Promise.all([load('city/nyc.bin').then((r) => r.arrayBuffer()), load('city/tiles.json').then((r) => r.json() as Promise<number[][]>)]);
    for (const q of readCity(b)) buildings.push(q); for (const q of squareBoxes()) buildings.push(q);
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
  mapPicture = tex.image as CanvasImageSource; tex.colorSpace = THREE.SRGBColorSpace;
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
    renderer.toneMapping = THREE.NoToneMapping; renderer.toneMappingExposure = 1;
    sky.set(0x9fb4c8); scene.background = sky; (scene.fog as THREE.Fog).near = plain.near; (scene.fog as THREE.Fog).far = plain.far;
    scene.environment = plain.env; scene.environmentIntensity = 1;
    sun.castShadow = false; sun.position.set(100, 200, 50); sun.target.position.set(0, 0, 0); sun.color.set(0xffffff); sun.intensity = 1.5; hemi.color.set(0xffffff); hemi.groundColor.set(0x445544); hemi.intensity = 2.5;
  };
  const input: CityInput = { buildings: buildings.slice(0, -STEPS3.n), tiles, nodeX: Float32Array.from(road.x), nodeZ: Float32Array.from(road.z), edges: ed.slice(), image: tex, rect: [-5000, -15000, 10000, 26000], mask, mw: MW, mh: MH };
  buildCity = async () => { // (again after a lost graphics context, or for another level)
    const { look } = STEPS[gfxStep], c = await createCity(renderer, scene, input, look === 'high' ? 'high' : 'low', hour);
    city?.dispose(); city = c; if (weather !== 'clear') c.setWeather(weather);
    if (look === 'lite') c.lite(); if (post) post.strength = look === 'lite' ? 0 : 1;
    cityLight();
  };
  if (!old) try { await buildCity(); } catch (e) { console.error('city:', e); old = true; }
  const credit = document.createElement('div');
  credit.innerHTML = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' + (old ? '' : ' · <a href="https://opendata.cityofnewyork.us" target="_blank" rel="noopener">NYC Open Data</a>');
  credit.className = 'credit';
  credit.style.cssText = 'position:fixed;left:6px;bottom:4px;font:10px sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%;white-space:nowrap;color:#fff;opacity:.7;text-shadow:0 0 3px #000;z-index:5';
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
const caveRoom = (x: number, y: number, z: number) => den.now!.room(x, y, z);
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
      let s = boxSolid.get(b); if (!s) boxSolid.set(b, (s = { x0: b.x - b.hx, x1: b.x + b.hx, z0: b.z - b.hz, z1: b.z + b.hz, y0: b.y0 === undefined ? -1 : b.y0 - 1.4, y1: b.h + (city ? 1.4 : 0.3), rings: null }));
      if (!out.includes(s)) out.push(s);
    }
}
/** Buildings in the cells within r of (x, z). */
function nearBuildings(x: number, z: number, r: number): Building[] {
  if (suit.indoors) return []; // in the cave base: the stones on the cliff above it are no walls down there
  if (land) return boulders(x, z, Math.min(r, 90), suit.pos.y);
  const out = new Set<Building>();
  for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
    for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) grid.get(cellKey(i, j))?.forEach((b) => out.add(b));
  for (const i of siteSolids.length ? survey.now : []) if (Math.abs(SITES[i].x - x) < r + 8 && Math.abs(SITES[i].z - z) < r + 8) siteSolids[i].forEach((b) => out.add(b));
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
function* suitSkins() { const l: THREE.MeshStandardMaterial[] = []; suitObj.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) l.push((o as THREE.SkinnedMesh).material as THREE.MeshStandardMaterial); }); yield* l; }
wetSkin = () => { for (const m of suitSkins()) { m.userData.dry ??= m.roughness; m.roughness = m.userData.dry * (1 - 0.45 * (city?.wet ?? 0)); } };
const suitReady = loadSuit(rig, animsP); void suitReady.then(() => { wetSkin(); if (!old) selfShadow(); });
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
const CRATE = DELIVER.size, backJet = new BackJet();
// The helper jets, each behind its plate (rig.jets: suitModel.ts puts them there and turns them with the plate): flat where the plate is wide.
const jetUp = new THREE.Vector3(), plateJets = rig.jets.map((j) => { const P = PLATE[j.name], f = flame(j.at, 0, P.r); f.flare = P.flare ?? 0; f.group.scale.set(P.wide, 1, P.deep ?? 1); return { f, j, P, name: j.name, kind: j.name.startsWith('rib') ? 'chest' as const : j.name === 'hatch' ? 'back' as const : 'calf' as const, n: +j.name.slice(3) || 0 }; });
/** How far his hands are not free to fly with, 0..1: one or both aiming, both on a load. */
const handsBusy = () => (chestT > 0 || msWas || carry.holds ? 1 : Math.min(1, grip2.busy + (aims.filter((a) => a.t < AIM_T).length + (snipe ? 1 : 0)) / 2));
const grip2 = new Grip(), pushing = new Push(), carry = new Carry(land ? { size: CRATE, deep: CRATE } : { size: 0.85, deep: 1.1 }); let haulW = 0, haulPitch = 0, haulFeet = 0; const haulOff = new THREE.Vector3(); // haulOff: the camera goes with the body when a load draws it aside
 // src/haul.ts: his hands on a train, on a crate
let footIk = 0, footPar = 0;
const body = new BodyMotion(), feetOn = new FootLock(), weight = new Weight(); // src/body.ts: the whole body's answer to the flight; feet that stay where they step
const pivot0 = rig.pivots.map((p) => p.position.clone());
let turnGo = 0, turnW = 0, lastHead = 0, gLean = 0, gBank = 0, lastV = 0; // ground: how far the way to go is off the heading, turning speed, lean into a start and a curve
let move: { name: string; t: number; rate: number; pivot?: boolean } | null = null, moveW = 0, wasRun = false, runFor = 0; // a start, stop or turn on the ground (motion capture)
let audio: Sound | null = null, music: Music | null = null, tune = 'mid'; let slowNow = 1; // sound.ts
const sound = { on: store.get('sound') !== 'off' };
const queue: { t: number; f: () => void }[] = []; // things due a moment later: the camera, the pad and the sound hit with the burst, not with its wind-up
const later = (s: number, f: () => void) => queue.push({ t: s, f });
// Motion clips (src/anims.ts): every state has its clip, picked by mode, sticks and events (see the clip pose block).
let anims: Anims | null = null;
animsP.then((a) => (anims = a));
let vertS = 0; // hover straight up / down: share of the arms-down pose
let locoPh = 0, animT = 0, animW = 0, gSpd = 0, shotW = 0, chestFireT = 0;
const CRUISE_LEGS_OUT = 0.025; // rad of hip roll away from the midline in cruise: the clip's soles are 2.3 cm apart, this makes ~6.5 cm (legs ~3 cm)
let shot: { name: string; t: number; mode: string; rate: number; mirror: boolean } | null = null; // one-shot clip after an event (landing, launch, jump, ...)
const startShot = (name: string, rate = 1, t0 = 0, mirror = false) => { shot = { name, t: t0, mode: suit.mode, rate, mirror }; };
// One of the ways to do a manoeuvre (src/variety.ts): its clip, or `clip`, maybe mirrored, and its look on top.
let look: { l: Look; t: number; kind: string } | null = null, lookK = 0;
function perform(kind: string, clip: string | null, o: { fast?: boolean; side?: number; rate?: number; t0?: number } = {}) {
  const p = pick(kind, o), w = p.way, n = w.clip ?? clip;
  if (n) startShot(n, (o.rate ?? 1) * (w.rate ?? 1), w.t0 ?? o.t0 ?? 0, p.mirror);
  look = w.look ? { l: p.mirror ? mirrored(w.look) : w.look, t: 0, kind } : null; moveKind = kind;
  moveCam.start(kind, o.side ? -o.side : p.mirror ? 1 : -1); // from the side that is open
  return p;
}
const moveCam = new MoveCam(); let moveKind = '';
// The way of the attack under way (src/variety.ts): drawn when it begins, kept to its end; laid over the body, the other arm and the way the firing arm comes up.
let atkWay: { l: Look; t: number; arm?: ArmWay; side: number; key: string; done: boolean } | null = null, atkLook = 0; const atkCam = new THREE.Vector3(), atkCamS = new THREE.Vector3();
function attack(kind: 'palm' | 'rocket' | 'missile' | 'chest', side: number, aim: boolean) {
  const cr = suit.mode === 'cruise' && kind !== 'chest', w = pick(kind + (cr ? 'Cruise' : ''), { side: side || (Math.random() < 0.5 ? 1 : -1), aim }), l = w.way.look!;
  atkWay = { l: w.mirror ? mirrored(l) : l, t: 0, arm: w.way.arm, side: w.mirror ? -1 : 1, key: kind + side, done: false }; atkCam.set(...(w.way.cam ?? [0, 0, 0]));
}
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
const takeoffBtn = document.querySelector<HTMLElement>('.takeoff')!, missileBtn = document.querySelector<HTMLElement>('.msl')!, rocketBtn = document.querySelector<HTMLElement>('.trig.rk')!, beamBtns = ['lt', 'rt'].map((n) => document.querySelector<HTMLElement>('.trig.' + n)!);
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
const suit = new Suit(); if (den.now) { suit.hollow = den.now; Object.defineProperty(within, 'now', { get: () => suit.indoors }); }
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
const inBuilding = (x: number, z: number, y: number, m: number) => ((terra && y < landY(x, z) + m) || (land ? false : nearBuildings(x, z, m).some((b) => Math.abs(x - b.x) < b.hx + m && Math.abs(z - b.z) < b.hz + m && y < b.h + m)));
const placeEnemy = (v: THREE.Vector3, near: boolean, cx = 0, cz = 0) => {
  do {
    const a = near ? (ernd() - 0.5) * 2 : ernd() * Math.PI * 2, r = near ? 150 + ernd() * 300 : 300 + ernd() * 4700;
    v.set(cx + Math.sin(a) * r, 15 + ernd() * 140, cz + Math.cos(a) * r); if (terra) v.y += Math.max(terra.raw(v.x, v.z), 0);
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
const drones = new Drones(scene, land ? new LandWorld(land) : hills ? new HillWorld(grid, road, hills) : new World(grid, road), fx, AIR_N, GROUND_N), star = { pos: suit.pos, vel: suit.vel, eye: camera.position, look: 0, rise: 0 };
/** The drones of the canyon and of the dead town; null: the town's own. */
const locals = mapName === 'canyon' || mapName === 'ruins' ? new LocalDrones(scene, mapName) : null; void locals?.load(`${import.meta.env.BASE_URL}models/local.bin`).catch((e) => console.error('local drones:', e));
enemies.forEach((e, i) => (isGround(i) ? drones.road(i, gFrom[i - AIR_N], gTo[i - AIR_N], e) : drones.place(i, e, star)));
/** No drones but in missions and lessons that ask for them (user, 2027-01-01). */
function noDrones() { enemies.forEach((e, i) => { e.set(0, -1000, 0); respawnAt[i] = Infinity; }); }
noDrones();
const drawn = () => { // credit for the two library models
  let c = document.querySelector<HTMLElement>('.credit'); if (!c) { c = document.createElement('div'); c.className = 'credit'; c.style.cssText = 'position:fixed;left:6px;bottom:4px;font:10px sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%;white-space:nowrap;color:#fff;opacity:.7;text-shadow:0 0 3px #000;z-index:5'; document.body.append(c); } else c.append(' · ');
  c.insertAdjacentHTML('beforeend', 'music: <a href="https://www.scottbuckley.com.au" target="_blank" rel="noopener">Scott Buckley</a> (CC BY 4.0) · drones: <a href="https://github.com/amvlab/aircraft-models" target="_blank" rel="noopener">amvlab</a> · cars: <a href="https://skfb.ly/6sUFy" target="_blank" rel="noopener">Comrade1280</a> (both <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, modified)');
};
drones.load(`${import.meta.env.BASE_URL}models/drones.bin.gz`, mobile || ['low', 'lite'].includes(STEPS[gfxStep].look) ? 'low' : 'high').then(drawn).catch((e) => console.error('drones:', e));
/** Respawn hostile i near the suit. */
function respawnEnemy(i: number) {
  if (drill && i < DRILL_N && placeTarget(i)) return;
  if (isGround(i)) { const k = i - AIR_N; placeGround(k, suit.pos.x, suit.pos.z); drones.road(i, gFrom[k], gTo[k], enemies[i]); }
  else drones.place(i, placeEnemy(enemies[i], false, suit.pos.x, suit.pos.z), star);
}
// Practice targets of the flight training: the first DRILL_N hostiles stand near the aim, at the range of the attack to learn, in
// plain sight; the first ones still, later ones drifting. Out of sight or left behind, they come back in front. All others are
// away while one attack is taught; in the free practice ('hunt') they are back, the first few still easy.
const DRILL_N = 6, DRILL = { beam: [120, 190, 3], missile: [650, 950, 3], chest: [110, 130, 3], rocket: [800, 1200, 1], hunt: [130, 260, 4], mbeam: [120, 200, 3], mmissile: [650, 950, 3], defend: [330, 380, 6], calm: [0, 0, 0], call: [0, 0, 0] } as const; // m from, to, how many
const EASY_HUNT = 4; // of the 8 in the last mission
let drill: Drill | null = null, drillKills = 0, drillN = 0; // drillN: placed so far
const wave = { sent: 0, wait: 0, leaks: 0 }; // defence: drones sent so far, s to the next group, those that got through
const lostT = [0, 0, 0, 0, 0, 0], easy = enemies.map(() => 1); // s out of reach; 1 = flies its rounds, less = practice target: share of 28 m/s
/** Straight through the aim point, from the camera. */
const aimRay = () => { camera.updateMatrixWorld(); return new THREE.Vector3(0, 0.1, 0.5).unproject(camera).sub(camera.position).normalize(); };
/** A drone on its way to the place to defend: from the open side of the park, in no hurry. */
function placeRaider(i: number) {
  const b = training.base; if (!b) return false; const e = enemies[i], [d0, d1] = DRILL.defend, group = Math.floor((wave.sent - 1) / 2);
  for (let t = 0; t < 30; t++) {
    const a = Math.PI + Math.sin(group * 2.3) * 1.1 + (ernd() - 0.5) * (0.3 + t * 0.05), d = d0 + ernd() * (d1 - d0); e.set(b.x + Math.sin(a) * d, 42 + ernd() * 30, b.z + Math.cos(a) * d);
    if (!inBuilding(e.x, e.z, e.y, 12) && clearLine(new THREE.Vector3(b.x, 45, b.z), e)) break;
  }
  easy[i] = 0.34 + 0.012 * wave.sent; drones.place(i, e, star, wave.sent % 4 === 3 ? 'lifter' : 'quad'); drones.list[i].easy = easy[i]; drones.list[i].face = drones.list[i].yaw = Math.atan2(b.x - e.x, b.z - e.z); return true;
}
/** The raid: groups of 2, 2, 3, 3 ... every 11 s or once the last are down; whoever reaches the place counts as through. */
function tendRaid(dt: number) {
  const b = training.base; if (!b || paused) return;
  const flying = [0, 1, 2, 3, 4, 5].filter((i) => alive(i));
  for (const i of flying) {
    const e = enemies[i], d = drones.list[i], r = Math.hypot(e.x - b.x, e.z - b.z); d.face = Math.atan2(b.x - e.x, b.z - e.z);
    if (r < 90) d.pos.y += (26 - d.pos.y) * Math.min(1, dt * 0.5);
    if (r < 12) { wave.leaks++; wave.sent--; explode(e.clone(), 4); e.set(0, -1000, 0); respawnAt[i] = Infinity; locked.delete(i); detected.delete(i); audio?.play('land', { g: 0.8 }); navigator.vibrate?.(120); }
  }
  wave.wait -= dt; if (wave.sent < b.n && flying.length && wave.wait > 0) return;
  if (wave.sent >= b.n || wave.wait > 9) return;
  const free = [0, 1, 2, 3, 4, 5].filter((i) => !alive(i)), n = Math.min(b.n - wave.sent, wave.sent < 4 ? 2 : 3, free.length); if (!n) return;
  for (let k = 0; k < n; k++) { wave.sent++; placeRaider(free[k]); respawnAt[free[k]] = 0; } wave.wait = 11;
}
/** An alarm: its drones circle the place, in sight from afar. */
let callAt: Gate | null = null, callN = 0; // callN: groups of jets so far
/** One of a greater number keeps the others from being locked from afar (rules.ts JAM): first it, by beam from near by or by rocket, or come close. */
let jam: number | null = null; const jammed = () => (jam !== null && alive(jam)) || (!!race.run?.tower?.on && RULE.jam < 99);
/** Some sidestep the first missile that comes near (RULE.dodge): then they need a while; the next one, a beam or a rocket gets them. t: s it still darts, rest: s until it can again. */
const DODGE = { near: 120, for: 0.7, rest: 4.5, v: 34 }, dodgers = new Map<number, { t: number; rest: number; v: THREE.Vector3 }>();
function tendDodge(dt: number) { for (const [i, q] of dodgers) { if (!alive(i)) { dodgers.delete(i); continue; } q.rest = Math.max(0, q.rest - dt); if (q.t > 0) { q.t -= dt; drones.list[i].pos.addScaledVector(q.v, dt * Math.min(1, q.t * 4)); } } }
function placeCall(g: Gate) {
  dodgers.clear(); if (race.on && !air && (g.foes ?? 0) >= 3) for (let k = 0; k < RULE.dodge; k++) dodgers.set(g.foes! - 1 - k, { t: 0, rest: 0, v: new THREE.Vector3() });
  const tw = race.run?.tower; jam = !tw && race.on && !air && (g.foes ?? 0) >= RULE.jam ? 0 : null; if (jam !== null) say('방해 드론이 락온을 막습니다. 주황 표시를 로켓이나 빔으로 먼저 처리하세요');
  if (locals) { callAt = g; const n = g.foes!, R = HOMES[locals.home].ring; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; enemies[k].set(g.x + Math.sin(a) * R, Math.max(g.y + (k % 2 ? 5 : -3), landY(g.x + Math.sin(a) * R, g.z + Math.cos(a) * R) + 12), g.z + Math.cos(a) * R); respawnAt[k] = 0; easy[k] = 0.25; drones.place(k, enemies[k], star, 'quad'); } return; }
  if (air) { callAt = g; jets.forEach((j) => (j.on = false)); for (let k = 0; k < g.foes!; k++) { let l = (k + callN) % 4, at = 0.1; for (let q = 0; q < 1; q += 0.1) { send(k, l, q, 34 + 2 * callN); if (jets[k].pos.distanceTo(suit.pos) > 90 && jets[k].pos.distanceTo(suit.pos) < 190) { at = q; break; } } send(k, l, at, 32 + 2 * callN); } callN++; return; }
  callAt = g; for (let k = 0; k < g.foes!; k++) { const a = (k / g.foes!) * Math.PI * 2; enemies[k].set(g.x + Math.sin(a) * 26, g.y + (k % 2 ? 5 : -3), g.z + Math.cos(a) * 26); respawnAt[k] = 0; easy[k] = 0.25; drones.place(k, enemies[k], star, k % 3 === 2 ? 'lifter' : 'quad'); drones.list[k].easy = 0.25; }
}
const now0 = () => performance.now() / 1000;
function tendCall(dt: number) {
  const g = callAt; if (!g) return; if (locals) { for (let k = 0; k < (g.foes ?? 0); k++) if (alive(k)) manner(locals.home, drones.list[k], k, g, now0(), dt); return; }
  for (let k = 0; k < (g.foes ?? 0); k++) { if (!alive(k)) continue; const d = drones.list[k], x = d.pos.x - g.x, z = d.pos.z - g.z, r = Math.hypot(x, z) || 1; d.face = Math.atan2(x, z) + Math.PI / 2 + Math.max(-1, Math.min(1, (r - 26) / 12)); }
}
/** The missions with the train: their drones and boulders are the first targets, moved by the rules (railjobs.ts); what happened there is seen and heard. */
let jobPuff = 0;
const railJob = () => race.run?.rail ?? null;
function tendJob(dt: number) {
  const r = race.run, j = railJob(); if (!r || !j) return; const f = fx.particles, rnd = (a: number) => (Math.random() - 0.5) * 2 * a;
  j.foes.forEach((q, i) => {
    if (!q.on || r.done || r.failed) { if (alive(i)) { enemies[i].set(0, -1000, 0); respawnAt[i] = Infinity; } if (!q.on) { locked.delete(i); detected.delete(i); } return; }
    const e = enemies[i], fresh = !alive(i); e.set(q.x, q.y + (q.rock ? q.size * 0.45 : 0), q.z); if (fresh) { respawnAt[i] = 0; easy[i] = 1; } if (q.rock) return;
    const d = drones.list[i]; if (fresh) { drones.place(i, e, star, 'quad'); d.yaw = q.yaw; } if (paused || dt <= 0) return;
    d.vel.copy(e).sub(d.pos).divideScalar(dt); d.pos.copy(e); d.clock += dt; d.yaw += Math.atan2(Math.sin(q.yaw - d.yaw), Math.cos(q.yaw - d.yaw)) * Math.min(1, dt * 4); d.quat.setFromEuler(new THREE.Euler(q.hold > 0 ? Math.sin(d.clock * 31) * 0.05 : 0.22, d.yaw, 0, 'YXZ'));
  });
  if (paused || (jobPuff -= dt) > 0) return; jobPuff = 0.05;
  for (const q of j.foes) if (q.on && q.hold > 0) f.emit(Puff.spark, q.x + rnd(0.6), q.y - 0.8, q.z + rnd(0.6), rnd(5), 2 + Math.random() * 4, rnd(5), 1.2, 0.09, 0.03, 0.45, 0, Math.random(), SPARKS, 1.3, 9.8, -1e5, 0.05); // it works at the brake
  for (const n of j.notes.splice(0)) {
    if (n.k === 'grip') audio?.play('land', { ...heard(new THREE.Vector3(n.x, n.y, n.z)), g: 0.6 });
    if (n.k === 'lost') { explode(new THREE.Vector3(n.x, n.y, n.z), 3); buzz(0.4, 0.4, 200); }
    if (n.k === 'land') { audio?.play('land', { ...heard(new THREE.Vector3(n.x, n.y, n.z)), g: 1.2, r: 0.7 }); for (let k = 0; k < f.count(12); k++) f.emit(Puff.puff, n.x + rnd(2), n.y - 0.5, n.z + rnd(2), rnd(6), 1 + Math.random() * 2, rnd(6), 1.5, 1.2, 4.5, 1.6, 0, Math.random(), SAND, 0.6, 0, -1e5); }
  }
}
const SAND = new THREE.Color(0.62, 0.4, 0.27), SPARKS = new THREE.Color(1, 0.6, 0.2);
/** A boulder flies apart. */
function shatter(at: THREE.Vector3) {
  const f = fx.particles, rnd = (a: number) => (Math.random() - 0.5) * 2 * a;
  for (let k = 0; k < f.count(34); k++) f.emit(Puff.chip, at.x + rnd(1), at.y + rnd(0.8), at.z + rnd(1), rnd(13), 4 + Math.random() * 12, rnd(13), 0.4, 0.25 + Math.random() * 0.6, 0.2, 1.8 + Math.random(), 0, Math.random(), SAND, 1, 9.8, -1e5, Math.random());
  for (let k = 0; k < f.count(12); k++) f.emit(Puff.puff, at.x + rnd(2), at.y + rnd(1), at.z + rnd(2), rnd(5), 1 + Math.random() * 4, rnd(5), 1.3, 1.5, 6, 2.2, 0, Math.random(), SAND, 0.7, 0, -1e5);
}
function placeTarget(i: number) {
  if (drill === 'defend') return false;
  if (!drill || i >= DRILL[drill][2] || (drill === 'hunt' && drillKills >= EASY_HUNT)) return false;
  const [d0, d1] = DRILL[drill], ray = aimRay(), e = enemies[i], n = drillN++, mate = drill === 'chest' ? enemies.findIndex((_, k) => k < 3 && k !== i && alive(k)) : -1;
  easy[i] = drill === 'hunt' ? 0.25 : drill === 'mbeam' ? 0.3 : drill === 'mmissile' ? 0.75 : drill === 'beam' && drillKills > 0 ? 0.1 : 0;
  const show = () => { // a rotor craft: they can hang still
    drones.place(i, e, star, drill === 'rocket' || (drill !== 'chest' && n % 3 === 1) ? 'lifter' : 'quad');
    const d = drones.list[i]; d.easy = easy[i]; d.face = Math.atan2(ray.x, ray.z) + (n % 2 ? 1 : -1) * Math.PI / 2; d.yaw = d.face + (easy[i] ? 0 : 0.6); // drifts across the view
    return true;
  };
  if (mate >= 0) { e.copy(enemies[mate]).add(new THREE.Vector3(-ray.z, 0, ray.x).setLength(i > mate ? 7.5 : -7.5)).setY(enemies[mate].y + (i % 2 ? 2 : -1.5)); return show(); } // the chest beam takes a group
  const el = THREE.MathUtils.clamp(Math.asin(ray.y), -0.12, 0.2), yaw = Math.atan2(ray.x, ray.z), side = n % 2 ? 1 : -1, step = drill === 'missile' || drill === 'mmissile' ? 0.07 : drill === 'rocket' ? 0.022 : drill === 'hunt' ? 0.3 : 0.17;
  for (let t = 0; t < 40; t++) { // the first one right at the aim, the next ones beside it; further aside or higher while something is in the way
    const a = yaw + (n === 0 && t === 0 ? 0 : side * (t % 2 ? -1 : 1) * step * (0.6 + 0.5 * (n % 3) + t * 0.12)), d = d0 + (d1 - d0) * ernd();
    e.set(camera.position.x + Math.sin(a) * d, Math.max(10, camera.position.y + Math.tan(el) * d + (t > 12 ? (t - 12) * 6 : 0)), camera.position.z + Math.cos(a) * d);
    if (!inBuilding(e.x, e.z, e.y, 8) && clearLine(camera.position, e) && clearLine(suit.pos, e)) return show();
  }
  return show();
}
function setDrill(k: Drill | null) {
  const was = drill, now = performance.now(); drill = k; drillKills = drillN = 0; lostT.fill(0); wave.sent = wave.leaks = 0; wave.wait = 2.5;
  if (!k) { if (was) noDrones(); for (const q of [locked, detected, hidden]) q.clear(); return; }
  for (const q of [locked, detected, hidden]) q.clear();
  missiles.length = rockets.length = 0;
  enemies.forEach((e, i) => {
    easy[i] = 1;
    if (k === 'defend') { e.set(0, -1000, 0); respawnAt[i] = Infinity; }
    else if (k && i < DRILL[k][2]) { e.set(0, -1000, 0); respawnAt[i] = now + 700 + i * 60; } // once the camera has settled
    else if (k && k !== 'hunt') { e.set(0, -1000, 0); respawnAt[i] = Infinity; }
    else if (drones.isFilm(i)) { if (!alive(i) || !k) { e.set(0, -1000, 0); respawnAt[i] = now + 3000 + (AIR_N - 1 - i) * (k ? 7000 : 20000); } }
    else if (!alive(i)) { respawnAt[i] = 0; respawnEnemy(i); }
  });
}
/** Lost targets come back in front: behind the view, out of range or hidden for 3 s. A press for the sniper shot brings its target to the zoomed view. */
function tendDrill(dt: number) {
  if (drill === 'defend') { tendRaid(dt); return; } if (drill === 'call') { tendCall(dt); return; }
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
/** Up there the targets are the jets: where they are, and in free flight again and again. */
function jetTargets(dt: number) {
  for (let i = 0; i < enemies.length; i++) {
    const j = jets[i]; if (!j) { enemies[i].set(0, -1000, 0); continue; } if (!race.run?.job) jetStep(j, dt);
    respawnAt[i] = j.on ? 0 : Infinity; if (j.on) { enemies[i].copy(j.pos); drones.list[i].pos.copy(j.pos); drones.list[i].vel.copy(j.vel); easy[i] = 0.5; } else if (enemies[i].y > 0) { enemies[i].set(0, -1000, 0); locked.delete(i); detected.delete(i); }
  }
}
function moveEnemies(dt: number) {
  if (air) { jetTargets(dt); return; }
  tendDrill(dt); tendDodge(dt); tendJob(dt);
  const f = camera.getWorldDirection(new THREE.Vector3()); star.pos = suit.pos; star.vel = suit.vel; star.look = Math.atan2(f.x, f.z); const ray = aimRay(); star.rise = ray.y / Math.max(0.2, Math.hypot(ray.x, ray.z));
  enemies.forEach((e, i) => {
    if (!alive(i) || railJob()?.foes[i]) return;
    if (drones.isFilm(i) && (training.now || race.on) && drill !== 'hunt') { e.set(0, -1000, 0); respawnAt[i] = performance.now() + 3000; return; }
    drones.step(i, e, star, dt, easy[i] < 1);
    const d = Math.hypot(e.x - suit.pos.x, e.z - suit.pos.z);
    if (drill !== 'defend' && drill !== 'call' && d > (drones.isFilm(i) ? 900 : 5000) && (!drones.isFilm(i) || suit.vel.length() < 40)) respawnEnemy(i); // a film drone left behind catches up once he is slower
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
const LOCK_MIN = 0, LOCK_N = 4, LOCK_TIME = () => (race.on ? RULE.lock * (race.run?.tower && !race.run.tower.on ? 0.5 : 1) : 1);
let aimDist: number[] = []; // px from the aim point per hostile, refreshed each frame (fire picks the closest)
const CONTACT = 4000, LOCK_RANGE = 3000; // m: radar contacts (green boxes, radar disc); lock-on, in every mode
const lockMax = () => (drill === 'rocket' ? 300 : Math.min(LOCK_RANGE, race.run?.rail?.reach ?? LOCK_RANGE)); // the sniper lesson needs a target that does not lock
const detected = new Map<number, number>(); // enemy -> seconds detected
const locked = new Set<number>();
// Missiles: homing, a glowing point with a smoke trail (`s`: its slot in fx.smoke).
const missiles: { p: THREE.Vector3; v: THREE.Vector3; t: number; age: number; s: number; /** s since its target sidestepped it */ gone?: number }[] = [];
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
const spot = (() => { // soft round spot
  const cv = document.createElement('canvas'); cv.width = cv.height = 32;
  const g = cv.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,240,215,0.9)'); r.addColorStop(1, 'rgba(255,180,90,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(cv);
})();
scene.add(points(missileGeo, new THREE.PointsMaterial({ map: spot, size: 16, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
let smokeSlot = 0;
/** The next smoke source, starting anew. */
const newSmoke = () => { smokeSlot = (smokeSlot + 1) % SMOKE_SLOTS; fx.smoke.cut(smokeSlot); return smokeSlot; };
// Hover downwash within 20 m: over water, rings spread out from under the suit at a steady beat; on land, dust blows out.
// A low, fast cruise pass over water throws a wake of spray out to both sides (a V behind the suit) and up.
const DUST_HEX = old ? 0xcfc6b4 : land ? 0xa8785a : 0x8f8674, DUST = new THREE.Color(DUST_HEX).convertLinearToSRGB(), WHITE = new THREE.Color(0.94, 0.97, 1), PALM = new THREE.Color(1, 0.84, 0.6);
{ const own = [DUST, WHITE].map((c) => [c, c.clone()] as const), sand = SAND.clone(); dustLight = () => { const k = old ? 1 : { day: 1, gold: 0.95, dusk: 0.55, night: 0.26 }[hour]; for (const [c, o] of own) c.copy(o).multiplyScalar(k); SAND.copy(sand).multiplyScalar(k); }; dustLight(); } // dust and spray are not lit by themselves
let ringT = 0, dustN = 0, wakeN = 0;
function updateSpray(dt: number) {
  const base = landY(suit.pos.x, suit.pos.z), alt = suit.pos.y - cfg.comHeight - base, hv = new THREE.Vector3(suit.vel.x, 0, suit.vel.z), hs = hv.length(), p = fx.particles, R = Math.random;
  const wash = suit.mode === 'hover' && alt < 20 ? 1 - alt / 20 : 0;
  ringT -= dt;
  if (suit.water && wash > 0 && ringT <= 0) { // a new ring every 0.25-0.45 s, stronger when lower
    ringT = 0.45 - 0.2 * wash;
    p.emit(Puff.ring, suit.pos.x, base + 0.15, suit.pos.z, 0, 1, 0, 1, 1, 16 + 16 * wash, 2.2, 0, R(), WHITE, Math.min(0.8, 0.3 + wash), 0, -1e5, 0.8);
  }
  if (!suit.water && wash > 0) for (dustN += p.count(44) * wash * dt; dustN >= 1; dustN--) { // dust
    const a = R() * Math.PI * 2, x = Math.sin(a), z = Math.cos(a), q = 0.5 + wash * 1.5 + R(), v = 5 + 12 * wash * R();
    p.emit(Puff.puff, suit.pos.x + x * q, base + 0.2, suit.pos.z + z * q, x * v, 0.5 + 1.6 * wash * R(), z * v, 1.6, 0.35, 1.5 + R(), 1.2 + 0.5 * R(), 0, R(), DUST, 0.36, -0.2, base, 1);
  }
  if (suit.water && suit.mode === 'cruise' && alt < 30 && hs > 25) { // wake
    const k = (1 - alt / 30) * Math.min(1, (hs - 25) / 40), f = hv.divideScalar(hs);
    for (wakeN += p.count(110) * k * dt; wakeN >= 1; wakeN--) {
      const sg = (R() < 0.5 ? 1 : -1) * (6 + 14 * k * R()), along = hs * (0.3 + 0.4 * R()), back = R() * hs * dt; // dragged along by the pass a moment
      p.emit(Puff.puff, suit.pos.x - f.x * back, base + 0.2, suit.pos.z - f.z * back, f.z * sg + f.x * along, 1 + 9 * k * R(), -f.x * sg + f.z * along, 1.2, 0.4, 1.6 + R(), 1.1, 0, R(), WHITE, 0.6, 6, base, 0.6);
    }
  }
}
/** A missile or rocket hit: one explosion, plus a glow that still reads far away (sniper hits out to 5 km). */
function explode(at: THREE.Vector3, size: number) {
  audio?.turn('boom', { ...heard(at), g: 0.6 + size * 0.07, r: 1.18 - size * 0.04, hush: at.distanceTo(camera.position) < 60 ? 0.8 : 0 });
  fx.explode(at, { size, floorY: 0 });
  const d = at.distanceTo(camera.position);
  if (d > 400) fx.particles.emit(Puff.glow, at.x, at.y, at.z, 0, 0, 0, 1, d / 90, d / 40, 0.45, 0, 0, PALM, 1.5);
}
let simInput: Input = ZERO_INPUT, keyed = false;
/** Mouse and keys fly (pckeys.ts): the view leads, the suit follows. */
const pc = new PcPilot(), pcOn = () => source === 'key' && (!mobile || keyed); let pcAnew = true, pcSense = Number(store.get('mouse')) || 1, pcFlip = store.get('mouseFlip') === '1';
addEventListener('keydown', () => (keyed = true), { once: true });
let coneOn = false, lastSpeed = 0, coneT = 0; // vapour cone (fx.cone): accelerating through 300-310 km/h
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
const BEAM_RANGE = 300; // m: the hand beam's reach; a lock farther out does not count for it (aim mode instead)
// Chest reactor beam (hover only): both fire buttons held: the body turns to the target (CHEST_AIM s), charges 0.8 s, fires. Wide beam toward the lock closest to the aim (or straight
// ahead), destroys every hostile within CHEST_R m of it out to CHEST_LEN m, and kicks the suit back CHEST_RECOIL m/s.
const CHEST_AIM = 0.3, CHEST_T = CHEST_AIM + 0.8, CHEST_R = 6, CHEST_LEN = 600, CHEST_RECOIL = 6, CHEST = new THREE.Vector3(0, -0.2, 0.16);
const held: Record<number, boolean> = { 1: false, [-1]: false };
const reload = { rocket: 0, chest: 0 }; // s left until the next one
let chestOff = false; // both fire buttons went down while the reactor was reloading: two hand beams until one is let go
const chestReady = () => !chestOff && (suit.mode === 'hover' || suit.mode === 'ground');
let chestT = 0, chestFired = false, chestPose = 0, chestAt: THREE.Vector3 | null = null, chestI: number | null = null, chestTilt = 0; // chestAt / chestI: the locked target, followed until the shot
// Beams (effect pack): one per hand (0 = left) and one for the chest reactor; each charges, fires, fades.
const palmBeams = [fx.beam({ radius: 0.035 }), fx.beam({ radius: 0.035 })], chestBeam = fx.beam({ radius: 0.075 });
const palmTo = [new THREE.Vector3(), new THREE.Vector3()], chestTo = new THREE.Vector3(), palmHit = [true, true]; let chestHit = false;
const palmPos = (k: number) => rig.hands[k].localToWorld(new THREE.Vector3(0, -0.09, 0)); // palm centre
const chestPos = () => CHEST.clone().applyQuaternion(suit.q).add(suit.pos);
/** Wide beam at the lock, or at `to` (aim mode). */
function fireChest(to?: THREE.Vector3) {
  chestFired = true; reload.chest = cfg.chestReload;
  const from = CHEST.clone().applyQuaternion(suit.q).add(suit.pos);
  const at = to ?? chestAt ?? aimPoint(CHEST_LEN).p, dir = at.clone().sub(from).normalize(), wall = wallTo(from, from.clone().addScaledVector(dir, CHEST_LEN)), len = wall ? wall.distanceTo(from) : CHEST_LEN; // through every drone, up to the first wall
  enemies.forEach((e, i) => {
    if (!alive(i)) return;
    const t = e.clone().sub(from).dot(dir);
    if (t > 0 && t < len && e.clone().sub(from).addScaledVector(dir, -t).length() < CHEST_R + drones.hit(i)) kill(i, 'chest');
  });
  chestTo.copy(from).addScaledVector(dir, len);
  chestHit = !!wall; chestBeam.aim(from, chestTo, chestHit); chestBeam.fire(0.45);
  suit.vel.addScaledVector(dir, -CHEST_RECOIL);
  leanV -= 6; // chest kicked back, the brace pushes it forward again
  buzz(1, 1, 420); shotCam.shoot('chest'); audio?.play('chest', { g: 1.1, hush: 1 }); atkHold = 0.8; // the view stays on the beam while it burns
  navigator.vibrate?.([40, 30, 60]);
}
// Repulsor shot: the arm snaps up to point at the target (0.15 s), then charges CHARGE_T s (a glow grows in the palm), fires,
// holds a moment, then springs back.
// Recoil: each beam pushes the suit back RECOIL m/s and jolts the torso; in hover the suit then holds a braced
// stance (feet apart, torso forward) for STANCE_T s after the last shot, or until a stick moves.
const RECOIL = 2, STANCE_T = 2.5;
const AIM_TWIST = 0.65; // rad: how far the body turns side-on behind an aiming arm (pelvis 40 %, waist 25 %, chest 35 %)
let aimTw = 0, aimTwV = 0, vcArm = 0, clingK = 0, clingT = 0; // clingK: how far the pose of holding on to the airliner is taken
let stance = 0, brace = 0, lean = 0, leanV = 0, walkPh = 0, walkAmp = 0, runS = 0; // runS: 0 walk .. 1 run
const runDir = new THREE.Vector3(0, 0, 1), runAxis = new THREE.Vector3(1, 0, 0); // body-frame travel direction on a run; torso tilt axis
// The moment of a kill: time slows for a blink and the view leans towards the falling drone, then back. Real seconds; one per `gap`
// (a chest beam takes several at once). Not with reduced motion; the view does not lean in first person.
const KILL = { slow: 0.3, hold: 0.3, out: 0.25, look: 0.95, turn: 0.13, reach: 0.9, gap: 1.5 }; // time factor, s, s, s, rad at most, rad off the view, s
let killT = 99, killAt: THREE.Vector3 | null = null;
const killSlow = () => 1 - (1 - KILL.slow) * (1 - THREE.MathUtils.smoothstep(killT, KILL.hold, KILL.hold + KILL.out));
const AIM_T = 0.45, AIM_HOLD = 0.2, CHARGE_T = 0.3, aims: { side: 1 | -1; i: number; t: number; at: THREE.Vector3; rk?: boolean; rel?: boolean }[] = []; // rk: the forearm rocket at a lock; rel: the button was let go (nothing fires before)
const shoulder = (side: number) => new THREE.Vector3(RIG.shoulder[0] * side, 0, 0).applyQuaternion(suit.q).add(suit.pos);
function kill(i: number, by: Kind) {
  const near = 1 - enemies[i].distanceTo(suit.pos) / 220; if (near > 0) shotCam.shoot('blast', Math.random() < 0.5 ? 1 : -1, near); // a hit close by is felt
  if (by === 'missile' || by === 'rocket') buzz(0.25 + 0.6 * Math.max(0, near), 0.4, 160); // the beams' own kick is felt already
  const at = enemies[i].clone();
  const rock = !!railJob()?.foes[i]?.rock; training.hit(by); race.hit(i); if (air) jets[i].on = false; if (drill) drillKills++;
  const wreck = !rock && drones.renderer && !air && !locals ? drones.crash(i, suit.pos, by === 'missile' || by === 'rocket', by !== 'missile' && by !== 'rocket') : null;
  if (by !== 'missile' && by !== 'rocket' && wreck) audio?.turn('boom', { ...heard(at), g: 0.6, r: 1.35 }); // burnt through: a smaller, sharper burst
  if (by === 'missile' || by === 'rocket' || !wreck) explode(at, by === 'rocket' ? 8 : by === 'missile' ? 5 : 3);
  if (rock) shatter(at);
  if (!calmMotion && !rock && killT > KILL.gap) { killT = 0; killAt = wreck?.pos ?? at; }
  respawnAt[i] = drill === 'defend' || drill === 'call' ? Infinity : performance.now() + (drill && i < DRILL[drill][2] ? 900 : drones.isFilm(i) ? (drill ? 4000 : 9000) + Math.random() * 6000 : 5000); easy[i] = 1; enemies[i].set(0, -1000, 0);
  locked.delete(i); detected.delete(i); hidden.delete(i);
}
/** The lock closest to the aim within `range` m, `not` left out. */
function lockIn(range: number, not?: (i: number) => boolean): number | undefined {
  return [...locked].filter((j) => alive(j) && enemies[j].distanceTo(suit.pos) < range && !not?.(j)).sort((a, b) => (aimDist[a] ?? 1e9) - (aimDist[b] ?? 1e9))[0];
}
let wasIn = false, noArms = false; // in the cave: a weapon's button is down, told once
const chased = (i: number) => missiles.some((m) => m.t === i);
/** BEAM button: aims at a lock in reach and charges; the shot leaves on letting go. No lock: aim mode. side: +1 = left (LT), -1 = right (RT). */
function fire(side: 1 | -1) {
  const taken = (j: number) => aims.some((a) => a.i === j), i = lockIn(BEAM_RANGE, (j) => taken(j) || chased(j)) ?? lockIn(BEAM_RANGE, taken);
  if (i === undefined) { if (!snipe && !aims.some((a) => a.t < AIM_T)) snipe = { kind: 'palm', side, t: 0, adj: false, rel: false }; return; }
  if (snipe) return;
  aims.push({ side, i, t: 0, at: enemies[i].clone() });
  navigator.vibrate?.(30);
}
/** Rocket button: at the lock closest to the aim, else aim mode. Right forearm, as the button is on the right. */
function pressRocket() {
  if (snipe || aims.some((a) => a.rk)) return;
  if (reload.rocket > 0) { buzz(0, 0.2, 40); return; }
  const i = lockIn(LOCK_RANGE * 1.2);
  if (i !== undefined && drill !== 'rocket') { aims.length = 0; aims.push({ side: -1, i, t: 0, at: enemies[i].clone(), rk: true }); }
  else snipe = { kind: 'rocket', side: -1, t: 0, adj: false, rel: false };
  navigator.vibrate?.(30);
}
/** What the missile button would hit: a lock at any distance that no missile is chasing yet. */
const missileLock = () => (snipe || (drill && ['beam', 'mbeam', 'chest', 'rocket'].includes(drill)) ? undefined : lockIn(Infinity, chased)); // not while another attack is taught
let mslSide: 1 | -1 = -1;
/** Missiles ready in a mission: after RULE.refill s without a shot all are ready again. No end to them on easy, in lessons and in free flight. */
const mag = { n: 0, t: 0 }, counted = () => race.on && RULE.salvo > 0;
/** Missile button let go: one missile per press, the shoulders in turn. A hand already charging for that target stands down. */
function pressMissile() {
  const i = missileLock(); if (i === undefined) return; if (counted()) { if (mag.n <= 0) { buzz(0, 0.2, 40); return; } mag.n--; mag.t = RULE.refill; }
  for (let j = aims.length - 1; j >= 0; j--) if (aims[j].i === i && aims[j].t < AIM_T) aims.splice(j, 1);
  launchMissile(i, mslSide); if (!atkWay || atkWay.done || atkWay.key.startsWith('missile')) attack('missile', mslSide, false); mslSide = mslSide === 1 ? -1 : 1; navigator.vibrate?.(30);
}
/** Hand repulsor shot from that hand to `to`: short cyan beam, recoil, torso jolt, braced stance; kills hostile i. */
function shootBeam(side: 1 | -1, to: THREE.Vector3, i?: number, hit = true) {
  const from = shoulder(side).addScaledVector(to.clone().sub(shoulder(side)).normalize(), 0.65);
  const k = side === 1 ? 0 : 1;
  palmTo[k].copy(to); palmHit[k] = hit; palmBeams[k].aim(palmPos(k), to, hit); palmBeams[k].fire(0.25);
  const fp = palmPos(k).addScaledVector(tmp2.copy(to).sub(from).normalize(), 0.3); // the burst stands just beyond the open hand
  fx.particles.emit(Puff.glow, fp.x, fp.y, fp.z, suit.vel.x, suit.vel.y, suit.vel.z, 0.01, 0.3, 0.75, 0.16, 0, 0, PALM, 1.3);
  suit.vel.addScaledVector(to.clone().sub(from).normalize(), -RECOIL); // pushed back along the beam
  atkAt.copy(to);
  armSeq[side === 1 ? 0 : 1] = { names: [wpnPre() + 'Palm_Fire' + armSfx(side), wpnPre() + 'Palm_Lower' + armSfx(side)], t: 0, at: to.clone() };
  startShot('Recoil_Control_' + (suit.mode === 'cruise' ? 'Cruise' : 'Hover') + armSfx(side)); // the body takes the kick
  if (i !== undefined) kill(i, 'beam');
  buzz(0.55, 0.6, 130); shotCam.shoot('palm', side); audio?.turn('palm', { g: 0.85, pan: -0.25 * side, hush: 0.35 });
  aimTwV += side * 7; // the firing shoulder is driven back
  leanV -= 4; // torso jolts back, the brace pulls it forward again
  if (suit.mode === 'hover' || suit.mode === 'ground') stance = STANCE_T;
  navigator.vibrate?.(20);
}
// Aim mode: hand beam (FIRE), chest beam (both) or rocket (ROCKET) with nothing locked. While the button is held the view goes in
// close behind what fires, time runs at a quarter, and dragging the held button (or the view) moves the aim; letting go fires at the
// aim point, whatever is there. A hostile held close to the aim is taken as the target (`snipeLock`, double red box). A tap fires
// straight ahead without the close view. The rocket flies ROCKET_SPEED and bursts where it hits; missiles need a lock.
type AimKind = 'palm' | 'chest' | 'rocket';
const AIM_MODE = { palm: { range: 330, fov: 42, zoom: 2, rate: 0.4 }, chest: { range: 600, fov: 50, zoom: 2, rate: 0.5 }, rocket: { range: 5000, fov: 35, zoom: 4, rate: 0.25 } }; // m, deg, deg closer over 1.5 s, rad/s at full throw
const SCOPE_T = 0.18, BLAST_R = 9; // s: a press this long opens the view; m
const ROCKET_SPEED = 5000; // m/s
let snipe: { kind: AimKind; side: 1 | -1 | 0; t: number; adj: boolean; rel: boolean } | null = null, snipeAt = new THREE.Vector3(), snipeC = 0, snipeFov = 35, // rel: let go before it was ready
   snipeS = 0, snipeYaw = 0, snipePitch = 0, snipeHold = 0, snipeSide = 1, snipeT = 0;
let snipeLock: number | null = null;
/** The first wall or ground on the way from a to b, or null. */
function wallTo(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3 | null {
  if (clearLine(a, b)) return null;
  let lo = 0, hi = 1; for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (clearLine(a, tmp2.copy(a).lerp(b, m))) lo = m; else hi = m; }
  return a.clone().lerp(b, lo);
}
const scoped = () => !!snipe && !snipe.rel && snipe.t > SCOPE_T;
/** Where the aim point of the screen lies: the first wall or ground along it, or `range` m out in the open (hit false). */
function aimPoint(range: number): { p: THREE.Vector3; hit: boolean } {
  const far = camera.position.clone().addScaledVector(aimRay(), range), w = wallTo(camera.position, far);
  return { p: w ?? far, hit: !!w };
}
/** Fires the weapon being aimed at the aim point, or at the hostile there. */
function fireAimed() {
  if (!snipe) return;
  const { kind, side } = snipe, close = snipeS > 0.3, { p, hit } = aimPoint(AIM_MODE[kind].range), o = camera.position, d = p.clone().sub(o), len = d.length(); d.normalize();
  let i = snipeLock !== null && alive(snipeLock) ? snipeLock : undefined;
  if (i === undefined) { let best = len; enemies.forEach((e, k) => { if (!alive(k)) return; const v = e.clone().sub(o), t = v.dot(d); if (t > 3 && t < best && v.addScaledVector(d, -t).length() < drones.hit(k) + 1) best = t, i = k; }); }
  const to = i !== undefined ? enemies[i].clone() : p;
  if (kind === 'palm') shootBeam(side as 1 | -1, to, i, hit || i !== undefined);
  else if (kind === 'rocket') fireRocket(side as 1 | -1, i, to, hit);
  else fireChest(to);
  snipe = null;
  if (close && kind !== 'rocket') snipeHold = kind === 'chest' ? 0.8 : 0.45; else if (!close) snipeHold = 0;
}
const rockets: { p: THREE.Vector3; t: number; age: number; s: number; to: THREE.Vector3; hit: boolean }[] = []; // t: hostile, -1 = the point `to` (hit: something is there)
/** World position of that forearm's weapon bay (side +1 = left arm). */
const bayPos = (side: 1 | -1) => arms[side === 1 ? 0 : 1].elbow.localToWorld(new THREE.Vector3(side * 0.06, -0.15, 0));
function fireRocket(side: 1 | -1, i: number | undefined, to: THREE.Vector3, hit = true) {
  reload.rocket = cfg.rocketReload;
  const p = bayPos(side);
  rockets.push({ p, t: i ?? -1, age: 0, s: newSmoke(), to: to.clone(), hit }); fx.smoke.set(smokeSlot, p, 1);
  arms[side === 1 ? 0 : 1].fired = true; // the rocket left the bay
  armSeq[side === 1 ? 0 : 1] = { names: [wpnPre() + 'Forearm_Recoil' + armSfx(side), wpnPre() + 'Forearm_Lower' + armSfx(side)], t: 0, at: to.clone() };
  startShot('Recoil_Control_' + (suit.mode === 'cruise' ? 'Cruise' : 'Hover') + armSfx(side));
  suit.vel.addScaledVector(to.clone().sub(p).normalize(), -CHEST_RECOIL); // kicks like the chest beam
  leanV -= 6;
  buzz(0.95, 0.6, 260); shotCam.shoot('rocket', side); audio?.play('rocket', { pan: -0.3 * side, hush: 0.7 }); snipeHold = Math.min(1.1, 0.45 + to.distanceTo(p) / ROCKET_SPEED); // stays in the scope until the hit is seen
  navigator.vibrate?.([40, 30, 60]);
}
/** Missile from behind that shoulder (body +X is the left), tossed up clear of the suit; its motor lights after EJECT s and it turns in. */
const EJECT = 0.3;
function launchMissile(i: number, side: 1 | -1) {
  const p = new THREE.Vector3(0.15 * side, 0.12, -0.17).applyQuaternion(suit.q).add(suit.pos);
  const out = new THREE.Vector3(0.35 * side, 1, -0.35).applyQuaternion(suit.q).multiplyScalar(7);
  missiles.push({ p, v: over(suit).add(out), t: i, age: 0, s: newSmoke() }); fx.smoke.set(smokeSlot, p, 0.02);
  buzz(0.35, 0.7, 180); shotCam.shoot('missile', side); audio?.play('missile', { g: 0.85, pan: -0.35 * side, hush: 0.4 });
}
function updateMissiles(dt: number) {
  if (mag.t > 0 && (mag.t -= dt) <= 0) { mag.t = 0; mag.n = RULE.salvo; }
  for (let j = missiles.length - 1; j >= 0; j--) {
    const m = missiles[j], e = enemies[Math.max(0, m.t)];
    m.age += dt;
    const to = e.clone().sub(m.p), d = to.length();
    if (m.t >= 0 && alive(m.t) && d < 4) { // hit
      kill(m.t, 'missile'); fx.smoke.set(m.s, m.p, 0);
      missiles.splice(j, 1); continue;
    }
    { const q = dodgers.get(m.t); if (q && q.rest <= 0 && m.age > EJECT && d < DODGE.near) { q.rest = DODGE.rest; q.t = DODGE.for; q.v.set(-to.z, 0, to.x).setLength(DODGE.v * (Math.random() < 0.5 ? 1 : -1)).setY(9); m.t = -1; say('회피 드론이 미사일을 피했습니다. 바로 한 발 더 쏘세요'); } }
    if (m.t < 0) { m.gone = (m.gone ?? 0) + dt; m.p.addScaledVector(m.v, dt); fx.smoke.set(m.s, m.p, Math.max(0.02, 1 - m.gone)); if (m.gone > 1 || wallTo(m.p.clone().addScaledVector(m.v, -dt), m.p)) { explode(m.p.clone(), 3); fx.smoke.set(m.s, m.p, 0); missiles.splice(j, 1); } continue; }
    if (m.age > 16 || !alive(m.t)) { fx.smoke.set(m.s, m.p, 0); missiles.splice(j, 1); continue; }
    const speed = Math.min(40 + Math.max(0, m.age - EJECT) * 200, 180 + 270 * THREE.MathUtils.clamp((d - 500) / 1500, 0, 1)); // boosts to 180 m/s; up to 450 while the target is far (3 km in about 11 s)
    let top = 0; // a building in the way: up and over it
    if (m.age > 0.2) for (const b of buildingsAlong(m.p, e)) if (b.h > top && throughBox(m.p, to, b)) top = b.h;
    if (top) { const low = top + 12 - m.p.y; to.setY(0); to.setLength(1).setY(low > 0 ? Math.min(3, 0.4 + low / 12) : 0).setLength(d); }
    m.v.lerp(to.multiplyScalar(speed / Math.max(d, 1e-3)), m.age < EJECT ? 0 : Math.min(1, dt * 6)); // steers in after launch
    const next = m.p.clone().addScaledVector(m.v, dt), w = m.age > 0.3 ? wallTo(m.p, next) : null;
    if (w) { explode(w, 5); fx.smoke.set(m.s, w, 0); missiles.splice(j, 1); continue; } // flew into a wall
    m.p.copy(next);
    fx.smoke.set(m.s, m.p, THREE.MathUtils.clamp((m.age - EJECT) / 0.12, 0.02, 1));
  }
  for (let j = rockets.length - 1; j >= 0; j--) { // straight to the lock at ROCKET_SPEED, on a line of smoke
    const r = rockets[j];
    r.age += dt;
    if (r.age > 3) { fx.smoke.set(r.s, r.p, 0); rockets.splice(j, 1); continue; }
    if (r.t >= 0 && alive(r.t)) r.to.copy(enemies[r.t]); else r.t = -1; // its target is gone: on to the last place
    const to = r.to.clone().sub(r.p), d = to.length(), step = ROCKET_SPEED * dt, there = d <= step;
    const next = there ? r.to.clone() : r.p.clone().addScaledVector(to, step / d), w = wallTo(r.p, next);
    if (w && w.distanceTo(r.to) > 4) { fx.smoke.set(r.s, w, 0.6); explode(w, 8); rockets.splice(j, 1); continue; } // a wall on the way
    r.p.copy(next);
    fx.smoke.set(r.s, r.p, there ? 0.6 : 1);
    if (!there) continue;
    if (r.t >= 0) kill(r.t, 'rocket'); else if (r.hit) explode(r.p.clone(), 8);
    if (r.hit || r.t >= 0) enemies.forEach((e, i) => { if (alive(i) && e.distanceTo(r.p) < BLAST_R) kill(i, 'rocket'); });
    rockets.splice(j, 1);
  }
  fill(missileGeo, [...missiles, ...rockets].map((m) => m.p));
  for (let j = aims.length - 1; j >= 0; j--) {
    const a = aims[j], was = a.t;
    if (alive(a.i)) a.at.copy(enemies[a.i]); // the arm tracks the target live (after the hit it holds the last spot)
    // Held: the arm points and the charge waits, full. Let go: it fires (a tap as soon as it is charged). Both buttons: the chest instead.
    if (a.rk ? !rkWas : !held[a.side]) a.rel = true;
    if (a.t < AIM_T && !alive(a.i)) { aims.splice(j, 1); continue; } // its target is gone before the shot
    const go = a.rel ? dt : Math.max(0, Math.min(dt, AIM_T - 1e-4 - a.t));
    if (!a.rel && a.t + dt >= AIM_T && was + 1e-3 < AIM_T - 1e-4) buzz(0, 0.3, 40); // ready
    if (a.rk) { a.t += go; if (was < AIM_T && a.t >= AIM_T) fireRocket(a.side, alive(a.i) ? a.i : undefined, a.at.clone()); if (a.t > AIM_T + AIM_HOLD) aims.splice(j, 1); continue; }
    if (a.t < AIM_T && chestReady() && held[1] && held[-1]) {
      aims.splice(j, 1); continue;
    }
    a.t += go;
    if (was < AIM_T && a.t >= AIM_T && alive(a.i)) { // fire from the pointing hand: short cyan beam, instant hit
      const w = wallTo(shoulder(a.side), enemies[a.i]); // behind a wall by now: the beam burns the wall
      if (w || enemies[a.i].distanceTo(suit.pos) > BEAM_RANGE * 1.15) shootBeam(a.side, w ?? enemies[a.i].clone(), undefined, !!w); else shootBeam(a.side, enemies[a.i].clone(), a.i);
    }
    if (a.t > AIM_T + AIM_HOLD) aims.splice(j, 1);
  }
  // Palm charge: grows over the last CHARGE_T s before the shot; a firing beam keeps leaving the palm.
  palmBeams.forEach((b, k) => {
    const a = aims.filter((x) => !x.rk && x.side === (k === 0 ? 1 : -1) && x.t < AIM_T).pop();
    if (snipe?.kind === 'palm' && snipe.side === (k === 0 ? 1 : -1)) { palmTo[k].copy(snipeAt); palmHit[k] = true; b.charge(THREE.MathUtils.clamp(1 - (AIM_T - snipe.t) / CHARGE_T, 0, 1)); }
    else if (a && alive(a.i)) { palmTo[k].copy(a.at); b.charge(THREE.MathUtils.clamp(1 - (AIM_T - a.t) / CHARGE_T, 0, 1)); } else b.charge(0);
    if (b.state !== 'idle') b.aim(palmPos(k), palmTo[k], palmHit[k]);
  });
  // Chest reactor: both buttons held CHEST_T s charges it (glow grows); letting go fires one wide beam.
  reload.rocket = Math.max(0, reload.rocket - dt); reload.chest = Math.max(0, reload.chest - dt);
  if (held[1] && held[-1] && chestReady()) {
    if (chestT === 0) chestI = snipe ? null : lockIn(CHEST_LEN) ?? null, chestAt = null; // the lock closest to the aim
    if (chestI !== null && !chestFired) { // the body turns to it and follows it until the shot
      if (alive(chestI)) (chestAt ??= new THREE.Vector3()).copy(enemies[chestI]);
      if (chestAt) dragYaw = THREE.MathUtils.euclideanModulo(Math.atan2(chestAt.x - suit.pos.x, chestAt.z - suit.pos.z) - (suit.mode === 'ground' || suit.mode === 'hover' ? suit.look : suit.heading) + Math.PI, 2 * Math.PI) - Math.PI;
    }
    const was = chestT; chestT += snipe ? realDt : dt; if (was < CHEST_T && chestT >= CHEST_T) buzz(0, 0.4, 60);
  } else { // let go: fires if it is charged (in aim mode fireAimed has done it), else nothing
    if (chestT >= CHEST_T && !chestFired && !snipe && chestReady()) fireChest();
    chestT = 0; chestFired = false;
  }
  // Chest charge over the last CHEST_T - CHEST_AIM s (toward the lock, else straight ahead); the beam follows the chest.
  chestBeam.charge(chestT > CHEST_AIM && !chestFired ? Math.min(1, (chestT - CHEST_AIM) / (CHEST_T - CHEST_AIM)) : 0);
  if (chestBeam.state === 'charge') chestTo.copy(chestAt ?? snipeAt);
  if (chestBeam.state !== 'idle') chestBeam.aim(chestPos(), chestTo, chestBeam.state !== 'charge' && chestHit);
  chestPose = chestT > 0 ? 1 : Math.max(0, chestPose - dt / 0.6); // braced pose through the charge, 0.6 s after
  const now = performance.now();
  enemies.forEach((_, i) => { if (respawnAt[i] && now > respawnAt[i]) { if (drones.isFilm(i) && (training.now || race.on) && drill !== 'hunt') { respawnAt[i] = now + 3000; return; } respawnEnemy(i); respawnAt[i] = 0; } });
  moveEnemies(dt);
  enemyDots.visible = !drones.renderer;
  if (enemyDots.visible) enemyGeo.setFromPoints(enemies);
}
let ltWas = false, rtWas = false, msWas = false, rkWas = false, rkWait = false; const waiting: Record<number, boolean> = { 1: false, [-1]: false };
let paused = false, slow = false, fpv = false, acc = 0, landShake = 0, brakeFlash = 0;
let atkS = 0, atkHold = 0, atkSide = 1; // repulsor attack camera blend; cruise hold after the shot; firing hand
const atkAt = new THREE.Vector3(), atkDir = new THREE.Vector3(0, 0, 1), chestDir = new THREE.Vector3(0, 0, 1);
let killYaw = 0, killPitch = 0; const tmpQ = new THREE.Quaternion();
const BODY_FOV = 44; // body cam of the hand beam: narrow, so the hand is large in the picture
let atkV = 0, bodyCam = 0, atkSideS = 1, chestS = 0, atkChest = false; // eased shoulder, eased chest framing; the last attack was the chest beam
let wasLand = false, wasRoll = false, wasSlam = false, hitT = 9; // hitT: s since a hard landing
const turnSide = () => (Math.abs(turnW) > 0.4 ? Math.sign(turnW) : 0);
let hardPose = 0, softDip = 0, climbS = 0, vcS = 0, sideS = 0, camTilt = 0; // landing pose timers, smoothed wingman-camera blend
let gui: GUI | null = null;
const pcDir = new THREE.Vector3(); // the mouse's view at the last picture (0: another camera had it)
const camOff = new THREE.Vector3(0, 3, -8), camVel = new THREE.Vector3(); // offset from the suit
let camYaw = 0; // hover camera direction, trails the body's facing
let dragS = 0; // smoothed 0..1 while dragging to turn: the camera steps aside so the aim point stays visible
let lastMode = suit.mode;
let man = 0, lead = 0, fovS = 60, lastHeading = 0; // smoothed camera drama state

/** The canyon's start: over the river, the red walls ahead. */
const CANYON = { x: 0, up: 330, z: 0, heading: 2.6 };
function resetAll() {
  suit.reset(); pcAnew = true; suit.land = den.now ? { at: landY } : terra; if (hills) suit.pos.y += landY(0, 0); if (land) { suit.pos.set(CANYON.x, landY(CANYON.x, CANYON.z) + CANYON.up, CANYON.z); suit.heading = suit.look = suit.lastLook = CANYON.heading; suit.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), CANYON.heading); } look = null; atkWay = null; moveCam.reset(); hitT = 9; if (mapName === 'sky') stage(suit, { mode: 'cruise', v: HEAD, y: HOME[1], at: [HOME[0], HOME[2], 0] }, HOME[0], HOME[2]), suit.wind = new THREE.Vector3(0, 0, -HEAD), suit.skin = suitSkin;
  snipe = null;
  camOff.set(0, 3, -8);
  camVel.set(0, 0, 0);
  camYaw = 0; if (land) { camOff.applyAxisAngle(new THREE.Vector3(0, 1, 0), CANYON.heading); camYaw = lastHeading = CANYON.heading; }
  thrustFeel.reset(); body?.reset();
  fx.trails.clear(); fx.smoke.clear();
}
resetAll();

function toggleGui() {
  if (gui) { gui.destroy(); gui = null; return; }
  gui = new GUI({ title: 'Tuning (G)' });
  for (const k of Object.keys(cfg) as (keyof typeof cfg)[]) {
    const v = cfg[k];
    gui.add(cfg, k, 0, Math.max(1, v * 3));
  }
  gui.add({ copy: () => navigator.clipboard?.writeText(JSON.stringify(cfg, null, 2)) }, 'copy').name('Copy JSON');
}

/** A word on the screen for a moment (the hour chosen). */
const word = document.createElement('div'); word.id = 'word'; document.body.append(word);
let wordT = 0;
const say = (t: string) => { word.textContent = t; word.classList.add('on'); clearTimeout(wordT); wordT = window.setTimeout(() => word.classList.remove('on'), 1300); };
const toMap = (u: URL, m: string) => { if (m === 'manhattan') u.searchParams.delete('map'); else u.searchParams.set('map', m); };
const actions: Record<string, () => void> = {
  Backspace: () => startOver(),
  KeyP: () => (paused = !paused),
  KeyT: () => (slow = !slow),
  KeyG: toggleGui,
  KeyJ: () => (dbgGroup.visible = !dbgGroup.visible),
  KeyH: () => document.body.classList.toggle('nohud'),
  KeyM: () => { if (!race.open && !training.open && !settings.open) mapUI.show(!mapUI.open); },
  KeyB: () => (fpv = !fpv),
  KeyN: () => { if (!city || old) return; setHour(ORDER[(ORDER.indexOf(hour) + 1) % ORDER.length]); say(HOURS[hour].name); },
};
addEventListener('keydown', (e) => { if (!e.repeat) actions[e.code]?.(); });
// Pad buttons (standard numbering; Xbox / PlayStation): Options = pause and menu, Triangle = camera view, touchpad = HUD, Circle =
// emergency stop (in a free fall: thrust back), Square = thrust off; Create held 1 s = reset. Polled each frame; menus: padui.ts.
/** Drops whatever is held and aimed, nothing fires; the buttons count again once all of them have been let go. */
function cancelAim() {
  for (let j = aims.length - 1; j >= 0; j--) if (aims[j].t < AIM_T) aims.splice(j, 1);
  if (snipe) { snipe = null; snipeHold = 0; }
  aimOff = true; chestT = 0; chestFired = msWas = rkWas = rkWait = ltWas = rtWas = held[1] = held[-1] = waiting[1] = waiting[-1] = false; pend[1] = pend[-1] = -1;
  buzz(0, 0.25, 50); navigator.vibrate?.(15);
}
let aimOff = false; const pend: Record<number, number> = { 1: -1, [-1]: -1 }; // pend: s a BEAM press has waited for the other one (both within CHORD s = chest beam), -1 = none
const CHORD = 0.15;
const aiming = () => !!snipe || chestT > 0 || msWas || aims.some((a) => a.t < AIM_T);
addEventListener('keydown', (e) => { if (e.code === 'Escape' && aiming()) cancelAim(); });
const padActions: Record<number, () => void> = { 9: actions.KeyP, 3: actions.KeyB, 17: actions.KeyH, 1: () => { if (aiming()) cancelAim(); else suit.ask = 'stop'; }, 2: () => (suit.ask = 'cut') };
let holdReset = 0; // s Create / View is held: 1 s = back to the start
/** A pulse on the pad in use; the steady thrust rumble waits for it. */
function buzz(strong: number, weak: number, ms: number) {
  if (source !== 'pad') return;
  gamepad()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); lastRumble = performance.now() + ms - 60;
}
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
/** Sizes the picture and the HUD to the window. Asked before every picture, not on 'resize': an iPhone that starts the app upright and turns it
 *  sends its last 'resize' while the window still reads as a square, and no other after it. */
let fitW = 0, fitH = 0;
function fit() {
  const W = innerWidth, H = innerHeight; if ((W === fitW && H === fitH) || !W || !H) return;
  fitW = W; fitH = H; renderer.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix();
  hudc.width = W * hudDpr; hudc.height = H * hudDpr;
}

// --- Audio: recordings in layers (sound.ts), loaded on the first gesture ---
/** iPhone: page sound counts as a ringer sound and goes quiet with the silent switch; as playback it does not. With the sound off, other apps' music goes on. */
function audioRole() { const a = (navigator as Navigator & { audioSession?: { type: string } }).audioSession; if (a) try { a.type = sound.on ? 'playback' : 'ambient'; } catch { /* older iOS */ } }
function startAudio() {
  if (audio) return; audioRole();
  audio = new Sound(new AudioContext({ latencyHint: 'interactive' }), mapName === 'canyon' || mapName === 'ruins' || mapName === 'sky' ? mapName : 'city'); audio.mute(!sound.on); void audio.load(`${import.meta.env.BASE_URL}sounds/`); music = new Music(audio.ctx as AudioContext, `${import.meta.env.BASE_URL}music/`);
}
/** What the music goes by (music.ts). */
const moment = (): Moment => { const r = race.run; return { home: race.atHome, map: mapName, lesson: !!training.now, ending: race.ending, run: r ? { id: r.c.id, kind: r.c.kind, hot: !!r.pushing || (r.c.id === 'skydeck' && r.gate >= 2) || (r.c.id === 'nest' && r.gate >= 6) } : null }; };
// Phones stop the sound on a call or a locked screen: any touch wakes it.
// iOS takes only the end of a touch for a press that may start sound, so every kind is listened to.
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, () => { const c = audio?.ctx as AudioContext | undefined; if (c && c.state !== 'running') c.resume().catch(() => {}); if (sound.on && tune !== 'off') music?.unlock(scoreFor(moment())); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { const c = audio?.ctx as AudioContext | undefined; if (c) void (document.hidden ? c.suspend() : c.resume()); music?.sleep(document.hidden); });
/** Where a sound comes from: distance (m) and side (-1 left .. 1 right) as the camera hears it. */
const heard = (p: THREE.Vector3) => { const v = p.clone().sub(camera.position), d = v.length(); return { d: Math.max(0, d - 6), pan: d > 1 ? (v.applyQuaternion(tmpQ.copy(camera.quaternion).invert()).x / d) * 0.8 : 0 }; };
let stepsWas = 0, built = 0;
const firstGesture = () => {
  startAudio();
  if (mobile) {
    document.documentElement.requestFullscreen?.().catch(() => {});
    (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape').catch(() => {});
  }
};
addEventListener('pointerdown', firstGesture, { once: true });
addEventListener('keydown', firstGesture, { once: true });

let lastRumble = 0, padTold = false;
/** A boost, launch or climb begins: flash at the nozzles, the body leans into it, a thump and a short pulse. */
function thrustOnset(k: number) {
  for (const n of nozzles) if (n.length > 0.06) n.kick(k);
  leanV += FEEL.lean * k;
  audio?.play('ignite', { g: 0.35 + 0.5 * Math.min(k, 1.2), r: 1.12 - 0.22 * Math.min(k, 1.2) });
  if (!suit.launched) navigator.vibrate?.(Math.round(15 + 25 * k)); // a launch has its own
  if (suit.launched || suit.mode !== 'hover') buzz(0.15 + 0.4 * Math.min(k, 1), 0.25, 130); // still while hovering, a climb too
}
let barredAt = -1e9, walkedWas = false, riverT = 0, riverTurn = 0, riverWant = 1200, riverNear = 1200, hornT = 6; // how near the canyon's river is, as heard
function feel(now: number, ratio: number, speed: number) {
  if (music) { const m = moment(); music.update(scoreFor(m), sound.on ? loudness(tune, m, { paused, talks: story.talks }) : 0, 1 / 60); }
  if (audio) {
    const floor = suit.obstacles.reduce((f, b) => (Math.abs(suit.pos.x - b.x) < b.hx && Math.abs(suit.pos.z - b.z) < b.hz && b.h <= suit.pos.y ? Math.max(f, b.h) : f), 0), h = suit.pos.y - cfg.comHeight - landY(suit.pos.x, suit.pos.z);
    built += ((land ? 0.02 : suit.water ? 0.1 : Math.min(1, 0.25 + suit.obstacles.length / 24)) - built) * 0.03;
    if (land && (riverT -= 1) < 0) { riverT = 12; let d = 1200; for (let k = 0; k < 90; k++) { const a = (k + riverTurn) * 2.4, r = 9 * k * (1 + k / 110); if (r > d) break; if (waterAt(suit.pos.x + Math.cos(a) * r, suit.pos.z + Math.sin(a) * r)) { d = r; break; } } riverTurn = (riverTurn + 0.37) % 2.6; riverWant = Math.hypot(d, Math.max(0, suit.pos.y - 4)); } // y = 0 is the river
    riverNear += (riverWant - riverNear) * 0.04;
    let trainAway = Infinity; if (land && traffic.here) { for (const c of traffic.cars) { const p = traffic.place(c).p; trainAway = Math.min(trainAway, Math.hypot(p[0] - suit.pos.x, p[1] - suit.pos.y, p[2] - suit.pos.z)); }
      if (!paused && (hornT -= 1 / 60) < 0) { hornT = 26 + Math.random() * 24; if (trainAway < 1800) { const p = traffic.place(traffic.cars[0]).p; audio.play('horn', { g: 1.5, d: Math.hypot(p[0] - suit.pos.x, p[1] - suit.pos.y, p[2] - suit.pos.z) * 0.35, pan: THREE.MathUtils.clamp(bearing(new THREE.Vector3(...p)).right, -1, 1) * 0.6 }); } } }
    const palm = (side: 1 | -1) => { const a = aims.find((x) => !x.rk && x.side === side && x.t < AIM_T); return snipe?.kind === 'palm' && snipe.side === side ? Math.min(1, snipe.t / AIM_T) : a ? a.t / AIM_T : 0; };
    const rk = snipe?.kind === 'rocket' ? Math.min(1, snipe.t / AIM_T) : Math.max(0, ...aims.filter((x) => x.rk && x.t < AIM_T).map((x) => x.t / AIM_T));
    audio.update({ ratio, speed, paused, mode: suit.mode, onGround: suit.onGround, height: floor > 0 && !land ? Math.max(0, h * 0.75) : Math.max(0, h), built, flaps: Math.min(1, Math.max(airbrake.s, 0.62 * backJet.back.s, 0.5 * backJet.calf.s)),  back: backJet.k, charge: [palm(1), palm(-1)],
      water: riverNear, inside: city?.deep ?? 0, train: land ? [trainAway, traffic.v] : undefined, chest: chestT > 0 && !chestFired ? Math.min(1, chestT / CHEST_T) : 0, rocket: rk, beam: chestBeam.state === 'fire' ? 1 : 0, slow: paused ? 1 : slowNow, rain: city && !old ? WEATHER[weather].rain : 0, bay: film.scene?.check ? 1 : 0 });
    if (weight.steps !== stepsWas) { stepsWas = weight.steps; if (suit.onGround) audio.stride(Math.min(1, speed / cfg.runSpeed), undefined, city && !old ? WEATHER[weather].rain : 0); }
    const goes = suit.mode === 'ground' && speed > 0.35; if (goes && !walkedWas) audio.motor(0.56, 0.2); walkedWas = goes; // setting off: the first leg lifts before any foot has landed
  }
  if (suit.lowRoof) say('동굴 안에서는 걷거나 뛰기만 할 수 있어요'); else if (suit.barred && now - barredAt > 4000) { barredAt = now; say('착륙장에 내려 걸어 들어가세요'); }
  const act = gamepad()?.vibrationActuator;
  if (suit.braked) {
    buzz(0.3, 0.4, 90); // the hit itself comes with the legs, 0.2 s later
    navigator.vibrate?.(80);
  } else if (suit.hardLanded) {
    buzz(1, 1, 300);
    navigator.vibrate?.(200);
  } else if (act && !paused && source === 'pad' && now - lastRumble > 100) {
    const [s, w] = steadyRumble(suit.mode, suit.vel, thrustFeel.acc); lastRumble = now;
    if (w > 0.02) act.playEffect('dual-rumble', { duration: 120, strongMagnitude: s, weakMagnitude: w });
  }
  if (suit.mode !== lastMode) {
    navigator.vibrate?.(40);
    lastMode = suit.mode;
    document.body.classList.toggle('cruise', suit.mode === 'cruise'); // dims LT/RT
  }
}

// --- Loop ---
let sunK = 1;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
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
fit();

/** Pilot frame: hover = facing +Z with head up; cruise = head first (+Y) with the back (-Z) up. */
function attitude() {
  const cruise = suit.mode === 'cruise';
  const q = suit.mode === 'hover' && !suit.slam ? suit.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Y, suit.look - suit.heading)) : suit.q; // hover: the lean as seen in the view, whichever way the body faces
  const nose = new THREE.Vector3(0, cruise ? 1 : 0, cruise ? 0 : 1).applyQuaternion(q);
  const up = new THREE.Vector3(0, cruise ? 0 : 1, cruise ? -1 : 0).applyQuaternion(q);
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
function drawHud(pitch: number, roll: number, hdg: number, left: string[], right: string[], path: { x: number; y: number } | null) {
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

  const afoot = suit.mode === 'ground'; // on foot: only the way one looks, how fast and how high; no ladder, no bank
  // Pitch ladder, clipped to a band so the sides stay clear.
  if (!afoot) { c.save();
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
  c.restore(); }

  // Boresight: where the nose points, fixed at the center (a W with wings).
  c.beginPath(); for (const [i, [x, y]] of ([[-1.5, 0], [-0.8, 0], [-0.4, 0.6], [0, 0], [0.4, 0.6], [0.8, 0], [1.5, 0]] as const).entries()) c[i ? 'lineTo' : 'moveTo'](cx + x * s, cy + y * s); c.stroke();
  // Flight path marker (FPV): where the suit really goes, on the ladder's scale (circle, wings, fin). Too far out: it waits at the edge, faint.
  if (path) {
    const m = pin(path.x * k, -path.y * k, W * 0.1, H * 0.14), x = cx + m.x, y = cy + m.y, r = s * 0.45;
    c.globalAlpha = m.held ? 0.45 : 1; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.stroke();
    line(x - r - s * 0.8, y, x - r, y); line(x + r, y, x + r + s * 0.8, y); line(x, y - r - s * 0.55, x, y - r); c.globalAlpha = 1;
  }

  // Speed (left) and altitude (right) boxes, extra readouts under them. Each on a dark pane: readable before bright walls and screens.
  if (suit.indoors) { /* nothing to read from them in the base */ } else {
  const box = (x: number, txt: string, alignRight: boolean) => {
    const tw = c.measureText(txt).width + fs, bh = fs * 1.6, bx = alignRight ? x - tw : x;
    { const s0 = c.fillStyle, l = alignRight ? right : left, pw = Math.max(tw, ...l.slice(1).map((t) => c.measureText(t).width + fs * 0.7)); c.fillStyle = 'rgba(0,14,10,0.42)'; c.fillRect(alignRight ? x - pw + (pw > tw ? fs * 0.35 : 0) : x - (pw > tw ? fs * 0.35 : 0), cy - bh / 2, pw, bh * (1 + 0.85 * (l.length - 1))); c.fillStyle = s0; }
    c.strokeRect(bx, cy - bh / 2, tw, bh);
    c.textAlign = 'center'; c.fillText(txt, bx + tw / 2, cy);
  };
  font(fs);
  const lx = W * 0.1, rx = W * 0.9;
  box(lx, left[0], false); box(rx, right[0], true);
  c.textAlign = 'left'; left.slice(1).forEach((t, i) => c.fillText(t, lx, cy + fs * (2 + i * 1.3)));
  c.textAlign = 'right'; right.slice(1).forEach((t, i) => c.fillText(t, rx, cy + fs * (2 + i * 1.3)));
  }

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

  if (afoot) return;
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
/** Does the way a + d (0..1) go through box k? */
function throughBox(a: THREE.Vector3, d: THREE.Vector3, k: Building) {
  let t0 = 0, t1 = 1;
  for (const [p, v, lo, hi] of [[a.x, d.x, k.x - k.hx, k.x + k.hx], [a.y, d.y, 0, k.h], [a.z, d.z, k.z - k.hz, k.z + k.hz]]) {
    if (Math.abs(v) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    const u = (lo - p) / v, w = (hi - p) / v;
    t0 = Math.max(t0, Math.min(u, w)); t1 = Math.min(t1, Math.max(u, w));
    if (t0 > t1) return false;
  }
  return true;
}
/** Line of sight: the segment a-b misses the ground and every building box. */
function clearLine(a: THREE.Vector3, b: THREE.Vector3) {
  if (land) return land.clear(a.x, a.y, a.z, b.x, b.y, b.z);
  if (a.y < 0 || b.y < 0 || (hills && !hills.clear(a.x, a.y, a.z, b.x, b.y, b.z))) return false;
  const d = b.clone().sub(a);
  for (const k of buildingsAlong(a, b)) if (throughBox(a, d, k)) return false;
  return true;
}
let loadWas: THREE.Vector3 | null = null; const spin = new THREE.Quaternion(), flat3 = new THREE.Vector3();
/** What the mission has for his hands now: a train to hold, a crate to take, carry or set down. */
function haulNow(dt: number): Hold | null {
  const r = race.run, grip = r?.pushing && !r.done ? r.grip : null; if (grip || pushing.h.w > 0) { const h = pushing.update(dt, !!grip, grip?.at ?? [0, 0, 0], grip?.way ?? [0, 0, 1], grip?.kind ?? 'a', traffic.v); if (h.w > 0) return h; }
  let l: Load | null = null; const job = r && !r.done && !r.failed ? r.rail?.load ?? null : null; if (air?.people) { const h = grip2.update(dt, air.people.on, { p: suitObj.position, q: suitObj.quaternion }); if (grip2.busy || h.each![0] + h.each![1] > 0) return h; }
  if (job) { const [x, y, z] = job.p; l = { at: job.at, rest: new THREE.Vector3(x, y, z), turn: spin.clone().setFromAxisAngle(Y, job.d ? Math.atan2(-job.d[2], job.d[0]) : job.yaw), k: job.k, floor: job.at === 'take' ? y - CRATE / 2 : null };
    if (job.at === 'set') { l.v = loadWas && dt > 0 ? l.rest.clone().sub(loadWas).divideScalar(dt) : new THREE.Vector3(); (loadWas ??= new THREE.Vector3()).copy(l.rest); } else loadWas = null; }
  carryTilt += ((carry.holds && suit.mode === 'hover' ? 0.3 + 0.62 * THREE.MathUtils.smoothstep(suit.vel.x * Math.sin(suit.heading) + suit.vel.z * Math.cos(suit.heading), 1, 13) : 0) - carryTilt) * (1 - Math.exp(-dt * 3.2)); if (carryTilt > 0.002) suitObj.quaternion.multiply(hq0.setFromAxisAngle(X, carryTilt)); // under a load he flies aslant, arms up
  const h = carry.update(dt, l, { p: suitObj.position, q: suitObj.quaternion });
  if (carry.event === 'up') { audio?.play('land', { g: 0.5, r: 1.25 }); audio?.play('servo', { g: 0.45, r: 0.8 }); body.beat('land', 0.35); buzz(0.5, 0.4, 140); navigator.vibrate?.(30); } else if (carry.event === 'off') { audio?.play('land', { g: 0.6, r: 0.95 }); buzz(0.4, 0.3, 110); }
  if (l && !l.air && l.k > 0.1 && l.at !== 'held' && moveKind !== 'load') { moveCam.start('load', 1); moveKind = 'load'; } else if (moveKind === 'load' && !(l && l.k > 0) && moveCam.w < 0.02) moveKind = ''; loadBusy = !!l && !l.air && l.at !== 'held' && l.k > 0.1;
  return carry.shown ? h : null;
}
/** The night at Times Square (stay.ts). */
const combView = den.now ? new CombView(scene, COMB.n) : null;
const stayView = mapName === 'manhattan' ? new StayView(scene) : null;
let loadBusy = false, carryTilt = 0;
const hq0 = new THREE.Quaternion(), hq1 = new THREE.Quaternion(), hv0 = new THREE.Vector3(), hv1 = new THREE.Vector3();
/** Bends the suit to it: trunk, then the legs onto the ground or hanging, then the wrists onto the load and the hands round it. */
function haulPose(h: Hold) {
  const w = h.w; suitObj.position.lerp(h.p, w); suitObj.quaternion.slerp(h.q, w);
  if (w > 0) { rig.root.quaternion.slerp(hq0.identity(), w); rig.waist.quaternion.slerp(hq0.setFromAxisAngle(X, h.prone ? -0.05 : 0.1), w); rig.chest.quaternion.slerp(hq0.setFromAxisAngle(X, h.prone ? -0.1 : 0.12), w); }
  suitObj.updateMatrixWorld(true);
  if (w > 0.002) for (const [li, l] of legs.entries()) {
    const [a, k] = h.legs[li], g = [a, (li ? -1 : 1) * 0.07, k]; if (h.plant > 0.01) { const [hx, hz, kb] = legIk(rig.root.worldToLocal(hv0.copy(h.feet[li])).sub(l.hip.position)); g[0] += (hx - g[0]) * h.plant; g[1] += (hz - g[1]) * h.plant; g[2] += (kb - g[2]) * h.plant; }
    l.hip.rotation.set(THREE.MathUtils.lerp(l.hip.rotation.x, g[0], w), 0, THREE.MathUtils.lerp(l.hip.rotation.z, g[1], w)); l.knee.rotation.set(THREE.MathUtils.lerp(l.knee.rotation.x, g[2], w), 0, 0);
    if (h.prone) l.f.set(THREE.MathUtils.lerp(1.5, 0, h.plant) * w);
  }
  if (h.arms < 0.002) return; hq1.copy(suitObj.quaternion).invert(); const cq = rig.root.quaternion.clone().multiply(rig.waist.quaternion).multiply(rig.chest.quaternion), ci = cq.clone().invert(), arm = h.arms;
  for (const [i, a] of arms.entries()) {
    const k = arm * (h.each ? h.each[i] : 1), q = h.hands[i], S = a.pivot.getWorldPosition(hv0), ua = new THREE.Vector3(), fa = new THREE.Vector3(); bendArm(S, q.p, q.pole, RIG.upperArm, RIG.forearm, ua, fa);
    const u = a.dir.clone().lerp(ua.applyQuaternion(hq1), k).normalize(), f = a.fore.clone().lerp(fa.applyQuaternion(hq1), k).normalize();
    a.pivot.quaternion.copy(ci).multiply(hq0.setFromUnitVectors(DOWN, u)); a.elbow.quaternion.setFromUnitVectors(DOWN, hv1.copy(f).applyQuaternion(hq0.copy(cq).multiply(a.pivot.quaternion).invert()));
    if (hand0) { const fd = q.fingers.clone().applyQuaternion(hq1), pn = q.palm.clone().applyQuaternion(hq1); pn.addScaledVector(fd, -pn.dot(fd)).normalize();
      const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fd, pn, fd.clone().cross(pn)).multiply(hand0[i])); rig.hands[i].quaternion.slerp(cq.clone().multiply(a.pivot.quaternion).multiply(a.elbow.quaternion).invert().multiply(R), k); }
    if (k > 0.3) { a.f.set(0); handCurl[i] = h.curl; }
  }
}
/** The next ring or place in the view: a diamond with its distance; off the screen an arrow at the edge points to it. */
let veil = 1;
function drawGoal(c: CanvasRenderingContext2D, W: number, H: number) {
  let behind = false; const hide = (x: number, y: number) => { const t = tmp.set(0, 0.35, 0).applyQuaternion(suitObj.quaternion).add(suitObj.position).project(camera), b = tmp2.set(0, -0.7, 0).applyQuaternion(suitObj.quaternion).add(suitObj.position).project(camera), tx = ((t.x + 1) / 2) * W, ty = ((1 - t.y) / 2) * H, by = ((1 - b.y) / 2) * H, r = Math.abs(by - ty) * 0.3; behind = Math.abs(x - tx) < r && y > ty - r * 0.6 && y < by; }; // the mark is behind him: he turns half clear, so that what it points to is seen
  goalMark(c, W, H, hide); veil += ((behind && suit.mode === 'hover' && !race.atHome ? 0.42 : 1) - veil) * Math.min(1, realDt * 5); if (veil > 0.99) veil = 1;
}
function goalMark(c: CanvasRenderingContext2D, W: number, H: number, hide: (x: number, y: number) => void) {
  const way = goals(), g = way && way.gates[way.at]?.kind !== 'do' ? way.gates[way.at] : null, b = training.base; if (!g && !b) return;
  const p = g ? new THREE.Vector3(g.x, g.kind === 'spot' ? Math.max(6, g.y) : g.y, g.z) : new THREE.Vector3(b!.x, 14, b!.z), d = p.distanceTo(suit.pos), v = p.clone().applyMatrix4(camera.matrixWorldInverse), q = p.clone().project(camera), col = g ? '#8dffb0' : '#7cc9ff';
  const on = v.z < 0 && Math.abs(q.x) < 0.94 && Math.abs(q.y) < 0.86, t = `${Math.round(d)} m`; c.strokeStyle = c.fillStyle = col; c.lineWidth = 2.5; c.textAlign = 'center';
  if (on) { const x = ((q.x + 1) / 2) * W, y = ((1 - q.y) / 2) * H; if (d > 12) hide(x, y); c.beginPath(); c.moveTo(x, y - 9); c.lineTo(x + 8, y); c.lineTo(x, y + 9); c.lineTo(x - 8, y); c.closePath(); c.stroke(); c.fillText(g ? t : `기지 ${t}`, x, y + 23); return; }
  const a = Math.atan2(-v.y, v.x), rx = W * 0.3, ry = H * 0.27, x = W / 2 + Math.cos(a) * rx, y = H * 0.48 + Math.sin(a) * ry; c.save(); c.translate(x, y); c.rotate(a);
  c.beginPath(); c.moveTo(16, 0); c.lineTo(-9, 11); c.lineTo(-3, 0); c.lineTo(-9, -11); c.closePath(); c.fill(); c.restore(); c.fillText(t, x - Math.cos(a) * 26, y - Math.sin(a) * 20 + 4);
}
/** What else can be gone to in this mission: the other of two signals, the relay tower. */
function drawOthers(c: CanvasRenderingContext2D, W: number, H: number) {
  const r = race.run; if (!r || r.done || r.failed) return; const o = r.other, t = r.tower?.on ? r.c.tower! : null;
  for (const [p, col, name] of [[o && [o.x, Math.max(6, o.y), o.z], '#9fd0ff', o?.foes ? `드론 ${o.foes}` : '착지'], [t, '#ffb060', '중계 탑']] as [number[] | null, string, string][]) {
    if (!p) continue; const v0 = new THREE.Vector3(...(p as [number, number, number])), d = v0.distanceTo(suit.pos), v = v0.clone().applyMatrix4(camera.matrixWorldInverse), q = v0.project(camera); c.save(); c.strokeStyle = c.fillStyle = col; c.lineWidth = 2.2; c.textAlign = 'center'; c.font = '700 14px system-ui, sans-serif'; const word = `${name} ${d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`}`;
    if (v.z < 0 && Math.abs(q.x) < 0.94 && Math.abs(q.y) < 0.86) { const x = ((q.x + 1) / 2) * W, y = ((1 - q.y) / 2) * H; c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 8, y + 6); c.lineTo(x - 8, y + 6); c.closePath(); c.stroke(); c.fillText(word, x, y - 15); }
    else { const a = Math.atan2(-v.y, v.x), x = W / 2 + Math.cos(a) * W * 0.25, y = H * 0.48 + Math.sin(a) * H * 0.22; c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(12, 0); c.lineTo(-7, 8); c.lineTo(-7, -8); c.closePath(); c.stroke(); c.rotate(-a); c.fillText(word, -Math.cos(a) * 30, -Math.sin(a) * 22 + 4); } c.restore();
  }
}
/** The place marked on the map: a pin with its distance, seen through everything; off the screen an arrow, further in than the one of a mission. */
function drawPing(c: CanvasRenderingContext2D, W: number, H: number) {
  if (!ping.at) return; const p = new THREE.Vector3(ping.at.x, ping.at.y + 2, ping.at.z), d = p.distanceTo(suit.pos), v = p.clone().applyMatrix4(camera.matrixWorldInverse), q = p.project(camera), t = d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;
  c.save(); c.fillStyle = '#ff8ad8'; c.strokeStyle = 'rgba(0, 0, 0, 0.55)'; c.lineWidth = 2.5; c.font = '700 15px system-ui, sans-serif'; c.textAlign = 'center'; const word = (x: number, y: number) => { c.strokeText(t, x, y); c.fillText(t, x, y); };
  if (v.z < 0 && Math.abs(q.x) < 0.94 && Math.abs(q.y) < 0.86) { const x = ((q.x + 1) / 2) * W, y = ((1 - q.y) / 2) * H; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 8, y - 14); c.arc(x, y - 18, 9, Math.PI * 0.86, Math.PI * 0.14); c.closePath(); c.stroke(); c.fill(); c.beginPath(); c.arc(x, y - 18, 3.4, 0, 7); c.fillStyle = '#3a0a2c'; c.fill(); c.fillStyle = '#ffb3e6'; word(x, y - 33); c.restore(); return; }
  const a = Math.atan2(-v.y, v.x), x = W / 2 + Math.cos(a) * W * 0.23, y = H * 0.48 + Math.sin(a) * H * 0.2; c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(14, 0); c.lineTo(-8, 10); c.lineTo(-3, 0); c.lineTo(-8, -10); c.closePath(); c.stroke(); c.fill(); c.rotate(-a); c.fillStyle = '#ffb3e6'; word(-Math.cos(a) * 28, -Math.sin(a) * 20 + 4); c.restore();
}
function drawTargets() {
  const c = hctx, W = innerWidth, H = innerHeight, ax = W / 2, ay = H * 0.45;
  camera.updateMatrixWorld();
  const scr = enemies.map((e) => {
    const p = e.clone().project(camera), d = e.distanceTo(suit.pos);
    const on = (camera.reversedDepth ? p.z > 0 : p.z < 1) && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
    const x = ((p.x + 1) / 2) * W, y = ((1 - p.y) / 2) * H;
    const seen = on && clearLine(camera.position, e); // behind a building (or the ground) = not seen
    return { x, y, d, view: on, on: seen, aim: Math.hypot(x - ax, y - ay), ok: seen && d >= LOCK_MIN && d <= (jammed() ? Math.min(JAM, lockMax()) : lockMax()) };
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
    else if (t + dt >= LOCK_TIME()) {
      detected.delete(i);
      if (locked.size >= LOCK_N) { const k = [...locked].sort((a, b) => scr[b].aim - scr[a].aim)[0]; if (scr[k].aim > scr[i].aim) { locked.delete(k); hidden.delete(k); } } // the one aimed at goes first
      if (locked.size < LOCK_N) { locked.add(i); audio?.play('lock', { g: 0.35 }); shotCam.lock(); } // no rumble: locks come by themselves in level flight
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
    const t = scr[i], b = Math.max(min, Math.min(H * 0.3, (0.85 * (locals?.reach(i) ?? drones.reach(i)) / camera.position.distanceTo(enemies[i])) * (H / 2) / Math.tan(camera.fov * Math.PI / 360) + 5)); // as big as the drone looks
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
    if (jammed() && i === jam) { c.setLineDash([]); c.lineWidth = 2.5; const b = box(i, 'rgba(255,170,60,1)', false, 12); c.fillText('방해', t.x, t.y - b - 9); return; }
    if (dodgers.has(i)) { c.setLineDash([]); c.lineWidth = 2; const b = box(i, 'rgba(120,200,255,1)', false, 11); c.fillText('회피', t.x, t.y - b - 9); return; }
    c.lineWidth = 1.75; box(i, t.on ? 'rgba(90,255,140,1)' : 'rgba(90,255,140,0.75)', false, 9, t.on && t.aim < H * 0.2);
    c.setLineDash([]);
  });
  c.lineWidth = 2.5; // being locked
  for (const i of detected.keys()) box(i, 'rgba(120,255,160,0.95)');
  c.lineWidth = 1.5;
  for (const i of locked) box(i, 'rgba(255,60,60,0.95)');
  { // the one a held weapon will go to: thick, with corner marks
    const go = msWas ? missileLock() : aims.find((a) => a.t < AIM_T)?.i ?? (chestT > 0 && !snipe ? chestI ?? undefined : undefined);
    if (go !== undefined && alive(go) && scr[go].on) {
      c.lineWidth = 4; const b = box(go, 'rgba(255,60,60,1)', false, 15, false) + 7, { x, y } = scr[go], l = b * 0.45; c.lineWidth = 3; c.beginPath();
      for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + p * b, y + q * (b - l)); c.lineTo(x + p * b, y + q * b); c.lineTo(x + p * (b - l), y + q * b); }
      c.stroke(); c.lineWidth = 1.5;
    }
  }
  // Sniper lock: the aim held within 5% of the screen height of a hostile in sight, within the weapon's range. Kept while it stays near the aim.
  if (snipe) {
    if (snipeLock !== null && (!alive(snipeLock) || !scr[snipeLock].on || scr[snipeLock].aim > H * 0.09)) snipeLock = null;
    if (snipeLock === null) snipeLock = scr.map((t, i) => [t, i] as const).filter(([t, i]) => alive(i) && t.on && t.d <= AIM_MODE[snipe!.kind].range && t.aim < H * 0.05)
      .sort((a, b) => a[0].aim - b[0].aim)[0]?.[1] ?? null;
  } else snipeLock = null;
  for (const r of rockets) if (r.t >= 0 && scr[r.t].on) { // a rocket's target keeps its lock until the hit
    box(r.t, 'rgba(255,60,60,0.95)', true);
  }
  if (snipeLock !== null) {
    const b = box(snipeLock, 'rgba(255,60,60,0.95)', true);
    c.fillText(snipe?.kind === 'palm' ? 'BEAM' : snipe?.kind === 'chest' ? 'CHEST' : 'RKT', scr[snipeLock].x, scr[snipeLock].y - b - 11);
  }
  { // charging at a lock: the same ring, red once letting go fires at once
    const a = aims.find((x) => x.t < AIM_T), f = snipe ? 0 : chestT > 0 && !chestFired ? chestT / CHEST_T : a ? (a.t + 2e-4) / AIM_T : 0, r = H * 0.045;
    if (f > 0) { c.lineWidth = 3; c.strokeStyle = f >= 1 ? 'rgba(255,90,90,1)' : 'rgba(120,255,160,1)'; c.beginPath(); c.arc(ax, ay, r, -Math.PI / 2, -Math.PI / 2 + Math.min(1, f) * 2 * Math.PI); c.stroke(); }
    if (counted() && mag.n < RULE.salvo) { const w = 9, x0 = ax - ((RULE.salvo - 1) * w) / 2, y0 = ay + H * 0.17; c.fillStyle = 'rgba(255,190,120,1)'; c.strokeStyle = 'rgba(255,190,120,0.8)'; c.lineWidth = 1; for (let k = 0; k < RULE.salvo; k++) { if (k < mag.n) c.fillRect(x0 + k * w - 2.5, y0, 5, 11); else c.strokeRect(x0 + k * w - 2.5, y0, 5, 11); } if (!mag.n) c.fillText(`${mag.t.toFixed(1)}초`, ax, y0 + 23); }
    if (source === 'key') { c.lineWidth = 1.5; c.fillStyle = 'rgba(255,190,120,1)'; const t = [reload.rocket > 0 ? `ROCKET ${reload.rocket.toFixed(1)}` : '', reload.chest > 0 ? `CHEST ${reload.chest.toFixed(1)}` : ''].filter(Boolean).join('   '); if (t) c.fillText(t, ax, ay + r + 30); }
  }
  if (scoped() && snipe) { // the aim: a ring that closes with the charge, solid when letting go will fire; the distance under it
    const f = Math.min(1, snipe.kind === 'chest' ? chestT / CHEST_T : snipe.t / AIM_T), r = H * 0.045, on = f >= 1 ? 'rgba(255,90,90,1)' : 'rgba(120,255,160,1)', d = snipeAt.distanceTo(suit.pos);
    c.lineWidth = 2; c.strokeStyle = 'rgba(120,255,160,0.35)'; c.beginPath(); c.arc(ax, ay, r, 0, 7); c.stroke();
    c.strokeStyle = c.fillStyle = on; c.lineWidth = 3; c.beginPath(); c.arc(ax, ay, r, -Math.PI / 2, -Math.PI / 2 + f * 2 * Math.PI); c.stroke(); c.beginPath(); c.arc(ax, ay, 1.8, 0, 7); c.fill();
    if (d < AIM_MODE[snipe.kind].range * 0.99) c.fillText(d < 1000 ? `${Math.round(d)}m` : `${(d / 1000).toFixed(1)}km`, ax, ay + r + 14);
  }
  drawPing(c, W, H); drawOthers(c, W, H); drawGoal(c, W, H);
  if (suit.indoors) return; // no radar under the rock
  // Radar: heading-up (camera), CONTACT range, top right.
  const boxTop = H * 0.45 - Math.max(12, Math.round(H / 32)) * 0.8; // altitude box top edge (drawHud)
  const R = Math.max(24, Math.min(56, H * 0.13, (boxTop - 78) / 2)), cx = W - R - 16, cy = 70 + R, range = CONTACT; // stays above the box
  const f = camera.getWorldDirection(new THREE.Vector3()), ang = Math.atan2(f.x, f.z);
  c.strokeStyle = 'rgba(120,255,160,0.9)';
  c.beginPath(); c.arc(cx, cy, R, 0, Math.PI * 2); c.stroke();
  c.setLineDash([3, 4]); c.beginPath(); c.arc(cx, cy, R / 2, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
  c.beginPath(); c.moveTo(cx, cy - 5); c.lineTo(cx - 4, cy + 4); c.lineTo(cx + 4, cy + 4); c.closePath(); c.stroke();
  { // the next ring or place, or the place to defend: a diamond, on the rim when further away
    const way = goals(), g = way?.gates.slice(way.at).find((q) => q.kind !== 'do') ?? training.base;
    if (g) {
      const dx = g.x - suit.pos.x, dz = g.z - suit.pos.z, fw = dx * Math.sin(ang) + dz * Math.cos(ang), rt = -dx * Math.cos(ang) + dz * Math.sin(ang), r = Math.min(1, Math.hypot(fw, rt) / range), a = Math.atan2(rt, fw), x = cx + Math.sin(a) * r * R, y = cy - Math.cos(a) * r * R;
      c.fillStyle = training.base ? '#6fc4ff' : '#eafff0'; c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 5, y); c.lineTo(x, y + 6); c.lineTo(x - 5, y); c.closePath(); c.fill();
    }
  }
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
/** Way to a point: metres, metres above, rad right of the view (same axes as the radar). */
function bearing(p: THREE.Vector3, shoot = false) { // shoot: from the aim point, which sits beside the suit, not from where the body points
  const f = shoot ? aimRay() : camera.getWorldDirection(new THREE.Vector3()), o = shoot ? camera.position : suit.pos, dx = p.x - o.x, dz = p.z - o.z;
  return { d: p.distanceTo(suit.pos), up: p.y - suit.pos.y, right: Math.atan2(-dx * f.z + dz * f.x, dx * f.x + dz * f.z) };
}
/** Puts the suit where a mission begins or goes on, the camera behind it. */
let stageAt = (_m: Mission, _st: Start) => {};
/** The rings and places to fly to: of the time attack, or of the training. */
const goals = () => (race.on ? race.way : training.way ?? (training.now ? null : story.way));
const dev = () => (source === 'key' && mobile && !keyed ? 'touch' as const : source); // what he flies with
const training: Training = new Training({
  suit, input: () => simInput, store: wild ? { get: () => '{"v":3,"ok":[],"done":true}', set() {} } : store, calm: calmMotion, off: wild, // the lessons are flown over the park
  acts: () => desk().on, device: dev, // a phone before its first touch
  floor: () => suit.obstacles.reduce((f, b) => (Math.abs(suit.pos.x - b.x) < b.hx && Math.abs(suit.pos.z - b.z) < b.hz && b.h <= suit.pos.y - cfg.comHeight + 0.5 ? Math.max(f, b.h) : f), (suit.water ? WATER_FLOOR : 0) + landY(suit.pos.x, suit.pos.z)),
  lock: () => { let m = 0; for (const t of detected.values()) m = Math.max(m, t / LOCK_TIME()); return Math.min(m, 1); },
  locks: () => locked.size, sniped: () => snipeLock !== null && snipe?.kind === 'rocket',
  leaks: () => wave.leaks, say: (t) => say(t),
  near: () => {
    const way = training.way, goal = way && way.gates.slice(way.at).find((g) => g.kind !== 'do');
    if (way) return goal && way.gates[way.at].kind !== 'do' ? bearing(new THREE.Vector3(goal.x, goal.kind === 'spot' ? suit.pos.y : goal.y, goal.z)) : null;
    const base = training.base; let k = -1, best = Infinity;
    const f = camera.getWorldDirection(new THREE.Vector3());
    enemies.forEach((e, i) => { // closest; while an attack is taught, the one that takes the smallest turn
      if (!alive(i)) return;
      const q = base ? Math.hypot(e.x - base.x, e.z - base.z) : drill && drill !== 'hunt' ? e.clone().sub(camera.position).angleTo(f) : e.distanceTo(suit.pos); if (q < best) best = q, k = i;
    });
    if (k < 0) return null;
    return bearing(enemies[k], true);
  },
  fits: (m) => {
    const st = m.start, y = suit.pos.y - cfg.comHeight, v = suit.vel.length();
    if (m.shoot || m.task || st.up || st.spot === 'roof' || st.mode === 'fall' || suit.mode !== st.mode || suit.stun > 0 || waterAt(suit.pos.x, suit.pos.z)) return false;
    if (st.mode === 'ground') return suit.pos.y < 3 && !nearBuildings(suit.pos.x, suit.pos.z, 15).some((b) => Math.abs(b.x - suit.pos.x) < b.hx + 15 && Math.abs(b.z - suit.pos.z) < b.hz + 15);
    if (y < st.y * 0.6 || y > st.y * (st.mode === 'hover' ? 2.5 : 1.8) || inBuilding(suit.pos.x, suit.pos.z, 0, st.mode === 'hover' ? 12 : 0)) return false;
    if (st.mode === 'hover') return clearLine(suit.pos, suit.pos.clone().add(new THREE.Vector3(Math.sin(suit.heading), 0, Math.cos(suit.heading)).multiplyScalar(60)));
    return v > st.v! * 0.75 && v < st.v! * 1.5 && Math.abs(suit.vel.y) < 0.2 * v && Math.abs(suit.bank) < 0.3 && !suit.looping && !suit.vClimb && !suit.gcas
      && [-60, 0, 60].every((a) => clearLine(suit.pos, suit.pos.clone().add(suit.vel.clone().setLength(900).applyAxisAngle(Y, a / 400))));
  },
  stage: (stageAt = (m, st) => { // over Sheep Meadow, the park's 3 km ahead of a cruise and of far targets; or above the closest good roof
    resetAll();
    roof ??= roofs();
    const top = st.spot === 'roof' ? roof : undefined, far = st.mode === 'cruise' || st.mode === 'fall' || !!m.shoot || st.y > 60, hd = st.at ? st.at[2] : far && mapName === 'manhattan' ? Math.PI : 0;
    stage(suit, st, st.at?.[0] ?? top?.x ?? 0, st.at?.[1] ?? top?.z ?? 0, hd, top?.h ?? 0);
    suit.obstacles = nearBuildings(suit.pos.x, suit.pos.z, 200); suit.water = waterAt(suit.pos.x, suit.pos.z);
    pcAnew = true; camOff.applyAxisAngle(Y, hd); camYaw = lastHeading = hd; acc = dragYaw = lookPitch = 0; shot = null; shotCam.reset(); killT = 99; killYaw = killPitch = snipeHold = atkHold = atkS = atkV = 0; hardPose = softDip = landShake = 0; lastMode = suit.mode;
    aims.length = 0; chestT = 0; chestFired = false; reload.rocket = reload.chest = 0; recenterTouch();
  }),
  drill: setDrill, pad: () => padKind() ?? 'ps', check: (then) => { if (checked()) then(); else seeCheck(then); },
  pause: (v) => (paused = v),
});

/** How hard: remembered; on a touch screen it begins with easy. */
const changeLevel = (v: string) => { if (isLevel(v)) { setLevel(v); store.set('level', v); } }; { const v = store.get('level'); setLevel(isLevel(v) ? v : mobile ? 'easy' : 'normal'); }
// Time attack: race.ts has the course and the rules, raceui.ts the clock and the board. No targets, no weapons (but for `armed` ones), no slow motion.
const story = new Story({ store, map: mapName });
/** The films between the missions; `down`: s since the last way home began (null: none). */
let down: number | null = null, morning = false; const isSky = () => air as import('./sky/sky').Sky | null;
const film: Film = new Film({
  me: () => ({ p: [suit.pos.x, suit.pos.y, suit.pos.z], h: suit.heading }), calm: calmMotion,
  train: () => { const c = trainNow.cars[0]; if (!c) return { p: [0, 0, 0], h: 0 }; const q = trainNow.place(c), k = (c.turned ? -1 : 1); return { p: q.p, h: Math.atan2(q.d[0] * k, q.d[2] * k) }; },
  floor: (x, z) => (air ? isSky() && down !== null && groundY !== null ? groundY : -1e9 : suit.obstacles.reduce((f, b) => (Math.abs(x - b.x) < b.hx + 0.3 && Math.abs(z - b.z) < b.hz + 0.3 && b.h < suit.pos.y + 30 && !(b as { y0?: number }).y0 ? Math.max(f, b.h) : f), landY(x, z))),
  show: (s) => { if (s?.check) { checked(); void checkView.make(); } if (s?.map === 'canyon' && s.id === '1open') { trainNow.stage(STATION - 2400, 14, false); trainNow.held = false; } if (s?.landing) { down = 0; morning = false; } mapUI.show(false); },
  shift: (s, t) => (s.landing && groundY !== null ? [0, groundY, (HOMEWARD.touch - 0.4 - t) * HOMEWARD.v] : null),
});
let groundY: number | null = null; const checkView = new CheckView(suitObj, (w, g, r, pan) => audio?.play(w, { g, r, pan }), rig), checking = () => checkView.now;
/** Once a frame: films go on; on the last one the clouds come up, then the land. */
function tendFilm(dt: number) {
  film.update(dt, paused); const g = isSky(); if (!g) return;
  if (film.scene?.landing) { down = film.t; if (down > HOMEWARD.ground && !morning) { morning = true; lent ??= [hour, weather]; relight('dusk', weather); } } else if (down !== null && !race.open) { down = null; film.cover(0, '#fff'); groundY = null; g.fall(0, null); suit.station = false; }
  if (down === null) return; const d = descent(down); groundY = g.fall(paused ? 0 : dt, d); if (!film.on) return; suit.station = true; film.cover(d.white || Math.max(0, (down - 70.2) / 1.5), d.white ? '#dfe5ee' : '#000'); if (groundY !== null) { suit.pos.y = Math.max(suit.pos.y, groundY + 2.2); landShake = Math.max(landShake, down > HOMEWARD.touch && down < HOMEWARD.touch + 1 ? 0.4 : 0); }
}
/** The last mission: each hold changes the airliner. The cabin flickers, goes dark, and is lit again once it is over. */
/** The check alone, from the settings. */
function seeCheck(then = () => {}) { training.end(); paused = false; stageAt(FIRST_FLIGHT.m, FIRST_FLIGHT.m.start); film.play(sceneOf(0, false)!, then); }
/** Shown by itself once a visit, before the tutorial or the first mission, whichever comes first: not again at each new try. */
let checkedOnce = false; function checked() { let was = checkedOnce; checkedOnce = true; try { was ||= !!sessionStorage.getItem('check'); sessionStorage.setItem('check', '1'); } catch { /* this page only */ } return was; }
/** The same on a page that has just been opened for it: a phone keeps the sound shut until the first touch there, so a button starts it, unless sound may run already. */
function askCheck() {
  startAudio(); const c = audio!.ctx as AudioContext; if (!sound.on || c.state === 'running') { seeCheck(); return; }
  const b = document.createElement('button'); b.type = 'button'; b.id = 'begin'; b.textContent = '점검 시작'; b.addEventListener('click', () => { b.remove(); void c.resume().catch(() => {}); seeCheck(); }, { once: true }); document.body.append(b); b.focus({ preventScroll: true });
}
let cabinS = 1; function tendDeck(dt: number, t: number) { const g = isSky(), r = race.run; if (!g) return; const on = r?.c.id === 'skydeck' ? r.gate : 0, want = on === 1 ? (Math.sin(t * 23) + Math.sin(t * 7.3) > 0.4 ? 0.15 : 1) : on === 2 ? (Math.sin(t * 31) > 0.9 ? 0.5 : 0.12) : on === 3 ? 0 : 1; cabinS += (want - cabinS) * Math.min(1, dt * (on === 1 || on === 2 ? 20 : 1.5)); g.cabin(cabinS); if (on && on < 4 && suit.cling && !calmMotion) landShake = Math.max(landShake, 0.05 * on); }
const race: RaceUI = new RaceUI({
  film: (s, then) => { if (s) film.play(s, then ?? (() => {})); else film.abort(); }, filming: () => film.on,
  checked, practice: (ids, back) => { const then = () => { race.show(true, null, back); }; if (back.map === 'manhattan' && mapName === 'manhattan') { race.stop(); paused = false; training.practice(ids, then); } else reopen((u) => { toMap(u, 'manhattan'); u.searchParams.set('practice', ids.join()); u.searchParams.set('back', back.id); }); },
  keys: () => pcOn() && !mobile, dress: () => dress(),
  story, suit, store, say, map: mapName, level: changeLevel, settings: () => settings.show(true), lessons: () => { if (wild) reopen((u) => { toMap(u, 'manhattan'); u.searchParams.set('lessons', '1'); }); else { resetAll(); training.show(true); } }, free: () => { training.end(); paused = false; firstKeys(); say('자유 비행'); }, fly: (m) => reopen((u) => toMap(u, m)), go: (c) => reopen((u) => { toMap(u, c.map); u.searchParams.set('mission', c.id); }), stage: (m, st) => stageAt(m, st), paused: () => paused, pause: (v) => (paused = v),
  call: placeCall, begin: (c) => { mag.n = RULE.salvo; mag.t = 0; jam = null; training.end(); if (MOOD[c.id]) { lent ??= [hour, weather]; relight(...MOOD[c.id]); } callAt = null; setDrill(armed(c) ? 'call' : 'calm'); if (air) { callN = 0; jets.forEach((j) => (j.on = false)); } slow = false; shot = look = null; }, end: () => { setDrill(null); if (air) { jets.forEach((j) => (j.on = false)); } }, buzz: () => { buzz(0.3, 0.5, 90); navigator.vibrate?.(25); },
  tone: (f, long) => { const c = audio?.ctx as AudioContext | undefined; if (!c || !sound.on || c.state !== 'running') return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime, e = long ? 0.6 : 0.2; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.13, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + e); o.connect(g).connect(c.destination); o.start(t); o.stop(t + e); },
});
{ const v = store.get('music'); if (v && v in LOUD) tune = v; }
const ping = new Pings(mapName === 'sky' ? 12 : 25);
const mapUI = new MapUI({
  ping, floor: (x, z) => (mapName === 'sky' ? HOME[1] : landY(x, z)),
  map: mapName, suit, at: landY, water: (x, z) => waterAt(x, z), solids: () => buildings, ground: () => mapPicture, train: () => { if (!land || !trainNow.cars.length) return null; const p = trainNow.place(trainNow.cars[0]).p; return [p[0], p[2]]; },
  rail: () => { if (!land) return []; const o: [number, number][] = []; for (let s = 0; s <= STATION; s += 40) { const p = railAt(s).p; o.push([p[0], p[2]]); } return o; },
  run: () => race.run, open: (c) => race.show(true, null, c), story, paused: () => paused, pause: (v) => (paused = v), store, say,
});
/** The clouds have him, or he is far behind: beside the airliner again. */
function backUp() {
  const v = race.run && !race.run.done ? race.run : null; stage(suit, { mode: 'cruise', v: HEAD, y: HOME[1], at: [HOME[0], HOME[2], 0] }, HOME[0], HOME[2]); suit.free.copy(suit.pos); camYaw = lastHeading = 0; camOff.set(0, 3, -8); pcAnew = true; recenterTouch(); if (v && !v.job) v.placed(); say('여객기 옆으로 돌아왔습니다');
}
/** The reset button: back to the start, and the training from its first mission, nothing checked. In a time attack: that again. */
function startOver() { if (race.on) { race.start(); return; } if (wild) { paused = false; resetAll(); shot = null; return; } paused = false; resetAll(); shot = look = null; training.restart(); }
const ghostView = new GhostView(scene), twistView = new TwistView(scene);
const course = new CourseView(scene), jobView = land ? new JobView(scene) : null;
// The settings panel (the gear at the top left). Letter keys do the same.
/** The page again with something else in its address; into the flight, not to the first window. */
const reopen = (f: (u: URL) => void) => { const u = new URL(location.href); u.searchParams.set('free', '1'); f(u); location.href = u.href; };
{ const v = store.get('padFeel'); if (isPadLevel(v)) padFeel.level = v; }
// The suit's colours, remembered; the wheels are opened from the settings.
const paint: Record<Which, string> = { ...FIRST }, polished: Record<Which, boolean> = { main: false, accent: false }; try { const p = JSON.parse(store.get('suitPaint') ?? '{}'); for (const w of ['main', 'accent'] as const) { if (isColour(p[w])) paint[w] = p[w]; polished[w] = p.polished?.[w] === true; } } catch { /* the first colours */ }
for (const w of ['main', 'accent'] as const) { setPaint(w, paint[w]); setPolish(w, polished[w]); }
/** Flame and light in the joints, as chosen among what he has earned. */
const dress = () => { const w = wear(store), f = FLAMES.find((q) => q.id === w.flame)!, s = REACTORS.find((q) => q.id === w.reactor)!; FLAME.uCool.value.fromArray(f.a); FLAME.uBright.value.fromArray(f.b); FLAME.uCore.value.fromArray(f.c); setReactors(s.light); }; dress();
const paintUI = new PaintUI({ get: (w) => paint[w], set: (w, c) => { paint[w] = c; setPaint(w, c); }, polished: (w) => polished[w], plate: (w, on) => { polished[w] = on; setPolish(w, on); }, paused: () => paused, pause: (v) => (paused = v), closed: () => { paused = paused || race.atHome; store.set('suitPaint', JSON.stringify({ ...paint, polished })); muteTakeoff(); } });
/** Its camera: around the suit, which stands in the part of the screen the panel leaves free. */
function paintView(x = paintUI.room.x, y = paintUI.room.y, turn = paintUI.yaw, tip = paintUI.pitch, side = 1) {
  const w = innerWidth - x, h = innerHeight - y, up = tmp2.set(0, 1, 0).applyQuaternion(suitObj.quaternion), at = suitObj.position.clone().addScaledVector(up, -0.52); rig.fade(1); suitObj.visible = true;
  const fov = 34, tall = Math.min(h / innerHeight, (w / innerHeight) * 1.5), d = (2.05 / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2)) / tall) * paintUI.zoom, a = suit.heading + turn, c = Math.cos(tip);
  camera.position.set(at.x + Math.sin(a) * c * d, Math.max(at.y + Math.sin(tip) * d, 0.3 + landY(at.x + Math.sin(a) * c * d, at.z + Math.cos(a) * c * d)), at.z + Math.cos(a) * c * d); camera.up.set(0, 1, 0); camera.lookAt(at); camera.fov = fov;
  camera.near = clearLine(at, camera.position) ? 0.1 : Math.max(0.1, d - 1.3); /* a wall in between: seen through */ camera.setViewOffset(innerWidth, innerHeight, (side * x) / 2, y / 2, innerWidth, innerHeight); camera.updateProjectionMatrix();
}
const settings = new Settings(() => [
  { name: '비행', rows: [
    { kind: 'pick' as const, name: '난이도', get: () => level() as string, set: (v: string) => { changeLevel(v); if (race.on) say('다음 도전부터 바뀝니다'); }, of: LEVELS.map((l) => [l, LEVEL_NAMES[l]] as [string, string]) },
    ...(race.atHome ? [] : [{ kind: 'do' as const, name: '첫 화면으로', stay: true, act: () => { settings.show(false, true); race.home(); } }, { kind: 'do' as const, name: '캠페인', stay: true, act: () => { settings.show(false, true); race.list(); } }]),
    ...(mapName === 'blocks' || race.atHome ? [] : [{ kind: 'do' as const, name: '지도 보기', key: 'M', stay: true, act: () => { settings.show(false, true); mapUI.show(true); } }]),
    ...(wild || race.atHome ? [] : [{ kind: 'do' as const, name: '튜토리얼 목록', act: () => { race.stop(); training.show(true); } }]), ...(race.atHome ? [] : [{ kind: 'do' as const, name: wild ? '처음 자리로' : '처음부터 (튜토리얼도 초기화)', key: 'Backspace', act: () => startOver() }]),
    { kind: 'pick', name: '맵', get: () => mapName, set: (v) => { if (v !== mapName) reopen((u) => toMap(u, v)); }, of: MAPS },
    { kind: 'pick', name: '시점', key: 'B', get: () => (fpv ? '1' : '3'), set: (v) => (fpv = v === '1'), of: [['3', '3인칭'], ['1', '1인칭']] },
    ...(mobile ? [] : [{ kind: 'pick' as const, name: '마우스 감도', get: () => String(pcSense), set: (v: string) => { pcSense = Number(v); store.set('mouse', v); }, of: [['0.6', '느리게'], ['1', '보통'], ['1.6', '빠르게']] as [string, string][] }, { kind: 'flag' as const, name: '마우스 위아래 반대로', get: () => pcFlip, set: (v: boolean) => { pcFlip = v; store.set('mouseFlip', v ? '1' : ''); } }, { kind: 'do' as const, name: 'PC 조작키 보기', act: () => pcUI.show() }]),
    { kind: 'pick', name: '패드 감도', get: () => padFeel.level, set: (v) => { if (isPadLevel(v)) { padFeel.level = v; store.set('padFeel', v); } }, of: [['calm', '둔하게'], ['mid', '보통'], ['quick', '예민하게']] },
    { kind: 'flag', name: '슬로모션', key: 'T', get: () => slow, set: (v) => (slow = v) }, { kind: 'flag', name: '소리', get: () => sound.on, set: (v) => { sound.on = v; store.set('sound', v ? 'on' : 'off'); audioRole(); audio?.mute(!v); } },
    { kind: 'pick', name: '음악', get: () => tune, set: (v) => { if (v in LOUD) { tune = v; store.set('music', v); if (sound.on && v !== 'off') music?.unlock(scoreFor(moment())); } }, of: [['off', '끔'], ['low', '작게'], ['mid', '보통'], ['high', '크게']] },
  ] },
  { name: '화면', rows: [
    { kind: 'do', name: '보상 (불꽃, 리액터 빛, 칭호, 기록)', stay: true, act: () => { settings.show(false, true); race.rewards(); } },
    { kind: 'do', name: '슈트 점검 장면 보기', stay: true, act: () => { settings.show(false, true); if (mapName !== 'manhattan' || race.atHome || race.on) reopen((u) => { toMap(u, 'manhattan'); u.searchParams.set('check', '1'); }); else seeCheck(); } },
    { kind: 'do', name: '슈트 색 바꾸기', stay: true, act: () => { settings.show(false, true); paintUI.show(true); } },
    ...(city ? [{ kind: 'pick' as const, name: '시간대', key: 'N', get: () => hour as string, set: (v: string) => setHour(v as Hour), of: ORDER.map((h) => [h, HOURS[h].name] as [string, string]) }] : []),
    ...(city && skiesOf(mapName).length > 1 ? [{ kind: 'pick' as const, name: '날씨', get: () => weather as string, set: (v: string) => setWeather(v as Weather), of: skiesOf(mapName).map((w) => [w, skyName(mapName, w)] as [string, string]) }] : []),
    ...(mapName !== 'blocks' ? [{ kind: 'pick' as const, name: '그래픽', get: () => (gfxAuto ? 'auto' : gfxAsked), set: (v: string) => { store.set('gfx', v); store.set('gfxStep4', ''); reopen((u) => u.searchParams.delete('gfx')); }, of: [['auto', '자동'], ['lite', '더 낮음'], ['low', '낮음'], ['high', '높음'], ...(land ? [] : [['old', '이전']])] as [string, string][] }] : []),
    { kind: 'flag', name: '화면 표시 (HUD, 버튼)', key: 'H', get: () => !document.body.classList.contains('nohud'), set: (v) => document.body.classList.toggle('nohud', !v) },
    { kind: 'flag', name: '상태와 프레임 수', get: () => !hud.hidden, set: (v) => { hud.hidden = !v; store.set('stats', v ? '1' : ''); } },
  ] },
  { name: '실험', rows: [
    { kind: 'flag', name: '힘 화살표', key: 'J', get: () => dbgGroup.visible, set: (v) => (dbgGroup.visible = v) }, { kind: 'do', name: '세부 값 조정 (튜닝)', key: 'G', act: () => { if (!gui) toggleGui(); } },
  ] },
], { paused: () => paused, pause: (v) => (paused = v || race.atHome), keys: () => source === 'key' && !mobile, home: () => race.atHome });
const pcUI: PcUI = new PcUI({ on: () => pcOn() && !mobile, paused: () => paused, pause: (v) => (paused = v), panel: () => settings.open || training.open || race.open || mapUI.open || paintUI.open || padUI.menu || !!gui, settings: () => settings.show(true), missions: () => race.list(), lessons: wild ? null : () => { race.stop(); training.show(true); }, say }, renderer.domElement);
/** The keys, on a first visit with a keyboard: when the flight begins. */
const firstKeys = () => { if (pcOn() && !mobile && !params.has('nocard')) pcUI.show(); };
document.getElementById('gear')!.addEventListener('click', () => settings.show(true));
document.getElementById('mis')!.addEventListener('click', () => race.list());
{ const b = document.getElementById('mapbtn')!; b.hidden = mapName === 'blocks'; b.addEventListener('click', () => mapUI.show(true)); }
hud.hidden = !store.get('stats');
const padUI = new PadUI({ paused: () => paused && !paintUI.open, pause: (v) => (paused = v), reset: () => startOver(), listOpen: () => training.open || race.open || mapUI.open, list: (v) => { if (mapUI.open) mapUI.show(false); else if (race.open) race.show(false); else { if (v) race.stop(); training.show(v); } }, plain: wild, board: () => (mapUI.open ? mapUI.board : race.open ? race.board : null), map: mapName === 'blocks' ? null : () => mapUI.show(true), race: { on: () => race.on, show: () => race.list(), again: () => race.start(), stop: () => race.stop() }, settings, mission: () => (training.now ? { again: () => training.redo(), next: () => training.next(), course: () => training.skipCourse(), all: () => training.skipAll() } : null) });

// Automatic quality, and the look itself if it cannot be drawn.
const watch = new SlowWatch();
if (gfxAuto) setTimeout(() => store.set('gfxBoot', ''), 8000);
let changing = false;
/** Goes to a step without a reload; the flight goes on. If the city cannot be built: the old look. */
async function takeStep(i: number) {
  if (changing || old) return;
  changing = true;
  const was = STEPS[gfxStep].look, { look } = STEPS[i];
  gfxStep = i; if (gfxAuto) store.set('gfxStep4', `${i}:${Date.now()}`);
  tuner.set(STEPS[i].px, STEPS[i].min, Math.min(devicePixelRatio, STEPS[i].max)); renderer.setPixelRatio(pixels());
  try {
    if (look === 'old') { city?.dispose(); city = null; oldLook(); }
    else if (look === 'lite') { city?.lite(); if (post) post.strength = 0; }
    else if (look !== was) await buildCity();
  } catch (e) { console.error('city:', e); city?.dispose(); city = null; oldLook(); }
  changing = false; watch.reset(); tuner.reset(4000);
}
renderer.domElement.addEventListener('webglcontextrestored', async () => { // everything on the graphics card is gone; three brings back only what it still has
  if (old || changing) return;
  changing = true;
  try { await buildCity(); } catch (e) { console.error('city:', e); city?.dispose(); city = null; oldLook(); }
  changing = false; watch.reset(); tuner.reset(4000);
});
document.addEventListener('visibilitychange', () => { watch.reset(2000); tuner.reset(2000); });

let aimFree = false; // the aiming stick has been let back to the middle since the aim began (until then it still holds the flight)
/** Pad, aim mode: the stick of the hand that fires aims (chest beam: the right one), the other flies; the D-pad trims. */
function padAim(i: Input, side: number) {
  const x = side === 1 ? i.lx : i.rx, y = side === 1 ? i.ly : i.ry, d = padDpad(), m = Math.hypot(x, y);
  if (snipe && snipe.t < 0.05) aimFree = false; if (m < 0.3) aimFree = true;
  const k = aimFree && m > 0.12 ? m : 0; // finer near the middle
  return { x: x * k + d.x * 0.35, y: y * k + d.y * 0.35 };
}
function frame(now: number) {
  if (!old && !fixedPx && !changing && !bench) { // sharpness first, whatever was chosen; on 'auto' a simpler city when even the smallest picture is slow
    if (tuner.add(now - last) !== null) { renderer.setPixelRatio(pixels()); watch.reset(1500); }
    const n = gfxAuto ? slower(gfxStep) : null; if (watch.add(now - last) && tuner.floor && n !== null) void takeStep(n);
  }
  requestAnimationFrame(frame); fit(); bench?.before();
  if (!padTold && source === 'pad' && mobile && sound.on && !audio) { padTold = true; say('화면을 한 번 누르면 소리가 켜집니다'); } // a pad press may not start sound
  const real = Math.min((now - last) / 1000, 0.1);
  last = now;
  const flown = readInput(real), byPc = pcOn(), dk = byPc ? desk() : null, pressed = dk && (dk.on.size > 0 || dk.fire.beam || dk.fire.rocket || dk.fire.missile);
  const inp = { ...race.hands(training.hands(dk ? (pressed ? { ...ZERO_INPUT, to: 1 } : ZERO_INPUT) : flown, real)) }; // copy: the cruise sniper remaps it (readInput can return the shared ZERO_INPUT)
  realDt = real; pcUI.update();
  if (dk) { // mouse and keys: what they mean depends on how he flies now
    const m = takeMouse(), k = 0.0022 * pcSense * (scoped() ? Math.min(1, snipeFov / 60) * 0.8 : 1), go = !pressed || inp.to > 0; Object.assign(inp, ZERO_INPUT);
    if (pcAnew) pc.sync(suit), pcAnew = false; if (!paused) { pc.look(m.x * k, m.y * k * (pcFlip ? -1 : 1)); Object.assign(inp, pc.step(go ? dk.on : new Set(), go ? dk.fire : { beam: false, rocket: false, missile: false }, suit, real * slowNow)); }
  } else pc.release(suit);
  suit.thumbs = dev() === 'touch';
  if (race.run?.pushing) race.run.effort = dk ? (dk.on.has('fwd') || dk.on.has('boost') ? 1 : 0) : THREE.MathUtils.clamp((inp.rx - inp.lx) / 2, 0, 1);
  { // the last seconds of the year: hands off, the view turns to the ball over the south end
    const n = race.run?.stay, idle = !(dk ? dk.on.size : Object.values(inp).some((v) => v !== 0)); if (!paused && n && n.left < 9 && n.left > 0 && idle && lookId === -1 && suit.mode !== 'cruise') { const e = Math.atan2(BALL.x - suit.pos.x, BALL.z - suit.pos.z) - suit.look, d = Math.atan2(Math.sin(e), Math.cos(e)) * Math.min(1, real * 1.1); suit.look += d; if (dk) pc.yaw += d; }
  }
  // Fire: R1 on a pad, or RT while cruising (RT climbs in hover). Rising edge only.
  // LT fires the left hand / shoulder, RT the right: one shot per press.
  // No weapon fires while its button is down: held = aim and charge, let go = the shot (see the aims loop).
  padUI.set(padKind());
  if (takeCancel() && !paused) cancelAim();
  if (paintUI.open && padKind()) paintUI.pad(real, inp, padDpad());
  for (const btn of padPressed()) { if (paintUI.open) { if ([0, 1, 9].includes(btn)) paintUI.show(false); else if (btn === 4 || btn === 5) paintUI.finish(btn === 4 ? 'main' : 'accent'); } else if (padUI.menu) { padUI.press(btn); if (btn === 0) muteTakeoff(); } else if (!paused || btn === 9) padActions[btn]?.(); }
  holdReset = padKind() && padHeld(8) && !padUI.menu ? (holdReset < 0 ? -1 : holdReset + real) : 0; if (holdReset >= 1) { holdReset = -1; startOver(); buzz(0.4, 0.4, 120); }
  if (padKind()) { const d = padDpad(); padUI.update(now, d.x || d.y ? d : { x: inp.lx, y: inp.ly }, Math.max(0, holdReset)); }
  if (aimOff) { if (inp.lt > 0 || inp.rt > 0 || inp.rk > 0 || inp.ms > 0) inp.lt = inp.rt = inp.rk = inp.ms = 0; else aimOff = false; }
  for (const [sd, v, was] of [[1, inp.lt, ltWas], [-1, inp.rt, rtWas]] as const) { // a press while another weapon is being aimed counts once that one is done
    if (!v) waiting[sd] = false; else if (!paused && (!was || waiting[sd])) { waiting[sd] = !!snipe && snipe.kind === 'rocket'; if (!waiting[sd]) pend[sd] = 0; }
  }
  // A single BEAM waits CHORD s for the other one, so both together go straight to the chest beam; a tap does not wait.
  const chord = inp.lt > 0 && inp.rt > 0 && reload.chest <= 0 && chestReady();
  for (const sd of [1, -1] as const) {
    if (pend[sd] < 0) continue;
    if (paused || chord) { pend[sd] = -1; continue; }
    pend[sd] += real;
    if (!(sd === 1 ? inp.lt : inp.rt) || pend[sd] >= CHORD || reload.chest > 0 || !chestReady()) { pend[sd] = -1; fire(sd); }
  }
  if (suit.indoors !== wasIn) document.body.classList.toggle('cave', (wasIn = suit.indoors));
  if (suit.indoors) { if ((inp.lt > 0 || inp.rt > 0 || inp.rk > 0 || inp.ms > 0) && !noArms) say('동굴 안에서는 무기를 쓸 수 없어요'); noArms = inp.lt > 0 || inp.rt > 0 || inp.rk > 0 || inp.ms > 0; inp.lt = inp.rt = inp.rk = inp.ms = 0; }
  if (inp.rk <= 0 || paused) rkWait = false; else if (!rkWas || (rkWait && reload.rocket <= 0)) { rkWait = reload.rocket > 0; pressRocket(); } // pressed while reloading: aims as soon as it is ready
  rkWas = inp.rk > 0;
  if (inp.ms <= 0 && msWas && !paused) pressMissile(); // on letting go, like every weapon
  msWas = inp.ms > 0 && !paused;
  { const both = inp.lt > 0 && inp.rt > 0; chestOff = both && (chestOff || (reload.chest > 0 && chestT === 0 && !(ltWas && rtWas))); }
  ltWas = held[1] = inp.lt > 0; rtWas = held[-1] = inp.rt > 0;
  if (paused) { aims.length = 0; snipe = null; chestT = 0; chestFired = held[1] && held[-1]; } // a pause drops what was being aimed: letting go in the menu fires nothing
  if (!paused) {
    if (held[1] && held[-1] && chestReady() && snipe?.kind !== 'rocket' && !chestFired) { // both: the chest beam
      if (lockIn(CHEST_LEN) !== undefined && snipe?.kind !== 'chest') { if (snipe) snipe = null; }
      else if (snipe?.kind !== 'chest' && chestT === 0) snipe = { kind: 'chest', side: 0, t: 0, adj: false, rel: false };
    }
    if (snipe) { // runs in real time
      const K = AIM_MODE[snipe.kind], down = snipe.kind === 'rocket' ? rkWas : snipe.kind === 'chest' ? held[1] && held[-1] : held[snipe.side];
      snipe.t += real; if (!down) snipe.rel = true;
      snipeAt.copy(snipeLock !== null && alive(snipeLock) ? enemies[snipeLock] : aimPoint(K.range).p);
      if (snipe.kind === 'chest' && snipe.rel && chestT < CHEST_T) snipe = null; // let go before it was charged
      else if (snipe.rel && (snipe.kind === 'chest' || snipe.t >= AIM_T)) fireAimed();
      else if (!snipe.rel) {
        const { lt, rt, rk } = fireStick, fs = source === 'pad' ? padAim(inp, snipe.side) : snipe.kind === 'rocket' ? rk : snipe.kind === 'palm' ? (snipe.side === 1 ? lt : rt) : Math.hypot(lt.x, lt.y) > Math.hypot(rt.x, rt.y) ? lt : rt; // pad: D-pad
        if (Math.hypot(fs.x, fs.y) > 0.1) {
          snipe.adj = true;
          if (snipe.kind === 'chest') dragYaw -= fs.x * K.rate * real; else snipeYaw -= fs.x * K.rate * real; // the chest points where the body faces
          snipePitch = THREE.MathUtils.clamp(snipePitch + fs.y * K.rate * real, -0.6, 0.6);
        }
      }
    }
  }
  if (snipe) { snipeHold = 0; if (snipe.side) snipeSide = snipe.side; }
  else if (!paused) { snipeHold = Math.max(0, snipeHold - real); if (!snipeHold) snipeYaw *= Math.exp(-real * 7), snipePitch *= Math.exp(-real * 7); if (snipeS < 0.01) snipeYaw = snipePitch = 0; } // eases back to the body's view after the shot
  // Cruise sniper: the free thumb flies alone. Its stick feeds both hands (full pitch, sum-x bank, no differential
  // roll, no throttle), so one stick steers the attitude and the path, and with it the chase-cam aim.
  if (!byPc && snipe && scoped() && (suit.mode === 'cruise' || source === 'pad')) { // pad: in every mode, its other stick aims (above)
    const x = snipe.side === 1 ? inp.rx : inp.lx, y = snipe.side === 1 ? inp.ry : inp.ly;
    Object.assign(inp, { lx: x / 2, rx: x / 2, ly: y, ry: y });
  }
  if (!paused) killT += real;
  const ts = (slowNow = (slow ? 0.25 : 1) * (scoped() ? 0.25 : killSlow()));
  if (!paused) updateMissiles(real * ts);
  for (const t of tileMeshes) t.m.visible = Math.hypot(t.x - camera.position.x, t.z - camera.position.z) < 2600; // past the fog
  if (!paused) {
    acc += real * ts;
    // Drag turn: the body itself turns (not just the SAS target), up to a full turn in 1.2 s; the camera trails it.
    if (suit.mode !== 'hover' && suit.mode !== 'ground') dragYaw = 0;
    const turn = THREE.MathUtils.clamp(dragYaw, -5.2 * real, 5.2 * real);
    if (turn) { dragYaw -= turn; suit.look += turn; if (byPc) pc.yaw += turn; } // the view; a body at rest goes with it
    if (land && suit.onGround) { const k = ride(suit.pos.x, suit.pos.y - cfg.comHeight, suit.pos.z); if (k) { suit.pos.x += k[0]; suit.pos.y += k[1]; suit.pos.z += k[2]; suit.free.copy(suit.pos); camera.position.x += k[0]; camera.position.y += k[1]; camera.position.z += k[2]; } } // standing on a car of the train
    suit.obstacles = nearBuildings(suit.pos.x, suit.pos.z, 200); if (race.run?.rail) suit.obstacles = [...suit.obstacles, ...race.run.rail.solids()]; // covers the wall look-ahead at top speed
    suit.water = waterAt(suit.pos.x, suit.pos.z);
    suit.faceLook = aims.length > 0 || chestT > 0 || !!snipe || stance > 0;
    for (let n = 0; acc >= DT && n < 8; n++) {
      const wasVClimb = suit.vClimb, wasMode = suit.mode, vy0 = suit.vel.y, vy0v = suit.vel.length(); // vy0: the fall speed before a touchdown
      suit.step(inp);
      airbrake.step(DT, suit); backJet.step(DT, suit, { hold: !!race.run?.pushing && !race.run.done, busy: handsBusy(), brake: airbrake.open ? airbrake.s : 0, up: jetUp.set(0, 0, -1).applyQuaternion(suit.q) });
      const push = thrustFeel.step(DT, suit);
      if (push) { thrustOnset(push); if (suit.mode === 'cruise' && wasMode === 'cruise') body.beat('boost', 0.6 + 0.4 * push); }
      if (air) { washed = suit.cling ? 0 : blow(suit, DT, now / 1000); if (suit.gripped) { landShake = Math.max(landShake, 0.35); body.beat('land', 0.8); audio?.play('land', { g: 0.9 }); audio?.play('servo', { g: 0.5 }); buzz(0.7, 0.5, 160); navigator.vibrate?.(45); recenterTouch(); } if (suit.letGo) { landShake = Math.max(landShake, 0.3); body.beat('launch'); audio?.play('ignite', { g: 0.7, r: 1.1 }); buzz(0.8, 0.6, 200); navigator.vibrate?.(50); } if (washed > 0.05) landShake = Math.max(landShake, 0.10 * washed); if (suit.pos.y < FLOOR || Math.hypot(suit.pos.x, suit.pos.z) > 3500) backUp(); }
      training.tick(); race.tick();
      if (suit.jumped) perform('jump', 'Jump_Start', { rate: 1.6, fast: suit.running }); // the clip's air time squeezed into the ~0.8 s jump
      if (suit.jumpLanded) audio?.play('land', { g: 0.7, r: 1.08 }), perform('jumpLand', 'Jump_Land'), body.beat('land', 0.6);
      if (suit.launched) { // sprung off the ground (clip from the take-off: run = into cruise, on the move = into hover, standing = soft lift); in the air: launch kick
        landShake = Math.max(landShake, 0.35); navigator.vibrate?.(60); body.beat('launch'); buzz(0.9, 0.7, 240);
        if (wasMode !== 'ground') perform('takeoff', 'Launch');
        else if (suit.launchKind === 'run') perform('runoff', ((locoPh % 1) + 1) % 1 < 0.5 ? 'Run_Takeoff' : 'Run_Takeoff_M', { t0: 0.8 }); // past the run-up steps; _M leads with the other foot
        else if (suit.launchKind === 'move') perform('runoff', 'Run_Takeoff_Hover', { t0: 0.8 }); else perform('takeoff', 'Takeoff_Soft', { t0: 1 }); // past the crouch (the charge did it)
      }
      if (suit.mode === 'cruise' && wasMode === 'hover') { perform('cruise', 'Hover_To_Cruise', { side: turnSide() }); body.beat('cruise'); later(0.12, () => { shotCam.shoot('blast', 0, 0.9); buzz(0.7, 0.7, 260); navigator.vibrate?.(50); }); }
      else if (suit.mode === 'hover' && wasMode === 'cruise' && !suit.braked && !suit.crashed && !suit.autoLand) perform('stop', suit.pos.y - landY(suit.pos.x, suit.pos.z) < 15 ? 'Cruise_Brake_Land' : 'Hover_Stop', { side: turnSide() }), body.beat('brake', 0.5); // low: flare upright, legs down to land
      else if (wasMode === 'fall' && suit.mode !== 'fall' && !suit.onGround) { perform('relight', 'Relight'); body.beat('relight'); later(0.1, () => { landShake = Math.max(landShake, 0.3); buzz(0.9, 0.8, 260); }); }
      if (suit.autoLand && !wasLand) perform('approach', 'Cruise_Brake_Land', { side: turnSide() }), body.beat('brake', 0.4), buzz(0.6, 0.4, 260); // lands by itself: brakes hard, then drops
      wasLand = suit.autoLand;
      if (suit.mode === 'fall' && wasMode !== 'fall' && !suit.crashed) perform('cut', null), body.beat('cut');
      if (suit.mode === 'flip' && wasMode !== 'flip') perform('tumble', null);
      if (suit.slam && !wasSlam) moveCam.start('hero', Math.random() < 0.5 ? 1 : -1), moveKind = 'slam'; wasSlam = suit.slam; // the camera is down there before the suit is
      if (suit.rollArmed && !wasRoll) perform('roll', null); wasRoll = !!suit.rollArmed;
      if ((suit.vClimb && !wasVClimb) || (suit.mode === 'cruise' && wasMode === 'hover')) recenterTouch(); // held thumbs become the new neutral
      acc -= DT;
      if (suit.softLanded || suit.hardLanded) fx.landing(new THREE.Vector3(suit.pos.x, suit.pos.y - cfg.comHeight, suit.pos.z), -vy0, { drift: suit.vel, color: DUST_HEX });
      if (suit.hardLanded) { const big = -vy0 > 9; landShake = big ? 0.6 : 0.4; hardPose = big ? 1.3 : 0.9; hitT = 0; audio?.play('slam', { g: big ? 1.1 : 0.7, r: big ? 0.92 : 1.12, hush: big ? 0.9 : 0.4 }); perform(big ? 'hero' : 'hard', null); buzz(1, big ? 1 : 0.6, big ? 380 : 220); navigator.vibrate?.(big ? [90, 40, 50] : 60); }
      if (suit.crashed) { startShot('Stagger'); landShake = 0.6; navigator.vibrate?.(200); buzz(1, 1, 300); }
      if (suit.softLanded && suit.autoLand) shot = null, gSpd = Math.hypot(suit.vel.x, suit.vel.z), wasRun = true, runFor = 0.5, body.beat('land', 0.9), weight.push('stop', 1.3), landShake = Math.max(landShake, 0.3), audio?.play('slam', { g: 0.6, r: 1.15 }), buzz(0.9, 0.5, 220), navigator.vibrate?.(50); // hits the ground running
      else if (suit.softLanded) softDip = 0.45, perform('land', 'Land_Soft'), body.beat('land', 0.8), audio?.play('land', { g: 0.8 }), buzz(0.6, 0.3, 140);
      if (suit.braked) { brakeFlash = 1; audio?.play('ignite', { g: 1, r: 0.8, hush: 0.3 }); perform('emergency', 'Emergency_Stop', { fast: vy0v > 55, side: turnSide() }); body.beat('brake', 0.6); later(0.2, () => { landShake = Math.max(landShake, 0.3); buzz(1, 0.8, 320); navigator.vibrate?.(80); }); }
    }
  }

  if (!paused) for (let i = queue.length - 1; i >= 0; i--) if ((queue[i].t -= real * ts) <= 0) queue.splice(i, 1)[0].f();
  simInput = inp; training.update(real, paused); race.update(real, paused); tendFilm(real); tendDeck(paused ? 0 : real, now / 1000); story.update(real, paused || film.on); mapUI.update(real); if (!paused && ping.update(suit.pos)) say('핑에 도착했습니다'); if (!paused && !race.on && !race.open && !training.now && !training.open) { const c = story.reached(suit.pos); if (c) race.show(true, null, c); } if (race.on) slow = false;
  const mg = cfg.mass * cfg.g, ratio = suit.thrust / mg, speed = suit.vel.length(); power((ratio - 0.6) / 2.2, animT, real);
  if (!paused) {
    updateSpray(real * ts);
    // Vapour cone only while accelerating through 300-310 km/h (not when slowing, not outside the band).
    coneT = coneOn ? coneT + real * ts : 0; const gains = suit.throttle > 0.05 && speed > lastSpeed, on = air ? suit.mode === 'cruise' && !suit.cling && airspeed(over(suit)) > CONE : suit.mode === 'cruise' && gains && speed > 300 / 3.6 && speed < 310 / 3.6, d = air ? over(suit, tmp) : tmp.copy(suit.vel); if (air) d.z += FLOW; d.normalize(); if (speed < 1 && !air) d.set(0, 0, 0);
    lastSpeed = speed;
    if (on && !coneOn && fx.cone.strength < 0.02) { // forming: the pressure ring breaks off
      fx.cone.ring(suit.pos, d);
      landShake = Math.max(landShake, 0.5);
      navigator.vibrate?.(120); audio?.play('ring', { g: 1, hush: 0.8 });
    }
    coneOn = on;
    const pull = suit.mode === 'cruise' ? THREE.MathUtils.smoothstep(suit.pullG, 3, 5.5) * THREE.MathUtils.smoothstep(speed, 40, 70) : 0; // hard pull: a cloud over the back
    fx.cone.set(suit.pos, d, tmp2.set(0, 0, -1).applyQuaternion(suit.q), on, pull, !air ? 1 : 0.03 + 0.67 * Math.exp(-coneT / 0.3)); // up there it lasts: one burst, then only a breath, for it must not hide him and the way
  }
  suitObj.position.copy(suit.pos);
  suitObj.quaternion.copy(suit.q);
  takeoffBtn.hidden = !(suit.cling || suit.mode === 'ground' || (suit.onGround && suit.mode === 'hover')); // on the ground only, in the place of the right stick
  document.body.classList.toggle('grounded', !takeoffBtn.hidden);
  missileBtn.classList.toggle('ready', missileLock() !== undefined);
  { const near = lockIn(BEAM_RANGE) !== undefined, any = lockIn(Infinity) !== undefined, tag = (b: HTMLElement, auto: boolean, far = false) => { const t = auto ? 'AUTO' : far ? '멀다' : 'AIM'; if (b.dataset.tag !== t) { b.dataset.tag = t; b.classList.toggle('auto', auto); b.classList.toggle('far', far); } };
    for (const b of beamBtns) tag(b, near, !near && any); tag(rocketBtn, lockIn(LOCK_RANGE * 1.2) !== undefined && drill !== 'rocket');
    const w = weaponTouch(); document.body.classList.toggle('aiming', w.held && !paused && !aimOff); document.body.classList.toggle('dropping', w.over); }
  for (const [b, left, all] of [[rocketBtn, reload.rocket, cfg.rocketReload], [beamBtns[0], reload.chest, cfg.chestReload], [beamBtns[1], reload.chest, cfg.chestReload]] as const) {
    b.classList.toggle('cool', left > 0); if (left > 0) b.style.setProperty('--cd', (1 - left / all).toFixed(3)); }
  // Braced stance: released by time, any stick, or leaving hover. Lean is a spring so the recoil jolt settles.
  if ((suit.mode !== 'hover' && suit.mode !== 'ground') || Math.max(Math.abs(inp.lx), Math.abs(inp.ly), Math.abs(inp.rx), Math.abs(inp.ry)) > 0.2) stance = 0;
  stance = Math.max(0, stance - real);
  if (race.run?.pushing && !race.run.done) { if (moveKind !== 'push') { moveCam.start('push', 1); moveKind = 'push'; audio?.play('slam', { g: 0.8, r: 0.9, hush: 0.5 }); landShake = 0.6; buzz(1, 1, 350); navigator.vibrate?.(120); } landShake = Math.max(landShake, 0.12); if (!paused && Math.random() < 0.2) buzz(0.5, 0.3, 90); } // against the engine of the train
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
      const c = A.clips, L: [string, number, number, boolean, boolean][] = []; // name, phase, weight, one-shot
      const add = (n: string, p: number, w: number, once = false, m = false) => { if (w > 1e-3) L.push([n, p, w, once, m]); };
      const loop = (n: string) => animT / c[n].dur;
      // The base takes what the parts leave; parts past a total of 1 are scaled down.
      const blend = (base: string, parts: [string, number][], k: number) => {
        const tot = parts.reduce((t, [, w]) => t + Math.max(0, w), 0), sc = tot > 1 ? 1 / tot : 1;
        for (const [n, w] of parts) add(n, loop(n), Math.max(0, w) * sc * k);
        add(base, loop(base), (1 - Math.min(1, tot)) * k);
      };
      { const dh = suit.heading - lastHead; lastHead = suit.heading; turnW += (Math.atan2(Math.sin(dh), Math.cos(dh)) / Math.max(real, 1e-3) - turnW) * Math.min(1, real * 14); // rad/s, + = left
        const g = suit.look + Math.atan2(-inp.lx, inp.ly) - suit.heading; turnGo = suit.mode === 'ground' && Math.hypot(inp.lx, inp.ly) > 0.3 ? Math.atan2(Math.sin(g), Math.cos(g)) : 0; }
      gSpd += ((suit.mode === 'ground' ? Math.hypot(suit.vel.x, suit.vel.z) : 0) - gSpd) * Math.min(1, real * 8);
      let rem = 1;
      if (suit.mode === 'flip') add('Tumble', loop('Tumble'), rem), rem = 0;
      else if (suit.slam) add('Slam', loop('Slam'), rem), rem = 0;
      if (shot) { // one-shot: ends a little before its last frame, or early when the state it belongs to is left
        shot.t += real * shot.rate * (shot.name === 'Land_Hero' && shot.t > 1.05 && shot.t < 1.65 ? 0.6 : 1); // heavy: it takes its time to push itself up
        if (suit.stopping && shot.name === 'Emergency_Stop') shot.t = Math.min(shot.t, 0.55); // braced for as long as it brakes
        const land = shot.name.startsWith('Land_') || shot.name === 'Jump_Land', d = c[shot.name].dur;
        const gone = land ? !suit.onGround || gSpd > 0.5 : suit.autoLand && shot.t > 1.15 ? true /* the flare; then it hangs from its feet, palms down */ : shot.name === 'Launch' ? suit.mode !== 'hover' : suit.mode !== shot.mode;
        shotW += ((gone || shot.t > d - 0.2 ? 0 : 1) - shotW) * Math.min(1, real * (hitT < 0.4 ? 60 : 10));
        if (shot.t > 0.1 && shotW < 0.01) shot = null;
        else { const w = shotW * rem; add(shot.name, shot.t / d, w, true, shot.mirror); rem -= w; }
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
        const wS = THREE.MathUtils.smoothstep(gSpd, 3.4, 6), wJ = (1 - wS) * THREE.MathUtils.smoothstep(gSpd, 1.9, 3), wW = (1 - wS - wJ) * THREE.MathUtils.smoothstep(gSpd, 0.05, 0.5);
        const loco: [string, number][] = [['Walk', wW], ['Jog', wJ], ['Run', wS]];
        wL = wW + wJ + wS;
        // Strafe / back-pedal: the legs swing toward the travel direction (up to 90° off), backward plays the loop reversed.
        let back = 1;
        ang = suit.mode === 'ground' ? 0 : Math.atan2(vLoc.x, vLoc.z); // walking: always forward, the body turns there
        if (Math.abs(ang) > 1.75) { ang -= Math.sign(ang) * Math.PI; back = -1; }
        ang = THREE.MathUtils.clamp(ang, -Math.PI / 2, Math.PI / 2);
        if (wL > 0) locoPh += back * real * loco.reduce((r, [n, w]) => r + ((w / wL) * THREE.MathUtils.clamp(gSpd / (c[n].speed || 1), n === 'Walk' ? 0.55 : 0.75, 1.15 - (n === 'Run' ? WEIGHT.cadence : 0))) / c[n].dur, 0); // the step follows the speed
        // Starts and stops of a run: motion capture of the real thing, entered on the foot that is down and left into the run on the right one.
        if (c.Run_Start && suit.mode === 'ground') {
          if (suit.running && !wasRun && gSpd < 0.6) { move = { name: 'Run_Start', t: 0.12, rate: 1.55 }; weight.push('start'); }
          else if (suit.running && gSpd > 3.5 && Math.abs(turnGo) > 1.9 && move?.name !== 'Run_Stop') { move = { name: 'Run_Stop', t: matchTime(A, 'Run_Stop', 'Run', locoPh, 0.03, 0.4), rate: 1.7, pivot: true }; weight.push('stop', 0.8); } // about face: plant, turn, drive off
          else if (!suit.running && wasRun && gSpd > 4) { // a long run ends in a sideways skid, a short one in two quick steps
            const n = runFor > 1.1 ? (Math.random() < 0.5 ? 'Run_Skid_L' : 'Run_Skid_R') : 'Run_Stop';
            move = { name: n, t: matchTime(A, n, 'Run', locoPh, 0.03, 0.4), rate: 1.2 }; weight.push('stop');
          }
          runFor = suit.running ? runFor + real : 0; wasRun = suit.running;
        } else { move = null; wasRun = false; }
        if (move) {
          move.t += real * move.rate; const d = c[move.name].dur, start = move.name === 'Run_Start';
          if (move.pivot) { if (!suit.running || Math.abs(turnGo) < 0.7) move = suit.running ? { name: 'Run_Start', t: 0.3, rate: 1.5 } : null; if (suit.running) weight.push('start', 0.7); }
          else if (start ? !suit.running : suit.running || gSpd < 0.3 && Math.abs(inp.lx) + Math.abs(inp.ly) > 0.15 && move.t > 0.6) { if (suit.running && !start) locoPh = matchPhase(A, 'Run', move.name, Math.round((move.t / d) * (c[move.name].frames.length - 1))); move = null; }
          else if (move.t >= d - 0.18) { if (start) locoPh = matchPhase(A, 'Run', move.name, Math.round((move.t / d) * (c[move.name].frames.length - 1))); move = null; }
        }
        if (move) { moveW += (1 - moveW) * Math.min(1, real * 16); add(move.name, move.t / c[move.name].dur, moveW * rem * (1 - crouch), true); }
        else moveW *= Math.exp(-real * 11);
        kLoco = rem * (1 - crouch) * (1 - (move ? moveW : 0));
        for (const [n, w] of loco) add(n, locoPh, w * kLoco);
        const turn = gSpd < 0.6 ? THREE.MathUtils.clamp(-turnW / 2.2, -1, 1) : 0; // turning on the spot: steps as fast as it really turns (+ = right)
        blend('Idle', [['Turn_R', turn], ['Turn_L', -turn]], (1 - wL) * kLoco);
      } else if (rem > 0.001 && suit.mode === 'hover') {
        const df = suit.heading - suit.look, fw = -sy * Math.cos(df) + sx * Math.sin(df), lf = sx * Math.cos(df) + sy * Math.sin(df); // the stick's way, seen from the body
        const hs = Math.hypot(suit.vel.x, suit.vel.z), still = 1 - Math.min(1, Math.abs(sx) + Math.abs(sy) + Math.abs(yaw) + Math.abs(thr));
        blend('Hover_Idle', [['Hover_Fwd', fw], ['Hover_Back', -fw], ['Hover_Left', lf], ['Hover_Right', -lf], ['Hover_Up', thr], ['Hover_Down', suit.autoLand ? 0.7 : -thr],
          ['Hover_Yaw_R', -yaw], ['Hover_Yaw_L', yaw], ['Hover_Stop', suit.autoLand ? 0 : still * THREE.MathUtils.smoothstep(hs, 2, 8)]], rem);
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
      for (const [n, p, w, once, m] of L) addClip(ap, A, n, p, w, once, m);
      finish(ap, L.reduce((t, x) => t + x[2], 0) || 1);
      // The look of this way of doing it (src/variety.ts), held as long as the manoeuvre lasts.
      lookK = 0; hitT += real * ts;
      if (look) {
        const hold = (look.kind === 'emergency' && suit.stopping) || (look.kind === 'roll' && !!suit.rollArmed) || (look.kind === 'approach' && suit.autoLand && Math.hypot(suit.vel.x, suit.vel.z) > cfg.landRun + 0.8), g = suit.mode === 'ground' && gSpd > 0.6 && look.kind !== 'approach';
        look.t += real * ts * (g ? 3 : 1); if (hold) look.t = Math.min(look.t, look.l.t[1]);
        lookK = lookW(look.l, look.t, hold); lay(ap, look.l, lookK * (look.kind === 'approach' && suit.onGround ? 0 : 1));
        if (look.t > look.l.t[2]) look = null;
      }
      { // attacks
        const a = aims[aims.length - 1], now: [('palm' | 'rocket' | 'chest'), number, boolean] | null = chestT > 0 && !chestFired ? ['chest', 0, !!snipe] : snipe ? [snipe.kind, snipe.side, true] : a ? [a.rk ? 'rocket' : 'palm', a.side, false] : null;
        if (now && (!atkWay || atkWay.key !== now[0] + now[1] || (atkWay.done && a && a.t < 0.1))) attack(...now);
        atkLook = 0;
        if (atkWay) {
          const w = atkWay, s = armSeq[w.side === 1 ? 0 : 1], on = !!now || (w.key.startsWith('chest') ? chestPose > 0.4 : !w.key.startsWith('missile') && !!s && s.t < 0.42);
          w.done = !now; if (w.t < w.l.t[1] && !on && w.l.t[1] > 5) w.t = w.l.t[1]; // over: let go
          w.t += real * (w.t < w.l.t[1] || w.l.t[1] < 5 ? ts : 1); if (on) w.t = Math.min(w.t, w.l.t[1]);
          atkLook = lookW(w.l, w.t, on);
          const legs = suit.mode === 'ground' ? 1 - THREE.MathUtils.smoothstep(gSpd, 0.3, 1.2) : 1; // on the move the legs go on walking
          lay(ap, legs < 1 ? { ...w.l, l: undefined, r: undefined } : w.l, atkLook); if (legs > 0 && legs < 1) lay(ap, { l: w.l.l, r: w.l.r, t: w.l.t }, atkLook * legs);
          if (w.t > w.l.t[2]) atkWay = null;
        }
      }
      // Tonnes hitting the ground: the trunk is thrown down past the pose, comes back and settles; the knees give with it.
      if (hitT < 1.2) { const k = Math.exp(-5 * hitT) * Math.cos(12 * hitT - 0.9); ap.chest.multiply(tmpQ.setFromAxisAngle(X, 0.42 * k)); for (const d of ap.th) d.applyAxisAngle(X, -0.12 * k); }
      // The weight goes first: forward into a start, back against a stop, and the whole body into a curve, feet outside.
      const onFoot = suit.mode === 'ground' && suit.onGround && !suit.jumping, V = Math.hypot(suit.vel.x, suit.vel.z), eg = 1 - Math.exp(-real * 7);
      gLean += ((onFoot ? THREE.MathUtils.clamp(((V - lastV) / Math.max(real, 1e-3) / 9.81) * 0.2, -0.2, 0.24) * (move ? 0.3 : 1) : 0) - gLean) * eg; lastV = V;
      gBank += ((onFoot ? THREE.MathUtils.clamp(((V * turnW) / 9.81) * 0.16, -0.42, 0.42) : 0) - gBank) * eg;
      if (Math.abs(gLean) + Math.abs(gBank) > 1e-3) {
        const bq = new THREE.Quaternion().setFromAxisAngle(FWD, -gBank), lq = new THREE.Quaternion().setFromAxisAngle(X, gLean).premultiply(bq);
        ap.hips.premultiply(lq); for (const d of [...ap.ua, ...ap.fa]) d.applyQuaternion(lq); for (const d of [...ap.th, ...ap.sn]) d.applyQuaternion(bq);
      }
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
  // Taking aim: the whole body turns side-on, firing shoulder forward, to stand against the kick; the shot knocks it back, it recovers.
  const pointing = [1, -1].map((sd, i) => aims.some((x) => x.side === sd) || snipe?.side === sd || (!!armSeq[i] && armSeq[i]!.t < 0.45));
  const tw = suit.mode === 'flip' || suit.slam || hardPose > 0 || chestPose > 0 ? 0 : (+pointing[1] - +pointing[0]) * (snipe ? 0.6 : 1) * (suit.mode === 'cruise' ? 0.7 : 1);
  for (let k = 0, m = Math.max(1, Math.ceil(real * 240)); k < m; k++) [aimTw, aimTwV] = spring(aimTw, aimTwV, tw * AIM_TWIST, 13, real / m);
  if (Math.abs(aimTw) > 1e-3) {
    rig.root.quaternion.premultiply(tmpQ.setFromAxisAngle(Y, 0.4 * aimTw)); rig.waist.rotation.y += 0.25 * aimTw;
    rig.chest.quaternion.premultiply(tmpQ.setFromAxisAngle(Y, 0.35 * aimTw));
  }
  // The chest beam: the trunk leans back or forward so the reactor looks at its target.
  const ct = chestAt ?? (snipe?.kind === 'chest' ? snipeAt : null), tiltT = chestT > 0 && ct ? THREE.MathUtils.clamp(Math.asin(tmp.copy(ct).sub(suit.pos).normalize().applyQuaternion(tmpQ.copy(suit.q).invert()).y), -0.7, 0.7) : chestPose > 0 ? chestTilt : 0;
  chestTilt += (tiltT - chestTilt) * Math.min(1, real * 8);
  if (Math.abs(chestTilt) > 1e-3) { rig.waist.rotation.x -= 0.45 * chestTilt; rig.chest.quaternion.premultiply(tmpQ.setFromAxisAngle(tmp.set(1, 0, 0), -0.35 * chestTilt)); }
  const pointK = Math.min(1, Math.abs(aimTw) / AIM_TWIST);
  // The body's own answer to the flight, over the clips (src/body.ts): trunk 45% in the waist, 55% in the chest, the pelvis a little behind.
  const scripted = suit.mode === 'flip' || suit.slam || hardPose > 0 || suit.stun > 0 || !!suit.rollArmed;
  if (!paused) body.step(real * ts, { mode: suit.autoLand ? 'approach' : suit.stopping ? 'stopping' : suit.mode, q: suit.q, vel: suit.vel, onGround: suit.onGround, bank: suit.bank, throttle: suit.throttle, pullG: suit.pullG, free: scripted ? 0 : chestPose > 0 || pointing[0] || pointing[1] ? 0.45 : 1 });
  const bo = body.out;
  rig.root.quaternion.premultiply(tmpQ.setFromAxisAngle(Y, bo.py));
  rig.waist.quaternion.multiply(tmpQ.setFromEuler(new THREE.Euler(0.45 * bo.tx, 0.45 * bo.ty, 0.45 * bo.tz)));
  rig.chest.quaternion.multiply(tmpQ.setFromEuler(new THREE.Euler(0.55 * bo.tx, 0.55 * bo.ty, 0.55 * bo.tz)));
  rig.waist.quaternion.multiply(tmpQ.setFromEuler(new THREE.Euler(0.35 * weight.nod, 0, 0.4 * weight.sway))); rig.chest.quaternion.multiply(tmpQ.setFromEuler(new THREE.Euler(0.65 * weight.nod, 0, 0.6 * weight.sway)));
  const chestQ = rig.root.quaternion.clone().multiply(rig.waist.quaternion).multiply(rig.chest.quaternion); // chest in the body frame
  const chestQi = chestQ.clone().invert();
  // Arms point along their exhaust (body frame); flames scale with thrust.
  const inv = suit.q.clone().invert(), brakeQ = suitObj.quaternion.clone().invert(); // (the body as drawn, leans included)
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
  vcArm += ((suit.vClimb ? 1 : 0) - vcArm) * Math.min(1, real * 6);
  clingK += ((suit.cling ? 1 : 0) - clingK) * Math.min(1, real * (suit.cling ? 9 : 5)); clingT += real;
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
    else if (suit.vClimb) dir.set(i === 0 ? 0.4 : -0.4, -1, 0).normalize(); // see the climb arms below
    else if (suit.mode === 'fall') dir.set(i === 0 ? 1 : -1, 0.6, -0.5).normalize().lerp(new THREE.Vector3(i === 0 ? 0.1 : -0.1, -1, -0.15).normalize(), suit.diveS).normalize(); // free fall: arms out in the arch, along the body in a dive
    // In flight the arms ride ~8° wider (away from the body), not on the ground or in scripted poses.
    if (!suit.onGround && suit.mode !== 'ground' && hardPose <= 0 && suit.mode !== 'flip' && !suit.slam) dir.applyAxisAngle(FWD, (i === 0 ? 1 : -1) * ARM_SPREAD);
    // Chest beam: arms pulled back and a little out, chest pushed forward, to take the kick.
    if (chestPose > 0 && hardPose <= 0 && suit.mode !== 'flip' && !suit.slam) dir.lerp(new THREE.Vector3(i === 0 ? 0.35 : -0.35, -1, -0.6).normalize(), chestPose).normalize();
    const aim = aims.filter((x) => x.side === (i === 0 ? 1 : -1)).pop()
      ?? (snipe?.side === (i === 0 ? 1 : -1) ? { side: snipe.side as 1 | -1, at: snipeAt, rk: snipe.kind === 'rocket' } : undefined); // aim mode: arm along the aim
    if (aim && hardPose <= 0) dir = aim.at.clone().sub(shoulder(aim.side)).applyQuaternion(inv).normalize(); // arm points at the target
    else if (suit.mode === 'ground') dir.set(0, -1, -(i === 0 ? 1 : -1) * walkAmp * (0.6 + 0.9 * runS) * Math.sin(walkPh)).normalize(); // arms swing against the legs, big pumps on a run
    const foreT = aim ? dir.clone() : dir.clone().add(new THREE.Vector3(0, 0, 0.25 + 1.2 * runS)).normalize(); // aiming: straight arm; else relaxed elbow bends slightly forward; running: bent ~90 deg
    if (apOn && !aim) { // clip arm pose; in flight the arms still ride ~8° wider
      dir.lerp(ap.ua[i], animW).normalize(); foreT.lerp(ap.fa[i], animW).normalize();
      if (!suit.onGround && suit.mode !== 'ground' && suit.mode !== 'flip' && !suit.slam) for (const d of [dir, foreT]) d.applyAxisAngle(FWD, (i === 0 ? 1 : -1) * ARM_SPREAD * animW);
    }
    // Straight up / down and the vertical climb: the arms hang out from the body, elbows a little bent, palms pushing down; faster = closer.
    // They sway a little, each in its own time.
    if (clingK > 0.01 && !aim) { // holding on to the airliner: arms out ahead, hands on the skin, the wind shakes them a little
      const o = i === 0 ? 1 : -1, w = 0.03 * Math.sin(clingT * 17 + i * 2) + 0.02 * Math.sin(clingT * 29 + i);
      dir.lerp(tmp2.set(o * (i ? 0.62 : 0.44), 0.78, 0.30 + w).normalize(), clingK).normalize(); foreT.lerp(tmp2.set(o * (i ? -0.02 : 0.10), 0.9, 0.40 + w).normalize(), clingK).normalize();
    }
    const upW = suit.mode === 'hover' ? vertS : vcArm;
    if (upW > 0.01 && !aim && chestPose <= 0 && hardPose <= 0 && !suit.onGround && (suit.mode === 'hover' || suit.mode === 'cruise')) {
      const o = i === 0 ? 1 : -1, fast = THREE.MathUtils.smoothstep(Math.abs(suit.vel.y), 8, 60), sway = 0.045 * Math.sin(animT * 1.9 + i * 2.1) + 0.03 * Math.sin(animT * 3.1 + i);
      const out = (suit.vert < 0 ? 0.78 : THREE.MathUtils.lerp(0.62, 0.42, fast)) + sway;
      dir.lerp(tmp2.set(o * out, -1, -0.2 + 0.5 * sway).normalize(), upW).normalize();
      foreT.lerp(tmp2.set(o * out * 0.45, -1, 0.3 - 0.12 * fast + sway).normalize(), upW).normalize();
    }
    // The other arm while one takes aim: out and back, elbow bent, a counterweight.
    if (!aim && !pointing[i] && pointing[1 - i] && hardPose <= 0 && chestPose <= 0) {
      const o = i === 0 ? 1 : -1, w = 0.85 * pointK;
      dir.lerp(tmp2.set(o * 0.62, -0.75, -0.5).normalize(), w).normalize(); foreT.lerp(tmp2.set(o * 0.5, -0.85, 0.25).normalize(), w).normalize();
    }
    // Weapon arm clips (motion folder): repulsor = aim, hold through the charge, then fire and lower; sniper = forearm
    // aim and hold (bay open), then recoil / lower. The clip arm is turned so its pointing forearm (the hold pose) lies
    // on the target: fully once aimed, easing off while lowering.
    if (anims && hardPose <= 0) {
      const C = anims.clips, sd = i === 0 ? 1 : -1, sfx = armSfx(sd), pre = wpnPre(), ae = aims.filter((x) => x.side === sd).pop();
      let wc: [string, number, boolean] | null = null, ref = '', cw = 1, wAt: THREE.Vector3 | undefined;
      const q = snipe?.side === sd ? { t: snipe.t, at: snipeAt, rk: snipe.kind === 'rocket' } : ae && ae.t < AIM_T ? ae : null; // aim mode, or a shot at a lock
      if (q) {
        const nm = q.rk ? 'Forearm' : 'Palm', d = Math.min(C[pre + nm + '_Aim' + sfx].dur, AIM_T);
        ref = pre + nm + '_Hold' + sfx; wc = q.t < d ? [pre + nm + '_Aim' + sfx, q.t / d, true] : [ref, (q.t - d) / C[ref].dur, false];
        cw = Math.min(1, q.t / d); wAt = q.at;
      } else if (armSeq[i]) {
        const q = armSeq[i]!;
        let t = (q.t += real), k = 0;
        while (k < q.names.length - 1 && t > C[q.names[k]].dur) t -= C[q.names[k++]].dur;
        const nm = q.names[k], d = C[nm].dur;
        if (k === q.names.length - 1 && t > d) armSeq[i] = null;
        else { wc = [nm, t / d, true]; ref = nm.replace(/Fire|Lower|Recoil/, 'Hold'); cw = nm.includes('Lower') ? 1 - t / d : 1; wAt = q.at; }
      }
      const wind = q ? Math.min(1, q.t / AIM_T) : 1; // how far the arm has come up
      if (wc && wAt) {
        const wp = emptyPose();
        addClip(wp, anims, wc[0], wc[1], 1, wc[2]); finish(wp, 1);
        const f0 = C[ref].frames[0], rd = new THREE.Vector3(f0[6 * i + 3], f0[6 * i + 4], f0[6 * i + 5]).normalize();
        const tD = wAt.clone().sub(shoulder(sd)).applyQuaternion(inv).normalize();
        const corr = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(rd, tD), cw);
        if (wc[0].includes('Palm')) { // hand beam: the clip gives the hand; the arm itself is raised from the shoulder and reaches out to the target
          const o = i === 0 ? 1 : -1, q = armSeq[i], kick = snipe?.side !== sd && (!ae || ae.t >= AIM_T) ? Math.exp(-(q?.t ?? 0) / 0.11) : 0; // the kick folds the elbow and throws the hand up
          const ua = tD.clone().add(tmp2.set(o * (0.1 + 0.3 * kick), -0.2 - 0.25 * kick, 0)).addScaledVector(tD, -0.35 * kick).normalize(), fa = tD.clone().add(tmp2.set(0, 0.03 + 0.5 * kick, 0)).normalize();
          if (atkWay?.side === sd) armWay(atkWay.arm, o, tD, wind, ua, fa);
          dir.lerp(ua, cw).normalize(); foreT.lerp(fa, cw).normalize();
        } else { dir = wp.ua[i].applyQuaternion(corr); foreT.copy(wp.fa[i].applyQuaternion(corr)); if (atkWay?.side === sd) armWay(atkWay.arm, sd, tD, wind, dir, foreT); }
        wpnOn[i] = true; wpnCov[i] = wp.cov[i];
        wpnPalm[i] = wc[0].includes('Palm'); wpnClip[i] = [wc[0], wc[2] ? wc[1] : ((wc[1] % 1) + 1) % 1];
      }
    }
    const bodyArm = !aim && !wpnOn[i] && !pointing[i] && hardPose <= 0, o1 = i === 0 ? 1 : -1;
    if (bodyArm && bo.pu > 0.01) { const w = Math.min(1, bo.pu), lv = (x: number, y: number, z: number) => tmp2.set(x, y, z).normalize().applyAxisAngle(Y, suit.heading).applyQuaternion(brakeQ); dir.lerp(lv(o1 * 0.38, -0.55, 0.85), w).normalize(); foreT.lerp(lv(o1 * 0.14, -0.14, 1), w).normalize(); } // braking: palms out against the way it goes
    const arch = suit.mode === 'fall' && !aim && !wpnOn[i] && !pointing[i] ? 1 - suit.diveS : 0;
    if (suit.mode === 'fall' && !aim && !wpnOn[i] && !pointing[i]) { // free fall: the skydiver's box, upper arms level, elbows square, forearms ahead, the wind holding it all up; a dive sweeps them back along the body
      dir.set(o1 * 0.4, -0.88, -0.24).lerp(tmp2.set(o1 * 0.93, 0.16, -0.3), arch).normalize(); foreT.set(o1 * 0.3, -0.92, -0.2).lerp(tmp2.set(o1 * 0.34, 0.84, -0.36), arch).normalize();
    }
    if (bodyArm) { // swung by the flight, thrust turned against the push, small corrections all the time
      const free = 1 - Math.min(1, bo.pu), fwd = -(bo.ax * free + body.hand[i][0]), out = (o1 * bo.ao + bo.as) * free + o1 * body.hand[i][1];
      for (const [d, k] of [[dir, 1], [foreT, 1.25]] as const) d.applyAxisAngle(X, fwd * k - (d === foreT ? bo.el : 0)).applyAxisAngle(FWD, out * (d === dir ? 1 : 0.8));
    }
    if (atkWay && atkLook > 0.001 && !aim && !wpnOn[i] && (!pointing[i] || atkWay.key.startsWith('missile'))) { const g = atkWay.l[i === 0 ? 'L' : 'R']; if (g) toward(dir, g[0], atkLook), toward(foreT, g[1], atkLook); }
    const lk = look && !atkWay && !aim && !wpnOn[i] && !pointing[i] ? look.l[i === 0 ? 'L' : 'R'] : undefined, lkP = lk && look!.l.palms ? lookK : 0;
    if (lk) toward(dir, lk[0], lookK), toward(foreT, lk[1], lookK);
    const aw = aim || wpnOn[i] ? 30 : hitT < 0.5 ? 42 : atkLook > 0.05 ? 26 : apOn && suit.mode === 'ground' ? 40 : armW; // aiming: the arm snaps up fast; ground clips: stiff, so a stride is not lagged
    for (let k = 0; k < n; k++) {
      for (const [p, v, t, w] of [[a.dir, a.v, dir, aw], [a.fore, a.fv, foreT, aw * 0.6]] as const) {
        v.addScaledVector(t.clone().sub(p), w * w * h).addScaledVector(v, -2 * 0.6 * w * h);
        p.addScaledVector(v, h).normalize();
      }
    }
    shoulderGive(tmp2.copy(a.dir).applyQuaternion(chestQi), o1, bo.sh, rig.give[i]); a.pivot.position.copy(pivot0[i]).add(rig.give[i]); // the shoulder goes with the arm
    a.pivot.quaternion.copy(chestQi).multiply(new THREE.Quaternion().setFromUnitVectors(DOWN, a.dir)); // shoulders ride the chest
    a.elbow.quaternion.setFromUnitVectors(DOWN, a.fore.clone().applyQuaternion(chestQ.clone().multiply(a.pivot.quaternion).invert()));
    handCurl[i] = null;
    if (anims && hand0) {
      const hs = handS[i], sfx = armSfx(i === 0 ? 1 : -1);
      const fist = suit.cling || suit.mode === 'ground' || suit.onGround || suit.mode === 'flip' || suit.slam || hardPose > 0 || chestPose > 0;
      handThr[i] = !!suit.vert || jb.length() > (handThr[i] ? 0.08 : 0.2); // open only while the hand thrusts; hover idle keeps a fist
      const want: HandState = (wpnOn[i] && wpnPalm[i]) || (bodyArm && bo.pu > 0.3) || lkP > 0.3 ? 'beam' : fist || (!handThr[i] && suit.mode !== 'cruise' && suit.mode !== 'fall') ? 'fist' : 'thrust'; // cruise: always open
      if (!hs.clip && want !== hs.state) { hs.clip = handClip(hs.state, want, sfx); hs.next = hs.state === 'beam' ? 'fist' : want; hs.t = 0; }
      let h;
      if (hs.clip) {
        const d = anims.clips[hs.clip].dur;
        h = handFrame(hs.clip, (hs.t += real) / d, i);
        if (hs.t >= d) { hs.state = hs.next; hs.clip = ''; }
      } else if (wpnOn[i]) h = handFrame(wpnClip[i][0], wpnClip[i][1], i); // the weapon clip's own hand (palm on target, forearm bay)
      else h = handFrame(hs.state === 'thrust' ? (suit.mode === 'cruise' ? 'Cruise_Hand_Open_Thrust' : 'Hand_Open_Thrust') + sfx
        : hs.state === 'beam' ? 'Fist_To_Palm_Aim' + sfx : 'Hand_Close_Thrust' + sfx, 1, i);
      if (suit.mode === 'fall' && !wpnOn[i]) { h = { fa: a.fore.clone(), fd: a.fore.clone().addScaledVector(FWD, -0.12 * arch).normalize(), pn: new THREE.Vector3(0, 0, -o1), curl: 0.16 + 0.1 * (1 - arch) }; } // flat hands, palms on the wind
      const q1 = new THREE.Quaternion().setFromUnitVectors(h.fa, a.fore); // the clip's hand carried onto the real forearm
      const fd = h.fd.applyQuaternion(q1), pn = h.pn.applyQuaternion(q1);
      pn.addScaledVector(fd, -pn.dot(fd)).normalize();
      const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fd, pn, fd.clone().cross(pn)).multiply(hand0[i]));
      const qE = chestQ.clone().multiply(a.pivot.quaternion).multiply(a.elbow.quaternion).invert();
      rig.hands[i].quaternion.slerp(qE.multiply(R), Math.min(1, real * 20));
      handCurl[i] = h.curl;
    }
    const fistNow = !!anims && (handS[i].clip ? handS[i].next === 'fist' : handS[i].state === 'fist'); // a fist, or a hand that aims, fires no palm plume
    a.f.set(fistNow || pointing[i] || suit.mode === 'fall' ? 0 : (0.05 + (suit.vert ? Math.min(jb.length(), 4) * 0.55 : Math.min(jb.length(), 2) * 0.6) + Math.max(bodyArm ? 0.9 * bo.pu : 0, 1.1 * lkP)) * thrustFeel.plume * body.plume[i]);
    // Weapon bay: open while this arm aims in sniper mode, folds back in after.
    a.bayS += (((snipe?.kind === 'rocket' && snipe.side === (i === 0 ? 1 : -1)) || aims.some((x) => x.rk && x.side === (i === 0 ? 1 : -1)) ? 1 : 0) - a.bayS) * Math.min(1, real * 8);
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
      if (suit.mode === 'ground') t[0] += (t[0] + 0.2) * WEIGHT.reach * runS * animW; // longer strides at a run; the walk is the captured one
      if (suit.mode === 'cruise') t[1] += (li === 0 ? 1 : -1) * CRUISE_LEGS_OUT * animW; // cruise: the clip's legs, spread a little so they do not touch
    }
    if (clingK > 0.01) { const f = Math.sin(clingT * 13 + li * 2.4), q = [0.10 + 0.05 * f, (li ? -1 : 1) * (li ? 0.02 : 0.20), li ? 0.22 + 0.10 * Math.sin(clingT * 9.5) : 0.80 + 0.05 * f]; for (let j = 0; j < 3; j++) t[j] += (q[j] - t[j]) * clingK; } // the legs trail in the wind, one drawn up beside him
    t[0] -= lean + runLean * runAxis.x; t[1] -= runLean * runAxis.z; // thighs stay under the body as the torso leans
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) [l.q[j], l.qv[j]] = spring(l.q[j], l.qv[j], t[j], apOn && suit.mode === 'ground' ? 40 : hitT < 0.5 ? 38 : atkLook > 0.05 ? 20 : hardPose > 0 || suit.mode === 'flip' ? 16 : 9, h);
    const lt = (li === 0 ? -1 : 1) * bo.lt;
    l.hip.rotation.set(l.q[0] + bo.lp + lt - 0.5 * (bo.kn + body.knee[li]), 0, l.q[1] + bo.lr);
    l.knee.rotation.set(Math.max(0, l.q[2] + bo.kn + body.knee[li]), 0, 0);
    l.f.set(suit.cling || suit.mode === 'ground' || suit.mode === 'fall' ? 0 : (suit.vert ? 0.12 + Math.min(suit.Ffeet.length() / mg, 4) * (suit.vert > 0 ? 0.35 : 0.5) : 0.3 + Math.min(ratio, 4) * 0.4) * thrustFeel.plume * body.plume[li + 2]); // no feet flame while walking
  }
  // On the ground, bent knees lower the body so the feet stay planted (visual only).
  if (suit.onGround) suitObj.position.y -= 0.4 * THREE.MathUtils.clamp((Math.max(legs[0].q[2], legs[1].q[2]) - 0.3) / 1.3, 0, 1) * (1 - animW);
  if (apOn && suit.onGround) { // clip on the ground: the lowest sole rests on the floor (bob and crouch come from the legs)
    suitObj.updateMatrixWorld(true);
    const floorY = suit.pos.y - cfg.comHeight * suit.up().y;
    const low = Math.min(...legs.map((l) => l.knee.localToWorld(new THREE.Vector3(0, -RIG.shin, 0)).y));
    suitObj.position.y += (floorY - low) * animW;
  }
  // Weight: the hips sink into every footfall, a start and a stop; the soles stay where they are and the knees take it.
  if (apOn && !paused) {
    suitObj.updateMatrixWorld(true);
    const sole = legs.map((l) => l.knee.localToWorld(new THREE.Vector3(0, -RIG.shin, 0))), low = Math.min(sole[0].y, sole[1].y);
    weight.step(real * ts, [sole[0].y - low, sole[1].y - low], gSpeed, THREE.MathUtils.smoothstep(gSpeed, 2.5, cfg.runSpeed), suit.mode === 'ground' && suit.onGround && !suit.jumping && hardPose <= 0 && !scripted,
      [0, 1].map((i) => (sole[i].x - suit.pos.x) * Math.sin(suit.heading) + (sole[i].z - suit.pos.z) * Math.cos(suit.heading)) as [number, number]);
    if (suit.onGround && hardPose <= 0 && Math.abs(weight.dip) > 1e-3) {
      suitObj.position.y -= weight.dip * WEIGHT.strength * animW; suitObj.updateMatrixWorld(true);
      for (const [li, l] of legs.entries()) { const [hx, hz, kb] = legIk(rig.root.worldToLocal(sole[li]).sub(l.hip.position)); l.hip.rotation.set(hx, 0, hz); l.knee.rotation.set(kb, 0, 0); }
    }
  }
  // Foot planting (two-bone IK): standing on the ground, each sole is solved onto the floor under its hip, so body
  // lean, the recoil jolt and the crouch bend the knees instead of pushing the feet through or off the floor.
  footIk += ((suit.onGround && hardPose <= 0 && !move && (suit.mode === 'hover' || (suit.mode === 'ground' && gSpeed < 0.3)) ? 1 : 0) - footIk) * Math.min(1, real * 8);
  if (footIk > 0.01) {
    suitObj.updateMatrixWorld();
    const floorY = suit.pos.y - cfg.comHeight * suit.up().y;
    for (const [li, l] of legs.entries()) {
      const hipW = rig.root.localToWorld(l.hip.position.clone());
      const d = rig.root.worldToLocal(new THREE.Vector3(hipW.x, floorY + (terra ? THREE.MathUtils.clamp(landY(hipW.x, hipW.z) - landY(suit.pos.x, suit.pos.z), -0.35, 0.35) : 0), hipW.z)).sub(l.hip.position);
      d.x += (li === 0 ? 1 : -1) * 0.1 * brace; // braced: feet apart
      const [hx, hz, kb] = legIk(d);
      l.hip.rotation.set(THREE.MathUtils.lerp(l.q[0], hx, footIk), 0, THREE.MathUtils.lerp(l.q[1], hz, footIk));
      l.knee.rotation.set(THREE.MathUtils.lerp(l.q[2], kb, footIk), 0, 0);
    }
  }

  // Steps do not slide: a sole that is down stays on its spot (two-bone IK) until the clip lifts it. Not at full run, where the feet only touch.
  if (suit.onGround && hardPose <= 0 && apOn && !paused) {
    suitObj.updateMatrixWorld(true);
    const floorY = suit.pos.y - cfg.comHeight * suit.up().y, ok = gSpeed < 5 && suit.launchT <= 0;
    for (const [li, l] of legs.entries()) {
      const p = l.knee.localToWorld(new THREE.Vector3(0, -RIG.shin, 0)), w = feetOn.step(li, real * ts, p, floorY, ok);
      if (w < 0.01) continue;
      const [hx, hz, kb] = legIk(rig.root.worldToLocal(p).sub(l.hip.position)), k = Math.min(1, w * 2);
      l.hip.rotation.set(THREE.MathUtils.lerp(l.hip.rotation.x, hx, k), 0, THREE.MathUtils.lerp(l.hip.rotation.z, hz, k));
      l.knee.rotation.x = THREE.MathUtils.lerp(l.knee.rotation.x, kb, k);
    }
  } else if (!suit.onGround) feetOn.reset();

  // The fist of a superhero landing stands on the floor: the arm is solved to it, the elbow giving as the trunk comes down.
  if (shot?.name === 'Land_Hero' && suit.onGround && apOn) {
    const w = THREE.MathUtils.smoothstep(hitT, 0.02, 0.1) * (1 - THREE.MathUtils.smoothstep(hitT, 1.05, 1.45)), i = shot.mirror ? 1 : 0, o = i ? -1 : 1, a = arms[i];
    if (w > 0.01) {
      suitObj.updateMatrixWorld(true);
      const S = a.pivot.getWorldPosition(new THREE.Vector3()), fw = new THREE.Vector3(Math.sin(suit.heading), 0, Math.cos(suit.heading)), lf = new THREE.Vector3(fw.z, 0, -fw.x), floorY = suit.pos.y - cfg.comHeight * suit.up().y;
      const to = new THREE.Vector3(S.x, floorY + 0.06, S.z).addScaledVector(fw, 0.1).addScaledVector(lf, o * 0.06).sub(S), U = RIG.upperArm, F = RIG.forearm + 0.09, D = THREE.MathUtils.clamp(to.length(), 0.2, U + F - 0.004); to.normalize();
      const pole = lf.clone().multiplyScalar(o * 0.8).addScaledVector(fw, -0.6); pole.addScaledVector(to, -pole.dot(to)).normalize();
      const c = (U * U + D * D - F * F) / (2 * U * D), el = to.clone().multiplyScalar(c * U).addScaledVector(pole, U * Math.sqrt(Math.max(0, 1 - c * c))), si = suitObj.quaternion.clone().invert();
      a.dir.lerp(el.clone().normalize().applyQuaternion(si), w).normalize(); a.fore.lerp(to.multiplyScalar(D).sub(el).normalize().applyQuaternion(si), w).normalize();
      const cq = rig.root.quaternion.clone().multiply(rig.waist.quaternion).multiply(rig.chest.quaternion), ci = cq.clone().invert();
      a.pivot.quaternion.copy(ci).multiply(new THREE.Quaternion().setFromUnitVectors(DOWN, a.dir)); // as in the arm loop
      a.elbow.quaternion.setFromUnitVectors(DOWN, a.fore.clone().applyQuaternion(cq.multiply(a.pivot.quaternion).invert()));
    }
  }

  // His hands on a train or a crate (src/haul.ts): trunk, legs and arms go where the load wants them.
  { const h = haulNow(real * ts); haulW = h?.w ?? 0; haulPitch = h ? h.pitch * h.w : 0; haulFeet = h ? h.w * h.plant : 0; if (h && (h.w > 0.002 || h.arms > 0.002)) haulPose(h);
    tmp.set(0, 0, 0); if (h && h.w > 0) tmp.copy(h.p).sub(suit.pos).addScaledVector(hv0.set(0, -0.75, 0).applyQuaternion(h.q), h.prone ? 1 : 0.15).multiplyScalar(h.w); haulOff.lerp(tmp, 1 - Math.exp(-real * 9)); }

  // Ankles: on the ground the sole stays parallel to the floor (in a step's swing the toes hang down); in flight
  // the feet point (cruise, dive, vertical climb). Limited to the model's ankle range (-25..45°).
  const bodyPitch = lean + runLean * runAxis.x;
  for (const [li, l] of legs.entries()) {
    const flat = -(l.hip.rotation.x + l.knee.rotation.x + bodyPitch * (1 - haulW) + haulPitch);
    const swing = suit.mode === 'ground' ? Math.max(0, Math.cos(walkPh + li * Math.PI)) * Math.min(1, walkAmp * 3) : 0;
    const t0 = suit.onGround || suit.mode === 'ground' ? flat * (1 - 0.6 * swing)
      : suit.vClimb ? 0.5 : suit.mode === 'cruise' ? 0.45 : suit.mode === 'fall' ? 0.15 + 0.4 * suit.diveS : 0.2;
    const t = haulW > 0.01 ? THREE.MathUtils.lerp(t0, haulFeet > 0.3 ? flat : 0.45, haulW) : apOn ? t0 + (ap.ank[li] - t0) * animW * (1 - footIk) : t0; // clip ankle while stepping; planted feet stay flat
    ankleS[li] += (THREE.MathUtils.clamp(t, -0.44, 0.79) - ankleS[li]) * Math.min(1, real * 20);
    rig.ankles[li].rotation.set(THREE.MathUtils.clamp(ankleS[li] + body.ank[li], -0.44, 0.79), 0, 0); // + = toes down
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

  checkView.joints(rig, film.scene?.check ? film.t : null);
  // The back jets blow down along the back in the air, straight back on a run, a little outwards, clear of the open plates.
  const lit = (k: number, n: number) => (paused ? k : k * (0.93 + 0.07 * Math.sin(animT * 47 + n * 2.1)));
  const chk = checking(), plateOpen = (name: string) => (chk ? Math.min(1, name.startsWith('rib') ? chk.ribs[+name[3]] : name === 'hatch' ? chk.hatch : chk.calf) : name.startsWith('rib') ? backJet.ribs[+name[3]] : name === 'hatch' ? Math.max(1.15 * airbrake.u[2], PLATE.hatch.open * backJet.hatch) : PLATE.calfin.open * backJet.calf.s);
  for (const [i, { f, j: at, P, name, kind, n }] of plateJets.entries()) { const j = backJet[kind], k = lit(j.k, i) * (kind === 'chest' ? THREE.MathUtils.smoothstep(backJet.ribs[n], 0.5, 0.9) : 1); const fan = kind === 'back' ? backJet.full : 0; f.set(k < 0.02 ? 0 : 0.07 + (P.length + CRUISE_FAN.longer * fan) * k); if (kind === 'back') { const q = THREE.MathUtils.lerp(0.5, 1, THREE.MathUtils.smoothstep(j.k, 0.15, 0.55)); f.group.scale.set(THREE.MathUtils.lerp(P.wide, CRUISE_FAN.wide, fan) * q, q, THREE.MathUtils.lerp(P.deep ?? 1, CRUISE_FAN.deep, fan) * q); } if (at.hot) at.hot.emissiveIntensity = 2.6 * Math.max(Math.min(1, j.k * 2), chk ? 0.75 * plateOpen(name) ** 3 : 0.12); }
  rig.plates(plateOpen);
  // Nozzles: the air bends the slow tail; the flame spreads over the ground (roofs only once standing on one).
  const floorN = suit.onGround ? suit.pos.y - cfg.comHeight * suit.up().y : landY(suit.pos.x, suit.pos.z) + (suit.water ? WATER_FLOOR : 0);
  for (const nz of nozzles) { nz.wind.copy(suit.vel).negate(); nz.floorY = floorN; }
  // Thrust buzz: the airframe shivers a little with the feet thrust (not on the ground).
  // At an onset it also sinks against the push for a moment.
  if (!suit.onGround && suit.mode !== 'fall') {
    if (FEEL.on) suitObj.position.add(thrustFeel.vib(tmp, ratio, 3).multiplyScalar(FEEL.bodyVib * (mobile ? FEEL.phone : 1))).addScaledVector(suit.up(), -thrustFeel.dip);
    else suitObj.position.add(tmp.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.006 * Math.min(ratio, 3)));
  }
  // Head look (body frame, on a spring): toward the newest aim, else ahead along the path in cruise, else into the turn.
  const aimH = aims[aims.length - 1] ?? armSeq.find((q) => q && q.t < 0.45), hd = new THREE.Vector3();
  if (aimH) hd.copy(aimH.at).sub(suit.pos).applyQuaternion(inv);
  else if (suit.mode === 'cruise' || (haulW > 0.5 && pushing.h.w > 0.5)) hd.set(0, 1, 0.75);
  else hd.set(THREE.MathUtils.clamp(wb.y * 0.35, -0.6, 0.6), -0.1 + 1.1 * carryTilt, 1);
  if (!aimH) hd.normalize().applyAxisAngle(suit.mode === 'cruise' ? FWD : Y, suit.mode === 'cruise' ? -bo.hy : bo.hy).applyAxisAngle(X, bo.hx); // the eyes go first
  hd.normalize();
  if (hd.z < 0.3) hd.z = 0.3, hd.normalize(); // the neck cannot turn all the way round
  head.quaternion.slerp(chestQi.clone().multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), hd)), Math.min(1, real * 7)); // look in the body frame; the head rides the chest
  rig.sync(suit.onGround || suit.mode === 'ground' ? suit.pos.y - cfg.comHeight * suit.up().y : undefined); // the model's skeleton follows the rig
  if (air) air.people.update(paused ? 0 : real * ts, race.run?.air ?? null, [palmPos(1), palmPos(0)], new THREE.Vector3(0, 0, 1).applyAxisAngle(Y, suit.heading), suit.vel); // the passengers hang on his hands
  rig.flaps(chk ? chk.flaps : airbrake.u); if (chk) { nozzles[0].set(0.22 * chk.palm); nozzles[1].set(0.22 * chk.palm); for (const k of [2, 3]) nozzles[k].set(0.16 * chk.sole); }

  // Trail from the feet.
  const feet = tmp.copy(DOWN).multiplyScalar(cfg.comHeight).applyQuaternion(suit.q).add(suit.pos).clone();
  // Vapour trails off both hands and feet, in cruise only (strength by speed and load).
  const vap = suit.mode === 'cruise' ? vapourStrength(speed, Math.abs(suit.pullG)) : 0;
  [...rig.hands, ...rig.ankles].forEach((b, k) => fx.trails.set(k, b.getWorldPosition(tmp), vap));

  // Chase camera: spring-damper on the offset from the suit, so speed adds no lag distance.
  // Hover and ground: the view (suit.look) is the camera's, whatever way the body faces. Cruise follows velocity.
  const cruise = suit.mode === 'cruise';
  const face = new THREE.Vector3(0, 0, 1).applyQuaternion(suit.q);
  // Tumble, slam and the hard-landing stun: the camera ignores the body's spin (keeps the travel heading) and eases in.
  const settling = suit.mode === 'flip' || suit.slam || suit.stun > 0;
  const bodyYaw = byPc && !pc.looping && !settling && !suit.vClimb ? pc.yaw : (suit.mode === 'ground' || suit.mode === 'hover') && !settling ? suit.look : cruise || settling || suit.mode === 'fall' || Math.hypot(face.x, face.z) < 0.2 ? suit.heading : Math.atan2(face.x, face.z);
  // Mouse and keys: the view is where the mouse points it; the suit comes after. (Not while a loop or a vertical climb has its own camera.)
  const free = byPc && !pc.looping && !settling && !suit.vClimb, tilt = free ? pc.pitch * (cruise ? 1 : 0.5) : 0, viewDir = tmp2.set(Math.sin(pc.yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(pc.yaw) * Math.cos(tilt)).clone();
  dragS += ((lookId !== -1 && !cruise ? 1 : 0) - dragS) * Math.min(1, real * 6);
  // Steep cruise climb past 70 deg, the vertical climb, and a loop until the nose points down again:
  // sit low and off to the side like a wingman instead of trailing under the feet.
  const vyN = suit.vel.y / Math.max(speed, 1), inverted = Math.cos(suit.bank) < 0;
  const climbWant = cruise && !free && (suit.vClimb || (!inverted && vyN > Math.sin(70 * Math.PI / 180)) || (inverted && vyN > 0 && suit.pullG > 1)) ? 1 : 0;
  if (!paused) climbS += (climbWant - climbS) * Math.min(1, real * 2);
  if (!paused) vcS += ((suit.vClimb ? 1 : 0) - vcS) * Math.min(1, real * 1.5);
  if (!paused && suit.vClimb) camYaw += 0.3 * real; // vertical climb: the camera slowly circles the rising suit
  // Cruise: the camera yaw holds through the wingman phase and while inverted (the heading flips 180 deg over the top),
  // then swings back smoothly. Ground: locked to the view direction (suit.look), whatever way the body runs.
  const yawK = free ? 1 : cruise ? (climbS > 0.02 || inverted ? 0 : Math.min(1, real * 4)) : suit.mode === 'ground' && lookId === -1 ? 1 : Math.min(1, real * (suit.mode === 'hover' ? 10 : 6));
  const dYaw = paused ? 0 : Math.atan2(Math.sin(bodyYaw - camYaw), Math.cos(bodyYaw - camYaw)) * yawK;
  camYaw += dYaw;
  if (free) { if (pcDir.lengthSq() > 0.5) { tmpQ.setFromUnitVectors(pcDir, viewDir); camOff.applyQuaternion(tmpQ); camVel.applyQuaternion(tmpQ); } pcDir.copy(viewDir); } else pcDir.set(0, 0, 0);
  if (!cruise && !free) { camOff.applyAxisAngle(Y, dYaw); camVel.applyAxisAngle(Y, dYaw); } // hover: orbit with camYaw, no chord cut past the suit
  const back = free ? viewDir.clone().negate() : cruise ? suit.vel.clone().normalize().negate() : new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
  // Drama: cruise goes wide-angle for speed; hard maneuvers (high g, fast rotation) narrow the FOV
  // and pull back (dolly zoom) to flatten depth; hover sits closer.
  const manWant = THREE.MathUtils.clamp((suit.gLoad - 1.5) / 5 + suit.w.length() / 4, 0, 1);
  if (!paused) man += (manWant - man) * Math.min(1, real * 4);
  const walk = suit.mode === 'ground';
  const baseFov = cruise ? 75 + Math.min(speed, 90) * 0.2 : walk ? 60 + 14 * runS : 55 + Math.min(speed, 20) * 0.3; // running: wide angle
  if (!paused && snipe) snipeC += ((snipe.kind === 'chest' ? 1 : 0) - snipeC) * (snipeS < 0.02 ? 1 : Math.min(1, real * 9)), snipeFov += (AIM_MODE[snipe.kind].fov - snipeFov) * (snipeS < 0.02 ? 1 : Math.min(1, real * 9));
  if (!paused) snipeS += ((scoped() || snipeHold > 0 ? 1 : 0) - snipeS) * Math.min(1, real * (snipe ? 9 : 5)), snipeT += ((snipe ? Math.min(snipe.t / 1.5, 1) * AIM_MODE[snipe.kind].zoom + (snipeLock !== null ? 3 : 0) : 0) - snipeT) * Math.min(1, real * 8);
  fovS += (baseFov - 30 * man - fovS) * Math.min(1, real * 3);
  const fovView = fovS + (snipeFov - snipeT - fovS) * snipeS; // sniper: narrower, closing in slowly and a notch more on a lock; the aiming arm stays at the frame edge
  const dolly = Math.tan(Math.PI / 6) / Math.tan((fovS * Math.PI) / 360); // keeps the suit size as FOV changes
  // Lead framing: the suit drifts off-center so there is open space toward the turn / sideways motion.
  const rightV = new THREE.Vector3(-Math.cos(camYaw), 0, Math.sin(camYaw)); // from heading (cruise) / camera yaw (hover): stays valid in steep climbs
  const viewYaw = suit.mode === 'ground' || suit.mode === 'hover' ? suit.look : suit.heading, turnRate = Math.atan2(Math.sin(viewYaw - lastHeading), Math.cos(viewYaw - lastHeading)) / Math.max(real, 1e-3);
  lastHeading = viewYaw;
  const leadWant = THREE.MathUtils.clamp(-turnRate * 0.8 + 0, -1, 1);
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
  // The manoeuvre's own camera (movecam.ts).
  if (!paused) moveCam.step(real * ts, (moveKind === 'approach' && (suit.autoLand || suit.running && suit.rolling > 0)) || (moveKind === 'emergency' && suit.stopping) || (moveKind === 'load' && loadBusy) || (moveKind === 'push' && !!race.run?.pushing && !race.run.done) || (moveKind === 'roll' && !!suit.rollArmed) || (moveKind === 'slam' && suit.slam),
    lookId !== -1 || snipe ? 0 : 1 - 0.6 * Math.min(1, suit.mode === 'cruise' || suit.autoLand || suit.rolling > 0 || suit.stun > 0 || suit.stopping ? 0 : Math.hypot(inp.rx, inp.ry)), calmMotion);
  place(want, moveCam); if (want.y < floorN + 0.35 - suit.pos.y) want.y = floorN + 0.35 - suit.pos.y;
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
  const k = settling ? 8 : 40 + 70 * moveCam.w; // settling: soft follow into the hover framing
  for (let t = real; t > 1e-6; t -= 1 / 60) { // sub-stepped so a slow frame cannot throw the spring off
    const h = Math.min(t, 1 / 60);
    camVel.addScaledVector(want.clone().sub(camOff), k * h).addScaledVector(camVel, -2 * Math.sqrt(k) * h);
    camOff.addScaledVector(camVel, h);
  }
  camera.position.copy(suit.pos).add(camOff).add(haulOff);
  // Hand beam = body cam, like a first-person shooter: behind, above and a little outside the firing shoulder, so the arm and
  // its hand run into the picture towards the target. The other hand: over the head to that shoulder.
  bodyCam = THREE.MathUtils.smoothstep(atkS, 0, 0.9) * (1 - chestS) * (fpv ? 0 : 1);
  for (const b of palmBeams) b.close = bodyCam;
  if (!paused) atkCamS.lerp(atkCam, 1 - Math.exp(-real * 9));
  if (bodyCam > 0.001) {
    const right = atkDir.clone().cross(Y).normalize(), over = 1 - atkSideS * atkSideS;
    camera.position.lerp(shoulder(-1).lerp(shoulder(1), (atkSideS + 1) / 2).addScaledVector(atkDir, -0.58 - 0.5 * over - atkCamS.z).addScaledVector(right, -(0.45 + atkCamS.x) * atkSideS).addScaledVector(Y, 0.07 + 0.4 * over + atkCamS.y), bodyCam);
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
    if (!suit.rollArmed && !paused) camTilt += ((Math.PI / 4) * Math.sin(Math.atan2(-b.dot(left), b.dot(Y))) - camTilt) * Math.min(1, real * (suit.thumbs ? 14 : 8));
    const t = camTilt * (free ? 0.45 : 1);
    camera.up.copy(Y).multiplyScalar(Math.cos(t)).addScaledVector(left, -Math.sin(t));
  } else camera.up.copy(Y);
  const lookP = suit.pos.clone().add(haulOff).addScaledVector(back, -2 * (1 - moveCam.center * (1 - atkS))).addScaledVector(rightV, (1 - moveCam.center) * lead * (cruise ? 2 : 1.2 * (1 - dragS))).add(new THREE.Vector3(0, (cruise ? 0 : 0.22 * (1 - moveCam.center)) + BRAKE_CAM.low * brakeCam * (1 - moveCam.center) - moveCam.low * (1 - atkS), 0));
  if (atkS > 0.001) { // view held on the target
    const d0 = lookP.clone().sub(camera.position).normalize(), d1 = atkDir.clone().multiplyScalar(Math.max(20, atkAt.distanceTo(suit.pos))).add(suit.pos).sub(camera.position).normalize();
    lookP.copy(camera.position).add(d0.lerp(d1, atkS));
  }
  if (Math.max(climbS, vcS) > 0.01) lookP.lerp(suit.pos, Math.max(climbS, vcS)); // wingman: look straight at the suit
  camera.lookAt(lookP);
  // Weight of thrust: the camera lags the suit's acceleration. It moves along its own axes after the look-at, so the view
  // direction (and with it the aim) does not change. Off for calm motion and wherever another camera frames the shot.
  const feelGate = calmMotion || settling || fpv || suit.mode === 'ground' ? 0 : (1 - atkS) * (1 - snipeS) * (1 - Math.max(climbS, vcS)) * (stance > 0 ? 0 : 1) * (1 - 0.75 * moveCam.w);
  if (!paused) thrustFeel.camera(real * ts, camera.quaternion, camOff.length(), feelGate, brakeCam);
  if (feelGate > 0 || Math.abs(thrustFeel.back) > 1e-3) {
    const e = tmp.set(thrustFeel.side, thrustFeel.up, thrustFeel.back).add(thrustFeel.vib(tmp2, ratio).multiplyScalar(suit.onGround ? 0 : feelGate * FEEL.camVib * (mobile ? FEEL.phone : 1))).applyQuaternion(camera.quaternion);
    e.y = Math.max(e.y, Math.min(0, floorN + 0.35 - camera.position.y)); // never sinks into the floor
    camera.position.add(e);
  }
  if (snipeS > 0.01 && fpv) { camera.rotateY(snipeYaw * snipeS); camera.rotateX(snipePitch * snipeS); }
  if (snipeS > 0.01 && !fpv) { // aim mode, keeping the view direction: body cam behind and above the aiming shoulder,
    // a little outside it, so the aiming arm and the open bay on its outer side sit low at the side of the frame.
    const d = camera.getWorldDirection(new THREE.Vector3()), at = attitude();
    const side = d.clone().cross(at.up).normalize().multiplyScalar(snipeSide);
    const arm = suit.pos.clone().addScaledVector(d, -0.9).addScaledVector(side, -0.55).addScaledVector(at.up, 0.25);
    camera.position.lerp(arm.lerp(suit.pos.clone().addScaledVector(d, -1.7).addScaledVector(d.clone().cross(at.up).normalize(), 0.5).addScaledVector(at.up, 0.42), snipeC), snipeS); // chest: the upper body from behind
    camera.lookAt(camera.position.clone().add(d));
    camera.rotateY(snipeYaw * snipeS); camera.rotateX(snipePitch * snipeS); // fine aim from the FIRE button drag
  }
  // Kick of a shot and push-in of a charge (shotcam.ts), on top of whichever camera frames it.
  const kickOn = !calmMotion && !settling, ph = mobile ? SHOTCAM.phoneRumble : 1;
  if (!paused) {
    const a = aims.find((x) => x.t < AIM_T), load = chestT > 0 && !chestFired ? chestT / CHEST_T : a ? a.t / AIM_T : 0;
    shotCam.step(real, Math.min(load, 1), chestT > 0 ? 'chest' : 'palm', snipe || atkS > 0.5 || !detected.size ? 0 : Math.min(1, Math.max(...detected.values()) / LOCK_TIME()));
  }
  if (kickOn && !fpv) {
    const e = shotCam.offset(tmp, ph).applyQuaternion(camera.quaternion);
    e.y = Math.max(e.y, Math.min(0, floorN + 0.35 - camera.position.y));
    camera.position.add(e);
  }
  // Out of the walls (camwall.ts): only the position moves, so the aim stays put; the climb camera looks back at the suit.
  if (!fpv) {
    gatherWalls(suit.pos, real);
    camWalls.hollow = suit.indoors ? caveRoom : null; camWalls.floor = suit.water ? WATER_FLOOR : 0; camWalls.ground = terra && !suit.water ? landY : null; if (terra && suit.water) camWalls.floor += landY(suit.pos.x, suit.pos.z);
    if (camWalls.update(paused ? 0 : real, suit.pos, camera.position, (1 - snipeS) * (1 - atkS)) && Math.max(climbS, vcS) > 0.01) camera.lookAt(tmp.copy(lookP).lerp(suit.pos, Math.max(climbS, vcS)));
    rig.fade(veil * camWalls.fade(real, camera.position, tmp.set(0, 0.25, 0).applyQuaternion(suit.q).add(suit.pos), tmp2.set(0, -1.3, 0).applyQuaternion(suit.q).add(suit.pos), 1 - 0.55 * Math.max(snipeS, atkS))); // (the aiming cameras are close on purpose)
  } else if (camWalls.alpha !== 1 || veil < 1) { camWalls.reset(); rig.fade(1); }
  if (fpv) { // first person: eyes just ahead of the visor, looking along the pilot nose (on the ground: along the view)
    const nose = free ? new THREE.Vector3(Math.sin(pc.yaw) * Math.cos(pc.pitch), Math.sin(pc.pitch), Math.cos(pc.yaw) * Math.cos(pc.pitch)) : suit.mode === 'ground' ? new THREE.Vector3(Math.sin(suit.look), 0, Math.cos(suit.look)) : att.nose;
    camera.position.copy(suit.pos).addScaledVector(att.up, cruise ? 0.25 : 0.2).addScaledVector(nose, cruise ? 0.45 : 0.2);
    camera.up.copy(free ? Y : att.up);
    camera.lookAt(camera.position.clone().add(nose));
  }
  // View tilt holds while hovering hands-off; any stick/trigger input or cruise eases it back to level.
  // Ground: the right stick y tilts the view (held). Otherwise the tilt holds while hovering hands-off.
  if (byPc) lookPitch = free && !fpv ? pc.pitch - tilt : 0;
  else if (suit.mode === 'ground') lookPitch = THREE.MathUtils.clamp(lookPitch + inp.ry * 1.8 * real, -1.2, 1.2);
  else if (lookId === -1 && !snipe && !snipeHold && (cruise || atkS > 0.5 || Object.values(inp).some((v) => v !== 0))) lookPitch *= Math.max(0, 1 - real * 6);
  if (lookPitch) camera.rotateX(lookPitch);
  if (!paused) { // lean towards the falling drone, right and up angles in the view
    const e = kickOn && !fpv && killAt && killT < KILL.look ? tmp.copy(killAt).sub(camera.position).applyQuaternion(tmpQ.copy(camera.quaternion).invert()) : null;
    const off = e ? Math.atan2(Math.hypot(e.x, e.y), -e.z) : 9, g = e && off < KILL.reach && off > 1e-3 ? Math.min(off * 0.6, KILL.turn) / Math.hypot(e.x, e.y) : 0;
    const f = Math.min(1, real * (g ? 6 : 4)); killYaw += ((e ? -e.x * g : 0) - killYaw) * f; killPitch += ((e ? e.y * g : 0) - killPitch) * f;
  }
  if (Math.abs(killYaw) + Math.abs(killPitch) > 1e-4 && !fpv) { camera.rotateY(killYaw); camera.rotateX(killPitch); }
  if (kickOn) { const [p, y, z] = shotCam.turn(ph), g = fpv ? 0.6 : 1; camera.rotateX(p * g); camera.rotateY(y * g); camera.rotateZ(z * g); }
  camera.fov = THREE.MathUtils.lerp(THREE.MathUtils.lerp(fovView, 58 + moveCam.fov, moveCam.w * (1 - Math.max(atkS, snipeS))), BODY_FOV, bodyCam) + thrustFeel.fov * feelGate * (1 - man) + (kickOn ? shotCam.fov * (1 - 0.5 * snipeS) : 0); // the kick of an onset; hard g narrows the view instead
  // Hover: the suit sits at the left third of the screen (view window shifted by 1/6 of the width).
  if (!paused) sideS += ((suit.mode === 'hover' && !fpv && snipeS < 0.01 && atkS < 0.01 ? 1 - moveCam.center : 0) - sideS) * Math.min(1, real * 3);
  if (sideS > 0.001) camera.setViewOffset(innerWidth, innerHeight, (innerWidth / 6) * sideS, 0, innerWidth, innerHeight); else camera.clearViewOffset();
  camera.near = 0.1; camera.updateProjectionMatrix();
  if (paintUI.open) paintView(); else if (race.atHome && race.open) paintView(innerWidth * (innerWidth > innerHeight ? 0.42 : 0), innerWidth > innerHeight ? 0 : innerHeight * 0.45, 0.42, 0.02, -1); /* the menu is on the left: he stands on the right */

  if (film.camera(camera)) rig.fade(1);
  if (dbgGroup.visible) {
    const s = 2 / mg, hands = [0.3, -0.3].map((x) => new THREE.Vector3(x, -0.65, 0).applyQuaternion(suit.q).add(suit.pos));
    setArrow(dbg.JL, hands[0], suit.JL, s * 5);
    setArrow(dbg.JR, hands[1], suit.JR, s * 5);
    setArrow(dbg.FL, hands[0], suit.FL, s * 5);
    setArrow(dbg.FR, hands[1], suit.FR, s * 5);
    setArrow(dbg.feet, feet, suit.Ffeet, s);
    setArrow(dbg.vel, suit.pos, suit.vel, 0.2);
  }

  ghostView.update(race.run && !race.run.done ? race.ghost : null, race.run?.t ?? 0, suit.pos);
  drawHud(att.pitch, att.roll, suit.mode === 'ground' ? (360 - ((suit.look * 57.3) % 360)) % 360 : att.hdg,
    [(air ? airspeed(over(suit)) : speed * 3.6).toFixed(0), ...(suit.mode === 'hover' || suit.mode === 'ground' ? [] : [`G ${suit.gLoad.toFixed(1)}`])],
    [air ? (suit.pos.y + SEA).toFixed(0) : suit.pos.y.toFixed(1), ...(suit.mode === 'ground' ? [] : [`VS ${suit.vel.y.toFixed(1)}`])], suit.mode === 'ground' ? null : flightPath(att.nose, att.up, suit.vel));
  drawTargets();
  feel(now, ratio, speed);
  // Speed: streaks rush past the camera along the relative wind, and the screen edges wash out, from ~110 km/h.
  const sp = air ? 0.3 + 0.7 * THREE.MathUtils.clamp((speed - 15) / 70, 0, 1) : THREE.MathUtils.clamp((speed - 30) / 70, 0, 1);
  (streaks.material as THREE.LineBasicMaterial).opacity = 0.45 * sp;
  streaks.visible = sp > 0.01 && !paused;
  if (streaks.visible) {
    const vc = suit.vel.clone().add(air ? new THREE.Vector3(0, 0, 45) : new THREE.Vector3()).applyQuaternion(camera.quaternion.clone().invert());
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
    const l = city.suit, dim = 1 - 0.95 * (city.deep ?? 0); sun.intensity = (l.sunMin + l.sunAdd * sunK) * dim; hemi.intensity = (l.hemiMin + l.hemiAdd * sunK) * (0.75 + 0.25 * sunK) * dim; scene.environmentIntensity = l.env * (0.6 + 0.4 * sunK) * dim; // in the shade also less to mirror
    const floor = suit.obstacles.reduce((f, b) => (Math.abs(suit.pos.x - b.x) < b.hx && Math.abs(suit.pos.z - b.z) < b.hz && b.h <= suit.pos.y ? Math.max(f, b.h) : f), landY(suit.pos.x, suit.pos.z));
    if (suit.pos.y < 8 && !land) suitObj.position.y += city.step(suit.pos.x, suit.pos.z, real) * (1 - THREE.MathUtils.smoothstep(suit.pos.y - cfg.comHeight, 0.4, 2.5)); // up on the pavement
    sun.target.position.copy(suitObj.position); sun.position.copy(city.sunDir).multiplyScalar(10).add(suitObj.position); sun.target.updateMatrixWorld();
    for (const i of [0, 1]) { const k = legs[i].knee; k.updateWorldMatrix(true, false); k.localToWorld(tmp.set(0, -RIG.shin, 0)); city.feet[i].set(tmp.x, tmp.y, tmp.z, 0); }
    lampLights.forEach((l, i) => { const v = city!.lampAt[i]; l.position.set(v.x, v.y, v.z); l.intensity = v.w * 22; });
    city.update(paused ? 0 : real * (slow ? 0.25 : 1), camera, suit, suit.pos.y - cfg.comHeight - floor, suitObj);
  }
  { const l = race.lid; course.lid(l && (!race.run?.watch || l.y - suit.pos.y < 9) ? l.y : null, suit.pos); } twistView.update(paused ? 0 : real * ts, race.run); if (land) (city as unknown as { clearing?: (k: number) => void } | null)?.clearing?.(race.run?.c.gust && !race.run.done ? race.run.clear : 0); course.update(paused ? 0 : real, film.on ? null : goals(), training.base, calmMotion, suit.pos);
  jobView?.update(railJob(), carry.holds ? carry : null); layRocks?.((railJob()?.foes ?? []).flatMap((q) => (q.rock ? [{ x: q.x, y: q.on || q.out > 0 ? q.y - q.size * 0.3 : -5000, z: q.z, size: q.size, yaw: q.yaw, roll: q.out * 2.6 }] : [])));
  locals?.draw(drones.list, (i) => alive(i) && !railJob()?.foes[i]?.rock, paused ? 0 : real * ts); if (!air) drones.draw(locals ? () => false : alive, camera, paused ? 0 : real * ts, now / 1000, renderer.domElement.height, city ? sun.intensity / 3.1 : 1, city?.sunAt);
  if (lent && !race.on && !race.open) { const m = lent; lent = null; relight(...m); } // the mission and its board are over: his own light again
  if (city && post) {
    bench?.start(); // the eye: how sunny is it where one looks?
    camera.getWorldDirection(tmp); const [b1, b0] = city.bright; let sunny = city.sunAt(suit.pos) * 0.8, w = 0.8; for (const d of [9, 24, 55]) { tmp2.copy(camera.position).addScaledVector(tmp, d); tmp2.y = Math.max(tmp2.y, 1 + landY(tmp2.x, tmp2.z)); sunny += city.sunAt(tmp2); w++; }
    const at = Math.max(tmp.dot(city.sunDir), 0) ** 12 * city.sunAt(camera.position);
    renderer.toneMappingExposure = city.expose * eye.step(eye.goal(b1, b0, sunny / w) * (1 - 0.14 * at) * (1 - 0.08 * Math.max(tmp.y, 0)), paused ? 0 : real);
    city.weather(paused ? 0 : real * ts, camera);
    combView?.update(paused ? 0 : real * ts, race.run?.comb ?? null);
    if (stayView) { const d = stayView.update(paused ? 0 : real * ts, race.run?.stay ?? null, calmMotion, suit.pos), q = (city as { square?: { drop: number } | null }).square; if (q) q.drop = d ?? (stayView.on ? 1 : 0); }
    if (air) { post.heat(calmMotion ? null : air.hot(camera), new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorldInverse), camera, now / 1000); }
    city.look(camera); post.render(scene, camera, now / 1000); city.looked(); bench?.after(now);
  } else renderer.render(scene, camera);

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
    hud.textContent = `${suit.vClimb ? 'VCLIMB' : suit.mode.toUpperCase()}${cr}${brakeFlash > 0 ? ' BRAKE' : ''}${paused ? ' PAUSED' : ''}${slow ? ' x0.25' : ''}${snipe ? ' AIM' : ''}${fpv ? ' FPV' : ''} | ${ang} | ${source} | ${fps} fps | ${STEPS[gfxStep].look} x${pixels().toFixed(2)}${city ? ` near ${Math.round(city.stats().share * 100)}%` : ''}`;
  }
}
/** ?bench, ?spot=: the measuring screen (bench.ts). The picture is as sharp as a phone or desktop starts with, and stays so. */
const bench = !old && (params.has('bench') || params.has('spot')) ? new Bench({
  map: mapName, gl: renderer.getContext() as WebGL2RenderingContext, info: renderer.info.render, hour: (h) => relight(h, params.has('weather') ? weather : 'clear'),
  settled: () => { const s = city?.stats() as { queued?: number; asked?: number } | undefined; return !!city && !s?.queued && !s?.asked; },
  put: (s) => { if (!Number.isNaN(s.y)) suit.pos.set(s.x, landY(s.x, s.z) + s.y, s.z); suit.vel.set(0, 0, 0); if (!air) suit.heading = suit.look = suit.lastLook = s.h; },
  about: () => `${STEPS[gfxStep].look} · ${renderer.capabilities.reversedDepthBuffer ? 'rev' : 'log'} · ${renderer.domElement.width}×${renderer.domElement.height} · ${new Date().toISOString().slice(0, 10)}`,
}, params) : null; if (bench) renderer.info.autoReset = false;
// Where it begins: a mission picked on another map, the lessons, free flight on another map, else the first window.
{ const u = new URL(location.href), id = params.get('mission'), known = ['mission', 'free', 'lessons', 'practice', 'back', 'check'].filter((k) => params.has(k)); known.forEach((k) => u.searchParams.delete(k)); if (known.length) history.replaceState(null, '', u);
  const drill = params.get('practice'), back = params.get('back');
  if (drill && back && !wild) { paused = false; training.practice(drill.split(',').filter((k) => mission(k)), () => { const c = courseOf(back); if (c) { if (c.map === mapName) race.show(true, null, c); else reopen((u) => { toMap(u, c.map); u.searchParams.set('mission', c.id); }); } }); } else if (params.has('check') && !wild) { training.end(); void suitReady.then(askCheck, () => {}); } else if (id) race.openId(id); else if (params.has('lessons') && !wild) training.show(true); else if (params.has('free')) { training.end(); firstKeys(); } else if (params.has('home') || !(bench || params.has('nocard') || params.has('onboarding'))) race.home(); }
requestAnimationFrame(frame);
