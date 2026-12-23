/*
 * Scene change for the "Talk with me" modal, built like the Eleven v4 hero
 * on elevenlabs.io (Three.js r183; inspected: its `particlesComposite` pass
 * and the tween that drives it):
 *
 * - Two full-screen pictures: the page (a snapshot drawn over the green) and
 *   the modal scene (the talking face, ./face.ts, drawn live every frame).
 * - A circle opens from the middle of the screen (cubic in, to 1.8x). Inside
 *   it is the face scene, seen through a strong fisheye (strength 5, easing
 *   to 0): past a radius it turns inside out, so the scene wraps mirrored
 *   around the rim. Outside, the page zooms in.
 * - 0.6s; progress eases power2 out coming in, power2 in going back.
 * - Fine grain over the face scene, gone by the end.
 *
 * Unlike Eleven's, the last frame of either way is the scene itself, untouched
 * (no zoom, lens or grain), so handing over to the DOM or the live canvas does
 * not jump. Our own shaders.
 */
import {
  CanvasTexture,
  Color,
  LinearFilter,
  LinearSRGBColorSpace,
  Mesh,
  NoColorSpace,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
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

const FISHEYE = 5;
const GRAIN = 0.05;

// Circle from the middle: face scene inside (fisheye), page outside
const mixFrag = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uPage;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uProgress; // 0 = page, 1 = scene
uniform float uTime;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  float t3 = uProgress * uProgress * uProgress;
  float p = t3 * 1.8;

  vec2 pageUv = (vUv - 0.5) * (1.0 - 0.2 * p) + 0.5;
  // the scene zooms in as Eleven's does, scaled so it rests at its true size
  vec2 sceneUv = (vUv - 0.5) * (1.0 - 0.1 * p) / (1.0 - 0.18) + 0.5;
  vec2 c = vUv - 0.5;
  c.x *= uRes.x / uRes.y;
  float r2 = dot(c, c);
  sceneUv -= (vUv - 0.5) * r2 * ${FISHEYE.toFixed(1)} * (1.0 - t3);

  float outside = uProgress >= 1.0 ? 0.0 : smoothstep(p - 0.75, p, sqrt(r2));

  vec3 page = texture2D(uPage, pageUv).rgb;
  vec3 scene = texture2D(uScene, sceneUv).rgb;
  scene += (hash12(floor(vUv * uRes) + floor(uTime * 30.0) * 7.31) - 0.5) * ${GRAIN.toFixed(2)} * (1.0 - t3);
  gl_FragColor = vec4(mix(scene, page, outside), 1.0);
}`;

export type Box = { left: number; top: number; width: number; height: number };

export type PageTransition = {
  renderer: WebGLRenderer;
  setPage: (image: HTMLCanvasElement, rect: Box) => void;
  /**
   * to "modal": page -> modal scene; to "page": back. `scene` draws the modal
   * scene into the target it is given, every frame.
   */
  play: (opts: {
    to: "modal" | "page";
    scene: (target: WebGLRenderTarget) => void;
    duration: number;
  }) => Promise<void>;
  destroy: () => void;
};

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
  let pageImage: CanvasTexture | null = null;

  const target = (depthBuffer: boolean) =>
    new WebGLRenderTarget(1, 1, { depthBuffer, minFilter: LinearFilter, magFilter: LinearFilter });
  const pageRT = target(false);
  const sceneRT = target(true); // the face's points are depth tested

  const page = pass(pageFrag, {
    uImage: { value: null },
    uRect: { value: new Vector4() },
    uRes: { value: res },
    uBg: { value: new Color(...colors.bg) },
  });
  const blend = pass(mixFrag, {
    uPage: { value: pageRT.texture },
    uScene: { value: sceneRT.texture },
    uRes: { value: res },
    uProgress: { value: 0 },
    uTime: { value: 0 },
  });

  return {
    renderer,

    setPage(image, r) {
      // Three cannot resize a texture once used, and the page's picture changes
      // size (Projects open or closed, another window), so each gets its own
      pageImage?.dispose();
      pageImage = new CanvasTexture(image);
      pageImage.colorSpace = NoColorSpace;
      pageImage.generateMipmaps = false;
      pageImage.minFilter = LinearFilter;
      page.u.uImage.value = pageImage;
      page.u.uRect.value.set(r.left, r.top, r.width, r.height);
    },

    play({ to, scene, duration }) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h); // also sets the CSS size, so retina screens show it 1:1
      res.set(w, h);
      pageRT.setSize(w * dpr, h * dpr);
      sceneRT.setSize(w * dpr, h * dpr);
      renderer.setRenderTarget(pageRT);
      renderer.render(page.scene, camera);

      // Eleven's tween: power2 out towards the scene, power2 in back to the page
      const progress = (t: number) => (to === "modal" ? 1 - (1 - t) ** 2 : 1 - t * t);
      const frame = (t: number, time: number) => {
        scene(sceneRT);
        blend.u.uProgress.value = progress(t);
        blend.u.uTime.value = time;
        renderer.setRenderTarget(null);
        renderer.render(blend.scene, camera);
      };

      frame(0, 0);
      return new Promise((resolve) => {
        const start = performance.now();
        const tick = (now: number) => {
          const elapsed = now - start;
          const t = Math.min(1, elapsed / duration);
          frame(t, elapsed / 1000);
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
