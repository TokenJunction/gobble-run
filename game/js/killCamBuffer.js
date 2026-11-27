// Chef's Replay: three seconds of the run, kept in one pre-allocated Float32Array. Recording costs a
// handful of writes a frame and never allocates, which is the only way a replay buffer belongs in a
// frame budget. On a crash the buffer is copied once and played back at 0.4 speed.

const STRIDE = 8;

export function createKillCam(frames = 180) {
  const data = new Float32Array(frames * STRIDE);
  let head = 0;
  let filled = 0;
  let snapshot = null;
  let snapshotCount = 0;

  /** kip x/y/z, chef x/z, gap, speed — eight floats, no objects. */
  function push(kipX, kipY, kipZ, chefX, chefZ, gap, speed, parried) {
    const offset = head * STRIDE;
    data[offset] = kipX;
    data[offset + 1] = kipY;
    data[offset + 2] = kipZ;
    data[offset + 3] = chefX;
    data[offset + 4] = chefZ;
    data[offset + 5] = gap;
    data[offset + 6] = speed;
    data[offset + 7] = parried;
    head = (head + 1) % frames;
    if (filled < frames) filled += 1;
  }

  /**
   * Freezes the buffer at the moment of death, unwrapped into chronological order: the ring's
   * oldest frame comes first, so playback runs forward instead of jumping at the write head.
   */
  function capture() {
    const count = filled;
    const oldest = count === frames ? head : 0;
    const unwrapped = new Float32Array(frames * STRIDE);
    for (let index = 0; index < count; index += 1) {
      const from = ((oldest + index) % frames) * STRIDE;
      unwrapped.set(data.subarray(from, from + STRIDE), index * STRIDE);
    }
    snapshot = unwrapped;
    snapshotCount = count;
    return snapshot;
  }

  /**
   * Reads the recorded past at `progress` (0 = the oldest kept frame, 1 = the moment of the crash)
   * into a shared object, so playback allocates nothing.
   */
  const out = { kipX: 0, kipY: 0, kipZ: 0, chefX: 0, chefZ: 0, gap: 0, speed: 0, parried: 0 };
  function sample(progress) {
    const source = snapshot ?? data;
    const count = snapshot ? snapshotCount : filled;
    const index = Math.max(0, Math.min(count - 1, Math.floor(progress * (count - 1))));
    const offset = index * STRIDE;
    out.kipX = source[offset];
    out.kipY = source[offset + 1];
    out.kipZ = source[offset + 2];
    out.chefX = source[offset + 3];
    out.chefZ = source[offset + 4];
    out.gap = source[offset + 5];
    out.speed = source[offset + 6];
    out.parried = source[offset + 7];
    return out;
  }

  function reset() {
    head = 0;
    filled = 0;
    snapshot = null;
    snapshotCount = 0;
  }

  return {
    push,
    capture,
    sample,
    reset,
    get length() {
      return filled;
    },
    get frames() {
      return frames;
    },
  };
}
