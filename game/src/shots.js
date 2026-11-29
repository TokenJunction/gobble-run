// The four scenes behind ?shot=title|run|caught|escaped. Each one puts the real world into the
// pose a player would see: the same layout every time, so the screenshots are renders of the
// game as it actually plays, never a drawing made beside it.
import { FIELD, RUN } from './config.js';
import { KIND_CORN, KIND_KNIFE, KIND_OVEN } from './world.js';
import { SCREEN_CAUGHT, SCREEN_ESCAPED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function resetWorld(world) {
  world.reset();
  world.clearEntities();
}

function plant(world, kind, x, y) {
  return world.spawn(kind, x, y);
}

/** Title: empty kitchen, the turkey waiting, the farmer far back in the doorway. */
function title(world) {
  const { state } = world;
  resetWorld(world);
  state.time = 0.8;
  state.farmer.x = 60;
  plant(world, KIND_OVEN, 980);
  plant(world, KIND_KNIFE, 1180);
  state.player.y = 0;
  return { screen: SCREEN_TITLE, best: 512 };
}

/** Run: mid-sprint at 412 m with an oven ahead, a knife overhead and corn to grab. */
function run(world) {
  const { state } = world;
  resetWorld(world);
  state.distance = 412;
  state.score = 1184;
  state.corn = 11;
  state.lives = 3;
  state.speed = RUN.startSpeed + RUN.accelPerMeter * state.distance;
  state.time = 21.4;
  state.farmer.x = 122;
  state.player.y = -64;
  state.player.vy = -180;
  state.player.onGround = false;
  plant(world, KIND_OVEN, 700);
  plant(world, KIND_CORN, 852, FIELD.groundY - 168);
  plant(world, KIND_KNIFE, 1006);
  plant(world, KIND_OVEN, 1216);
  return { screen: SCREEN_PLAY, best: 512 };
}

/** Caught: three hits spent, the farmer's fork at the turkey's back. */
function caught(world) {
  const { state } = world;
  resetWorld(world);
  state.distance = 268;
  state.score = 741;
  state.corn = 7;
  state.lives = 0;
  state.hits = 3;
  state.speed = RUN.startSpeed + RUN.accelPerMeter * state.distance;
  state.time = 14.2;
  state.farmer.x = 236;
  state.farmer.arm = 1;
  state.player.y = 0;
  state.player.sliding = false;
  state.flash = 0.28;
  plant(world, KIND_OVEN, 900);
  plant(world, KIND_KNIFE, 1080);
  return { screen: SCREEN_CAUGHT, best: 512 };
}

/** Escaped: the barn door is open, the turkey is through, the farmer is far behind. */
function escaped(world) {
  const { state } = world;
  resetWorld(world);
  state.distance = RUN.goal;
  state.score = 1642;
  state.corn = 18;
  state.lives = 1;
  state.hits = 2;
  state.speed = RUN.maxSpeed;
  state.time = 47.6;
  state.farmer.x = 150;
  state.player.y = 0;
  state.player.x = 1084;
  plant(world, KIND_CORN, 900, FIELD.groundY - 150);
  return { screen: SCREEN_ESCAPED, best: 512 };
}

const SCENES = { title, run, caught, escaped };

/** Set `world` to the named scene and return the screen to draw and the best to show. */
export function stageShot(name, world) {
  const build = SCENES[name] ?? title;
  return build(world);
}
