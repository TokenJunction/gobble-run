// Fowl Protocol: Kitchen Zero — the run itself. Boot builds the world once, the loop is fixed-step
// with a scaled clock (hitstop and slow motion are the same lever), and every subsystem is handed
// the same small state object. Nothing in the frame path allocates.

import * as THREE from '../vendor/three.module.min.js';
import { createAtlas, createSky, MODES, TILES } from './palette.js';
import { createPerfGovernor } from './perfGovernor.js';
import { createFeel } from './feel.js';
import { createAudio } from './audioSynth.js';
import {
  ACTS,
  RUN,
  TURKEY,
  CHASE,
  SCORE,
  CAMERA,
  DRIVE,
  FIELD,
  BUSH,
  SEEK,
  CORN,
  actAt,
  BOSSES,
  SILAS_TIERS,
  SILAS_LINES,
  KIP_LINES,
  SCHEMES,
  COMBO,
  FIRE,
} from './storyMap.js';
import { BossDuel, createBossRig } from './bossFight.js';
import { createGamepad } from './gamepad.js';
import { createFireFX } from './fireFX.js';
import { createSceneFlash } from './sceneFlash.js';
import { createSkyDressing } from './skyDressing.js';
import { createDodgeCombo, callFor } from './dodgeCombo.js';
import { createStance } from './stanceSystem.js';
import { createInkPass } from './inkPass.js';
import { createLighting } from './lightingEngine.js';
import { createPhysics } from './physicsWorld.js';
import { createTurkey } from './turkeyRig.js';
import { createChef } from './farmerAI.js';
import { createField } from './freeField.js';
import { createSabotage } from './sabotageSystem.js';
import { createCornField, clumpNear } from './cornField.js';
import { createBarn } from './barnInterior.js';
import { createDeadEnds } from './deadEnds.js';
import { createBossArena } from './bossArena.js';
import { drawCards, createDraft } from './pantryDraft.js';
import { createKillCam } from './killCamBuffer.js';
import { createHud } from './diegeticHud.js';
import { createCountertop, TEMPS } from './countertopCustomizer.js';
import { createCustomization } from './customization.js';
import { createParticles } from './particles.js';
import { CombatMomentumController } from './combatMomentum.js';

window.addEventListener('error', (event) => {
  window.__shotError = String((event.error && event.error.stack) || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  window.__shotError = String((event.reason && event.reason.stack) || event.reason);
});

const canvas = document.getElementById('stage');
const hud = createHud(document);
const feel = createFeel();
const audio = createAudio();
const killCam = createKillCam(180);
// A pad speaks the keyboard's language, so every screen works with it, including the draft and pause.
// The 16-bit scene cut, and the weather that changes with every scene.
const flash = createSceneFlash(document);
const gamepad = createGamepad(() => {
  hud.hint('Controller connected · A flutter · X parry · Y gobble · B panic burn · RT slide · Start pause', 7000);
  hud.status('Controller connected');
});

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.96;
renderer.outputColorSpace = THREE.SRGBColorSpace;
// The frame is drawn onto paper: every render goes through the ink pass.
const ink = createInkPass(renderer);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(ACTS[0].fog, ACTS[0].fogDensity);
scene.background = new THREE.Color(ACTS[0].sky);

const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 320);
camera.position.set(0.8, 3.4, 5.6);
camera.lookAt(0, 1.0, -6.4);

const atlas = createAtlas(renderer);

// The launch quality the device probe chose, and every step the governor takes after it. Resolution,
// shadows, shadow-map size and the particle budget move together, so a phone steps down in one go
// rather than keeping a full-size shadow map on top of a half-size frame buffer.
let qualityTier = null;
let lighting = null;
// Declared before the governor: its quality callback can fire during construction.
let particles = null;
let fire = null;
function applyQuality(tier) {
  qualityTier = tier;
  renderer.shadowMap.enabled = !!tier.shadows;
  if (lighting) lighting.setShadow(tier.shadows, tier.shadowMapSize);
  if (particles) particles.setScale(tier.particleScale);
  document.body.dataset.quality = tier.id;
}
const governor = createPerfGovernor(renderer, { onQuality: applyQuality });

const fieldMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.96,
  emissive: 0x160e08,
  emissiveIntensity: 1,
});

fieldMaterial.map = atlas.tile(TILES.straw, 26, 300);
// The ground never scrolls: Kip moves across it, and the texture offset follows him.
const ground = new THREE.Mesh(new THREE.PlaneGeometry(46, FIELD.length + 240), fieldMaterial);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.03, -FIELD.length / 2);
ground.receiveShadow = true;
scene.add(ground);

const sky = createSky();
scene.add(sky.mesh);
const dress = createSkyDressing(scene);
const fieldColors = [0x8a5a38, 0x7d6a3a, 0x42425a];
// One painted sky per act, so the field changes weather as well as ground. The fourth entry matters:
// without it the timberline fell back to the barn's warm dusk and the night act had no night in it.
const skyGradients = {
  0: ['#26101c', '#5a2620', '#8a4526'],
  1: ['#1a2030', '#463a2a', '#7d5730'],
  2: ['#070a16', '#161d33', '#332a44'],
  3: ['#04050e', '#0b1130', '#2b2150'],
};

lighting = createLighting(scene);
lighting.setShadow(!!qualityTier?.shadows, qualityTier?.shadowMapSize ?? 1024);
const GRADES = [
  [[1.06, 0.96, 0.86], [0.82, 0.78, 0.9]],   // barn: lamplight and smoke
  [[1.06, 1.0, 0.88], [0.86, 0.93, 0.96]],   // cornfield: low gold, blue-green shade
  [[1.04, 0.99, 0.9], [0.82, 0.88, 1.04]],   // courtyard: ochre light, steel shade
  [[0.98, 0.99, 1.04], [0.8, 0.84, 1.08]],   // timberline: cold light, deep blue shade
];

/** A soft contact shadow: paper cutouts need a smudge under them or they float. */
function blobShadow(size = 1.1) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gradient.addColorStop(0, 'rgba(26,16,10,0.5)');
  gradient.addColorStop(0.55, 'rgba(26,16,10,0.22)');
  gradient.addColorStop(1, 'rgba(26,16,10,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size * 1.15),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, opacity: 0.95 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  mesh.renderOrder = 1;
  return mesh;
}

const kip = createTurkey(atlas);
scene.add(kip.root);
const chef = createChef(atlas);
chef.root.add(blobShadow(1.15));
kip.root.add(blobShadow(1.05));
scene.add(chef.root);

// The gate bosses, their duel state machine, the ring that telegraphs a strike, and the plate Kip
// picks up off the first one.
const bossRig = createBossRig(atlas);
// A single warm light for the title card, so the cook in the hat is not a silhouette in the back of
// the kitchen. It is only ever on while he is standing there.
const cameoLight = new THREE.PointLight(0xffc98a, 0, 16, 2);
cameoLight.position.set(3.9, 3.4, -4.4);
scene.add(cameoLight);
bossRig.root.add(blobShadow(1.35));
scene.add(bossRig.root);
const duel = new BossDuel();
// The fight's rhythm game: a short call of moves to answer inside each telegraph.
const combo = createDodgeCombo();
// Stances and ki: the Nioh half of the fight. Low is quick and cheap, high hits hard and costs.
const stance = createStance();
const DASH_KI = 12;
const GOBBLE_KI = 10;
// The gobble's debt: each one waits longer and pays less, until the bird stops leaning on it.
const GOBBLE_CD = [5, 10, 30, 45];
const warnRing = new THREE.Mesh(
  new THREE.RingGeometry(0.82, 1, 40),
  new THREE.MeshBasicMaterial({
    color: 0xff4a2a,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
);
warnRing.rotation.x = -Math.PI / 2;
warnRing.visible = false;
scene.add(warnRing);
const armourPlate = new THREE.Mesh(
  new THREE.BoxGeometry(0.6, 0.46, 0.14),
  new THREE.MeshStandardMaterial({ color: 0x9aa6b8, metalness: 0.62, roughness: 0.34 }),
);
armourPlate.position.set(0, 0.92, 0.42);
armourPlate.visible = false;
kip.root.add(armourPlate);
// Hedges, bush patches and the sight lines between them: one field, built once.
const roamField = createField(scene, atlas);

let sabotage = null;
let cornField = null;
let barn = null;
let deadEnds = null;
let arena = null;
let countertop = null;
let physics = null;
const custom = createCustomization(document);

// Two cameras, one of which the prism on the counter switches to.
const CAMERAS = [
  { name: 'Chase cam', height: 0, back: 0, look: 0 },
  { name: 'Tactical cam', height: 2.2, back: 1.5, look: -0.3 },
];
let camMode = 0;

// The title-to-chase swoop: one dolly, no cut.
let swoopT = 1;
let overClock = 0;
let frameIndex = 0;
let BASE_FOV = 60;
const swoopFrom = new THREE.Vector3();
const swoopLook = new THREE.Vector3();
const chaseLook = new THREE.Vector3();
const lookTmp = new THREE.Vector3();
const bossLook = new THREE.Vector3();
const pointerScreen = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
const combat = new CombatMomentumController();

/**
 * Silas talks to the bird, to the field and to the hat. One line at a time, never the same line twice
 * running, because a man muttering the same sentence over and over stops being funny and starts being
 * worrying.
 */
const lastMutter = {};
function silasMutter(kind) {
  const pool = SILAS_LINES[kind];
  if (!pool || !pool.length) return;
  let line = pool[Math.floor(Math.random() * pool.length)];
  if (pool.length > 1 && line === lastMutter[kind]) line = pool[(pool.indexOf(line) + 1) % pool.length];
  lastMutter[kind] = line;
  hud.mutter(line);
}

/**
 * Kip's half of the chase: the bird has been doing this for years and is rude about it. One line every
 * few seconds at most, so he is dry rather than chatty.
 */
let lastTaunt = -99;
function kipTaunt(kind) {
  const pool = KIP_LINES[kind];
  if (!pool || !pool.length) return;
  if (world.time - lastTaunt < 4.5) return;
  lastTaunt = world.time;
  hud.kipSay(pool[Math.floor(Math.random() * pool.length)]);
}

/** Phones buzz; desktops silently ignore it. */
function buzz(pattern) {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Unsupported or blocked by the browser: the game does not care.
  }
}

let touch = null;
let jumpBuffer = 0;
const motionQuery =
  typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

function storedSetting(key, fallback = false) {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
}

function storeSetting(key, value) {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // Private mode or a locked-down browser: the setting still applies for this run.
  }
}

let reducedMotion = storedSetting('fowl-reduced-motion', !!(motionQuery && motionQuery.matches));
let highContrast = storedSetting('fowl-high-contrast');
let largeUi = storedSetting('fowl-large-ui');
const NO_SHAKE = { x: 0, y: 0, roll: 0 };

function applyDisplaySettings() {
  document.body.classList.toggle('reduce-motion', reducedMotion);
  document.body.classList.toggle('high-contrast', highContrast);
  document.body.classList.toggle('ui-large', largeUi);
  hud.settings({ sound: audio.enabled, motion: reducedMotion, contrast: highContrast, scale: largeUi });
}

// Phones get swipe controls and a line telling them so; the desktop poster stays as it was.
if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) {
  document.body.classList.add('touch');
}

const portal = new THREE.Group();
const ring = new THREE.Mesh(
  new THREE.TorusGeometry(3.1, 0.32, 12, 40),
  new THREE.MeshStandardMaterial({ color: 0xffc46b, emissive: 0xff8a2a, emissiveIntensity: 2.2, roughness: 0.4 }),
);
portal.add(ring);
const veil = new THREE.Mesh(
  new THREE.CircleGeometry(3.0, 40),
  new THREE.MeshBasicMaterial({ color: 0xffe6b8, transparent: true, opacity: 0.55 }),
);
portal.add(veil);
portal.visible = false;
scene.add(portal);

const world = {
  screen: 'title',
  distance: 0,
  speed: RUN.startSpeed,
  vx: 0,
  throttle: 0,
  coastRate: DRIVE.start / DRIVE.release,
  heading: 0,
  turn: 0,
  fx: 0,
  fz: 0,
  bush: null,
  noise: null,
  silasFixX: 0,
  silasFixZ: 0,
  silasFixT: 0,
  silasStun: 0,
  silasSweep: 0,
  silasPhase: 'search',
  silasDeaf: 0,
  silasWinded: 0,
  silasCutFast: false,
  silasCutX: 0,
  silasCutZ: 0,
  silasSwingX: 0,
  silasSwingZ: 0,
  silasCutLeg: 0,
  silasCutT: 0,
  silasCutCd: 0,
  silasSide: 1,
  bot: null,
  lane: 1,
  x: 0,
  y: 0,
  vy: 0,
  airborne: false,
  sliding: false,
  slideT: 0,
  dashT: 0,
  dashCd: 0,
  gap: SEEK.startBack,
  lives: RUN.lives,
  score: 0,
  corn: 0,
  parries: 0,
  gobbles: 0,
  gobbleUses: 0,
  gobbleCd: 0,
  gobbleIdle: 0,
  bushed: [],
  near: 0,
  combo: 0,
  lifeSlots: RUN.lives,
  invuln: 0,
  parriedFlash: 0,
  act: 0,
  time: 0,
  settings: TEMPS[1],
  escaped: false,
  best: 0,
  suspicion: 0,
  stealthStatus: 'unseen',
  hidden: false,
  hidePrompt: false,
  sneaking: false,
  searching: false,
  turning: false,
  turnTimer: 0,
  turnTarget: null,
  turnPrompt: false,
  turnProgress: 0,
  turnCount: 0,
  bossActive: false,
  bossIndex: 0,
  nextBoss: 0,
  bossWinT: 0,
  bossesBeaten: 0,
  silasTier: 0,
  armourCharges: 0,
  rewardPending: null,
};

const BASE_MODS = {
  extraLife: 0,
  cornValue: 1,
  cornGap: 1,
  parrySpread: 1,
  parryStun: 0,
  dashCooldown: 1,
  mercy: 0,
  laneEase: 1,
  jump: 1,
  gravity: 1,
  dashBoost: 1,
  knifeSpeed: 1,
  rowGapScale: 1,
  scoreScale: 0,
  camBack: 0,
  // What the gates hand over: armour charges a duel, and the skills a cook drops when he falls.
  armorHits: 0,
  gobbleDamage: 1,
  staggerBonus: 0,
  parryWindow: 1,
};
const mods = { ...BASE_MODS };
const taken = [];

const pointer = new THREE.Vector2(0, 0);
const pointerNdc = new THREE.Vector2(0, 0);
const scratch = new THREE.Vector3();
const camBase = new THREE.Vector3();
// The rig's own heading, eased toward Kip's. Turning rotates the frame around him instead of sliding
// the camera sideways after him, which is the difference between a chase cam and a drunken one.
let camHeading = 0;
let clock = 0;
let dyingTimer = 0;
let replayT = 0;
let last = performance.now();
let running = false;
let simulating = false;

const draft = createDraft(document);
const photoTag = document.createElement('div');
photoTag.textContent = 'PHOTO MODE · P to run on';
photoTag.style.cssText =
  'position:fixed;left:50%;bottom:1.4rem;transform:translateX(-50%);font:0.7rem/1 ui-monospace,monospace;' +
  'letter-spacing:0.28em;text-transform:uppercase;color:#ffd08a;opacity:0;transition:opacity 0.3s;pointer-events:none;z-index:30';
document.body.append(photoTag);

function fileHref(name) {
  return name;
}

/* ------------------------------------------------------------------ world setup */

function applyAct(index) {
  const act = ACTS[index];
  scene.fog.color.setHex(act.fog);
  scene.fog.density = act.fogDensity;
  scene.background.setHex(act.sky);
  fieldMaterial.color.setHex(fieldColors[index] ?? fieldColors[0]);
  const gradient = skyGradients[index] ?? skyGradients[0];
  sky.paint(gradient[0], gradient[1], gradient[2]);
  // Each act dresses its own sky: dust in the barn, a low sun and birds over the corn, stars, a moon and
  // fireflies over the timberline.
  if (dress) dress.setAct(index);
  // The plan changes with the ground: each act is the cook's newest machine.
  hud.plan(SCHEMES[index] ? SCHEMES[index].name : null);
  fieldMaterial.map = atlas.tile(TILES[act.floor], 26, 300);
  fieldMaterial.needsUpdate = true;
  lighting.apply(countertop ? countertop.mode : 'hearth', act);
  if (sabotage) sabotage.setAct(index);
  // The act's palette, split into a warm side and a shadow colour. This is the Paper Mario read: the
  // lit face of a shape drifts warm, the shadow side drifts into a colour, and neither one goes black.
  if (ink) ink.setGrade(GRADES[index]?.[0] ?? GRADES[0][0], GRADES[index]?.[1] ?? GRADES[0][1], 0.82);
  // Corn belongs to the field, not the whole run: it stops at the timberline's edge.
  cornField?.setVisible(index === 1 || index === 2);
}

function resetWorld() {
  audio.fuelStop(0.2);
  hud.fuelHide();
  world.distance = 0;
  world.speed = RUN.startSpeed;
  world.vx = 0;
  world.throttle = 0;
  world.ambushDone = [];
  world.coastRate = DRIVE.start / DRIVE.release;
  world.heading = 0;
  camHeading = 0;
  world.turn = 0;
  world.fx = 0;
  world.fz = 0;
  world.bush = null;
  world.noise = null;
  world.silasFixX = 0;
  world.silasFixZ = 0;
  world.silasFixT = 0;
  world.silasStun = 0;
  world.silasSweep = 0;
  world.silasPhase = 'search';
  world.silasDeaf = 0;
  world.silasWinded = 0;
  world.silasCutFast = false;
  world.silasCutX = 0;
  world.silasCutZ = 0;
  world.silasSwingX = 0;
  world.silasSwingZ = 0;
  world.silasCutLeg = 0;
  world.silasCutT = 0;
  world.silasCutCd = 0;
  world.silasSide = 1;
  // He watched the bird break for the gate: the chase starts with a fix, not a blind walk. Without it
  // he is forty metres back, outside his own twenty-four metre sight, and never rejoins the race.
  world.silasFixX = 0;
  world.silasFixZ = 0;
  world.silasFixT = SEEK.fixTime;
  world.bot = null;
  world.lane = 1;
  world.x = 0;
  world.y = 0;
  world.vy = 0;
  world.airborne = false;
  world.sliding = false;
  world.slideT = 0;
  world.dashT = 0;
  world.dashCd = 0;
  world.gap = SEEK.startBack;
  world.lives = RUN.lives;
  world.score = 0;
  world.barnT = 0;
  world.deathCause = null;
  flash.clear();
  dress.reset();
  world.barnTick = -1;
  world.barnWarned = false;
  world.barnTrailT = 0;
  world.barnTrailSide = 1;
  world.hideT = 0;
  world.hideWarned = false;
  if (fire) fire.clear();
  world.corn = 0;
  world.parries = 0;
  world.gobbles = 0;
  world.gobbleUses = 0;
  world.gobbleCd = 0;
  world.gobbleIdle = 0;
  world.bushed = [];
  stance.reset();
  world.near = 0;
  world.combo = 0;
  world.lifeSlots = RUN.lives;
  // A dodge from the last run must not pay the cheeky bonus on this one's first gobble.
  world.lastDodge = -99;
  world.invuln = 0;
  world.parriedFlash = 0;
  world.act = 0;
  world.time = 0;
  world.escaped = false;
  world.settings = countertop ? countertop.settings : TEMPS[1];
  world.suspicion = 0;
  world.stealthStatus = 'unseen';
  world.hidden = false;
  world.hidePrompt = false;
  world.sneaking = false;
  world.searching = false;
  world.turning = false;
  world.turnTimer = 0;
  world.turnTarget = null;
  world.turnPrompt = false;
  world.turnProgress = 0;
  world.turnCount = 0;
  world.bossActive = false;
  world.bossIndex = 0;
  world.nextBoss = 0;
  world.bossWinT = 0;
  world.countdown = 0;
  world.doorT = 1;
  world.inPocket = false;
  world.bossesBeaten = 0;
  world.silasTier = 0;
  world.armourCharges = 0;
  world.rewardPending = null;
  duel.end();
  combo.clear();
  world.comboDone = false;
  hud.callHide();
  bossRig.reset();
  cameoLight.intensity = 0;
  if (arena) arena.hide();
  warnRing.visible = false;
  armourPlate.visible = false;
  armourPlate.material.color.setHex(0x9aa6b8);
  armourPlate.material.metalness = 0.62;
  chef.root.visible = true;
  hud.boss(null);
  hud.bannerHide();
  kip.setVisible(true);
  document.body.classList.remove('spotted');

  Object.assign(mods, BASE_MODS);
  custom.apply(mods);
  combat.reset();
  taken.length = 0;
  if (sabotage) sabotage.setTuning({ rowGapScale: mods.rowGapScale, hazard: world.settings.hazard });
  hud.clearCallouts();
  if (particles) particles.clear();

  // The barn is a prologue, not an obstacle course: the first hazards wait out in the corn.
  if (sabotage) sabotage.reset(-CORN.fieldStart - 12);
  if (physics) {
    physics.knives.slice().forEach((knife) => physics.removeKnife(knife));
  }
  chef.reset(0);
  // He was in the barn with Kip when the pot went over, so he starts ahead of the bird, in the smoke,
  // walking toward the door the way a man walks when his hat is on fire. Kip has to get past him.
  chef.root.position.set(-2.2, 0, -8.5);
  killCam.reset();
  feel.reset();
  audio.resetParryScale();
  applyAct(0);
}

function startRun(options = {}) {
  resetWorld();
  world.screen = 'play';
  hud.show('play');
  if (barn) barn.reset();
  countertop.group.visible = false;
  chef.root.visible = true;
  audio.unlock();
  audio.bed(true);
  feel.setSlowmo(1);
  swoopT = 0;
  swoopFrom.copy(camera.position);
  swoopLook.set(1.7, 1.0, -5.6);
  if (!options.countdown) hud.hint(hintForScheme(world.controlScheme), 7000);
  photoTag.style.opacity = '0';
  // Ten seconds of head start, then the barn goes up behind him and Silas starts the chase. The doors
  // are already swinging open when the clock starts, so the field is in sight before the fire is.
  if (options.countdown) {
    world.countdown = HEAD_START;
    world.doorT = 0;
    countdownPaint(HEAD_START);
    document.getElementById('countdown')?.classList.add('on');
    hud.callout('TEN SECONDS', 'gold');
    hud.status('Run. He is still looking for the matches.');
  } else {
    world.countdown = 0;
    world.doorT = 1;
    document.getElementById('countdown')?.classList.remove('on');
    igniteBarn(false);
  }
}

const HEAD_START = 10;
const SCHEME_STORE = 'fowl-controls-scheme';

/** A pad that is already plugged in names itself; a phone gets touch and nothing else. */
function padScheme() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad) continue;
    const id = (pad.id || '').toLowerCase();
    if (/dualsense|dualshock|playstation|054c|wireless controller/.test(id)) return 'ps5';
    return 'xbox';
  }
  return null;
}

function readScheme() {
  if (document.body.classList.contains('touch')) return 'touch';
  try {
    const stored = localStorage.getItem(SCHEME_STORE);
    if (stored === 'ps5' || stored === 'xbox' || stored === 'pc') return stored;
  } catch {
    // Private mode: the detected pad still holds for this launch.
  }
  return padScheme() ?? 'pc';
}

function storeScheme(scheme) {
  try {
    localStorage.setItem(SCHEME_STORE, scheme);
  } catch {
    // Private mode: the choice still holds for this launch.
  }
}

function hintForScheme(scheme) {
  // Every scheme gets the one line that explains why the barn is on fire, then its own keys.
  const fire = 'The pot of oil went over and the barn is burning behind you. ';
  if (scheme === 'touch') return fire + 'Left stick drives and steers · buttons parry, hide, dash, slide, jump';
  if (scheme === 'ps5') return fire + '✕ flutter · □ parry · △ gobble · ○ panic burn · L2 quiet · R2 slide';
  if (scheme === 'xbox') return fire + 'A flutter · X parry · Y gobble · B panic burn · LT quiet · RT slide';
  return fire + 'W/S throttle · A/D turn · Space flutter · C slide · Shift dash · Ctrl quiet · E bushes';
}

function paintSetup() {
  const scheme = world.controlScheme ?? 'pc';
  const mode = countertop.mode;
  document.querySelectorAll('#setup [data-scheme]').forEach((button) => {
    button.classList.toggle('on', button.dataset.scheme === scheme);
  });
  document.querySelectorAll('#setup [data-mode]').forEach((button) => {
    button.classList.toggle('on', button.dataset.mode === mode);
  });
}

/** The entry screen hands over to this: pick controls, pick a mode, then start. */
function openSetup() {
  if (world.screen !== 'title' && world.screen !== 'setup') return;
  world.screen = 'setup';
  world.controlScheme = readScheme();
  hud.show('setup');
  const touch = document.body.classList.contains('touch');
  const controls = document.getElementById('setup-controls');
  const touchNote = document.getElementById('setup-touch');
  if (controls) controls.hidden = touch;
  if (touchNote) touchNote.hidden = !touch;
  const detected = padScheme();
  if (detected) {
    const note = document.querySelector(`[data-pad-note="${detected}"]`);
    if (note) note.textContent = detected === 'ps5' ? 'DualSense · detected' : 'Xbox pad · detected';
  }
  paintSetup();
  document.getElementById('setup-start')?.focus({ preventScroll: true });
}

function beginRun() {
  if (world.screen !== 'setup') return;
  audio.unlock();
  startRun({ countdown: true });
}

function countdownPaint(left) {
  const box = document.getElementById('countdown');
  const num = document.getElementById('countdown-num');
  const line = document.getElementById('countdown-line');
  if (!box || !num || !line) return;
  const seconds = Math.max(0, Math.ceil(left));
  num.textContent = String(seconds);
  line.textContent = seconds > 3 ? 'SILAS IS FINDING THE MATCHES' : seconds > 0 ? 'RUN.' : 'HE HAS THE MATCH';
}

/** The fire is not a cutscene: it is behind him the moment the head start ends. */
function igniteBarn(announce = true) {
  if (fire) {
    fire.clear();
    fire.ignite(0, 0.35, 1.2, { strength: 1.1, life: FIRE.barn.grace + 6, radius: 1.0 });
    fire.ignite(-3.4, 0.3, -1.2, { strength: 0.9, life: FIRE.barn.grace + 4, radius: 0.9 });
    fire.ignite(3.8, 0.3, -2.4, { strength: 0.9, life: FIRE.barn.grace + 3, radius: 0.9 });
  }
  document.getElementById('countdown')?.classList.remove('on');
  if (!announce) return;
  hud.hint(hintForScheme(world.controlScheme), 7000);
  hud.callout('THE BARN IS ON FIRE', 'red');
  hud.status('The barn is on fire. Out the door, now.');
  audio.alert(2);
  silasMutter('fire');
}

function pauseGame() {
  if (world.screen !== 'play') return;
  world.screen = 'paused';
  hud.show('paused');
  photoTag.style.opacity = '1';
  audio.bed(false);
  audio.fuelStop();
  hud.fuelHide();
  audio.suspend();
  applyDisplaySettings();
}

function resumeGame() {
  if (world.screen !== 'paused') return;
  world.screen = 'play';
  hud.show('play');
  photoTag.style.opacity = '0';
  audio.resume();
  audio.bed(true);
}

function showTitle() {
  resetWorld();
  world.screen = 'title';
  world.suspicion = 0;
  world.stealthStatus = 'unseen';
  world.hidden = false;
  world.hidePrompt = false;
  kip.setVisible(true);
  hud.show('title');
  hud.hideHint();
  chef.root.visible = false;
  countertop.group.visible = true;
  photoTag.style.opacity = '0';
  audio.bed(false);
  audio.fuelStop();
  hud.fuelHide();
  audio.suspend();
  feel.setSlowmo(1);
  world.countdown = 0;
  world.doorT = 1;
  document.getElementById('countdown')?.classList.remove('on');
  hud.titleStats(world.best, `${countertop.settings.label} · ${MODES[countertop.mode].name}`);
  // The cook is in the room from the first frame, in the hat, with something to say about it.
  silasCameo(true);
}

// A quote from the cook on the title card, and the man himself standing in the kitchen wearing the
// pilgrim hat. He is the whole reason the run exists; the player should meet him before the whistle.
let cameoQuoteT = 0;
let cameoLine = '';
function silasCameo(reset = false) {
  bossRig.configure(2);
  bossRig.root.position.set(3.9, 0, -5.6);
  bossRig.root.rotation.y = -0.34;
  bossRig.root.scale.setScalar(1.16);
  bossRig.root.visible = true;
  cameoLight.intensity = 2.6;
  bossRig.update(0.016, 'ready', 1);
  if (reset || !cameoLine) {
    const pool = SILAS_LINES.watching.concat(SILAS_LINES.plan);
    cameoLine = pool[Math.floor(Math.random() * pool.length)];
    const line = document.getElementById('title-silas-line');
    if (line) line.textContent = `“${cameoLine}”`;
    cameoQuoteT = 0;
  }
}

function cycleCameo() {
  const pool = SILAS_LINES.watching.concat(SILAS_LINES.plan);
  const next = pool[Math.floor(Math.random() * pool.length)];
  cameoLine = next === cameoLine ? pool[(pool.indexOf(next) + 1) % pool.length] : next;
  const line = document.getElementById('title-silas-line');
  if (line) line.textContent = `“${cameoLine}”`;
  audio.mutter();
}

// The first gesture unlocks audio, so that is the first chance to actually hear the quote.
function unlockCameoVoice() {
  audio.unlock();
  if (world.screen === 'title' || world.screen === 'setup') audio.mutter();
  window.removeEventListener('pointerdown', unlockCameoVoice);
  window.removeEventListener('keydown', unlockCameoVoice);
}
window.addEventListener('pointerdown', unlockCameoVoice);
window.addEventListener('keydown', unlockCameoVoice);

function bindUi() {
  // The call chips are buttons on a phone: tap the lit one, in order, and the call is played.
  if (hud.el.callNotes) {
    hud.el.callNotes.addEventListener('pointerdown', (event) => {
      const chip = event.target.closest('.call-note');
      if (!chip) return;
      event.preventDefault();
      callPress(chip.dataset.token);
    });
  }
  // Touch has no Q and no R, so the two chips do both jobs.
  if (hud.el.stance) {
    hud.el.stance.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      const next = stance.cycle();
      hud.callout(`${next.name} STANCE — ${next.note}`, 'gold');
      audio.turn();
    });
  }
  if (hud.el.kiMeter) {
    hud.el.kiMeter.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      kiPulse();
    });
  }
  const prompt = hud.el.actionPrompt;
  if (prompt) {
    prompt.addEventListener('click', () => {
      if (world.screen !== 'play') return;
      if (world.hidden) popOut();
      else tryHide();
    });
  }
  const pauseButton = document.getElementById('hud-pause');
  if (pauseButton) pauseButton.addEventListener('click', pauseGame);
  const resume = document.getElementById('pause-resume');
  if (resume) resume.addEventListener('click', resumeGame);
  const restart = document.getElementById('pause-restart');
  if (restart) {
    restart.addEventListener('click', () => {
      audio.unlock();
      startRun();
    });
  }
  const sound = document.getElementById('pause-sound');
  if (sound) {
    sound.addEventListener('click', () => {
      audio.toggle();
      applyDisplaySettings();
    });
  }
  const motion = document.getElementById('pause-motion');
  if (motion) {
    motion.addEventListener('click', () => {
      reducedMotion = !reducedMotion;
      storeSetting('fowl-reduced-motion', reducedMotion);
      applyDisplaySettings();
    });
  }
  const contrast = document.getElementById('pause-contrast');
  if (contrast) {
    contrast.addEventListener('click', () => {
      highContrast = !highContrast;
      storeSetting('fowl-high-contrast', highContrast);
      applyDisplaySettings();
    });
  }
  const scale = document.getElementById('pause-scale');
  if (scale) {
    scale.addEventListener('click', () => {
      largeUi = !largeUi;
      storeSetting('fowl-large-ui', largeUi);
      applyDisplaySettings();
    });
  }
  const again = document.getElementById('over-again');
  if (again) {
    again.addEventListener('click', () => {
      audio.unlock();
      startRun();
    });
  }
  const home = document.getElementById('over-home');
  if (home) home.addEventListener('click', showTitle);
  const takeReward = document.getElementById('reward-go');
  if (takeReward) takeReward.addEventListener('click', applyReward);
  const titleGo = document.querySelector('#title .go');
  if (titleGo) {
    titleGo.addEventListener('click', () => {
      if (world.screen === 'title') openSetup();
    });
  }

  // The setup screen: pick controls, pick a mode, start.
  const setup = document.getElementById('setup');
  if (setup) {
    setup.querySelectorAll('[data-scheme]').forEach((button) => {
      button.addEventListener('click', () => {
        world.controlScheme = button.dataset.scheme;
        storeScheme(world.controlScheme);
        paintSetup();
      });
    });
    setup.querySelectorAll('[data-mode]').forEach((button) => {
      button.addEventListener('click', () => {
        if (countertop.mode !== button.dataset.mode) {
          countertop.toggleMode();
          applyAct(world.act);
        }
        paintSetup();
      });
    });
    const start = document.getElementById('setup-start');
    if (start) start.addEventListener('click', beginRun);
  }
  const titleScreen = document.getElementById('title');
  if (titleScreen) {
    titleScreen.addEventListener('pointerdown', (event) => {
      if (world.screen !== 'title') return;
      // The poster has its own controls; the open countertop to its right is a start button.
      if (event.target.closest('.poster, .counter-legend')) return;
      openSetup();
    });
  }
}

/* ------------------------------------------------------------------ actions */

function jump() {
  if (world.hidden) return;
  if (world.airborne) {
    // 100 ms of grace, so a press just before landing still counts.
    jumpBuffer = 0.1;
    return;
  }
  world.airborne = true;
  world.vy = TURKEY.jump * mods.jump;
  world.sliding = false;
  world.slideT = 0;
}

function slide() {
  if (world.hidden || world.sliding) return;
  world.sliding = true;
  world.slideT = TURKEY.slideTime;
  if (world.airborne) {
    world.vy = Math.min(world.vy, -6);
  }
}

function dash() {
  if (world.hidden || world.dashCd > 0) return;
  if (!stance.spend(DASH_KI)) {
    hud.callout('NO KI', 'red');
    return;
  }
  world.dashT = RUN.dashTime;
  // Low stance gets the burn back sooner; high stance spends it like it has somewhere to be.
  world.dashCd = RUN.dashCooldown * mods.dashCooldown * stance.stance.dash;
  makeNoise(SEEK.hearRun);
  audio.dash();
  feel.punch(0.02, 0.06);
  hud.callout('PANIC BURN', 'gold');
}

function gobble() {
  if (world.hidden) {
    // A gobble from under a bush is the pop-out, noise and all.
    popOut();
    return;
  }
  // The debt: leaning on the gobble for points is a choice with a cost, and the cost climbs.
  if (world.gobbleCd > 0) {
    hud.callout(`GOBBLE \u00b7 ${Math.ceil(world.gobbleCd)}s`, 'red');
    audio.alert(0);
    return;
  }
  if (!stance.spend(GOBBLE_KI)) {
    hud.callout('NO KI FOR A GOBBLE', 'red');
    return;
  }
  const uses = world.gobbleUses;
  const points = Math.max(12, Math.round(SCORE.gobble * Math.pow(0.55, uses)));
  const cheeky = Math.max(15, Math.round(150 * Math.pow(0.5, uses)));
  world.gobbleCd = GOBBLE_CD[Math.min(GOBBLE_CD.length - 1, uses)];
  world.gobbleUses = uses + 1;
  world.gobbleIdle = 0;
  world.gobbles += 1;
  world.score += points;
  makeNoise(SEEK.hearGobble);
  world.gobbleFlash = 0.3;
  audio.gobble();

  // Taunting within a breath of a dodge pays more than taunting into the wind — and less each time.
  if (world.time - (world.lastDodge ?? -99) < 1.5) {
    world.score += cheeky;
    hud.callout(`CHEEKY +${cheeky}`, 'gold');
    feel.punch(0.02, 0.1);
  } else {
    hud.callout(`WAR GOBBLE +${points}`, 'gold');
  }
  if (uses > 0) hud.status(`Gobble debt ${uses + 1} \u2014 next one in ${world.gobbleCd}s.`);
  if (particles) particles.burst(world.fx, world.y + 1.1, world.fz, 14, 3.2, 3.4);
}

/** The ki pulse: the window a clean exchange leaves open, and what spending it on time pays. */
function kiPulse() {
  if (!stance.pulseOpen) {
    hud.callout('NO PULSE', 'red');
    return;
  }
  stance.pulseKi();
  const points = Math.round(140 * stance.stance.damage * (1 + mods.scoreScale));
  world.score += points;
  hud.callout(`KI PULSE +${points}`, 'cyan');
  audio.parry(5);
  feel.punch(0.026, 0.12);
  buzz(12);
  if (particles) particles.burst(world.fx, 1.1, world.fz, 18, 3.6, 3.2);
}

/** Any loud thing Kip does is a fresh point for Silas to walk to, inside its own radius. */
function makeNoise(radius) {
  world.noise = { x: world.fx, z: world.fz, radius, t: 0.7 };
}

/** The bush Kip is standing in, if any: the only cover in the field. */
function bushHere() {
  return roamField.bushAt(world.fx, world.fz);
}

/** Ducks into the bush underfoot. Hiding is quiet; leaving it is not. */
function tryHide() {
  if (world.screen !== 'play' || world.hidden) return;
  const bush = bushHere();
  if (!bush) return;
  world.bush = bush;
  world.hidden = true;
  world.hidePrompt = false;
  world.hideT = 0;
  world.hideWarned = false;
  world.hideMatchLeft = 0;
  kip.setVisible(false);
  audio.hide();
  hud.callout('HIDDEN', 'cyan');
  hud.status('Hold still — and do not stay in here long.');
  // The first bush of an act is worth finding: cover is the one thing the field gives you back.
  if (!world.bushed.includes(world.act)) {
    world.bushed.push(world.act);
    const found = 400;
    world.score += found;
    hud.callout(`HEDGEROW FOUND +${found}`, 'cyan');
    audio.pickup();
  }
}

/** Out of cover without the noise: deaths, wins and drafts are not a pop-out. */
function leaveCover() {
  world.hideT = 0;
  world.hideWarned = false;
  world.hideMatchLeft = 0;
  if (!world.hidden) return;
  world.hidden = false;
  world.bush = null;
  kip.setVisible(true);
}

/**
 * The hedge goes up. Silas does not wade into a bush after a bird; he lights it and waits. Losing a life
 * is the cheap half of the cost — being thrown out of cover in front of him is the expensive half.
 */
function igniteBush() {
  if (world.screen !== 'play' || !world.hidden) return;
  const bush = world.bush;
  leaveCover();
  if (fire && bush) {
    // The fire goes in at the top of the hedge, not in its roots: the leaves are what burns, and the
    // flames have to climb above the cover or the player is smoked out by something he cannot see.
    fire.ignite(bush.x, 1.1, bush.z, { strength: 1.6, life: FIRE.bush.life, radius: 1.5 });
    fire.ignite(bush.x, 0.55, bush.z, { strength: 0.8, life: FIRE.bush.life, radius: 1.6 });
  }
  world.lives -= 1;
  world.invuln = Math.max(world.invuln, RUN.invulnerable);
  combat.breakCombo();
  world.combo = combat.combo;
  hud.callout('SMOKED OUT', 'red');
  hud.status('He set the bush on fire. Of course he did.');
  silasMutter('fire');
  audio.alert(2);
  audio.hit();
  feel.punch(0.08, 0.4);
  if (particles) particles.burst(world.fx, world.y + 1, world.fz, 22, 4.4, 4.2);
  makeNoise(SEEK.hearPop);
  if (world.lives <= 0) die();
}

/** Stand in a burning building and the building wins. */
function burnUp() {
  if (world.screen !== 'play') return;
  hud.callout('BURNED ALIVE', 'red');
  hud.status('The barn came down on you.');
  silasMutter('fire');
  feel.punch(0.14, 1);
  audio.hit();
  if (particles) particles.burst(world.fx, world.y + 1, world.fz, 32, 5, 5);
  world.deathCause = 'fire';
  world.lives = 0;
  die();
}

/** There is no quiet exit: the pop is the cost of leaving cover. */
function popOut() {
  if (!world.hidden) return;
  leaveCover();
  makeNoise(SEEK.hearPop);
  audio.gobble();
  audio.whoosh();
  hud.callout('GOBBLE!', 'gold');
  hud.status('That carried 26 metres. Run.');
}

// The oven turn belongs to the old lane build; the field has no dials to work.
function cancelTurn() {
  world.turning = false;
  world.turnTimer = 0;
  world.turnTarget = null;
  world.turnProgress = 0;
  world.turnPrompt = false;
}

/** How frightened Kip should look, from whatever is actually near him. */
function dangerLevel() {
  let nearest = 99;
  for (const knife of physics.knives) {
    if (!knife.alive || knife.parried) continue;
    const t = knife.body.translation();
    const away = Math.hypot(t.x - world.x, t.z - world.fz);
    if (away < nearest) nearest = away;
  }
  const fromBlade = Math.max(0, Math.min(1, (9 - nearest) / 7));
  const fromChef = Math.max(0, Math.min(1, (5 - world.gap) / 4));
  return Math.max(fromBlade, fromChef, combat.overdrive ? 0.55 : 0);
}

/** Where Kip should be looking: the nearest blade in front, or the chef when he is close. */
function lookAtThreat() {
  let nearest = null;
  let distance = 14;
  for (const knife of physics.knives) {
    if (!knife.alive || knife.parried) continue;
    const t = knife.body.translation();
    if (t.z > world.fz + 2) continue;
    const away = Math.hypot(t.x - world.x, t.z - world.fz);
    if (away < distance) {
      distance = away;
      nearest = t;
    }
  }
  if (nearest) return Math.max(-0.4, Math.min(0.4, (nearest.x - world.x) * 0.32));
  if (world.gap < 4) {
    return Math.max(-0.4, Math.min(0.4, (chef.root.position.x - world.x) * 0.32));
  }
  return 0;
}

function takeHit() {
  if (world.invuln > 0 || world.screen !== 'play') return;
  world.lives -= 1;
  world.invuln = RUN.invulnerable;
  // A hit throws Kip back along the ground he already covered, never through a hedge.
  world.fx = Math.max(
    -FIELD.halfWidth + 1.2,
    Math.min(FIELD.halfWidth - 1.2, world.fx - Math.sin(world.heading) * CHASE.hitGap),
  );
  world.fz += Math.cos(world.heading) * CHASE.hitGap;
  combat.breakCombo();
  world.combo = combat.combo;
  world.parriedFlash = 0;
  feel.punch(0.07, 0.36);
  audio.hit();
  hud.callout('HIT', 'red');
  if (particles) particles.burst(world.x, world.y + 0.9, world.fz, 20, 4, 4);
  if (world.lives <= 0) die();
}

/** The hedge is not a wall to lean on: it costs a life and throws him back into the field. */
function bumpHedge(side) {
  if (world.invuln > 0 || world.screen !== 'play') return;
  world.fx = side * (FIELD.halfWidth - 1.6);
  world.fz += 3;
  world.lives -= 1;
  world.invuln = RUN.invulnerable;
  combat.breakCombo();
  world.combo = combat.combo;
  feel.punch(0.07, 0.3);
  audio.hit();
  hud.callout('THE HEDGE', 'red');
  if (particles) particles.burst(world.fx, 1.2, world.fz, 18, 4.4, 3.6);
  if (world.lives <= 0) die();
}

/** A catch, not a parry: he has to reach Kip, and Kip is thrown twelve metres clear of him. */
function caughtBySilas() {
  const awayX = world.fx - chef.root.position.x;
  const awayZ = world.fz - chef.root.position.z;
  const away = Math.hypot(awayX, awayZ) || 1;
  world.lives -= 1;
  // A catch gives more grace than a blade does: enough to be on the move before he can start again.
  world.invuln = Math.max(RUN.invulnerable, SEEK.catchGrace);
  world.silasStun = SEEK.recover;
  world.deathCause = 'catch';
  world.silasFixT = 0;
  world.silasCutT = 0;
  world.silasCutFast = false;
  world.silasCutCd = SEEK.cutCooldown;
  world.silasSweep = SEEK.afterCatchSweep;
  // He is winded and cursing: a thrown bird is silent to him for the whole recovery, so only sight
  // or a deliberate gobble can start the next chase.
  world.silasDeaf = SEEK.recover + SEEK.afterCatchSweep;
  world.silasWinded = SEEK.recover;
  // Down the field, never into a hedge or back past the start line: a catch must not cost a second
  // life or a metre of progress on top of the life it already took.
  world.fz -= SEEK.clearBack;
  world.fx = Math.max(
    -FIELD.halfWidth + 1,
    Math.min(FIELD.halfWidth - 1, world.fx + (awayX / away) * 3),
  );
  // He stumbles back the other way, so the catch leaves a real gap however he came at Kip.
  const recoil = Math.sign(chef.root.position.z - world.fz) || 1;
  chef.root.position.z += recoil * SEEK.staggerBack;
  combat.breakCombo();
  world.combo = combat.combo;
  world.parriedFlash = 0;
  feel.punch(0.09, 0.4);
  audio.hit();
  if (particles) particles.burst(world.fx, world.y + 0.9, world.fz, 24, 4.6, 4.2);
  if (world.lives <= 0) die();
}

/** Where the reticle points, in world space, kept up-range so a deflection leaves Kip. */
const aimScratch = new THREE.Vector3();

function aimDirection() {
  aimScratch.set(pointerNdc.x, pointerNdc.y, 0.5).unproject(camera).sub(camera.position).normalize();
  aimScratch.z = Math.min(-0.2, aimScratch.z);
  return aimScratch.normalize();
}

/** The blade closest to the reticle, inside the parry's real reach. */
function aimBlade() {
  let best = null;
  let bestGap = Infinity;
  for (const knife of physics.knives) {
    if (!knife.alive || knife.parried) continue;
    const t = knife.body.translation();
    if (Math.hypot(t.x - world.x, t.z) > 6.2) continue;
    const projected = scratch.set(t.x, t.y, t.z).project(camera);
    const gap = Math.hypot(projected.x - pointerNdc.x, projected.y - pointerNdc.y);
    // A quiet assist on the last life: 15% more reach, never announced.
    const reach = 0.62 * mods.parrySpread * (world.lives <= 1 ? 1.15 : 1);
    if (gap < reach && gap < bestGap) {
      bestGap = gap;
      best = knife;
    }
  }
  return best;
}

/** Any blade that has already reached Kip: the covered block, inside an open window. */
function nearbyBlade(reach) {
  const widened = reach * (world.lives <= 1 ? 1.15 : 1);
  for (const knife of physics.knives) {
    if (!knife.alive || knife.parried) continue;
    const t = knife.body.translation();
    if (Math.hypot(t.x - world.x, t.z) < widened) return knife;
  }
  return null;
}

/**
 * Sends a blade back out along the reticle. A perfect parry goes at 2.5x, resets the dash, and
 * pays double; a covered one still deflects, just slower.
 */
function resolveDeflection(knife) {
  const result = combat.resolveIncomingHit();
  if (result.outcome === 'hit') return false;

  const aim = aimDirection();
  const speed = 26 * result.speed;
  physics.parryKnife(knife, { x: aim.x * speed, y: Math.max(5, aim.y * speed), z: aim.z * speed });

  world.parries += 1;
  kipTaunt('parry');
  makeNoise(SEEK.hearRun);
  world.score += Math.round(result.points * (1 + mods.scoreScale) * (combat.overdrive ? 2 : 1));
  world.parriedFlash = 1;
  world.lastDodge = world.time;
  if (result.dashReset || mods.dashRefund) world.dashCd = 0;

  feel.punch(result.outcome === 'perfect' ? 0.038 : 0.02, result.outcome === 'perfect' ? 0.3 : 0.16);
  if (world.turning) feel.setSlowmo(0.35, 0.9);
  audio.parry(combat.combo);
  buzz(result.outcome === 'perfect' ? 18 : 10);
  hud.callout(result.outcome === 'perfect' ? 'PERFECT DEFLECTION' : 'DEFLECTED', 'cyan');
  if (result.outcome === 'perfect') silasMutter('hit');
  if (result.outcome === 'perfect') {
    hud.status(
      combat.combo >= 10
        ? 'WHO TAUGHT A TURKEY TO PARRY?!'
        : combat.combo >= 4
          ? "YOU'RE RUINING THE REDUCTION!"
          : 'GET BACK IN THE PAN!',
    );
  }
  if (particles) {
    const at = knife.body.translation();
    particles.burst(at.x, at.y, at.z, result.outcome === 'perfect' ? 26 : 14, 5.5, 4.5);
  }
  return true;
}

/** A click opens the window; the blade you aimed at is caught in the same frame if it is there. */
function tryParry() {
  if (world.screen !== 'play' || world.hidden) return;
  // A duel answers with the same button: a gobble into a staggered cook, a parry window into a
  // cleave. The window is opened by the player and read by the duel on the frame the blade lands.
  if (world.bossActive) {
    // A click or a tap on the call strip is the PARRY note.
    if (callPress('parry')) return;
    if (duel.staggered) {
      bossGobble();
      return;
    }
    combat.triggerParry(mods.parryWindow * stance.stance.parry);
    return;
  }
  if (!physics) return;
  if (!combat.triggerParry(mods.parryWindow * stance.stance.parry)) return;
  const blade = aimBlade() || nearbyBlade(2.6);
  if (blade) resolveDeflection(blade);
}

/* ------------------------------------------------------------------ chase and hazards */

function onHazard(kind) {
  if (kind === 'corn') {
    world.corn += 1;
    world.score += SCORE.corn * mods.cornValue;
    audio.pickup();
    return;
  }
  if (kind === 'near') {
    world.near += 1;
    world.score += SCORE.nearMiss;
    world.lastDodge = world.time;
    hud.callout(`CLOSE SHAVE +${SCORE.nearMiss}`, 'gold');
    // A dodge that was actually committed — a burn or a hop through the gap — pays more than a wobble.
    if (world.dashT > 0 || world.airborne) {
      world.score += 45;
      hud.callout('PERFECT DODGE +45', 'cyan');
      stance.openPulse();
      feel.punch(0.02, 0.1);
      audio.parry(3);
    }
    kipTaunt('dodge');
    return;
  }
  if (kind === 'hit') takeHit();
}

function die() {
  if (world.screen !== 'play') return;
  cancelTurn();
  warnRing.visible = false;
  hud.boss(null);
  world.screen = 'dying';
  world.escaped = false;
  dyingTimer = 0;
  replayT = 0;
  killCam.capture();
  feel.setSlowmo(0.35, 5);
  audio.fanfare(false);
  hud.show('none');
  audio.bed(false);
  audio.fuelStop();
  hud.fuelHide();
  // A gate he lost is a scene of its own: the cook wins, the card says so, then the report lands.
  const bossDef = world.bossActive ? BOSSES[world.bossIndex] : null;
  if (bossDef) {
    flash.play({
      kicker: 'SILAS WINS',
      title: bossDef.card.title,
      line: bossDef.defeat,
      hold: 1.2,
      tone: 'lose',
    });
    audio.sting('lose');
  }
}

function escapeWin() {
  if (world.screen !== 'play') return;
  leaveCover();
  cancelTurn();
  world.screen = 'dying';
  world.escaped = true;
  dyingTimer = 0;
  replayT = 0;
  killCam.capture();
  feel.setSlowmo(0.4, 4);
  audio.fanfare(true);
  silasMutter('escape');
  kipTaunt('win');
  hud.show('none');
  audio.bed(false);
  audio.fuelStop();
  hud.fuelHide();
  portal.visible = false;
}

/** What kind of run this was, stamped on the report: the numbers read as a character. */
function runArchetype(state, win) {
  if (win) return 'The One That Got Away';
  if (state.distance < 140) return 'Extra Crispy';
  if (state.parries >= 8) return 'The Blade Dancer';
  if (state.near >= 10) return 'Too Hot to Handle';
  if (state.gobbles >= 5) return 'The Loud One';
  return 'Hard to Baste';
}

function finishRun() {
  world.screen = 'over';
  world.bossActive = false;
  if (arena) arena.hide();
  duel.end();
  bossRig.root.visible = false;
  warnRing.visible = false;
  hud.boss(null);
  overClock = 0;
  feel.setSlowmo(1, 8);
  const best = Math.max(world.best, Math.floor(world.score));
  world.best = best;
  try {
    const stored = Number(localStorage.getItem('fowl-protocol-best') ?? 0);
    if (best > stored) localStorage.setItem('fowl-protocol-best', String(best));
    world.best = Math.max(best, stored);
  } catch {
    world.best = best;
  }
  hud.report(world, world.escaped, world.best, runArchetype(world, world.escaped), world.deathCause);
  hud.show('over');
  photoTag.style.opacity = '0';
}

/* ------------------------------------------------------------------ boss gates */

/**
 * A gate stops the run. Kip is parked a boss's reach in front of him, the field stops scrolling and
 * the duel takes over until the cook is on the ground.
 */
function startBoss(index) {
  const def = BOSSES[index];
  if (!def) return;
  leaveCover();
  cancelTurn();
  // The gate stands where the lane is clear: a duel behind a bush patch is a fight you cannot read,
  // so the line is nudged a few metres until the middle of the field is empty ground.
  const gateZ = -Math.max(world.distance, def.gate);
  let clearZ = gateZ;
  for (const offset of [0, -7, -13, 7, 13]) {
    const z = gateZ - offset;
    if (!roamField.bushAt(0, z) && !roamField.bushAt(-3.4, z) && !roamField.bushAt(3.4, z)) {
      clearZ = z;
      break;
    }
  }
  world.bossActive = true;
  combo.clear();
  hud.callHide();
  world.comboDone = false;
  world.bossIndex = index;
  world.bossWinT = 0;
  world.speed = 0;
  world.throttle = 0;
  world.vx = 0;
  world.heading = 0;
  camHeading = 0;
  world.turn = 0;
  world.fx = 0;
  world.fz = clearZ;
  world.distance = Math.max(world.distance, -clearZ);
  hud.bossMode(true);
  if (physics) physics.knives.slice().forEach((knife) => physics.removeKnife(knife));
  bossRig.configure(BOSSES[index].look ?? index);
  bossRig.root.position.set(0, 0, world.fz - def.gap);
  bossRig.root.rotation.y = 0;
  bossRig.root.visible = true;
  if (arena) arena.place(0, world.fz, def.gap);
  chef.root.visible = false;
  warnRing.visible = false;
  duel.begin(index, {
    gobbleDamage: mods.gobbleDamage,
    staggerBonus: mods.staggerBonus,
    // The card needs to be read before the first cleaver: the fight starts after the shutters open.
    intro: 3.6,
  });
  world.armourCharges = mods.armorHits;
  hud.show('play');
  // A 16-bit cut into the fight: shutters, a palette flash, a caption card, and a sky that belongs to
  // the gate rather than to the road that led here.
  const gateSky = dress.gateSky(index);
  if (gateSky) sky.paint(gateSky[0], gateSky[1], gateSky[2]);
  dress.setGate(index);
  const scheme = SCHEMES[world.act];
  flash.play({
    kicker: def.card.kicker,
    title: def.card.title,
    // The plan gets named before the fight does: this is the cook announcing his newest machine.
    line: scheme ? `“${scheme.name}.” ${def.card.line}` : def.card.line,
    hold: 2.3,
    tone: 'gate',
  });
  audio.sting('gate');
  audio.don();
  hud.banner({ sub: def.sub, name: def.name, line: def.line }, 2.8);
  hud.status(def.line);
  audio.alert(2);
  audio.bed(false);
  audio.fuelStop();
  hud.fuelHide();
  feel.setSlowmo(0.55, 1.4);
  buzz([30, 40, 30]);
}

/** A cleave that lands. Armour eats the first one of a duel. */
function bossHit() {
  if (world.invuln > 0) return;
  if (world.armourCharges > 0) {
    world.armourCharges -= 1;
    world.invuln = 0.9;
    feel.punch(0.05, 0.26);
    audio.parry(2);
    hud.callout('ARMOUR HOLDS', 'cyan');
    return;
  }
  world.lives -= 1;
  world.invuln = 1.25;
  world.fx = Math.max(-7.4, Math.min(7.4, world.fx + (world.fx >= 0 ? 1.5 : -1.5)));
  combat.breakCombo();
  world.combo = combat.combo;
  feel.punch(0.09, 0.4);
  audio.hit();
  hud.callout('CLEAVED', 'red');
  if (particles) particles.burst(world.fx, 1.1, world.fz, 22, 4.6, 4);
  if (world.lives <= 0) die();
}

/** One gobble into a staggered cook. Returns true when it landed. */
function bossGobble() {
  if (!duel.active || !duel.staggered) return false;
  const wasPhase = duel.phase;
  const damage = duel.gobble();
  if (!damage) return false;
  world.gobbleFlash = 0.3;
  world.gobbles += 1;
  world.score += SCORE.bossHit * damage;
  audio.gobble();
  audio.parry(4);
  feel.punch(0.045, 0.24);
  const at = bossRig.root.position;
  if (particles) particles.burst(at.x, 2.1, at.z, 26, 5.2, 4.4);
  hud.callout(damage > 1 ? `GOBBLE \u00d7${damage}` : 'GOBBLE', 'gold');
  if (duel.phase > wasPhase) {
    hud.banner({ sub: `Phase ${duel.phase}`, name: 'HE IS NOT HOLDING BACK', line: '' }, 1.7);
    audio.alert(1);
  }
  return true;
}

/** Starts the call for the telegraph that just began: the sequence is the answer, and it is the clock. */
function startCall() {
  const notes = callFor(world.bossesBeaten, duel.phase);
  // The notes share the telegraph, so a longer call is a tighter call. Beaten gates tighten it further.
  const tighten = Math.max(0.6, 1 - COMBO.tighten * world.bossesBeaten);
  combo.begin(notes, (duel.warnMax * tighten) / notes.length);
  world.comboDone = false;
  hud.call(notes);
}

/**
 * Routes one input into the call. Returns true when the press belonged to the call, so the normal
 * action does not also fire — a GOBBLE chip is the note, not a taunt, while a cleaver is coming.
 */
function callPress(token) {
  if (!world.bossActive || duel.state !== 'windup' || !combo.active) return false;
  const result = combo.press(token);
  if (result === 'good') {
    hud.callStep(combo.index);
    audio.parry(1 + combo.index);
    buzz(8);
    feel.punch(0.012, 0.05);
    return true;
  }
  if (result === 'done') {
    hud.callStep(combo.notes.length);
    hud.callout('CALL CLEARED', 'cyan');
    world.comboDone = true;
    audio.parry(6);
    return true;
  }
  if (result === 'wrong') {
    hud.callHide();
    hud.callout('WRONG MOVE', 'red');
    world.comboDone = false;
    // Resolve the telegraph now: a botched call is a cleaver in the chest, not a wait for it.
    duel.timer = Math.min(duel.timer, 0.02);
    return true;
  }
  return false;
}

/** The key or button that counts as each note. */
const CALL_KEYS = {
  KeyW: 'up',
  KeyA: 'left',
  KeyS: 'down',
  KeyD: 'right',
};

/** The duel's own frame: strafe, read the telegraph, answer it, open him up. */
function bossUpdate(dt) {
  const def = BOSSES[world.bossIndex];

  // In a duel the A/D keys slide Kip across the gate instead of turning him: he is fighting, not
  // driving, and a chase camera that spins would make the telegraph unreadable.
  const strafe =
    (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) -
    (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
  const burn = world.dashT > 0 ? 1.9 : 1;
  world.fx = Math.max(-7.4, Math.min(7.4, world.fx + strafe * 6.4 * burn * dt));
  world.heading = 0;
  world.turn += (strafe - world.turn) * Math.min(1, dt * 8);
  world.speed = 0;
  world.x = world.fx;
  world.distance = Math.max(world.distance, -world.fz);
  // No bush prompt or oven prompt survives into a duel: there is nothing to hide from but him.
  world.hidePrompt = false;
  world.turnPrompt = false;

  if (world.dashT > 0) world.dashT -= dt;
  if (world.dashCd > 0) world.dashCd -= dt;
  if (world.invuln > 0) world.invuln -= dt;
  if (world.parriedFlash > 0) world.parriedFlash -= dt;

  if (world.airborne) {
    world.vy += TURKEY.gravity * dt;
    world.y += world.vy * dt;
    if (world.y <= 0) {
      world.y = 0;
      world.vy = 0;
      world.airborne = false;
    }
  }

  kip.root.position.set(world.fx, world.y, world.fz);
  kip.root.rotation.y = Math.PI - world.heading - world.turn * 0.16;
  kip.update(dt, {
    airborne: world.airborne,
    sliding: false,
    dashing: world.dashT > 0,
    speed: 0,
    sneaking: false,
    parried: world.parriedFlash > 0,
    lean: Math.max(-1, Math.min(1, world.turn)),
    look: 0,
    panic: 0.7,
    gobble: (world.gobbleFlash ?? 0) > 0,
  });
  if (world.gobbleFlash > 0) world.gobbleFlash -= dt;
  if (particles) particles.update(dt);

  bossRig.root.position.set(0, 0, world.fz - def.gap);
  bossRig.update(dt, duel.state, duel.phase);

  // The ring closes on Kip's feet through the wind-up: red is a parry, amber is a charge.
  if (duel.state === 'windup') {
    warnRing.visible = true;
    const grow = 3.6 - 2.5 * duel.telegraph;
    warnRing.position.set(0, 0.06, world.fz - def.gap * 0.45);
    warnRing.scale.setScalar(grow);
    warnRing.material.color.setHex(duel.attack === 'charge' ? 0xffb347 : 0xff4a2a);
  } else {
    warnRing.visible = false;
  }

  // The call runs its own clock inside the telegraph, and its beat bar is the tell for the next note.
  if (combo.active) {
    hud.callBeat(combo.beat);
    if (combo.update(dt) === 'fail') {
      hud.callHide();
      hud.callout('MISSED THE CALL', 'red');
      world.comboDone = false;
    }
  }

  const events = duel.update(dt, {
    // A cleared call answers either attack: the sequence is the dodge, not a bonus on top of it.
    guarded: world.comboDone,
    dodging: world.dashT > 0 || world.comboDone,
    x: world.fx,
    bossX: 0,
  });

  for (const event of events) {
    if (event === 'windup') {
      hud.status(duel.attack === 'charge' ? 'HE IS COMING \u2014 PLAY THE CALL' : 'CLEAVE \u2014 PLAY THE CALL');
      startCall();
      audio.alert(1);
    } else if (event === 'defended') {
      combo.clear();
      hud.callHide();
      // A cleared call opens the parry window on the frame the blade lands, so the heat, the rank and
      // the score pay out exactly as a well-timed parry did before the call existed.
      if (world.comboDone) combat.triggerParry(mods.parryWindow * stance.stance.parry);
      const result = combat.resolveIncomingHit();
      world.comboDone = false;
      world.parries += 1;
      // High stance pays for its small window; low stance pays less but keeps the ki to keep moving.
      world.score += Math.round(result.points * (1 + mods.scoreScale) * stance.stance.damage);
      stance.openPulse();
      world.parriedFlash = 1;
      if (result.dashReset || mods.dashRefund) world.dashCd = 0;
      feel.punch(result.outcome === 'perfect' ? 0.04 : 0.024, result.outcome === 'perfect' ? 0.32 : 0.18);
      audio.parry(combat.combo);
      buzz(result.outcome === 'perfect' ? 18 : 10);
      hud.callout(result.outcome === 'perfect' ? 'PERFECT DEFLECTION' : 'DEFLECTED', 'cyan');
      if (particles) particles.burst(world.fx, 1.4, world.fz - 1.2, 16, 5, 4);
    } else if (event === 'dodged') {
      world.score += 90;
      world.lastDodge = world.time;
      combo.clear();
      hud.callHide();
      world.comboDone = false;
      hud.callout('SIDE STEP +90', 'gold');
      audio.whoosh();
      stance.openPulse();
    } else if (event === 'hit') {
      combo.clear();
      hud.callHide();
      world.comboDone = false;
      bossHit();
      if (world.screen !== 'play') return;
    } else if (event === 'stagger') {
      combo.clear();
      hud.callHide();
      world.comboDone = false;
      hud.banner({ sub: 'Opening', name: 'STAGGERED', line: 'GOBBLE \u2014 G or tap' }, 1.9);
      hud.callout('HE IS OPEN', 'gold');
      silasMutter('hit');
      stance.openPulse();
      feel.setSlowmo(0.5, 0.7);
      audio.parry(6);
    }
  }

  combat.step(dt);
  world.combo = combat.combo;
  world.parryGlow = combat.parryCooldown <= 0 ? 1 : 0;

  if (duel.defeated && world.bossWinT <= 0) {
    world.bossWinT = 3.4;
    world.score += SCORE.bossKill;
    bossRig.update(0.016, 'won', duel.phase);
    hud.boss(null);
    hud.banner({ sub: def.sub, name: 'GATE BROKEN', line: `${def.armor.name} \u00b7 ${def.skill.name}` }, 2.4);
    // He loses, and the cartridge says so before the reward screen does.
    flash.play({
      kicker: 'GATE BROKEN',
      title: def.card.title,
      line: `${def.outro} ${SCHEMES[world.act] ? SCHEMES[world.act].fail : ''}`,
      hold: 2.2,
      tone: 'win',
    });
    kipTaunt('win');
    combo.clear();
    hud.callHide();
    world.comboDone = false;
    audio.sting('win');
    audio.fanfare(true);
    feel.setSlowmo(0.32, 2.6);
    buzz([40, 60, 40]);
  }
  if (world.bossWinT > 0) {
    world.bossWinT -= dt;
    if (world.bossWinT <= 0) {
      world.bossWinT = 0;
      openReward();
      return;
    }
  }

  hud.boss({
    sub: def.sub,
    name: def.name,
    hp: duel.hp,
    maxHp: duel.maxHp,
    phase: duel.phase,
    // The call is the answer now, so the bar says so instead of naming a single parry.
    answer: duel.staggered ? 'GOBBLE' : duel.state === 'windup' ? 'PLAY THE CALL' : `NEXT: ${duel.answer}`,
    staggered: duel.staggered,
    warning: duel.state === 'windup',
  });
  hud.update(world, actAt(world.distance).name);
  hud.aim(pointerScreen.x, pointerScreen.y, false, false);
  hud.combat(combat.rank, combat.heat, combat.overdrive);
  hud.stance({ name: stance.stance.name, ki: stance.ki, pulse: stance.pulseOpen });
  lighting.follow(scratch.set(world.fx, 0, world.fz), []);
  fieldMaterial.map.offset.set(world.fx / 1.8, world.fz / 4.6);
}

/** The gate's spoils: an armour plate and a skill, then the field again. */
function openReward() {
  const def = BOSSES[world.bossIndex];
  // The gate's drained sky goes back to the act's own light with the fight.
  applyAct(world.act);
  dress.setGate(null);
  world.rewardPending = def;
  world.screen = 'reward';
  hud.boss(null);
  hud.reward({
    kicker: def.sub,
    title: `${def.name} falls`,
    line: 'He drops the cleaver and the field goes quiet. Take what he was carrying.',
    armor: def.armor.name,
    armorNote: def.armor.note,
    skill: def.skill.name,
    skillNote: def.skill.note,
  });
  hud.show('reward');
  audio.bed(false);
  audio.fuelStop();
  hud.fuelHide();
  feel.setSlowmo(1, 2);
}

function applyReward() {
  if (world.screen !== 'reward') return;
  const def = world.rewardPending ?? BOSSES[world.bossIndex];
  world.rewardPending = null;
  silasMutter('reward');
  world.bossesBeaten += 1;
  world.nextBoss = Math.min(BOSSES.length, world.bossesBeaten);
  if (arena) arena.hide();
  // Every gate winds Silas up one notch: not trying, walking, angry, done with you.
  world.silasTier = Math.min(SILAS_TIERS.length - 1, world.bossesBeaten);
  world.lifeSlots = Math.min(4, world.lifeSlots + 1);
  world.lives = Math.min(world.lifeSlots, world.lives + 1);
  mods.armorHits += 1;
  if (world.bossIndex === 0) {
    mods.gobbleDamage = 2;
    armourPlate.visible = true;
  } else if (world.bossIndex === 1) {
    mods.staggerBonus += 1.2;
    mods.parryWindow = 1.3;
  } else if (world.bossIndex === 2) {
    mods.gobbleDamage = 2;
    mods.parryWindow = 1.35;
    mods.staggerBonus += 1.2;
    armourPlate.material.color.setHex(0xf2c14e);
    armourPlate.material.metalness = 0.85;
  } else {
    mods.gobbleDamage = 2;
    mods.staggerBonus += 1.2;
    mods.parryWindow = 1.4;
    mods.dashRefund = true;
    armourPlate.material.color.setHex(0xe8d9a0);
    armourPlate.material.metalness = 0.95;
  }
  duel.end();
  bossRig.root.visible = false;
  warnRing.visible = false;
  world.bossActive = false;
  // The beaten cook is not finished, and now he is really trying.
  chef.root.visible = true;
  world.silasStun = Math.max(world.silasStun, 2.6);
  world.silasDeaf = Math.max(world.silasDeaf, 2.6);
  world.silasFixT = 0;
  world.silasSweep = 0;
  feel.setSlowmo(1, 5);
  audio.bed(true);
  world.screen = 'play';
  hud.show('play');
  hud.callout(`${def.armor.name.toUpperCase()} \u00b7 ${def.skill.name.toUpperCase()}`, 'cyan');
  silasMutter('win');
  hud.status(`Silas is ${SILAS_TIERS[world.silasTier].name}.`);
}

/* ------------------------------------------------------------------ frame */

function updateCamera(dt) {
  if (world.screen === 'title' || world.screen === 'setup') {
    camera.position.lerp(scratch.set(1.7, 2.6, 4.2), Math.min(1, dt * 3));
    camera.lookAt(1.7, 1.0, -5.6);
    return;
  }
  if (world.screen === 'dying') {
    // Killer POV: the camera stands on the line from Kip through Silas, so the last thing the bird
    // sees is the man closing on him whatever angle he was caught at.
    // Whoever put him down is the one the last shot stands behind: a gate boss, or Silas himself.
    const chefX = world.bossActive ? bossRig.root.position.x : chef.root.position.x;
    const chefZ = world.bossActive ? bossRig.root.position.z : chef.root.position.z;
    let dx = chefX - kip.root.position.x;
    let dz = chefZ - kip.root.position.z;
    const reach = Math.hypot(dx, dz) || 1;
    dx /= reach;
    dz /= reach;
    camera.position.lerp(
      scratch.set(chefX + dx * 2.3, 2.25, chefZ + dz * 2.3),
      Math.min(1, dt * 3.4),
    );
    camera.lookAt(kip.root.position.x, 1.05, kip.root.position.z);
    return;
  }
  if (world.bossActive) {
    // A duel has its own frame: high and close enough that both birds are in shot, looking at the
    // ground between them rather than seven metres past Kip's nose.
    const def = BOSSES[world.bossIndex] ?? BOSSES[0];
    const bossZ = world.fz - def.gap;
    const k = 1 - Math.exp(-dt * 4.5);
    // Closer and lower than a chase frame: at 3.45 m up and 7.6 m back the cook was seen from above and
    // read as a smear of shoulders. This puts his head, hands and weapon in silhouette instead.
    camera.position.lerp(scratch.set(world.fx * 0.42, 3.05, world.fz + 6.1), k);
    lookTmp.lerp(bossLook.set(0, 2.2, bossZ + 0.6), k);
    camera.lookAt(lookTmp);
    const shake = reducedMotion ? NO_SHAKE : feel.offset();
    camera.position.x += shake.x;
    camera.position.y += shake.y;
    camera.rotation.z += shake.roll;
    return;
  }
  if (world.screen === 'over') {
    // The report orbits the freeze-frame instead of staring at it.
    overClock += dt;
    const angle = -0.55 + Math.sin(overClock * 0.4) * 0.45;
    const radius = 7.6;
    camera.position.set(
      world.x * 0.55 + Math.sin(angle) * radius,
      2.6 + Math.cos(overClock * 0.3) * 0.25,
      -1.6 + Math.cos(angle) * radius,
    );
    camera.lookAt(world.x * 0.6, 1.2, -2.2);
    return;
  }

  if (world.turning && world.turnTarget) {
    const oven = world.turnTarget;
    const side = world.x <= oven.x ? -1 : 1;
    camera.position.lerp(
      scratch.set(oven.x + side * 1.7, 2.0, 3.25),
      Math.min(1, dt * 10),
    );
    camera.lookAt(oven.x, 1.15, Math.min(0, oven.z + 1.2));
    camBase.copy(camera.position);
    const turnShake = reducedMotion ? NO_SHAKE : feel.offset();
    camera.position.x += turnShake.x;
    camera.position.y += turnShake.y;
    camera.rotation.z += turnShake.roll;
    return;
  }

  const view = CAMERAS[camMode] ?? CAMERAS[0];
  // The rig turns with him, and it leads him slightly into the turn. A held turn moves the heading
  // at a constant rate, so a plain follow always settles a fixed angle behind it, which is what made
  // the camera feel like it was being towed round the outside of every corner. The lead cancels that
  // steady-state lag; the eased follow still keeps a quick flick of the stick from whipping the world.
  const lead = Math.max(
    -0.2,
    Math.min(0.2, world.turn * DRIVE.turn * (CAMERA.turnLead ?? 0.05)),
  );
  const drift = Math.atan2(
    Math.sin(world.heading + lead - camHeading),
    Math.cos(world.heading + lead - camHeading),
  );
  camHeading += drift * (1 - Math.exp(-dt * (CAMERA.headingLambda ?? 17)));
  const headX = Math.sin(camHeading);
  const headZ = -Math.cos(camHeading);
  // The camera sits behind the heading, so a turn shows the field turning with Kip. In cover it pulls
  // in to BUSH.camBack: the bush becomes the frame. Faster running opens the standoff a little.
  const carry = Math.min(1.7, Math.abs(world.speed) * CAMERA.speedPull);
  const wanted = (world.hidden ? BUSH.camBack : CAMERA.back + carry) + view.back + mods.camBack;
  // The rig is never allowed to leave the field. Turn hard beside a hedge or the barn wall and a
  // six-metre standoff puts the lens through the boards, which fills the frame with the back of the
  // set. Pulling the standoff in keeps the same line of sight, so he stays on his mark rather than
  // the camera sliding off him along a wall it cannot see past.
  const wallX = FIELD.halfWidth - 0.9;
  let back = wanted;
  if (headX > 1e-4) back = Math.min(back, (world.fx + wallX) / headX);
  else if (headX < -1e-4) back = Math.min(back, (world.fx - wallX) / headX);
  back = Math.max(2.0, back);
  const indoors = world.distance < CORN.fieldStart - 1.5;
  const restHeight = (indoors ? CAMERA.barnHeight : CAMERA.height) + view.height;
  const target = scratch.set(
    world.fx - headX * back,
    restHeight + world.y * 0.42 - (world.airborne ? 0.35 : 0) + (world.hidden ? 0.5 : 0),
    world.fz - headZ * back,
  );

  const speedFov = BASE_FOV + (world.dashT > 0 || combat.overdrive ? 8 : 0);
  if (Math.abs(camera.fov - speedFov) > 0.05) {
    camera.fov += (speedFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }
  if (world.hidden && world.gap < 32) {
    // The peek: from inside a bush the camera turns to watch him coming instead of staring ahead.
    chaseLook.set(chef.root.position.x, 1.5, chef.root.position.z);
  } else {
    // Aim ahead of him rather than at him: the lane holds the middle of the frame and the bird sits
    // in the lower third, which is the only place it can sit and still show what is coming.
    const ahead = CAMERA.lookAhead + Math.abs(world.speed) * 0.05;
    chaseLook.set(
      world.fx + headX * ahead,
      CAMERA.lookHeight + view.look + world.y * 0.6,
      world.fz + headZ * ahead,
    );
  }

  // The follow lerps a base position that the shake is added on top of, so a hit can never drag
  // the framing off its resting point the way lerping from a shaken position would.
  if (swoopT < 1) {
    const eased = swoopT * swoopT * (3 - 2 * swoopT);
    camBase.lerpVectors(swoopFrom, target, eased);
    lookTmp.lerpVectors(swoopLook, chaseLook, eased);
  } else {
    // Frame-rate independent easing on both the body and the aim. The aim used to snap while the
    // body eased, which is what made a turn read as the world sliding under a swinging lens. The
    // ground track is tighter than the height: sideways a trailing camera reads as drift, while a
    // bob or a hop lifting the whole frame reads as weight.
    const groundK = 1 - Math.exp(-dt * (CAMERA.posLambda ?? 34));
    camBase.x += (target.x - camBase.x) * groundK;
    camBase.z += (target.z - camBase.z) * groundK;
    camBase.y += (target.y - camBase.y) * (1 - Math.exp(-dt * (CAMERA.heightLambda ?? 10)));
    lookTmp.lerp(chaseLook, 1 - Math.exp(-dt * (CAMERA.lookLambda ?? 30)));
  }
  camera.position.copy(camBase);
  camera.lookAt(lookTmp);

  const shake = reducedMotion ? NO_SHAKE : feel.offset();
  camera.position.x += shake.x;
  camera.position.y += shake.y;
  camera.rotation.z += shake.roll + world.turn * 0.04;
}

function playUpdate(dt) {
  world.time += dt;

  // ---- the head start ---------------------------------------------------------------------------
  // Ten seconds on the clock, the doors swinging open, and no fire behind him until it runs out.
  if (world.countdown > 0) {
    world.doorT = Math.min(1, (world.doorT ?? 0) + dt * 0.85);
    const before = Math.ceil(world.countdown);
    world.countdown = Math.max(0, world.countdown - dt);
    const after = Math.ceil(world.countdown);
    if (after !== before) countdownPaint(after);
    if (world.countdown === 0) {
      igniteBarn(true);
      hud.callout('RUN!', 'gold');
    }
  }

  stance.step(dt);
  if (world.gobbleCd > 0) world.gobbleCd = Math.max(0, world.gobbleCd - dt);
  // Paying the debt off by leaving it alone: fifteen quiet seconds buys one step back down the ladder.
  if (world.gobbleUses > 0) {
    world.gobbleIdle += dt;
    if (world.gobbleIdle > 15) {
      world.gobbleIdle = 0;
      world.gobbleUses -= 1;
    }
  }

  // The fuel track: it starts the moment he breaks 5 m and gets harder the faster he runs. The level is
  // pace, so the arrangement thins out when he coasts and comes back when he opens it up.
  if (world.distance > 5) {
    audio.fuelStart();
    const pace = Math.max(0, Math.min(1, Math.abs(world.speed) / 13));
    audio.fuelLevel(0.3 + pace * 0.7);
    hud.fuel({ bpm: audio.fuelBpm, phase: audio.fuelPhase, playing: audio.fuelPlaying });
  }

  // ---- the fire -------------------------------------------------------------------------------
  // Two clocks, both of them his: the barn he starts in, and every hedge he hides in. Standing still
  // used to be free; now it is the one thing the field punishes on a timer.
  if (world.screen === 'play') {
    if (world.fz > -CORN.fieldStart) {
      world.barnT = (world.barnT ?? 0) + dt;
      // The match is struck a few seconds in, not on the frame the run starts.
      const lit = world.barnT >= FIRE.barn.ignite;
      const burnT = Math.max(0, world.barnT - FIRE.barn.ignite);
      const frac = burnT / FIRE.barn.grace;
      if (!lit) {
        if (world.barnT > FIRE.barn.ignite - 1.1 && !world.barnSpark) {
          world.barnSpark = true;
          hud.status('Something is burning in the kitchen.');
          audio.alert(0);
        }
      } else if (!world.barnWarned && frac >= FIRE.barn.warn) {
        world.barnWarned = true;
        hud.callout('THE BARN IS GOING UP', 'red');
        // The callout is gone in a second; this stays up long enough to read and act on.
        hud.hint('The barn is burning — get out', 4200);
        silasMutter('fire');
        audio.alert(1);
      }
      // Wall fires behind him every second and a half: the building is burning in his mirrors too.
      if (lit) world.barnTrailT = (world.barnTrailT ?? 0) - dt;
      if (lit && world.barnTrailT <= 0 && fire) {
        world.barnTrailT = FIRE.barn.trail;
        const side = -(world.barnTrailSide ?? 1);
        world.barnTrailSide = side;
        const ahead = world.fz - (4.5 + Math.random() * 4.5);
        fire.ignite(side * (7.2 + Math.random() * 2.4), 0.5, ahead, {
          strength: 1.5,
          life: FIRE.barn.life,
          radius: 1.1,
        });
      }
      if (lit && frac > 0.35) {
        const left = Math.max(0, Math.ceil(FIRE.barn.grace - burnT));
        if (left !== world.barnTick) {
          world.barnTick = left;
          hud.status(`The barn is burning · ${left}`);
        }
      }
      if (burnT >= FIRE.barn.grace) {
        burnUp();
        return;
      }
    }

    if (world.hidden) {
      world.hideT = (world.hideT ?? 0) + dt;
      // The prompt in the middle of the screen is the one place he is looking while he hides.
      world.hideMatchLeft = world.hideT >= FIRE.bush.warn ? Math.max(0, FIRE.bush.hold - world.hideT) : 0;
      if (!world.hideWarned && world.hideT >= FIRE.bush.warn) {
        world.hideWarned = true;
        hud.callout('HE HAS A MATCH', 'red');
        silasMutter('fire');
        audio.alert(1);
      }
      if (world.hideT >= FIRE.bush.warn) {
        // A callout goes past in a second; the status line counts the match down, so leaving is a
        // decision he can see rather than a surprise.
        const left = Math.max(1, Math.ceil(FIRE.bush.hold - world.hideT));
        hud.status(`He has a match \u00b7 ${left}`);
      }
      if (world.hideT >= FIRE.bush.hold) igniteBush();
    }
  }

  // A gate is a duel until it is broken: the run stops, the cook steps out, the field waits.
  if (
    world.screen === 'play' &&
    !world.bossActive &&
    world.nextBoss < BOSSES.length &&
    world.distance >= BOSSES[world.nextBoss].gate
  ) {
    startBoss(world.nextBoss);
  }
  if (world.bossActive) {
    bossUpdate(dt);
    return;
  }
  hud.bossMode(false);

  const sneaking = (held.has('ControlLeft') || held.has('ControlRight')) && !world.hidden;
  world.sneaking = sneaking;

  // Free control: the throttle is the only thing that moves Kip, and the stick turns his heading.
  // Releasing coasts him to a stop inside DRIVE.release; a bush caps him to a shuffle.
  const bot = simulating ? world.bot : null;
  const dashFactor = world.dashT > 0 ? RUN.dashBoost : 1;
  const gate = dashFactor * world.settings.speed * (combat.overdrive ? 1.3 : 1) * (sneaking ? 0.72 : 1);
  const top = world.hidden
    ? BUSH.hiddenSpeed
    : Math.min(DRIVE.max, DRIVE.start + world.distance * 0.0132) * gate;
  // No auto-throttle on touch: the left stick and the pad's buttons are the only things that move
  // Kip, so a phone player drives him exactly the way a keyboard player does.
  const throttle = bot
    ? bot.throttle
    : (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) -
      (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
  const reverseTop = world.hidden ? BUSH.hiddenSpeed * 0.6 : DRIVE.reverse * gate;
  const targetSpeed = throttle > 0 ? top : throttle < 0 ? -reverseTop : 0;
  const toward = targetSpeed - world.speed;
  // Released, he stops on a flat brake sized when the throttle let go, so the stop takes DRIVE.release
  // at whatever speed he was carrying, rather than trailing off as a decay.
  if (throttle !== 0) world.coastRate = Math.abs(world.speed) / DRIVE.release;
  const rate =
    throttle === 0
      ? world.coastRate || DRIVE.accel
      : Math.abs(targetSpeed) > Math.abs(world.speed)
        ? DRIVE.accel * gate
        : DRIVE.brake;
  world.speed += Math.sign(toward) * Math.min(Math.abs(toward), rate * dt);
  if (throttle === 0 && Math.abs(world.speed) < 0.05) world.speed = 0;
  world.throttle = throttle;

  // The heading does the steering: no strafe, no lanes, and the camera rides behind it.
  const turnInput = bot
    ? Math.max(-1, Math.min(1, bot.turn ?? 0))
    : (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) -
      (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
  world.heading += turnInput * DRIVE.turn * mods.laneEase * dt * (world.hidden ? 0.5 : 1);
  world.turn += (turnInput - world.turn) * Math.min(1, dt * 8);

  const headX = Math.sin(world.heading);
  const headZ = -Math.cos(world.heading);
  world.fx += headX * world.speed * dt;
  world.fz += headZ * world.speed * dt;

  // Distance is measured toward the gate only: turning and reversing earn nothing.
  world.distance = Math.max(world.distance, -world.fz);

  // The dead ends: a hedge box open at the near end, closed at the far one. Walking in costs the
  // metres it takes to back out, which is the whole point of it being there.
  if (deadEnds) {
    const pocket = deadEnds.clamp(world.fx, world.fz);
    if (pocket.pocket) {
      world.fx = pocket.x;
      world.fz = pocket.z;
      if (!world.inPocket) {
        world.inPocket = true;
        hud.callout('DEAD END', 'red');
        hud.status('Back out. He is gaining.');
        audio.alert(1);
      }
    } else if (world.inPocket) {
      world.inPocket = false;
    }
  }
  if (arena) arena.update(dt);
  cornField?.update(performance.now() / 1000, world.distance);
  barn?.update(world.distance, dt, world.doorT ?? 1);
  // The barn and its yard are a head start, not a score: metres only pay once he is in the corn.
  const gained = Math.max(0, -headZ * world.speed) * dt;
  if (world.distance >= CORN.fieldStart) {
    world.score += gained * SCORE.perMetre * (1 + mods.scoreScale) * (combat.overdrive ? 2 : 1);
  }

  // The hedge at either edge is solid: it costs a life and throws Kip back into the field.
  if (world.fx < -FIELD.halfWidth) {
    world.fx = -FIELD.halfWidth;
    bumpHedge(-1);
  } else if (world.fx > FIELD.halfWidth) {
    world.fx = FIELD.halfWidth;
    bumpHedge(1);
  }
  if (world.fz > 0) world.fz = 0;
  world.x = world.fx;
  world.lane = world.fx < -3.7 ? 0 : world.fx > 3.7 ? 2 : 1;

  if (world.airborne) {
    world.vy += TURKEY.gravity * mods.gravity * dt;
    world.y += world.vy * dt;
    if (world.y <= 0) {
      world.y = 0;
      world.vy = 0;
      world.airborne = false;
    }
  }

  if (jumpBuffer > 0) {
    jumpBuffer -= dt;
    if (!world.airborne) {
      jumpBuffer = 0;
      jump();
    }
  }

  if (world.slideT > 0) {
    world.slideT -= dt;
    if (world.slideT <= 0) world.sliding = false;
  }
  if (world.dashT > 0) world.dashT -= dt;
  if (world.dashCd > 0) world.dashCd -= dt;
  if (world.invuln > 0) world.invuln -= dt;
  if (world.gobbleFlash > 0) world.gobbleFlash -= dt;

  // Checked before the heat decays, or a full gauge is never quite full at the check.
  if (combat.heat >= 99.5 && !combat.overdrive) {
    combat.startOverdrive();
    hud.callout('OVERDRIVE', 'red');
    audio.parry(9);
    buzz([20, 30, 40]);
  }
  combat.step(dt);
  if (combat.parryArmed) {
    const blade = aimBlade() || nearbyBlade(3.2);
    if (blade) resolveDeflection(blade);
  }
  // The HUD reads the combo and cooldown the rank does, so its counter cannot drift from it.
  world.combo = combat.combo;
  world.parryGlow = combat.parryCooldown <= 0 ? 1 : 0;

  kip.root.position.set(world.fx, world.y, world.fz);
  // The rig is modelled looking down +z while the run travels toward -z, so the bird is turned to
  // face his heading rather than away from it.
  kip.root.rotation.y = Math.PI - world.heading - world.turn * 0.16;
  kip.update(dt, {
    airborne: world.airborne,
    sliding: world.sliding,
    dashing: world.dashT > 0,
    speed: world.speed,
    sneaking: world.sneaking,
    parried: world.parriedFlash > 0,
    lean: Math.max(-1, Math.min(1, world.turn)),
    look: lookAtThreat(),
    panic: dangerLevel(),
    gobble: (world.gobbleFlash ?? 0) > 0,
  });
  world.parriedFlash = 0;
  if (particles) particles.update(dt);
  if (fire) fire.update(dt);

  sabotage.update(
    dt,
    { x: world.fx, y: world.y, z: world.fz, sliding: world.sliding, hidden: world.hidden },
    onHazard,
  );

  if (physics) {
    const contacts = physics.step(dt, { x: world.fx, y: world.y, z: world.fz }, 0.72);
    for (const contact of contacts) {
      if (contact.kind === 'knife' && !contact.knife.parried) {
        physics.removeKnife(contact.knife);
        takeHit();
        break;
      }
    }
  }

  // ---- the hunt ------------------------------------------------------------------------------
  // He is a hunter in the same field: he walks toward the gate, sees 24 m down a 70° cone, hears a
  // run at 20 m (4 m if Kip is quiet), and comes for the last spot he saw or heard.
  const silas = chef.root.position;
  const toKipX = world.fx - silas.x;
  const toKipZ = world.fz - silas.z;
  const toKip = Math.hypot(toKipX, toKipZ);
  world.gap = toKip;

  // Corn ambushes: at set distances Silas breaks out of the standing rows ahead and plants himself
  // across the line, spending the same committed cut the chase already uses, so it is telegraphed.
  if (world.act >= 1) {
    if (!world.ambushDone) world.ambushDone = [];
    const due = CORN.ambushAt.find(
      (spot) => !world.ambushDone.includes(spot) && world.distance >= spot,
    );
    if (due !== undefined && world.silasCutCd <= 0 && world.silasStun <= 0) {
      world.ambushDone.push(due);
      const side = world.ambushSide ?? 1;
      world.ambushSide = -side;
      world.silasCutFast = true;
      world.silasCutLeg = 0;
      world.silasCutT = SEEK.cutTime;
      world.silasCutCd = SEEK.cutCooldown;
      // He comes out of a standing clump of corn in the lane, not from the abstract edge of the field.
      const clump = clumpNear(world.distance + 8, side);
      world.silasCutX = Math.max(-FIELD.halfWidth + 1.2, Math.min(FIELD.halfWidth - 1.2, clump.x));
      world.silasCutZ = clump.z;
      audio.whoosh();
      hud.callout('SILAS BURSTS OUT OF THE CORN', 'red');
      audio.alert(1);
    }
  }

  let seen = false;
  if (!world.hidden && toKip > 0.01 && toKip <= SEEK.sight) {
    const lookX = Math.sin(chef.root.rotation.y);
    const lookZ = Math.cos(chef.root.rotation.y);
    const facing = (toKipX * lookX + toKipZ * lookZ) / toKip;
    if (facing > Math.cos(SEEK.cone / 2)) {
      seen = !roamField.blocksSight(silas.x, silas.z, world.fx, world.fz, sabotage.items);
    }
  }

  if (world.noise) {
    world.noise.t -= dt;
    if (world.noise.t <= 0) world.noise = null;
  }
  let heard = null;
  if (world.noise) {
    if (Math.hypot(world.noise.x - silas.x, world.noise.z - silas.z) <= world.noise.radius) heard = world.noise;
  } else if (!world.hidden && world.silasDeaf <= 0) {
    if (toKip <= (sneaking ? SEEK.hearSneak : SEEK.hearRun)) heard = { x: world.fx, z: world.fz };
  }

  const hadFix = world.silasFixT > 0;
  if (seen || heard) {
    world.silasFixX = seen ? world.fx : heard.x;
    world.silasFixZ = seen ? world.fz : heard.z;
    world.silasFixT = SEEK.fixTime;
    // One shout per acquisition, not one per frame of the same sighting.
    if (!hadFix && world.silasSweep <= 0 && world.time - (world.silasCallAt ?? -99) > 2.5) {
      world.silasCallAt = world.time;
      // If he is behind a running bird he cannot cut it off, and the shout is the only way to see him.
      const along = (world.fx - silas.x) * headX + (world.fz - silas.z) * headZ;
      const onTail = along > 2 && world.speed > SEEK.cutMaxSpeed && toKip < SEEK.tailWarn;
      hud.callout(onTail ? "HE'S ON YOUR TAIL" : "HE'S COMING", 'red');
      silasMutter('spot');
      audio.alert(1);
    }
  } else if (world.silasFixT > 0) {
    if (!world.hidden && world.silasWinded <= 0 && toKip <= SEEK.track) {
      // A chase does not lose a bird it can still see: the fix follows Kip while he is this close.
      world.silasFixX = world.fx;
      world.silasFixZ = world.fz;
      world.silasFixT = Math.max(world.silasFixT, 1.5);
    } else {
      world.silasFixT = Math.max(0, world.silasFixT - dt);
    }
    if (world.silasFixT === 0) {
      hud.callout("HE'S SEARCHING", 'gold');
      silasMutter('search');
      audio.search();
    }
  }

  if (world.silasStun > 0) world.silasStun -= dt;
  if (world.silasSweep > 0) world.silasSweep -= dt;
  if (world.silasDeaf > 0) world.silasDeaf -= dt;
  if (world.silasWinded > 0) world.silasWinded -= dt;
  if (world.silasCutT > 0) world.silasCutT -= dt;
  if (world.silasCutCd > 0) world.silasCutCd -= dt;

  let mode = 'search';
  let speed = SEEK.searchSpeed;
  let target = { x: world.silasFixX * 0.5, z: -FIELD.length };
  let sweeping = world.silasSweep > 0;

  if (world.silasFixT > 0 && !sweeping) {
    // Along Kip's travel line: positive means Kip is ahead of him, negative means he is ahead of Kip.
    const along = toKipX * headX + toKipZ * headZ;
    if (world.silasCutT > 0) {
      // The wide line has two legs: swing out level with Kip so the run never passes through him,
      // then cross in front to a spot he can see, and turn back from there.
      const legX = world.silasCutLeg === 0 ? world.silasSwingX : world.silasCutX;
      const legZ = world.silasCutLeg === 0 ? world.silasSwingZ : world.silasCutZ;
      mode = 'cut';
      speed = world.silasCutFast ? SEEK.cutFastSpeed : SEEK.cutSpeed;
      target = { x: legX, z: legZ };
      const arrived = Math.hypot(legX - silas.x, legZ - silas.z) < SEEK.cutArrive;
      if (world.silasCutFast) {
        // He does not charge a bird doing thirty: he plants himself just off the road it is on,
        // close enough to read as a block, far enough that a straight run clears him.
        if (arrived) {
          if (world.silasCutLeg === 0) world.silasCutLeg = 1;
          else {
            speed = 0.6;
            if (toKip < 8.5) world.silasCutT = 0;
          }
        }
      } else if (arrived) {
        if (world.silasCutLeg === 0) {
          world.silasCutLeg = 1;
        } else {
          world.silasCutT = 0;
        }
      }
    } else if (
      along > 0 &&
      !world.hidden &&
      world.speed >= SEEK.cutFastMin &&
      world.silasCutCd <= 0 &&
      toKip <= (SEEK.cutFastSpeed - world.speed) * SEEK.cutFastLead + 1.5
    ) {
      // He is on the tail of a fast bird. He cannot run through it: he swings wide of its shoulder
      // and crosses the nose from the side, then plants himself on the line it is already on.
      const side = world.silasSide;
      world.silasSwingX = Math.max(
        -FIELD.halfWidth + 1.5,
        Math.min(FIELD.halfWidth - 1.5, world.fx + headX * world.speed * SEEK.cutFastLead * 0.5 + Math.cos(world.heading) * 9 * side),
      );
      world.silasSwingZ =
        world.fz + headZ * world.speed * SEEK.cutFastLead * 0.5 + Math.sin(world.heading) * 9 * side;
      world.silasCutX = Math.max(
        -FIELD.halfWidth + 1.5,
        Math.min(
          FIELD.halfWidth - 1.5,
          world.fx + headX * world.speed * SEEK.cutFastLead + Math.cos(world.heading) * SEEK.cutFastPlant * side,
        ),
      );
      world.silasCutZ =
        world.fz + headZ * world.speed * SEEK.cutFastLead + Math.sin(world.heading) * SEEK.cutFastPlant * side;
      world.silasCutLeg = 0;
      world.silasSide = -side;
      world.silasCutT = SEEK.cutFastLead + 0.6;
      world.silasCutCd = SEEK.cutFastCd;
      world.silasCutFast = true;
      mode = 'cut';
      speed = SEEK.cutFastSpeed;
      target = { x: world.silasCutX, z: world.silasCutZ };
      hud.callout("HE'S CUTTING YOU OFF", 'red');
      audio.alert(1);
    } else if (
      along > SEEK.cutTrigger &&
      !world.hidden &&
      world.speed < SEEK.cutMaxSpeed &&
      world.silasCutCd <= 0
    ) {
      // He cannot outrun a sprinting bird from behind, so he takes the corner and comes back at it.
      const side = world.silasSide;
      const rightX = Math.cos(world.heading);
      const rightZ = Math.sin(world.heading);
      world.silasSwingX = Math.max(
        -FIELD.halfWidth + 1.5,
        Math.min(FIELD.halfWidth - 1.5, world.fx + rightX * SEEK.cutSwing * side + headX * 2),
      );
      world.silasSwingZ = world.fz + rightZ * SEEK.cutSwing * side + headZ * 2;
      world.silasCutX = Math.max(
        -FIELD.halfWidth + 1.5,
        Math.min(FIELD.halfWidth - 1.5, world.fx + headX * SEEK.cutAhead + rightX * SEEK.cutSide * side),
      );
      world.silasCutZ = world.fz + headZ * SEEK.cutAhead + rightZ * SEEK.cutSide * side;
      world.silasCutLeg = 0;
      world.silasCutT = SEEK.cutTime;
      world.silasCutCd = SEEK.cutCooldown;
      world.silasCutFast = false;
      world.silasSide = -side;
      mode = 'cut';
      speed = SEEK.cutSpeed;
      target = { x: world.silasCutX, z: world.silasCutZ };
      hud.callout("HE'S CUTTING YOU OFF", 'red');
      audio.alert(1);
    } else {
      // A lost bird is a straight line: he runs the field at a sprint until he is back on the tail,
      // then has to walk it in. Sprints are the only way a man stays in a race with a bird.
      const sprint = toKip > SEEK.sprintAt && world.speed > SEEK.cutMaxSpeed;
      mode = sprint ? 'sprint' : 'charge';
      speed = sprint ? SEEK.sprintSpeed : SEEK.chaseSpeed;
      target = { x: world.silasFixX, z: world.silasFixZ };
      if (!seen && Math.hypot(target.x - silas.x, target.z - silas.z) < 1.4) {
        // He reached the spot and nothing is here: a standing search, then on toward the gate.
        world.silasFixT = 0;
        world.silasSweep = SEEK.searchPause;
        sweeping = true;
        hud.callout("HE'S SEARCHING", 'gold');
      silasMutter('search');
        audio.search();
      }
    }
  }
  if (sweeping) {
    mode = 'search';
    speed = 0;
    target = { x: silas.x, z: silas.z };
  } else if (world.silasFixT <= 0 && world.silasStun <= 0 && world.speed > SEEK.cutMaxSpeed) {
    // He lost the bird but not the race: there is one gate, and he can run for it.
    mode = 'search';
    speed = SEEK.sprintSpeed;
    target = { x: 0, z: -FIELD.length };
  }
  // How hard he is trying, by how many gates Kip has broken. Tier 0 is the teaching stretch: he
  // stands in the field and shouts, because the first two hundred metres are about the bird.
  const tier = SILAS_TIERS[Math.min(world.silasTier, SILAS_TIERS.length - 1)];
  world.silasTrying = tier.name;
  if (world.silasTier === 0) {
    mode = 'watching';
    speed = tier.speed;
    sweeping = false;
    target = { x: 2.6, z: -22 };
  } else {
    speed = Math.min(speed, tier.chase);
  }
  // While he is not trying, he keeps up a running commentary at the field.
  if (world.silasTier === 0 && world.time - (world.silasMutterAt ?? -99) > 9) {
    world.silasMutterAt = world.time;
    silasMutter('watching');
  }

  world.silasMode = mode;
  world.silasPhase = sweeping ? 'sweep' : mode;

  // Inside the barn Silas can crowd him but not catch him: the run starts properly at the door.
  const barnSafe = world.distance < CORN.fieldStart;
  if (tier.catch && !barnSafe && world.countdown <= 0 && !world.hidden && world.invuln <= 0 && world.silasStun <= 0 && toKip < SEEK.catchRadius) {
    hud.callout("HE'S ON YOU", 'red');
    silasMutter('catch');
    audio.alert(2);
    caughtBySilas();
  }

  const armed =
    mode === 'chase' &&
    world.countdown <= 0 &&
    !sweeping &&
    !world.hidden &&
    world.silasStun <= 0 &&
    world.speed <= SEEK.cutMaxSpeed &&
    toKip < SEEK.throwRange;
  const chefOut = chef.update(dt, {
    target,
    speed,
    armed,
    sweeping,
    // How often he throws is the tier's business: a cook who is not trying throws nothing at all.
    throwEvery: tier.throwEvery,
    recovering: world.silasWinded > 0,
  });

  if (chefOut.letGo && physics) {
    // He throws where Kip is going, not where he was: a turn mid-throw beats him.
    physics.throwKnife(
      scratch.set(chefOut.hand.x, chefOut.hand.y, chefOut.hand.z).clone(),
      new THREE.Vector3(
        world.fx + headX * world.speed * SEEK.lead,
        world.y + 0.95,
        world.fz + headZ * world.speed * SEEK.lead,
      ),
      (25 + Math.random() * 6) * mods.knifeSpeed,
    );
    audio.whoosh();
    world.throws = (world.throws ?? 0) + 1;
    if (world.throws % 3 === 1) hud.status('GET BACK IN THE PAN!');
    if (world.throws % 4 === 1) silasMutter('spot');
  }

  // The meter reads the hunt itself: a fix is spotted, a sweep is searching, an empty field is quiet.
  world.suspicion = seen ? 100 : world.silasFixT > 0 ? 68 : sweeping ? 40 : 0;
  world.stealthStatus = world.hidden
    ? 'hidden'
    : seen
      ? 'spotted'
      : world.silasFixT > 0
        ? 'suspicious'
        : sweeping
          ? 'searching'
          : 'unseen';
  world.searching = mode === 'search';
  if (world.distance >= RUN.escapeMetres) {
    escapeWin();
    return;
  }

  // The draft opens on the boundary of the act after the one being played, once.
  const nextActIndex = world.act + 1;
  if (ACTS[nextActIndex] && world.distance >= ACTS[nextActIndex].start) {
    // Leaving a draft-free act (the barn) hands straight over to the next one.
    if (ACTS[world.act] && ACTS[world.act].draft === false) {
      world.act = nextActIndex;
      applyAct(nextActIndex);
    } else {
      openDraft(nextActIndex);
    }
    // Every new stretch of field is his newest scheme. He announces it; the bird is unimpressed.
    const nextScheme = SCHEMES[nextActIndex];
    if (nextScheme) {
      hud.callout(`PLAN: ${nextScheme.name}`, 'gold');
      silasMutter('plan');
      kipTaunt('plan');
    }
  }

  portal.visible = world.distance > 1030;
  if (portal.visible) {
    // The gate stands at the end of the field, not at a fixed distance in front of the camera.
    portal.position.set(0, 2.6, -RUN.escapeMetres);
    ring.rotation.z = world.time * 0.6;
    veil.material.opacity = 0.35 + Math.sin(world.time * 6) * 0.15;
    lighting.setPortal(portal.position, true);
  } else {
    lighting.setPortal(portal.position, false);
  }

  const ovens = sabotage.nearestOvens(world.fz);
  lighting.follow(scratch.set(world.fx, 0, world.fz), ovens);

  // The ground texture tracks Kip, so the farm reads as standing still around him.
  fieldMaterial.map.offset.set(world.fx / 1.8, world.fz / 4.6);

  world.score = Math.max(world.score, 0);
  world.hidePrompt = !world.hidden && !!bushHere();
  world.turnPrompt = false;
  if (!simulating) {
    hud.update(world, actAt(world.distance).name);
    let armed = false;
    for (const knife of physics.knives) {
      if (!knife.alive || knife.parried) continue;
      const t = knife.body.translation();
      if (Math.hypot(t.x - world.x, t.z) < 5.5) {
        armed = true;
        break;
      }
    }
    hud.aim(pointerScreen.x, pointerScreen.y, armed, !world.hidden);
    hud.combat(combat.rank, combat.heat, combat.overdrive);
    hud.stance({ name: stance.stance.name, ki: stance.ki, pulse: stance.pulseOpen });
  }

  killCam.push(world.fx, world.y, world.fz, chef.root.position.x, chef.root.position.z, world.gap, world.speed, 0);
}

function openDraft(nextIndex) {
  leaveCover();
  cancelTurn();
  world.screen = 'draft';
  feel.setSlowmo(0.12, 6);
  audio.bed(false);
  audio.fuelStop();
  hud.fuelHide();
  const cards = drawCards(taken);
  draft.show(cards, (card) => applyCard(card, nextIndex));
}

/** Applies a drafted card and drops back into the run at the next act. */
function applyCard(card, nextIndex) {
  taken.push(card.id);
  card.apply(mods);
  if (card.id === 'featherweight') {
    world.lives = Math.min(RUN.lives + mods.extraLife, world.lives + 1);
    world.lifeSlots = Math.max(world.lifeSlots, world.lives);
  }
  // A breather at the boundary: he loses the fix and stands off while Kip picks up the run again.
  world.silasFixT = 0;
  world.silasSweep = 0;
  world.silasStun = Math.max(world.silasStun, 1.4 + mods.mercy);
  world.act = nextIndex;
  applyAct(nextIndex);
  audio.bed(true);
  feel.setSlowmo(1, 5);
  world.screen = 'play';
  hud.show('play');
  hud.status('Pantry Protocol: ' + card.name);
  // A parting gift on the road ahead, never closer than a moment's notice.
  const trap = sabotage.spawnObstacle('low', world.fx + (Math.random() < 0.5 ? -2.6 : 2.6), world.fz - 30);
  if (trap) {
    hud.callout('HE KNOWS WHERE YOU RUN', 'red');
    audio.alert(1);
  }
}

function dyingUpdate(raw) {
  dyingTimer += raw;
  // 250 ms of impact freeze on the collision frame before the replay starts moving.
  if (dyingTimer < 0.25) {
    replayT = 0;
  } else {
    replayT = Math.min(1, (dyingTimer - 0.25) / 1.45);
  }
  const sample = killCam.sample(replayT);
  kip.root.position.set(sample.kipX, sample.kipY, sample.kipZ);
  chef.root.position.set(sample.chefX, 0, sample.chefZ);
  if (dyingTimer > 1.7) finishRun();
}

function frame(now) {
  const raw = Math.min(0.05, (now - last) / 1000);
  last = now;
  governor.update(raw);
  hud.tick(raw);
  gamepad.poll();
  flash.update(raw);
  dress.update(raw, camera);

  // Once the governor has stepped down, the shadow map redraws every second or third frame.
  const shadowEvery = governor.shadowEvery;
  renderer.shadowMap.autoUpdate = shadowEvery === 1;
  if (shadowEvery > 1 && frameIndex % shadowEvery === 0) renderer.shadowMap.needsUpdate = true;
  frameIndex += 1;

  if (swoopT < 1) swoopT = Math.min(1, swoopT + raw / 0.62);

  if (world.screen === 'play') {
    // The world starts slow under the dolly and is at full speed when it lands.
    const ramp = swoopT < 1 ? 0.3 + 0.7 * swoopT : 1;
    const dt = feel.update(raw) * ramp;
    if (dt > 0) playUpdate(dt);
  } else if (world.screen === 'dying') {
    feel.update(raw);
    dyingUpdate(raw);
  } else if (world.screen === 'title' || world.screen === 'setup') {
    clock += raw;
    if (bossRig.root.visible) {
      bossRig.update(raw, 'ready', 1);
      cameoQuoteT += raw;
      if (cameoQuoteT > 9) {
        cameoQuoteT = 0;
        cycleCameo();
      }
    }
    kip.root.position.set(1.7, 0, -5.2);
    // The title card is a portrait: he faces the lens, then turns away when the run starts.
    kip.root.rotation.y = 0;
    kip.update(raw, { airborne: false, sliding: false, dashing: false, speed: 6 });
    countertop.update(raw, clock);
    lighting.follow(scratch.set(0, 0, -5), []);
    hud.update(world, ACTS[0].name);
  } else if (world.screen === 'draft') {
    clock += raw;
    feel.update(raw);
    countertop.update(raw, clock);
  } else if (world.screen === 'paused') {
    feel.update(raw);
  }

  if (world.screen !== 'paused') updateCamera(world.screen === 'title' || world.screen === 'setup' ? 0.016 : raw);
  // The sky is a dome around the camera, not around the origin: it has to move with the run.
  sky.mesh.position.copy(camera.position);
  ink.render(scene, camera);
  fire?.overlay(renderer, camera);
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ input */

// Throttle and steering are held keys, not lane taps: the run reads them every frame.
const DRIVE_KEYS = new Set([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
]);
const held = new Set();

window.addEventListener('keydown', (event) => {
  if (event.repeat) {
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(event.code)) event.preventDefault();
    return;
  }

  if (draft.isOpen) {
    if (draft.handleKey(event)) {
      event.preventDefault();
      return;
    }
  }

  if (event.code === 'ControlLeft' || event.code === 'ControlRight') {
    held.add(event.code);
    if (world.screen === 'play') event.preventDefault();
    return;
  }

  if (event.code === 'KeyE' && world.screen === 'play') {
    if (world.hidden) popOut();
    else tryHide();
    event.preventDefault();
    return;
  }

  if (event.code === 'KeyM') {
    audio.toggle();
    applyDisplaySettings();
    return;
  }

  if (event.code === 'KeyP' || event.code === 'Escape') {
    if (world.screen === 'play') pauseGame();
    else if (world.screen === 'paused') resumeGame();
    else return;
    event.preventDefault();
    return;
  }

  if (world.screen === 'setup') {
    if (event.code === 'Space' || event.code === 'Enter' || event.code === 'KeyN') {
      event.preventDefault();
      beginRun();
      return;
    }
    if (event.code === 'Escape' || event.code === 'KeyB') {
      event.preventDefault();
      showTitle();
      return;
    }
    return;
  }

  if (world.screen === 'title') {
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      openSetup();
    }
    if (event.code === 'KeyB') {
      countertop.cycleTemp();
      hud.titleStats(world.best, `${countertop.settings.label} · ${MODES[countertop.mode].name}`);
    }
    if (event.code === 'KeyV') {
      countertop.toggleMode();
      applyAct(world.act);
      hud.titleStats(world.best, `${countertop.settings.label} · ${MODES[countertop.mode].name}`);
    }
    return;
  }

  if (world.screen === 'over') {
    if (event.code === 'KeyR' || event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      audio.unlock();
      startRun();
    }
    return;
  }

  if (world.screen === 'reward') {
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      applyReward();
    }
    return;
  }

  if (world.screen !== 'play') return;

  // A live call eats W/A/S/D: while a cleaver is coming, W is a note, not the throttle.
  if (world.bossActive && callPress(CALL_KEYS[event.code])) {
    held.delete(event.code);
    event.preventDefault();
    return;
  }
  if (DRIVE_KEYS.has(event.code)) {
    held.add(event.code);
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyI') {
    hud.callout(ink.toggle() ? 'NOTEBOOK' : 'CAMERA', 'gold');
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyR') {
    kiPulse();
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyQ') {
    const next = stance.cycle();
    hud.callout(`${next.name} STANCE \u2014 ${next.note}`, 'gold');
    audio.turn();
    event.preventDefault();
    return;
  }
  if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
    const next = stance.set(Number(event.code.slice(5)) - 1);
    hud.callout(`${next.name} STANCE \u2014 ${next.note}`, 'gold');
    audio.turn();
    event.preventDefault();
    return;
  }
  if (event.code === 'Space') {
    if (world.hidden) {
      popOut();
      event.preventDefault();
      return;
    }
    if (world.bossActive && duel.staggered) {
      bossGobble();
      event.preventDefault();
      return;
    }
    jump();
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyC') {
    slide();
    event.preventDefault();
    return;
  }
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    dash();
    return;
  }
  if (event.code === 'KeyF') {
    tryParry();
    event.preventDefault();
    return;
  }
  if (event.code === 'KeyG') {
    if (world.bossActive) {
      bossGobble();
      return;
    }
    gobble();
  }
});

window.addEventListener('keyup', (event) => {
  held.delete(event.code);
});

window.addEventListener('blur', () => {
  held.clear();
});

canvas.addEventListener('pointermove', (event) => {
  pointerNdc.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);
  pointerScreen.x = event.clientX;
  pointerScreen.y = event.clientY;
  if (world.screen === 'play') hud.aim(pointerScreen.x, pointerScreen.y, false, true);
});

canvas.addEventListener('pointerdown', (event) => {
  audio.unlock();
  pointerNdc.set((event.clientX / window.innerWidth) * 2 - 1, -(event.clientY / window.innerHeight) * 2 + 1);

  // A trackpad swipe is a mouse drag, so the gesture is tracked for every pointer type. Mouse users
  // still get their parry on the press; the release can then also read as a swipe.
  if (world.screen === 'play') {
    touch = {
      x: event.clientX,
      y: event.clientY,
      when: performance.now(),
      id: event.pointerId,
      type: event.pointerType,
      screen: world.screen,
    };
  }

  if (world.screen === 'title') {
    const hit = countertop.pick(pointerNdc.x, pointerNdc.y, camera);
    if (hit === 'boat') {
      // The props and the chips are two views of the same state.
      custom.cycleBuild();
      hud.status(`${custom.build.name}: ${custom.build.text}`);
      return;
    }
    if (hit === 'dial') {
      countertop.cycleTemp();
      hud.titleStats(world.best, `${countertop.settings.label} · ${MODES[countertop.mode].name}`);
      return;
    }
    if (hit === 'prism') {
      camMode = (camMode + 1) % CAMERAS.length;
      hud.status(`${CAMERAS[camMode].name}`);
      return;
    }
    startRun();
    return;
  }

  if (world.screen === 'over') {
    startRun();
    return;
  }

  if (world.screen === 'reward') {
    applyReward();
    return;
  }

  if (world.screen === 'play' && event.pointerType !== 'touch') tryParry();
});

// Touch: swipe sideways to change lane, up to flutter, down to slide, short tap to parry.
canvas.addEventListener('pointerup', (event) => {
  if (!touch || event.pointerId !== touch.id) return;
  const gesture = touch;
  touch = null;
  if (gesture.screen !== 'play' || world.screen !== 'play') return;

  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  const held = performance.now() - gesture.when;

  if (Math.abs(dx) > 38 && Math.abs(dx) > Math.abs(dy)) {
    // A swipe is a shove on the heading: tap as often as you like, the bird keeps turning.
    world.heading += (dx > 0 ? 1 : -1) * 0.22;
    return;
  }
  if (dy < -38) {
    jump();
    return;
  }
  if (dy > 38) {
    slide();
    return;
  }
  // A mouse already parried on the press; a touch tap is the only parry in this branch.
  if (gesture.type === 'touch' && held < 280) tryParry();
});

// A phone that takes the tab away, or the GPU reclaiming the canvas, must not leave a frozen black
// frame: pause the run so it can be resumed, and let the browser restore the context.
// The event is dispatched on the document, not the window.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    audio.resume();
    return;
  }
  audio.suspend();
  // A draft is already a standing start: pausing it would stack the pause screen under the cards
  // and resume the run with the draft still open, so only a live run is paused here.
  if (world.screen === 'play') pauseGame();
});

canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  if (world.screen === 'play') pauseGame();
  hud.status('The browser took the graphics context back. It restores when you return.');
});

canvas.addEventListener('webglcontextrestored', () => {
  hud.status('Graphics restored. Press P to run on.');
});

window.addEventListener('resize', () => {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
});

/* ------------------------------------------------------------------ boot and shots */

function readBest() {
  try {
    return Number(localStorage.getItem('fowl-protocol-best') ?? 0) || 0;
  } catch {
    return 0;
  }
}

// A tiny autopilot for the staged screenshots: it reads the same hazards the player does and does
// what a good player would, so the captures show the real game at real distances.
function autopilot() {
  // It only exists to stage a capture: throttle down and drift back onto the field's centre line.
  world.bot = { throttle: 1, turn: Math.max(-1, Math.min(1, (0 - world.fx) * 0.4)) };
  if (world.dashCd <= 0 && world.gap < 6) dash();
}

function simulate(seconds, drive = true, stopAtDraft = false) {
  const step = 1 / 60;
  simulating = true;
  world.bot = { throttle: 1, targetX: world.x };
  audio.silence(true);
  let remaining = seconds;
  while (remaining > 0 && world.screen === 'play') {
    if (drive) autopilot();
    playUpdate(step);
    if (world.screen === 'draft') {
      if (stopAtDraft) break;
      // A staged run takes the first card offered rather than waiting on a click.
      draft.hide();
      applyCard(drawCards(taken)[0], world.act + 1);
    }
    remaining -= step;
  }
  simulating = false;
  audio.silence(false);
  if (world.screen === 'dying') {
    dyingTimer = 2;
    finishRun();
  }
}

async function boot() {
  try {
    physics = await createPhysics();
  } catch (error) {
    hud.error('Physics failed to start. This browser needs WebAssembly.');
    throw error;
  }

  sabotage = createSabotage(scene, atlas, physics);
  cornField = createCornField(scene);
  barn = createBarn(scene, atlas);
  deadEnds = createDeadEnds(scene);
  arena = createBossArena(scene);
  // Cover is for hiding, not for planting: nothing spawns inside a bush.
  sabotage.setClear((x, z) => !roamField.bushAt(x, z));
  countertop = createCountertop(scene, atlas);
  particles = createParticles(scene, atlas, qualityTier?.particleScale ?? 1);
  // The barn fire and the hedges he torches share one emitter list, so they share one light.
  fire = createFireFX(scene);
  custom.paint();
  bindUi();
  world.best = readBest();

  applyAct(0);
  hud.titleStats(world.best, `${countertop.settings.label} · ${MODES[countertop.mode].name}`);
  hud.show('title');
  applyDisplaySettings();
  hud.update(world, ACTS[0].name);
  countertop.update(0, 0);
  // The cook is already in the kitchen on the first frame, hat and all.
  silasCameo(true);

  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');

  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  await renderer.compileAsync(scene, camera);

  if (shot) {
    try {
      stageShot(shot);
    } catch (error) {
      window.__shotError = String((error && error.stack) || error);
      hud.error('The staged run failed: ' + ((error && error.message) || error));
    }
    return;
  }

  BASE_FOV = camera.fov;

  // Warm every shader on the countertop, so the first parry or burst never stalls a frame.
  if (typeof renderer.compileAsync === 'function') {
    renderer.compileAsync(scene, camera).catch(() => {});
  }

  hud.ready();
  running = true;
  last = performance.now();
  requestAnimationFrame(frame);
}

/**
 * The play capture is composed, not stumbled into: the hazards go where the frame needs them, then
 * the physics is stepped so a thrown blade sits in the air beside the bird.
 */
function showcase() {
  startRun();
  hud.hideHint();
  world.distance = 187;
  world.fz = -187;
  world.score = 214;
  world.gap = 7.4;
  world.corn = 4;
  world.combo = 2;
  world.x = 0;

  sabotage.reset(world.fz);
  sabotage.spawnObstacle('oven', 5, world.fz - 11);
  sabotage.spawnObstacle('hay', -4, world.fz - 16);
  sabotage.spawnObstacle('low', 0, world.fz - 9.5);
  for (let index = 0; index < 4; index += 1) sabotage.spawnCorn(0, world.fz - 8.4 - index * 1.7);
  sabotage.spawnScenery(-7, world.fz - 13);
  sabotage.spawnScenery(8, world.fz - 19);
  sabotage.spawnScenery(-6, world.fz - 27);
  sabotage.spawnScenery(7, world.fz - 7);

  physics.throwKnife(
    new THREE.Vector3(-1.1, 1.95, world.fz - 15),
    new THREE.Vector3(0, 1.2, world.fz),
    22,
  );
  for (let index = 0; index < 12; index += 1) {
    physics.step(1 / 60, { x: 0, y: 0, z: world.fz }, 0.72);
  }

  world.y = 0.74;
  world.airborne = true;
  sabotage.update(0, { x: 0, y: world.y, z: world.fz, sliding: false }, () => {});

  // The hero shot is Kip and the corn: staging the chef beside him only put a broad red back between
  // the camera and the bird, so the shot keeps him out of frame.
  chef.root.visible = false;

  world.y = 0;
  world.airborne = false;
  kip.root.position.set(0, 0, world.fz);
  kip.root.rotation.y = Math.PI;
  kip.update(0.016, { airborne: false, sliding: false, dashing: false, speed: 21, parried: true });
  combat.combo = 7;
  combat.heat = 68;
  combat.comboTimer = 4;
  hud.update(world, actAt(world.distance).name);
  hud.combat(combat.rank, combat.heat, combat.overdrive);
  hud.stance({ name: stance.stance.name, ki: stance.ki, pulse: stance.pulseOpen });
  hud.callout('PERFECT DEFLECTION', 'cyan');
  if (particles) particles.burst(-0.6, 1.5, world.fz - 3, 10, 3, 3);
}

function stageShot(name) {
  hud.ready();
  if (name === 'title') {
    world.screen = 'title';
    hud.show('title');
    chef.root.visible = false;
    kip.root.position.set(1.7, 0, -5.2);
    kip.root.rotation.y = 0;
    countertop.update(0.016, 1.2);
    camera.position.set(1.7, 2.6, 4.2);
    camera.lookAt(1.7, 1.0, -5.6);
  } else {
    startRun();
    hud.hideHint();
    if (name === 'barn') {
      // The opening frame: Kip on the boards, the stalls either side, the lit doorway ahead.
      world.distance = 6;
      world.fz = -6;
      world.score = 14;
      world.gap = 30;
      world.x = 0;
      simulate(0.25, false);
      hud.clearCallouts();
    } else if (name === 'caught') {
      simulate(42, false);
    } else if (name === 'escaped') {
      world.parries = 9;
      world.gobbles = 4;
      world.near = 12;
      world.score = 7420;
      world.distance = RUN.escapeMetres - 4;
      world.fz = -world.distance;
      world.gap = 6.5;
      simulate(0.6);
    } else if (name === 'barnfire') {
      // The kitchen catching, a few seconds in: he is still in the aisle and the walls ahead are going.
      world.distance = 8;
      world.fz = -8;
      world.score = 30;
      world.gap = 34;
      world.barnT = 0;
      world.barnTrailT = 0;
      for (let i = 0; i < 610 && world.screen === 'play'; i += 1) {
        world.speed = 0;
        playUpdate(1 / 60);
        world.fz = -8;
        world.distance = 8;
        world.x = 0;
      }
      hud.clearCallouts();
      hud.status('The barn is burning \u00b7 8');
    } else if (name === 'bushfire') {
      // A hedge going up under him: he stayed in it too long and Silas brought a match.
      const spot = roamField.spots.find((entry) => entry.z < -110) ?? roamField.spots[0];
      const cover = spot ? roamField.bushAt(spot.x, spot.z) : null;
      if (cover) {
        world.fx = cover.x;
        world.fz = cover.z;
        world.distance = Math.max(0, -cover.z);
        world.x = 0;
        world.bush = cover;
        world.hidden = true;
        world.hideT = FIRE.bush.hold - 0.05;
        world.hideWarned = true;
        kip.setVisible(false);
        // Forty frames hidden: the match is struck and the hedge goes up.
        for (let i = 0; i < 40 && world.screen === 'play'; i += 1) {
          world.speed = 0;
          playUpdate(1 / 60);
          if (world.hidden) {
            world.fx = cover.x;
            world.fz = cover.z;
          }
        }
        // Then he steps clear, so the shot is the burning hedge and not smoke in his face.
        for (let i = 0; i < 95 && world.screen === 'play'; i += 1) {
          world.speed = 0;
          playUpdate(1 / 60);
          world.fx = cover.x - 0.7;
          world.fz = cover.z + 5.4;
          world.x = 0;
          world.distance = Math.max(0, -world.fz);
        }
        hud.clearCallouts();
        hud.status('He set the bush on fire. Of course he did.');
      }
    } else if (name === 'draft') {
      world.distance = 396;
      simulate(6, true, true);
    } else {
      showcase();
    }
  }

  if (name === 'title') {
    kip.update(0.016, { airborne: false, sliding: false, dashing: false, speed: 6 });
    lighting.follow(scratch.set(0, 0, -5), []);
    hud.titleStats(world.best, `${countertop.settings.label} · ${MODES[countertop.mode].name}`);
  } else {
    // A staged distance has to dress the set for that distance: without this the shot keeps the
    // barn's fog and floor while standing in the corn, and renders nearly black.
    const stagedIndex = Math.max(0, ACTS.findIndex((act) => world.distance >= act.start && world.distance < act.end));
    if (stagedIndex !== world.act) {
      world.act = stagedIndex;
      applyAct(stagedIndex);
    }
    hud.update(world, actAt(world.distance).name);
    const close = world.screen === 'over';
    const shotIndoors = world.distance < CORN.fieldStart - 1.5;
    camera.position.set(
      world.fx,
      (shotIndoors ? CAMERA.barnHeight : CAMERA.height) + (close ? 1.1 : 0),
      world.fz + (close ? CAMERA.back + 2.6 : CAMERA.back),
    );
    camera.lookAt(
      world.fx,
      close ? 1.1 : CAMERA.lookHeight + (CAMERAS[camMode] ?? CAMERAS[0]).look,
      world.fz - (close ? 9 : CAMERA.lookAhead),
    );
    lighting.follow(scratch.set(world.fx, 0, world.fz), sabotage.nearestOvens(world.fz));
  }

  if (name === 'play') {
    // The reticle is part of the capture: it shows the mouse is the parry.
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    const blade = physics.knives.find((knife) => knife.alive && !knife.parried);
    const at = blade ? blade.body.translation() : { x: -1.15, y: 1.42, z: -8.4 };
    const mark = new THREE.Vector3(at.x, at.y, at.z).project(camera);
    hud.aim(
      (mark.x * 0.5 + 0.5) * window.innerWidth,
      (-mark.y * 0.5 + 0.5) * window.innerHeight,
      true,
      true,
    );
  }

  ink.render(scene, camera);
  fire?.overlay(renderer, camera);
  window.__shotReady = true;
  running = false;
}

boot();

export { world, renderer, camera, combat, physics, kip, feel, sabotage, chef, roamField };
