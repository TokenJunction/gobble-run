// Drawing only: field state and the current screen in, pixels out. The 1280x720 playfield is
// scaled to fit the window and centred. The kitchen's back wall and cabinets are painted once
// into an offscreen canvas; the floor checker scrolls with the run. Flat shapes, no images.
import { FIELD, FONT, LIVES, PALETTE, PLAYER, RUN } from './config.js';
import { KIND_CORN, KIND_KNIFE, KIND_OVEN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_ESCAPED = 'escaped';

const LIFE_SIZE = 18;
const LIFE_GAP = 8;
const PANEL_WIDTH = 760;

function label(prefix, suffix = '') {
  let last = null;
  let text = '';
  return function value(next) {
    if (next !== last) {
      last = next;
      text = prefix + next + suffix;
    }
    return text;
  };
}

/** The still back wall: tiles, cabinets, window, hanging pans, a range in the corner. Painted once. */
function paintBackdrop() {
  const canvas = document.createElement('canvas');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;
  const c = canvas.getContext('2d');

  c.fillStyle = PALETTE.wall;
  c.fillRect(0, 0, FIELD.width, FIELD.groundY);

  // Tiles with grout, from the counter line up to the ceiling.
  c.fillStyle = PALETTE.grout;
  c.fillRect(0, 150, FIELD.width, FIELD.groundY - 150);
  for (let y = 150; y < FIELD.groundY; y += 44) {
    const offset = ((y - 150) / 44) % 2 === 0 ? 0 : 44;
    for (let x = -88; x < FIELD.width + 88; x += 88) {
      c.fillStyle = PALETTE.tile;
      c.fillRect(x + offset + 2, y + 2, 84, 40);
    }
  }

  // Upper cabinets along the top.
  c.fillStyle = PALETTE.cabinet;
  c.fillRect(0, 0, FIELD.width, 150);
  c.fillStyle = PALETTE.cabinetEdge;
  c.fillRect(0, 142, FIELD.width, 8);
  for (let x = 0; x < FIELD.width; x += 160) {
    c.fillStyle = PALETTE.grout;
    c.fillRect(x, 8, 4, 132);
    c.fillStyle = PALETTE.cabinetEdge;
    c.fillRect(x + 116, 58, 28, 6);
  }

  // A window on the night, above the counter.
  c.fillStyle = '#2b1e1b';
  c.fillRect(772, 96, 250, 170);
  c.fillStyle = '#121c2e';
  c.fillRect(782, 106, 230, 150);
  c.fillStyle = '#f4e7c3';
  c.beginPath();
  c.arc(958, 148, 22, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#f6efe6';
  for (const [sx, sy, size] of [[818, 132, 2], [864, 186, 1.5], [902, 120, 1.5], [986, 196, 2], [930, 168, 1]]) {
    c.fillRect(sx, sy, size, size);
  }
  c.fillStyle = '#2b1e1b';
  c.fillRect(894, 106, 6, 150);
  c.fillRect(782, 178, 230, 6);
  c.fillRect(762, 262, 270, 12);

  // Hanging pans and a ladle over the counter.
  const pans = [
    [92, 214, 34, '#4a4640'],
    [168, 232, 26, '#5d5850'],
    [236, 208, 30, '#3f3b36'],
  ];
  for (const [x, y, r, colour] of pans) {
    c.strokeStyle = '#2a2420';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x, 150);
    c.lineTo(x, y - r);
    c.stroke();
    c.fillStyle = colour;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#6f6a62';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, r - 5, 0, Math.PI * 2);
    c.stroke();
  }

  // A big range against the far wall, its door glowing.
  c.fillStyle = PALETTE.steel;
  c.fillRect(1082, 302, 200, 298);
  c.fillStyle = PALETTE.steelLight;
  c.fillRect(1092, 312, 180, 12);
  c.fillStyle = '#1b1b1f';
  c.fillRect(1104, 348, 156, 120);
  c.fillStyle = PALETTE.heatDeep;
  c.fillRect(1116, 360, 132, 96);
  c.fillStyle = PALETTE.heat;
  c.fillRect(1142, 400, 80, 46);
  for (let knob = 0; knob < 4; knob += 1) {
    c.fillStyle = '#1b1b1f';
    c.beginPath();
    c.arc(1120 + knob * 42, 500, 9, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#141416';
  c.fillRect(1104, 534, 156, 26);

  // A warm overhead glow: the kitchen's one light.
  const glow = c.createRadialGradient(640, 180, 40, 640, 320, 760);
  glow.addColorStop(0, 'rgba(255, 186, 110, 0.16)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  c.fillStyle = glow;
  c.fillRect(0, 0, FIELD.width, FIELD.groundY);

  return canvas;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const backdrop = paintBackdrop();
  const distanceLabel = label('', ' m');
  const scoreLabel = label('');
  const goalLabel = label('', ' m to the barn');
  const finalDistance = label('', ' m');
  const finalScore = label('');
  const bestLabel = label('Best ', ' m');
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, colour, align = 'left', weight = '600') {
    const key = `${weight} ${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = colour;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
    context.fill();
  }

  function drawFloor(state) {
    const offset = (state.distance * RUN.pixelsPerMeter * 0.5) % 128;
    context.fillStyle = PALETTE.floorB;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    for (let row = 0; row < 3; row += 1) {
      const y = FIELD.groundY + row * 40;
      for (let col = -2; col < 12; col += 1) {
        const x = col * 128 + (row % 2) * 64 - offset;
        context.fillStyle = (col + row) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
        context.fillRect(x, y, 64, 40);
      }
    }
    context.fillStyle = '#2a1c17';
    context.fillRect(0, FIELD.groundY, FIELD.width, 6);
  }

  /** A beak, a wattle and a dark eye on a small head, facing right. */
  function turkeyHead(x, y, r, colour, beakColour) {
    context.fillStyle = colour;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(x + r * 0.55, y + r * 0.75, r * 0.34, r * 0.55, 0.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = beakColour;
    context.beginPath();
    context.moveTo(x + r * 0.8, y - r * 0.1);
    context.lineTo(x + r * 1.7, y + r * 0.15);
    context.lineTo(x + r * 0.8, y + r * 0.4);
    context.closePath();
    context.fill();
    context.fillStyle = '#1b1210';
    context.beginPath();
    context.arc(x + r * 0.35, y - r * 0.28, Math.max(1.6, r * 0.16), 0, Math.PI * 2);
    context.fill();
  }

  function drawTurkey(player) {
    const feet = FIELD.groundY + player.y;
    const cx = player.x + PLAYER.width / 2;
    const blink = player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 0;
    if (blink) return;

    if (player.sliding) {
      // Stretched low under a knife: tail back, neck forward.
      for (let fan = 0; fan < 3; fan += 1) {
        context.fillStyle = PALETTE.tail[fan];
        context.beginPath();
        context.ellipse(cx - 26 - fan * 8, feet - 22 + fan * 3, 20, 15 - fan * 3, -0.35, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = PALETTE.feather;
      context.beginPath();
      context.ellipse(cx - 2, feet - 20, 34, 17, 0, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.featherLight;
      context.beginPath();
      context.ellipse(cx - 6, feet - 26, 16, 8, 0, 0, Math.PI * 2);
      context.fill();
      turkeyHead(cx + 32, feet - 28, 11, PALETTE.skin, PALETTE.beak);
      return;
    }

    const bob = player.onGround ? Math.sin(player.runPhase) * 3 : 0;
    const bodyY = feet + bob;
    // Tail fan: three feathers sweeping up and back.
    for (let fan = 0; fan < 3; fan += 1) {
      context.fillStyle = PALETTE.tail[fan];
      context.beginPath();
      context.arc(cx - 12, bodyY - 34, 30 - fan * 6, Math.PI * 0.86, Math.PI * 1.72);
      context.fill();
    }
    // Body and wing.
    context.fillStyle = PALETTE.feather;
    context.beginPath();
    context.ellipse(cx, bodyY - 34, 27, 31, -0.06, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.featherLight;
    context.beginPath();
    context.ellipse(cx - 4, bodyY - 40, 15, 17, -0.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.featherDark;
    context.beginPath();
    context.ellipse(cx + 8, bodyY - 24, 13, 14, 0.3, 0, Math.PI * 2);
    context.fill();

    // Neck and head, craned forward as the run goes on.
    const neckLift = player.onGround ? 0 : -4;
    context.fillStyle = PALETTE.skin;
    context.fillRect(cx + 10, bodyY - 66 + neckLift, 12, 22);
    turkeyHead(cx + 22, bodyY - 72 + neckLift, 12, PALETTE.skin, PALETTE.beak);

    // Legs: two strokes stepping out of phase, tucked in the air.
    context.strokeStyle = PALETTE.beak;
    context.lineWidth = 5;
    context.lineCap = 'round';
    if (player.onGround) {
      const stride = Math.sin(player.runPhase) * 12;
      context.beginPath();
      context.moveTo(cx - 8, bodyY - 10);
      context.lineTo(cx - 8 + stride, feet);
      context.moveTo(cx + 8, bodyY - 10);
      context.lineTo(cx + 8 - stride, feet);
      context.stroke();
    } else {
      context.beginPath();
      context.moveTo(cx - 8, bodyY - 8);
      context.lineTo(cx - 16, bodyY + 2);
      context.moveTo(cx + 8, bodyY - 8);
      context.lineTo(cx + 16, bodyY + 4);
      context.stroke();
    }
  }

  function drawFarmer(farmer, time, rage) {
    const x = farmer.x;
    const feet = FIELD.groundY;
    const bob = Math.sin(time * 9) * 2;
    const lean = rage ? 0.12 : 0;
    context.save();
    context.translate(x, feet + bob);
    context.rotate(-lean);

    // Legs and boots.
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(-22, -52, 18, 50);
    context.fillRect(4, -52, 18, 50);
    context.fillStyle = '#241a14';
    context.fillRect(-26, -6, 26, 10);
    context.fillRect(2, -6, 26, 10);
    // Torso.
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(-26, -104, 52, 54);
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(-22, -86, 44, 36);
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(-8, -104, 16, 20);
    // Arms: one swinging, one holding a fork out front.
    context.fillStyle = PALETTE.farmerShirt;
    context.fillRect(-34, -98, 12, 40 + Math.sin(time * 9) * 6);
    context.fillRect(22, -100, 12, 34);
    context.strokeStyle = '#b9c0cc';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(32, -70);
    context.lineTo(58, -74);
    context.stroke();
    context.beginPath();
    context.moveTo(58, -84);
    context.lineTo(58, -64);
    context.moveTo(64, -84);
    context.lineTo(64, -64);
    context.stroke();
    // Head, angry brows, moustache, straw hat.
    context.fillStyle = '#d9a077';
    context.beginPath();
    context.arc(0, -122, 18, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#3a2a1e';
    context.fillRect(-11, -128, 8, 3);
    context.fillRect(2, -128, 8, 3);
    context.fillRect(-10, -112, 20, 5);
    context.fillStyle = PALETTE.straw;
    context.beginPath();
    context.ellipse(0, -136, 30, 8, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(-15, -150, 30, 12);
    context.fillStyle = PALETTE.strawDark;
    context.fillRect(-15, -144, 30, 4);
    context.restore();
  }

  function drawOven(entity, time) {
    const { x, y, w, h } = entity;
    context.fillStyle = '#23252a';
    roundRect(x, y, w, h, 8);
    context.fillStyle = PALETTE.steel;
    roundRect(x + 4, y + 4, w - 8, h - 8, 6);
    context.fillStyle = '#1a1a1e';
    roundRect(x + 14, y + 22, w - 28, h - 48, 5);
    const flicker = 0.72 + Math.sin(time * 14 + x * 0.05) * 0.12;
    context.fillStyle = PALETTE.heatDeep;
    roundRect(x + 20, y + 30, w - 40, h - 64, 4);
    context.globalAlpha = flicker;
    context.fillStyle = PALETTE.heat;
    roundRect(x + 26, y + 38, w - 52, h - 82, 3);
    context.globalAlpha = 1;
    // Door handle and knobs.
    context.fillStyle = '#b9c0cc';
    context.fillRect(x + 14, y + 12, w - 28, 6);
    context.fillStyle = '#101013';
    context.beginPath();
    context.arc(x + 22, y + h - 14, 5, 0, Math.PI * 2);
    context.arc(x + 40, y + h - 14, 5, 0, Math.PI * 2);
    context.fill();
    // A little heat shimmer above it.
    context.strokeStyle = 'rgba(240, 138, 60, 0.4)';
    context.lineWidth = 3;
    context.beginPath();
    for (let step = 0; step < 4; step += 1) {
      context.moveTo(x + 26 + step * 20, y - 6);
      context.quadraticCurveTo(x + 36 + step * 20, y - 18, x + 46 + step * 20, y - 6);
    }
    context.stroke();
  }

  function drawKnife(entity) {
    const { x, y, w, h } = entity;
    const angle = Math.sin(entity.spin) * 0.08;
    context.save();
    context.translate(x + w / 2, y + h / 2);
    context.rotate(angle);
    // Handle.
    context.fillStyle = '#6d3f22';
    roundRect(-w / 2, -h * 0.34, w * 0.34, h * 0.68, 4);
    context.fillStyle = '#3b2416';
    context.fillRect(-w / 2 + 6, -h * 0.2, 4, h * 0.4);
    // Blade, pointing right, with a highlight.
    context.fillStyle = '#cfd6df';
    context.beginPath();
    context.moveTo(-w * 0.16, -h * 0.5);
    context.lineTo(w * 0.44, -h * 0.5);
    context.lineTo(w / 2, h * 0.1);
    context.lineTo(w * 0.2, h * 0.42);
    context.lineTo(-w * 0.16, h * 0.3);
    context.closePath();
    context.fill();
    context.fillStyle = '#8b95a3';
    context.beginPath();
    context.moveTo(-w * 0.14, h * 0.16);
    context.lineTo(w * 0.34, h * 0.08);
    context.lineTo(w * 0.18, h * 0.38);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawCorn(entity) {
    const cx = entity.x + entity.w / 2;
    const cy = entity.y + entity.h / 2;
    context.fillStyle = PALETTE.husk;
    context.beginPath();
    context.ellipse(cx - 12, cy + 4, 12, 18, -0.5, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(cx + 12, cy + 4, 12, 18, 0.5, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.corn;
    context.beginPath();
    context.ellipse(cx, cy, 12, 21, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.cornShade;
    for (let row = -2; row <= 2; row += 1) {
      for (let col = -1; col <= 1; col += 1) {
        context.beginPath();
        context.arc(cx + col * 6, cy + row * 7, 2, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawEntities(state) {
    const entities = state.entities;
    for (let index = 0; index < entities.length; index += 1) {
      const entity = entities[index];
      if (!entity.active) continue;
      if (entity.kind === KIND_OVEN) drawOven(entity, state.time);
      else if (entity.kind === KIND_KNIFE) drawKnife(entity);
      else if (entity.kind === KIND_CORN) drawCorn(entity);
    }
  }

  function drawSpeedLines(state) {
    const intensity = (state.speed - RUN.startSpeed) / (RUN.maxSpeed - RUN.startSpeed);
    if (intensity <= 0.05) return;
    context.strokeStyle = `rgba(255, 220, 180, ${0.06 + intensity * 0.1})`;
    context.lineWidth = 3;
    for (let line = 0; line < 7; line += 1) {
      const y = 210 + line * 54;
      const length = 90 + ((state.time * 900 + line * 137) % 240);
      const x = FIELD.width - ((state.time * 1100 + line * 211) % (FIELD.width + 260));
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + length, y);
      context.stroke();
    }
  }

  function drawBarn(state) {
    const remaining = 1 - state.distance / RUN.goal;
    if (remaining > 0.16) return;
    const doorX = FIELD.width - 250;
    const alpha = Math.min(1, (0.16 - remaining) / 0.1);
    context.globalAlpha = alpha;
    context.fillStyle = '#5c2f22';
    context.fillRect(doorX, 356, 220, 244);
    context.fillStyle = '#f7d9a0';
    context.fillRect(doorX + 18, 380, 184, 220);
    context.fillStyle = '#fff4d6';
    context.fillRect(doorX + 40, 404, 140, 196);
    context.fillStyle = '#2a1b16';
    context.fillRect(doorX + 104, 404, 12, 196);
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.fillStyle = 'rgba(16, 11, 10, 0.55)';
    roundRect(20, 18, 330, 78, 10);
    text('DISTANCE', 38, 44, 13, PALETTE.muted, 'left', '700');
    text(distanceLabel(Math.floor(state.distance)), 38, 78, 30, PALETTE.text, 'left', '700');
    text(`CORN ${state.corn}`, 250, 44, 13, PALETTE.corn, 'left', '700');
    text(scoreLabel(Math.floor(state.score)), 250, 78, 26, PALETTE.text, 'left', '600');

    // The run to the barn: a progress bar with the turkey on it.
    const barX = 430;
    const barW = 380;
    const progress = Math.min(1, state.distance / RUN.goal);
    context.fillStyle = 'rgba(16, 11, 10, 0.55)';
    roundRect(barX - 18, 30, barW + 36, 54, 10);
    context.fillStyle = 'rgba(255, 255, 255, 0.12)';
    roundRect(barX, 52, barW, 10, 5);
    context.fillStyle = PALETTE.heat;
    roundRect(barX, 52, Math.max(6, barW * progress), 10, 5);
    context.fillStyle = PALETTE.corn;
    context.beginPath();
    context.arc(barX + barW * progress, 57, 9, 0, Math.PI * 2);
    context.fill();
    text(goalLabel(Math.max(0, Math.ceil(RUN.goal - state.distance))), barX + barW / 2, 44, 13, PALETTE.muted, 'center', '700');

    // Lives: one little turkey head each.
    const right = FIELD.width - 32;
    text('LIVES', right, 44, 13, PALETTE.muted, 'right', '700');
    for (let life = 0; life < LIVES; life += 1) {
      const x = right - (LIVES - life) * (LIFE_SIZE + LIFE_GAP);
      context.globalAlpha = life < state.lives ? 1 : 0.22;
      turkeyHead(x + LIFE_SIZE / 2, 66, LIFE_SIZE / 2, PALETTE.feather, PALETTE.beak);
      context.globalAlpha = 1;
    }
  }

  function drawPanel(title, titleColour, lines, prompt) {
    const height = 168 + lines.length * 36 + 74;
    const x = (FIELD.width - PANEL_WIDTH) / 2;
    const y = (FIELD.height - height) / 2 + 10;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, PANEL_WIDTH, height, 14);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x + 1, y + 1, PANEL_WIDTH - 2, height - 2, 13);
    context.stroke();
    text(title, FIELD.width / 2, y + 92, 58, titleColour, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + 158 + index * 36, 22, index === 0 ? PALETTE.text : PALETTE.muted, 'center', '500');
    }
    // The prompt sits in its own warm strip at the bottom of the panel.
    context.fillStyle = 'rgba(240, 138, 60, 0.16)';
    roundRect(x + 24, y + height - 74, PANEL_WIDTH - 48, 50, 8);
    text(prompt, FIELD.width / 2, y + height - 40, 22, PALETTE.corn, 'center', '700');
  }

  const TITLE_LINES = [
    'Thanksgiving is at six. You are the main course.',
    'Jump the ovens. Slide under the carving knives. Grab the corn.',
    'Space / click: jump     Down / right-click: slide     P: pause',
  ];
  const CAUGHT_LINES = ['', ''];
  const ESCAPED_LINES = ['', ''];
  const PAUSED_LINES = ['The farmer waits. The oven does not.'];

  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    context.save();
    if (state.shake > 0) {
      const amount = state.shake * 12;
      context.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
    }
    context.drawImage(backdrop, 0, 0);
    drawFloor(state);
    drawBarn(state);
    drawSpeedLines(state);
    drawEntities(state);
    drawFarmer(state.farmer, state.time, state.hits > 1);
    drawTurkey(state.player, state.time);
    context.restore();

    if (screen === SCREEN_TITLE) {
      drawPanel('FOWL PROTOCOL', PALETTE.heat, TITLE_LINES, 'Press Space or click to run');
      text(bestLabel(best), FIELD.width / 2, 648, 20, PALETTE.muted, 'center', '500');
      return;
    }

    drawHud(state);

    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', PALETTE.text, PAUSED_LINES, 'Press P to keep running');
    } else if (screen === SCREEN_CAUGHT) {
      CAUGHT_LINES[0] = `${finalDistance(Math.floor(state.distance))} run · ${finalScore(Math.floor(state.score))} points`;
      CAUGHT_LINES[1] = bestLabel(best);
      drawPanel('CAUGHT', PALETTE.bad, CAUGHT_LINES, 'Press Space or click to run again');
    } else if (screen === SCREEN_ESCAPED) {
      ESCAPED_LINES[0] = `${finalDistance(Math.floor(state.distance))} run · ${finalScore(Math.floor(state.score))} points`;
      ESCAPED_LINES[1] = 'The barn door slams shut. Thanksgiving is cancelled.';
      drawPanel('ESCAPED', PALETTE.good, ESCAPED_LINES, 'Press Space or click to run again');
    }

    if (state.flash > 0) {
      context.fillStyle = `rgba(220, 60, 40, ${state.flash * 0.5})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
