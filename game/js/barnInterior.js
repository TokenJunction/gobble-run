// The barn Kip starts in: plank walls either side, a ridge beam overhead with tie beams under it,
// a back wall with the stall doors, and an open doorway at the far end he runs out of at thirty
// metres. Nothing here collides — the walls sit outside the hedges that already do — so this is
// scenery and shade, not new rules.

import * as THREE from '../vendor/three.module.min.js';
import { FIELD, CORN } from './storyMap.js';

const WALL_X = FIELD.halfWidth + 0.7;
const WALL_H = 4.4;
const LENGTH = CORN.fieldStart;
const BEAM_EVERY = 5;

export function createBarn(scene) {
  const group = new THREE.Group();

  const plank = new THREE.MeshStandardMaterial({ color: 0x6d4a30, roughness: 0.94 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x39261a, roughness: 0.96 });
  const beam = new THREE.MeshStandardMaterial({ color: 0x4d3322, roughness: 0.9 });
  const rafter = new THREE.MeshStandardMaterial({ color: 0x7a5636, roughness: 0.88 });

  // Side walls: a low siding panel plus a top rail, so the barn reads as a barn from inside.
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.18, WALL_H, LENGTH), plank);
    wall.position.set(WALL_X * side, WALL_H / 2, -LENGTH / 2);
    wall.receiveShadow = true;
    group.add(wall);

    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, LENGTH), dark);
    rail.position.set(WALL_X * side, WALL_H - 0.15, -LENGTH / 2);
    group.add(rail);
  }

  // Posts every few metres, and the tie beams that hold the ridge up.
  for (let z = 0; z >= -LENGTH; z -= BEAM_EVERY) {
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, WALL_H, 0.3), dark);
      post.position.set(WALL_X * side - 0.22 * side, WALL_H / 2, z);
      group.add(post);
    }
    const tie = new THREE.Mesh(new THREE.BoxGeometry(WALL_X * 2, 0.26, 0.26), beam);
    tie.position.set(0, WALL_H - 0.35, z);
    group.add(tie);

    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 2.2), beam);
    brace.position.set(0, WALL_H + 0.1, z - 0.2);
    brace.rotation.x = Math.PI / 2;
    group.add(brace);
  }

  // The ridge itself, running the length of the barn over the runner's head.
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, LENGTH), beam);
  ridge.position.set(0, WALL_H + 1.1, -LENGTH / 2);
  group.add(ridge);

  // Roof planes, angled off the ridge: seen from below they frame the doorway at the end.
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(WALL_X + 1.2, 0.12, LENGTH), rafter);
    panel.position.set((WALL_X * side) / 2, (WALL_H + 1.1 + WALL_H) / 2, -LENGTH / 2);
    panel.rotation.z = side * 0.34;
    group.add(panel);
  }

  // Two lanterns, one each side of the doorway, so the exit is the bright thing to run at.
  const lanternMaterial = new THREE.MeshStandardMaterial({
    color: 0xffcf8a,
    emissive: 0xffa94d,
    roughness: 0.5,
  });
  for (const side of [-1, 1]) {
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lanternMaterial);
    lantern.position.set(side * 2.6, WALL_H - 0.9, -LENGTH + 0.4);
    group.add(lantern);
  }


  // Stall rails at knee and chest height, the thing that makes a barn read as a barn from inside.
  for (const side of [-1, 1]) {
    for (const height of [1.1, 1.9]) {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, LENGTH - 4), beam);
      railBar.position.set(WALL_X * side - 0.28 * side, height, -LENGTH / 2);
      group.add(railBar);
    }
  }

  // The doorway he runs out of: a lit frame at the far end, with daylight beyond it.
  const frame = new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.9 });
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.4, WALL_H + 0.4, 0.4), frame);
    jamb.position.set(side * 4.2, (WALL_H + 0.4) / 2, -LENGTH);
    group.add(jamb);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.5, 0.4), frame);
  lintel.position.set(0, WALL_H + 0.2, -LENGTH);
  group.add(lintel);

  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(11, 7),
    new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffc879, emissiveIntensity: 0.7, roughness: 1 }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.02, -LENGTH - 2.4);
  group.add(glow);

  // A warm lamp inside, so the planks and the runner are lit rather than silhouetted.
  const lamp = new THREE.PointLight(0xffb066, 2.2, 46, 2);
  lamp.position.set(0, WALL_H - 0.6, -LENGTH * 0.55);
  group.add(lamp);

  scene.add(group);

  return {
    group,
    update(distance) {
      // Once he is out in the corn there is no barn behind him to draw.
      // It vanishes at the threshold, not after it: no barn geometry between the camera and the corn.
      group.visible = distance < LENGTH - 2;
    },
    reset() {
      group.visible = true;
    },
  };
}
