// The chef's sabotage, and the field it happens in. Every hazard and every piece of scenery lives in
// one instanced pool per kind, so the whole farm — ovens, hay, thrown blades, corn, pines, bales,
// pumpkins — costs a dozen draw calls no matter how much of it is on screen.
//
// Nothing here scrolls: props are planted at a field position and stay there. New rows are planted
// ahead of Kip and every prop is returned to the pool once he is 8 m past it.

import * as THREE from '../vendor/three.module.min.js';
import { solid, TILES } from './palette.js';
import { SPAWN } from './storyMap.js';

const CAPS = { oven: 8, hay: 8, low: 8, corn: 18, pine: 22, bale: 12, pumpkin: 10, knife: 12 };
// How far ahead of Kip props are planted, and how far behind him they are recycled.
const AHEAD = 85;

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
  let nextRowZ = -22;
  let nextSceneryZ = -5;
  let act = 0;
  const tuning = { rowGapScale: 1, hazard: 1 };
  let clearOfBushes = () => true;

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

  /** Plants one blocker at a field position. x and z are the world, not a lane index. */
  function spawnObstacle(kind, x, z) {
    const slot = take(kind);
    if (slot === null) return null;
    const ya = { oven: 1.0, hay: 0.62, low: 1.42 }[kind];
    const item = { kind, pool: kind, slot, x, y: ya, z, alive: true, near: false, turned: false };
    items.push(item);
    return item;
  }

  function spawnCorn(x, z) {
    const slot = take('corn');
    if (slot === null) return null;
    const item = { kind: 'corn', pool: 'corn', slot, x, y: 0.62, z, alive: true };
    items.push(item);
    return item;
  }

  function spawnScenery(x, z) {
    const kind = act === 2 ? 'pine' : Math.random() < 0.5 ? 'bale' : 'pumpkin';
    const pool = kind === 'pine' ? 'pine' : kind;
    const slot = take(pool);
    if (slot === null) return null;
    const y = kind === 'pine' ? 2.3 : kind === 'bale' ? 0.75 : 0.5;
    const item = { kind, pool, slot, x, y, z, alive: true, scenery: true, spin: Math.random() * Math.PI * 2 };
    items.push(item);
    if (kind === 'pine') {
      const trunkSlot = take('trunk');
      if (trunkSlot !== null) {
        item.trunk = trunkSlot;
        items.push({
          kind: 'trunk',
          pool: 'trunk',
          slot: trunkSlot,
          x,
          y: 0.5,
          z,
          alive: true,
          scenery: true,
          follows: item,
        });
      }
    }
    return item;
  }

  // Five run lines across the 24 m field. A row never blocks them all: there is always a way past.
  const TRACKS = [-7.6, -3.8, 0, 3.8, 7.6];

  /** Fills a row: one or two hazards on separate lines, plus corn in a gap between them. */
  function spawnRow(z) {
    const open = TRACKS.filter((x) => clearOfBushes(x, z));
    const lanes = (open.length >= 2 ? open : TRACKS).slice().sort(() => Math.random() - 0.5);
    const doubles = Math.min(0.8, 0.45 * tuning.hazard);
    const count = act === 0 ? 1 : Math.random() < doubles ? 2 : 1;
    const used = [];
    for (let index = 0; index < count; index += 1) {
      const x = lanes[index] ?? 0;
      const roll = Math.random();
      const kind = roll < SPAWN.ovenChance ? 'oven' : roll < SPAWN.ovenChance + SPAWN.hayChance ? 'hay' : 'low';
      spawnObstacle(kind, x, z);
      used.push(x);
    }
    if (Math.random() < SPAWN.cornChance) {
      // Corn sits in the gaps between the blockers, never inside a bush.
      const freeLanes = lanes.filter((x) => !used.includes(x) && clearOfBushes(x, z));
      const x = freeLanes.length ? freeLanes[0] : 0;
      const cornCount = 1 + Math.floor(Math.random() * 3);
      for (let index = 0; index < cornCount; index += 1) spawnCorn(x, z + index * 1.6);
    }
  }

  function update(delta, kip, onEvent) {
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
        if (item.z > kip.z + SPAWN.despawn) {
          release(item);
          items.splice(index, 1);
        }
        continue;
      }

      if (!item.scenery) {
        const dx = Math.abs(item.x - kip.x);
        const dz = Math.abs(item.z - kip.z);

        if (item.turned) {
          // A vented oven is already out of the fight; it still stands there as scenery.
          item.near = true;
        } else if (item.kind === 'corn') {
          if (dz < 1.4 && dx < 0.95 && kip.y < 1.6) {
            onEvent('corn');
            release(item);
            items.splice(index, 1);
            continue;
          }
        } else if (dz < 1.15 && dx < 1.05 && !item.near) {
          item.near = true;
          const clears =
            (item.kind === 'hay' && (kip.y > 0.8 || kip.hidden)) ||
            (item.kind === 'low' && kip.sliding) ||
            (item.kind === 'oven' && kip.y > 2.0);
          if (!clears) {
            onEvent('hit', item);
            release(item);
            items.splice(index, 1);
            continue;
          }
          // The hay that hides Kip is cover, not a close shave: no score for it.
          if (!(item.kind === 'hay' && kip.hidden)) onEvent('near');
        }
      }

      if (item.z > kip.z + SPAWN.despawn) {
        release(item);
        items.splice(index, 1);
        continue;
      }

      if (item.kind === 'oven') {
        write('oven', item.slot, item.x, item.y, item.z);
        write('ovenDoor', item.slot, item.x, 1.05, item.z + 0.77, 0, 0, 1);
      } else if (item.kind === 'hay') {
        // Rotate the bale onto its side so it reads as a roll of hay.
        dummy.position.set(item.x, item.y, item.z);
        dummy.rotation.set(0, 0, Math.PI / 2);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        pools.hay.setMatrixAt(item.slot, dummy.matrix);
        pools.hay.instanceMatrix.needsUpdate = true;
      } else if (item.kind === 'low') {
        write('low', item.slot, item.x, item.y, item.z, 0, 0, 1, 0.14);
      } else if (item.kind === 'corn') {
        write('corn', item.slot, item.x, item.y, item.z, 0, 0, 1);
      } else if (item.kind === 'pine') {
        write('pine', item.slot, item.x, item.y, item.z, item.spin, 0, 1);
      } else if (item.kind === 'bale') {
        write('bale', item.slot, item.x, item.y, item.z, item.spin, Math.PI / 2, 1);
      } else if (item.kind === 'pumpkin') {
        write('pumpkin', item.slot, item.x, item.y, item.z, item.spin, 0, 1);
      }
    }

    // Plant ahead of Kip rather than scrolling the world: the field is waiting for him.
    let guard = 0;
    while (nextRowZ > kip.z - AHEAD && guard < 12) {
      spawnRow(nextRowZ);
      nextRowZ -= SPAWN.rowGapMin + Math.random() * (SPAWN.rowGapMax - SPAWN.rowGapMin) * tuning.rowGapScale;
      guard += 1;
    }
    guard = 0;
    while (nextSceneryZ > kip.z - AHEAD && guard < 40) {
      spawnScenery((Math.random() < 0.5 ? -1 : 1) * (6.2 + Math.random() * 3.6), nextSceneryZ);
      nextSceneryZ -= 7;
      guard += 1;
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

  function setAct(index) {
    act = index;
  }

  function reset(startZ = 0) {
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
    nextRowZ = startZ - 22;
    nextSceneryZ = startZ - 5;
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

  /** Lets the field veto a plant inside a bush, so corn and hazards never hide in cover. */
  function setClear(fn) {
    clearOfBushes = fn;
  }

  return {
    update,
    spawnCorn,
    spawnObstacle,
    spawnScenery,
    reset,
    setAct,
    setTuning,
    setClear,
    nearestOvens,
    items,
    pools,
  };
}