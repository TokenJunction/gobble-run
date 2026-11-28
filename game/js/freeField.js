// The free-roam field: a 24 m strip of farm hedged on both sides and cut by patches of bushes. A bush
// patch is the only cover in the run, so it is placed once at boot and never scrolls: the hunt happens
// in the same world the player sees.

import * as THREE from '../vendor/three.module.min.js';
import { TILES } from './palette.js';
import { FIELD, BUSH } from './storyMap.js';

/** True when the segment a→b passes through the circle at c. Used for Silas's sight only. */
function segmentHitsCircle(ax, az, bx, bz, cx, cz, radius) {
  const dx = bx - ax;
  const dz = bz - az;
  const lengthSq = dx * dx + dz * dz || 1e-6;
  const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / lengthSq));
  return Math.hypot(ax + dx * t - cx, az + dz * t - cz) < radius;
}

export function createField(scene, atlas) {
  // Hedges: two long walls that make the field an actual place with edges that hurt.
  const hedgeMat = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.straw, 6, 90),
    color: 0x6d8a48,
    roughness: 0.96,
  });
  const hedgeGeo = new THREE.BoxGeometry(1.6, FIELD.hedgeHeight, FIELD.length + 80);
  for (const side of [-1, 1]) {
    const hedge = new THREE.Mesh(hedgeGeo, hedgeMat);
    hedge.position.set(side * (FIELD.halfWidth + 0.8), FIELD.hedgeHeight / 2, -FIELD.length / 2);
    hedge.castShadow = true;
    hedge.receiveShadow = true;
    scene.add(hedge);
  }

  // Bush patches: three to five shrubs every 40–70 m, scattered around a patch centre. The hiding
  // circle (BUSH.radius) is wider than a single blob so brushing the edge still counts as cover.
  const spots = [];
  let patchZ = -BUSH.firstPatch;
  while (patchZ > -FIELD.length + 40) {
    const count = BUSH.countMin + Math.floor(Math.random() * (BUSH.countMax - BUSH.countMin + 1));
    const centreX = (Math.random() * 2 - 1) * (FIELD.halfWidth - 3.4);
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const reach = 1.0 + Math.random() * 2.4;
      const x = Math.max(-FIELD.halfWidth + 1.2, Math.min(FIELD.halfWidth - 1.2, centreX + Math.cos(angle) * reach));
      spots.push({ x, z: patchZ + Math.sin(angle) * reach * 0.8, patchZ });
    }
    patchZ -= BUSH.patchMin + Math.random() * (BUSH.patchMax - BUSH.patchMin);
  }

  // Three blobs per bush, all in one instanced mesh: a whole field of cover is one draw call.
  const blobs = 3;
  const shrubGeo = new THREE.IcosahedronGeometry(1, 1);
  // One green for the whole hedge line, flat-shaded so a bush reads as a mass of leaves.
  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x466b2e, roughness: 0.95, flatShading: true });
  const shrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, Math.max(1, spots.length * blobs));
  shrubs.frustumCulled = false;
  shrubs.castShadow = true;
  shrubs.receiveShadow = true;
  const dummy = new THREE.Object3D();
  let slot = 0;
  for (const spot of spots) {
    for (let blob = 0; blob < blobs; blob += 1) {
      const angle = (blob / blobs) * Math.PI * 2 + Math.random();
      const offset = blob === 0 ? 0 : 0.58 + Math.random() * 0.34;
      dummy.position.set(
        spot.x + Math.cos(angle) * offset,
        0.72 + (blob === 0 ? 0.26 : 0) + Math.random() * 0.12,
        spot.z + Math.sin(angle) * offset,
      );
      dummy.rotation.set(Math.random() * 0.4, Math.random() * Math.PI, Math.random() * 0.3);
      dummy.scale.set(0.9 + Math.random() * 0.32, 0.7 + Math.random() * 0.22, 0.9 + Math.random() * 0.32);
      dummy.updateMatrix();
      shrubs.setMatrixAt(slot, dummy.matrix);
      slot += 1;
    }
  }
  shrubs.count = slot;
  shrubs.instanceMatrix.needsUpdate = true;
  scene.add(shrubs);

  /** The bush Kip is standing in, if any. */
  function bushAt(x, z) {
    for (const spot of spots) {
      if (Math.hypot(spot.x - x, spot.z - z) <= BUSH.radius) return spot;
    }
    return null;
  }

  /** Sight is line of sight: any bush or standing prop on the line between them breaks it. */
  function blocksSight(ax, az, bx, bz, props) {
    for (const spot of spots) {
      if (segmentHitsCircle(ax, az, bx, bz, spot.x, spot.z, 1.15)) return true;
    }
    if (props) {
      for (const item of props) {
        if (!item.alive || item.scenery || item.kind === 'corn') continue;
        if (segmentHitsCircle(ax, az, bx, bz, item.x, item.z, item.kind === 'oven' ? 1.25 : 1.0)) return true;
      }
    }
    return false;
  }

  return { spots, shrub: shrubs, bushAt, blocksSight };
}