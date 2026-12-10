/*
 * The talking face in the "Talk with me" modal, built like the Eleven v4
 * hero's particle face (Three.js, inspected: `particleGrid` and its flowmap):
 *
 * - A grid of 200 x 112 points reads a packed video: depth on the top half,
 *   a normal map on the bottom half (made offline from a talking-head clip:
 *   depth with Depth Anything V2, normals from the depth plus the clip's fine
 *   detail, scripts/talk-face/). Depth pushes each point back; points far
 *   back fade out, so only the head shows.
 * - Each point takes its colour from a soft streaked colour map, lit by the
 *   normal map (ambient, diffuse, specular); the light follows the mouse.
 * - At rest the points are faint. A mouse trail (a flowmap that fades and
 *   spreads every frame) and rings set off by the voice lift them to full
 *   opacity, which is where the colour shows.
 * - A scan line runs through depth, the edges are feathered, and coming in
 *   the head flies forward from the back while it fades in.
 *
 * Our own shaders, with Eleven's settings; the colour map is ours, in the
 * site's palette (Eleven's is coral and green).
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  VideoTexture,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";

type RGB = [number, number, number];

// Eleven's grid, camera and point settings
const COLS = 200;
const ROWS = 112;
const STEP = 0.04;
const DEPTH_NEAR = -0.5;
const DEPTH_FAR = -4.2;
const FADE_NEAR = -1.7;
const FADE_FAR = -3.5;
const POINT_SIZE = 5; // px at 1080px tall
const SIZE_LUMA_MIN = 0.25;
const ALPHA_REST = 0.1; // opacity at rest; the trail and rings lift it to 1
const LIGHT = { x: 0, y: -1, z: 0.45, ambient: 0.35, diffuse: 2.5, spec: 0.5, power: 80 };
const LIGHT_MOUSE = { x: 4, y: 0.75 };
const SCAN = { freq: 10, intensity: 0.3, speed: 4 };
// The face sits a little above centre, clear of the question bar (share of the screen height)
const FACE_LIFT = 0.1;
// Under the mouse trail (ours, not Eleven's): stronger relief so the features
// read, and deeper colour
const HOVER = { ambient: 0.2, diffuse: 3.5, spec: 1, colour: 1.3 };
// Voice rings
const RINGS = 8;
const RING_GAIN = 0.08;
const RING_COOLDOWN = 0.1; // s
const RING_DURATION = 1.5; // s
// Once the voice has stopped the rings go on, fewer and fainter
const RING_IDLE_EVERY = 0.7; // s
const RING_IDLE_STRENGTH = 0.4; // of a voice ring's lift; eased over ~1s
// Mouse trail
const FLOW_SIZE = 256;
const FLOW_FALLOFF = 0.15;
const FLOW_ALPHA = 0.65;
const FLOW_DISSIPATION = 0.98;
const FLOW_SPREAD = 0.005; // the trail grows from the centre as it fades
const FLOW_SPREAD_SPEED = 0.007;
// Coming in / going out (Eleven: z -5 -> 0, feather 0.5 -> 0.2, alpha 0 -> 1)
const Z_HIDDEN = -5;
const FEATHER_HIDDEN = 0.5;
const FEATHER_SHOWN = 0.2;

const vertexShader = /* glsl */ `
uniform sampler2D uVideo;
uniform sampler2D uColors;
uniform sampler2D uFlow;
uniform float uPointSize;
uniform float uTime;
uniform float uAspect;
uniform vec3 uLightDir;
uniform vec3 uRings[${RINGS}]; // screen uv, age (>= 1 means off)
uniform float uRingStrength;
attribute vec2 aUv;
varying vec2 vUv;
varying vec3 vColor;
varying float vZ;
varying float vBoost;

// 3D simplex noise (Ashima Arts, MIT)
vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + 2.0 * C.xxx;
  vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  vec3 ns = 0.142857142857 * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

void main() {
  vUv = aUv;
  // Packed video: depth on the top half (1 = near), normal map on the bottom
  float depth = texture2D(uVideo, vec2(aUv.x, aUv.y * 0.5 + 0.5)).r;
  vec3 n = normalize(texture2D(uVideo, vec2(aUv.x, aUv.y * 0.5)).rgb * 2.0 - 1.0);

  vec3 pos = position;
  float jitter = snoise(vec3(aUv * 30.0, uTime * 0.5)) * 0.5
    + snoise(vec3(aUv * 60.0, uTime * 0.8)) * 0.25
    + snoise(vec3(aUv * 120.0, uTime * 1.2)) * 0.125;
  pos.x += jitter * 0.1;
  pos.z = mix(${DEPTH_FAR.toFixed(2)}, ${DEPTH_NEAR.toFixed(2)}, depth);
  vZ = pos.z;

  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  gl_Position.y += ${(FACE_LIFT * 2).toFixed(3)} * gl_Position.w;
  vec2 screen = gl_Position.xy / gl_Position.w * 0.5 + 0.5;

  // Rings: a band sweeping out from each, brightest at its front
  float ring = 0.0;
  for (int i = 0; i < ${RINGS}; i++) {
    vec3 r = uRings[i];
    if (r.z >= 1.0) continue;
    vec2 p = screen - r.xy;
    p.x *= uAspect;
    float band = 1.0 - smoothstep(0.0, 0.175, abs(length(p) - r.z * 0.75));
    ring = max(ring, band * (1.0 - r.z));
  }
  float hover = clamp(texture2D(uFlow, screen).b, 0.0, 1.0);
  vBoost = clamp(max(hover, ring * 2.0 * uRingStrength), 0.0, 1.0);

  vec3 L = normalize(uLightDir);
  float diffuse = max(dot(n, L), 0.0);
  float spec = pow(max(dot(n, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), ${LIGHT.power.toFixed(1)});
  vec3 base = texture2D(uColors, aUv).rgb;
  // deeper colour: push it away from its own grey
  base = clamp(mix(vec3(dot(base, vec3(0.299, 0.587, 0.114))), base, mix(1.0, ${HOVER.colour.toFixed(2)}, hover)), 0.0, 1.0);
  vColor = base * (mix(${LIGHT.ambient.toFixed(2)}, ${HOVER.ambient.toFixed(2)}, hover)
      + diffuse * mix(${LIGHT.diffuse.toFixed(2)}, ${HOVER.diffuse.toFixed(2)}, hover))
    + spec * mix(${LIGHT.spec.toFixed(2)}, ${HOVER.spec.toFixed(2)}, hover);

  // dark points are smaller: deeper shadows, more contrast
  float luma = dot(vColor, vec3(0.299, 0.587, 0.114));
  gl_PointSize = uPointSize * mix(${SIZE_LUMA_MIN.toFixed(2)}, 1.0, smoothstep(0.0, 0.6, luma));
}`;

const fragmentShader = /* glsl */ `
uniform float uTime;
uniform float uAlpha;
uniform float uFeather;
varying vec2 vUv;
varying vec3 vColor;
varying float vZ;
varying float vBoost;

void main() {
  vec2 pc = gl_PointCoord * 2.0 - 1.0;
  float circle = 1.0 - smoothstep(0.9, 1.0, length(pc));
  if (circle < 0.05) discard;

  float alpha = smoothstep(0.0, uFeather, vUv.x) * smoothstep(0.0, uFeather, 1.0 - vUv.x)
    * smoothstep(0.0, uFeather, vUv.y) * smoothstep(0.0, uFeather, 1.0 - vUv.y);
  float scan = sin(vZ * ${SCAN.freq.toFixed(1)} + uTime * ${SCAN.speed.toFixed(1)}) * 0.5 + 0.5;
  alpha *= mix(1.0, scan, ${SCAN.intensity.toFixed(2)});
  alpha *= smoothstep(${FADE_FAR.toFixed(2)}, ${FADE_NEAR.toFixed(2)}, vZ) * circle;
  alpha *= uAlpha * mix(${ALPHA_REST.toFixed(2)}, 1.0, vBoost);
  gl_FragColor = vec4(vColor * alpha, alpha);
}`;

// Mouse trail: last frame faded and spread from the centre, plus a stamp of
// the pointer's speed at the pointer
const flowShader = /* glsl */ `
uniform sampler2D uMap;
uniform vec2 uMouse;
uniform vec2 uVelocity;
uniform float uAspect;
varying vec2 vUv;
void main() {
  float speed = length(uVelocity);
  float spread = 1.0 + ${FLOW_SPREAD.toFixed(3)} + ${FLOW_SPREAD_SPEED.toFixed(3)} * speed * 0.5;
  float trail = texture2D(uMap, (vUv - 0.5) / spread + 0.5).b * ${FLOW_DISSIPATION.toFixed(3)};
  vec2 cursor = vUv - uMouse;
  cursor.x *= uAspect;
  float size = ${FLOW_FALLOFF.toFixed(3)} * (0.5 + speed * 0.5);
  float stamp = 1.0 - pow(1.0 - min(1.0, speed), 3.0);
  trail += stamp * smoothstep(size, 0.0, length(cursor)) * ${FLOW_ALPHA.toFixed(2)};
  gl_FragColor = vec4(0.0, 0.0, trail, 1.0);
}`;

const quadVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export type Face = {
  /** Draw the face over the background, into a target or onto the canvas. */
  render: (target: WebGLRenderTarget | null) => void;
  /** Fly in (true) or out (false), as Eleven's head does with its scene. */
  show: (on: boolean) => void;
  destroy: () => void;
};

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function createFace(
  renderer: WebGLRenderer,
  video: HTMLVideoElement,
  colorsUrl: string,
  level: () => number,
  bg: RGB,
): Face {
  const positions = new Float32Array(COLS * ROWS * 3);
  const uvs = new Float32Array(COLS * ROWS * 2);
  for (let row = 0, i = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++, i++) {
      positions[i * 3] = (col - (COLS - 1) / 2) * STEP;
      positions[i * 3 + 1] = (row - (ROWS - 1) / 2) * STEP;
      uvs[i * 2] = col / (COLS - 1);
      uvs[i * 2 + 1] = row / (ROWS - 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("aUv", new BufferAttribute(uvs, 2));

  const videoTexture = new VideoTexture(video);
  videoTexture.minFilter = LinearFilter;
  videoTexture.magFilter = LinearFilter;
  const colors = new TextureLoader().load(colorsUrl);
  colors.colorSpace = NoColorSpace; // the renderer passes colours through untouched

  // Mouse trail, ping-ponged between two small targets
  const flowTarget = () =>
    new WebGLRenderTarget(FLOW_SIZE, FLOW_SIZE, { type: HalfFloatType, depthBuffer: false });
  let flowRead = flowTarget();
  let flowWrite = flowTarget();
  const mouse = new Vector2(-1, -1); // uv, y up
  const velocity = new Vector2();
  const step = new Vector2();
  const lastPx = new Vector2();
  const nowPx = new Vector2();
  const lightMouse = new Vector2(); // eased, -1..1 from the centre
  let hasPointer = false;
  const flowMaterial = new ShaderMaterial({
    vertexShader: quadVertex,
    fragmentShader: flowShader,
    uniforms: {
      uMap: { value: flowRead.texture },
      uMouse: { value: mouse },
      uVelocity: { value: velocity },
      uAspect: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const flowScene = new Scene();
  flowScene.add(new Mesh(new PlaneGeometry(2, 2), flowMaterial));
  const flowCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const onPointer = (e: PointerEvent) => {
    nowPx.set(e.clientX, e.clientY);
    if (!hasPointer) lastPx.copy(nowPx);
    hasPointer = true;
  };
  addEventListener("pointermove", onPointer, { passive: true });

  const rings = Array.from({ length: RINGS }, () => new Vector3(0, 0, 1));
  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      uVideo: { value: videoTexture },
      uColors: { value: colors },
      uFlow: { value: flowRead.texture },
      uPointSize: { value: POINT_SIZE },
      uTime: { value: 0 },
      uAspect: { value: 1 },
      uAlpha: { value: 0 },
      uFeather: { value: FEATHER_HIDDEN },
      uLightDir: { value: new Vector3(LIGHT.x, LIGHT.y, LIGHT.z) },
      uRings: { value: rings },
      uRingStrength: { value: 1 },
    },
    transparent: true,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.position.z = Z_HIDDEN;

  const scene = new Scene();
  scene.background = new Color(...bg);
  scene.add(points);
  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  camera.position.set(0, 0, 5);

  let last = performance.now();
  let time = 0;
  let lastRing = -Infinity;
  let cursor = 0;
  let shown = false;
  let since = -Infinity;

  return {
    show(on) {
      shown = on;
      since = time;
      lastPx.copy(nowPx); // the pointer may have moved while nothing was drawn
    },

    render(target) {
      const now = performance.now();
      const dtMs = Math.max(14, now - last);
      const dt = Math.min(dtMs / 1000, 0.1);
      last = now;
      time += dt;

      // The canvas always covers the viewport
      const aspect = innerWidth / innerHeight;
      if (camera.aspect !== aspect) {
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
      }

      // In or out: Eleven's tweens (power3 out coming in, power3 in going out)
      const ease = (duration: number, delay: number) => {
        const t = clamp01((time - since - delay) / duration);
        return shown ? 1 - (1 - t) ** 3 : 1 - t ** 3;
      };
      points.position.z = mix(Z_HIDDEN, 0, ease(1, 0));
      const u = material.uniforms;
      u.uAlpha.value = ease(0.8, 0.1);
      u.uFeather.value = mix(FEATHER_HIDDEN, FEATHER_SHOWN, ease(0.8, 0.2));

      // Pointer speed (px/ms) and the light that follows it, both eased
      step.subVectors(lastPx, nowPx).divideScalar(dtMs);
      velocity.lerp(step, 0.1);
      lastPx.copy(nowPx);
      if (hasPointer) {
        mouse.set(nowPx.x / innerWidth, 1 - nowPx.y / innerHeight);
        step.set(mouse.x * 2 - 1, mouse.y * 2 - 1);
        lightMouse.lerp(step, 0.075);
      }
      u.uLightDir.value.set(
        LIGHT.x + lightMouse.x * LIGHT_MOUSE.x,
        LIGHT.y + lightMouse.y * LIGHT_MOUSE.y,
        LIGHT.z,
      );

      flowMaterial.uniforms.uAspect.value = aspect;
      flowMaterial.uniforms.uMap.value = flowRead.texture;
      renderer.setRenderTarget(flowWrite);
      renderer.render(flowScene, flowCamera);
      [flowRead, flowWrite] = [flowWrite, flowRead];
      u.uFlow.value = flowRead.texture;

      // A ring from a random spot whenever the voice is loud enough, and at a
      // steady pace when it is not playing, so the colour keeps moving
      const due = video.paused
        ? time - lastRing > RING_IDLE_EVERY
        : time - lastRing > RING_COOLDOWN && level() > RING_GAIN;
      if (due) {
        rings[cursor].set(Math.random(), Math.random(), 0);
        cursor = (cursor + 1) % RINGS;
        lastRing = time;
      }
      u.uRingStrength.value = mix(
        u.uRingStrength.value,
        video.paused ? RING_IDLE_STRENGTH : 1,
        Math.min(1, dt * 2),
      );
      for (const ring of rings) ring.z = Math.min(1, ring.z + dt / RING_DURATION);

      u.uTime.value = time;
      u.uAspect.value = aspect;
      u.uPointSize.value = POINT_SIZE * (innerHeight / 1080) * renderer.getPixelRatio();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    },

    destroy() {
      removeEventListener("pointermove", onPointer);
      geometry.dispose();
      material.dispose();
      flowMaterial.dispose();
      videoTexture.dispose();
      colors.dispose();
      flowRead.dispose();
      flowWrite.dispose();
    },
  };
}
