// Dead ends in the field. The run used to be one straight strip with hedges at the edges; now each
// stretch has one pocket cut into the side of it — a hedge box open at the near end and closed at the
// far one, with a red rag on a post at the back to say so. Take it and you have to back out, which
// costs the metres you gave Silas.
//
// Nothing here is a new rule set: the walls clamp the same two numbers the hedges already clamp.

import * as THREE from '../vendor/three.module.min.js';
import { FIELD } from './storyMap.js';
import { solid } from './palette.js';

const HEIGHT = 2.4;
const OPEN_X = 8.2; // the pocket starts here and runs to the hedge at FIELD.halfWidth
const DEPTH = 20;

// One per stretch: cornfield, courtyard, timberline. `side` is which hedge it is cut into.
const POCKETS = [
  { z: -150, side: 1 },
  { z: -520, side: -1 },
  { z: -880, side: 1 },
];

export function createDeadEnds(scene) {
  const group = new THREE.Group();
  const hedge = new THREE.MeshStandardMaterial({ color: 0x2f4a1c, roughness: 0.96 });
  const hedgeTop = new THREE.MeshStandardMaterial({ color: 0x3b5a24, roughness: 0.94 });
  const post = new THREE.MeshStandardMaterial({ color: 0x4d3322, roughness: 0.9 });
  const rag = new THREE.MeshStandardMaterial({ color: 0xa8231c, roughness: 0.85 });

  const walls = [];
  for (const pocket of POCKETS) {
    const x0 = OPEN_X * pocket.side;
    const x1 = (FIELD.halfWidth + 1.2) * pocket.side;
    const zEnter = pocket.z;
    const zBack = pocket.z - DEPTH;
    const midX = (x0 + x1) / 2;
    const width = Math.abs(x1 - x0);

    // The back of the pocket: the wall that says turn around.
    const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, HEIGHT, 0.7), hedge);
    back.position.set(midX, HEIGHT / 2, zBack);
    back.castShadow = true;
    back.receiveShadow = true;
    group.add(back);

    // The inner wall, so the pocket is a pocket and not a widening of the field.
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.7, HEIGHT, DEPTH + 0.7), hedge);
    inner.position.set(x0, HEIGHT / 2, zEnter - DEPTH / 2);
    inner.castShadow = true;
    group.add(inner);

    // A trimmed top rail on both, so the box reads as a hedge and not as a green slab.
    const capBack = new THREE.Mesh(new THREE.BoxGeometry(width + 1.0, 0.35, 1.0), hedgeTop);
    capBack.position.set(midX, HEIGHT + 0.1, zBack);
    group.add(capBack);
    const capInner = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.35, DEPTH + 1.0), hedgeTop);
    capInner.position.set(x0, HEIGHT + 0.1, zEnter - DEPTH / 2);
    group.add(capInner);

    // The rag: a marker you can see from the lane before you commit.
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.9, 8), post);
    stick.position.set(midX, 1.45, zBack + 0.6);
    group.add(stick);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 0.06), rag);
    flag.position.set(midX + 0.42 * pocket.side, 2.6, zBack + 0.6);
    group.add(flag);

    walls.push({ side: pocket.side, x0, zEnter, zBack });
  }

  scene.add(group);

  return {
    group,
    /**
     * Clamps the bird inside the pocket it walked into. Returns the two numbers the caller owns, plus
     * whether this was a fresh entry, so the HUD can say what just happened.
     */
    clamp(x, z) {
      for (const wall of walls) {
        if (Math.sign(x) !== wall.side) continue;
        const insideNear = wall.side > 0 ? x > wall.x0 : x < wall.x0;
        if (!insideNear) continue;
        if (z > wall.zEnter || z < wall.zBack - 1) continue;
        return {
          x: wall.side > 0 ? Math.max(x, wall.x0 + 0.9) : Math.min(x, wall.x0 - 0.9),
          z: Math.max(z, wall.zBack + 1.1),
          pocket: true,
        };
      }
      return { x, z, pocket: false };
    },
    get count() {
      return walls.length;
    },
  };
}
