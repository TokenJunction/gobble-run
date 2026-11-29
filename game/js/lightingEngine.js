// Lighting: one sun with the game's only shadow map, a hemisphere fill, and two oven lights that
// ride the nearest ovens. Each act and each studio mode gets its own grade from here, so the
// palette module stays pure colour and this module owns the mood.

import * as THREE from '../vendor/three.module.min.js';
import { MODES } from './palette.js';

export function createLighting(scene) {
  // Less fill, more key: the hemisphere used to lift every shadow until the frame read as fog.
  const hemi = new THREE.HemisphereLight(0xffd6a8, 0x241609, 0.85);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffd7a1, 4.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 46;
  sun.shadow.camera.left = -11;
  sun.shadow.camera.right = 11;
  sun.shadow.camera.top = 12;
  sun.shadow.camera.bottom = -8;
  sun.shadow.bias = -0.0012;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);

  const ovens = [0, 1].map(() => {
    const light = new THREE.PointLight(0xff8a2a, 15, 17, 2);
    scene.add(light);
    return light;
  });

  const portalLight = new THREE.PointLight(0xffc46b, 0, 22, 2);
  scene.add(portalLight);

  let currentMode = 'hearth';

  /**
   * Applies an act's grade plus the studio mode. In Cyber-Noir the sun cools to cyan and the
   * hemisphere goes black, which is the whole visual difference between the two looks.
   */
  function apply(mode, act) {
    currentMode = mode;
    const palette = MODES[mode] ?? MODES.hearth;
    sun.color.setHex(palette.sun);
    hemi.color.setHex(palette.hemiSky);
    hemi.groundColor.setHex(palette.hemiGround);
    ovens.forEach((light) => light.color.setHex(palette.oven));
    portalLight.color.setHex(palette.portal);

    if (mode === 'cyber') {
      sun.intensity = 3.4;
      hemi.intensity = 0.8;
      ovens.forEach((light) => {
        light.intensity = 12;
        light.distance = 15;
      });
    } else {
      sun.intensity = 4.6;
      hemi.intensity = 0.85;
      ovens.forEach((light) => {
        light.intensity = 15;
        light.distance = 17;
      });
    }

    if (act) {
      sun.intensity *= act.name === 'The Autumn Timberline' ? 0.82 : 1;
    }
  }

  /** Keeps the shadow frustum and the oven lights around the bird as it runs. */
  function follow(position, ovensNear) {
    sun.position.set(position.x + 6, 14, position.z + 7);
    sun.target.position.set(position.x - 1, 0, position.z - 6);
    sun.target.updateMatrixWorld();

    ovens.forEach((light, index) => {
      const source = ovensNear[index];
      if (source) {
        light.position.set(source.x, 1.4, source.z);
        light.intensity = source.bright ? (currentMode === 'cyber' ? 22 : 30) : 0;
      } else {
        light.intensity = 0;
      }
    });
  }

  function setPortal(position, active) {
    portalLight.position.set(position.x, 3, position.z);
    portalLight.intensity = active ? 48 : 0;
  }

  /**
   * The quality governor owns the shadow budget: an off switch for the low tier and a map size that
   * follows the resolution down. A resized map is released so three allocates the new one.
   */
  function setShadow(enabled, size) {
    sun.castShadow = !!enabled;
    const next = size || 1024;
    if (sun.shadow.mapSize.x !== next) {
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
      sun.shadow.mapSize.set(next, next);
    }
  }

  return { sun, hemi, ovens, portalLight, apply, follow, setPortal, setShadow };
}
