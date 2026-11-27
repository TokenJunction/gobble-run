// Pantry Protocol: between acts the world drops to a slow crawl and the chef's pantry offers three
// cards. Each one is a single, legible modifier with a lifetime — no stacking rules to explain.

export const CARDS = [
  {
    id: 'featherweight',
    name: 'Featherweight',
    text: 'One more life. The oven can have it back.',
    apply: (mods) => {
      mods.extraLife += 1;
    },
  },
  {
    id: 'corn',
    name: 'Corn Whisperer',
    text: 'Every ear is worth double, and pushes the chef back further.',
    apply: (mods) => {
      mods.cornValue = 2;
      mods.cornGap = 1.7;
    },
  },
  {
    id: 'luck',
    name: 'Serrated Luck',
    text: 'Blade-bounce is twice as forgiving to aim.',
    apply: (mods) => {
      mods.parrySpread = 2;
    },
  },
  {
    id: 'panic',
    name: 'Panic Bloom',
    text: 'Panic Burn recharges in less than half the time.',
    apply: (mods) => {
      mods.dashCooldown = 0.42;
    },
  },
  {
    id: 'mercy',
    name: "Chef's Mercy",
    text: 'Silas starts the act further back, and stays put a moment longer.',
    apply: (mods) => {
      mods.mercy = 3.2;
    },
  },
  {
    id: 'slick',
    name: 'Slick Feet',
    text: 'Kip changes lane a third faster.',
    apply: (mods) => {
      mods.laneEase = 1.35;
    },
  },
];

/** Picks three cards the run has not offered yet, reshuffling only when the deck runs dry. */
export function drawCards(taken, random = Math.random) {
  const pool = CARDS.filter((card) => !taken.includes(card.id));
  const source = pool.length >= 3 ? pool : CARDS.slice();
  const shuffled = source.slice();
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled.slice(0, 3);
}

export function createDraft(document) {
  const screen = document.getElementById('draft');
  const holder = document.getElementById('draft-cards');
  let onPick = null;
  let offered = [];
  let highlighted = 0;

  function paint() {
    [...holder.children].forEach((node, index) => {
      node.style.borderColor = index === highlighted ? 'var(--gold)' : '';
      node.style.background = index === highlighted ? 'rgba(255, 179, 71, 0.12)' : '';
    });
  }

  function choose(index) {
    const card = offered[index];
    if (!card) return;
    // Capture the handler first: hide() clears it, so checking afterwards silently ate the pick.
    const handler = onPick;
    hide();
    if (handler) handler(card);
  }

  function show(cards, handler) {
    offered = cards;
    highlighted = 0;
    onPick = handler;
    holder.textContent = '';
    cards.forEach((card, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card';
      button.innerHTML = `<span class="num">${index + 1}</span><h3>${card.name}</h3><p>${card.text}</p>`;
      button.addEventListener('click', () => choose(index));
      holder.append(button);
    });
    paint();
    screen.hidden = false;
  }

  function hide() {
    screen.hidden = true;
    onPick = null;
  }

  /** Arrow keys move the highlight, 1–3 or Enter pick, so the draft works without a mouse. */
  function handleKey(event) {
    if (screen.hidden) return false;
    if (event.key === '1' || event.key === '2' || event.key === '3') {
      choose(Number(event.key) - 1);
      return true;
    }
    if (event.key === 'ArrowRight') {
      highlighted = (highlighted + 1) % Math.max(1, offered.length);
      paint();
      return true;
    }
    if (event.key === 'ArrowLeft') {
      highlighted = (highlighted + offered.length - 1) % Math.max(1, offered.length);
      paint();
      return true;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      choose(highlighted);
      return true;
    }
    return false;
  }

  return { show, hide, handleKey, get isOpen() { return !screen.hidden; } };
}
