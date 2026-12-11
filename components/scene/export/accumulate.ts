// The export's accumulator: the running average of many draws of the export canvas (samples.ts says
// why and which draws). Each draw goes to the canvas exactly as a live frame does — the room's own
// programs, tone mapped, sRGB — and is copied off it into a texture; a quad folds it into the running
// mean in a half-float target, under the tone curve's inverse; another writes the mean back to the
// canvas through the curve. Two small programs, in the export renderer's OWN context: no material of
// the room gets a second program, and the live view is not touched.
//
// The mean is a ping-pong of two targets (mean += (draw − mean)/n), so it needs no float blending and
// stays in [0, MAX_LIGHT] where half floats are fine. A browser that cannot render to half floats gets
// `null` from createAccumulator, and the export draws one frame as it always did.
import {
  FramebufferTexture,
  HalfFloatType,
  Mesh,
  NearestFilter,
  NeutralToneMapping,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  type Texture,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three";
import { MAX_LIGHT } from "./samples";

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// samples.ts `compress`, `expand` and the sRGB pair, line for line (check:export-samples holds those).
const CURVE = /* glsl */ `
const float START = 0.8 - 0.04;
const float D = 1.0 - START;
const float MAX_LIGHT = ${MAX_LIGHT.toFixed(1)};
vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
vec3 toSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
vec3 compress(vec3 c) {
  float peak = max(c.r, max(c.g, c.b));
  if (peak < START) return c;
  return c * ((1.0 - D * D / (peak + D - START)) / peak);
}
vec3 expand(vec3 o) {
  float peak = max(o.r, max(o.g, o.b));
  if (peak < START) return o;
  return o * (min(MAX_LIGHT, D * D / max(1.0 - peak, 1e-6) - D + START) / peak);
}`;

const FOLD_FRAGMENT = /* glsl */ `
uniform sampler2D uDraw;
uniform sampler2D uMean;
uniform float uWeight;
uniform bool uCurve;
varying vec2 vUv;
${CURVE}
void main() {
  vec3 c = toLinear(texture2D(uDraw, vUv).rgb);
  if (uCurve) c = expand(c);
  vec3 m = texture2D(uMean, vUv).rgb;
  gl_FragColor = vec4(mix(m, c, uWeight), 1.0);
}`;

const RESOLVE_FRAGMENT = /* glsl */ `
uniform sampler2D uMean;
uniform bool uCurve;
varying vec2 vUv;
${CURVE}
void main() {
  vec3 c = texture2D(uMean, vUv).rgb;
  if (uCurve) c = compress(c);
  gl_FragColor = vec4(toSrgb(c), 1.0);
}`;

export interface Accumulator {
  /** Starts a new average at the canvas's size. */
  reset(w: number, h: number): void;
  /** Folds what the canvas holds NOW (call right after a draw, in the same task) into the average. */
  fold(): void;
  /** Draws so far. */
  readonly count: number;
  /** Writes the average to the canvas. Read the canvas in this same task (no drawing buffer is kept). */
  resolve(): void;
  dispose(): void;
}

function quadMaterial(fragmentShader: string, uniforms: Record<string, { value: unknown }>): ShaderMaterial {
  return new ShaderMaterial({ vertexShader: QUAD_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
}

function meanTarget(w: number, h: number): WebGLRenderTarget {
  return new WebGLRenderTarget(w, h, {
    type: HalfFloatType,
    format: RGBAFormat,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
}

/** An accumulator for `r`'s canvas, or null when this browser cannot render to half floats. */
export function createAccumulator(r: WebGLRenderer): Accumulator | null {
  // WebGL2 renders to half floats with EXT_color_buffer_float (or the half-float one alone).
  if (!r.extensions.has("EXT_color_buffer_float") && !r.extensions.has("EXT_color_buffer_half_float")) return null;

  // Averaged under the curve only when the canvas wears the curve this inverts; any other tone
  // mapping (none in this app today) averages what was displayed.
  const curve = r.toneMapping === NeutralToneMapping;
  const fold = quadMaterial(FOLD_FRAGMENT, { uDraw: { value: null }, uMean: { value: null }, uWeight: { value: 1 }, uCurve: { value: curve } });
  const resolve = quadMaterial(RESOLVE_FRAGMENT, { uMean: { value: null }, uCurve: { value: curve } });
  const geometry = new PlaneGeometry(2, 2);
  const quad = new Mesh(geometry, fold);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let draw: FramebufferTexture | null = null;
  let targets: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  let w = 0;
  let h = 0;
  let n = 0;
  /** The target holding the mean so far (the other is written next). */
  let cur = 0;

  const size = (nw: number, nh: number) => {
    if (draw && targets && nw === w && nh === h) return;
    draw?.dispose();
    targets?.forEach((t) => t.dispose());
    w = nw;
    h = nh;
    draw = new FramebufferTexture(w, h);
    draw.minFilter = NearestFilter;
    draw.magFilter = NearestFilter;
    targets = [meanTarget(w, h), meanTarget(w, h)];
  };

  /** One quad into `target` (null = the canvas), the renderer's own state put back. */
  const blit = (material: ShaderMaterial, target: WebGLRenderTarget | null) => {
    const before = r.getRenderTarget();
    const autoClear = r.autoClear;
    quad.material = material;
    r.autoClear = false;
    try {
      r.setRenderTarget(target);
      r.render(scene, camera);
    } finally {
      r.setRenderTarget(before);
      r.autoClear = autoClear;
    }
  };

  return {
    reset(nw, nh) {
      size(nw, nh);
      n = 0;
      cur = 0;
    },
    get count() {
      return n;
    },
    fold() {
      if (!draw || !targets) return;
      // The canvas is the current framebuffer right after a draw to it.
      // UNVERIFIED on Safari: the export canvas is antialiased (multisampled), and copyTexSubImage2D
      // from a multisampled default framebuffer relies on the browser's implicit resolve. Chrome
      // (ANGLE) does it; WebKit has had bugs here. If a Safari still comes out black or unaveraged,
      // draw each sample into a non-MSAA render target instead of the canvas and fold that.
      r.setRenderTarget(null);
      r.copyFramebufferToTexture(draw);
      n += 1;
      const next = 1 - cur;
      fold.uniforms.uDraw.value = draw as Texture;
      fold.uniforms.uMean.value = targets[cur].texture;
      fold.uniforms.uWeight.value = 1 / n;
      blit(fold, targets[next]);
      cur = next;
    },
    resolve() {
      if (!targets || n === 0) return;
      resolve.uniforms.uMean.value = targets[cur].texture;
      blit(resolve, null);
    },
    dispose() {
      draw?.dispose();
      targets?.forEach((t) => t.dispose());
      draw = null;
      targets = null;
      fold.dispose();
      resolve.dispose();
      geometry.dispose();
    },
  };
}
