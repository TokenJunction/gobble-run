// The frame budget. The run targets 12 ms a frame, not 16.67: the spare half-frame is what keeps a
// throttled phone above 60 fps. When the average slips past 15.5 ms the governor steps the pixel
// ratio down instead of letting the frame rate fall.

const DPR_CAP = 1.5;
const MIN_RATIO = 0.45;
const TARGET_MS = 12;
const SLIP_MS = 15.5;

// Fractions of the device ceiling, not absolute ratios: a 1x display has no headroom to give back
// otherwise, and a dying GPU still needs somewhere to step down to.
const SCALE_STEPS = [1, 0.85, 0.7, 0.55, 0.45];

export function createPerfGovernor(renderer) {
  const device = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const ceiling = Math.min(device, DPR_CAP);
  let step = 0;
  let frames = 0;
  let accum = 0;
  let averageMs = TARGET_MS;
  let lastDropAt = -1e9;
  let elapsed = 0;

  function ratio() {
    return Math.max(MIN_RATIO, Math.min(DPR_CAP, ceiling * SCALE_STEPS[step]));
  }

  renderer.setPixelRatio(ratio());

  /**
   * Feeds one frame's duration in. Resolution drops once the average is over budget for a stretch,
   * and is allowed back up only after a long stretch comfortably under it, so it never oscillates.
   */
  function update(delta) {
    const ms = delta * 1000;
    frames += 1;
    accum += ms;
    elapsed += delta;

    if (frames < 30) return;
    averageMs = accum / frames;
    frames = 0;
    accum = 0;

    if (averageMs > SLIP_MS && step < SCALE_STEPS.length - 1 && elapsed - lastDropAt > 2) {
      step += 1;
      lastDropAt = elapsed;
      renderer.setPixelRatio(ratio());
      return;
    }
    if (averageMs < TARGET_MS * 0.8 && step > 0 && elapsed - lastDropAt > 8) {
      step -= 1;
      lastDropAt = elapsed;
      renderer.setPixelRatio(ratio());
    }
  }

  return {
    update,
    ratio,
    ceiling,
    get step() {
      return step;
    },
    /**
     * How often the shadow map is allowed to redraw: every frame at full quality, every second or
     * third once the governor has stepped down, which is most of the cost at the bottom tiers.
     */
    get shadowEvery() {
      if (step >= 4) return 3;
      if (step >= 2) return 2;
      return 1;
    },
    get averageMs() {
      return averageMs;
    },
    get framesPerSecond() {
      return averageMs > 0 ? Math.round(1000 / averageMs) : 0;
    },
  };
}
