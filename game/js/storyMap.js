// The run's numbers and its three acts, in one place so the tuning is readable at a glance.

export const RUN = {
  lanes: [-2.4, 0, 2.4],
  // He stands still until the player asks: no run-up on the first frame of a run.
  startSpeed: 0,
  maxSpeed: 24,
  escapeMetres: 1200,
  lives: 3,
  laneEase: 13,
  dashTime: 0.42,
  dashCooldown: 3.2,
  dashBoost: 1.75,
  invulnerable: 1.35,
};

export const TURKEY = {
  jump: 8.9,
  gravity: -26,
  slideTime: 0.62,
  hitRadius: 0.55,
};

// Free control: the player drives the throttle and the turn. Nothing pushes Kip forward, and
// releasing the throttle coasts him to a stop inside DRIVE.release seconds.
export const DRIVE = {
  // Slower than the cook's sprint on purpose: full throttle is fast, but it is not a free pass, and
  // the last three hundred metres should feel like a decision every second.
  start: 11,
  max: 24,
  reverse: 10,
  accel: 10.5,
  brake: 18,
  release: 0.35,
  turn: 3.2,
  floor: 5,
  halfWidth: 11,
};

// The field: a 24 m wide strip of farm that runs 1200 m to the gate, hedged on both sides.
export const FIELD = {
  halfWidth: 11,
  length: 1200,
  hedgeHeight: 1.9,
};

// Bush patches: the only cover in the run, and the only thing that breaks Silas's line of sight.
export const BUSH = {
  firstPatch: 45,
  patchMin: 40,
  patchMax: 70,
  countMin: 3,
  countMax: 5,
  radius: 1.6,
  hiddenSpeed: 1.4,
  camBack: 3.2,
};

// Silas seeks: a sight cone, hearing radii, a remembered spot, and the catch that ends it.
export const SEEK = {
  startBack: 40,
  sight: 24,
  cone: Math.PI * (70 / 180),
  hearRun: 20,
  hearSneak: 4,
  hearPop: 26,
  hearGobble: 30,
  searchSpeed: 5.2,
  chaseSpeed: 7.4,
  // He cannot outrun a bird at full tilt, so he takes the wide line when Kip is slow, and spends his
// sprint to cut across the nose when Kip is fast. When Kip is not sprinting and Silas
  // is behind him, he runs to a spot beyond and to one side of Kip, then turns and comes back at him.
  cutSpeed: 8.4,
  cutMaxSpeed: 9,
  cutTrigger: 5,
  cutSwing: 9,
  cutAhead: 16,
  cutSide: 4,
  cutArrive: 2,
  cutTime: 6,
  cutCooldown: 4,
  // He cannot hold a bird's pace, but he can spend a sprint: 36 m/s on the straight to get back on
  // the tail, and one committed 1.8 s burst at 40 to plant himself 2.5 m off the road ahead.
  sprintSpeed: 36,
  sprintAt: 12,
  track: 120,
  cutFastSpeed: 40,
  cutFastLead: 1.8,
  cutFastPlant: 2.5,
  cutFastCd: 8,
  cutFastMin: 20,
  // When he is behind and Kip is running, all he can do is stay on the tail; the callout is the tell.
  tailWarn: 26,
  fixTime: 6,
  searchPause: 4,
  // A catch throws Kip clear, staggers Silas back, and leaves him searching before he can start again.
  catchRadius: 1.5,
  clearBack: 12,
  catchGrace: 2,
  staggerBack: 5,
  recover: 3.2,
  afterCatchSweep: 2.5,
  throwEvery: 2.1,
  throwRange: 12,
  lead: 0.32,
};

export const CHASE = {
  startGap: 9,
  decay: 0.34,
  cornGap: 0.5,
  hitGap: 2.9,
  gobbleGap: 0.3,
  gobbleCooldown: 4.5,
  caughtAt: 0.2,
};

export const SCORE = {
  perMetre: 1,
  corn: 25,
  parry: 120,
  gobble: 150,
  nearMiss: 15,
  bossHit: 400,
  bossKill: 2500,
};

// Four gates stand across the field, one every two hundred and fifty metres, and each one has a cook
// behind it. A duel is a stagger loop: read the telegraph, answer it (parry a cleave, move out of a
// charge), and every third answer opens the boss up for a gobble. The gates are where the run changes
// gear, so the later two are the shortest reads and the least breathing room in the game.
export const BOSSES = [
  {
    id: 'block',
    gate: 250,
    name: 'THE BUTCHER’S BLOCK',
    sub: 'Gate 1 · nine metres of bad temper',
    // The teaching gate: one cleaver, a long telegraph, two answers to open him and a slow breath
    // between swings. A player who has never parried anything should clear this on their first try.
    hp: 2,
    warn: 1.85,
    gap: 7.8,
    staggerNeed: 2,
    staggerTime: 5.0,
    cooldown: 2.1,
    attacks: ['cleave', 'cleave', 'charge'],
    line: '“Nobody leaves my kitchen.”',
    card: {
      kicker: 'STAGE 1 · THE FIRST ATTEMPT',
      title: 'THE BUTCHER’S BLOCK',
      line: 'This is how he tried it in the barn: one hand on the cleaver, one on the pot of oil. The bird jumped, the pot went over, the barn went up. He has been shouting about it ever since.',
    },
    outro: 'The block is broken. Through the smoke, a man with a burnt hat is picking himself up and pretending that was the plan.',
    defeat: 'He got his hands on the bird. The pot was still hot. Nobody is going to hear about this one.',
    armor: { name: 'Turkey Armour', note: '+1 life, and the first hit of every duel is shrugged off' },
    skill: { id: 'beakRush', name: 'Beak Rush', note: 'a gobble during a stagger lands twice' },
  },
  {
    id: 'baster',
    gate: 500,
    name: 'THE BASTER',
    sub: 'Gate 2 · the man with the ladle',
    hp: 3,
    warn: 1.0,
    gap: 8.4,
    staggerNeed: 3,
    staggerTime: 3.8,
    cooldown: 1.25,
    attacks: ['cleave', 'charge', 'cleave', 'charge'],
    line: '“You are going in the oven whole.”',
    card: {
      kicker: 'STAGE 2 · THE SECOND ATTEMPT',
      title: 'THE BASTER',
      line: 'The ladle didn’t work. The net didn’t work. The second ladle didn’t work. So he brought the baster, the gravy and a folding chair, and he has thought about this for a week.',
    },
    outro: 'The Baster is down in his own gravy. Silas is already shouting the next plan from somewhere behind the bales.',
    defeat: 'The baster lands. Kip goes in the pan, and Silas starts telling everyone he planned it from the barn.',
    armor: { name: 'Gravy Plate', note: 'one more life, and hits stop shoving you so far' },
    skill: { id: 'wattleWard', name: 'Wattle Ward', note: 'the parry window is wider and opens sooner' },
  },
  {
    id: 'silas',
    gate: 750,
    name: 'SILAS CRUMB, GRAND REDUCTION',
    sub: 'Gate 3 · the chef himself',
    // The hat comes off here: a shorter read than anything before it, and he stops waiting between
    // attempts. The player has three hundred metres of corn left to be glad about that.
    look: 2,
    hp: 4,
    warn: 0.9,
    gap: 9.0,
    staggerNeed: 3,
    staggerTime: 3.2,
    cooldown: 1.0,
    attacks: ['cleave', 'charge', 'charge', 'cleave'],
    line: '“I have been waiting all night for this.”',
    card: {
      kicker: 'STAGE 3 · THE LAST ATTEMPT',
      title: 'SILAS CRUMB, GRAND REDUCTION',
      line: 'The hat has come off. That is how you know he means it. Everything that went wrong in the barn, he is going to fix right here, with a cleaver, in front of the whole field.',
    },
    outro: 'Silas Crumb is on his knees in his own cornfield. He is not done shouting. He is done standing.',
    defeat: 'The last attempt lands. The oven light comes on, and somewhere a hat is placed back on a head, very gently.',
    armor: { name: 'The Golden Baster', note: 'two more lives, and Overdrive starts full in a duel' },
    skill: { id: 'allOut', name: 'All-Out Carve', note: 'a stagger lasts longer and every gobble lands twice' },
  },
  {
    id: 'reduction',
    gate: 1000,
    name: 'SILAS CRUMB, SECOND HELPING',
    sub: 'Gate 4 · the last two hundred metres',
    // The wall before the portal. Everything he had, twice, with the shortest read in the game and
    // almost no pause: this is the fight the run has been paid for.
    look: 2,
    hp: 6,
    warn: 0.72,
    gap: 9.8,
    staggerNeed: 4,
    staggerTime: 2.7,
    cooldown: 0.72,
    attacks: ['cleave', 'charge', 'charge', 'cleave', 'charge'],
    line: '“Two hundred metres. That is a starter, that is.”',
    card: {
      kicker: 'STAGE 4 · THE LAST TWO HUNDRED',
      title: 'SILAS CRUMB, SECOND HELPING',
      line: 'He has been saving this one. The hat is already off, the apron is already ruined, and he has decided the field itself is going to watch him do it.',
    },
    outro: 'He is down on the gate line with the cleaver still in his hand, explaining to nobody that the bird was basted first.',
    defeat: 'The second helping lands. The oven door closes, and the last thing Kip sees is a hat being put on very carefully.',
    armor: { name: 'The Oven Door', note: 'one more life, and every parry refunds a dash' },
    skill: { id: 'lastCarve', name: 'Last Carve', note: 'a perfect parry opens him for two gobbles' },
  },
];

// What Silas says. He talks to the bird, to himself, and occasionally to the hat. Every line is one
// he would say out loud in a field at night with nobody watching, which is the whole joke.
export const SILAS_LINES = {
  spot: [
    'GET IN MY OVEN, DIRTY BIRD!',
    'I am going to pluck you and baste you!',
    'Come back here, you delicious idiot!',
    'I have been marinating since Tuesday!',
    'That is MY bird!',
    'You will go in the good pan!',
  ],
  search: [
    'Where’d you go, you beautiful bird?',
    'I’ve lost him. Again.',
    'He was right here. I felt him.',
    'Should have gone into accounting.',
    'Baste first. Questions later.',
    'I am a very patient man. Ask anyone.',
  ],
  catch: [
    'GOTCHA! Oh no. Oh no, you wriggly little—',
    'I am going to pluck you and baste you!',
    'Sorry about this. Not that sorry.',
    'This is going to look incredible on a plate.',
  ],
  watching: [
    'I’m not even trying yet, bird.',
    'I’ve got a hat for the occasion!',
    'Take your time. I’ll be here.',
    'Twelve hundred metres? In this hat?',
    'It’s a pilgrim hat. It’s for the holiday.',
    'I named him Gerald. Gerald the turkey.',
  ],
  plan: [
    'This one is a machine. Machines are better than hands.',
    'The corn cannon is going to work. I have drawn it on a napkin.',
    'Nobody respects a man with one hat and three plans.',
    'I have thought about this bird more than I have thought about anything.',
    'Every plan is a good plan until it is on fire.',
  ],
  fire: [
    'Burn it! Burn the whole barn, I don’t care!',
    'I can cook him in the field! It’s the same thing!',
    'Smoke him out! That is a chef thing to do!',
    'The hat is on fire. The HAT IS ON FIRE.',
    'We are going to need a new barn. And a new hat.',
    'That is coming out of my wages. I don’t get wages.',
  ],
  // The gate reward: he has just handed a bird a piece of his kitchen and he cannot believe it.
  reward: [
    'Keep it! It was a spare hat anyway!',
    'That is MY armour. I was marinating in that.',
    'You cannot eat an apron, bird. I have tried.',
    'I hope it fits. It will not fit.',
    'Take the whole kitchen while you are at it.',
    'That was the good hat. That was the GOOD hat.',
  ],
  // His own cleaver, turned around on him. He takes this personally.
  hit: [
    'Ow! My own cleaver! That is not fair!',
    'That was a very expensive hat to hit.',
    'I felt that in my teeth.',
    'You bounced my blade back at me. Rude.',
    'Not the face! The face is on the label!',
    'That is coming out of my face.',
  ],
  // The bird gets away. He is not going to handle this well.
  escape: [
    'COME BACK! I have a hat and no plan!',
    'You can keep the field! I never liked the field!',
    'Twelve hundred metres, and he is gone. GONE.',
    'Nobody tell the oven about this.',
    'I will find you. I have a napkin with your name on it.',
    'Enjoy your freedom! It is dry and it has no gravy!',
  ],
  win: [
    'Fine! FINE. Take the hat.',
    'I wasn’t ready. I had a hat on.',
    'You’re still going in the oven. Later. In the oven. Later.',
  ],
};

// The call: every telegraph asks for a short sequence of moves, in order. The length grows with each gate
// broken and each phase of a duel, and the beat shrinks a little with it, so the same four buttons get
// harder to answer without ever asking for a new one.
export const COMBO = {
  tokens: ['up', 'left', 'down', 'right'],
  baseLength: 2,
  maxLength: 6,
  // Extra tightening per gate already broken, as a fraction of the note. 5% a gate keeps the last gate
  // readable at six notes on a pad while still being a real rhythm.
  tighten: 0.05,
};

// Fire is the reason the run exists: Kip kicked clear of the pot, the oil went over, and the barn went
// with it. Two clocks hang off that — the one on the building he starts in, and the one on every hedge
// he hides in, because the man outside has a lantern and no patience.
export const FIRE = {
  barn: {
    // Thirty metres of barn is about three and a half seconds at throttle. Twelve seconds in total is
    // three times what the room needs, so a player who fumbles the controls still gets out, and anyone
    // who stands still is burned out of it.
    ignite: 2.2, // seconds of quiet before the first flame: the run starts, then the kitchen goes
    grace: 8.5, // seconds of burning before it is unsurvivable
    warn: 0.55, // fraction of the grace when he is first told to move
    trail: 1.5, // seconds between the wall fires that chase him out
    life: 8, // how long each wall fire burns
  },
  bush: {
    // Cover is a breath, not a bed: five and a half seconds is long enough to let him walk past and
    // short enough that hiding is never a safe place to wait out the clock.
    hold: 5.5, // seconds hidden before the hedge goes up under him
    warn: 2.4, // when the match is struck, so there is time to leave
    life: 9, // how long the burning hedge stays lit
  },
};

// Silas never runs out of plans. Each act is his latest machine, announced with a name and a boast and
// quietly doomed before it starts — the Coyote's blueprint, the doctor's newest egg. The plan is what he
// is muttering about, and it changes with the ground, so the chase is a series of schemes that fail.
export const SCHEMES = [
  {
    act: 0,
    name: 'THE OVEN EXPRESS',
    boast: 'One pot of oil, one open door, one bird that cannot fly fast enough.',
    fail: 'The pot went over instead.',
  },
  {
    act: 1,
    name: 'THE CORN CANNON',
    boast: 'A cook in every row, a cleaver in every clump. He cannot dodge a field.',
    fail: 'He dodged the field.',
  },
  {
    act: 2,
    name: 'THE FORKED TRAP',
    boast: 'Two paths, both of them mine. This is what they call a funnel.',
    fail: 'He lost the map to his own trap.',
  },
  {
    act: 3,
    name: 'THE GRAND REDUCTION',
    boast: 'The last machine. It is a hat. The hat has a plan.',
    fail: 'The hat is on fire again.',
  },
];

// Kip's side of it: the bird has been doing this long enough to be rude about it. Short, smug, never
// more than one line at a time, and always the same joke — he is not even out of breath.
export const KIP_LINES = {
  dodge: ['BEEP BEEP', 'NICE TRY, CHEF', 'TOO SLOW', 'WAS THAT THE PLAN?', 'YOU ALMOST HAD ME. YOU DIDN’T.'],
  parry: ['BONK', 'RIGHT BACK AT YOU', 'CHEF’S SPECIAL', 'KEEP IT'],
  plan: ['OH, A NEW PLAN', 'HE’S DOING THE THING AGAIN', 'I’LL WAIT'],
  win: ['NEW PLAN, SAME HAT', 'I’LL TAKE THAT'],
};

// How hard Silas is trying, by how many gates Kip has broken. Tier 0 is the teaching stretch: he
// stands in the field and shouts, because the first two hundred metres should be about learning to
// drive the bird, not about losing to a man with a cleaver.
export const SILAS_TIERS = [
  { name: 'not trying', speed: 2.4, chase: 4.2, throwEvery: 99, armed: false, catch: false },
  { name: 'walking the field', speed: 5.2, chase: 7.4, throwEvery: 7.5, armed: true, catch: true },
  { name: 'angry', speed: 6.1, chase: 8.6, throwEvery: 5.6, armed: true, catch: true },
  { name: 'done with you', speed: 7.0, chase: 9.6, throwEvery: 4.2, armed: true, catch: true },
];

// The oven turn is a short commitment, not a safe button: start it early enough that the dial
// finishes before the oven reaches Kip, and Silas must be unaware or only searching, not watching.
export const TURN = {
  window: 0.72,
  reward: 180,
  gap: 0.8,
  noise: 1.1,
};

export const ACTS = [
  {
    // Thirty metres of barn: the opening, not a chapter, so no pantry draft happens here.
    name: 'The Barn',
    start: 0,
    end: 30,
    floor: 'wood',
    fog: 0x4a2a20,
    fogDensity: 0.014,
    verge: 0x2a1a12,
    sky: 0x1b110c,
    props: 'kitchen',
    draft: false,
  },
  {
    name: 'The Dirt Cornfield',
    start: 30,
    end: 400,
    floor: 'straw',
    fog: 0x6b5c33,
    fogDensity: 0.0085,
    verge: 0x3c3a1c,
    sky: 0x3a2a18,
    props: 'courtyard',
  },
  {
    name: 'The Forked Courtyard',
    start: 400,
    end: 800,
    floor: 'straw',
    fog: 0x5b4a33,
    fogDensity: 0.011,
    verge: 0x3e3a1c,
    sky: 0x2f2a1a,
    props: 'courtyard',
  },
  {
    name: 'The Autumn Timberline',
    start: 800,
    end: 1200,
    floor: 'stone',
    fog: 0x2a2a44,
    fogDensity: 0.013,
    verge: 0x232a1c,
    sky: 0x141428,
    props: 'timberline',
  },
];

// The cornfield: standing rows the length of the run, and the spots where Silas breaks out of them.
export const CORN = {
  fieldStart: 30,
  // Three bursts, all while there is still corn standing either side of the lane.
  ambushAt: [140, 380, 620],
  sway: 0.3,
};

export function actIndexAt(distance) {
  for (let index = ACTS.length - 1; index >= 0; index -= 1) {
    if (distance >= ACTS[index].start) return index;
  }
  return 0;
}

export function actAt(distance) {
  return ACTS[actIndexAt(distance)];
}

export const SPAWN = {
  rowGapMin: 17,
  rowGapMax: 25,
  horizon: -85,
  // Recycle a prop once it is this far behind Kip. The camera sits about six metres back and looks
  // forward, so anything past eight is already out of frame and only costs a matrix write.
  despawn: 8,
  ovenChance: 0.42,
  hayChance: 0.3,
  lowKnifeChance: 0.28,
  cornChance: 0.55,
  thrownEvery: 7.5,
};

export const CAMERA = {
  back: 6.3,
  height: 2.6,
  // Under the barn's 4.4 m ceiling a tall camera fills the top of the frame with planks, so the
  // opening act runs a lower rig that lifts as he clears the door.
  barnHeight: 2.1,
  lookAhead: 7.0,
  lookHeight: 1.3,
  fov: 62,
  swoop: 0.75,
  // Exponential follow rates. Higher is tighter; these are frame-rate independent. The heading is
  // still the loosest of the three, because it is the one thing that should smooth a turn rather
  // than report it; the body and the aim sit almost rigidly on top of it so he cannot slide off his
  // mark in the frame while the lens is catching up.
  headingLambda: 17,
  posLambda: 34,
  lookLambda: 30,
  // Lead the heading by this fraction of a hard turn, in seconds. Without it the heading follow
  // settles a steady angle behind a held turn and the camera reads as trailing around the outside
  // of every corner; with too much the frame swings past him when the turn is released.
  turnLead: 0.05,
  // Duplicate smoothing on the height only: a bob or a hop should not lift the whole frame.
  heightLambda: 10,
  // Extra metres of standoff per m/s, so speed reads as the frame opening up.
  speedPull: 0.05,
};
