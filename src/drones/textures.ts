// Surface detail for all drones: one small texture array drawn at start (no files). Red = brightness (or decal ink),
// green / blue = surface slope, alpha = roughness change around 0.5.
import * as THREE from 'three';
const LAYERS = 8;
export function droneTexture(N = 512): THREE.DataArrayTexture {
  let seed = 9; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true })!; g.scale(N / 512, N / 512); return g; };
  const data = new Uint8Array(N * N * 4 * LAYERS);
  // shade: brightness picture; height: grey relief (128 = level) turned into slopes
  const put = (layer: number, shade: (g: CanvasRenderingContext2D) => void, height: ((g: CanvasRenderingContext2D) => void) | null, k = 2, rough = 0.35) => {
    const a = make(), b = make(); a.fillStyle = '#fff'; a.fillRect(0, 0, 512, 512); shade(a); b.fillStyle = '#808080'; b.fillRect(0, 0, 512, 512); height?.(b);
    const s = a.getImageData(0, 0, N, N).data, h = b.getImageData(0, 0, N, N).data, H = (x: number, y: number) => h[(((y + N) % N) * N + ((x + N) % N)) * 4];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = (y * N + x) * 4, o = layer * N * N * 4 + ((N - 1 - y) * N + x) * 4; // first row = bottom
      data[o] = s[i]; data[o + 1] = Math.max(0, Math.min(255, 128 + (H(x - 1, y) - H(x + 1, y)) * k)); data[o + 2] = Math.max(0, Math.min(255, 128 + (H(x, y + 1) - H(x, y - 1)) * k)); data[o + 3] = Math.max(0, Math.min(255, 128 + (128 - s[i] * 0.5 - 0) * rough));
    }
  };
  const line = (g: CanvasRenderingContext2D, c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const grime = (g: CanvasRenderingContext2D, n: number, a: number) => { for (let i = 0; i < n; i++) { const x = r() * 512, y = r() * 512, q = 30 + r() * 110, e = g.createRadialGradient(x, y, 0, x, y, q); e.addColorStop(0, `rgba(70,64,56,${a * r()})`); e.addColorStop(1, 'rgba(70,64,56,0)'); g.fillStyle = e; for (const dx of [0, -512, 512]) for (const dy of [0, -512, 512]) { g.save(); g.translate(dx, dy); g.fillRect(x - q, y - q, q * 2, q * 2); g.restore(); } } };
  // Painted panels: a few uneven plates, fasteners along the joints, two small hatches.
  const seams: number[][] = [[0, 0, 512, 0], [0, 196, 512, 196], [0, 356, 512, 356], [0, 0, 0, 196], [300, 0, 300, 196], [150, 196, 150, 356], [420, 196, 420, 356], [230, 356, 230, 512], [512, 356, 512, 512]];
  const hatch = [[40, 50, 90, 60], [330, 235, 60, 80], [290, 410, 130, 50]];
  put(0, (g) => {
    grime(g, 16, 0.22);
    for (const s of seams) { line(g, 'rgba(20,18,16,.62)', 4, ...s); }
    for (const [x, y, w, h] of hatch) { g.strokeStyle = 'rgba(20,18,16,.5)'; g.lineWidth = 2.6; g.strokeRect(x, y, w, h); }
    g.fillStyle = 'rgba(30,28,26,.5)'; for (const [a, b, c, d] of seams) { const L = Math.hypot(c - a, d - b), n = Math.round(L / 32); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, ox = b === d ? 0 : 9, oy = b === d ? 9 : 0; g.beginPath(); g.arc(a + (c - a) * t + ox, b + (d - b) * t + oy, 1.9, 0, 7); g.fill(); } }
    for (let i = 0; i < 26; i++) { const x = r() * 512, y = r() * 512; line(g, `rgba(255,255,255,${0.3 * r()})`, 1, x, y, x + r() * 40 - 20, y + r() * 14 - 7); }
  }, (g) => { for (const s of seams) line(g, '#3a3a3a', 4.5, ...s); for (const [x, y, w, h] of hatch) { g.fillStyle = '#8c8c8c'; g.fillRect(x, y, w, h); g.strokeStyle = '#444'; g.lineWidth = 3; g.strokeRect(x, y, w, h); } }, 1.6);
  // Bare structure: brushed, scuffed.
  put(1, (g) => { for (let i = 0; i < 900; i++) { const y = r() * 512, x = r() * 512, w = 40 + r() * 220; g.fillStyle = `rgba(${r() < 0.5 ? '20,20,22' : '255,255,255'},${0.05 + r() * 0.07})`; g.fillRect(x, y, w, 1); g.fillRect(x - 512, y, w, 1); } grime(g, 10, 0.35); }, null);
  // Warning stripes: the light bands keep the style's colour, the dark ones go nearly black.
  put(2, (g) => { g.fillStyle = '#1d1c1b'; for (let i = -2; i < 4; i++) { const x = i * 256; g.beginPath(); g.moveTo(x, 512); g.lineTo(x + 128, 512); g.lineTo(x + 640, 0); g.lineTo(x + 512, 0); g.fill(); } grime(g, 10, 0.3); }, null);
  // Louvres.
  put(3, (g) => { for (let y = 0; y < 512; y += 64) { const e = g.createLinearGradient(0, y, 0, y + 64); e.addColorStop(0, '#101112'); e.addColorStop(0.45, '#2a2c2e'); e.addColorStop(0.55, '#b8b8b8'); e.addColorStop(1, '#f0f0f0'); g.fillStyle = e; g.fillRect(0, y, 512, 64); } }, (g) => { for (let y = 0; y < 512; y += 64) { const e = g.createLinearGradient(0, y, 0, y + 64); e.addColorStop(0, '#404040'); e.addColorStop(1, '#c0c0c0'); g.fillStyle = e; g.fillRect(0, y, 512, 64); } }, 1.5);
  // Corrugated sheet (4 ribs per tile).
  put(4, (g) => { for (let x = 0; x < 512; x += 128) { const e = g.createLinearGradient(x, 0, x + 128, 0); [[0, '#fff'], [0.4, '#fff'], [0.5, '#8d8d8d'], [0.55, '#a8a8a8'], [0.88, '#b4b4b4'], [0.95, '#e8e8e8'], [1, '#fff']].forEach(([t, c]) => e.addColorStop(+t, `${c}`)); g.fillStyle = e; g.fillRect(x, 0, 128, 512); } grime(g, 14, 0.3); }, (g) => { for (let x = 0; x < 512; x += 128) { const e = g.createLinearGradient(x, 0, x + 128, 0); [[0, '#b0b0b0'], [0.4, '#b0b0b0'], [0.54, '#505050'], [0.86, '#505050'], [1, '#b0b0b0']].forEach(([t, c]) => e.addColorStop(+t, `${c}`)); g.fillStyle = e; g.fillRect(x, 0, 128, 512); } }, 3);
  // Stickers, 4 x 4 cells: ink on nothing.
  put(5, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const T = (s: string, cx: number, cy: number, w: number, px: number) => { g.font = `900 ${px}px Arial, Helvetica, sans-serif`; g.fillText(s, cx, cy, w); };
    T('07', 64, 70, 116, 112); T('24', 192, 70, 116, 112); T('AIR FREIGHT', 384, 66, 240, 46);
    T('HL-06', 128, 194, 236, 92); T('LIVE', 320, 194, 116, 60); g.lineWidth = 6; g.strokeRect(264, 158, 112, 72); T('PARCEL', 448, 192, 120, 34); g.fillRect(392, 216, 112, 6);
    T('RING TAXI', 128, 320, 240, 46); T('CAUTION ROTOR', 320, 306, 120, 18); T('KEEP CLEAR', 320, 332, 120, 20); T('MAX 2.4 t', 448, 320, 116, 26);
    g.beginPath(); g.moveTo(20, 480); g.lineTo(64, 404); g.lineTo(108, 480); g.fill(); g.fillRect(148, 408, 88, 70); g.clearRect(0, 0, 0, 0); g.fillStyle = '#000'; for (let i = 0; i < 40; i++) g.fillRect(156 + Math.floor(r() * 8) * 9, 416 + Math.floor(r() * 6) * 9, 8, 8);
    g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(268 + i * 38, 400); g.lineTo(292 + i * 38, 400); g.lineTo(312 + i * 38, 448); g.lineTo(292 + i * 38, 496); g.lineTo(268 + i * 38, 496); g.lineTo(288 + i * 38, 448); g.fill(); } T('24H', 448, 448, 110, 56);
  }, null);
  put(6, (g) => { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 512, 512); grime(g, 6, 0.2); }, null);
  put(7, (g) => grime(g, 16, 0.24), null);
  const t = new THREE.DataArrayTexture(data, N, N, LAYERS);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
