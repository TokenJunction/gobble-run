// The rules, with no drawing and no browser in it: the turkey's jump and slide, the ovens and
// carving knives streaming in from the right, the corn, the farmer closing in behind, distance,
// lives and the barn door. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react without the world knowing about screens.
import { CORN, FIELD, KNIFE, LIVES, OVEN, PLAYER, RUN, SPAWN } from './config.js';

export const KIND_OVEN = 0;
export const KIND_KNIFE = 1;
export const KIND_CORN = 2;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_CAUGHT = 4;
export const EVENT_ESCAPED = 8;

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function createWorld(random) {
  const player = {
    /** Where the turkey's box starts on screen; screenshots stage it further along the run. */
    x: PLAYER.x,
    /** Feet, as an offset above the floor: 0 on the ground, negative in the air. */
    y: 0,
    vy: 0,
    onGround: true,
    sliding: false,
    slideTimer: 0,
    invulnerable: 0,
    runPhase: 0,
  };
  const state = {
    time: 0,
    distance: 0,
    score: 0,
    corn: 0,
    lives: LIVES,
    hits: 0,
    speed: RUN.startSpeed,
    player,
    entities: [],
    farmer: { x: 44, arm: 0 },
    shake: 0,
    flash: 0,
    spawnTimer: SPAWN.firstDelay,
    cornTimer: SPAWN.cornBase,
  };

  /** Put one thing in the run at `x`, with the y its kind stands or flies at. */
  function spawn(kind, x, y) {
    let entity;
    if (kind === KIND_OVEN) {
      entity = { kind, x, y: FIELD.groundY - OVEN.height, w: OVEN.width, h: OVEN.height, active: true, spin: 0 };
    } else if (kind === KIND_KNIFE) {
      entity = { kind, x, y: FIELD.groundY - KNIFE.heightAboveGround, w: KNIFE.width, h: KNIFE.height, active: true, spin: 0 };
    } else {
      entity = { kind, x, y: y ?? FIELD.groundY - 148, w: CORN.width, h: CORN.height, active: true, spin: 0 };
    }
    state.entities.push(entity);
    return entity;
  }

  function clearEntities() {
    state.entities.length = 0;
  }

  function reset() {
    state.time = 0;
    state.distance = 0;
    state.score = 0;
    state.corn = 0;
    state.lives = LIVES;
    state.hits = 0;
    state.speed = RUN.startSpeed;
    state.farmer.x = 44;
    state.farmer.arm = 0;
    state.shake = 0;
    state.flash = 0;
    state.spawnTimer = SPAWN.firstDelay;
    state.cornTimer = SPAWN.cornBase;
    player.x = PLAYER.x;
    player.y = 0;
    player.vy = 0;
    player.onGround = true;
    player.sliding = false;
    player.slideTimer = 0;
    player.invulnerable = 0;
    player.runPhase = 0;
    clearEntities();
  }

  function playerBox() {
    const height = player.sliding ? PLAYER.slideHeight : PLAYER.height;
    return { x: player.x, y: FIELD.groundY + player.y - height, w: PLAYER.width, h: height };
  }

  function spawnWave() {
    // Never stack a new hazard on top of one still crossing the screen.
    for (let index = 0; index < state.entities.length; index += 1) {
      const entity = state.entities[index];
      if (entity.active && entity.kind !== KIND_CORN && entity.x > FIELD.width - SPAWN.clearance) return;
    }
    const kind = random() < 0.56 ? KIND_OVEN : KIND_KNIFE;
    spawn(kind, FIELD.width + 90);
  }

  function spawnCorn() {
    const high = random() < 0.5;
    spawn(KIND_CORN, FIELD.width + 70, FIELD.groundY - (high ? 176 : 84));
  }

  function updatePlayer(dt, input, harmless) {
    if (!harmless && input.jump && player.onGround && !player.sliding) {
      player.vy = PLAYER.jumpVelocity;
      player.onGround = false;
    }
    if (!harmless && input.slide && player.onGround) {
      player.sliding = true;
      player.slideTimer = PLAYER.slideSeconds;
    }
    if (player.sliding) {
      player.slideTimer -= dt;
      if (player.slideTimer <= 0) player.sliding = false;
    }
    if (!player.onGround) {
      player.vy += PLAYER.gravity * dt;
      player.y += player.vy * dt;
      if (player.y >= 0) {
        player.y = 0;
        player.vy = 0;
        player.onGround = true;
      }
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    player.runPhase += dt * (harmless ? 5 : 6 + state.speed / 110);
  }

  function collect(entity) {
    const box = playerBox();
    if (!overlaps(box, entity)) return false;
    if (entity.kind === KIND_CORN) {
      entity.active = false;
      state.corn += 1;
      state.score += CORN.points;
      return false;
    }
    if (player.invulnerable > 0 || player.sliding && entity.kind === KIND_KNIFE && entity.y + entity.h < box.y) return false;
    entity.active = false;
    state.lives -= 1;
    state.hits += 1;
    player.invulnerable = PLAYER.invulnerable;
    state.shake = 0.4;
    state.flash = 0.32;
    return true;
  }

  /**
   * One fixed step. `input` carries `jump` (a press this step) and `slide` (held). With
   * `harmless` set, the title screen's backdrop moves but nothing touches or scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    updatePlayer(dt, input, harmless);

    if (!harmless) {
      state.time += dt;
      const metres = (state.speed * dt) / RUN.pixelsPerMeter;
      state.distance += metres;
      state.score += metres;
      state.speed = Math.min(RUN.maxSpeed, RUN.startSpeed + RUN.accelPerMeter * state.distance);

      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnWave();
        state.spawnTimer = Math.max(SPAWN.minInterval, SPAWN.baseInterval - state.distance * SPAWN.tightenPerMeter);
      }
      state.cornTimer -= dt;
      if (state.cornTimer <= 0) {
        spawnCorn();
        state.cornTimer = SPAWN.cornBase + random() * SPAWN.cornJitter;
      }
    }

    const box = playerBox();
    for (let index = 0; index < state.entities.length; index += 1) {
      const entity = state.entities[index];
      if (!entity.active) continue;
      entity.x -= state.speed * dt;
      entity.spin += dt * (entity.kind === KIND_KNIFE ? 2.4 : 1.2);
      if (entity.x + entity.w < -60) {
        entity.active = false;
        continue;
      }
      if (harmless) continue;
      if (overlaps(box, entity) && collect(entity)) {
        events |= EVENT_HIT;
        if (state.lives <= 0) {
          events |= EVENT_CAUGHT;
          break;
        }
      }
    }

    // The farmer closes one step for every hit; at three he is on the turkey.
    const target = 44 + state.hits * 58;
    state.farmer.x += (target - state.farmer.x) * Math.min(1, dt * 2.4);
    state.farmer.arm = Math.max(0, state.farmer.arm - dt);

    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);

    if (!harmless && state.lives > 0 && state.distance >= RUN.goal) events |= EVENT_ESCAPED;
    return events;
  }

  reset();
  return { state, reset, step, spawn, clearEntities };
}
