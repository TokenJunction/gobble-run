// Keyboard and mouse. A jump is a one-shot press, queued and taken once by the loop so a press
// between two frames is never lost; a slide is held, because ducking is a posture. Left click
// jumps, right click (or holding the button) slides under a knife.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const CONFIRM = new Set(['Space', 'Enter', 'ArrowUp', 'KeyW']);
const SLIDE = new Set(['ArrowDown', 'KeyS']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas) {
  let jumpQueued = false;
  let sliding = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (CONFIRM.has(event.code)) {
      if (!event.repeat) {
        jumpQueued = true;
        actions |= ACTION_CONFIRM;
      }
    } else if (SLIDE.has(event.code)) {
      sliding = true;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else {
      return;
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    if (SLIDE.has(event.code)) sliding = false;
  });

  // A key or button released while the tab is hidden never sends its release: let go of everything.
  window.addEventListener('blur', () => {
    sliding = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (event.button === 2) {
      sliding = true;
      return;
    }
    jumpQueued = true;
    actions |= ACTION_CONFIRM;
  });

  canvas.addEventListener('pointerup', (event) => {
    if (event.button === 2) sliding = false;
  });

  // Right click is the slide, not the browser's menu.
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Whether a jump was asked for since the last take, without clearing it. */
    jump() {
      return jumpQueued;
    },
    /** Whether the player is holding the slide. */
    slide() {
      return sliding;
    },
    takeJump() {
      const taken = jumpQueued;
      jumpQueued = false;
      return taken;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
