// The background music: film music from a library (Scott Buckley, CC BY 4.0; list in public/music/CREDITS.md), cut into loops by scripts/music.py. Which one plays follows from where he is and what goes on (`scoreFor`, pure).
// Serious and like an action film (user, 2027-01-02): free flight is dark and wide, every mission has a tune of its own kind that presses on from the first second.
// It streams (an <audio> element each), so a phone does not hold minutes of sound in memory; two elements, so one fades into the other.
export const SCORES = ['home', 'city', 'canyon', 'ruins', 'sky', 'race', 'fight', 'chase', 'sneak', 'search', 'climax', 'end'] as const;
/** The ones for missions. */
export const URGENT: readonly string[] = ['race', 'fight', 'chase', 'sneak', 'search', 'climax'];
export type Score = (typeof SCORES)[number];
/** What decides it. kind: of the mission (race.ts); hot: the moment it all comes to (the train's nose, the last stage). */
export type Moment = { home: boolean; map: string; run: { id: string; kind?: string; hot: boolean } | null; ending: boolean; lesson: boolean };
const PLACE: Record<string, Score> = { canyon: 'canyon', ruins: 'ruins', sky: 'sky' };
export function scoreFor(m: Moment): Score {
  if (m.ending) return 'end'; if (m.home) return 'home'; const own = PLACE[m.map] ?? 'city', r = m.run; if (!r) return own;
  if (r.hot || r.id === 'skyguard') return 'climax'; if (r.kind === 'first') return own; // (the first flight is a lesson)
  if (r.kind === 'low') return 'sneak'; if (r.kind === 'comb' || r.kind === 'search' || r.kind === 'stay') return 'search'; if (r.kind === 'train' || r.kind === 'chase' || r.kind === 'rocks' || r.id === 'skydeck') return 'chase';
  if (r.kind === 'alarm' || r.kind === 'escort' || r.kind === 'rescue') return 'fight'; return 'race';
}
/** How loud: as chosen, softer in free flight than in a mission, softer under her voice line, in a pause and under the engines' full noise it is not raised. */
export const LOUD: Record<string, number> = { off: 0, low: 0.18, mid: 0.36, high: 0.6 };
export const loudness = (set: string, m: Moment, o: { paused: boolean; talks: boolean }) => (LOUD[set] ?? LOUD.mid) * (m.run || m.home || m.ending ? 1 : 0.75) * (o.paused && !m.home ? 0.5 : 1) * (o.talks ? 0.55 : 1);
const FADE = 2.4; // s
type Deck = { el: HTMLAudioElement; gain: GainNode; of: Score | null };
export class Music {
  private decks: Deck[] = []; private on = 0; private since = 0; private want: Score | null = null;
  /** In a touch or a key press: only then may a phone start an element. */
  constructor(private ctx: AudioContext, private base: string) {
    for (let i = 0; i < 2; i++) { const el = new Audio(); el.loop = true; el.preload = 'none'; const gain = ctx.createGain(); gain.gain.value = 0; try { ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination); } catch { /* silent */ } this.decks.push({ el, gain, of: null }); }
  }
  private unlocked = false;
  /** Called in every gesture until both elements have played once. */
  unlock(now: Score) { if (this.unlocked) return; this.unlocked = true; this.start(0, now); this.on = 0; this.want = now; const b = this.decks[1].el; b.src = `${this.base}${now}.mp3`; b.muted = true; b.play().then(() => { if (this.decks[1].of === null) { b.pause(); } b.muted = false; }).catch(() => { b.muted = false; }); }
  private start(i: number, s: Score) { const d = this.decks[i]; d.of = s; d.el.muted = false; d.el.src = `${this.base}${s}.mp3`; d.el.play().catch(() => { this.unlocked = false; }); }
  /** Each frame. A change waits a moment, so that a short state does not start a tune. */
  update(s: Score, vol: number, dt: number) {
    if (!this.unlocked) return; if (s !== this.want) { this.want = s; this.since = 0; } this.since += dt;
    if (this.decks[this.on].of !== this.want && this.since > 0.6) { this.on = 1 - this.on; this.start(this.on, this.want!); }
    const t = this.ctx.currentTime; this.decks.forEach((d, i) => { const v = i === this.on ? vol : 0; d.gain.gain.setTargetAtTime(v, t, v > d.gain.gain.value ? FADE / 2.5 : FADE / 4); if (i !== this.on && d.of && d.gain.gain.value < 0.004) { d.el.pause(); d.of = null; } });
    const a = this.decks[this.on]; if (vol <= 0) { if (!a.el.paused && a.gain.gain.value < 0.004) a.el.pause(); } else if (a.of && a.el.paused) a.el.play().catch(() => { /* next gesture */ });
  }
  sleep(v: boolean) { for (const d of this.decks) if (v) d.el.pause(); }
}
