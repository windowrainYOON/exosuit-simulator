// Searching the empty base in the canyon wall (cave.ts): five records lie about, in rooms that change from run to run; then the files of the control room; then out again. On foot, in the dark.
// Rules only, no page code (comb.test.ts walks it); combview.ts draws the records, race.ts runs it like the other missions of this kind.
import { DT } from '../flight/config';
import type { Suit } from '../flight';
import type { Gate } from '../missions';
import { BASE, type Paper } from '../records';
import { type Cave, inward, MOUTH, outward, PAD, ROOMS } from './cave';

/** n: records; near: m to pick one up; hold: s beside it; load: s for the files; hear: m from which its signal is heard; show: m from which it is marked. */
export const COMB = { n: 5, near: 2.6, hold: 1, load: 5, hear: 70, show: 15 };
/** Places a record may lie: room, where (u, v), how high. */
export const PLACES: { room: string; at: [number, number]; h: number }[] = [
  { room: 'plaza', at: [76.5, -3], h: 0.02 }, { room: 'plaza', at: [54.5, 9.5], h: 0.02 }, { room: 'store', at: [47.5, 46.3], h: 0.02 }, { room: 'store', at: [71, 59.3], h: 0.02 }, { room: 'store', at: [63, 53.2], h: 0.02 },
  { room: 'hall', at: [105, 17.4], h: 0.02 }, { room: 'hall', at: [105, 8.6], h: 0.02 }, { room: 'mess', at: [107.6, -26], h: 0.02 }, { room: 'mess', at: [94.4, -34.8], h: 0.02 }, { room: 'shop', at: [108.6, 41], h: 0.02 }, { room: 'shop', at: [115.6, 48], h: 0.02 },
  { room: 'power', at: [30.6, 39.2], h: 0.02 }, { room: 'beds', at: [43, -40.4], h: 0.02 }, { room: 'beds', at: [79, -40.4], h: 0.02 }, { room: 'beds', at: [82, -27.6], h: 0.02 }, { room: 'beds', at: [52, -27.6], h: 0.02 },
];
/** In front of the one screen of the control room that still runs. */
export const DESK: [number, number] = [32.9, -12.4];
const nameOf = (id: string) => ROOMS.find((r) => r.id === id)!.name, say = BASE;
const point = (at: [number, number], h: number, text: string, r: number): Gate => { const [x, z] = outward(...at); return { kind: 'spot', x, y: MOUTH.y + h, z, r, yaw: 0, live: true, text }; };
export const combGates = (): Gate[] => [...Array.from({ length: COMB.n }, () => point([8, 0], 0.5, '기록을 찾으세요', 0.7)), point(DESK, 1.1, '관제실에서 파일을 내려받으세요', 1.1), { ...point([PAD.u - 2, 0], 1.2, '기지를 나가 착륙장에 서세요', 3) }];

let last: number[] = [];
/** One place in each of five different rooms; not the very same five again. */
export function scatter(rnd: () => number, n = COMB.n): number[] {
  const rooms = [...new Set(PLACES.map((p) => p.room))]; let out: number[] = [];
  for (let k = 0; k < 20; k++) { const r = rooms.map((id) => [rnd(), id] as const).sort((a, b) => a[0] - b[0]).slice(0, n).map((q) => q[1]); out = r.map((id) => { const l = PLACES.map((p, i) => [p.room, i] as const).filter((q) => q[0] === id); return l[Math.min(l.length - 1, Math.floor(rnd() * l.length))][1]; }); if (out.filter((i) => last.includes(i)).length < 3) break; }
  last = out; return out;
}

export class Comb {
  failed = false; why = ''; extra = 0; note = ''; /** The records that are still there. */ left: { at: [number, number]; h: number; room: string }[]; /** 0..1: how far this one is done. */ hold = 0; loading = false; private gate = 0; private near: { at: [number, number]; h: number; room: string } | null = null; private d = 1e9; private seen = false; private words: Paper[]; /** The papers he took, the last one last; the room he took it in. */ papers: Paper[] = []; took = '';
  constructor(private suit: Suit, private way: Gate[], rnd: () => number, private cave: Cave | null) { this.left = scatter(rnd).map((i) => ({ ...PLACES[i] })); this.words = say.map((w) => [rnd(), w] as const).sort((a, b) => a[0] - b[0]).map((w) => w[1]); this.look(); }
  /** The room he is in. */ get room() { return this.suit.indoors ? this.cave?.where(...this.here)?.id ?? '' : ''; }
  get here() { return inward(this.suit.pos.x, this.suit.pos.z); }
  private look() { const [u, v] = this.here; this.d = 1e9; this.near = null; for (const q of this.left) { const d = Math.hypot(q.at[0] - u, q.at[1] - v); if (d < this.d) this.d = d, this.near = q; } this.seen = !!this.near && this.suit.indoors && this.d < COMB.show && (this.d < COMB.near || (this.cave?.sees([u, v], this.near.at) ?? true)); /* in reach it counts, whatever hangs at the height of his eyes */ }
  /** A mark hangs in the picture: over a record in sight, over the desk, over the landing ground. */
  get shown() { return this.gate >= COMB.n || this.seen; }
  /** 0..1: how strong the nearest record is heard. */
  get signal() { return this.gate < COMB.n && this.suit.indoors ? Math.max(0.02, 1 - this.d / COMB.hear) ** 1.5 : 0; }
  hit(_i: number) {}
  step(gate: number): 'ring' | null {
    this.gate = gate; const s = this.suit, calm = Math.hypot(s.vel.x, s.vel.z) < 2.2, [u, v] = this.here;
    if (gate < COMB.n) {
      this.look(); const q = this.near!, [x, z] = outward(...q.at); Object.assign(this.way[gate], { x, z, y: MOUTH.y + q.h + 0.55 });
      this.hold = Math.min(1, Math.max(0, this.hold + (this.seen && this.d < COMB.near && calm ? DT : -DT) / COMB.hold)); if (this.hold < 1) return null;
      this.hold = 0; this.left.splice(this.left.indexOf(q), 1); { const w = this.words[gate % this.words.length]; this.papers.push(w); this.took = q.room; this.note = `${w.name} 발견`; } return 'ring';
    }
    if (gate === COMB.n) { this.loading = s.indoors && Math.hypot(u - DESK[0], v - DESK[1]) < 2.4 && calm; this.hold = Math.min(1, Math.max(0, this.hold + (this.loading ? DT : -DT * 0.3) / COMB.load)); if (this.hold < 1) return null; this.hold = 0; this.loading = false; this.note = '파일을 모두 받았습니다'; return 'ring'; }
    if (!s.indoors && Math.hypot(u - PAD.u, v) < 7 && s.onGround) { this.note = '수색 완료'; return 'ring'; } return null;
  }
  get hint() {
    const s = this.suit, [u, v] = this.here, room = this.cave?.where(u, v); if (!s.indoors) return this.gate > COMB.n ? '착륙장에 서세요' : Math.hypot(u, v) > 60 ? '동굴 입구로 돌아가세요' : '동굴 안으로 걸어 들어가세요';
    if (this.gate > COMB.n) return '기지를 나가 착륙장에 서세요'; if (this.gate === COMB.n) return this.hold > 0 ? `내려받는 중 ${Math.round(this.hold * 100)}%` : `관제실로 가세요 · ${Math.round(Math.hypot(u - DESK[0], v - DESK[1]))} m`;
    if (this.hold > 0) return `살펴보는 중 ${Math.round(this.hold * 100)}%`; const q = this.near!; return `${room?.id === q.room ? '이 방 안에 있습니다' : `가장 가까운 기록: ${nameOf(q.room)}`} · ${'▮'.repeat(Math.ceil(this.signal * 6))}${'▯'.repeat(6 - Math.ceil(this.signal * 6))}`;
  }
  get status() { const r = this.cave?.where(...this.here); return `${this.gate < COMB.n ? `기록 ${this.gate}/${COMB.n}` : this.gate === COMB.n ? '파일 받기' : '탈출'}${this.suit.indoors && r ? ` · ${r.name}` : ''}`; }
  get result() { return ''; }
}
