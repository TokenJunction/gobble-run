// Colours, and the one procedural texture atlas the whole game samples: six tiles painted into a
// single 512x512 offscreen canvas at boot, so the game ships no image files and fetches nothing.

import * as THREE from '../vendor/three.module.min.js';

export const MODES = {
  hearth: {
    name: 'Hearth Realism',
    sky: 0x2a1420,
    fog: 0x6b3a30,
    sun: 0xffd7a1,
    hemiSky: 0xffcf9a,
    hemiGround: 0x3a2116,
    ambient: 0x8a5a44,
    oven: 0xff8a2a,
    portal: 0xffc46b,
    ui: '#ffb347',
  },
  cyber: {
    name: 'ValOS Cyber-Noir',
    sky: 0x05060f,
    fog: 0x0b1230,
    sun: 0x9fe8ff,
    hemiSky: 0x3fd8ff,
    hemiGround: 0x1a0a2a,
    ambient: 0x2a3a6a,
    oven: 0x00e5ff,
    portal: 0x00ffd5,
    ui: '#5ff0ff',
  },
};

export const FUR = 0x8a4a20;
export const FUR_DARK = 0x5a2a10;
export const BONE = 0xf2e4c8;
export const CHEF_RED = 0xb3342a;
export const IRON = 0x2a2a30;

const TILE = 256;
const GRID = { cols: 3, rows: 2, w: 512, h: 512 };

// Tile indices into the atlas grid.
export const TILES = { wood: 0, steel: 1, brick: 2, feather: 3, straw: 4, stone: 5 };

function noise(ctx, x, y, w, h, amount, alpha) {
  const image = ctx.getImageData(x, y, w, h);
  const data = image.data;
  for (let index = 0; index < data.length; index += 4) {
    const n = (Math.random() - 0.5) * amount;
    data[index] = Math.max(0, Math.min(255, data[index] + n));
    data[index + 1] = Math.max(0, Math.min(255, data[index + 1] + n));
    data[index + 2] = Math.max(0, Math.min(255, data[index + 2] + n));
    data[index + 3] = data[index + 3] * alpha;
  }
  ctx.putImageData(image, x, y);
}

/** Butcher block: warm planks with grain and a few knots. */
function paintWood(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, TILE, TILE);
  ctx.clip();
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(x, y, TILE, TILE);
  for (let plank = 0; plank < 4; plank += 1) {
    const px = x + plank * (TILE / 4);
    const shade = 0.86 + plank * 0.05;
    ctx.fillStyle = `rgb(${Math.round(150 * shade)}, ${Math.round(96 * shade)}, ${Math.round(50 * shade)})`;
    ctx.fillRect(px, y, TILE / 4 - 2, TILE);
    ctx.strokeStyle = 'rgba(60, 32, 14, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, y);
    ctx.lineTo(px, y + TILE);
    ctx.stroke();
    for (let grain = 0; grain < 9; grain += 1) {
      ctx.strokeStyle = `rgba(74, 40, 18, ${0.10 + Math.random() * 0.18})`;
      ctx.lineWidth = 1 + Math.random();
      ctx.beginPath();
      const gx = px + 6 + Math.random() * (TILE / 4 - 12);
      ctx.moveTo(gx, y);
      ctx.bezierCurveTo(gx + 6, y + TILE * 0.3, gx - 6, y + TILE * 0.6, gx + 2, y + TILE);
      ctx.stroke();
    }
    if (Math.random() > 0.45) {
      const kx = px + 12 + Math.random() * (TILE / 4 - 28);
      const ky = y + 20 + Math.random() * (TILE - 50);
      ctx.fillStyle = 'rgba(58, 30, 12, 0.6)';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 4, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  noise(ctx, x, y, TILE, TILE, 16, 1);
  ctx.restore();
}

/** Brushed steel: dark plate with a fine horizontal brush. */
function paintSteel(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, TILE, TILE);
  ctx.clip();
  const grad = ctx.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, '#5a616b');
  grad.addColorStop(0.5, '#3d434c');
  grad.addColorStop(1, '#272c33');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, TILE, TILE);
  for (let line = 0; line < 220; line += 1) {
    ctx.strokeStyle = `rgba(${200 + Math.random() * 40}, ${210 + Math.random() * 40}, 230, ${0.02 + Math.random() * 0.05})`;
    ctx.lineWidth = 1;
    const ly = y + Math.random() * TILE;
    ctx.beginPath();
    ctx.moveTo(x, ly);
    ctx.lineTo(x + TILE, ly + (Math.random() - 0.5) * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** Oven brick: staggered courses with mortar and soot. */
function paintBrick(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, TILE, TILE);
  ctx.clip();
  ctx.fillStyle = '#4a2a22';
  ctx.fillRect(x, y, TILE, TILE);
  const course = 42;
  for (let row = 0; row < Math.ceil(TILE / course); row += 1) {
    const offset = row % 2 === 0 ? 0 : -48;
    for (let col = 0; col < 4; col += 1) {
      const bx = x + offset + col * 96 + 4;
      const by = y + row * course + 4;
      const warm = 0.8 + Math.random() * 0.35;
      ctx.fillStyle = `rgb(${Math.round(140 * warm)}, ${Math.round(62 * warm)}, ${Math.round(44 * warm)})`;
      ctx.fillRect(bx, by, 88, course - 8);
      ctx.fillStyle = 'rgba(20, 10, 8, 0.25)';
      ctx.fillRect(bx, by + course - 14, 88, 6);
    }
  }
  noise(ctx, x, y, TILE, TILE, 22, 1);
  ctx.restore();
}

/** Feathers: overlapping scallops for the turkey. */
function paintFeather(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, TILE, TILE);
  ctx.clip();
  ctx.fillStyle = '#7a3f1a';
  ctx.fillRect(x, y, TILE, TILE);
  for (let row = 0; row < 12; row += 1) {
    for (let col = 0; col < 12; col += 1) {
      const cx = x + col * 24 + (row % 2 ? 12 : 0);
      const cy = y + row * 22;
      const light = 0.72 + Math.random() * 0.5;
      ctx.fillStyle = `rgb(${Math.round(150 * light)}, ${Math.round(78 * light)}, ${Math.round(30 * light)})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 12, 15, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(50, 22, 8, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 14);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Straw: the hay bales and the courtyard floor. */
function paintStraw(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, TILE, TILE);
  ctx.clip();
  ctx.fillStyle = '#8a6a2a';
  ctx.fillRect(x, y, TILE, TILE);
  for (let line = 0; line < 640; line += 1) {
    const sx = x + Math.random() * TILE;
    const sy = y + Math.random() * TILE;
    const angle = Math.random() * Math.PI;
    const len = 8 + Math.random() * 22;
    const light = 0.75 + Math.random() * 0.45;
    ctx.strokeStyle = `rgba(${Math.round(210 * light)}, ${Math.round(170 * light)}, ${Math.round(80 * light)}, 0.55)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    ctx.stroke();
  }
  ctx.restore();
}

/** Stone: the timberline's path. */
function paintStone(ctx, x, y) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, TILE, TILE);
  ctx.clip();
  ctx.fillStyle = '#4a463f';
  ctx.fillRect(x, y, TILE, TILE);
  for (let stone = 0; stone < 70; stone += 1) {
    const sx = x + Math.random() * TILE;
    const sy = y + Math.random() * TILE;
    const r = 8 + Math.random() * 22;
    const light = 0.7 + Math.random() * 0.5;
    ctx.fillStyle = `rgb(${Math.round(120 * light)}, ${Math.round(112 * light)}, ${Math.round(100 * light)})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, r, r * (0.6 + Math.random() * 0.5), Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  noise(ctx, x, y, TILE, TILE, 20, 1);
  ctx.restore();
}

/**
 * Paints the 512x512 atlas once and hands back one texture per tile. The master canvas is the
 * single source; `tile()` crops a quadrant-sized copy so each surface can repeat it without
 * sampling its neighbours across the seam.
 */
export function createAtlas(renderer) {
  const master = document.createElement('canvas');
  master.width = GRID.w;
  master.height = GRID.h;
  const ctx = master.getContext('2d', { willReadFrequently: true });
  const cellW = GRID.w / GRID.cols;
  const cellH = GRID.h / GRID.rows;
  const painters = [paintWood, paintSteel, paintBrick, paintFeather, paintStraw, paintStone];

  painters.forEach((paint, index) => {
    const x = (index % GRID.cols) * cellW;
    const y = Math.floor(index / GRID.cols) * cellH;
    paint(ctx, x, y);
  });

  const cache = new Map();
  const maxAnisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 1;

  function tile(index, repeatX = 1, repeatY = 1) {
    const key = `${index}:${repeatX}:${repeatY}`;
    const hit = cache.get(key);
    if (hit) return hit;

    const x = (index % GRID.cols) * cellW;
    const y = Math.floor(index / GRID.cols) * cellH;
    const crop = document.createElement('canvas');
    crop.width = cellW;
    crop.height = cellH;
    crop.getContext('2d').drawImage(master, x, y, cellW, cellH, 0, 0, cellW, cellH);

    const texture = new THREE.CanvasTexture(crop);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    texture.anisotropy = Math.min(8, maxAnisotropy);
    cache.set(key, texture);
    return texture;
  }

  return { canvas: master, tile, texture: new THREE.CanvasTexture(master) };
}

/**
 * A painted sky dome: one small gradient canvas on the inside of a big sphere. It costs one draw
 * call and gives every act a horizon instead of a flat background colour.
 */
export function createSky() {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(230, 24, 16),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  mesh.renderOrder = -1;

  function paint(top, middle, bottom) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.55, middle);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 8, 256);
    texture.needsUpdate = true;
  }

  return { mesh, paint };
}

/** A flat-coloured material, shared where possible so the scene stays cheap. */
export function solid(color, options = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: options.roughness ?? 0.72,
    metalness: options.metalness ?? 0.05,
    emissive: options.emissive ?? 0x000000,
    emissiveIntensity: options.emissiveIntensity ?? 1,
    flatShading: options.flatShading ?? false,
    transparent: options.transparent ?? false,
    opacity: options.opacity ?? 1,
  });
}
