// The gate arena. A duel used to break out on open ground with nothing to say where it was happening;
// now every gate is a ring: six burning braziers around the ground between Kip and the cook, with hay
// bales between them. It also tells the player where the edge is, so the read is about the cook.

import * as THREE from '../vendor/three.module.min.js';
import { solid } from './palette.js';

const RADIUS = 6.4;
const POSTS = 6;

export function createBossArena(scene) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const iron = new THREE.MeshStandardMaterial({ color: 0x2b2b33, metalness: 0.45, roughness: 0.6 });
  const coal = new THREE.MeshStandardMaterial({
    color: 0x3a1408,
    emissive: 0xff6a1a,
    emissiveIntensity: 2.2,
    roughness: 0.9,
  });
  const flame = new THREE.MeshBasicMaterial({ color: 0xffb24a, transparent: true, opacity: 0.55 });
  const straw = solid(0xc9a355, { roughness: 0.95 });

  const flames = [];
  for (let index = 0; index < POSTS; index += 1) {
    const angle = (index / POSTS) * Math.PI * 2 + 0.5;
    const x = Math.sin(angle) * RADIUS;
    const z = Math.cos(angle) * RADIUS * 0.75;

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.5, 8), iron);
    stand.position.set(x, 0.75, z);
    group.add(stand);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.26, 0.3, 10), iron);
    bowl.position.set(x, 1.52, z);
    group.add(bowl);

    const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.08, 10), coal);
    coals.position.set(x, 1.68, z);
    group.add(coals);

    const tongue = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.9, 8), flame);
    tongue.position.set(x, 2.05, z);
    group.add(tongue);
    flames.push(tongue);

    // A bale between this brazier and the next: the ring reads as a place, not a ring of candles.
    const baleAngle = angle + Math.PI / POSTS;
    const bx = Math.sin(baleAngle) * (RADIUS + 0.7);
    const bz = Math.cos(baleAngle) * (RADIUS + 0.7) * 0.75;
    const bale = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.0), straw);
    bale.position.set(bx, 0.4, bz);
    bale.rotation.y = baleAngle;
    bale.castShadow = true;
    group.add(bale);
  }

  let clock = 0;
  return {
    group,
    /** Stands the ring between Kip and the cook at the gate. */
    place(x, z, gap) {
      group.position.set(x, 0, z - gap * 0.5);
      group.visible = true;
    },
    hide() {
      group.visible = false;
    },
    update(dt) {
      if (!group.visible) return;
      clock += dt;
      coal.emissiveIntensity = 1.9 + Math.sin(clock * 7.3) * 0.4;
      flames.forEach((tongue, index) => {
        const flicker = 0.85 + Math.sin(clock * (6 + index) + index) * 0.2;
        tongue.scale.set(1, flicker, 1);
        tongue.material.opacity = 0.42 + flicker * 0.16;
      });
    },
  };
}
