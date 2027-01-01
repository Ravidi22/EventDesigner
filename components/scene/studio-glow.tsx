"use client";
// The bloom of a lit piece in the product studio: what a camera's lens does round a bulb, and most of what
// says "this is lit" in a photograph. The frame itself is drawn as always (its antialiasing and tone mapping
// are untouched); the room is then drawn once more, small and in linear light, its bright parts are blurred
// and laid over the frame as light. Only in the studio, only on a machine with real point lights, never in an
// export's own frames (they draw with a renderer of their own).
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, type RefObject } from "react";
import { CustomBlending, HalfFloatType, OneFactor, OneMinusDstColorFactor, ShaderMaterial, Vector2, WebGLRenderTarget, type WebGLRenderer } from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export const STUDIO_BLOOM = { strength: 0.3, radius: 0.5, threshold: 1.05, share: 0.5 } as const;

const VERTEX = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;
/** Light added to light, in the screen's own curve: soft at the top, so a bright cloth never burns out. The
 *  faint end is pressed down: spread thin over the whole picture it was a veil that took the dark out of crystal. */
const FRAGMENT = `uniform sampler2D tGlow; varying vec2 vUv;
void main() { vec3 g = texture2D( tGlow, vUv ).rgb; float l = max( g.r, max( g.g, g.b ) ); g *= l / ( l + 0.7 ); gl_FragColor = vec4( pow( 1.0 - exp( - g * vec3( 0.5, 0.34, 0.19 ) ), vec3( 0.8 ) ), 1.0 ); }`;

/** No one glint outshines the lamps: a lamp mirrored in a facet is hundreds of times the white of the frame, and its
 *  blur alone covered a third of a chandelier. */
const CAP = `uniform sampler2D tRoom; varying vec2 vUv;
void main() { gl_FragColor = vec4( min( texture2D( tRoom, vUv ).rgb, vec3( 7.0 ) ), 1.0 ); }`;

export function StudioGlow({ busy }: { busy: RefObject<boolean> }) {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const kit = useMemo(() => {
    const bloom = new UnrealBloomPass(new Vector2(64, 64), STUDIO_BLOOM.strength, STUDIO_BLOOM.radius, STUDIO_BLOOM.threshold);
    const target = new WebGLRenderTarget(64, 64, { type: HalfFloatType });
    const capped = new WebGLRenderTarget(64, 64, { type: HalfFloatType, depthBuffer: false });
    const cap = new ShaderMaterial({ uniforms: { tRoom: { value: target.texture } }, vertexShader: VERTEX, fragmentShader: CAP, depthTest: false, depthWrite: false, toneMapped: false });
    const over = new ShaderMaterial({ uniforms: { tGlow: { value: bloom.renderTargetsHorizontal[0].texture } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, blending: CustomBlending, blendSrc: OneMinusDstColorFactor, blendDst: OneFactor, depthTest: false, depthWrite: false, transparent: true, toneMapped: false });
    return { bloom, target, capped, cap, over, capQuad: new FullScreenQuad(cap), quad: new FullScreenQuad(over) };
  }, []);
  useEffect(
    () => () => {
      kit.bloom.dispose();
      kit.target.dispose();
      kit.capped.dispose();
      kit.cap.dispose();
      kit.capQuad.dispose();
      kit.over.dispose();
      kit.quad.dispose();
    },
    [kit],
  );
  useEffect(() => {
    const [w, h] = [Math.max(16, Math.round(size.width * STUDIO_BLOOM.share)), Math.max(16, Math.round(size.height * STUDIO_BLOOM.share))];
    kit.target.setSize(w, h);
    kit.capped.setSize(w, h);
    kit.bloom.setSize(w, h);
    invalidate();
  }, [kit, size, invalidate]);
  // A positive priority takes the frame over from fiber: the plain draw is the first thing done here.
  useFrame(({ gl, scene, camera }) => {
    gl.render(scene, camera);
    if (busy.current) return;
    lay(gl, () => gl.render(scene, camera), kit);
  }, 1);
  return null;
}

function lay(gl: WebGLRenderer, draw: () => void, { bloom, target, capped, capQuad, quad }: { bloom: UnrealBloomPass; target: WebGLRenderTarget; capped: WebGLRenderTarget; capQuad: FullScreenQuad; quad: FullScreenQuad }): void {
  const auto = gl.autoClear;
  const shadows = gl.shadowMap.autoUpdate;
  gl.shadowMap.autoUpdate = false;
  gl.setRenderTarget(target);
  draw();
  gl.setRenderTarget(capped);
  capQuad.render(gl);
  bloom.render(gl, capped, capped, 0, false);
  gl.setRenderTarget(null);
  gl.autoClear = false;
  quad.render(gl);
  gl.autoClear = auto;
  gl.shadowMap.autoUpdate = shadows;
}
