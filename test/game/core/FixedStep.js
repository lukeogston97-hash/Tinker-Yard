/**
 * Runs a simulation at a fixed rate no matter how fast frames arrive.
 * The renderer uses the returned alpha to blend between the last two steps.
 */
export class FixedStep {
  /**
   * @param {number} step seconds per simulation step
   * @param {number} [maxSteps] cap per frame so a slow frame cannot spiral
   */
  constructor(step, maxSteps = 8) {
    this.step = step;
    this.maxSteps = maxSteps;
    this.accumulator = 0;
  }

  /**
   * @param {number} elapsed real seconds since the last call
   * @param {(dt: number) => void} tick called once per whole step
   * @returns {number} interpolation alpha in [0, 1)
   */
  advance(elapsed, tick) {
    this.accumulator += Math.min(Math.max(elapsed, 0), this.step * this.maxSteps);
    const epsilon = this.step * 1e-6; // float error must not eat a whole step
    let steps = 0;
    while (this.accumulator >= this.step - epsilon && steps < this.maxSteps) {
      tick(this.step);
      this.accumulator -= this.step;
      steps++;
    }
    if (steps === this.maxSteps) this.accumulator = Math.min(this.accumulator, this.step * 0.999);
    return Math.max(0, this.accumulator) / this.step;
  }

  reset() {
    this.accumulator = 0;
  }
}
