// Executive customization: before a run you choose what Kip is and what the farm is. Three builds
// change how he flies, fights or dashes; three mutators change the road and pay more for it. Every
// one of them is a plain number in the same modifier object the rest of the game already reads.

export const BUILDS = [
  {
    id: 'glider',
    name: 'Glider Plumage',
    text: 'Longer flutter, softer fall. Clear hay from further out and hang in the air.',
    apply: (mods) => {
      mods.jump = 1.14;
      mods.gravity = 0.84;
    },
  },
  {
    id: 'spurs',
    name: 'Iron Spurs',
    text: 'Panic Burn recharges in half the time and throws you further.',
    apply: (mods) => {
      mods.dashCooldown = 0.5;
      mods.dashBoost = 1.95;
    },
  },
  {
    id: 'gravy',
    name: 'Gravy Blaster',
    text: 'Blade-bounce reaches twice as far, and a parry stuns the chef.',
    apply: (mods) => {
      mods.parrySpread = 2;
      mods.parryStun = 1;
    },
  },
];

export const MUTATORS = [
  {
    id: 'blitz',
    name: 'Butcher Blitz',
    text: 'Silas throws 40% faster. Everything scores 50% more.',
    apply: (mods) => {
      mods.knifeSpeed = 1.4;
      mods.scoreScale = 0.5;
    },
  },
  {
    id: 'hearth',
    name: 'Open Hearth',
    text: 'The ovens are closer together. Everything scores 35% more.',
    apply: (mods) => {
      mods.rowGapScale = 0.78;
      mods.scoreScale = 0.35;
    },
  },
  {
    id: 'chase',
    name: 'Pro Chase Cam',
    text: 'A tighter camera and a shorter lead. Everything scores 25% more.',
    apply: (mods) => {
      mods.camBack = -1.3;
      mods.scoreScale = 0.25;
    },
  },
];

export function createCustomization(document) {
  const slots = {
    build: document.getElementById('build-row'),
    mutator: document.getElementById('mutator-row'),
  };
  const summary = document.getElementById('loadout-summary');
  let build = BUILDS[0];
  let mutator = MUTATORS[0];

  function button(item, active, onPick) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = active ? 'chip on' : 'chip';
    node.innerHTML = `<strong>${item.name}</strong><span>${item.text}</span>`;
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      onPick(item);
    });
    return node;
  }

  function paint() {
    slots.build.textContent = '';
    BUILDS.forEach((item) => {
      slots.build.append(button(item, item === build, (picked) => {
        build = picked;
        paint();
      }));
    });
    slots.mutator.textContent = '';
    MUTATORS.forEach((item) => {
      slots.mutator.append(button(item, item === mutator, (picked) => {
        mutator = picked;
        paint();
      }));
    });
    if (summary) summary.textContent = `${build.name} · ${mutator.name}`;
  }

  /** Writes the chosen pair into the run's modifier object, on top of the card defaults. */
  function apply(mods) {
    build.apply(mods);
    mutator.apply(mods);
    return mods;
  }

  return {
    paint,
    apply,
    /** Used by the gravy boat on the counter: the props and the chips are two views of one state. */
    cycleBuild() {
      build = BUILDS[(BUILDS.indexOf(build) + 1) % BUILDS.length];
      paint();
      return build;
    },
    get build() {
      return build;
    },
    get mutator() {
      return mutator;
    },
    get label() {
      return `${build.name} · ${mutator.name}`;
    },
  };
}
