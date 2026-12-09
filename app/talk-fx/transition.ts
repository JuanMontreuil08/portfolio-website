/*
 * Scene change for the "Talk with me" modal, built like the Eleven v4 hero on
 * elevenlabs.io, which does it in Three.js (r183) with render targets:
 *
 * 1. Two full-screen pictures: the scene we leave and the scene we go to
 *    (the page is a snapshot drawn over the green; the modal scene is, for
 *    now, the plain green the face will later be drawn on).
 * 2. A circle opens from the middle of the screen. Inside it is the new
 *    scene, seen through a fisheye that bends it around the rim; outside it
 *    the old scene zooms in a little.
 * 3. Ripples travel out from a shape: for now a small circle in the middle
 *    of the screen, later the face (a height field of gaussian bands around a rounded-box SDF), and
 *    the frame is refracted along the field's gradient.
 * 4. Fine grain over the new scene.
 *
 * Unlike Eleven's, our scenes end as DOM (the page, the modal), so the last
 * frame is the new scene untouched: no zoom, lens, ripple or grain left.
 *
 * Our own shaders.
 */
import {
  Color,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Texture,
  Vector2,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";

const vertexShader = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// The page snapshot placed where it is on screen, over the background
const pageFrag = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uImage;
uniform vec4 uRect; // x, y, w, h in screen px, y down
uniform vec2 uRes;
uniform vec3 uBg;
void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  vec2 uv = (px - uRect.xy) / uRect.zw;
  vec3 color = uBg;
  if (all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0))))
    color = texture2D(uImage, vec2(uv.x, 1.0 - uv.y)).rgb;
  gl_FragColor = vec4(color, 1.0);
}`;

// Ripple height field around the pressed control's rounded rect
const rippleFrag = /* glsl */ `
varying vec2 vUv;
uniform vec2 uRes;
uniform vec4 uBox;     // centre xy, half size zw (px, y up)
uniform float uAge;    // 0 -> 1 over the ripple's life
uniform float uTravel; // px covered over a life
uniform float uBand;   // half-width of the band (px)

float roundedBox(vec2 p, vec2 size, float r) {
  vec2 q = abs(p) - size + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

void main() {
  if (uAge >= 1.0) { gl_FragColor = vec4(0.0); return; }
  vec2 px = vUv * uRes;
  float r = min(uBox.z, uBox.w);
  float d = roundedBox(px - uBox.xy, uBox.zw, r);
  float front = (1.0 - (1.0 - uAge) * (1.0 - uAge)) * uTravel;
  float x = (d - front) / uBand;
  float h = exp(-x * x) * pow(1.0 - uAge, 1.6);
  // a second, fainter band trailing the first
  float x2 = (d - front * 0.62) / (uBand * 0.8);
  h += 0.45 * exp(-x2 * x2) * pow(1.0 - uAge, 2.2);
  gl_FragColor = vec4(h, 0.0, 0.0, 1.0);
}`;

// Circle from the middle: new scene inside (fisheye), old scene outside
const mixFrag = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform vec2 uRes;
uniform float uProgress;
uniform float uLensStart;
uniform float uLensEnd;
uniform float uGrain;
uniform float uTime;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  float t3 = uProgress * uProgress * uProgress;
  float open = t3 * 1.8;
  float aspect = uRes.x / uRes.y;

  vec2 fromUv = (vUv - 0.5) * (1.0 - 0.2 * open) + 0.5;
  // the new scene starts slightly enlarged and settles to its true size
  vec2 toUv = (vUv - 0.5) * (1.0 - 0.18 * (1.0 - t3)) + 0.5;

  vec2 c = vUv - 0.5;
  c.x *= aspect;
  float r2 = dot(c, c);
  toUv -= (vUv - 0.5) * r2 * mix(uLensStart, uLensEnd, t3);

  float dist = sqrt(r2);
  float outside = smoothstep(open - 0.75, open, dist);

  vec3 from = texture2D(uFrom, fromUv).rgb;
  vec3 to = texture2D(uTo, toUv).rgb;
  float g = hash12(floor(vUv * uRes) + floor(uTime * 30.0) * 7.31) - 0.5;
  to += g * uGrain * (1.0 - t3);

  gl_FragColor = vec4(mix(to, from, outside), 1.0);
}`;

// Refract the frame along the ripple field's gradient
const refractFrag = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrame;
uniform sampler2D uHeight;
uniform vec2 uRes;
uniform float uStrength;
void main() {
  vec2 e = 2.0 / uRes;
  float l = texture2D(uHeight, vUv - vec2(e.x, 0.0)).r;
  float r = texture2D(uHeight, vUv + vec2(e.x, 0.0)).r;
  float b = texture2D(uHeight, vUv - vec2(0.0, e.y)).r;
  float t = texture2D(uHeight, vUv + vec2(0.0, e.y)).r;
  vec2 offset = vec2(r - l, t - b) * uStrength;
  gl_FragColor = vec4(texture2D(uFrame, vUv - offset).rgb, 1.0);
}`;

export type Box = { left: number; top: number; width: number; height: number };

export type PageTransition = {
  setPage: (image: HTMLCanvasElement, rect: Box) => void;
  /**
   * to "modal": page -> modal scene; to "page": back. `from` is the shape the
   * ripples start from; without it they start from a small circle in the
   * middle of the screen (where the face will be).
   */
  play: (opts: { to: "modal" | "page"; from?: Box; duration: number }) => Promise<void>;
  destroy: () => void;
};

const LENS_START = 1.1;
const LENS_END = 0; // the last frame must be the scene itself
const RIPPLE_TRAVEL = 0.75; // of the viewport diagonal
const RIPPLE_BAND = 90; // px
const REFRACT = 0.07;
const CENTER_RADIUS = 48; // px: ripple source when no shape is given
const GRAIN = 0.05;

export function createPageTransition(
  canvas: HTMLCanvasElement,
  colors: { bg: [number, number, number] },
): PageTransition | null {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false });
  } catch {
    return null;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  // Pass colours through untouched, so the first and last frames match the page
  renderer.outputColorSpace = LinearSRGBColorSpace;

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new PlaneGeometry(2, 2);
  const pass = (fragmentShader: string, uniforms: Record<string, { value: unknown }>) => {
    const material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    const scene = new Scene();
    scene.add(new Mesh(quad, material));
    return { scene, u: material.uniforms };
  };

  const res = new Vector2(1, 1);
  const bg = new Color(...colors.bg);
  const pageImage = new Texture();
  pageImage.colorSpace = NoColorSpace;
  pageImage.generateMipmaps = false;
  pageImage.minFilter = LinearFilter;

  const target = (half = false) =>
    new WebGLRenderTarget(1, 1, {
      depthBuffer: false,
      type: half ? HalfFloatType : undefined,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
    });
  const pageRT = target();
  const modalRT = target();
  const frameRT = target();
  const heightRT = target(true);

  const page = pass(pageFrag, {
    uImage: { value: pageImage },
    uRect: { value: new Vector4() },
    uRes: { value: res },
    uBg: { value: bg },
  });
  const ripple = pass(rippleFrag, {
    uRes: { value: res },
    uBox: { value: new Vector4() },
    uAge: { value: 1 },
    uTravel: { value: 600 },
    uBand: { value: RIPPLE_BAND },
  });
  const blend = pass(mixFrag, {
    uFrom: { value: pageRT.texture },
    uTo: { value: modalRT.texture },
    uRes: { value: res },
    uProgress: { value: 0 },
    uLensStart: { value: LENS_START },
    uLensEnd: { value: LENS_END },
    uGrain: { value: GRAIN },
    uTime: { value: 0 },
  });
  const refract = pass(refractFrag, {
    uFrame: { value: frameRT.texture },
    uHeight: { value: heightRT.texture },
    uRes: { value: res },
    uStrength: { value: REFRACT },
  });

  const draw = (p: { scene: Scene }, to: WebGLRenderTarget | null) => {
    renderer.setRenderTarget(to);
    renderer.render(p.scene, camera);
  };

  let rect: Box = { left: 0, top: 0, width: 1, height: 1 };

  return {
    setPage(image, r) {
      pageImage.image = image;
      pageImage.needsUpdate = true;
      rect = r;
    },

    play({ to, from, duration }) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h); // also sets the CSS size, so retina screens show it 1:1
      res.set(w, h);
      for (const rt of [pageRT, modalRT, frameRT]) rt.setSize(w * dpr, h * dpr);
      heightRT.setSize(Math.ceil((w * dpr) / 2), Math.ceil((h * dpr) / 2));

      // The two scenes
      page.u.uRect.value.set(rect.left, rect.top, rect.width, rect.height);
      draw(page, pageRT);
      renderer.setRenderTarget(modalRT);
      renderer.setClearColor(bg, 1);
      renderer.clear();
      const toModal = to === "modal";
      blend.u.uFrom.value = toModal ? pageRT.texture : modalRT.texture;
      blend.u.uTo.value = toModal ? modalRT.texture : pageRT.texture;

      // Ripples from the given shape, or from the middle (y up)
      const control = from ?? {
        left: w / 2 - CENTER_RADIUS,
        top: h / 2 - CENTER_RADIUS,
        width: CENTER_RADIUS * 2,
        height: CENTER_RADIUS * 2,
      };
      ripple.u.uBox.value.set(
        control.left + control.width / 2,
        h - (control.top + control.height / 2),
        control.width / 2,
        control.height / 2,
      );
      ripple.u.uTravel.value = Math.hypot(w, h) * RIPPLE_TRAVEL;

      const frame = (progress: number, age: number, time: number) => {
        ripple.u.uAge.value = age;
        draw(ripple, heightRT);
        blend.u.uProgress.value = progress;
        blend.u.uTime.value = time;
        draw(blend, frameRT);
        draw(refract, null);
      };

      frame(0, 0, 0);
      return new Promise((resolve) => {
        const start = performance.now();
        const tick = (now: number) => {
          const elapsed = now - start;
          const t = Math.min(1, elapsed / duration);
          frame(t, t, elapsed / 1000);
          if (t < 1) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
    },

    destroy() {
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
