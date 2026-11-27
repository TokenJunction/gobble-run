// The Living Countertop: the title screen is a real, lit scene, and three of its props are things you
// can click. The gravy boat starts the run, the oven dial sets the temperature (which is the
// difficulty), and the prism swaps the whole game between Hearth Realism and ValOS Cyber-Noir.

import * as THREE from '../vendor/three.module.min.js';
import { MODES, solid, TILES } from './palette.js';

export const TEMPS = [
  { label: '350°F', speed: 0.9, hazard: 0.75, name: 'a slow oven' },
  { label: '425°F', speed: 1, hazard: 1, name: 'a hot oven' },
  { label: 'BROIL', speed: 1.12, hazard: 1.3, name: 'the broiler' },
];

export function createCountertop(scene, atlas) {
  const group = new THREE.Group();
  // The poster owns the left of the frame, so the whole tableau sits to the right of it.
  group.position.x = 1.7;
  scene.add(group);

  const wood = new THREE.MeshStandardMaterial({ map: atlas.tile(TILES.wood, 2, 1), roughness: 0.72 });
  const steel = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.steel, 1, 1),
    color: 0xdfe6ef,
    metalness: 0.85,
    roughness: 0.24,
  });
  const brick = new THREE.MeshStandardMaterial({ map: atlas.tile(TILES.brick, 1, 1), roughness: 0.92 });
  const gold = solid(0xe8b45a, { metalness: 0.7, roughness: 0.3 });

  const counter = new THREE.Mesh(new THREE.BoxGeometry(9, 0.4, 7), wood);
  counter.position.set(0, -0.21, -5.4);
  counter.receiveShadow = true;
  group.add(counter);

  const board = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 3), wood);
  board.position.set(0, 0.02, -5.2);
  board.receiveShadow = true;
  group.add(board);

  // The oven: the thing everyone is running from.
  const oven = new THREE.Group();
  oven.position.set(0, 1.0, -9.2);
  const shell = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 1.5), brick);
  shell.castShadow = true;
  oven.add(shell);
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial({ color: 0xff7a12 }));
  mouth.position.set(0, 0.05, 0.76);
  oven.add(mouth);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 0.4), steel);
  chimney.position.set(0, 1.35, -0.2);
  oven.add(chimney);
  group.add(oven);

  // The gravy boat: the start button, and the only prop that has to look delicious.
  const boat = new THREE.Group();
  boat.position.set(-2.6, 0.16, -3.9);
  boat.rotation.y = 0.5;
  const hull = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 14), gold);
  hull.scale.set(1.0, 0.72, 1.5);
  hull.castShadow = true;
  boat.add(hull);
  const spout = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.4, 12), gold);
  spout.rotation.x = -Math.PI / 2.4;
  spout.position.set(0, 0.16, 0.66);
  boat.add(spout);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.06, 8, 16, Math.PI * 1.3), gold);
  handle.position.set(0, 0.06, -0.6);
  handle.rotation.set(Math.PI / 2, 0, 0);
  boat.add(handle);
  const gravy = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0x8a4a12, roughness: 0.35, metalness: 0.2 }),
  );
  gravy.scale.set(0.95, 0.4, 1.4);
  gravy.position.y = 0.16;
  boat.add(gravy);
  boat.userData.pick = 'boat';
  group.add(boat);

  // The dial: 350 / 425 / BROIL, and the difficulty with it.
  const dial = new THREE.Group();
  dial.position.set(2.5, 0.14, -3.9);
  dial.rotation.y = -0.4;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 24), steel);
  base.rotation.x = Math.PI / 2;
  base.position.y = 0.42;
  dial.add(base);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), solid(0x3a342e, { roughness: 0.6 }));
  face.position.set(0, 0.42, 0.09);
  dial.add(face);
  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, 0.42, 0.12);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.04), solid(0xffb347, { emissive: 0x4a2a00 }));
  needle.position.y = 0.14;
  needlePivot.add(needle);
  dial.add(needlePivot);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.4, 12), steel);
  stand.position.y = 0.18;
  dial.add(stand);
  dial.userData.pick = 'dial';
  group.add(dial);

  // The prism: the studio look switch.
  const prism = new THREE.Group();
  prism.position.set(0, 0.55, -7.2);
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0x8ad8ff,
      emissive: 0x2a6a9a,
      emissiveIntensity: 1.2,
      metalness: 0.6,
      roughness: 0.15,
      transparent: true,
      opacity: 0.86,
    }),
  );
  crystal.castShadow = true;
  prism.add(crystal);
  prism.userData.pick = 'prism';
  group.add(prism);

  const pickables = [boat, dial, prism];
  const pointer = new THREE.Vector2();
  const raycaster = new THREE.Raycaster();

  let mode = 'hearth';
  let temp = 1;

  function pick(ndcX, ndcY, camera) {
    pointer.set(ndcX, ndcY);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, true);
    if (!hits.length) return null;
    let node = hits[0].object;
    while (node && !node.userData.pick) node = node.parent;
    return node ? node.userData.pick : null;
  }

  function update(delta, clock) {
    boat.position.y = 0.16 + Math.sin(clock * 1.6) * 0.03;
    boat.rotation.z = Math.sin(clock * 1.1) * 0.04;
    prism.rotation.y = clock * 0.7;
    prism.position.y = 0.55 + Math.sin(clock * 2.1) * 0.06;
    needlePivot.rotation.z = -0.9 + temp * 0.9 + Math.sin(clock * 2) * 0.02;
    oven.scale.setScalar(1 + Math.sin(clock * 3.4) * 0.004);
    mouth.material.color.setRGB(0.92, 0.26 + Math.sin(clock * 5.2) * 0.04, 0.02);
    crystal.material.emissive.setHex(MODES[mode].portal);
  }

  return {
    group,
    pick,
    update,
    get mode() {
      return mode;
    },
    get temp() {
      return temp;
    },
    get settings() {
      return TEMPS[temp];
    },
    toggleMode() {
      mode = mode === 'hearth' ? 'cyber' : 'hearth';
      return mode;
    },
    cycleTemp() {
      temp = (temp + 1) % TEMPS.length;
      return TEMPS[temp];
    },
    setVisible(visible) {
      group.visible = visible;
    },
    pickables,
  };
}
