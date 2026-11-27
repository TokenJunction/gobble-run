// The HUD and every line of interface text. Everything is queried once at boot and written in
// place; nothing here builds DOM while the game runs, and the numbers only change when they change.

export function createHud(document) {
  const el = {
    hud: document.getElementById('hud'),
    score: document.getElementById('hud-score'),
    distance: document.getElementById('hud-distance'),
    act: document.getElementById('hud-act'),
    lives: [...document.querySelectorAll('#hud-lives .bird')],
    heat: document.getElementById('heat'),
    heatFill: document.getElementById('heat-fill'),
    heatText: document.getElementById('heat-text'),
    combo: document.getElementById('hud-combo'),
    dash: document.getElementById('hud-dash'),
    parry: document.getElementById('hud-parry'),
    title: document.getElementById('title'),
    titleBest: document.getElementById('title-best'),
    titleMode: document.getElementById('title-mode'),
    draft: document.getElementById('draft'),
    paused: document.getElementById('paused'),
    over: document.getElementById('over'),
    overKicker: document.getElementById('over-kicker'),
    overTitle: document.getElementById('over-title'),
    overLine: document.getElementById('over-line'),
    overDistance: document.getElementById('over-distance'),
    overParries: document.getElementById('over-parries'),
    overGobbles: document.getElementById('over-gobbles'),
    overScore: document.getElementById('over-score'),
    overBest: document.getElementById('over-best'),
    overNear: document.getElementById('over-near'),
    boot: document.getElementById('boot'),
    status: document.getElementById('status'),
  };

  // Callouts: the kinetic proof a still frame can carry. Six divs, recycled, never rebuilt.
  const calloutLayer = document.createElement('div');
  calloutLayer.id = 'callouts';
  document.body.append(calloutLayer);
  const calloutNodes = [];
  for (let index = 0; index < 6; index += 1) {
    const node = document.createElement('div');
    node.className = 'callout';
    node.style.opacity = '0';
    calloutLayer.append(node);
    calloutNodes.push(node);
  }
  let calloutCursor = 0;

  let last = {};

  function set(node, key, value) {
    if (!node || last[key] === value) return;
    last[key] = value;
    node.textContent = value;
  }

  function update(state, actName) {
    set(el.score, 'score', String(Math.floor(state.score)));
    set(el.distance, 'distance', `${Math.round(state.distance)} m`);
    set(el.act, 'act', actName);
    set(el.combo, 'combo', `×${state.combo}`);

    const gapText = `${Math.max(0, Math.round(state.gap))} m behind`;
    set(el.heatText, 'gap', gapText);
    const ratio = Math.max(0, Math.min(1, state.gap / 9));
    el.heatFill.style.width = `${Math.round(ratio * 100)}%`;
    el.heat.classList.toggle('danger', ratio < 0.4);

    el.lives.forEach((bird, index) => {
      bird.classList.toggle('spent', index >= state.lives);
    });

    const dashReady = state.dashCd <= 0.01;
    el.dash.classList.toggle('ready', dashReady);
    set(el.dash, 'dash', dashReady ? 'PANIC BURN ready' : `PANIC BURN ${state.dashCd.toFixed(1)}s`);

    const parryReady = state.parryGlow > 0;
    el.parry.classList.toggle('hot', parryReady);
  }

  function show(screen) {
    el.hud.hidden = screen !== 'play';
    el.title.hidden = screen !== 'title';
    el.draft.hidden = screen !== 'draft';
    el.over.hidden = screen !== 'over';
    el.paused.hidden = screen !== 'paused';
  }

  function titleStats(best, modeLabel) {
    set(el.titleBest, 'best', `BEST ${Math.floor(best)}`);
    set(el.titleMode, 'mode', modeLabel);
  }

  function report(state, win, best) {
    el.overKicker.textContent = win ? 'The trees, and the portal beyond' : 'The oven wins';
    el.overTitle.textContent = win ? 'Escaped!' : 'Roasted';
    el.overLine.textContent = win
      ? 'You made the timberline and the portal took you. Somewhere a chef is shouting at a hot oven.'
      : 'He had you at the counter. The oven door was already open.';
    el.overDistance.textContent = `${Math.round(state.distance)} m`;
    el.overParries.textContent = String(state.parries);
    el.overGobbles.textContent = String(state.gobbles);
    el.overScore.textContent = String(Math.floor(state.score));
    el.overBest.textContent = `BEST ${Math.floor(best)}`;
    el.overNear.textContent = `${state.near} near misses`;
  }

  /** Pops a line of text over the game: KNIFE DEFLECTED +120, CLOSE SHAVE +15, and so on. */
  function callout(text, tone = 'gold') {
    const node = calloutNodes[calloutCursor % calloutNodes.length];
    calloutCursor += 1;
    node.textContent = text;
    node.dataset.tone = tone;
    node.style.opacity = '1';
    node.style.animation = 'none';
    // Force the animation to restart on a recycled node.
    void node.offsetWidth;
    node.style.animation = 'callout-pop 1.1s ease-out forwards';
  }

  function clearCallouts() {
    calloutNodes.forEach((node) => {
      node.style.opacity = '0';
      node.style.animation = 'none';
    });
  }

  function ready() {
    el.boot.classList.add('gone');
    setTimeout(() => {
      el.boot.style.display = 'none';
    }, 600);
  }

  function error(message) {
    el.boot.innerHTML = `<p class="boot-kicker">Fowl Protocol</p><p class="boot-line">${message}</p>`;
    el.boot.classList.remove('gone');
  }

  function status(message) {
    el.status.textContent = message;
  }

  return { update, show, titleStats, report, ready, error, status, callout, clearCallouts, el };
}
