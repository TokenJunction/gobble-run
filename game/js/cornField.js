// The corn the field runs through: tall standing rows packed right up to the edge of the lane, and
// clumps standing in the lane itself that Silas can break out of. Everything is instanced — two draw
// calls for the whole run — and the movement is a vertex-shader sway phased by world position, so a
// wall of corn costs nothing per frame on the CPU.

import * as THREE from '../vendor/three.module.min.js';
import { FIELD, CORN } from './storyMap.js';

const STALK_HEIGHT = 3.1;

// Belts from the lane edge outward. The nearest are the densest and the tallest: the ones you run
// past at arm's length, that brush the camera and hide the chef.
const BELTS = [
  { x: 7.9, rows: 2, spacing: 0.8, scale: 1.06 },
  { x: 8.9, rows: 2, spacing: 0.85, scale: 1.03 },
  { x: 10.1, rows: 2, spacing: 0.95, scale: 1.0 },
  { x: 11.6, rows: 2, spacing: 1.05, scale: 0.98 },
  { x: 13.4, rows: 2, spacing: 1.18, scale: 0.95 },
  { x: 15.8, rows: 2, spacing: 1.35, scale: 0.92 },
  { x: 18.6, rows: 2, spacing: 1.55, scale: 0.9 },
];

// Clumps inside the lane: the cover the ambush uses. Deterministic, so the run can ask for the clump
// nearest a distance and get the same answer the geometry was built from.
const CLUMP_STEP = 38;
const CLUMP_FIRST = 26;
const CLUMPS = [];
for (let index = 0; index * CLUMP_STEP + CLUMP_FIRST < FIELD.length + 60; index += 1) {
  const side = index % 2 === 0 ? 1 : -1;
  CLUMPS.push({
    z: -(CLUMP_FIRST + index * CLUMP_STEP),
    side,
    x: side * (5.2 + (index % 3) * 0.75),
  });
}

/** The corn clump the chef can come out of, nearest ahead of a distance, on the given side. */
export function clumpNear(distance, side = 1) {
  const ahead = CLUMPS.filter((clump) => -clump.z > distance - 26 && -clump.z < distance + 14);
  const preferred = ahead.filter((clump) => clump.side === side);
  return preferred[0] ?? ahead[0] ?? CLUMPS[0];
}

function stalkGeometry() {
  const shape = new THREE.ConeGeometry(0.23, STALK_HEIGHT, 5, 1, true);
  shape.translate(0, STALK_HEIGHT / 2, 0);
  return shape;
}

function tasselGeometry() {
  // A thin tip rather than a second, fatter cone: the tassel should read as the top of the stalk.
  const shape = new THREE.ConeGeometry(0.07, 0.34, 5);
  shape.translate(0, STALK_HEIGHT + 0.12, 0);
  return shape;
}

export function createCornField(scene) {
  const stalks = [];

  for (const belt of BELTS) {
    const count = Math.floor((FIELD.length + 120) / belt.spacing);
    for (let index = 0; index < count; index += 1) {
      const z = -index * belt.spacing;
      for (let row = 0; row < belt.rows; row += 1) {
        const side = row % 2 === 0 ? 1 : -1;
        const jitter = Math.sin(index * 12.9898 + row * 78.233) * 0.28;
        const offset = (row >> 1) * 0.6 * (row % 2 === 0 ? 1 : -1);
        stalks.push({
          x: belt.x * side + jitter,
          z: z + offset + ((index + row) % 3) * 0.12,
          scale: belt.scale * (0.9 + ((index * 37) % 11) / 44),
        });
      }
    }
  }

  // The lane clumps, packed in a ring so they read as a stand of corn rather than floating sticks.
  for (const clump of CLUMPS) {
    const ring = 7 + (Math.abs(Math.round(clump.z)) % 3);
    for (let index = 0; index < ring; index += 1) {
      const angle = (index / ring) * Math.PI * 2;
      const radius = 0.55 + (index % 3) * 0.34;
      stalks.push({
        x: clump.x + Math.cos(angle) * radius,
        z: clump.z + Math.sin(angle) * radius * 0.8,
        scale: 1.02 * (0.94 + ((index * 29) % 9) / 40),
      });
    }
    stalks.push({ x: clump.x, z: clump.z, scale: 1.08 });
  }

  const stalk = new THREE.InstancedMesh(
    stalkGeometry(),
    new THREE.MeshStandardMaterial({ color: 0x667a26, roughness: 0.92, side: THREE.DoubleSide }),
    stalks.length,
  );
  const tassel = new THREE.InstancedMesh(
    tasselGeometry(),
    new THREE.MeshStandardMaterial({ color: 0xc9a54a, roughness: 0.85 }),
    stalks.length,
  );

  const dummy = new THREE.Object3D();
  stalks.forEach((item, index) => {
    dummy.position.set(item.x, 0, item.z);
    dummy.rotation.y = ((index * 53) % 360) * (Math.PI / 180);
    dummy.scale.set(item.scale, item.scale * (0.94 + ((index * 17) % 9) / 34), item.scale);
    dummy.updateMatrix();
    stalk.setMatrixAt(index, dummy.matrix);
    tassel.setMatrixAt(index, dummy.matrix);
  });
  stalk.instanceMatrix.needsUpdate = true;
  tassel.instanceMatrix.needsUpdate = true;

  // The sway: each stalk leans with the wind, phased by where it stands, so the rows ripple across
  // the field instead of breathing in unison.
  const uniforms = { uTime: { value: 0 }, uSway: { value: CORN.sway } };
  const sway = (material) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uSway = uniforms.uSway;
      shader.vertexShader = `uniform float uTime;\nuniform float uSway;\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float swayPhase = instanceMatrix[3].z * 0.19 + instanceMatrix[3].x * 0.11;
        #else
          float swayPhase = 0.0;
        #endif
        float swayLift = clamp(position.y / ${STALK_HEIGHT.toFixed(2)}, 0.0, 1.0);
        transformed.x += sin(uTime * 1.25 + swayPhase) * uSway * swayLift * swayLift
                       + sin(uTime * 2.7 + swayPhase * 1.7) * uSway * 0.28 * swayLift;`,
      );
    };
    material.needsUpdate = true;
  };
  sway(stalk.material);
  sway(tassel.material);

  const group = new THREE.Group();
  group.add(stalk, tassel);
  group.visible = false;
  scene.add(group);

  // The act decides whether there is corn at all; the distance only decides whether it is worth drawing
  // before the barn has been left. Both have to agree, or the timberline sprouts a field of it.
  let enabled = false;

  return {
    group,
    count: stalks.length,
    update(time, distance) {
      uniforms.uTime.value = time;
      group.visible = enabled && distance > 20;
    },
    setVisible(on) {
      enabled = on;
      group.visible = on;
    },
  };
}
