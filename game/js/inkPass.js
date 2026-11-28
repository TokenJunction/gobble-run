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

  // The scene, in the values the eye sees rather than the light the renderer traced.
  vec3 tex(vec2 p) {
    return pow(max(texture2D(tDiffuse, p).rgb, 0.0), vec3(0.4545));
  }

  // Paper: a speckle of fibre at pixel scale, plus one slow mottle.
  float paperGrain(vec2 uv) {
    float speckle = hash(floor(uv * vec2(680.0, 400.0)));
    float mottle = valueNoise(uv * 34.0);
    return speckle * 0.6 + mottle * 0.4;
  }

  // A hand-drawn line wanders: shift the sampling point with a slow noise field.
  vec2 wobble(vec2 uv) {
    float n = valueNoise(uv * 9.0 + vec2(uTime * 0.06, uTime * 0.04));
    float m = valueNoise(uv * 23.0 - vec2(uTime * 0.05, uTime * 0.09));
    return (vec2(n, m) - 0.5) * uTexel * 1.3;
  }

  // An edge at a chosen radius: 1 texel is a pencil line, 2 texels is the marker outline that makes a
  // cut-paper character read as a sticker on the page.
  float edgeAt(vec2 uv, float radius) {
    vec2 t = uTexel * radius;
    float lx = luminance(tex(uv + vec2(t.x, 0.0))) - luminance(tex(uv - vec2(t.x, 0.0)));
    float ly = luminance(tex(uv + vec2(0.0, t.y))) - luminance(tex(uv - vec2(0.0, t.y)));
    return smoothstep(0.05, 0.16, sqrt(lx * lx + ly * ly));
  }

  void main() {
    vec2 uv = vUv + wobble(vUv);

    // ---- watercolour wash ----------------------------------------------------------------------
    // Four taps around the pixel: paint spreads, so the colour is soft and the detail survives only
    // where the ink says so.
    vec3 centre = tex(uv);
    vec3 wet = (centre * 2.0
      + tex(uv + vec2(2.6, 1.4) * uTexel)
      + tex(uv - vec2(1.4, 2.6) * uTexel)
      + tex(uv + vec2(-2.2, 2.0) * uTexel)) / 5.0;

    // Pigment: a touch more saturated than the render, and lifted so the sheet shows through it.
    float lw = luminance(wet);
    vec3 pig = mix(vec3(lw), wet, 1.14) * 1.06;

    // ---- the sheet -----------------------------------------------------------------------------
    vec3 paper = uPaper * (0.955 + paperGrain(vUv) * 0.07);
    float vignette = smoothstep(1.15, 0.35, length((vUv - 0.5) * vec2(1.0, 0.85)) * 1.5);
    paper *= mix(0.97, 1.0, vignette);

    // Paint on paper: most of the colour, all of the tooth.
    // Paint laid over the sheet, not multiplied into it: watercolour lightens what it covers.
    vec3 wash = mix(paper, pig, 0.82) * 1.07;

    // ---- cut paper -----------------------------------------------------------------------------
    float edgeThin = edgeAt(uv, 1.0);
    float edgeFat = edgeAt(uv, 1.9);
    float edge = max(edgeThin, edgeFat * 0.92);

    // Pigment pools where a wash meets its edge, and the cut edge itself catches a cream highlight:
    // that pair is what makes flat colour read as separate pieces laid on a page.
    wash *= 1.0 - edgeFat * 0.07;
    float rim = clamp(edgeFat - edgeThin, 0.0, 1.0);
    wash = mix(wash, paper * 1.04, rim * 0.34);

    // Flat colour: a light posterise keeps the planes as planes, the way paint in a book does.
    vec3 flatColour = floor(wash * 8.0 + 0.5) / 8.0;
    wash = mix(wash, flatColour, 0.2);

    // Shadows: lifted toward the sheet, then hatched, so the drawing keeps them as pencil does.
    float shade = 1.0 - lw;
    wash = mix(wash, paper * 0.86, smoothstep(0.45, 0.95, shade) * 0.45);

    float lines = 0.0;
    if (shade > 0.5) {
      vec2 p = vUv * vec2(1280.0, 720.0);
      float band = (p.x * 0.7071 + p.y * 0.7071);
      float spacing = mix(13.0, 8.0, smoothstep(0.5, 0.92, shade));
      float stroke = sin(band / spacing * 6.28318 + valueNoise(p * 0.015) * 5.0);
      float gaps = smoothstep(0.25, 0.6, valueNoise(vec2(band * 0.05, p.y * 0.02)));
      lines = smoothstep(0.74, 0.99, stroke) * gaps;
      lines *= smoothstep(0.5, 0.86, shade) * (1.0 - edge * 0.85);
    }
    vec3 col = mix(wash, uInkColor, lines * 0.2);

    // ---- ink -----------------------------------------------------------------------------------
    col = mix(col, uInkColor, clamp(edge * uInk, 0.0, 1.0));

    // A hair of tooth in the finished page.
    col *= 0.975 + 0.025 * hash(vUv * vec2(1024.0, 1024.0));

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
    uInk: { value: 0.92 },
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
