// On-screen controller for phones and tablets: a left stick for throttle and steering, and a
// cluster of action buttons under the right thumb. It drives the game the way a keyboard does —
// by dispatching the same key events main.js already listens for — so the game logic stays the
// single source of truth and the pad cannot drift out of sync with the physics.

const isTouch =
  (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
  navigator.maxTouchPoints > 0 ||
  'ontouchstart' in window;

if (isTouch) {
  document.body.classList.add('touch');

  const DEAD = 0.22;
  const RADIUS = 54;

  const held = new Set();

  function press(code, key) {
    if (held.has(code)) return;
    held.add(code);
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: key ?? code, bubbles: true }));
  }

  function release(code, key) {
    if (!held.has(code)) return;
    held.delete(code);
    window.dispatchEvent(new KeyboardEvent('keyup', { code, key: key ?? code, bubbles: true }));
  }

  function releaseAll() {
    for (const code of [...held]) release(code);
    setStick(0, 0, false);
  }

  const root = document.createElement('div');
  root.id = 'pad';
  root.innerHTML = `
    <div class="pad-stick" aria-hidden="true">
      <div class="pad-base"><div class="pad-knob"></div></div>
    </div>
    <div class="pad-buttons">
      <button class="pad-key" data-key="KeyF" data-label="Parry" type="button">Parry</button>
      <button class="pad-key" data-key="KeyE" data-label="Hide" type="button">Hide</button>
      <button class="pad-key" data-key="ShiftLeft" data-label="Dash" type="button">Dash</button>
      <button class="pad-key" data-key="KeyC" data-label="Slide" type="button">Slide</button>
      <button class="pad-key pad-key-wide" data-key="Space" data-label="Jump" type="button">Jump</button>
    </div>`;
  document.body.appendChild(root);

  const base = root.querySelector('.pad-base');
  const knob = root.querySelector('.pad-knob');
  let stickPointer = null;

  function setStick(dx, dy, active) {
    const width = Math.min(RADIUS, Math.hypot(dx, dy)) || 0;
    const angle = Math.atan2(dy, dx);
    knob.style.transform = `translate(${Math.cos(angle) * width}px, ${Math.sin(angle) * width}px)`;
    root.classList.toggle('stick-on', !!active);

    const nx = dx / RADIUS;
    const ny = dy / RADIUS;
    const forward = -ny;
    const sideways = nx;

    if (forward > DEAD) press('KeyW', 'w'); else release('KeyW', 'w');
    if (forward < -DEAD) press('KeyS', 's'); else release('KeyS', 's');
    if (sideways > DEAD) press('KeyD', 'd'); else release('KeyD', 'd');
    if (sideways < -DEAD) press('KeyA', 'a'); else release('KeyA', 'a');
  }

  base.addEventListener('pointerdown', (event) => {
    stickPointer = event.pointerId;
    base.setPointerCapture(event.pointerId);
    const box = base.getBoundingClientRect();
    setStick(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2), true);
    event.preventDefault();
  });

  base.addEventListener('pointermove', (event) => {
    if (event.pointerId !== stickPointer) return;
    const box = base.getBoundingClientRect();
    setStick(event.clientX - (box.left + box.width / 2), event.clientY - (box.top + box.height / 2), true);
    event.preventDefault();
  });

  function endStick(event) {
    if (stickPointer !== null && event.pointerId !== stickPointer) return;
    stickPointer = null;
    setStick(0, 0, false);
  }

  base.addEventListener('pointerup', endStick);
  base.addEventListener('pointercancel', endStick);
  base.addEventListener('lostpointercapture', endStick);

  for (const button of root.querySelectorAll('.pad-key')) {
    const code = button.dataset.key;
    const key = code === 'Space' ? ' ' : button.dataset.label.charAt(0).toLowerCase();

    const down = (event) => {
      press(code, key);
      button.classList.add('held');
      if (event.pointerId !== undefined) button.setPointerCapture(event.pointerId);
      event.preventDefault();
    };
    const up = (event) => {
      release(code, key);
      button.classList.remove('held');
      if (event) event.preventDefault();
    };

    button.addEventListener('pointerdown', down);
    button.addEventListener('pointerup', up);
    button.addEventListener('pointercancel', up);
    button.addEventListener('lostpointercapture', () => up(null));
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  // The pad is only useful during a run: the title, draft and end screens keep their buttons.
  const hud = document.getElementById('hud');
  const syncScreen = () => {
    const playing = hud ? !hud.hidden : false;
    document.body.classList.toggle('pad-on', playing);
    if (!playing) releaseAll();
  };
  if (hud) {
    new MutationObserver(syncScreen).observe(hud, { attributes: true, attributeFilter: ['hidden'] });
    syncScreen();
  }

  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseAll();
  });
  // A long press on the pad must not open the browser's selection or share sheet.
  root.addEventListener('contextmenu', (event) => event.preventDefault());
  root.addEventListener('dragstart', (event) => event.preventDefault());
}
