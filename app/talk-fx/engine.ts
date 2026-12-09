/*
 * Hover effect for the "Talk with me" note, built like the Eleven v4 hero on
 * elevenlabs.io: OGL (WebGL2) runs a small stable-fluids simulation driven by
 * the pointer, and its dye is used as a blur field over the text. Where the
 * field is high the text is blurred with a variable-radius disc, smeared along
 * the flow, and broken into animated grain, so the letters seem to dissolve
 * around the cursor and then settle back. The shaders are our own; the fluid
 * solver is the classic one (Stam's stable fluids: advect, curl, vorticity,
 * divergence, Jacobi pressure, gradient subtract).
 */
import { Mesh, Program, Renderer, RenderTarget, Texture, Triangle } from "ogl";

const vertex = /* glsl */ `
attribute vec2 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const head = /* glsl */ `
precision highp float;
varying vec2 vUv;
`;

// Neighbour lookups for the solver passes
const neighbours = /* glsl */ `
uniform vec2 uTexel;
vec2 L() { return vUv - vec2(uTexel.x, 0.0); }
vec2 R() { return vUv + vec2(uTexel.x, 0.0); }
vec2 B() { return vUv - vec2(0.0, uTexel.y); }
vec2 T() { return vUv + vec2(0.0, uTexel.y); }
`;

const splatFrag = /* glsl */ `${head}
uniform sampler2D uTarget;
uniform vec2 uPoint;
uniform vec3 uValue;
uniform float uRadius;
uniform float uAspect;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  vec3 add = exp(-dot(p, p) / uRadius) * uValue;
  gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + add, 1.0);
}`;

const advectFrag = /* glsl */ `${head}
uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform float uDt;
uniform float uDissipation;
void main() {
  vec2 back = vUv - uDt * texture2D(uVelocity, vUv).xy * uTexel;
  gl_FragColor = uDissipation * texture2D(uSource, back);
}`;

const curlFrag = /* glsl */ `${head}${neighbours}
uniform sampler2D uVelocity;
void main() {
  float l = texture2D(uVelocity, L()).y;
  float r = texture2D(uVelocity, R()).y;
  float b = texture2D(uVelocity, B()).x;
  float t = texture2D(uVelocity, T()).x;
  gl_FragColor = vec4(0.5 * (r - l - t + b), 0.0, 0.0, 1.0);
}`;

const vorticityFrag = /* glsl */ `${head}${neighbours}
uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float uCurlStrength;
uniform float uDt;
void main() {
  float l = texture2D(uCurl, L()).x;
  float r = texture2D(uCurl, R()).x;
  float b = texture2D(uCurl, B()).x;
  float t = texture2D(uCurl, T()).x;
  float c = texture2D(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(t) - abs(b), abs(r) - abs(l));
  force /= length(force) + 0.0001;
  force *= uCurlStrength * c;
  force.y *= -1.0;
  vec2 v = texture2D(uVelocity, vUv).xy + force * uDt;
  gl_FragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`;

const divergenceFrag = /* glsl */ `${head}${neighbours}
uniform sampler2D uVelocity;
void main() {
  float l = texture2D(uVelocity, L()).x;
  float r = texture2D(uVelocity, R()).x;
  float b = texture2D(uVelocity, B()).y;
  float t = texture2D(uVelocity, T()).y;
  gl_FragColor = vec4(0.5 * (r - l + t - b), 0.0, 0.0, 1.0);
}`;

const clearFrag = /* glsl */ `${head}
uniform sampler2D uSource;
uniform float uValue;
void main() {
  gl_FragColor = uValue * texture2D(uSource, vUv);
}`;

const pressureFrag = /* glsl */ `${head}${neighbours}
uniform sampler2D uPressure;
uniform sampler2D uDivergence;
void main() {
  float l = texture2D(uPressure, L()).x;
  float r = texture2D(uPressure, R()).x;
  float b = texture2D(uPressure, B()).x;
  float t = texture2D(uPressure, T()).x;
  float d = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((l + r + b + t - d) * 0.25, 0.0, 0.0, 1.0);
}`;

const gradientFrag = /* glsl */ `${head}${neighbours}
uniform sampler2D uPressure;
uniform sampler2D uVelocity;
void main() {
  float l = texture2D(uPressure, L()).x;
  float r = texture2D(uPressure, R()).x;
  float b = texture2D(uPressure, B()).x;
  float t = texture2D(uPressure, T()).x;
  vec2 v = texture2D(uVelocity, vUv).xy - 0.5 * vec2(r - l, t - b);
  gl_FragColor = vec4(v, 0.0, 1.0);
}`;

// Final pass: the text, blurred, smeared and grained where the field is high
const compositeFrag = /* glsl */ `${head}
uniform sampler2D uText;
uniform sampler2D uField;
uniform sampler2D uVelocity;
uniform vec2 uPx;
uniform vec2 uSimTexel;
uniform float uMaxBlur;
uniform float uTime;
uniform vec3 uInk;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  // Faint field spread by the flow leaves the words untouched; only the area
  // near the cursor blurs
  float field = smoothstep(0.08, 0.9, texture2D(uField, vUv).r);

  vec2 smear = texture2D(uVelocity, vUv).xy * uSimTexel * 0.01;
  float len = length(smear);
  if (len > 0.06) smear *= 0.06 / len;
  vec2 uv = vUv - smear * field;

  // Variable-radius disc blur on a golden-angle spiral, turned per pixel
  float radius = field * uMaxBlur;
  float turn = hash12(gl_FragCoord.xy) * 6.2831853;
  float alpha = 0.0;
  for (int i = 0; i < 24; i++) {
    float t = (float(i) + 0.5) / 24.0;
    float a = float(i) * 2.39996323 + turn;
    alpha += texture2D(uText, uv + vec2(cos(a), sin(a)) * sqrt(t) * radius * uPx).a;
  }
  alpha /= 24.0;

  // Grain: the blurred coverage becomes a field of dots that shimmer
  float n = hash12(floor(gl_FragCoord.xy) + floor(uTime * 24.0) * vec2(17.0, 31.0));
  float grain = step(n, alpha * 1.3) * min(1.0, alpha * 2.2);
  float outA = mix(alpha, grain, field * 0.75);

  gl_FragColor = vec4(uInk * outA, outA);
}`;

type Pair = { read: RenderTarget; write: RenderTarget; swap: () => void };

export type TalkFx = {
  /** Draws the text into the effect; rect values are CSS px in the canvas. */
  setText: (draw: (ctx: CanvasRenderingContext2D) => void) => void;
  resize: (width: number, height: number) => void;
  /** Pointer movement in CSS px relative to the canvas. */
  pointer: (x: number, y: number, dx: number, dy: number) => void;
  render: (time: number) => void;
  destroy: () => void;
};

const SIM_SCALE = 3; // CSS px per simulation cell
const PRESSURE_STEPS = 16;
const VELOCITY_DISSIPATION = 0.965;
const FIELD_DISSIPATION = 0.963;
const CURL = 14;
const SPLAT_RADIUS = 12; // CSS px
const MAX_BLUR = 7; // CSS px

/** Returns null when WebGL2 with float render targets is not available. */
export function createTalkFx(
  canvas: HTMLCanvasElement,
  ink: [number, number, number],
): TalkFx | null {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let renderer: Renderer;
  try {
    renderer = new Renderer({
      canvas,
      dpr,
      alpha: true,
      premultipliedAlpha: true,
      depth: false,
      antialias: false,
      webgl: 2,
    });
  } catch {
    return null;
  }
  const gl = renderer.gl;
  if (!renderer.isWebgl2 || !gl.getExtension("EXT_color_buffer_float")) return null;
  gl.clearColor(0, 0, 0, 0);
  const gl2 = gl as unknown as WebGL2RenderingContext; // OGL types it as WebGL1

  const geometry = new Triangle(gl);
  const pass = (fragment: string, uniforms: Record<string, { value: unknown }>) => {
    const program = new Program(gl, {
      vertex,
      fragment,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });
    return { program, mesh: new Mesh(gl, { geometry, program }) };
  };

  const textCanvas = document.createElement("canvas");
  const textTexture = new Texture(gl, {
    image: textCanvas,
    generateMipmaps: false,
    minFilter: gl.LINEAR,
    magFilter: gl.LINEAR,
  });

  let width = 1;
  let height = 1;
  let simW = 1;
  let simH = 1;
  const simTexel = { value: [1, 1] };

  const target = (w: number, h: number) =>
    new RenderTarget(gl, {
      width: w,
      height: h,
      depth: false,
      type: gl2.HALF_FLOAT,
      format: gl.RGBA,
      internalFormat: gl2.RGBA16F,
      minFilter: gl.LINEAR,
    });
  const pair = (w: number, h: number): Pair => {
    const p = {
      read: target(w, h),
      write: target(w, h),
      swap() {
        [p.read, p.write] = [p.write, p.read];
      },
    };
    return p;
  };

  let velocity = pair(1, 1);
  let field = pair(1, 1);
  let pressure = pair(1, 1);
  let divergence = target(1, 1);
  let curl = target(1, 1);

  const splat = pass(splatFrag, {
    uTarget: { value: null },
    uPoint: { value: [0, 0] },
    uValue: { value: [0, 0, 0] },
    uRadius: { value: 0.01 },
    uAspect: { value: 1 },
  });
  const advect = pass(advectFrag, {
    uVelocity: { value: null },
    uSource: { value: null },
    uTexel: simTexel,
    uDt: { value: 1 / 60 },
    uDissipation: { value: 1 },
  });
  const curlPass = pass(curlFrag, { uVelocity: { value: null }, uTexel: simTexel });
  const vorticity = pass(vorticityFrag, {
    uVelocity: { value: null },
    uCurl: { value: null },
    uCurlStrength: { value: CURL },
    uDt: { value: 1 / 60 },
    uTexel: simTexel,
  });
  const divergencePass = pass(divergenceFrag, {
    uVelocity: { value: null },
    uTexel: simTexel,
  });
  const clear = pass(clearFrag, { uSource: { value: null }, uValue: { value: 0.8 } });
  const pressurePass = pass(pressureFrag, {
    uPressure: { value: null },
    uDivergence: { value: null },
    uTexel: simTexel,
  });
  const gradient = pass(gradientFrag, {
    uPressure: { value: null },
    uVelocity: { value: null },
    uTexel: simTexel,
  });
  const composite = pass(compositeFrag, {
    uText: { value: textTexture },
    uField: { value: null },
    uVelocity: { value: null },
    uPx: { value: [1, 1] },
    uSimTexel: simTexel,
    uMaxBlur: { value: MAX_BLUR },
    uTime: { value: 0 },
    uInk: { value: ink },
  });

  const draw = (p: { mesh: Mesh }, to?: RenderTarget) =>
    renderer.render({ scene: p.mesh, target: to, sort: false, frustumCull: false });

  const splats: { x: number; y: number; dx: number; dy: number }[] = [];

  const fx: TalkFx = {
    setText(paint) {
      textCanvas.width = Math.round(width * dpr);
      textCanvas.height = Math.round(height * dpr);
      const ctx = textCanvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      paint(ctx);
      textTexture.image = textCanvas;
      textTexture.needsUpdate = true;
    },

    resize(w, h) {
      width = w;
      height = h;
      renderer.setSize(w, h);
      const sw = Math.max(8, Math.round(w / SIM_SCALE));
      const sh = Math.max(8, Math.round(h / SIM_SCALE));
      if (sw !== simW || sh !== simH) {
        simW = sw;
        simH = sh;
        velocity = pair(sw, sh);
        field = pair(sw, sh);
        pressure = pair(sw, sh);
        divergence = target(sw, sh);
        curl = target(sw, sh);
        simTexel.value = [1 / sw, 1 / sh];
      }
      composite.program.uniforms.uPx.value = [1 / (w * dpr), 1 / (h * dpr)];
      composite.program.uniforms.uMaxBlur.value = MAX_BLUR * dpr;
    },

    pointer(x, y, dx, dy) {
      splats.push({ x, y, dx, dy });
    },

    render(time) {
      const dt = 1 / 60;
      const su = splat.program.uniforms;
      su.uAspect.value = width / height;
      su.uRadius.value = (SPLAT_RADIUS / height) ** 2;

      for (const s of splats.splice(0)) {
        su.uPoint.value = [s.x / width, 1 - s.y / height];
        // Force in cells per second, and blur that grows with speed
        su.uTarget.value = velocity.read.texture;
        su.uValue.value = [(s.dx / SIM_SCALE) * 40, (-s.dy / SIM_SCALE) * 40, 0];
        draw(splat, velocity.write);
        velocity.swap();
        const speed = Math.hypot(s.dx, s.dy);
        su.uTarget.value = field.read.texture;
        su.uValue.value = [0.2 + Math.min(speed / 20, 1) * 0.45, 0, 0];
        draw(splat, field.write);
        field.swap();
      }

      curlPass.program.uniforms.uVelocity.value = velocity.read.texture;
      draw(curlPass, curl);

      vorticity.program.uniforms.uVelocity.value = velocity.read.texture;
      vorticity.program.uniforms.uCurl.value = curl.texture;
      draw(vorticity, velocity.write);
      velocity.swap();

      divergencePass.program.uniforms.uVelocity.value = velocity.read.texture;
      draw(divergencePass, divergence);

      clear.program.uniforms.uSource.value = pressure.read.texture;
      draw(clear, pressure.write);
      pressure.swap();

      pressurePass.program.uniforms.uDivergence.value = divergence.texture;
      for (let i = 0; i < PRESSURE_STEPS; i++) {
        pressurePass.program.uniforms.uPressure.value = pressure.read.texture;
        draw(pressurePass, pressure.write);
        pressure.swap();
      }

      gradient.program.uniforms.uPressure.value = pressure.read.texture;
      gradient.program.uniforms.uVelocity.value = velocity.read.texture;
      draw(gradient, velocity.write);
      velocity.swap();

      const au = advect.program.uniforms;
      au.uDt.value = dt;
      au.uVelocity.value = velocity.read.texture;
      au.uSource.value = velocity.read.texture;
      au.uDissipation.value = VELOCITY_DISSIPATION;
      draw(advect, velocity.write);
      velocity.swap();

      au.uVelocity.value = velocity.read.texture;
      au.uSource.value = field.read.texture;
      au.uDissipation.value = FIELD_DISSIPATION;
      draw(advect, field.write);
      field.swap();

      const cu = composite.program.uniforms;
      cu.uField.value = field.read.texture;
      cu.uVelocity.value = velocity.read.texture;
      cu.uTime.value = time / 1000;
      draw(composite);
    },

    destroy() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };

  // Bail out if half-float targets cannot be rendered to
  renderer.bindFramebuffer(velocity.read);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  renderer.bindFramebuffer();
  if (!ok) {
    fx.destroy();
    return null;
  }
  return fx;
}
