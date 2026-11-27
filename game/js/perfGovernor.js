// The frame budget. The run targets 12 ms a frame, not 16.67: the spare half-frame is what keeps a
// throttled phone above 60 fps. When the average slips past 15.5 ms the governor steps the pixel
// ratio down instead of letting the frame rate fall.

const DPR_CAP = 1.5;
const TARGET_MS = 12;
const SLIP_MS = 15.5;
const STEPS = [1.5, 1.25, 1.05, 0.85, 0.7];

export function createPerfGovernor(renderer) {
  const device = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const ceiling = Math.min(device, DPR_CAP);
  let step = 0;
  let frames = 0;
  let accum = 0;
  let averageMs = TARGET_MS;
  let lastDropAt = -1e9;
  let elapsed = 0;

  renderer.setPixelRatio(Math.min(ceiling, STEPS[step]));

  function ratio() {
    return Math.min(ceiling, STEPS[step]);
  }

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

    if (averageMs > SLIP_MS && step < STEPS.length - 1 && elapsed - lastDropAt > 2) {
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
    get averageMs() {
      return averageMs;
    },
    get framesPerSecond() {
      return averageMs > 0 ? Math.round(1000 / averageMs) : 0;
    },
  };
}
