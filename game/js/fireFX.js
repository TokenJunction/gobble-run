// Fire, in two pre-allocated Points clouds: the body of the flame and the embers that leave it. A few
// emitters (the oil on the barn floor, the hay along the walls, the hedge Silas torches) feed both
// rings, so a burning barn is two draw calls and one light rather than a particle system per fire.
//
// The flame colour is a vertex attribute that runs from yellow-white to black over each particle's
// life. Additive blending means black is invisible, so particles go out instead of popping.

import * as THREE from '../vendor/three.module.min.js';

const FLAMES = 260;
const EMBERS = 90;
const MAX_EMITTERS = 16;

// A soft round sprite, drawn rather than shipped: the ember tile the feather particles use is opaque,
// which reads as orange confetti at flame size. This one fades to nothing at the edge.
function softSprite() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.32, 'rgba(255,255,255,0.82)');
  gradient.addColorStop(0.66, 'rgba(255,255,255,0.22)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cloud(scene, capacity, size, tile, opacity) {
  const positions = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 3);
  const velocities = new Float32Array(capacity * 3);
  const life = new Float32Array(capacity);
  const ttl = new Float32Array(capacity);
  const heat = new Float32Array(capacity);
  for (let index = 0; index < capacity; index += 1) positions[index * 3 + 1] = -60;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size,
    map: tile,
    transparent: true,
    opacity,
    depthWrite: false,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  return { positions, colors, velocities, life, ttl, heat, geometry, capacity, cursor: 0, points };
}

export function createFireFX(scene) {
  const tile = softSprite();
  // Fire is light, and the paper pass inks light: the hatching turns a flame into a grey smudge. So the
  // two clouds live in their own scene and are drawn once more, additively, over the finished frame.
  const glow = new THREE.Scene();
  const flames = cloud(glow, FLAMES, 0.5, tile, 0.85);
  const embers = cloud(glow, EMBERS, 0.2, tile, 0.85);

  const light = new THREE.PointLight(0xff8f3c, 0, 34, 2);
  light.position.set(0, 2.2, -6);
  scene.add(light);

  const emitters = [];
  let lightLevel = 0;
  let litAt = new THREE.Vector3(0, 2.2, -6);

  /** A fire at a spot in the world for a while. Strength is how big, life is how long it burns. */
  function ignite(x, y, z, options = {}) {
    const strength = Math.max(0.1, options.strength ?? 1);
    const life = options.life ?? 6;
    const radius = options.radius ?? 0.5;
    emitters.push({ x, y, z, strength, radius, life, acc: 0, emberAcc: 0 });
    if (emitters.length > MAX_EMITTERS) emitters.shift();
    // The light sits at the fire that matters most, and it is always a little too bright for the room.
    if (strength >= 0.7) litAt.set(x, y + 1.9, z);
    lightLevel = Math.min(3.4, lightLevel + strength * 0.55);
  }

  function write(cloudSet, x, y, z, radius, rise, spread, ttlMin, ttlMax, hot) {
    const slot = cloudSet.cursor % cloudSet.capacity;
    cloudSet.cursor += 1;
    const angle = Math.random() * Math.PI * 2;
    const reach = Math.sqrt(Math.random()) * radius;
    cloudSet.positions[slot * 3] = x + Math.cos(angle) * reach;
    cloudSet.positions[slot * 3 + 1] = y + Math.random() * 0.4;
    cloudSet.positions[slot * 3 + 2] = z + Math.sin(angle) * reach;
    cloudSet.velocities[slot * 3] = (Math.random() - 0.5) * spread;
    cloudSet.velocities[slot * 3 + 1] = rise + Math.random() * rise;
    cloudSet.velocities[slot * 3 + 2] = (Math.random() - 0.5) * spread;
    cloudSet.ttl[slot] = ttlMin + Math.random() * (ttlMax - ttlMin);
    cloudSet.life[slot] = cloudSet.ttl[slot];
    cloudSet.heat[slot] = hot;
  }

  /** Advances the fire, tops up every emitter and moves the light. */
  function update(dt) {
    if (dt <= 0) return;
    for (let index = emitters.length - 1; index >= 0; index -= 1) {
      const emitter = emitters[index];
      emitter.life -= dt;
      if (emitter.life <= 0) {
        emitters.splice(index, 1);
        continue;
      }
      // A fire at the end of its life is a fire burning down, not a switch.
      const fade = Math.min(1, emitter.life / 2);
      emitter.acc += dt * 52 * emitter.strength * fade;
      while (emitter.acc >= 1) {
        emitter.acc -= 1;
        write(flames, emitter.x, emitter.y, emitter.z, emitter.radius, 1.5, 0.9, 0.32, 0.85, 1);
      }
      emitter.emberAcc += dt * 5 * emitter.strength * fade;
      while (emitter.emberAcc >= 1) {
        emitter.emberAcc -= 1;
        write(embers, emitter.x, emitter.y + 0.2, emitter.z, emitter.radius * 0.8, 2.4, 1.5, 0.5, 1.2, 0.7);
      }
    }

    for (const set of [flames, embers]) {
      for (let index = 0; index < set.capacity; index += 1) {
        if (set.life[index] <= 0) continue;
        set.life[index] -= dt;
        if (set.life[index] <= 0) {
          set.positions[index * 3 + 1] = -60;
          set.colors[index * 3] = 0;
          set.colors[index * 3 + 1] = 0;
          set.colors[index * 3 + 2] = 0;
          continue;
        }
        // Buoyant and self-consuming: the higher it gets, the redder it is.
        set.velocities[index * 3 + 1] += 1.4 * dt;
        set.velocities[index * 3] *= 0.97;
        set.velocities[index * 3 + 2] *= 0.97;
        set.positions[index * 3] += set.velocities[index * 3] * dt;
        set.positions[index * 3 + 1] += set.velocities[index * 3 + 1] * dt;
        set.positions[index * 3 + 2] += set.velocities[index * 3 + 2] * dt;
        const left = set.life[index] / set.ttl[index];
        const glow = Math.min(1, left * 1.6) * set.heat[index];
        set.colors[index * 3] = glow;
        set.colors[index * 3 + 1] = glow * (0.28 + left * 0.46);
        set.colors[index * 3 + 2] = glow * (0.04 + left * 0.12);
      }
      set.geometry.attributes.position.needsUpdate = true;
      set.geometry.attributes.color.needsUpdate = true;
    }

    // Flicker, then settle: a light that breathes is a fire, a light that holds is a lamp.
    lightLevel = Math.max(0, lightLevel - dt * 0.9);
    const flicker = 0.82 + Math.random() * 0.3;
    light.intensity = lightLevel * flicker;
    light.position.lerp(litAt, Math.min(1, dt * 6));
  }

  function clear() {
    emitters.length = 0;
    lightLevel = 0;
    light.intensity = 0;
    for (const set of [flames, embers]) {
      for (let index = 0; index < set.capacity; index += 1) {
        set.life[index] = 0;
        set.positions[index * 3 + 1] = -60;
        set.colors[index * 3] = 0;
        set.colors[index * 3 + 1] = 0;
        set.colors[index * 3 + 2] = 0;
      }
      set.geometry.attributes.position.needsUpdate = true;
      set.geometry.attributes.color.needsUpdate = true;
    }
  }

  /**
   * Fire is light, and the paper pass inks light: hatching turns a flame into a grey smudge. So the
   * clouds are drawn once more, additively, straight onto the finished frame, where the ink pass cannot
   * reach them. Only while something is actually burning.
   */
  function overlay(webgl, camera) {
    if (!emitters.length) return;
    const autoClear = webgl.autoClear;
    webgl.setRenderTarget(null);
    webgl.autoClear = false;
    webgl.render(glow, camera);
    webgl.autoClear = autoClear;
  }

  return { ignite, update, clear, overlay, get burning() { return emitters.length > 0; } };
}
