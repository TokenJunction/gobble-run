// The call: a short sequence of moves the player has to answer in order, PaRappa-style, while the cook
// winds up. Each note gets the same slice of the telegraph, so the whole call has to be read and played
// before the cleaver lands. A right note advances, a wrong note ends the call, and a note that runs out
// of time ends it too — either way the answer is no longer there and the cleave lands.
//
// Pure state, no DOM and no THREE: it is deterministic enough to drive from a test harness, which is how
// the sequence lengths were checked before they went in the game.

export function createDodgeCombo() {
  let notes = [];
  let index = 0;
  let step = 0;
  let stepTime = 0;
  let active = false;
  let failed = false;

  /** Starts a call. `perNote` is how long the player has for each note, in seconds. */
  function begin(list, perNote) {
    notes = list.slice();
    index = 0;
    stepTime = Math.max(0.12, perNote);
    step = stepTime;
    active = notes.length > 0;
    failed = false;
  }

  /** One frame. Returns 'fail' on the frame the current note runs out, otherwise null. */
  function update(dt) {
    if (!active) return null;
    step -= dt;
    if (step <= 0) {
      active = false;
      failed = true;
      return 'fail';
    }
    return null;
  }

  /**
   * One press. 'good' advances, 'done' finishes the call, 'wrong' ends it, null means there is no call
   * to answer (or the token was for a different moment).
   */
  function press(token) {
    if (!active) return null;
    if (token !== notes[index]) {
      active = false;
      failed = true;
      return 'wrong';
    }
    index += 1;
    if (index >= notes.length) {
      active = false;
      return 'done';
    }
    step = stepTime;
    return 'good';
  }

  function clear() {
    active = false;
    failed = false;
    notes = [];
    index = 0;
    step = 0;
  }

  return {
    begin,
    update,
    press,
    clear,
    get active() { return active; },
    get failed() { return failed; },
    get notes() { return notes; },
    get index() { return index; },
    /** 0→1 through the current note, for the HUD bar. */
    get beat() { return stepTime <= 0 ? 0 : Math.max(0, Math.min(1, step / stepTime)); },
  };
}

/**
 * The sequence for one telegraph. Longer and tighter the further into the run the fight is: the first
 * gate asks for two or three notes, the last one can ask for six at a much shorter beat.
 */
export function callFor(beaten, phase, random = Math.random) {
  const tokens = ['parry', 'gobble', 'burn', 'hop'];
  const length = Math.max(2, Math.min(6, 2 + beaten + (phase - 1)));
  const notes = [];
  for (let index = 0; index < length; index += 1) {
    let token = tokens[Math.floor(random() * tokens.length) % tokens.length];
    // The same note twice in a row is not harder, just mushier to read: reroll once.
    if (notes[index - 1] === token) token = tokens[(tokens.indexOf(token) + 1) % tokens.length];
    notes.push(token);
  }
  return notes;
}
