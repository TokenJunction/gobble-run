// Scene cuts, in the language a 16-bit console used: close the shutters, flash the palette, hold a
// caption card, open the shutters again. It is DOM only, so it costs nothing in the render loop and it
// plays cleanly over a duel that is frozen behind it.
//
// The card is deliberately not a modern overlay: hard black bars, a monospaced caption with a hard
// drop shadow, scanlines, and no easing softer than a staircase.

export function createSceneFlash(document) {
  const root = document.createElement('div');
  root.id = 'scene-flash';
  root.setAttribute('aria-hidden', 'true');
  const bars = Array.from({ length: 12 }, (_, index) => `<span style="--i:${index}"></span>`).join('');
  root.innerHTML = `
    <div class="flash-white"></div>
    <div class="flash-bars">${bars}</div>
    <div class="flash-card">
      <p class="flash-kicker"></p>
      <h2 class="flash-title"></h2>
      <p class="flash-line"></p>
    </div>
    <div class="flash-scan"></div>`;
  document.body.append(root);

  const kickerNode = root.querySelector('.flash-kicker');
  const titleNode = root.querySelector('.flash-title');
  const lineNode = root.querySelector('.flash-line');

  let timer = 0;
  let active = false;
  let closing = false;

  /**
   * One cut. `hold` is how long the card stays legible; the shutters and the fade add about 0.6 s.
   */
  function play({ kicker = '', title = '', line = '', hold = 1.9, tone = 'gate' } = {}) {
    kickerNode.textContent = kicker;
    titleNode.textContent = title;
    lineNode.textContent = line;
    root.dataset.tone = tone;
    root.classList.remove('on', 'off');
    // Force a reflow so a second card in the same breath restarts its animation instead of sitting still.
    void root.offsetWidth;
    root.classList.add('on');
    active = true;
    closing = false;
    timer = 0.32 + hold + 0.34;
  }

  function update(dt) {
    if (!active) return;
    timer -= dt;
    if (!closing && timer <= 0.36) {
      closing = true;
      root.classList.add('off');
    }
    if (timer <= 0) {
      active = false;
      root.classList.remove('on', 'off');
    }
  }

  function clear() {
    active = false;
    closing = false;
    root.classList.remove('on', 'off');
  }

  return { play, update, clear, get active() { return active; } };
}
