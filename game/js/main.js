// Fowl Protocol: Kitchen Zero — the run itself. Boot builds the world once, the loop is fixed-step
// with a scaled clock (hitstop and slow motion are the same lever), and every subsystem is handed
// the same small state object. Nothing in the frame path allocates.

import * as THREE from '../vendor/three.module.min.js';
import { createAtlas, createSky, MODES, TILES } from './palette.js';
import { createPerfGovernor } from './perfGovernor.js';
import { createFeel } from './feel.js';
import { createAudio } from './audioSynth.js';
import { ACTS, RUN, TURKEY, CHASE, SCORE, CAMERA, actAt, actIndexAt } from './storyMap.js';
import { createLighting } from './lightingEngine.js';
import { createPhysics } from './physicsWorld.js';
import { createTurkey } from './turkeyRig.js';
import { createChef } from './farmerAI.js';
import { createSabotage } from './sabotageSystem.js';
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

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(ACTS[0].fog, ACTS[0].fogDensity);
scene.background = new THREE.Color(ACTS[0].sky);

const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 320);
camera.position.set(0.8, 3.4, 5.6);
camera.lookAt(0, 1.0, -6.4);

const atlas = createAtlas(renderer);
const governor = createPerfGovernor(renderer);

const roadMaterial = new THREE.MeshStandardMaterial({
  map: atlas.tile(TILES.wood, 3, 62),
  roughness: 0.86,
});
const fieldMaterial = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.96,
  emissive: 0x160e08,
  emissiveIntensity: 1,
});

const road = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 340), roadMaterial);
road.rotation.x = -Math.PI / 2;
road.position.set(0, 0.002, -150);
road.receiveShadow = true;
scene.add(road);

fieldMaterial.map = atlas.tile(TILES.straw, 70, 110);
const field = new THREE.Mesh(new THREE.PlaneGeometry(220, 340), fieldMaterial);
field.rotation.x = -Math.PI / 2;
field.position.set(0, -0.03, -150);
field.receiveShadow = true;
scene.add(field);

const sky = createSky();
scene.add(sky.mesh);
const fieldColors = [0x8a5a38, 0x7d6a3a, 0x42425a];
const skyGradients = {
  0: ['#26101c', '#5a2620', '#8a4526'],
  1: ['#1a2030', '#463a2a', '#7d5730'],
  2: ['#070a16', '#161d33', '#332a44'],
};

const lighting = createLighting(scene);
const kip = createTurkey(atlas);
scene.add(kip.root);
const chef = createChef(atlas);
scene.add(chef.root);

let sabotage = null;
let countertop = null;
let physics = null;
let particles = null;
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
const pointerScreen = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
const combat = new CombatMomentumController();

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
const prefersReducedMotion =
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const NO_SHAKE = { x: 0, y: 0, roll: 0 };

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
  lane: 1,
  x: 0,
  y: 0,
  vy: 0,
  airborne: false,
  sliding: false,
  slideT: 0,
  dashT: 0,
  dashCd: 0,
  gap: CHASE.startGap,
  lives: RUN.lives,
  score: 0,
  corn: 0,
  parries: 0,
  gobbles: 0,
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
};
const mods = { ...BASE_MODS };
const taken = [];

const pointer = new THREE.Vector2(0, 0);
const pointerNdc = new THREE.Vector2(0, 0);
const scratch = new THREE.Vector3();
const camBase = new THREE.Vector3();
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
  roadMaterial.map = atlas.tile(TILES[act.floor], 3, 62);
  roadMaterial.needsUpdate = true;
  lighting.apply(countertop ? countertop.mode : 'hearth', act);
  if (sabotage) sabotage.setAct(index);
}

function resetWorld() {
  world.distance = 0;
  world.speed = RUN.startSpeed;
  world.lane = 1;
  world.x = 0;
  world.y = 0;
  world.vy = 0;
  world.airborne = false;
  world.sliding = false;
  world.slideT = 0;
  world.dashT = 0;
  world.dashCd = 0;
  world.gap = CHASE.startGap;
  world.lives = RUN.lives;
  world.score = 0;
  world.corn = 0;
  world.parries = 0;
  world.gobbles = 0;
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

  Object.assign(mods, BASE_MODS);
  custom.apply(mods);
  combat.reset();
  taken.length = 0;
  if (sabotage) sabotage.setTuning({ rowGapScale: mods.rowGapScale, hazard: world.settings.hazard });
  hud.clearCallouts();
  if (particles) particles.clear();

  if (sabotage) sabotage.reset(0);
  if (physics) {
    physics.knives.slice().forEach((knife) => physics.removeKnife(knife));
  }
  chef.reset();
  killCam.reset();
  feel.reset();
  audio.resetParryScale();
  applyAct(0);
}

function startRun() {
  resetWorld();
  world.screen = 'play';
  hud.show('play');
  countertop.group.visible = false;
  chef.root.visible = true;
  audio.unlock();
  audio.bed(true);
  feel.setSlowmo(1);
  swoopT = 0;
  swoopFrom.copy(camera.position);
  swoopLook.set(1.7, 1.0, -5.6);
  hud.status('Run for the trees');
}

/* ------------------------------------------------------------------ actions */

function jump() {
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
  if (world.sliding) return;
  world.sliding = true;
  world.slideT = TURKEY.slideTime;
  if (world.airborne) {
    world.vy = Math.min(world.vy, -6);
  }
}

function dash() {
  if (world.dashCd > 0) return;
  world.dashT = RUN.dashTime;
  world.dashCd = RUN.dashCooldown * mods.dashCooldown;
  audio.dash();
  feel.punch(0.02, 0.06);
  hud.callout('PANIC BURN', 'gold');
}

function gobble() {
  world.gobbles += 1;
  world.score += SCORE.gobble;
  world.gap = Math.min(14, world.gap + CHASE.gobbleGap);
  world.gobbleFlash = 0.3;
  audio.gobble();

  // Taunting within a breath of a dodge pays more than taunting into the wind.
  if (world.time - (world.lastDodge ?? -99) < 1.5) {
    world.score += 150;
    world.gap = Math.min(14, world.gap + 0.4);
    hud.callout('CHEEKY +150', 'gold');
    feel.punch(0.02, 0.1);
  } else {
    hud.callout(`WAR GOBBLE +${SCORE.gobble}`, 'gold');
  }
  if (particles) particles.burst(world.x, world.y + 1.1, 0, 14, 3.2, 3.4);
}

function changeLane(direction) {
  const next = Math.max(0, Math.min(2, world.lane + direction));
  if (next === world.lane) return;
  world.lane = next;
}

/** How frightened Kip should look, from whatever is actually near him. */
function dangerLevel() {
  let nearest = 99;
  for (const knife of physics.knives) {
    if (!knife.alive || knife.parried) continue;
    const t = knife.body.translation();
    const away = Math.hypot(t.x - world.x, t.z);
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
    if (t.z > 2) continue;
    const away = Math.hypot(t.x - world.x, t.z);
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
  world.gap -= CHASE.hitGap;
  combat.breakCombo();
  world.combo = combat.combo;
  world.parriedFlash = 0;
  feel.punch(0.07, 0.36);
  audio.hit();
  hud.callout('HIT', 'red');
  if (particles) particles.burst(world.x, world.y + 0.9, 0, 20, 4, 4);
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
  world.gap = Math.min(14, world.gap + (result.outcome === 'perfect' ? 0.9 : 0.5));
  world.score += Math.round(result.points * (1 + mods.scoreScale) * (combat.overdrive ? 2 : 1));
  world.parriedFlash = 1;
  world.lastDodge = world.time;
  if (result.dashReset) world.dashCd = 0;
  if (mods.parryStun) world.gap = Math.min(14, world.gap + 1.1);

  feel.punch(result.outcome === 'perfect' ? 0.038 : 0.02, result.outcome === 'perfect' ? 0.3 : 0.16);
  audio.parry(combat.combo);
  buzz(result.outcome === 'perfect' ? 18 : 10);
  hud.callout(result.outcome === 'perfect' ? 'PERFECT DEFLECTION' : 'DEFLECTED', 'cyan');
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
  if (!physics || world.screen !== 'play') return;
  if (!combat.triggerParry()) return;
  const blade = aimBlade() || nearbyBlade(2.6);
  if (blade) resolveDeflection(blade);
}

/* ------------------------------------------------------------------ chase and hazards */

function onHazard(kind) {
  if (kind === 'corn') {
    world.corn += 1;
    world.score += SCORE.corn * mods.cornValue;
    world.gap = Math.min(14, world.gap + CHASE.cornGap * mods.cornGap);
    audio.pickup();
    return;
  }
  if (kind === 'near') {
    world.near += 1;
    world.score += SCORE.nearMiss;
    world.lastDodge = world.time;
    hud.callout(`CLOSE SHAVE +${SCORE.nearMiss}`, 'gold');
    return;
  }
  if (kind === 'hit') takeHit();
}

function die() {
  if (world.screen !== 'play') return;
  world.screen = 'dying';
  world.escaped = false;
  dyingTimer = 0;
  replayT = 0;
  killCam.capture();
  feel.setSlowmo(0.35, 5);
  audio.fanfare(false);
  hud.show('none');
  audio.bed(false);
}

function escapeWin() {
  if (world.screen !== 'play') return;
  world.screen = 'dying';
  world.escaped = true;
  dyingTimer = 0;
  replayT = 0;
  killCam.capture();
  feel.setSlowmo(0.4, 4);
  audio.fanfare(true);
  hud.show('none');
  audio.bed(false);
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
  hud.report(world, world.escaped, world.best, runArchetype(world, world.escaped));
  hud.show('over');
  photoTag.style.opacity = '0';
}

/* ------------------------------------------------------------------ frame */

function updateCamera(dt) {
  if (world.screen === 'title') {
    camera.position.lerp(scratch.set(1.7, 2.6, 4.2), Math.min(1, dt * 3));
    camera.lookAt(1.7, 1.0, -5.6);
    return;
  }
  if (world.screen === 'dying') {
    // Killer POV: over the chef's shoulder and down the road at Kip, not a side-on diorama.
    const chefX = chef.root.position.x;
    const chefZ = chef.root.position.z;
    camera.position.lerp(
      scratch.set(chefX + 0.95, 2.35, chefZ + 1.7),
      Math.min(1, dt * 3.4),
    );
    camera.lookAt(kip.root.position.x, 1.05, kip.root.position.z);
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

  const view = CAMERAS[camMode] ?? CAMERAS[0];
  const targetX = world.x * 0.55;
  // Lower to the ground while gliding, and widen the lens on a dash or under overdrive: speed reads
  // as speed because the frame changes shape, not because a number goes up.
  const target = scratch.set(
    targetX,
    CAMERA.height + view.height + world.y * 0.42 - (world.airborne ? 0.35 : 0),
    CAMERA.back + view.back + mods.camBack,
  );

  const speedFov = BASE_FOV + (world.dashT > 0 || combat.overdrive ? 8 : 0);
  if (Math.abs(camera.fov - speedFov) > 0.05) {
    camera.fov += (speedFov - camera.fov) * Math.min(1, dt * 6);
    camera.updateProjectionMatrix();
  }
  chaseLook.set(
    world.x * 0.72,
    CAMERA.lookHeight + view.look + world.y * 0.6,
    CAMERA.lookAhead,
  );

  // The follow lerps a base position that the shake is added on top of, so a hit can never drag
  // the framing off its resting point the way lerping from a shaken position would.
  if (swoopT < 1) {
    const eased = swoopT * swoopT * (3 - 2 * swoopT);
    camBase.lerpVectors(swoopFrom, target, eased);
    lookTmp.lerpVectors(swoopLook, chaseLook, eased);
  } else {
    camBase.lerp(target, Math.min(1, dt * 5.5));
    lookTmp.copy(chaseLook);
  }
  camera.position.copy(camBase);
  camera.lookAt(lookTmp);

  const shake = prefersReducedMotion ? NO_SHAKE : feel.offset();
  camera.position.x += shake.x;
  camera.position.y += shake.y;
  camera.rotation.z += shake.roll;
}

function playUpdate(dt) {
  world.time += dt;

  const dashFactor = world.dashT > 0 ? RUN.dashBoost : 1;
  const ramp = Math.min(RUN.maxSpeed, RUN.startSpeed + world.distance * 0.0132);
  world.speed = ramp * dashFactor * world.settings.speed * (combat.overdrive ? 1.3 : 1);
  world.distance += world.speed * dt;
  world.score +=
    world.speed * dt * SCORE.perMetre * (1 + mods.scoreScale) * (combat.overdrive ? 2 : 1);

  world.gap -= CHASE.decay * dt;
  world.gap = Math.min(14, world.gap);

  const targetX = RUN.lanes[world.lane];
  world.x += (targetX - world.x) * Math.min(1, dt * RUN.laneEase * mods.laneEase);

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

  kip.root.position.set(world.x, world.y, 0);
  kip.root.rotation.y = (RUN.lanes[world.lane] - world.x) * 0.12;
  kip.update(dt, {
    airborne: world.airborne,
    sliding: world.sliding,
    dashing: world.dashT > 0,
    speed: world.speed,
    parried: world.parriedFlash > 0,
    lean: Math.max(-1, Math.min(1, (RUN.lanes[world.lane] - world.x) * 0.8)),
    look: lookAtThreat(),
    panic: dangerLevel(),
    gobble: (world.gobbleFlash ?? 0) > 0,
  });
  world.parriedFlash = 0;
  if (particles) particles.update(dt);

  sabotage.update(
    dt,
    world.distance,
    world.speed,
    { x: world.x, y: world.y, z: 0, sliding: world.sliding, lane: world.lane },
    onHazard,
  );

  if (physics) {
    const contacts = physics.step(dt, { x: world.x, y: world.y, z: 0 }, 0.72);
    for (const contact of contacts) {
      if (contact.kind === 'knife' && !contact.knife.parried) {
        physics.removeKnife(contact.knife);
        takeHit();
        break;
      }
    }
  }

  const chefOut = chef.update(dt, {
    kip: { x: world.x, z: 0 },
    gap: world.gap,
    pressure: 1 - Math.min(1, world.gap / 9),
  });
  if (chefOut.letGo && physics) {
    // Silas throws where Kip is going, not where he was: a lane change mid-throw beats him.
    const leadX = world.x + (RUN.lanes[world.lane] - world.x) * 0.45;
    physics.throwKnife(
      scratch.set(chefOut.hand.x, chefOut.hand.y, chefOut.hand.z).clone(),
      new THREE.Vector3(leadX, world.y + 0.95, 0),
      (25 + Math.random() * 6) * mods.knifeSpeed,
    );
    audio.whoosh();
    world.throws = (world.throws ?? 0) + 1;
    if (world.throws % 3 === 1) hud.status('GET BACK IN THE PAN!');
  }

  if (world.gap <= CHASE.caughtAt) {
    die();
    return;
  }
  if (world.distance >= RUN.escapeMetres) {
    escapeWin();
    return;
  }

  // The draft opens on the boundary of the act after the one being played, once.
  const nextActIndex = world.act + 1;
  if (ACTS[nextActIndex] && world.distance >= ACTS[nextActIndex].start) {
    openDraft(nextActIndex);
  }

  portal.visible = world.distance > 1030;
  if (portal.visible) {
    portal.position.set(0, 2.6, -(RUN.escapeMetres - world.distance));
    ring.rotation.z = world.time * 0.6;
    veil.material.opacity = 0.35 + Math.sin(world.time * 6) * 0.15;
    lighting.setPortal(portal.position, true);
  } else {
    lighting.setPortal(portal.position, false);
  }

  const ovens = sabotage.nearestOvens(0);
  lighting.follow(scratch.set(world.x, 0, 0), ovens);

  roadMaterial.map.offset.y = -world.distance * 0.15;

  world.score = Math.max(world.score, 0);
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
    hud.aim(pointerScreen.x, pointerScreen.y, armed, true);
    hud.combat(combat.rank, combat.heat, combat.overdrive);
  }

  killCam.push(world.x, world.y, 0, chef.root.position.x, chef.root.position.z, world.gap, world.speed, 0);
}

function openDraft(nextIndex) {
  world.screen = 'draft';
  feel.setSlowmo(0.12, 6);
  audio.bed(false);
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
  world.gap = Math.min(14, world.gap + 3 + mods.mercy);
  world.act = nextIndex;
  applyAct(nextIndex);
  audio.bed(true);
  feel.setSlowmo(1, 5);
  world.screen = 'play';
  hud.show('play');
  hud.status('Pantry Protocol: ' + card.name);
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
  } else if (world.screen === 'title') {
    clock += raw;
    kip.root.position.set(1.7, 0, -5.2);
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

  if (world.screen !== 'paused') updateCamera(world.screen === 'title' ? 0.016 : raw);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------------------ input */

const keymap = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };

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

  if (event.code === 'KeyM') {
    audio.toggle();
    return;
  }

  if (event.code === 'KeyP') {
    if (world.screen === 'play') {
      world.screen = 'paused';
      hud.show('none');
      photoTag.style.opacity = '1';
    } else if (world.screen === 'paused') {
      world.screen = 'play';
      hud.show('play');
      photoTag.style.opacity = '0';
    }
    event.preventDefault();
    return;
  }

  if (world.screen === 'title') {
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      startRun();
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

  if (world.screen !== 'play') return;

  const action = keymap[event.code];
  if (action === 'left') {
    changeLane(-1);
    event.preventDefault();
    return;
  }
  if (action === 'right') {
    changeLane(1);
    event.preventDefault();
    return;
  }
  if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') {
    jump();
    event.preventDefault();
    return;
  }
  if (event.code === 'ArrowDown' || event.code === 'KeyS') {
    slide();
    event.preventDefault();
    return;
  }
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') {
    dash();
    return;
  }
  if (event.code === 'KeyG') {
    gobble();
  }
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

  if (event.pointerType === 'touch') {
    touch = {
      x: event.clientX,
      y: event.clientY,
      when: performance.now(),
      id: event.pointerId,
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
    changeLane(dx > 0 ? 1 : -1);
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
  if (held < 280) tryParry();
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
  if (world.screen === 'play') {
    world.screen = 'paused';
    hud.show('paused');
    audio.bed(false);
  }
});

canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  if (world.screen === 'play') {
    world.screen = 'paused';
    hud.show('paused');
  }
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
  let threat = null;
  for (const item of sabotage.items) {
    if (!item.alive || item.scenery || item.kind === 'corn') continue;
    if (item.z > -3 || item.z < -30) continue;
    if (item.lane !== world.lane) continue;
    if (!threat || item.z > threat.z) threat = item;
  }
  if (threat) {
    if (threat.kind === 'hay') jump();
    else if (threat.kind === 'low') slide();
    else {
      const free = [0, 1, 2].filter((lane) => {
        return !sabotage.items.some(
          (item) => item.alive && !item.scenery && item.kind !== 'corn' && item.lane === lane && Math.abs(item.z - threat.z) < 3,
        );
      });
      if (free.length) world.lane = free[0];
    }
  }
  if (world.dashCd <= 0 && world.gap < 4) dash();
  if (world.gap < 5.5 && world.gobbles < 2) gobble();
}

function simulate(seconds, drive = true, stopAtDraft = false) {
  const step = 1 / 60;
  simulating = true;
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
  countertop = createCountertop(scene, atlas);
  particles = createParticles(scene, atlas);
  custom.paint();
  world.best = readBest();

  applyAct(0);
  hud.titleStats(world.best, `${countertop.settings.label} · ${MODES[countertop.mode].name}`);
  hud.show('title');
  hud.update(world, ACTS[0].name);
  countertop.update(0, 0);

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
  world.distance = 187;
  world.score = 214;
  world.gap = 7.4;
  world.corn = 4;
  world.combo = 2;
  world.lane = 1;
  world.x = 0;

  sabotage.reset(world.distance);
  sabotage.spawnObstacle('oven', 2, -11);
  sabotage.spawnObstacle('hay', 0, -16);
  sabotage.spawnObstacle('low', 1, -9.5);
  for (let index = 0; index < 4; index += 1) sabotage.spawnCorn(0, -8.4 - index * 1.7);
  sabotage.spawnScenery(-1, -13);
  sabotage.spawnScenery(1, -19);
  sabotage.spawnScenery(-1, -27);
  sabotage.spawnScenery(1, -7);

  physics.throwKnife(new THREE.Vector3(-1.1, 1.95, -15), new THREE.Vector3(0, 1.2, 0), 22);
  for (let index = 0; index < 12; index += 1) {
    physics.step(1 / 60, { x: 0, y: 0, z: 0 }, 0.72);
  }

  world.y = 0.74;
  world.airborne = true;
  sabotage.update(0, world.distance, 0, { x: 0, y: world.y, z: 0, sliding: false, lane: 1 }, () => {});

  for (let index = 0; index < 60; index += 1) {
    chef.update(1 / 30, { kip: { x: 0, z: 0 }, gap: world.gap, pressure: 0.2 });
  }

  kip.root.position.set(0, world.y, 0);
  kip.update(0.016, { airborne: true, sliding: false, dashing: false, speed: 21, parried: true });
  combat.combo = 7;
  combat.heat = 68;
  combat.comboTimer = 4;
  hud.update(world, actAt(world.distance).name);
  hud.combat(combat.rank, combat.heat, combat.overdrive);
  hud.callout('PERFECT DEFLECTION', 'cyan');
  if (particles) particles.burst(-0.6, 1.5, -3, 10, 3, 3);
}

function stageShot(name) {
  hud.ready();
  if (name === 'title') {
    world.screen = 'title';
    hud.show('title');
    chef.root.visible = false;
    kip.root.position.set(1.7, 0, -5.2);
    countertop.update(0.016, 1.2);
    camera.position.set(1.7, 2.6, 4.2);
    camera.lookAt(1.7, 1.0, -5.6);
  } else {
    startRun();
    if (name === 'caught') {
      simulate(42, false);
    } else if (name === 'escaped') {
      world.parries = 9;
      world.gobbles = 4;
      world.near = 12;
      world.score = 7420;
      world.distance = RUN.escapeMetres - 70;
      world.gap = 6.5;
      simulate(7);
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
    hud.update(world, actAt(world.distance).name);
    const close = world.screen === 'over';
    camera.position.set(
      world.x * 0.55,
      close ? CAMERA.height + 1.1 : CAMERA.height,
      close ? CAMERA.back + 2.6 : CAMERA.back,
    );
    camera.lookAt(
      world.x * 0.72,
      close ? 1.1 : CAMERA.lookHeight + (CAMERAS[camMode] ?? CAMERAS[0]).look,
      close ? CAMERA.lookAhead + 1 : CAMERA.lookAhead,
    );
    lighting.follow(scratch.set(world.x, 0, 0), sabotage.nearestOvens(0));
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

  renderer.render(scene, camera);
  window.__shotReady = true;
  running = false;
}

boot();

export { world, renderer, camera, combat, physics, kip, feel, sabotage };
