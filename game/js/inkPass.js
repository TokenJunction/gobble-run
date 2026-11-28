// The notebook pass: the whole 3D frame is rendered to a target and then redrawn by hand.
//
// One full-screen shader stands between the scene and the screen and does four things at once: it finds
// the edges of the image and lays them down as ink, it washes the colour back toward paper so the field
// reads like crayon and pencil rather than plastic, it hatches the shadows with 45° strokes, and it
// prints the whole thing onto a sheet of cream paper with grain and a faint ruled print showing through.
// The line itself is wobbled by a slow noise field, so edges breathe like a hand tracing them instead of
// snapping to the pixel grid.
//
// No post-processing library: one render target, one quad, six texture taps.

import * as THREE from '../vendor/three.module.min.js';

const PAPER = new THREE.Color(0.965, 0.945, 0.878);
const INK = new THREE.Color(0.172, 0.141, 0.106);

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform float uTime;
  uniform float uInk;      // line strength
  uniform float uWash;     // how far the colour is pulled toward paper
  uniform vec3 uInkColor;
  uniform vec3 uPaper;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float luminance(vec3 c) {
    return dot(c, vec3(0.299, 0.587, 0.114));
  }

  // Paper: a speckle of fibre at pixel scale, plus one slow mottle. Value noise at a high frequency
  // moires into a screen door, which is exactly what a drawing does not look like.
  float paperGrain(vec2 uv) {
    float speckle = hash(floor(uv * vec2(680.0, 400.0)));
    float mottle = valueNoise(uv * 34.0);
    return speckle * 0.62 + mottle * 0.38;
  }

  // A hand-drawn line wanders: shift the sampling point with a slow noise field so nothing is perfectly
  // straight, then read three taps either side of it.
  vec2 wobble(vec2 uv) {
    float n = valueNoise(uv * 9.0 + vec2(uTime * 0.06, uTime * 0.04));
    float m = valueNoise(uv * 23.0 - vec2(uTime * 0.05, uTime * 0.09));
    return (vec2(n, m) - 0.5) * uTexel * 1.1;
  }

  void main() {
    vec2 uv = vUv + wobble(vUv);
    // The target holds linear light; a drawing works in what the eye sees.
    vec3 centre = pow(max(texture2D(tDiffuse, uv).rgb, 0.0), vec3(0.4545));

    // Sobel on luminance, at the texel scale of the target.
    float l = luminance(centre);
    float lx =
      luminance(pow(max(texture2D(tDiffuse, uv + vec2(uTexel.x, 0.0)).rgb, 0.0), vec3(0.4545))) -
      luminance(pow(max(texture2D(tDiffuse, uv - vec2(uTexel.x, 0.0)).rgb, 0.0), vec3(0.4545)));
    float ly =
      luminance(pow(max(texture2D(tDiffuse, uv + vec2(0.0, uTexel.y)).rgb, 0.0), vec3(0.4545))) -
      luminance(pow(max(texture2D(tDiffuse, uv - vec2(0.0, uTexel.y)).rgb, 0.0), vec3(0.4545)));
    float edge = smoothstep(0.05, 0.17, sqrt(lx * lx + ly * ly));

    // Paper, held over the whole sheet at a strength that reads as grain and not as texture.
    float grain = paperGrain(vUv);
    vec3 paper = uPaper * (0.965 + grain * 0.05);

    // Wash: the colour survives as pigment on paper. Dark areas are lifted toward the sheet so the
    // hatching has something to sit on, which is how a pencil sketch keeps its shadows.
    float shade = 1.0 - l;
    vec3 pigment = centre * paper;
    vec3 drawn = mix(centre, pigment, 0.6);
    drawn = mix(drawn, paper * 0.82, smoothstep(0.45, 0.95, shade) * 0.42);

    // Hatching: 45° strokes only where the drawing is genuinely dark, thin, and broken up along their
    // length so they read as strokes rather than as a printed screen.
    float lines = 0.0;
    if (shade > 0.5) {
      vec2 p = vUv * vec2(1280.0, 720.0);
      float band = (p.x * 0.7071 + p.y * 0.7071);
      float spacing = mix(13.0, 7.5, smoothstep(0.45, 0.9, shade));
      float stroke = sin(band / spacing * 6.28318 + valueNoise(p * 0.015) * 5.0);
      float gaps = smoothstep(0.25, 0.6, valueNoise(vec2(band * 0.05, p.y * 0.02)));
      lines = smoothstep(0.72, 0.99, stroke) * gaps;
      lines *= smoothstep(0.52, 0.85, shade) * (1.0 - edge * 0.85);
    }
    vec3 col = mix(drawn, uInkColor, lines * 0.3);

    // The ink itself, laid on last and never washed out.
    col = mix(col, uInkColor, clamp(edge * uInk, 0.0, 1.0));

    // A hair of vibration in the paper so a still frame does not look printed.
    col *= 0.97 + 0.03 * hash(vUv * vec2(1024.0, 1024.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createInkPass(renderer, { on = true } = {}) {
  let enabled = on;
  let start = performance.now();

  const target = new THREE.WebGLRenderTarget(2, 2, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
    type: THREE.UnsignedByteType,
  });
  // Held un-encoded on purpose: the pass does its own sRGB conversion in the shader, so the result does
  // not depend on how this three build treats render-target colour spaces or hardware sRGB formats.
  if ('colorSpace' in target.texture && THREE.NoColorSpace !== undefined) target.texture.colorSpace = THREE.NoColorSpace;

  const uniforms = {
    tDiffuse: { value: target.texture },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uTime: { value: 0 },
    uInk: { value: 0.88 },
    uWash: { value: 0.94 },
    uInkColor: { value: INK.clone() },
    uPaper: { value: PAPER.clone() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const size = new THREE.Vector2();

  return {
    /** Replaces `renderer.render(scene, camera)` everywhere: the drawing goes through the paper. */
    render(scene3d, cam) {
      if (!enabled) {
        renderer.setRenderTarget(null);
        renderer.render(scene3d, cam);
        return;
      }
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      uniforms.uTexel.value.set(1 / Math.max(1, size.x), 1 / Math.max(1, size.y));
      uniforms.uTime.value = (performance.now() - start) / 1000;
      renderer.setRenderTarget(target);
      renderer.render(scene3d, cam);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    },
    set on(value) {
      enabled = value;
    },
    get on() {
      return enabled;
    },
    toggle() {
      enabled = !enabled;
      start = performance.now();
      return enabled;
    },
  };
}
