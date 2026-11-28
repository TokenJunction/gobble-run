// Sky dressing: the weather and the things in it, one set per scene. The dome behind it already paints
// a gradient per act; this puts a body in that sky — a low sun over the corn, a moon and stars over the
// timberline, fireflies at the tree line — plus birds, clouds and dust, so no two scenes share a sky.
//
// Everything lives in one group that follows the camera in x and z, so the sky is always over the bird
// and nothing here ever runs out of field. It is a fixed number of objects and two Points clouds: no
// allocation in the frame path.

import * as THREE from '../vendor/three.module.min.js';

const CLOUD_COUNT = 9;
const BIRD_COUNT = 4;
const STAR_COUNT = 340;
const MOTE_COUNT = 90;
const FLY_COUNT = 60;

// What each act's sky is made of. Opacities, not booleans, so a change of act is a fade rather than a
// switch being thrown.
const LOOKS = [
  { name: 'barn', stars: 0, moon: 0, clouds: 0.12, birds: 0, motes: 0.9, flies: 0, cloud: 0x6a4530, sun: 0.55, sunColor: 0xff9a55 },
  { name: 'dusk', stars: 0.18, moon: 0.25, clouds: 0.5, birds: 1, motes: 0.6, flies: 0, cloud: 0xd08a58, sun: 1, sunColor: 0xff9330 },
  { name: 'storm', stars: 0.42, moon: 0.6, clouds: 0.9, birds: 0.35, motes: 0.3, flies: 0, cloud: 0x8d8296, sun: 0.5, sunColor: 0xd98a6a },
  { name: 'night', stars: 1, moon: 1, clouds: 0.22, birds: 0, motes: 0, flies: 1, cloud: 0x4a4a72, sun: 0.2, sunColor: 0x9fb0d8 },
];

// Each gate drains the colour out of the sky it interrupts, so a fight is never in the same light as the
// road to it.
const GATE_SKIES = [
  ['#1c0a06', '#4a1a0f', '#8f3312'],
  ['#0a0d18', '#1e2238', '#4a3b2e'],
  ['#04040c', '#12112a', '#40223e'],
];

function cloudTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  // A cloud is a handful of soft blobs, not one: one blob reads as a smudge.
  for (let index = 0; index < 7; index += 1) {
    const x = 24 + Math.random() * 80;
    const y = 46 + Math.random() * 40;
    const radius = 18 + Math.random() * 26;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, 'rgba(255,255,255,0.55)');
    gradient.addColorStop(0.6, 'rgba(255,255,255,0.22)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function softDot() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.6)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createSkyDressing(scene) {
  const group = new THREE.Group();
  group.renderOrder = -2;
  scene.add(group);

  const dot = softDot();

  // ---- stars
  const starPositions = new Float32Array(STAR_COUNT * 3);
  for (let index = 0; index < STAR_COUNT; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const height = 0.12 + Math.random() * 0.88;
    const radius = 190;
    const flat = Math.sqrt(1 - height * height);
    starPositions[index * 3] = Math.cos(angle) * flat * radius;
    starPositions[index * 3 + 1] = height * radius;
    starPositions[index * 3 + 2] = Math.sin(angle) * flat * radius;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMaterial = new THREE.PointsMaterial({
    size: 1.7,
    map: dot,
    color: 0xdfe7ff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.frustumCulled = false;
  group.add(stars);

  // ---- moon and sun: two discs on the same shell, only one of them up at a time
  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(11, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff2d2, transparent: true, opacity: 0, depthWrite: false, fog: false }),
  );
  moon.position.set(-78, 96, -150);
  group.add(moon);

  const moonGlow = new THREE.Mesh(
    new THREE.CircleGeometry(26, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffe6b0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  moonGlow.position.copy(moon.position);
  moonGlow.position.z -= 1.5;
  group.add(moonGlow);

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffb15e, transparent: true, opacity: 0, depthWrite: false, fog: false }),
  );
  sun.position.set(96, 30, -160);
  group.add(sun);

  // A low sun is mostly its haze: a disc on its own reads as a ball someone left in the sky.
  const sunGlow = new THREE.Mesh(
    new THREE.CircleGeometry(30, 24),
    new THREE.MeshBasicMaterial({
      color: 0xff9a4e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  sunGlow.position.copy(sun.position).z -= 1.5;
  group.add(sunGlow);

  // ---- clouds
  const cloudTextureAtlas = cloudTexture();
  const clouds = [];
  for (let index = 0; index < CLOUD_COUNT; index += 1) {
    const material = new THREE.MeshBasicMaterial({
      map: cloudTextureAtlas,
      color: 0xd08a58,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const cloud = new THREE.Mesh(new THREE.PlaneGeometry(90, 46), material);
    cloud.position.set(-170 + Math.random() * 340, 62 + Math.random() * 46, -60 - Math.random() * 150);
    cloud.rotation.y = (Math.random() - 0.5) * 0.4;
    group.add(cloud);
    clouds.push({ mesh: cloud, material, speed: 1.1 + Math.random() * 1.9, alpha: 0.5 + Math.random() * 0.5 });
  }

  // ---- birds: two thin wings each, flapping around a slow circle
  const birds = [];
  const wingMaterial = new THREE.MeshBasicMaterial({ color: 0x241a14, transparent: true, opacity: 1, fog: false });
  for (let index = 0; index < BIRD_COUNT; index += 1) {
    const bird = new THREE.Group();
    const wingGeometry = new THREE.BoxGeometry(1.9, 0.09, 0.42);
    const left = new THREE.Mesh(wingGeometry, wingMaterial);
    left.position.x = -0.95;
    const right = new THREE.Mesh(wingGeometry, wingMaterial);
    right.position.x = 0.95;
    bird.add(left, right);
    bird.userData = {
      left,
      right,
      radius: 55 + Math.random() * 55,
      height: 26 + Math.random() * 14,
      angle: Math.random() * Math.PI * 2,
      speed: 0.1 + Math.random() * 0.09,
      phase: Math.random() * Math.PI * 2,
    };
    bird.scale.setScalar(1.6);
    group.add(bird);
    birds.push(bird);
  }

  // ---- motes (barn dust and corn pollen)
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  for (let index = 0; index < MOTE_COUNT; index += 1) {
    motePositions[index * 3] = (Math.random() - 0.5) * 26;
    motePositions[index * 3 + 1] = 0.3 + Math.random() * 5;
    motePositions[index * 3 + 2] = 12 - Math.random() * 40;
  }
  const moteGeometry = new THREE.BufferGeometry();
  moteGeometry.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMaterial = new THREE.PointsMaterial({
    size: 0.12,
    map: dot,
    color: 0xffd9a6,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const motes = new THREE.Points(moteGeometry, moteMaterial);
  motes.frustumCulled = false;
  group.add(motes);

  // ---- fireflies over the timberline
  const flyPositions = new Float32Array(FLY_COUNT * 3);
  const flyPhase = new Float32Array(FLY_COUNT);
  for (let index = 0; index < FLY_COUNT; index += 1) {
    flyPositions[index * 3] = (Math.random() - 0.5) * 30;
    flyPositions[index * 3 + 1] = 0.6 + Math.random() * 3.4;
    flyPositions[index * 3 + 2] = -Math.random() * 46;
    flyPhase[index] = Math.random() * Math.PI * 2;
  }
  const flyGeometry = new THREE.BufferGeometry();
  flyGeometry.setAttribute('position', new THREE.BufferAttribute(flyPositions, 3));
  const flyMaterial = new THREE.PointsMaterial({
    size: 0.34,
    map: dot,
    color: 0xffcf74,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const flies = new THREE.Points(flyGeometry, flyMaterial);
  flies.frustumCulled = false;
  group.add(flies);

  let act = 0;
  let look = LOOKS[0];
  let clock = 0;
  // 0 = the act's own light, 1 = the gate's drained sky.
  let gate = null;

  /** Fade targets are set here and approached in update, so nothing pops on an act change. */
  function setAct(index) {
    act = Math.max(0, Math.min(LOOKS.length - 1, index));
    look = LOOKS[act];
    gate = null;
    cloudTint(look.cloud);
  }

  function cloudTint(hex) {
    for (const cloud of clouds) cloud.material.color.setHex(hex);
  }

  /** Called when a gate starts, and again with null when its reward is taken. */
  function setGate(index) {
    gate = index;
    if (index === null || index === undefined) {
      cloudTint(look.cloud);
      return;
    }
    cloudTint(0x6a4a5a);
  }

  function update(dt, camera) {
    clock += dt;
    if (!camera) return;
    group.position.set(camera.position.x, 0, camera.position.z);

    const gateBoost = gate === null ? 0 : 1;
    const starTarget = Math.min(1, look.stars + gateBoost * 0.35);
    starMaterial.opacity += (starTarget * (0.72 + Math.sin(clock * 1.7) * 0.14) - starMaterial.opacity) * Math.min(1, dt * 2);
    moon.material.opacity += (look.moon - moon.material.opacity) * Math.min(1, dt * 2);
    moonGlow.material.opacity += (look.moon * 0.16 - moonGlow.material.opacity) * Math.min(1, dt * 2);
    const sunTarget = (look.sun ?? 0) * (1 - look.moon * 0.7);
    sun.material.opacity += (sunTarget - sun.material.opacity) * Math.min(1, dt * 2);
    sunGlow.material.opacity += (sunTarget * 0.16 - sunGlow.material.opacity) * Math.min(1, dt * 2);
    sun.material.color.setHex(look.sunColor ?? 0xffb15e);
    sunGlow.material.color.setHex(look.sunColor ?? 0xffb15e);

    for (const cloud of clouds) {
      cloud.mesh.position.x += cloud.speed * dt * (gate === null ? 1 : 2.4);
      if (cloud.mesh.position.x > 200) cloud.mesh.position.x = -200;
      const target = look.clouds * cloud.alpha;
      cloud.material.opacity += (target - cloud.material.opacity) * Math.min(1, dt * 1.6);
      cloud.mesh.visible = cloud.material.opacity > 0.01;
    }

    for (const bird of birds) {
      const data = bird.userData;
      data.angle += data.speed * dt;
      bird.position.set(Math.cos(data.angle) * data.radius, data.height + Math.sin(data.angle * 2) * 3, Math.sin(data.angle) * data.radius);
      bird.rotation.y = -data.angle;
      const flap = Math.sin(clock * 8 + data.phase) * 0.5;
      data.left.rotation.z = flap;
      data.right.rotation.z = -flap;
      bird.visible = look.birds > 0.05;
    }
    wingMaterial.opacity += (look.birds - wingMaterial.opacity) * Math.min(1, dt * 2);

    moteMaterial.opacity += (look.motes * 0.5 - moteMaterial.opacity) * Math.min(1, dt * 2);
    moteMaterial.size = look.name === 'barn' ? 0.2 : 0.15;
    if (moteMaterial.opacity > 0.01) {
      const positions = moteGeometry.attributes.position.array;
      for (let index = 0; index < MOTE_COUNT; index += 1) {
        positions[index * 3 + 1] += Math.sin(clock * 0.9 + index) * 0.0035;
        positions[index * 3] += Math.cos(clock * 0.7 + index * 1.7) * 0.004;
      }
      moteGeometry.attributes.position.needsUpdate = true;
    }

    flyMaterial.opacity += (look.flies * 0.9 - flyMaterial.opacity) * Math.min(1, dt * 2);
    if (flyMaterial.opacity > 0.01) {
      const positions = flyGeometry.attributes.position.array;
      for (let index = 0; index < FLY_COUNT; index += 1) {
        const phase = flyPhase[index];
        positions[index * 3] += Math.sin(clock * 0.8 + phase) * 0.006;
        positions[index * 3 + 1] += Math.cos(clock * 1.3 + phase) * 0.004;
        positions[index * 3 + 2] += Math.sin(clock * 0.5 + phase * 1.4) * 0.005;
        // The cloud follows the camera, so a fly that wanders off the back is wrapped to the front.
        if (positions[index * 3 + 2] > 8) positions[index * 3 + 2] = -46;
      }
      flyGeometry.attributes.position.needsUpdate = true;
    }

    stars.rotation.y = clock * 0.008;
  }

  function reset() {
    setAct(0);
    group.position.set(0, 0, 0);
  }

  /** The gradient a gate drains the sky to. The dome is painted by main; this is only the palette. */
  function gateSky(index) {
    return GATE_SKIES[index] ?? null;
  }

  return { setAct, setGate, update, reset, gateSky, group };
}
