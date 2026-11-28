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

  const skin = solid(0xd9a074, { roughness: 0.85 });
  // Chef whites: a clean cream apron over the jacket, a collar and cuffs, and dark checked trousers.
  const cream = solid(0xf4ead6, { roughness: 0.9 });
  const linen = solid(0xefe3ca, { roughness: 0.94 });
  const trouser = solid(0x262631, { roughness: 0.95 });
  const trouserStripe = solid(0x3b3b4a, { roughness: 0.95 });
  const eyeWhite = solid(0xfdf8ea, { roughness: 0.28 });
  const pupilMat = solid(0x140f0b, { roughness: 0.45 });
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

  // Shoulders are an ellipse, not a box: the box corners were the loudest thing wrong with his front.
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), jacket);
  shoulders.position.y = 1.76;
  shoulders.scale.set(1, 0.42, 0.46);
  shoulders.castShadow = true;
  body.add(shoulders);

  // A collar instead of a bare neck: two folded cream wings under the chin.
  for (const side of [-1, 1]) {
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.2), cream);
    collar.position.set(side * 0.13, 1.86, 0.16);
    collar.rotation.z = side * -0.42;
    collar.rotation.x = -0.22;
    body.add(collar);
  }

  // The apron, cut as one piece instead of stacked as boxes: a bib that narrows at the waist and a skirt
  // that flares over the trousers. The old one was a straw-textured sphere stuck to his stomach, which is
  // what made the front of him read as a bale of hay; two overlapping boxes only traded that for a slab.
  const apronShape = new THREE.Shape();
  apronShape.moveTo(-0.13, 0.46);
  apronShape.lineTo(0.13, 0.46);
  apronShape.lineTo(0.145, 0.24);
  apronShape.lineTo(0.24, 0.2);
  apronShape.lineTo(0.26, -0.3);
  apronShape.lineTo(-0.26, -0.3);
  apronShape.lineTo(-0.24, 0.2);
  apronShape.lineTo(-0.145, 0.24);
  apronShape.closePath();
  const apronMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(apronShape, { depth: 0.045, bevelEnabled: false, curveSegments: 2 }),
    linen,
  );
  apronMesh.position.set(0, 1.15, 0.41);
  apronMesh.castShadow = true;
  body.add(apronMesh);

  const apronPocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.02), cream);
  apronPocket.position.set(0.07, 1.08, 0.465);
  body.add(apronPocket);

  const waistTie = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.06), cream);
  waistTie.position.set(0, 1.14, 0.36);
  body.add(waistTie);
  const tieKnot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.1), cream);
  tieKnot.position.set(-0.18, 1.13, 0.4);
  body.add(tieKnot);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), skin);
  head.position.y = 2.06;
  head.castShadow = true;
  body.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), solid(0xc98a5e, { roughness: 0.8 }));
  nose.position.set(0, 2.0, 0.27);
  body.add(nose);

  // Googly eyes, wrong sizes on purpose, sitting proud of the head the way Gritty's do. They are the
  // whole face: no flat painted features, just two balls that never quite agree on where to look.
  const eyes = [];
  const eyeSpecs = [
    { x: -0.14, y: 2.125, r: 0.12, tilt: 0.22, phase: 0.4 },
    { x: 0.145, y: 2.075, r: 0.098, tilt: -0.3, phase: 1.9 },
  ];
  for (const spec of eyeSpecs) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(spec.r, 14, 12), eyeWhite);
    white.position.set(spec.x, spec.y, 0.22);
    white.rotation.z = spec.tilt;
    white.castShadow = true;
    body.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.44, 10, 8), pupilMat);
    pupil.position.set(0, 0, spec.r * 0.74);
    white.add(pupil);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(spec.r * 0.15, 6, 6), solid(0xffffff, { roughness: 0.2 }));
    glint.position.set(spec.r * 0.16, spec.r * 0.18, spec.r * 0.86);
    white.add(glint);
    eyes.push({ white, pupil, base: { x: pupil.position.x, y: pupil.position.y }, phase: spec.phase, r: spec.r });
  }

  // Brows at different angles: one suspicious, one delighted. It is the cheapest way to make a man look
  // like he has no idea what he is doing and is thrilled about it.
  const browSpecs = [
    { x: -0.13, y: 2.235, tilt: 0.34 },
    { x: 0.135, y: 2.205, tilt: -0.16 },
  ];
  for (const spec of browSpecs) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.05), solid(0x3a2a1e, { roughness: 0.9 }));
    brow.position.set(spec.x, spec.y, 0.24);
    brow.rotation.z = spec.tilt;
    body.add(brow);
  }

  // A real moustache: two rounded wings under the nose, not a straw-coloured slab across the face.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), solid(0x3a2a1e, { roughness: 0.9 }));
    wing.position.set(side * 0.075, 1.925, 0.275);
    wing.scale.set(1.1, 0.38, 0.4);
    wing.rotation.z = side * 0.22;
    body.add(wing);
  }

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

  // Chef bottoms: a waistband, dark trousers with a side stripe, and proper shoes, so he reads as a cook
  // from the hips down instead of a jacket with two sticks under it.
  const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.18, 14), trouser);
  waist.position.y = 0.95;
  body.add(waist);

  const legs = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.18, 0.9, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.46, 4, 8), trouser);
    leg.position.y = -0.36;
    pivot.add(leg);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.44, 0.035), trouserStripe);
    stripe.position.set(side * 0.12, -0.34, 0);
    pivot.add(stripe);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.34), solid(0x17130f, { roughness: 0.85 }));
    shoe.position.set(0, -0.63, 0.06);
    shoe.castShadow = true;
    pivot.add(shoe);
    body.add(pivot);
    return pivot;
  });

  // Cuffs on the wrists and cream turns at the collar line finish the uniform.
  for (const side of [-1, 1]) {
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 10), cream);
    cuff.position.y = -0.5;
    cuff.rotation.x = Math.PI / 2;
    arms[side === -1 ? 0 : 1].add(cuff);
  }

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

    // Googly eyes: two independent wobbles, out of phase, so he always looks like he is trying to focus
    // on two different things at once — which, given the hat, he is.
    for (const eye of eyes) {
      eye.pupil.position.x = eye.base.x + Math.sin(clock * (1.4 + eye.phase * 0.2) + eye.phase) * 0.038;
      eye.pupil.position.y = eye.base.y + Math.cos(clock * (1.9 + eye.phase * 0.3) + eye.phase) * 0.03;
      eye.white.rotation.z += (Math.sin(clock * 0.8 + eye.phase) * 0.18 - eye.white.rotation.z) * 0.1;
    }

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
