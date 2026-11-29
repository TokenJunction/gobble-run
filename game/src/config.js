// Fowl Protocol: Kitchen Zero — every tuning number and colour, in one place.
// The playfield is a fixed 1280x720 logical area that the renderer scales to the window,
// so nothing below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 600 };

/** The simulation's fixed step: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const RUN = {
  startSpeed: 340,
  accelPerMeter: 0.55,
  maxSpeed: 760,
  /** The barn door: reach this many metres and the turkey is free. */
  goal: 600,
  pixelsPerMeter: 30,
};

export const PLAYER = {
  x: 232,
  width: 58,
  height: 74,
  slideHeight: 30,
  jumpVelocity: -890,
  gravity: 2650,
  slideSeconds: 0.52,
  invulnerable: 1.4,
};

export const LIVES = 3;

export const OVEN = { width: 118, height: 104 };
/** A carving knife flies at standing-head height: jump over it or slide under it. */
export const KNIFE = { width: 96, height: 28, heightAboveGround: 86 };
export const CORN = { width: 34, height: 46, points: 25 };

export const SPAWN = {
  firstDelay: 1.1,
  baseInterval: 1.35,
  tightenPerMeter: 0.0008,
  minInterval: 0.66,
  cornBase: 2.1,
  cornJitter: 1.3,
  /** Nothing new spawns within this many pixels of an obstacle still approaching. */
  clearance: 300,
};

export const PALETTE = {
  backdrop: '#140f0e',
  wall: '#3b2a25',
  tile: '#493430',
  grout: '#2b1e1b',
  cabinet: '#5b392b',
  cabinetEdge: '#7c5039',
  floorA: '#6d4a35',
  floorB: '#7d5940',
  steel: '#3d434c',
  steelLight: '#59616d',
  heat: '#f08a3c',
  heatDeep: '#c8501f',
  corn: '#f2c94c',
  cornShade: '#c99a2e',
  husk: '#6fae4f',
  feather: '#8a5230',
  featherLight: '#b06a3c',
  featherDark: '#5f3620',
  tail: ['#a0522d', '#d2691e', '#e8a33c'],
  skin: '#c9d2e3',
  wattle: '#e5534b',
  beak: '#f0a63c',
  farmerShirt: '#a63b34',
  farmerOveralls: '#3f5d7a',
  straw: '#d8b45c',
  strawDark: '#a8873c',
  panel: 'rgba(18, 12, 11, 0.86)',
  panelEdge: 'rgba(240, 160, 90, 0.35)',
  text: '#f6efe6',
  muted: '#b9a99a',
  good: '#8fd07a',
  bad: '#ef6b5b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Best distance, kept in this browser only. */
export const BEST_KEY = 'fowl-protocol.best';
