// The WebGL half of the event films: one canvas, one program, layers drawn bottom to top. It knows nothing of
// scenes or time (./director.ts); it loads pictures and draws what it is handed.
import { FRAGMENT, VERTEX } from "./shader";

export const KIND = { room: 0, cutout: 1, floor: 2 } as const;
const SLOTS = ["photo", "ink", "map", "bloom", "spark"] as const;
type Slot = (typeof SLOTS)[number];
export type Urls = Partial<Record<Slot, string>>;
export type Loaded = Partial<Record<Slot, WebGLTexture>>;

export interface Drawn {
  kind: keyof typeof KIND;
  textures: Loaded;
  /** In CSS pixels of the canvas. */
  rect: readonly [x: number, y: number, w: number, h: number];
  unit?: number;
  eye?: readonly [number, number];
  zoom?: number;
  /** Arrives without the gold on its edge: over a picture of the same thing, where it must not be noticed. */
  hush?: boolean;
  /** Seconds into the drawing, the cloth and the light. */
  draw: number;
  cloth: number;
  light: number;
  /** Drawn over what is already there, appearing with its cloth, rather than on bare ground. */
  over?: boolean;
  /** How much of the map's own spread the cloth takes (1 = as baked). */
  pace?: number;
}

export interface Stage {
  load(urls: Urls): Promise<Loaded>;
  draw(layers: readonly Drawn[], look: { day: boolean; clock: number; ratio: number }): void;
  dispose(): void;
}

async function picture(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Null where there is no WebGL2: the caller shows the finished photograph instead. */
export function createStage(canvas: HTMLCanvasElement): Stage | null {
  const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl || gl.isContextLost()) return null;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error("event film: the program did not link", gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(program, "at");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const places = new Map<string, WebGLUniformLocation | null>();
  const place = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name) ?? null;
  };
  SLOTS.forEach((slot, i) => gl.uniform1i(place(slot), i));

  const soft = gl.getExtension("EXT_texture_filter_anisotropic");
  const blank = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blank);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));

  // A picture two layers share (the hall's map, under three photographs of it) is uploaded once.
  const textures = new Map<string, Promise<WebGLTexture>>();
  let gone = false;

  const upload = async (slot: Slot, url: string): Promise<WebGLTexture> => {
    const image = await picture(url);
    if (gone) throw new Error("event film: disposed");
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // The numbers in a map are times: no colour profile may touch them.
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, slot === "photo");
    if (slot === "ink") gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, image);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    const fine = slot === "photo" || slot === "ink";
    if (fine) gl.generateMipmap(gl.TEXTURE_2D);
    if (fine && soft) gl.texParameterf(gl.TEXTURE_2D, soft.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, fine ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  };

  return {
    async load(urls) {
      const slots = SLOTS.filter((slot) => urls[slot]);
      const ready = await Promise.all(
        slots.map((slot) => {
          const url = urls[slot]!;
          let texture = textures.get(url);
          if (!texture) {
            texture = upload(slot, url);
            textures.set(url, texture);
            texture.catch(() => textures.delete(url));
          }
          return texture;
        }),
      );
      return Object.fromEntries(slots.map((slot, i) => [slot, ready[i]]));
    },

    draw(layers, { day, clock, ratio }) {
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(place("view"), width, height);
      gl.uniform1f(place("day"), day ? 1 : 0);
      gl.uniform1f(place("clock"), clock);
      for (const layer of layers) {
        SLOTS.forEach((slot, i) => {
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, layer.textures[slot] ?? blank);
        });
        const [x, y, w, h] = layer.rect;
        gl.uniform1i(place("kind"), KIND[layer.kind]);
        gl.uniform4f(place("rect"), x * ratio, y * ratio, w * ratio, h * ratio);
        gl.uniform1f(place("unit"), (layer.unit ?? 1) * ratio);
        gl.uniform2f(place("eye"), ...(layer.eye ?? ([0.38, 0.42] as const)));
        gl.uniform1f(place("zoom"), layer.zoom ?? 1);
        gl.uniform1f(place("hush"), layer.hush ? 1 : 0);
        gl.uniform1f(place("drawAt"), layer.draw);
        gl.uniform1f(place("clothAt"), layer.cloth);
        gl.uniform1f(place("lightAt"), layer.light);
        gl.uniform1f(place("over"), layer.over ? 1 : 0);
        gl.uniform1f(place("clothPace"), layer.pace ?? 1);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },

    // The context itself stays: React's development double mount asks this same canvas for it again.
    dispose() {
      gone = true;
      for (const texture of textures.values()) texture.then((t) => gl.deleteTexture(t), () => undefined);
      gl.deleteTexture(blank);
      gl.deleteBuffer(corners);
      gl.deleteProgram(program);
    },
  };
}
