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

const PAPER = new THREE.Color(0.955, 0.93, 0.855);
const INK = new THREE.Color(0.105, 0.085, 0.068);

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
  uniform vec3 uWarm;      // the light side of the page
  uniform vec3 uCool;      // the shadow side: a tinted shadow, never black
  uniform float uGrade;    // how much of the act's palette is in the frame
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
    return (vec2(n, m) - 0.5) * uTexel * 0.7;
  }

  // An edge at a chosen radius: 1 texel is a pencil line, 2 texels is the marker outline that makes a
  // cut-paper character read as a sticker on the page.
  float edgeAt(vec2 uv, float radius) {
    vec2 t = uTexel * radius;
    float lx = luminance(tex(uv + vec2(t.x, 0.0))) - luminance(tex(uv - vec2(t.x, 0.0)));
    float ly = luminance(tex(uv + vec2(0.0, t.y))) - luminance(tex(uv - vec2(0.0, t.y)));
    return smoothstep(0.09, 0.22, sqrt(lx * lx + ly * ly));
  }

  void main() {
    vec2 uv = vUv + wobble(vUv);

    // ---- watercolour wash ----------------------------------------------------------------------
    vec3 centre = tex(uv);
    vec3 wet = (centre * 2.0
      + tex(uv + vec2(2.6, 1.4) * uTexel)
      + tex(uv - vec2(1.4, 2.6) * uTexel)
      + tex(uv + vec2(-2.2, 2.0) * uTexel)) / 5.0;

    // Pigment: saturation pushed so a wash still has body, with a shoulder so the sky cannot blow
    // out to bare paper. This is the difference between a painting and a bleached photograph.
    float lw = luminance(wet);
    vec3 pig = mix(vec3(lw), wet, 1.12);
    pig = pig / (pig + 0.3) * 1.24;

    // ---- the sheet -----------------------------------------------------------------------------
    vec3 paper = uPaper * (0.955 + paperGrain(vUv) * 0.07);
    float vignette = smoothstep(1.15, 0.35, length((vUv - 0.5) * vec2(1.0, 0.85)) * 1.5);
    paper *= mix(0.9, 1.0, vignette);

    // Paint laid over the sheet, nearly opaque: colour first, paper as the tooth showing through.
    vec3 wash = mix(paper, pig, 0.96);

    // ---- cut paper -----------------------------------------------------------------------------
    float edgeThin = edgeAt(uv, 1.0);
    float edgeFat = edgeAt(uv, 1.55);
    float edge = max(edgeThin * 0.82, edgeFat * 0.55);

    // Pigment pools at a cut edge and the lit side catches cream: that pair is the paper look.
    wash *= 1.0 - edgeFat * 0.16;
    float rim = clamp(edgeFat - edgeThin, 0.0, 1.0);
    wash = mix(wash, paper * 1.06, rim * 0.18);

    // A light posterise keeps planes as planes without banding the field.
    vec3 flatColour = floor(wash * 10.0 + 0.5) / 10.0;
    wash = mix(wash, flatColour, 0.12);

    // ---- depth ---------------------------------------------------------------------------------
    // Shadows go down, not up, and cool as they go: this is where the picture gets its depth. The old
    // pass lifted everything toward the sheet, which is why the frame sat flat and pale.
    float shade = 1.0 - lw;
    float deep = smoothstep(0.34, 0.95, shade);
    wash = mix(wash, wash * vec3(0.74, 0.77, 0.86), deep * 0.5);

    // A short contrast curve: more black, more colour, still inside the page.
    wash = clamp((wash - 0.5) * 1.06 + 0.5, 0.0, 1.0);

    // ---- split tone ----------------------------------------------------------------------------
    // Paper Mario's colour is not one light: the lit side of a shape drifts warm and the shadow side
    // drifts to a coloured shade rather than to black. Two tints, one per side of the mid point, keep
    // the frame on palette as the acts change and stop any shadow reading as a hole in the page.
    float grade = clamp(uGrade, 0.0, 1.0);
    float tone = smoothstep(0.15, 0.85, luminance(wash));
    wash = mix(wash * uCool, wash * uWarm, tone);
    wash = mix(clamp((wash - 0.5) * 1.06 + 0.5, 0.0, 1.0), wash, grade);

    // Hatching only in the deep shadow, and coarser: fine even strokes over the whole frame were the
    // part that made the picture busy to look at.
    float lines = 0.0;
    if (shade > 0.62) {
      vec2 p = vUv * vec2(1280.0, 720.0);
      float band = (p.x * 0.7071 + p.y * 0.7071);
      float spacing = mix(18.0, 12.0, smoothstep(0.62, 0.95, shade));
      float stroke = sin(band / spacing * 6.28318 + valueNoise(p * 0.015) * 5.0);
      float gaps = smoothstep(0.25, 0.6, valueNoise(vec2(band * 0.05, p.y * 0.02)));
      lines = smoothstep(0.74, 0.99, stroke) * gaps;
      lines *= smoothstep(0.62, 0.96, shade) * (1.0 - edge * 0.9);
    }
    vec3 col = mix(wash, uInkColor, lines * 0.13);

    // ---- ink -----------------------------------------------------------------------------------
    col = mix(col, uInkColor, clamp(edge * uInk, 0.0, 1.0));

    // A hair of tooth in the finished page.
    col *= 0.985 + 0.015 * hash(vUv * vec2(1024.0, 1024.0));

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
    uInk: { value: 0.8 },
    uWash: { value: 0.94 },
    uInkColor: { value: INK.clone() },
    uPaper: { value: PAPER.clone() },
    uWarm: { value: new THREE.Color(1.03, 1.0, 0.94) },
    uCool: { value: new THREE.Color(0.9, 0.93, 1.06) },
    uGrade: { value: 0.8 },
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
    /** The act's palette: the warm side of the light and the colour its shadows fall into. */
    setGrade(warm, cool, strength = 0.8) {
      uniforms.uWarm.value.setRGB(warm[0], warm[1], warm[2]);
      uniforms.uCool.value.setRGB(cool[0], cool[1], cool[2]);
      uniforms.uGrade.value = strength;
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
