// Feathers and embers, in one pre-allocated Points cloud. A burst writes into a fixed slot ring, so
// the whole effect costs one draw call and no allocations, and it is the visual proof that a parry
// or a hit landed.

import * as THREE from '../vendor/three.module.min.js';

const CAPACITY = 220;

export function createParticles(scene, atlas, scale = 1) {
  const positions = new Float32Array(CAPACITY * 3);
  const velocities = new Float32Array(CAPACITY * 3);
  const life = new Float32Array(CAPACITY);
  const ttl = new Float32Array(CAPACITY);
  let cursor = 0;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    size: 0.16,
    map: atlas.tile(3, 1, 1),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    color: 0xffd08a,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  scene.add(points);

  for (let index = 0; index < CAPACITY; index += 1) positions[index * 3 + 1] = -50;

  let density = scale;

  function burst(x, y, z, count, spread, lift) {
    const total = Math.max(1, Math.round(count * density));
    for (let index = 0; index < total; index += 1) {
      const slot = cursor % CAPACITY;
      cursor += 1;
      positions[slot * 3] = x;
      positions[slot * 3 + 1] = y;
      positions[slot * 3 + 2] = z;
      velocities[slot * 3] = (Math.random() - 0.5) * spread;
      velocities[slot * 3 + 1] = Math.random() * lift + lift * 0.2;
      velocities[slot * 3 + 2] = (Math.random() - 0.5) * spread;
      ttl[slot] = 0.6 + Math.random() * 0.5;
      life[slot] = ttl[slot];
    }
  }

  function update(delta) {
    for (let index = 0; index < CAPACITY; index += 1) {
      if (life[index] <= 0) continue;
      life[index] -= delta;
      if (life[index] <= 0) {
        positions[index * 3 + 1] = -50;
        continue;
      }
      velocities[index * 3 + 1] -= 9 * delta;
      positions[index * 3] += velocities[index * 3] * delta;
      positions[index * 3 + 1] += velocities[index * 3 + 1] * delta;
      positions[index * 3 + 2] += velocities[index * 3 + 2] * delta;
      velocities[index * 3] *= 0.98;
      velocities[index * 3 + 2] *= 0.98;
    }
    geometry.attributes.position.needsUpdate = true;
  }

  function clear() {
    for (let index = 0; index < CAPACITY; index += 1) {
      life[index] = 0;
      positions[index * 3 + 1] = -50;
    }
    geometry.attributes.position.needsUpdate = true;
  }

  /** The governor's particle budget: a phone throws half the feathers of a desktop. */
  function setScale(next) {
    density = Math.max(0.2, Math.min(1.5, next || 1));
    material.size = density < 0.7 ? 0.2 : 0.16;
  }

  return { burst, update, clear, setScale };
}
