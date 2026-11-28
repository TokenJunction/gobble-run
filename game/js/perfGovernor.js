// The frame budget. The run targets 12 ms a frame, not 16.67: the spare half-frame is what keeps a
// throttled phone above 60 fps. When the average slips past 15.5 ms the governor steps the pixel
// ratio down instead of letting the frame rate fall.
//
// It starts wherever the device probe says, not at full quality, so the first seconds of a phone run
// are not spent dropping frames while the machine works out what it is. Each step also reports its
// tier, so the rest of the game (shadows, particles, anisotropy) can move with the resolution.

import { probeDevice, rememberTier, tierById } from './deviceProfile.js';

const DPR_CAP = 1.75;
const MIN_RATIO = 0.45;
const TARGET_MS = 12;
const SLIP_MS = 15.5;

// Fractions of the device ceiling, not absolute ratios: a 1x display has no headroom to give back
// otherwise, and a dying GPU still needs somewhere to step down to.
const SCALE_STEPS = [1, 0.85, 0.7, 0.55, 0.45];

export function createPerfGovernor(renderer, options = {}) {
  const device = probeDevice();
  const ceiling = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, DPR_CAP);
  let step = Math.min(SCALE_STEPS.length - 1, Math.max(0, device.startStep));
  let frames = 0;
  let accum = 0;
  let averageMs = TARGET_MS;
  let lastDropAt = -1e9;
  let elapsed = 0;
  let booted = false;

  function ratio() {
    return Math.max(MIN_RATIO, Math.min(DPR_CAP, ceiling * SCALE_STEPS[step]));
  }

  /** The quality tier a step corresponds to, so visual settings follow the resolution down. */
  function tier() {
    if (step <= 0) return tierById('high');
    if (step <= 2) return tierById('mid');
    return tierById('low');
  }

  function publish() {
    if (typeof options.onQuality === 'function') options.onQuality(tier(), step);
  }

  renderer.setPixelRatio(ratio());
  publish();

  /**
   * Feeds one frame's duration in. Resolution drops once the average is over budget for a stretch,
   * and is allowed back up only after a long stretch comfortably under it, so it never oscillates.
   */
  function update(delta) {
    const ms = delta * 1000;
    frames += 1;
    accum += ms;
    elapsed += delta;

    // The first second is the honest measure: shader compile and texture upload are not the frame.
    if (elapsed < 1.2 && !booted) return;
    if (!booted) {
      booted = true;
      // A bad first second on a device that was guessed high is corrected before the player notices.
      if (averageMs > SLIP_MS * 1.4 && step === 0) {
        step = 2;
        renderer.setPixelRatio(ratio());
        publish();
      }
    }

    if (frames < 30) return;
    averageMs = accum / frames;
    frames = 0;
    accum = 0;

    if (averageMs > SLIP_MS && step < SCALE_STEPS.length - 1 && elapsed - lastDropAt > 2) {
      step += 1;
      lastDropAt = elapsed;
      renderer.setPixelRatio(ratio());
      publish();
      rememberTier(tier().id);
      return;
    }
    if (averageMs < TARGET_MS * 0.8 && step > 0 && elapsed - lastDropAt > 8) {
      step -= 1;
      lastDropAt = elapsed;
      renderer.setPixelRatio(ratio());
      publish();
      rememberTier(tier().id);
    }
  }

  return {
    update,
    ratio,
    ceiling,
    device,
    tier,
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
