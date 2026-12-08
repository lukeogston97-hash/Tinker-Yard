// Sound. Browsers only allow audio after a tap or click, so the engine stays
// silent until unlock() is called from one (the Play button).

export class AudioEngine {
  constructor() {
    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.master = null;
    this.volume = 0.7;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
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
