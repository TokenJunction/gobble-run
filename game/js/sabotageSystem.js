// The chef's sabotage, and the road it happens on. Every hazard and every piece of scenery lives in
// one instanced pool per kind, so the whole kitchen — ovens, hay, thrown blades, corn, pines, bales,
// pumpkins — costs a dozen draw calls no matter how much of it is on screen.

import * as THREE from '../vendor/three.module.min.js';
import { solid, TILES } from './palette.js';
import { RUN, SPAWN } from './storyMap.js';

const CAPS = { oven: 8, hay: 8, low: 8, corn: 18, pine: 22, bale: 12, pumpkin: 10, knife: 12 };

function instanced(scene, geometry, material, count, castShadow = false) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.castShadow = castShadow;
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let index = 0; index < count; index += 1) mesh.setMatrixAt(index, zero);
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
  return mesh;
}

export function createSabotage(scene, atlas, physics) {
  const wood = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.wood, 1, 1),
    roughness: 0.8,
  });
  const steel = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.steel, 1, 1),
    color: 0xc2cad4,
    metalness: 0.3,
    roughness: 0.42,
  });
  const brick = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.brick, 1, 1),
    roughness: 0.9,
  });
  const straw = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.straw, 1, 1),
    roughness: 0.95,
  });
  // The oven mouth is unlit on purpose: a lit material at this exposure goes pale, and the door
  // has to read as fire at any distance.
  const ember = new THREE.MeshBasicMaterial({ color: 0xff7a12 });
  const gold = solid(0xf2c14e, { roughness: 0.5 });
  const pineMat = solid(0x24401f, { roughness: 0.92 });
  const barkMat = solid(0x3a2418, { roughness: 0.95 });
  const pumpkinMat = solid(0xd2691e, { roughness: 0.72 });

  const pools = {
    oven: instanced(scene, new THREE.BoxGeometry(1.9, 2.0, 1.5), brick, CAPS.oven, true),
    ovenDoor: instanced(scene, new THREE.PlaneGeometry(1.05, 0.85), ember, CAPS.oven),
    hay: instanced(scene, new THREE.CylinderGeometry(0.72, 0.72, 1.35, 14), straw, CAPS.hay, true),
    low: instanced(scene, new THREE.BoxGeometry(1.55, 0.42, 0.06), steel, CAPS.low, true),
    corn: instanced(scene, new THREE.ConeGeometry(0.19, 0.52, 8), gold, CAPS.corn),
    pine: instanced(scene, new THREE.ConeGeometry(1.15, 4.6, 9), pineMat, CAPS.pine, true),
    trunk: instanced(scene, new THREE.CylinderGeometry(0.18, 0.24, 1.2, 6), barkMat, CAPS.pine),
    bale: instanced(scene, new THREE.CylinderGeometry(0.75, 0.75, 1.6, 12), straw, CAPS.bale, true),
    pumpkin: instanced(scene, new THREE.SphereGeometry(0.55, 12, 10), pumpkinMat, CAPS.pumpkin, true),
    knife: instanced(scene, new THREE.BoxGeometry(0.62, 0.34, 0.05), steel, CAPS.knife),
  };

  const items = [];
  let nextRowAt = 24;
  let nextSceneryAt = 0;
  let act = 0;
  const tuning = { rowGapScale: 1, hazard: 1 };

  const dummy = new THREE.Object3D();

  function write(kind, slot, x, y, z, rotY = 0, rotZ = 0, scale = 1, tilt = 0) {
    const mesh = pools[kind];
    dummy.position.set(x, y, z);
    dummy.rotation.set(tilt, rotY, rotZ);
    dummy.scale.setScalar(scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(slot, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  function hide(kind, slot) {
    const mesh = pools[kind];
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    mesh.setMatrixAt(slot, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  const free = {};
  Object.keys(CAPS).forEach((kind) => {
    free[kind] = [];
    for (let index = CAPS[kind] - 1; index >= 0; index -= 1) free[kind].push(index);
  });
  if (free.oven) free.ovenDoor = [];

  function take(kind) {
    const slot = free[kind]?.pop();
    return slot === undefined ? null : slot;
  }

  function release(item) {
    if (!item) return;
    hide(item.pool, item.slot);
    if (item.pool === 'oven') hide('ovenDoor', item.slot);
    free[item.pool]?.push(item.slot);
    item.alive = false;
  }

  function spawnObstacle(kind, lane, z) {
    const slot = take(kind);
    if (slot === null) return null;
    const x = RUN.lanes[lane];
    const ya = { oven: 1.0, hay: 0.62, low: 1.42 }[kind];
    const item = { kind, pool: kind, slot, x, y: ya, z, lane, alive: true, near: false };
    items.push(item);
    return item;
  }

  function spawnCorn(lane, z) {
    const slot = take('corn');
    if (slot === null) return null;
    const item = { kind: 'corn', pool: 'corn', slot, x: RUN.lanes[lane], y: 0.62, z, lane, alive: true };
    items.push(item);
    return item;
  }

  function spawnScenery(side, z) {
    const kind = act === 2 ? 'pine' : (Math.random() < 0.5 ? 'bale' : 'pumpkin');
    const pool = kind === 'pine' ? 'pine' : kind;
    const slot = take(pool);
    if (slot === null) return null;
    const x = side * (RUN.lanes[2] + 3.4 + Math.random() * 3.2);
    const y = kind === 'pine' ? 2.3 : kind === 'bale' ? 0.75 : 0.5;
    const item = { kind, pool, slot, x, y, z, side, alive: true, scenery: true, spin: Math.random() * Math.PI * 2 };
    items.push(item);
    if (kind === 'pine') {
      const trunkSlot = take('trunk');
      if (trunkSlot !== null) {
        item.trunk = trunkSlot;
        items.push({ kind: 'trunk', pool: 'trunk', slot: trunkSlot, x, y: 0.5, z, alive: true, scenery: true, follows: item });
      }
    }
    return item;
  }

  /** Fills a row: one or two hazards in separate lanes, and corn in whatever lane is left free. */
  function spawnRow() {
    const z = SPAWN.horizon;
    const lanes = [0, 1, 2];
    const blockers = [];
    // The oven dial's hazard figure moves the odds of a second blocker, never the first one.
    const doubles = Math.min(0.8, 0.45 * tuning.hazard);
    const count = act === 0 ? 1 : Math.random() < doubles ? 2 : 1;
    for (let index = 0; index < count; index += 1) {
      const laneIndex = Math.floor(Math.random() * lanes.length);
      const lane = lanes.splice(laneIndex, 1)[0];
      const roll = Math.random();
      const kind = roll < SPAWN.ovenChance ? 'oven' : roll < SPAWN.ovenChance + SPAWN.hayChance ? 'hay' : 'low';
      spawnObstacle(kind, lane, z);
      if (kind === 'oven') blockers.push(lane);
      if (kind === 'low') blockers.push(lane);
    }
    if (Math.random() < SPAWN.cornChance && lanes.length > 0) {
      const lane = lanes[Math.floor(Math.random() * lanes.length)];
      const cornCount = 1 + Math.floor(Math.random() * 3);
      for (let index = 0; index < cornCount; index += 1) spawnCorn(lane, z - index * 1.6);
    }
  }

  function update(delta, distance, speed, kip, onEvent) {
    // Move everything toward the camera.
    for (let index = items.length - 1; index >= 0; index -= 1) {
      const item = items[index];
      if (!item.alive) {
        items.splice(index, 1);
        continue;
      }
      if (item.follows) {
        // Trunks ride their pine.
        item.z = item.follows.z;
        item.x = item.follows.x;
        write('trunk', item.slot, item.x, item.y, item.z, 0, 0, 1);
        if (item.z > SPAWN.despawn) {
          release(item);
          items.splice(index, 1);
        }
        continue;
      }
      const from = item.z;
      item.z += speed * delta;
      // A dash on a slow frame can carry a prop past Kip between two updates, so the whole segment
      // it crossed is tested rather than the point it happened to land on.
      const sweptNear = Math.min(from, item.z);
      const sweptFar = Math.max(from, item.z);

      if (!item.scenery) {
        const dx = Math.abs(item.x - kip.x);

        if (item.kind === 'corn') {
          if (sweptFar >= kip.z - 1.4 && sweptNear <= kip.z + 1.4 && dx < 0.95 && kip.y < 1.6) {
            onEvent('corn');
            release(item);
            items.splice(index, 1);
            continue;
          }
        } else if (sweptFar >= kip.z - 1.15 && sweptNear <= kip.z + 1.15 && dx < 1.05 && !item.near) {
          item.near = true;
          const clears =
            (item.kind === 'hay' && kip.y > 0.8) ||
            (item.kind === 'low' && kip.sliding) ||
            (item.kind === 'oven' && kip.y > 2.0);
          if (!clears) {
            onEvent('hit', item);
            release(item);
            items.splice(index, 1);
            continue;
          }
          onEvent('near');
        }
      }

      if (item.z > SPAWN.despawn) {
        release(item);
        items.splice(index, 1);
        continue;
      }

      if (item.kind === 'oven') {
        write('oven', item.slot, item.x, item.y, item.z);
        write('ovenDoor', item.slot, item.x, 1.05, item.z + 0.77, 0, 0, 1);
      } else if (item.kind === 'hay') {
        write('hay', item.slot, item.x, item.y, item.z, 0, 0, 1, 0);
        // Rotate the bale onto its side so it reads as a roll of hay.
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, 0, Math.PI / 2);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        pools.hay.setMatrixAt(item.slot, dummy.matrix);
        pools.hay.instanceMatrix.needsUpdate = true;
      } else if (item.kind === 'low') {
        write('low', item.slot, item.x, item.y + Math.sin(distance * 0.3 + item.z) * 0.08, item.z, 0, 0, 1, 0.14);
      } else if (item.kind === 'corn') {
        write('corn', item.slot, item.x, item.y + Math.sin(distance * 0.2 + item.z) * 0.08, item.z, 0, 0, 1);
      } else if (item.kind === 'pine') {
        write('pine', item.slot, item.x, item.y, item.z, item.spin, 0, 1);
      } else if (item.kind === 'bale') {
        write('bale', item.slot, item.x, item.y, item.z, item.spin, Math.PI / 2, 1);
      } else if (item.kind === 'pumpkin') {
        write('pumpkin', item.slot, item.x, item.y, item.z, item.spin, 0, 1);
      }
    }

    if (distance >= nextRowAt) {
      const gap = SPAWN.rowGapMin + Math.random() * (SPAWN.rowGapMax - SPAWN.rowGapMin);
      nextRowAt = distance + gap * tuning.rowGapScale;
      spawnRow();
    }
    if (distance >= nextSceneryAt) {
      nextSceneryAt = distance + 7;
      spawnScenery(Math.random() < 0.5 ? -1 : 1, SPAWN.horizon - Math.random() * 20);
    }

    // Thrown blades: matrices come straight from the physics bodies.
    let slot = 0;
    for (const knife of physics.knives) {
      if (!knife.alive || slot >= CAPS.knife) continue;
      const translation = knife.body.translation();
      const rotation = knife.body.rotation();
      dummy.position.set(translation.x, translation.y, translation.z);
      dummy.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pools.knife.setMatrixAt(slot, dummy.matrix);
      slot += 1;
    }
    for (let index = slot; index < CAPS.knife; index += 1) {
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      pools.knife.setMatrixAt(index, dummy.matrix);
    }
    if (CAPS.knife > 0) pools.knife.instanceMatrix.needsUpdate = true;
  }

  function setAct(index, env) {
    act = index;
    if (env) {
      pools.oven.material = env.name === 'The Kitchen' ? brick : brick;
    }
  }

  function reset(startDistance = 0) {
    items.forEach((item) => {
      if (item.alive) {
        hide(item.pool, item.slot);
        free[item.pool]?.push(item.slot);
      }
    });
    items.length = 0;
    Object.keys(CAPS).forEach((kind) => {
      free[kind] = [];
      for (let index = CAPS[kind] - 1; index >= 0; index -= 1) free[kind].push(index);
    });
    nextRowAt = startDistance + 18;
    nextSceneryAt = startDistance;
  }

  function nearestOvens(kipZ) {
    const found = [];
    for (const item of items) {
      if (!item.alive || item.kind !== 'oven') continue;
      const dz = Math.abs(item.z - kipZ);
      if (dz < 22) found.push({ x: item.x, z: item.z, bright: true, dz });
    }
    found.sort((a, b) => a.dz - b.dz);
    return found;
  }

  function setTuning(next) {
    Object.assign(tuning, next);
  }

  return { update, spawnCorn, spawnObstacle, spawnScenery, reset, setAct, setTuning, nearestOvens, items, pools };
}
