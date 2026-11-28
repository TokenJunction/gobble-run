// Stances and ki, in the Nioh shape: three of them, each a different trade between how fast you move,
// how wide the parry window is and how hard a cleared call pays; plus a stamina pool that the dash and
// the gobble draw on, and a ki pulse that hands back what the last exchange left on the floor.
//
// Pure state with no DOM and no THREE, so the numbers can be checked without a browser.

export const STANCES = [
  {
    id: 'low',
    name: 'LOW',
    note: 'light feet, cheap ki',
    dash: 0.7,
    parry: 0.9,
    damage: 0.8,
    ki: 0.65,
  },
  {
    id: 'mid',
    name: 'MID',
    note: 'even hands',
    dash: 1,
    parry: 1,
    damage: 1,
    ki: 1,
  },
  {
    id: 'high',
    name: 'HIGH',
    note: 'heavy hands, small window',
    dash: 1.35,
    parry: 1.2,
    damage: 1.5,
    ki: 1.6,
  },
];

export const KI_MAX = 100;
export const KI_REGEN = 18; // per second, so an empty pool is a beat away from usable
export const PULSE_WINDOW = 0.6; // how long a ki pulse stays open after a clean exchange
export const PULSE_REFUND = 38;

export function createStance() {
  let index = 1;
  let ki = KI_MAX;
  let window = 0;
  let pulses = 0;

  return {
    get stance() {
      return STANCES[index];
    },
    get index() {
      return index;
    },
    get ki() {
      return ki;
    },
    /** True while the last clean exchange can still be pulsed. */
    get pulseOpen() {
      return window > 0;
    },
    get pulseWindow() {
      return window;
    },
    get pulses() {
      return pulses;
    },

    cycle() {
      index = (index + 1) % STANCES.length;
      return STANCES[index];
    },

    set(next) {
      if (next >= 0 && next < STANCES.length) index = next;
      return STANCES[index];
    },

    /** Spends the stance's price for a move. False when the pool cannot cover it. */
    spend(cost) {
      const price = cost * STANCES[index].ki;
      if (ki + 0.0001 < price) return false;
      ki = Math.max(0, ki - price);
      return true;
    },

    /** A clean exchange happened: the pulse is available for a moment. */
    openPulse() {
      window = PULSE_WINDOW;
    },

    /** The pulse. Returns the ki handed back, or 0 when there was no window open. */
    pulseKi() {
      if (window <= 0) return 0;
      window = 0;
      pulses += 1;
      const refund = Math.min(KI_MAX - ki, PULSE_REFUND * STANCES[index].ki);
      ki = Math.min(KI_MAX, ki + Math.max(0, refund));
      return refund;
    },

    step(dt) {
      window = Math.max(0, window - dt);
      ki = Math.min(KI_MAX, ki + KI_REGEN * dt);
    },

    reset() {
      index = 1;
      ki = KI_MAX;
      window = 0;
      pulses = 0;
    },
  };
}