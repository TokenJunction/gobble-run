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
    needle: document.getElementById('thermo-needle'),
    vignette: document.getElementById('heat-vignette'),
    reticle: document.getElementById('reticle'),
    combo: document.getElementById('hud-combo'),
    rank: document.getElementById('hud-rank'),
    heatMeter: document.getElementById('hud-heat-fill'),
    dash: document.getElementById('hud-dash'),
    parry: document.getElementById('hud-parry'),
    stance: document.getElementById('hud-stance'),
    kiFill: document.getElementById('hud-ki-fill'),
    kiMeter: document.querySelector('.ki-meter'),
    suspicion: document.getElementById('suspicion'),
    suspicionFill: document.getElementById('suspicion-fill'),
    suspicionText: document.getElementById('suspicion-text'),
    actionPrompt: document.getElementById('action-prompt'),
    hint: document.getElementById('hint'),
    pauseSound: document.getElementById('pause-sound'),
    pauseMotion: document.getElementById('pause-motion'),
    pauseContrast: document.getElementById('pause-contrast'),
    pauseScale: document.getElementById('pause-scale'),
    title: document.getElementById('title'),
    titleBest: document.getElementById('title-best'),
    titleMode: document.getElementById('title-mode'),
    draft: document.getElementById('draft'),
    setup: document.getElementById('setup'),
    reward: document.getElementById('reward'),
    boss: document.getElementById('boss'),
    bossKicker: document.getElementById('boss-kicker'),
    bossName: document.getElementById('boss-name'),
    bossFill: document.getElementById('boss-fill'),
    bossAnswer: document.getElementById('boss-answer'),
    silasSays: document.getElementById('silas-says'),
    silasLine: document.getElementById('silas-line'),
    silasPlan: document.getElementById('silas-plan'),
    silasPlanName: document.getElementById('silas-plan-name'),
    kipSays: document.getElementById('kip-says'),
    kipLine: document.getElementById('kip-line'),
    fuel: document.getElementById('fuel'),
    fuelBeats: [...document.querySelectorAll('#fuel .fuel-beats i')],
    fuelBpm: document.getElementById('fuel-bpm'),
    call: document.getElementById('call'),
    callNotes: document.getElementById('call-notes'),
    callBeatFill: document.getElementById('call-beat-fill'),
    banner: document.getElementById('boss-banner'),
    bannerSub: document.getElementById('boss-banner-sub'),
    bannerName: document.getElementById('boss-banner-name'),
    bannerLine: document.getElementById('boss-banner-line'),
    rewardKicker: document.getElementById('reward-kicker'),
    rewardTitle: document.getElementById('reward-title'),
    rewardLine: document.getElementById('reward-line'),
    rewardArmor: document.getElementById('reward-armor'),
    rewardArmorNote: document.getElementById('reward-armor-note'),
    rewardSkill: document.getElementById('reward-skill'),
    rewardSkillNote: document.getElementById('reward-skill-note'),
    rewardGo: document.getElementById('reward-go'),
    paused: document.getElementById('paused'),
    over: document.getElementById('over'),
    overKicker: document.getElementById('over-kicker'),
    overTitle: document.getElementById('over-title'),
    overLine: document.getElementById('over-line'),
    overArchetype: document.getElementById('over-archetype'),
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

    const gapText = `${Math.max(0, Math.round(state.gap))} m away`;
    set(el.heatText, 'gap', gapText);
    // The distance to Silas is the thermometer: full track is safe, an empty one is well done.
    const ratio = Math.max(0, Math.min(1, state.gap / 24));
    // Empty gauge is safe, a full one is well done: the mercury and the needle agree.
    el.heatFill.style.width = `${Math.round((1 - ratio) * 100)}%`;
    el.needle.style.left = `${Math.round((1 - ratio) * 100)}%`;
    el.heat.classList.toggle('danger', ratio < 0.4);
    if (el.vignette) el.vignette.style.opacity = String(Math.max(0, Math.min(1, (0.6 - ratio) * 1.9)));

    // Silas's attention: a second, quieter meter under the distance gauge. The words matter more
    // than the colour, so a colour-blind player still gets the full state.
    const suspicion = Math.max(0, Math.min(100, state.suspicion ?? 0));
    const stealth = state.stealthStatus ?? 'unseen';
    if (el.suspicionFill) el.suspicionFill.style.width = `${Math.round(suspicion)}%`;
    if (el.suspicion) {
      el.suspicion.dataset.state = stealth;
      el.suspicion.classList.toggle('sneaking', !!state.sneaking);
    }
    const stealthText =
      stealth === 'hidden'
        ? 'Hidden'
        : stealth === 'searching'
          ? 'Searching'
          : stealth === 'spotted'
            ? 'Spotted'
            : stealth === 'suspicious'
              ? 'Watching'
              : state.sneaking
                ? 'Quiet'
                : 'Unseen';
    set(el.suspicionText, 'suspicion', stealthText);
    if (document.body.classList.contains('spotted') !== (suspicion >= 82)) {
      document.body.classList.toggle('spotted', suspicion >= 82);
    }

    const touchPrompt = document.body.classList.contains('touch');
    const prompt = state.turning
      ? touchPrompt
        ? 'Turning…'
        : `TURNING ${Math.round((state.turnProgress ?? 0) * 100)}%`
      : state.turnPrompt
        ? touchPrompt
          ? 'Tap to turn the oven'
          : 'T  turn the oven'
        : state.hidden
          ? state.hideMatchLeft > 0
            ? `${touchPrompt ? 'Tap out' : 'E  out'} — match ${Math.ceil(state.hideMatchLeft)}`
            : touchPrompt
              ? 'Tap to come out'
              : 'E  come out'
          : state.hidePrompt
            ? touchPrompt
              ? 'Tap to hide'
              : 'E  hide'
            : '';
    if (el.actionPrompt) {
      if (el.actionPrompt.textContent !== prompt) el.actionPrompt.textContent = prompt;
      el.actionPrompt.hidden = !prompt;
      el.actionPrompt.disabled = !!state.turning;
    }

    // The fourth bird is in the row from boot but stays out of sight until a card earns it.
    const slots = state.lifeSlots ?? 3;
    el.lives.forEach((bird, index) => {
      bird.classList.toggle('extra', index >= slots);
      bird.classList.toggle('spent', index >= state.lives);
    });

    const dashReady = state.dashCd <= 0.01;
    el.dash.classList.toggle('ready', dashReady);
    set(el.dash, 'dash', dashReady ? 'PANIC BURN ready' : `PANIC BURN ${state.dashCd.toFixed(1)}s`);

    const parryReady = state.parryGlow > 0;
    el.parry.classList.toggle('hot', parryReady);
  }

  /** Puts the parry reticle on the pointer, and lights it when a blade is in reach. */
  let aimArmed = null;
  function aim(x, y, armed, on) {
    const node = el.reticle;
    if (!node) return;
    node.classList.toggle('on', !!on);
    if (!on) return;
    node.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    if (armed !== aimArmed) {
      aimArmed = armed;
      node.classList.toggle('armed', !!armed);
    }
  }

  function show(screen) {
    el.hud.hidden = screen !== 'play';
    if (el.reticle && screen !== 'play') el.reticle.classList.remove('on');
    if (el.vignette && screen !== 'play') el.vignette.style.opacity = '0';
    if (screen !== 'play' && el.actionPrompt) el.actionPrompt.hidden = true;
    el.title.hidden = screen !== 'title';
    el.draft.hidden = screen !== 'draft';
    if (el.setup) el.setup.hidden = screen !== 'setup';
    el.over.hidden = screen !== 'over';
    el.paused.hidden = screen !== 'paused';
    if (el.reward) el.reward.hidden = screen !== 'reward';
    if (screen !== 'play') mutterHide();
    if (screen !== 'play') kipHide();
    if (screen !== 'play') callHide();
    if (screen !== 'play') fuelHide();
    if (el.silasPlan) el.silasPlan.hidden = screen !== 'play';
    if (screen !== 'play' && el.boss) el.boss.hidden = true;
    if (screen === 'title' || screen === 'over') bannerHide();
  }

  /**
   * The gate's bar. A null state puts it away; a live duel shows the cook's name, his remaining
   * health and the one answer the current attack wants.
   */
  function bossState(state) {
    if (!el.boss) return;
    if (!state) {
      el.boss.hidden = true;
      return;
    }
    el.boss.hidden = false;
    set(el.bossKicker, 'bossKicker', state.sub);
    set(el.bossName, 'bossName', state.name);
    set(el.bossAnswer, 'bossAnswer', state.answer);
    const pct = Math.max(0, Math.min(100, (state.hp / Math.max(1, state.maxHp)) * 100));
    if (el.bossFill) el.bossFill.style.width = `${Math.round(pct)}%`;
    el.boss.classList.toggle('open', !!state.staggered);
    el.boss.classList.toggle('warn', state.warning);
  }

  // A duel is about one bar: Silas's gap and suspicion are for the chase, not for a fight, and they
  // would sit on top of the boss's health if they stayed up.
  let bossModeOn = false;
  function bossMode(on) {
    if (bossModeOn === !!on) return;
    bossModeOn = !!on;
    if (el.heat) el.heat.hidden = bossModeOn;
    if (el.suspicion) el.suspicion.hidden = bossModeOn;
    if (el.vignette && bossModeOn) el.vignette.style.opacity = '0';
  }

  // Silas's muttering: one quoted line at a time, held for a few seconds, then faded out.
  let mutterTimer = 0;
  function mutter(text, hold = 4.2) {
    if (!el.silasSays) return;
    if (el.silasLine) el.silasLine.textContent = `“${text}”`;
    el.silasSays.classList.add('on');
    mutterTimer = hold;
  }
  function mutterHide() {
    if (el.silasSays) el.silasSays.classList.remove('on');
    mutterTimer = 0;
  }

  /** The stance chip and the ki behind it, plus the pulse flag once an exchange is worth pulsing. */
  function stance({ name, ki, pulse }) {
    if (el.stance) {
      set(el.stance, 'stance', pulse ? `${name} \u00b7 PULSE` : name);
      el.stance.dataset.stance = name.toLowerCase();
      el.stance.classList.toggle('pulse', !!pulse);
    }
    if (el.kiFill) el.kiFill.style.width = `${Math.round(Math.max(0, Math.min(100, ki)))}%`;
  }

  /** The fuel track readout: four beat lights and the tempo it is running at. */
  function fuel({ bpm, phase, playing }) {
    if (!el.fuel) return;
    el.fuel.hidden = !playing;
    if (!playing) return;
    const beat = Math.floor((phase ?? 0) * 4) % 4;
    el.fuelBeats.forEach((dot, index) => dot.classList.toggle('on', index === beat));
    if (el.fuelBpm) el.fuelBpm.textContent = String(bpm);
  }

  function fuelHide() {
    if (el.fuel) el.fuel.hidden = true;
  }

  // The call strip: one chip per note, the current one lit. Tapping a chip presses that note, which is
  // how a phone plays the same fight the keyboard plays.
  // The call is played on the movement keys: the chip is the keycap.
  const CALL_LABELS = { up: 'W', left: 'A', down: 'S', right: 'D' };
  function call(notes) {
    if (!el.call || !el.callNotes) return;
    el.callNotes.textContent = '';
    notes.forEach((token, index) => {
      const chip = document.createElement('span');
      chip.className = index === 0 ? 'call-note now' : 'call-note';
      chip.dataset.token = token;
      chip.textContent = CALL_LABELS[token] ?? token.toUpperCase();
      el.callNotes.append(chip);
    });
    el.call.hidden = false;
  }

  function callStep(index) {
    if (!el.callNotes) return;
    [...el.callNotes.children].forEach((chip, position) => {
      chip.classList.toggle('done', position < index);
      chip.classList.toggle('now', position === index);
    });
  }

  function callBeat(ratio) {
    if (!el.callBeatFill) return;
    el.callBeatFill.style.width = `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
  }

  function callHide() {
    if (el.call) el.call.hidden = true;
  }

  /** The scheme he is currently running: the piece of the hunt that is a plan and not a reaction. */
  function plan(name) {
    if (el.silasPlanName) el.silasPlanName.textContent = name ?? '';
    if (el.silasPlan) el.silasPlan.hidden = !name;
  }

  // Kip's side of the conversation: one smug line at a time, on the right, held briefly.
  let kipTimer = 0;
  function kipSay(text, hold = 3.2) {
    if (!el.kipSays) return;
    if (el.kipLine) el.kipLine.textContent = `“${text}”`;
    el.kipSays.classList.add('on');
    kipTimer = hold;
  }

  function kipHide() {
    if (el.kipSays) el.kipSays.classList.remove('on');
    kipTimer = 0;
  }

  let bannerTimer = 0;
  function bannerHide() {
    if (el.banner && !el.banner.hidden) {
      el.banner.hidden = true;
      el.banner.style.animation = 'none';
    }
  }

  /** Slams a gate's name over the field. Held for `hold` seconds, then taken away. */
  function bossBanner({ sub, name, line }, hold = 2.2) {
    if (!el.banner) return;
    el.bannerSub.textContent = sub || '';
    el.bannerName.textContent = name || '';
    el.bannerLine.textContent = line || '';
    el.banner.hidden = false;
    el.banner.style.animation = 'none';
    void el.banner.offsetWidth;
    el.banner.style.animation = '';
    bannerTimer = hold;
  }

  /** The armour and the skill picked up off a beaten gate. */
  function reward({ kicker, title, line, armor, armorNote, skill, skillNote }) {
    set(el.rewardKicker, 'rewardKicker', kicker);
    set(el.rewardTitle, 'rewardTitle', title);
    set(el.rewardLine, 'rewardLine', line);
    set(el.rewardArmor, 'rewardArmor', armor);
    set(el.rewardArmorNote, 'rewardArmorNote', armorNote);
    set(el.rewardSkill, 'rewardSkill', skill);
    set(el.rewardSkillNote, 'rewardSkillNote', skillNote);
  }

  /** Called every frame so a banner can be timed out without a setTimeout. */
  function tick(delta) {
    if (bannerTimer > 0) {
      bannerTimer -= delta;
      if (bannerTimer <= 0) bannerHide();
    }
    if (mutterTimer > 0) {
      mutterTimer -= delta;
      if (mutterTimer <= 0) mutterHide();
    }
    if (kipTimer > 0) {
      kipTimer -= delta;
      if (kipTimer <= 0) kipHide();
    }
  }

  function titleStats(best, modeLabel) {
    set(el.titleBest, 'best', `BEST ${Math.floor(best)}`);
    set(el.titleMode, 'mode', modeLabel);
  }

  function report(state, win, best, archetype = '', cause = null) {
    if (el.overArchetype) el.overArchetype.textContent = archetype;
    if (!win && cause === 'fire') {
      // Burning to death in the barn is its own ending, not a catch: the oven never got a turn.
      el.overKicker.textContent = 'The barn wins';
      el.overTitle.textContent = 'Well Done';
      el.overLine.textContent =
        'You stayed in a burning building. The oven never even got a turn. Silas is insured; you are not.';
    } else {
      el.overKicker.textContent = win ? 'The trees, and the portal beyond' : 'The oven wins';
      el.overTitle.textContent = win ? 'Escaped!' : 'Roasted';
      el.overLine.textContent = win
        ? 'You made the timberline and the portal took you. Somewhere a chef is shouting at a hot oven.'
        : 'He had you at the counter. The oven door was already open.';
    }
    el.overDistance.textContent = `${Math.round(state.distance)} m`;
    el.overParries.textContent = String(state.parries);
    el.overGobbles.textContent = String(state.gobbles);
    el.overScore.textContent = String(Math.floor(state.score));
    el.overBest.textContent = `BEST ${Math.floor(best)}`;
    el.overNear.textContent = `${state.near} near misses`;
  }

  /** Style rank, heat, and the overdrive pulse that comes with a full one. */
  function combatState(rank, heat, overdrive) {
    set(el.rank, 'rank', rank);
    if (el.rank.dataset.rank !== rank) el.rank.dataset.rank = rank;
    if (el.heatMeter) el.heatMeter.style.width = `${Math.max(0, Math.min(100, Math.round(heat)))}%`;
    if (document.body.classList.contains('overdrive') !== !!overdrive) {
      document.body.classList.toggle('overdrive', !!overdrive);
    }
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

  /** A short, visible first-run nudge. The title has the full list; this is the one that lands. */
  let hintTimer = 0;
  function hint(text, ms = 7000) {
    if (!el.hint) return;
    el.hint.textContent = text;
    el.hint.hidden = false;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => {
      el.hint.hidden = true;
    }, ms);
  }

  function hideHint() {
    clearTimeout(hintTimer);
    if (el.hint) el.hint.hidden = true;
  }

  /** Keeps the pause menu's labels in sync with the actual run settings. */
  function settings({ sound, motion, contrast, scale }) {
    if (el.pauseSound) el.pauseSound.textContent = `Sound: ${sound ? 'On' : 'Off'}`;
    if (el.pauseMotion) el.pauseMotion.textContent = `Motion: ${motion ? 'Reduced' : 'Full'}`;
    if (el.pauseContrast) el.pauseContrast.textContent = `Contrast: ${contrast ? 'High' : 'Standard'}`;
    if (el.pauseScale) el.pauseScale.textContent = `UI: ${scale ? 'Large' : 'Standard'}`;
  }

  return {
    update,
    show,
    boss: bossState,
    bossMode,
    mutter,
    mutterHide,
    plan,
    kipSay,
    fuel,
    fuelHide,
    stance,
    call,
    callStep,
    callBeat,
    callHide,
    banner: bossBanner,
    bannerHide,
    reward,
    tick,
    titleStats,
    report,
    ready,
    error,
    status,
    callout,
    clearCallouts,
    aim,
    combat: combatState,
    hint,
    hideHint,
    settings,
    el,
  };
}
