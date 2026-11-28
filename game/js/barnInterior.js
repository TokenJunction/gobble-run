// The barn Kip starts in: plank walls either side, a ridge beam overhead with tie beams under it,
// a back wall with the stall doors, and a doorway at the far end he runs out of at thirty metres.
// The doors are real leaves on hinges, not a hole in the wall: they swing open during the ten-second
// head start, so the field is in sight before the fire is. Nothing here collides — the walls sit
// outside the hedges that already do — so this is scenery and shade, not new rules.

import * as THREE from '../vendor/three.module.min.js';
import { FIELD, CORN } from './storyMap.js';
import { TILES, solid } from './palette.js';

const WALL_X = FIELD.halfWidth + 0.7;
const WALL_H = 4.4;
const LENGTH = CORN.fieldStart;
const BEAM_EVERY = 5;
const DOOR_OPEN = 1.32; // radians a leaf swings out: past square, still inside the frame

export function createBarn(scene, atlas = null) {
  const group = new THREE.Group();

  const timber = atlas
    ? new THREE.MeshStandardMaterial({ map: atlas.tile(TILES.wood, 3, 2), roughness: 0.94 })
    : new THREE.MeshStandardMaterial({ color: 0x6d4a30, roughness: 0.94 });
  const board = atlas
    ? new THREE.MeshStandardMaterial({ map: atlas.tile(TILES.wood, 1, 2), color: 0xc9a984, roughness: 0.92 })
    : new THREE.MeshStandardMaterial({ color: 0x8a6440, roughness: 0.92 });
  const straw = atlas
    ? new THREE.MeshStandardMaterial({ map: atlas.tile(TILES.straw, 2, 1), color: 0xd8b867, roughness: 0.95 })
    : solid(0xd8b867, { roughness: 0.95 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x39261a, roughness: 0.96 });
  const beam = new THREE.MeshStandardMaterial({ color: 0x4d3322, roughness: 0.9 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2d3038, metalness: 0.5, roughness: 0.55 });

  // Side walls: a low siding panel plus a top rail, so the barn reads as a barn from inside.
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.18, WALL_H, LENGTH), timber);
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

  // A flat plank ceiling above the beams. Angled roof planes seen from underneath read as two black
  // diagonals across the whole frame — right for a real barn, wrong for the shot that opens the game.
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(WALL_X * 2 + 1.4, 0.16, LENGTH), timber);
  ceiling.position.set(0, WALL_H + 1.2, -LENGTH / 2);
  group.add(ceiling);

  // Stall rails at knee and chest height, the thing that makes a barn read as a barn from inside.
  for (const side of [-1, 1]) {
    for (const height of [1.1, 1.9]) {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, LENGTH - 4), beam);
      railBar.position.set(WALL_X * side - 0.28 * side, height, -LENGTH / 2);
      group.add(railBar);
    }
    // Straw in the stalls, so the sides of the frame are not two empty brown planes.
    for (let z = -3; z >= -LENGTH + 4; z -= 9) {
      const bale = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.75, 1.1), straw);
      bale.position.set(WALL_X * side - 1.1 * side, 0.38, z);
      bale.rotation.y = 0.18 * side;
      bale.castShadow = true;
      bale.receiveShadow = true;
      group.add(bale);
    }
  }

  // ---- the doorway ------------------------------------------------------------------------------
  // Jambs, lintel and a threshold board, then two leaves hanging off the jambs.
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.4, WALL_H + 0.4, 0.4), board);
    jamb.position.set(side * 4.2, (WALL_H + 0.4) / 2, -LENGTH);
    group.add(jamb);
  }
  // The gable wall the doorway is cut into. Without it the barn's far end is open air and the low sun
  // shows through the gap as a disc with a ring around it, which reads as a hole in the world.
  for (const side of [-1, 1]) {
    const width = WALL_X - 4.2;
    const endWall = new THREE.Mesh(new THREE.BoxGeometry(width, WALL_H, 0.2), timber);
    endWall.position.set(side * (4.2 + width / 2), WALL_H / 2, -LENGTH);
    endWall.receiveShadow = true;
    group.add(endWall);
  }
  const header = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.4, 0.2), timber);
  header.position.set(0, WALL_H + 0.7, -LENGTH);
  group.add(header);

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.5, 0.4), board);
  lintel.position.set(0, WALL_H + 0.2, -LENGTH);
  group.add(lintel);
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.14, 0.7), beam);
  threshold.position.set(0, 0.07, -LENGTH);
  threshold.receiveShadow = true;
  group.add(threshold);

  const doorLeaves = [];
  for (const side of [-1, 1]) {
    const dir = -side; // the leaves reach in toward the middle
    const hinge = new THREE.Group();
    hinge.position.set(side * 4.2, 0, -LENGTH + 0.06);
    const leaf = new THREE.Group();
    hinge.add(leaf);

    // Three planks, with a visible seam between them rather than one flat slab.
    for (let index = 0; index < 3; index += 1) {
      const plankMesh = new THREE.Mesh(new THREE.BoxGeometry(1.3, WALL_H - 0.32, 0.12), board);
      plankMesh.position.set(dir * (0.72 + index * 1.36), (WALL_H - 0.32) / 2, 0);
      plankMesh.castShadow = true;
      leaf.add(plankMesh);
    }
    for (const height of [1.0, WALL_H - 1.1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.26, 0.17), timber);
      rail.position.set(dir * 2.1, height, 0.03);
      leaf.add(rail);
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.22, 0.15), timber);
    brace.position.set(dir * 2.1, (WALL_H - 0.32) / 2, 0.04);
    brace.rotation.z = dir * 0.55;
    leaf.add(brace);
    // Hinge straps and a ring handle: the hardware is what makes it read as a door, not a wall.
    for (const height of [0.9, WALL_H - 0.9]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.05), iron);
      strap.position.set(dir * 0.78, height, 0.1);
      leaf.add(strap);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), iron);
    ring.position.set(dir * 3.55, 1.95, 0.12);
    leaf.add(ring);

    group.add(hinge);
    doorLeaves.push({ hinge, dir });
  }

  // Light spilling onto the boards outside the door: a low, warm pool, not a neon slab.
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 4.6),
    new THREE.MeshStandardMaterial({ color: 0xd8b47a, emissive: 0xc99a55, emissiveIntensity: 0.32, roughness: 1 }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(0, 0.02, -LENGTH - 2.2);
  group.add(glow);

  // Eaves: the gap between the top of the side wall and the ceiling let the low sun through the corner
  // as a bright disc, which read as a hole punched in the barn.
  for (const side of [-1, 1]) {
    const eave = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.4, LENGTH), timber);
    eave.position.set(side * (WALL_X + 0.4), 5.4, -LENGTH / 2);
    group.add(eave);
  }

  // A warm lamp inside, so the planks and the runner are lit rather than silhouetted, and a second
  // one at the door so the leaves catch light as they swing.
  const lamp = new THREE.PointLight(0xffb066, 2.2, 46, 2);
  lamp.position.set(0, WALL_H - 0.6, -LENGTH * 0.55);
  group.add(lamp);
  const doorLamp = new THREE.PointLight(0xffcf96, 1.4, 26, 2);
  doorLamp.position.set(0, WALL_H - 0.9, -LENGTH + 1.6);
  group.add(doorLamp);

  scene.add(group);

  let open = 1;
  return {
    group,
    update(distance, dt = 0, target = 1) {
      // The leaves ease toward the asked-for angle; closed at the start of the head start, wide by
      // the time he reaches them.
      open += (target - open) * Math.min(1, dt * 3.2);
      for (const { hinge, dir } of doorLeaves) hinge.rotation.y = dir * DOOR_OPEN * open;
      // Once he is out in the corn there is no barn behind him to draw.
      // It vanishes at the threshold, not after it: no barn geometry between the camera and the corn.
      group.visible = distance < LENGTH - 2;
    },
    reset() {
      group.visible = true;
      open = 0;
      for (const { hinge } of doorLeaves) hinge.rotation.y = 0;
    },
    get doorsOpen() {
      return open;
    },
  };
}