// The maize plant, built once as one merged geometry so a field of it is still one instanced draw call.
//
// The old stalk was a cone with a gold cone on top, which is the shape of an asparagus spear: the thing
// that makes corn read as corn from a running camera is the long leaves arching out and down off the
// stalk, the tassel breaking up into spikes instead of a point, and the ear riding against the stem.
// Every part carries a vertex colour, so the stalk, leaves, husk and tassel are one material.

import * as THREE from '../vendor/three.module.min.js';

export const STALK_HEIGHT = 2.45;

const GREEN_STALK = 0x7b8a35;
const GREEN_LEAF = 0x7f9435;
const GREEN_LEAF_HI = 0x99a844;
const GREEN_HUSK = 0x8c9c3c;
const EAR = 0xdccb8a;
const TASSEL = 0xc4a95c;

/** Gives every vertex of a geometry one colour, so the merged plant is a single material. */
function paint(geometry, hex) {
  const color = new THREE.Color(hex);
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/** A long corn leaf: a ribbon that rises off the stem, arches outward, and droops at the tip. */
function leaf({ angle, baseY, length, width, lift = 0.72, droop = 1.1, hex = GREEN_LEAF, rings = 3 }) {
  const out = Math.cos(angle);
  const across = -Math.sin(angle);
  const positions = [];
  const uv = [];
  const rows = [];
  for (let step = 0; step <= rings; step += 1) {
    const t = step / rings;
    // A quadratic curve from the stem: up first, then out, then down past the horizontal.
    const radial = 2 * (1 - t) * t * 0.42 * length + t * t * length;
    const y = baseY + 2 * (1 - t) * t * lift * length - t * t * droop * length * 0.34;
    const half = width * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.08)), 0.62) * 0.5;
    const px = out * radial;
    const pz = across * radial * -1;
    rows.push([
      [px + across * half, y, pz + out * half],
      [px - across * half, y, pz - out * half],
    ]);
  }
  for (let step = 0; step < rings; step += 1) {
    const [a, b] = rows[step];
    const [c, d] = rows[step + 1];
    positions.push(...a, ...b, ...c, ...b, ...d, ...c);
    uv.push(0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  // Per-face normals: a leaf that arches has to catch the low sun along its curve, and one flat
  // "up" normal for the whole blade turns the underside of the field into a black silhouette.
  geometry.computeVertexNormals();
  return paint(geometry, hex);
}

/** The tassel: a spray of thin spikes off the crown, not a single point. */
function tasselSpike({ angle, lean, length, hex = TASSEL }) {
  const out = Math.cos(angle);
  const across = -Math.sin(angle);
  const baseY = STALK_HEIGHT - 0.06;
  const tipX = out * lean;
  const tipZ = across * -lean;
  const tipY = baseY + length;
  const half = 0.028;
  const positions = [
    -across * half, baseY, out * half,
    across * half, baseY, -out * half,
    tipX - across * 0.006, tipY, tipZ + out * 0.006,
    across * half, baseY, -out * half,
    tipX + across * 0.006, tipY, tipZ - out * 0.006,
    tipX - across * 0.006, tipY, tipZ + out * 0.006,
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const normals = [];
  for (let index = 0; index < 6; index += 1) normals.push(0.15, 0.98, 0.05);
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1], 2));
  return paint(geometry, hex);
}

function concat(parts) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const colors = [];
  for (const part of parts) {
    const { position, normal, uv, color } = part.attributes;
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index));
      normals.push(normal.getX(index), normal.getY(index), normal.getZ(index));
      uvs.push(uv.getX(index), uv.getY(index));
      colors.push(color.getX(index), color.getY(index), color.getZ(index));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * One plant. `near` is what stands at arm's length beside the lane: five leaves, an ear with a husk,
 * a five-spike tassel. `far` is the belt beyond it, where a leaf and a tassel are all the eye can
 * resolve, and it exists so the back of the field costs half as many triangles.
 */
export function maizeGeometry(detail = 'near') {
  const parts = [];
  const near = detail === 'near';

  const stalk = new THREE.CylinderGeometry(0.042, 0.085, STALK_HEIGHT, 4, 1, true);
  stalk.translate(0, STALK_HEIGHT / 2, 0);
  parts.push(paint(stalk.toNonIndexed(), GREEN_STALK));

  const leaves = near
    ? [
        { angle: 0.2, baseY: 1.55, length: 1.22, width: 0.24, hex: GREEN_LEAF_HI },
        { angle: 2.1, baseY: 1.2, length: 1.16, width: 0.23, hex: GREEN_LEAF },
        { angle: 4.0, baseY: 0.95, length: 1.28, width: 0.25, hex: GREEN_LEAF },
        { angle: 5.3, baseY: 1.75, length: 1.05, width: 0.2, hex: GREEN_LEAF_HI },
      ]
    : [
        { angle: 0.6, baseY: 1.35, length: 1.2, width: 0.26 },
        { angle: 3.6, baseY: 1.05, length: 1.15, width: 0.24 },
      ];
  for (const blade of leaves) parts.push(leaf(blade));

  if (near) {
    // The ear, held out from the stem with a husk leaf over it — the silhouette no other crop has.
    const ear = new THREE.ConeGeometry(0.062, 0.36, 4, 1, true);
    ear.rotateX(Math.PI / 2);
    ear.rotateZ(-0.5);
    ear.translate(0.12, 0.92, 0.05);
    parts.push(paint(ear.toNonIndexed(), EAR));
    parts.push(
      leaf({
        angle: 1.15,
        baseY: 1.02,
        length: 0.5,
        width: 0.16,
        lift: 0.3,
        droop: 1.6,
        hex: GREEN_HUSK,
        rings: 2,
      }),
    );
  }

  const spikes = near ? 5 : 3;
  for (let index = 0; index < spikes; index += 1) {
    const angle = (index / spikes) * Math.PI * 2 + 0.4;
    parts.push(
      tasselSpike({
        angle,
        lean: 0.1 + (index % 2) * 0.07,
        length: near ? 0.3 + (index % 3) * 0.05 : 0.26,
      }),
    );
  }

  return concat(parts);
}
