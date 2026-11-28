// Kip Vance, built from primitives: a body, a fan of tail feathers, a head with a wattle that
// swings, wings that open when he flutters, and legs that actually alternate. Everything animates
// from one clock and a small state object, so the rig never allocates per frame.

import * as THREE from '../vendor/three.module.min.js';
import { BONE, FUR, FUR_DARK, solid, TILES } from './palette.js';

export function createTurkey(atlas) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const featherMat = new THREE.MeshStandardMaterial({
    map: atlas.tile(TILES.feather, 1.6, 1.6),
    roughness: 0.82,
    metalness: 0.02,
  });
  const furMat = solid(FUR, { roughness: 0.85 });
  const darkMat = solid(FUR_DARK, { roughness: 0.9 });
  const boneMat = solid(BONE, { roughness: 0.55 });

  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 16), featherMat);
  torso.scale.set(0.94, 1.02, 1.22);
  torso.position.y = 0.78;
  torso.castShadow = true;
  body.add(torso);

  const breast = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), furMat);
  breast.position.set(0, 0.66, 0.34);
  breast.scale.set(0.9, 1.05, 0.8);
  breast.castShadow = true;
  body.add(breast);

  // Tail: a fan of flattened feathers, alternating two browns, swaying as a group.
  const tail = new THREE.Group();
  tail.position.set(0, 0.92, -0.44);
  body.add(tail);
  const feathers = 7;
  for (let index = 0; index < feathers; index += 1) {
    const spread = (index / (feathers - 1) - 0.5) * 2;
    const feather = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.62, 0.035),
      index % 2 === 0 ? furMat : darkMat,
    );
    feather.position.set(spread * 0.4, 0.3, -Math.abs(spread) * 0.1);
    feather.rotation.z = -spread * 0.72;
    feather.rotation.x = -0.22;
    feather.scale.set(1, 1.25, 1);
    feather.castShadow = true;
    tail.add(feather);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.4, 10), furMat);
  neck.position.set(0, 1.16, 0.24);
  neck.rotation.x = 0.3;
  body.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 14), furMat);
  head.position.set(0, 1.34, 0.36);
  head.castShadow = true;
  body.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 8), solid(0xe0a12a, { roughness: 0.5 }));
  beak.position.set(0, 1.31, 0.56);
  beak.rotation.x = Math.PI / 2;
  body.add(beak);

  const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), solid(0xc23a2a, { roughness: 0.6 }));
  wattle.position.set(0, 1.22, 0.54);
  wattle.scale.set(0.7, 1.2, 0.7);
  body.add(wattle);

  const eyes = [-1, 1].map((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), solid(0x140a06, { roughness: 0.3 }));
    eye.position.set(side * 0.11, 1.39, 0.5);
    body.add(eye);
    return eye;
  });

  const wings = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.46, 0.86, 0.02);
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), featherMat);
    wing.scale.set(0.42, 0.72, 0.9);
    wing.position.set(side * 0.12, -0.12, -0.04);
    wing.castShadow = true;
    pivot.add(wing);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.4), darkMat);
    tip.position.set(side * 0.2, -0.34, 0.06);
    tip.rotation.z = side * 0.2;
    pivot.add(tip);
    body.add(pivot);
    return pivot;
  });

  const legs = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.16, 0.42, 0.02);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.34, 8), boneMat);
    shin.position.y = -0.17;
    pivot.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.22), solid(0xd8a04a, { roughness: 0.6 }));
    foot.position.set(0, -0.34, 0.05);
    pivot.add(foot);
    body.add(pivot);
    return pivot;
  });

  // The parry flash: a ring at the chest that blooms for a moment when a blade is bounced.
  const flash = new THREE.Mesh(
    new THREE.TorusGeometry(0.44, 0.028, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x7df9ff, transparent: true, opacity: 0 }),
  );
  flash.position.set(0, 0.9, 0.3);
  flash.rotation.x = Math.PI / 2;
  body.add(flash);

  let clock = 0;
  let flashLife = 0;
  let wasAirborne = false;
  let squash = 0;
  let squashAge = 1;

  /**
   * Animates the rig. `state` carries what the run knows: airborne, sliding, dashing, the current
   * speed, and whether a parry just landed (which pops the ring).
   */
  function update(delta, state) {
    clock += delta;
    const speed = state.speed ?? 14;
    const stride = speed * 1.35;
    const sneak = state.sneaking ? 1 : 0;

    body.position.y = Math.sin(clock * stride) * (state.airborne ? 0 : 0.045) - sneak * 0.07;
    // Banking into a lane change, and an untracked head turn toward the nearest threat.
    body.rotation.z = Math.sin(clock * stride * 0.5) * 0.05 + (state.lean ?? 0) * 0.16;
    body.rotation.y += ((state.look ?? 0) - body.rotation.y) * Math.min(1, delta * 7);

    legs.forEach((leg, index) => {
      const phase = clock * stride + (index === 0 ? 0 : Math.PI);
      leg.rotation.x = state.airborne ? -0.5 : Math.sin(phase) * 0.65;
    });

    const flap = state.airborne || state.dashing ? Math.sin(clock * 26) * 0.9 + 0.4 : Math.sin(clock * 8) * 0.12;
    wings[0].rotation.z = -(flap * 0.7);
    wings[1].rotation.z = flap * 0.7;

    tail.rotation.x = -0.1 + Math.sin(clock * 5) * 0.08 + (state.airborne ? -0.25 : 0);
    tail.rotation.z = Math.sin(clock * 3.2) * 0.06;
    wattle.rotation.x = Math.sin(clock * 9) * 0.25;

    // Squash and stretch: the body compresses on the landing frame and stretches on the takeoff one,
    // which is most of why a jump reads as weight instead of a teleport.
    if (state.airborne !== wasAirborne) {
      squash = state.airborne ? 1 : -1;
      squashAge = 0;
      wasAirborne = state.airborne;
    }
    // Measured from the event, not from frames left, so a slow frame cannot swallow the pop.
    const hold = Math.max(0, 1 - squashAge / 0.1);
    squashAge += delta;
    const stretchY = 1 + squash * 0.14 * hold;
    const stretchXZ = 1 - squash * 0.09 * hold;

    const slide = state.sliding ? 1 : 0;
    body.rotation.x += ((-slide * 0.55 + sneak * 0.12) - body.rotation.x) * Math.min(1, delta * 12);
    body.position.z = slide * 0.18;
    body.scale.y += ((1 - slide * 0.28) * stretchY - body.scale.y) * Math.min(1, delta * 18);
    body.scale.x += (stretchXZ - body.scale.x) * Math.min(1, delta * 18);
    body.scale.z += (stretchXZ - body.scale.z) * Math.min(1, delta * 18);

    if (state.parried) {
      flashLife = 0.26;
    }
    if (flashLife > 0) {
      flashLife = Math.max(0, flashLife - delta);
      const t = flashLife / 0.26;
      flash.material.opacity = t * 0.5;
      flash.scale.setScalar(1 + (1 - t) * 1.6);
    } else {
      flash.material.opacity = 0;
    }

    // The eyes are the whole face: they go wide when a blade is close or the chef is on him, and
    // bulge for a moment on a gobble.
    const eyeScale = 1 + (state.panic ?? 0) * 0.3 + (state.gobble ? 0.35 : 0);
    eyes.forEach((eye) => {
      eye.position.x = Math.sign(eye.position.x) * 0.11;
      eye.scale.setScalar(eyeScale);
    });
  }

  function setVisible(visible) {
    root.visible = visible;
  }

  return {
    root,
    body,
    update,
    setVisible,
    height: 1.42,
    headPosition: new THREE.Vector3(0, 1.35, 0.4),
  };
}
