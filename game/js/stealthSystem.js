// Silas's attention: what he can see, what he can hear, and how long he keeps looking after he
// loses you. This is deliberately a small, readable state machine so the player can learn it in
// one run: make noise and he closes; break sight and he searches the last lane he saw.
//
// Dependency-free and deterministic. It owns no DOM and no scene objects; the run feeds it the
// distance, lane, speed and whether the player is sneaking or hidden, and reads the result.

export const STEALTH = {
  max: 100,
  hideTime: 1.25,
  searchTime: 2.6,
  hideRelief: 38,
  spotAt: 82,
  suspiciousAt: 45,
  noiseDecay: 1.5,
};

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);

export function createStealth() {
  let suspicion = 0;
  let noise = 0;
  let hidden = false;
  let hideTimer = 0;
  let hideLane = 1;
  let lastLane = 1;
  let laneCounts = [0, 1, 0];
  let hideCount = 0;
  let searchTimer = 0;
  let status = 'unseen';

  function reset() {
    suspicion = 0;
    noise = 0;
    hidden = false;
    hideTimer = 0;
    hideLane = 1;
    lastLane = 1;
    laneCounts = [0, 1, 0];
    hideCount = 0;
    searchTimer = 0;
    status = 'unseen';
  }

  /** A loud action: a dash, a gobble, a parry, a hit or a landing. */
  function makeNoise(amount) {
    if (hidden) return;
    noise = Math.max(noise, clamp(amount, 0, 1.5));
    suspicion = clamp(suspicion + amount * 7, 0, STEALTH.max);
  }

  /** The player picked a new lane; this is what Silas remembers after the next draft. */
  function laneChanged(lane) {
    if (hidden) return;
    lastLane = lane;
    laneCounts[lane] += 1;
  }

  /** Kip ducks behind a hay bale: sight is broken and the chef starts searching. */
  function hide(lane) {
    hidden = true;
    hideTimer = STEALTH.hideTime;
    hideLane = lane;
    lastLane = lane;
    hideCount += 1;
    searchTimer = STEALTH.searchTime;
    suspicion = Math.max(0, suspicion - STEALTH.hideRelief);
    noise = 0;
    status = 'hidden';
  }

  function unhide() {
    hidden = false;
    hideTimer = 0;
    status = searchTimer > 0 ? 'searching' : status === 'hidden' ? 'unseen' : status;
  }

  /** A successful oven vent pulls him to that lane: a real distraction, not just a score pop. */
  function distract(lane) {
    hidden = false;
    hideTimer = 0;
    lastLane = lane;
    hideLane = lane;
    searchTimer = STEALTH.searchTime;
    suspicion = Math.max(0, suspicion - 18);
    noise = 0;
    status = 'searching';
  }

  function update(dt, state) {
    if (hidden) {
      hideTimer = Math.max(0, hideTimer - dt);
      // He cannot see you, so the meter falls even while he is still walking over.
      suspicion = Math.max(0, suspicion - 30 * dt);
      if (hideTimer === 0) hidden = false;
    } else {
      const gap = state.gap ?? 14;
      const seen = gap < 13;
      const detection = seen ? Math.max(0, (13 - gap) / 13) : 0;
      const quiet = state.sneaking ? 0.25 : 1;
      const speedNoise = state.speed > 19 && !state.sneaking ? 4 : 0;
      const pressure = detection * 22 * quiet + noise * 30 + speedNoise;
      const decay = state.sneaking ? 16 : 9;
      suspicion = clamp(suspicion + (pressure - decay) * dt, 0, STEALTH.max);
      lastLane = state.lane ?? lastLane;
    }

    noise = Math.max(0, noise - STEALTH.noiseDecay * dt);
    searchTimer = Math.max(0, searchTimer - dt);

    // Searching outranks spotted in the readout: the eye is off you, but he is still active.
    if (hidden) status = 'hidden';
    else if (searchTimer > 0) status = 'searching';
    else if (suspicion >= STEALTH.spotAt) status = 'spotted';
    else if (suspicion >= STEALTH.suspiciousAt) status = 'suspicious';
    else status = 'unseen';

    return status;
  }

  /**
   * What the chef carries into the next act. If the player has hidden, he checks that hay lane;
   * otherwise he leans on the lane the player used most.
   */
  function remember() {
    // On a tie, the lane the player touched last is the more useful prediction.
    let preferred = lastLane;
    for (let index = 0; index < laneCounts.length; index += 1) {
      if (laneCounts[index] > laneCounts[preferred]) preferred = index;
    }
    return {
      preferredLane: preferred,
      hideLane,
      hideCount,
      laneCounts: laneCounts.slice(),
      lastLane,
    };
  }

  return {
    reset,
    update,
    makeNoise,
    laneChanged,
    hide,
    unhide,
    distract,
    remember,
    get suspicion() {
      return suspicion;
    },
    get noise() {
      return noise;
    },
    get hidden() {
      return hidden;
    },
    get searching() {
      return searchTimer > 0;
    },
    get status() {
      return status;
    },
    get lastLane() {
      return lastLane;
    },
    get hideLane() {
      return hideLane;
    },
    get hideCount() {
      return hideCount;
    },
  };
}