// Controller support, without a second input path to keep in sync. The pad is read once a frame and
// translated into the same key events the keyboard sends, so every system in the game — the throttle,
// the duel, the draft, the pause menu — keeps working exactly as it does on a keyboard, and a player
// can hot-swap between them mid-run.
//
// Standard mapping, which Xbox, PlayStation, Switch Pro and most 8BitDo pads all report:
//   left stick / d-pad  drive and steer
//   A  flutter        B  panic burn     X  parry / gobble opening
//   Y  gobble         LB/RB  hide       LT  quiet step      RT  slide
//   Start  pause

const DEADZONE = 0.38;
const FACE = [
  [0, 'Space'], // A
  [1, 'ShiftLeft'], // B
  [2, 'KeyF'], // X
  [3, 'KeyG'], // Y
  [4, 'KeyE'], // LB
  [5, 'KeyE'], // RB
  [6, 'ControlLeft'], // LT
  [7, 'KeyC'], // RT
  [9, 'KeyP'], // Start
];

const KEY_NAMES = {
  Space: ' ',
  ShiftLeft: 'Shift',
  ControlLeft: 'Control',
  KeyF: 'f',
  KeyG: 'g',
  KeyE: 'e',
  KeyC: 'c',
  KeyP: 'p',
  KeyW: 'w',
  KeyA: 'a',
  KeyS: 's',
  KeyD: 'd',
};

function send(type, code) {
  try {
    window.dispatchEvent(new KeyboardEvent(type, { code, key: KEY_NAMES[code] ?? '', bubbles: true }));
  } catch {
    // A browser that refuses synthetic events still has the gamepad's state tracked below; nothing
    // crashes, the pad simply acts like an unplugged one.
  }
}

export function createGamepad(onConnect) {
  const held = new Set();
  let pad = null;
  let announced = false;

  function setKey(code, on) {
    if (on === held.has(code)) return;
    if (on) {
      held.add(code);
      send('keydown', code);
    } else {
      held.delete(code);
      send('keyup', code);
    }
  }

  function releaseAll() {
    for (const code of [...held]) {
      held.delete(code);
      send('keyup', code);
    }
  }

  function button(pad, index) {
    const b = pad.buttons[index];
    if (!b) return false;
    return b.pressed || b.value > 0.4;
  }

  function poll() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    let next = null;
    for (const candidate of navigator.getGamepads()) {
      if (candidate && candidate.connected) {
        next = candidate;
        break;
      }
    }

    if (next !== pad) {
      pad = next;
      releaseAll();
      if (pad && !announced) {
        announced = true;
        if (typeof onConnect === 'function') onConnect(pad);
      }
      if (!pad) announced = false;
    }
    if (!pad) return;

    const [lx = 0, ly = 0] = pad.axes;
    const up = ly < -DEADZONE || button(pad, 12);
    const down = ly > DEADZONE || button(pad, 13);
    const left = lx < -DEADZONE || button(pad, 14);
    const right = lx > DEADZONE || button(pad, 15);

    setKey('KeyW', up);
    setKey('KeyS', down);
    setKey('KeyA', left);
    setKey('KeyD', right);

    for (const [index, code] of FACE) setKey(code, button(pad, index));
  }

  return { poll, releaseAll, get connected() { return !!pad; } };
}
