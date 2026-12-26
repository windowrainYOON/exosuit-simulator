// Synthesized thrust sound: noise and a low saw as before, plus the weight: it spools up and down behind the thrust, a
// body rumble sits under the noise, and an onset lands with a low thump. Works on a live or an offline context.
import { FEEL } from './feel';

export class ThrustAudio {
  private gain: GainNode; private filter: BiquadFilterNode; private osc: OscillatorNode;
  private sub: OscillatorNode; private subGain: GainNode; private low: GainNode; private out: DynamicsCompressorNode;
  private spool = 0; private last = -1;
  constructor(readonly ctx: BaseAudioContext) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    this.filter = ctx.createBiquadFilter(); this.filter.type = 'bandpass'; this.filter.Q.value = 0.7;
    this.osc = ctx.createOscillator(); this.osc.type = 'sawtooth';
    const oscGain = ctx.createGain(); oscGain.gain.value = 0.15;
    this.gain = ctx.createGain(); this.gain.gain.value = 0;
    this.out = ctx.createDynamicsCompressor(); // only the thump on a full boost reaches it: no clipping
    this.out.threshold.value = -8; this.out.ratio.value = 12; this.out.attack.value = 0.002; this.out.release.value = 0.15;
    noise.connect(this.filter).connect(this.gain); this.osc.connect(oscGain).connect(this.gain); this.gain.connect(this.out);
    // Body rumble: a sine and the noise's bottom end.
    this.sub = ctx.createOscillator(); this.sub.type = 'triangle';
    this.subGain = ctx.createGain(); this.subGain.gain.value = 0;
    this.low = ctx.createGain(); this.low.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 140;
    this.sub.connect(this.subGain).connect(this.out); noise.connect(lp).connect(this.low).connect(this.out);
    this.out.connect(ctx.destination);
    noise.start(); this.osc.start(); this.sub.start();
  }
  /** Each frame. ratio = thrust in g; at = context time (offline rendering passes its own). */
  update(ratio: number, speed: number, paused: boolean, at = this.ctx.currentTime) {
    const dt = this.last < 0 ? 0 : Math.min(Math.max(at - this.last, 0), 0.1); this.last = at;
    const on = FEEL.on, k = FEEL.strength;
    if (on) this.spool += (ratio - this.spool) * (1 - Math.exp(-dt / (ratio > this.spool ? 0.2 : 0.38))); else this.spool = ratio;
    const s = on ? this.spool : ratio, load = Math.min(s / 2, 1), heavy = on ? Math.min(Math.max(s - 0.8, 0) / 3, 1) * k : 0;
    // Pushing raises the pitch a touch before it settles; letting go lets it sag.
    const bend = on ? Math.min(Math.max((ratio - s) * 0.05, -0.12), 0.06) * k : 0;
    this.gain.gain.setTargetAtTime(paused ? 0 : 0.05 + 0.25 * load, at, 0.05);
    this.filter.frequency.setTargetAtTime((300 + 1500 * load + speed * 10) * (1 + bend), at, 0.05);
    this.osc.frequency.setTargetAtTime((40 + 30 * s) * (1 + bend), at, 0.05);
    this.sub.frequency.setTargetAtTime((44 + 9 * Math.min(s, 4)) * (1 + bend), at, 0.08);
    this.subGain.gain.setTargetAtTime(paused ? 0 : 0.16 * heavy, at, 0.08);
    this.low.gain.setTargetAtTime(paused ? 0 : 0.7 * heavy, at, 0.08);
  }
  /** Low thump of an onset, k 0..1. */
  thump(k: number, at = this.ctx.currentTime) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.frequency.setValueAtTime(105, at); o.frequency.exponentialRampToValueAtTime(38, at + 0.22);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(Math.max(0.42 * Math.min(k, 1.3), 0.001), at + 0.018); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.38);
    o.connect(g).connect(this.out); o.start(at); o.stop(at + 0.4);
    o.onended = () => { o.disconnect(); g.disconnect(); };
  }
}
