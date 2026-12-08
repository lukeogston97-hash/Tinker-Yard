// Sound, all synthesised (no files to download): the motor of the buggy you
// drive, its tyres on whatever is underneath, and knocks when things hit.
// Browsers only allow audio after a tap or click, so the engine stays silent
// until unlock() is called from one (the Play button).
import { SURFACES } from '../config/surfaces.js';

/**
 * @typedef {import('../config/surfaces.js').SurfaceSound} SurfaceSound
 * @typedef {import('../sim/PhysicsWorld.js').Impact} Impact
 * @typedef {{ x: number, y: number, z: number }} Point
 * @typedef {{ type: BiquadFilterType, freq: number, q: number, decay: number, gain: number }} NoiseLayer
 * @typedef {{ from: number, to: number, decay: number, gain: number }} ThumpLayer
 * @typedef {{ partials: number[], decay: number, gain: number }} RingLayer
 * @typedef {{ noise: NoiseLayer, thump?: ThumpLayer, ring?: RingLayer }} KnockSound
 */

/** What a knock on each kind of surface sounds like. */
const KNOCKS = /** @type {Record<SurfaceSound, KnockSound>} */ ({
  soft: { noise: { type: 'lowpass', freq: 650, q: 0.7, decay: 0.09, gain: 0.55 }, thump: { from: 110, to: 52, decay: 0.12, gain: 0.85 } },
  hard: { noise: { type: 'lowpass', freq: 3400, q: 0.8, decay: 0.06, gain: 0.65 }, thump: { from: 150, to: 70, decay: 0.08, gain: 0.55 } },
  wood: { noise: { type: 'bandpass', freq: 950, q: 1.6, decay: 0.07, gain: 0.8 }, thump: { from: 250, to: 165, decay: 0.07, gain: 0.5 } },
  metal: { noise: { type: 'highpass', freq: 1900, q: 0.7, decay: 0.05, gain: 0.45 }, ring: { partials: [410, 1090, 2210, 3530], decay: 0.65, gain: 0.2 }, thump: { from: 120, to: 85, decay: 0.06, gain: 0.35 } },
  plastic: { noise: { type: 'bandpass', freq: 2300, q: 1.3, decay: 0.045, gain: 0.7 }, thump: { from: 330, to: 210, decay: 0.035, gain: 0.3 } },
  rubber: { noise: { type: 'lowpass', freq: 900, q: 0.7, decay: 0.05, gain: 0.3 }, thump: { from: 185, to: 92, decay: 0.09, gain: 0.7 } },
});

/** Tyre noise on each surface: band of noise, how loud at speed. */
const ROLLING = /** @type {Record<string, { freq: number, q: number, gain: number }>} */ ({
  grass: { freq: 1500, q: 0.5, gain: 0.16 },
  dirt: { freq: 820, q: 0.75, gain: 0.42 },
  sand: { freq: 1200, q: 0.55, gain: 0.3 },
  concrete: { freq: 2600, q: 0.5, gain: 0.22 },
  timber: { freq: 1150, q: 0.9, gain: 0.3 },
  steel: { freq: 1800, q: 1.2, gain: 0.26 },
  rubber: { freq: 700, q: 0.6, gain: 0.12 },
  plastic: { freq: 2000, q: 0.9, gain: 0.2 },
});

/** At most this many knocks ringing at once; quieter ones are dropped. */
const MAX_KNOCKS = 10;

export class AudioEngine {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.master = null;
    /** @type {AudioBuffer | null} two seconds of white noise, shared by every sound */
    this.noise = null;
    this.volume = 0.7;
    /** @type {number[]} end times of knocks still sounding */
    this.knocking = [];
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const ctx = new AudioContext();
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      // a gentle limiter so a big pile-up never clips
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 8;
      limiter.ratio.value = 6;
      this.master.connect(limiter);
      limiter.connect(ctx.destination);
      const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = noise;
      this.ctx = ctx;
    } catch {
      this.ctx = null; // no audio on this device; the game runs silently
    }
  }

  /** Quiet while the game is in the background. @param {boolean} paused */
  setPaused(paused) {
    if (!this.ctx) return;
    (paused ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  /** @param {number} v 0..1 */
  setVolume(v) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
  }

  /** A synthesised brushless motor whine for the buggy you drive. */
  createMotor() {
    return new MotorSound(this);
  }

  /** Tyre noise for the buggy you drive. */
  createTyres() {
    return new TyreSound(this);
  }

  /**
   * Plays a knock where it happened, quieter and panned with distance from the listener.
   * @param {Impact} impact
   * @param {Point} ear where the listener is
   * @param {Point} right the listener's right-hand direction (unit)
   */
  knock(impact, ear, right) {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise || ctx.state !== 'running') return;
    const dx = impact.x - ear.x, dy = impact.y - ear.y, dz = impact.z - ear.z;
    const distance = Math.hypot(dx, dy, dz);
    const strength = Math.min(1, Math.log2(1 + impact.impulse) / 4);
    const level = strength * strength / (1 + (distance / 3) ** 1.5);
    if (level < 0.004) return;
    const now = ctx.currentTime;
    this.knocking = this.knocking.filter((end) => end > now);
    if (this.knocking.length >= MAX_KNOCKS && level < 0.2) return;

    const out = ctx.createGain();
    out.gain.value = level;
    const pan = ctx.createStereoPanner();
    pan.pan.value = distance > 0.01 ? Math.max(-1, Math.min(1, ((dx * right.x + dy * right.y + dz * right.z) / distance) * 0.8)) : 0;
    out.connect(pan);
    pan.connect(master);

    // both things sound: a buggy into a fence is a plastic crack and a steel ring
    const a = SURFACES[impact.surfaceA]?.sound ?? 'soft';
    const b = SURFACES[impact.surfaceB]?.sound ?? 'soft';
    const pitch = 0.92 + Math.random() * 0.16;
    let end = this.#layer(KNOCKS[a], out, now, pitch, strength, a === b ? 1 : 0.75);
    if (b !== a) end = Math.max(end, this.#layer(KNOCKS[b], out, now, pitch, strength, 0.75));
    this.knocking.push(end);
    setTimeout(() => { pan.disconnect(); out.disconnect(); }, (end - now) * 1000 + 100);
  }

  /**
   * @param {KnockSound} sound @param {AudioNode} out @param {number} t0 @param {number} pitch
   * @param {number} strength 0..1, harder knocks ring longer and brighter @param {number} share
   * @returns {number} when it has died away
   */
  #layer(sound, out, t0, pitch, strength, share) {
    const ctx = /** @type {AudioContext} */ (this.ctx);
    let end = t0;
    const n = sound.noise;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = n.type;
    filter.frequency.value = n.freq * pitch * (0.8 + strength * 0.4);
    filter.Q.value = n.q;
    const decay = n.decay * (0.7 + strength * 0.6);
    end = Math.max(end, this.#envelope(src, filter, out, t0, decay, n.gain * share));
    if (sound.thump) {
      const th = sound.thump;
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(th.from * pitch, t0);
      osc.frequency.exponentialRampToValueAtTime(th.to * pitch, t0 + th.decay);
      end = Math.max(end, this.#envelope(osc, null, out, t0, th.decay * (0.8 + strength * 0.5), th.gain * share));
    }
    if (sound.ring) {
      const r = sound.ring;
      r.partials.forEach((f, i) => {
        const osc = ctx.createOscillator();
        osc.frequency.value = f * pitch;
        end = Math.max(end, this.#envelope(osc, null, out, t0, r.decay * (0.5 + strength * 0.6) / (1 + i * 0.35), (r.gain * share) / (1 + i * 0.6)));
      });
    }
    return end;
  }

  /**
   * Plays a source through an optional filter with a sharp attack and exponential decay.
   * @param {AudioScheduledSourceNode} source @param {BiquadFilterNode | null} filter @param {AudioNode} out
   * @param {number} t0 @param {number} decay seconds to fall to about a twentieth @param {number} peak
   */
  #envelope(source, filter, out, t0, decay, peak) {
    const ctx = /** @type {AudioContext} */ (this.ctx);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + 0.003);
    gain.gain.setTargetAtTime(0.0001, t0 + 0.003, decay / 3);
    if (filter) {
      source.connect(filter);
      filter.connect(gain);
    } else {
      source.connect(gain);
    }
    gain.connect(out);
    const stop = t0 + 0.003 + decay * 1.6;
    if (source instanceof AudioBufferSourceNode) source.start(t0, Math.random() * 1.5);
    else source.start(t0);
    source.stop(stop);
    source.onended = () => { source.disconnect(); filter?.disconnect(); gain.disconnect(); };
    return stop;
  }
}

class MotorSound {
  /** @param {AudioEngine} engine */
  constructor(engine) {
    this.engine = engine;
    /** @type {{ a: OscillatorNode, b: OscillatorNode, filter: BiquadFilterNode, gain: GainNode } | null} */
    this.nodes = null;
  }

  #ensure() {
    const { ctx, master } = this.engine;
    if (this.nodes || !ctx || !master) return this.nodes;
    const a = ctx.createOscillator(), b = ctx.createOscillator();
    a.type = 'sawtooth';
    b.type = 'square';
    b.detune.value = 7;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    a.connect(filter);
    b.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    a.start();
    b.start();
    this.nodes = { a, b, filter, gain };
    return this.nodes;
  }

  /**
   * @param {number} speedRatio 0..1 of top speed
   * @param {number} throttle -1..1
   */
  update(speedRatio, throttle) {
    const n = this.#ensure();
    const ctx = this.engine.ctx;
    if (!n || !ctx) return;
    const now = ctx.currentTime;
    const load = Math.abs(throttle);
    const freq = 60 + speedRatio * 640 + load * 50;
    n.a.frequency.setTargetAtTime(freq, now, 0.04);
    n.b.frequency.setTargetAtTime(freq * 0.5, now, 0.04);
    n.filter.frequency.setTargetAtTime(500 + speedRatio * 2600 + load * 400, now, 0.05);
    n.gain.gain.setTargetAtTime(0.012 + load * 0.045 + speedRatio * 0.035, now, 0.06);
  }

  silence() {
    const ctx = this.engine.ctx;
    if (this.nodes && ctx) this.nodes.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  }
}

/** Rolling rumble plus a scrub when sliding, tuned to the surface under the tyres. */
class TyreSound {
  /** @param {AudioEngine} engine */
  constructor(engine) {
    this.engine = engine;
    /** @type {{ roll: BiquadFilterNode, rollGain: GainNode, scrub: BiquadFilterNode, scrubGain: GainNode } | null} */
    this.nodes = null;
  }

  #ensure() {
    const { ctx, master, noise } = this.engine;
    if (this.nodes || !ctx || !master || !noise) return this.nodes;
    const voice = (/** @type {BiquadFilterType} */ type) => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start(0, Math.random() * 1.5);
      return { filter, gain };
    };
    const roll = voice('bandpass'), scrub = voice('highpass');
    scrub.filter.frequency.value = 1400;
    this.nodes = { roll: roll.filter, rollGain: roll.gain, scrub: scrub.filter, scrubGain: scrub.gain };
    return this.nodes;
  }

  /**
   * @param {{ speed: number, slide: number, surface: string, grounded: number }} state
   *   speed and slide in m/s, grounded 0..1 share of wheels touching
   */
  update(state) {
    const n = this.#ensure();
    const ctx = this.engine.ctx;
    if (!n || !ctx) return;
    const now = ctx.currentTime;
    const tone = ROLLING[state.surface] ?? ROLLING.grass;
    const pace = Math.min(1, Math.abs(state.speed) / 9);
    const slide = Math.min(1, Math.max(0, Math.abs(state.slide) - 0.5) / 3);
    n.roll.frequency.setTargetAtTime(tone.freq * (0.7 + pace * 0.6), now, 0.08);
    n.roll.Q.value = tone.q;
    n.rollGain.gain.setTargetAtTime(tone.gain * state.grounded * (pace * 0.8 + slide * 0.5) * 0.5, now, 0.06);
    n.scrubGain.gain.setTargetAtTime(tone.gain * state.grounded * slide * 0.35, now, 0.05);
  }

  silence() {
    const ctx = this.engine.ctx;
    if (!this.nodes || !ctx) return;
    this.nodes.rollGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    this.nodes.scrubGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
  }
}
