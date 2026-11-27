// The run's numbers and its three acts, in one place so the tuning is readable at a glance.

export const RUN = {
  lanes: [-2.4, 0, 2.4],
  startSpeed: 13,
  maxSpeed: 30,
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
};

export const ACTS = [
  {
    name: 'The Kitchen',
    start: 0,
    end: 400,
    floor: 'wood',
    fog: 0x6b3a30,
    fogDensity: 0.011,
    verge: 0x3a2214,
    sky: 0x2a1420,
    props: 'kitchen',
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
  back: 5.7,
  height: 2.8,
  lookAhead: -9,
  lookHeight: 1.15,
  fov: 62,
  swoop: 0.75,
};
