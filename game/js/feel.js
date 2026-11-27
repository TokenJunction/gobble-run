// Feel: the millisecond-scale tricks that make a hit land. Hitstop freezes the simulation for a
// beat while the camera keeps shaking, slow motion scales the whole clock, and the shake is a
// decaying spring the camera adds on top of its framing.

export function createFeel() {
  let hitstop = 0;
  let slowmo = 1;
  let slowmoTarget = 1;
  let slowmoRate = 4;
  let shake = 0;
  let shakeDecay = 7;
  let time = 0;

  return {
    /** Freezes the world for `seconds` of real time; 0.04 is the classic parry beat. */
    punch(seconds = 0.04, strength = 0.12) {
      hitstop = Math.max(hitstop, seconds);
      shake = Math.max(shake, strength);
    },

    /** Eases the clock toward a scale factor: 0.35 for the kill cam, 1 for the run. */
    setSlowmo(target, rate = 4) {
      slowmoTarget = target;
      slowmoRate = rate;
    },

    get isFrozen() {
      return hitstop > 0;
    },

    get scale() {
      return slowmo;
    },

    /**
     * Advances the feel clocks and returns the scaled delta the simulation should use. A hitstop
     * returns zero, which is exactly what stops the world on a parry.
     */
    update(delta) {
      time += delta;
      if (hitstop > 0) {
        hitstop = Math.max(0, hitstop - delta);
        shake = Math.max(0, shake - delta * 0.3);
        return 0;
      }
      slowmo += (slowmoTarget - slowmo) * Math.min(1, delta * slowmoRate);
      shake = Math.max(0, shake - delta * shakeDecay * shake);
      return delta * slowmo;
    },

    /** The camera's offset for this frame: a small, decaying jitter. */
    offset() {
      if (shake <= 0.0001) return { x: 0, y: 0, roll: 0 };
      return {
        x: Math.sin(time * 71) * shake,
        y: Math.sin(time * 53 + 1.7) * shake * 0.7,
        roll: Math.sin(time * 37) * shake * 0.08,
      };
    },

    reset() {
      hitstop = 0;
      slowmo = 1;
      slowmoTarget = 1;
      shake = 0;
    },
  };
}

export const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
export const lerp = (a, b, t) => a + (b - a) * t;
/** A smooth 0→1 over a normalised window, used for every camera move and screen fade. */
export const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
