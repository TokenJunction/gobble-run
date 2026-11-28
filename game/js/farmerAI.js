// Chef Silas Crumb: the chase, its rubber band, and the tell before he throws. The AI is deliberately
// simple and readable — he closes when you crash, falls back when you eat corn — because the player
// has to be able to learn him in one run.

import * as THREE from '../vendor/three.module.min.js';
import { CHEF_RED, solid, TILES } from './palette.js';
import { SEEK } from './storyMap.js';

export function createChef(atlas) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const jacket = new THREE.MeshStandardMaterial({
    color: CHEF_RED,
    roughness: 0.78,
    metalness: 0.03,
  });
  const apron = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.straw, 1, 1),
    color: 0xf0e6d2,
    roughness: 0.9,
  });
  const skin = solid(0xd9a074, { roughness: 0.85 });
  const iron = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.steel, 1, 1),
    color: 0xc6ccd6,
    metalness: 0.32,
    roughness: 0.38,
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.72, 6, 12), jacket);
  torso.position.y = 1.36;
  torso.castShadow = true;
  body.add(torso);

  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.44), jacket);
  shoulders.position.y = 1.74;
  shoulders.castShadow = true;
  body.add(shoulders);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), apron);
  belly.position.set(0, 1.16, 0.16);
  belly.scale.set(0.95, 1.0, 0.7);
  belly.castShadow = true;
  body.add(belly);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), skin);
  head.position.y = 2.06;
  head.castShadow = true;
  body.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), solid(0xc98a5e, { roughness: 0.8 }));
  nose.position.set(0, 2.03, 0.26);
  body.add(nose);

  const moustache = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.08), solid(0x3a2a1e, { roughness: 0.9 }));
  moustache.position.set(0, 1.94, 0.24);
  body.add(moustache);

  // The chef's band stays; the puff is replaced by a pilgrim hat, which he is wearing for reasons he
  // has never explained. It is a size too big, so it slides and wobbles as he runs — you can spot him
  // by the hat before you can hear him.
  const toque = new THREE.Group();
  toque.position.set(0, 2.28, 0);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.12, 14), solid(0xf6efe2, { roughness: 0.85 }));
  toque.add(band);
  body.add(toque);

  const pilgrim = new THREE.Group();
  pilgrim.position.set(0, 2.52, 0);
  pilgrim.rotation.z = 0.09;
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.44, 0.44, 0.045, 20),
    solid(0x24170f, { roughness: 0.92 }),
  );
  brim.castShadow = true;
  pilgrim.add(brim);
  const crown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.23, 0.27, 0.32, 16),
    solid(0x2c1c12, { roughness: 0.9 }),
  );
  crown.position.y = 0.18;
  crown.castShadow = true;
  pilgrim.add(crown);
  const hatBand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.276, 0.276, 0.05, 16),
    solid(0x4a3320, { roughness: 0.85 }),
  );
  hatBand.position.y = 0.08;
  pilgrim.add(hatBand);
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.09, 0.025),
    solid(0xe8b45a, { metalness: 0.7, roughness: 0.3 }),
  );
  buckle.position.set(0, 0.085, 0.255);
  pilgrim.add(buckle);
  body.add(pilgrim);

  const arms = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.46, 1.72, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.44, 4, 8), jacket);
    arm.position.y = -0.28;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), skin);
    hand.position.y = -0.56;
    pivot.add(hand);
    body.add(pivot);
    return pivot;
  });

  const cleaver = new THREE.Group();
  cleaver.position.set(0, -0.6, 0.06);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.035), iron);
  blade.position.set(0.05, -0.12, 0);
  blade.castShadow = true;
  cleaver.add(blade);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 8), solid(0x2f1c12, { roughness: 0.9 }));
  grip.position.set(-0.16, 0.12, 0);
  grip.rotation.z = 0.4;
  cleaver.add(grip);
  arms[1].add(cleaver);

  const legs = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 0.86, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.5, 4, 8), solid(0x2a2a33, { roughness: 0.9 }));
    leg.position.y = -0.34;
    pivot.add(leg);
    body.add(pivot);
    return pivot;
  });

  const hand = new THREE.Vector3();
  let clock = 0;
  let throwPose = 0;
  let released = true;
  let throwCooldown = SEEK.throwEvery;
  let stride = 0;

  /**
   * Moves the chef to keep the gap, leans him in when he is close, and telegraphs a throw by raising
   * the cleaver arm for a beat first. Returns true on the frame he lets a blade go.
   */
  function update(delta, state) {
    clock += delta;

    // He walks or runs at whatever spot the hunt has given him, and stands there to sweep when he
    // arrives with nothing to find. He faces where he is going, so his body reads the whole hunt.
    const target = state.target ?? { x: root.position.x, z: root.position.z };
    const dx = target.x - root.position.x;
    const dz = target.z - root.position.z;
    const away = Math.hypot(dx, dz);
    const speed = state.speed ?? SEEK.searchSpeed;
    const sweeping = !!state.sweeping;
    let moving = false;
    if (!sweeping && away > 0.35) {
      const step = Math.min(away, speed * delta);
      root.position.x += (dx / away) * step;
      root.position.z += (dz / away) * step;
      stride += delta * (2.5 + speed * 1.15);
      moving = true;
    }
    root.position.y = 0;

    const facing = sweeping
      ? state.recovering
        ? Math.sin(clock * 1.3) * 0.5
        : Math.PI + Math.sin(clock * 1.7) * 0.9
      : away > 0.3
        ? Math.atan2(dx, dz)
        : root.rotation.y;
    root.rotation.y += Math.atan2(Math.sin(facing - root.rotation.y), Math.cos(facing - root.rotation.y)) * Math.min(1, delta * 5);

    // The hat is barely attached: it leans with the stride and settles when he stops.
    pilgrim.rotation.z = 0.09 + Math.sin(clock * 1.4) * 0.025 + Math.sin(stride * 2) * 0.07 * (moving ? 1 : 0);
    pilgrim.rotation.x = -0.05 + Math.sin(stride) * 0.03 * (moving ? 1 : 0);
    pilgrim.position.y = 2.52 + Math.abs(Math.sin(stride)) * 0.02 * (moving ? 1 : 0);

    const gait = moving ? 1 : 0;
    legs.forEach((leg, index) => {
      leg.rotation.x = Math.sin(stride + (index === 0 ? 0 : Math.PI)) * 0.7 * gait;
    });
    body.position.y = Math.abs(Math.sin(stride)) * 0.06 * gait;
    body.rotation.x = moving ? speed * 0.02 : 0;

    arms[0].rotation.x = -0.75 + Math.sin(stride + Math.PI) * 0.4 * gait;

    throwCooldown = Math.max(0, throwCooldown - delta);
    throwPose = Math.max(0, throwPose - delta);

    let letGo = false;
    if (state.armed && !sweeping && throwPose <= 0 && throwCooldown <= 0 && away > 1.5) {
      // The wind-up is the tell: the cleaver arm goes up for a beat before the blade leaves.
      throwPose = 0.36;
      throwCooldown = state.throwEvery ?? SEEK.throwEvery;
      released = false;
    }
    if (throwPose > 0.12) {
      arms[1].rotation.x = -2.2;
    } else if (throwPose > 0) {
      arms[1].rotation.x = -0.4;
      if (!released) {
        released = true;
        letGo = true;
      }
    } else {
      arms[1].rotation.x = -0.9 + Math.sin(stride) * 0.35 * gait;
    }

    if (sweeping) {
      // Hands up, sweeping the field like a man checking behind the bales.
      arms[0].rotation.x = -1.25 + Math.sin(clock * 2.4) * 0.28;
      arms[1].rotation.x = -1.25 + Math.sin(clock * 2.4 + 1.1) * 0.28;
    }

    arms[1].getWorldPosition(hand);
    hand.y -= 0.3;

    return { letGo, hand, sweeping };
  }

  /** He starts 40 m behind the gate line on a random side, walking toward the gate. */
  function reset(startZ = 0) {
    root.position.set(Math.random() < 0.5 ? -3.2 : 3.2, 0, startZ + SEEK.startBack);
    throwCooldown = SEEK.throwEvery;
    throwPose = 0;
    released = true;
    stride = 0;
    clock = 0;
  }

  return { root, update, reset, handPosition: hand };
}
