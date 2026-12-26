// Preview of every effect: `npm run dev`, then open effect/demo.html. ?low = phone quality. Drag to turn.
import * as THREE from 'three';
import { Effects, THRUST, vapourStrength } from './index';

const low = location.search.includes('low') || matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ antialias: !low, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 6000), sky = [0x9fb4c8, 0x141b26];
let dark = false;
const light = new THREE.HemisphereLight(0xffffff, 0x777066, 2.4), ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8d8a80 }));
const wall = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 0.6), new THREE.MeshStandardMaterial({ color: 0x666b74 })); wall.position.set(0, 1.5, -12);
const grid = new THREE.GridHelper(120, 60, 0x55606c, 0x6c7680); grid.position.y = 0.02;
scene.add(light, ground, grid, wall);
const paint = () => { scene.background = new THREE.Color(sky[+dark]); scene.fog = new THREE.Fog(sky[+dark], 200, 1800); light.intensity = dark ? 0.5 : 2.4; }; paint();

const fx = new Effects(scene, { quality: low ? 'low' : 'high', trails: 2 });
const palm = fx.beam({ radius: 0.035 }), chest = fx.beam({ radius: 0.075 });
palm.aim(new THREE.Vector3(0.8, 1.5, 0), new THREE.Vector3(0.4, 1.7, -11.7), true, new THREE.Vector3(0, 0, 1));
chest.aim(new THREE.Vector3(0, 1.35, 0), new THREE.Vector3(-0.3, 1.5, -11.7), true, new THREE.Vector3(0, 0, 1));
const jet = new THREE.Group(); jet.position.set(-1.6, 1.4, 0); scene.add(jet);
const nozzle = fx.nozzle(jet, { radius: 0.075 }); nozzle.floorY = 0;
const levels = ['off', 'idle', 'hover', 'climb', 'boost'] as const; let level = 0, fly = -1, paused = false, charge: { b: typeof palm; t: number } | null = null;
const at = new THREE.Vector3(), p = new THREE.Vector3();
const actions: Record<string, () => void> = {
  '손바닥 빔': () => (charge = { b: palm, t: 0 }), '가슴 빔': () => (charge = { b: chest, t: 0 }),
  '추력': () => { level = (level + 1) % levels.length; nozzle.set(THRUST[levels[level]] * 0.075); },
  '비행운': () => (fly = 0), '약한 착지': () => fx.landing(at.set(0, 0, 0), 2.5), '강한 착지': () => fx.landing(at.set(0, 0, 0), 15),
  '폭발': () => fx.explode(at.set(4, 5, -26), { size: 4, floorY: 0 }), '배경': () => { dark = !dark; paint(); }, '멈춤': () => (paused = !paused),
};
for (const [n, f] of Object.entries(actions)) { const b = document.createElement('button'); b.textContent = n; b.onclick = f; document.getElementById('bar')!.append(b); }
let yaw = 0.35, pitch = 0.16; renderer.domElement.onpointermove = (e) => { if (e.buttons) { yaw -= e.movementX * 0.006; pitch = Math.max(0.02, Math.min(1.2, pitch + e.movementY * 0.005)); } };
const size = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }; onresize = size; size();
let last = performance.now(), frames = 0, since = last;
renderer.setAnimationLoop((now) => {
  const dt = paused ? 0 : Math.min((now - last) / 1000, 0.1); last = now;
  if (charge) { charge.t += dt; charge.b.charge(charge.t / 0.7); if (charge.t > 0.8) { charge.b.fire(0.9); charge = null; } }
  if (fly >= 0) { fly += dt; const s = fly < 3 ? vapourStrength(90, 1 + 5 * Math.min(1, fly)) : 0; for (const i of [0, 1]) { const a = fly * 1.1; fx.trails.set(i, p.set(Math.sin(a) * 80 - 60, 9 + i * 1.4, 20 - Math.cos(a) * 80), s); } if (fly > 5) fly = -1; }
  const d = innerWidth < 600 ? 13 : 7.5; camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, 1.2 + Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d); camera.lookAt(0, 1.2, -1.5);
  fx.update(dt, camera); renderer.render(scene, camera);
  frames++; if (now - since > 500) { document.getElementById('stat')!.textContent = `${Math.round(frames * 1000 / (now - since))} fps · 호출 ${renderer.info.render.calls} · ${low ? '낮은 화질' : '높은 화질'}`; frames = 0; since = now; }
});
