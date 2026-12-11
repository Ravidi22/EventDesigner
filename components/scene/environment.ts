// The image-based light's two sources, baked into a PMREM on whichever renderer asks (a texture
// belongs to one GL context: the live viewer bakes its own, the export renderer its own). Both are the
// same size, so a material's program is the same with either — three keys it on the cube-UV height,
// not on the texture — and swapping one for the other recompiles nothing.
import { PMREMGenerator, type Scene, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** The sky's blur: enough to soften the stars and the clouds' edges into light. */
const SKY_ENV_SIGMA = 0.02;

/** The studio box — three's RoomEnvironment, a neutral room with soft area lights, built from
 *  geometry on the client (no HDR file to fetch). What a hall reflects: metal candlesticks catch
 *  highlights, glass gets an edge, the black tile floor its polish. */
export function bakeRoom(gl: WebGLRenderer): WebGLRenderTarget {
  const pmrem = new PMREMGenerator(gl);
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  return target;
}

/** The mood's own sky (scene-lights.tsx skyEnvScene: the dome and a ground disc under it) — what an
 *  open-air garden reflects: a blue noon, a sunset's orange and rose, a night's deep blue. */
export function bakeSky(gl: WebGLRenderer, env: { scene: Scene }): WebGLRenderTarget {
  const pmrem = new PMREMGenerator(gl);
  const target = pmrem.fromScene(env.scene, SKY_ENV_SIGMA, 0.1, 1000);
  pmrem.dispose();
  return target;
}
