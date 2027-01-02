"use client";
// The three moods as one rig (spec §4): a hemisphere light for the sky's ambient, a sun with one
// shadow map fitted to the plan's bounds (to what the camera sees once it settles — shadow-fit.ts), a sky dome, and fog the colour of the horizon starting
// past the bounds. DAY: a high warm sun in a blue sky with fair-weather cloud. EVENING: the sun low
// on the horizon (14°, long shadows) in gold, a sunset sky — orange at the horizon, rose above it,
// violet overhead — its clouds lit from below. NIGHT: the MOON — the same light, cool and dim, so
// the room gets soft moon shadows at no cost — a starfield over a deep-blue sky, a dim ambient.
//
// The dome is ONE shader (SKY_FRAGMENT): a three-stop gradient with a haze band, the sun's glow and
// disc (or the moon's, with its seas) where the light really comes from, clouds as a noise sheet seen
// from below, stars hashed off the view direction. It costs one draw, only where sky shows, and the
// moods are uniforms — a mood switch never recompiles (2026-10-27, the user: "realistic, sun/moon &
// sky — think about performance"; it was a 1×128 gradient texture).
//
// The emitters glow in two layers. Every one wears the additive halo sprite (scene-nodes.tsx,
// dimmed by HALO_BY_MOOD). In the evening and at night the nearest few to the camera also get a
// REAL point light — `EmitterLights` below: a pool of `count` lights (the device profile's; a
// phone's is 0) re-aimed at the camera's every settle (scene-settle.ts), lamps and chandelier
// bulbs before candles, intensity by strength, reach by radius, no shadows. The pool is JSX once;
// the re-pick writes the lights' fields and invalidates — never a render per frame.
import { type MutableRefObject, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BackSide,
  type Camera,
  CircleGeometry,
  Color,
  type DirectionalLight,
  DoubleSide,
  type HemisphereLight,
  type Material,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  type PointLight,
  Quaternion,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type WebGLRenderer,
} from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { Bounds } from "@/lib/studio/geometry";
import { fromWorld, toWorld } from "@/lib/scene/frame";
import type { EmitterNode, Mood } from "@/lib/scene/types";
import { bakeRoom, bakeSky } from "./environment";
import { blendRig, fadeStep, indoorTarget, rigOf, roomLevelsAt, type Rig, type Roof, toLightPlan } from "./light-rig";
import type { RoomLight } from "./room-light";
import { LAMP_CLASS, LIGHT_BY_MOOD, closeLampShare, intensityOf, lightDistanceM, pickLit } from "./scene-rules";
import { useCameraSettle } from "./scene-settle";
import { type Box3 as FitBox, fitGains, fitLight, fitPlacement, liveSeen, roomBox, sceneTop } from "./shadow-fit";

const SKY_RADIUS_M = 400;
const SHADOW_MAP = 2048;

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  // On the far plane, behind everything, whatever the dome's radius.
  gl_Position.z = gl_Position.w;
}`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uLightDir;
uniform vec3 uLightColour;
uniform float uDisc;
uniform float uGlow;
uniform float uMoon;
uniform float uHaze;
uniform float uClouds;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uStars;
uniform float uThroughGlass;
uniform float uExposure;
varying vec3 vDir;

// The colour that three's NeutralToneMapping (r186 tonemapping_pars_fragment, at the exposure) turns
// back into y: what the dome writes into the TRANSMISSION pass, so clear glass shows the sky as the
// sky itself is shown (skyThroughGlass, below). The compression's inverse is capped, so a sun's disc
// seen through glass stays a bright spot instead of a blot; its desaturation is left out (a few
// per cent, and only above the compression's start).
vec3 neutralInverse(vec3 y, float exposure) {
  const float S = 0.76;
  float peak = max(y.r, max(y.g, y.b));
  if (peak > S) {
    float d = 1.0 - S;
    float np = min(peak, 0.97);
    y *= (d * d / (1.0 - np) - d + S) / peak;
  }
  float m = max(0.0, min(y.r, min(y.g, y.b)));
  float x = m < 0.04 ? sqrt(m / 6.25) : m + 0.04;
  float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  return (y + offset) / max(exposure, 1e-4);
}

float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float up = clamp(h, 0.0, 1.0);
  // The gradient: horizon → the band above it → the zenith, a brighter haze hugging the horizon.
  vec3 col = mix(mix(uHorizon, uMid, smoothstep(0.0, 0.3, up)), uZenith, smoothstep(0.18, 0.95, up));
  col = mix(col, uHorizon, exp(-up * 14.0) * uHaze);
  col = mix(col, uGround, smoothstep(0.0, -0.06, h));

  // The light's glow: wide and faint, then tight and bright round the disc.
  float c = dot(d, uLightDir);
  float toward = max(c, 0.0);
  col += uLightColour * (pow(toward, 6.0) * 0.16 + pow(toward, 48.0) * 0.4 + pow(toward, 700.0) * 0.7) * uGlow;

  // Clouds: a sheet of noise seen from below, thinning to the horizon, lit on the side facing the light.
  if (uClouds > 0.0 && h > 0.0) {
    vec2 uv = d.xz / (h + 0.12) * 1.6;
    float n = fbm(uv + vec2(3.7, 1.3));
    float dense = smoothstep(0.62 - 0.22 * uClouds, 0.9, n) * smoothstep(0.0, 0.2, h);
    vec3 cloud = mix(uCloudShade, uCloudLit, clamp(0.5 + 0.4 * c + 0.6 * (n - 0.6), 0.0, 1.0));
    col = mix(col, cloud, dense * min(1.0, uClouds * 1.6));
  }

  // The disc, in front of the clouds: the sun white-hot, the moon pale with its seas.
  float ang = acos(clamp(c, -1.0, 1.0));
  float disc = 1.0 - smoothstep(uDisc * 0.86, uDisc, ang);
  if (uMoon > 0.5) {
    vec3 t1 = normalize(cross(uLightDir, vec3(0.0, 1.0, 0.0)));
    vec3 t2 = cross(t1, uLightDir);
    vec2 q = vec2(dot(d, t1), dot(d, t2)) / uDisc;
    float seas = smoothstep(0.42, 0.72, noise(q * 2.3 + 5.0));
    col = mix(col, vec3(0.86, 0.88, 0.92) * (1.0 - 0.3 * seas) * (1.0 - 0.2 * dot(q, q)), disc);
  } else {
    col = mix(col, uLightColour * 1.8 + 0.2, disc);
  }

  // Stars: one in a few hundred cells of a fine grid on the sphere, fading toward the horizon.
  if (uStars > 0.0 && h > 0.0) {
    vec3 g = d * 260.0;
    vec3 cell = floor(g);
    if (hash13(cell) > 0.991) {
      vec3 o = vec3(hash13(cell + 1.7), hash13(cell + 3.1), hash13(cell + 5.3)) - 0.5;
      float s = 1.0 - smoothstep(0.0, 0.22, length(fract(g) - 0.5 - o * 0.5));
      col += vec3(0.9, 0.93, 1.0) * s * uStars * (0.3 + 0.7 * hash13(cell + 9.1)) * smoothstep(0.03, 0.3, h) * (1.0 - disc);
    }
  }

  if (uThroughGlass > 0.5) col = neutralInverse(col, uExposure);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The sky dome's material: built once, its uniforms written per mood. */
function skyMaterial(): ShaderMaterial {
  const v3 = () => ({ value: new Color() });
  return new ShaderMaterial({
    vertexShader: SKY_VERTEX,
    fragmentShader: SKY_FRAGMENT,
    uniforms: {
      uZenith: v3(),
      uMid: v3(),
      uHorizon: v3(),
      uGround: v3(),
      uLightDir: { value: new Vector3(0, 1, 0) },
      uLightColour: v3(),
      uDisc: { value: 0.01 },
      uGlow: { value: 1 },
      uMoon: { value: 0 },
      uHaze: { value: 0.5 },
      uClouds: { value: 0 },
      uCloudLit: v3(),
      uCloudShade: v3(),
      uStars: { value: 0 },
      uThroughGlass: { value: 0 },
      uExposure: { value: 1 },
    },
    side: BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

/**
 * The live dome's draw, before it (Object3D.onBeforeRender): in three's TRANSMISSION pass (the only
 * draw of the live dome with tone mapping off — three turns it off there so the room's opaque things
 * are not tone-mapped twice) the dome writes the colour the glass's own tone mapping turns back into
 * the sky's. The dome is drawn untone-mapped (`toneMapped: false`), so without it a physical glass
 * showed the sky through it darker than the sky beside it: the studio's charcoal #2e2e34 came through
 * as #11111c, and a clear wind guard against the sweep read as black glass (Decor 076–079, Ravid
 * 2026-12-28: "why is the wind guard so dark? It should be glass"). Only a product's own room draws
 * physical glass, so an event's room never runs the inverse. The dome baked into a sky environment is
 * another mesh, so a bake is untouched. `skyDrawn` puts it back after the draw.
 */
function skyThroughGlass(renderer: WebGLRenderer, _scene: unknown, _camera: unknown, _geometry: unknown, material: Material): void {
  const m = material as ShaderMaterial;
  m.uniforms.uThroughGlass.value = renderer.toneMapping === NoToneMapping && renderer.getRenderTarget() !== null ? 1 : 0;
  m.uniforms.uExposure.value = renderer.toneMappingExposure;
  m.uniformsNeedUpdate = true;
}
function skyDrawn(_renderer: WebGLRenderer, _scene: unknown, _camera: unknown, _geometry: unknown, material: Material): void {
  (material as ShaderMaterial).uniforms.uThroughGlass.value = 0;
}

/** One mood's dome into the material, the disc where the light stands (`toLight`, world, unit). */
function paintSky(m: ShaderMaterial, rig: Rig, toLight: Vector3): void {
  const { dome, sun: light } = rig;
  const u = m.uniforms;
  (u.uZenith.value as Color).set(dome.zenith);
  (u.uMid.value as Color).set(dome.mid);
  (u.uHorizon.value as Color).set(dome.horizon);
  // Under the horizon the dome is the fog's colour, so the far ground fades into the sky unbroken.
  (u.uGround.value as Color).set(rig.fog);
  (u.uLightColour.value as Color).set(dome.moon ? "#dfe6f2" : light.colour);
  (u.uLightDir.value as Vector3).copy(toLight);
  u.uDisc.value = dome.discRad;
  u.uGlow.value = dome.glow;
  u.uMoon.value = dome.moon ? 1 : 0;
  u.uHaze.value = dome.haze;
  u.uClouds.value = dome.clouds;
  (u.uCloudLit.value as Color).set(dome.cloudLit);
  (u.uCloudShade.value as Color).set(dome.cloudShade);
  u.uStars.value = dome.stars;
}

/** How an export (or any other camera) asks the rig to stand where IT stands, and which environment
 *  that camera wants. null = back to the live camera, at once. `fadeS`: seconds since this camera's
 *  last frame of the same run (a video) — the rig steps toward where the camera stands at the live
 *  view's pace (fadeStep) instead of cutting to it. Absent = at once (a still, the preview, frame 0). */
export type RigLock = (camera: Camera | null, fadeS?: number) => RigFor;

export interface RigFor {
  /** The camera is under a roof (the house light, the studio box). */
  indoor: boolean;
  /** The sky to reflect when it is not: the dome and ground disc to bake into the caller's OWN PMREM
   *  (a texture belongs to one GL context), and a key that changes with the mood. null = the studio
   *  box. */
  sky: { scene: Scene; key: string } | null;
  /** The rig's lights as they stand for that camera: the one directional light (the sun, the moon or
   *  the house light) and the unshadowed hemisphere fills. For a caller that changes them around its
   *  OWN synchronous render and puts every field back before it returns (the export's stills,
   *  export/renderer.ts). null = not mounted. */
  lights: { sun: DirectionalLight; fills: HemisphereLight[] } | null;
  /** The mood's sky wherever the camera stands (null = the mood reflects none): what an export bakes
   *  BEFORE its first frame, so a run that walks out of a hall never bakes mid-run. */
  moodSky: { scene: Scene; key: string } | null;
}

/** The plan's frame in metres: its centre on the floor and its diagonal. */
function frameOf(bounds: Bounds) {
  const [cx, , cz] = toWorld({ x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2, z: 0 });
  const [w] = toWorld({ x: bounds.widthMm, y: 0, z: 0 });
  const [d] = toWorld({ x: bounds.heightMm, y: 0, z: 0 });
  const diag = Math.max(4, Math.hypot(w, d));
  return { cx, cz, diag };
}

/** The longest frame step the fade takes: after an idle spell the first frame's delta is the whole
 *  spell, and the fade would be a cut. */
const MAX_FADE_DT_S = 0.05;

/** The scene a sky environment is baked from: the dome (the live sky's own material, so it is the sky
 *  on screen) and a disc of the mood's ground colour under it — the floor a sunset is reflected over.
 *  Inside the PMREM's cube camera's far plane. */
function skyEnvScene(sky: ShaderMaterial): { scene: Scene; ground: MeshBasicMaterial; dispose: () => void } {
  const scene = new Scene();
  const domeGeometry = new SphereGeometry(50, 24, 12);
  scene.add(new Mesh(domeGeometry, sky));
  const discGeometry = new CircleGeometry(400, 48);
  const ground = new MeshBasicMaterial({ color: "#808080", side: DoubleSide });
  const disc = new Mesh(discGeometry, ground);
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = -1.6;
  scene.add(disc);
  return {
    scene,
    ground,
    dispose: () => {
      domeGeometry.dispose();
      discGeometry.dispose();
      ground.dispose();
    },
  };
}

export function SceneLights({
  mood,
  bounds,
  roofedMm,
  roofs = NO_ROOFS,
  shadows,
  fineShadows = false,
  stillShadows = false,
  fogScale = 1,
  sky: withSky = true,
  fog: withFog = true,
  skyEnvironment = true,
  lockRef,
  hall = null,
}: {
  mood: Mood;
  bounds: Bounds;
  roofedMm: number | null;
  /** The plan's roofed zones (light-rig.ts roofsOf): where the camera stands under a roof, the rig is
   *  the house light. None = always the sky's light. */
  roofs?: Roof[];
  shadows: boolean;
  /** A map twice as fine: a hall's hard lamps throw a chair's legs, not a blot. */
  fineShadows?: boolean;
  /** The shadow map is drawn again only when something other than the camera changed (a light computer,
   *  device.ts): the sun does not move with the camera, so a turn draws the same map every frame. While
   *  the export holds the rig it is drawn every frame, as on any machine. */
  stillShadows?: boolean;
  /** Under 1 the fog closes in (a phone hides the far venue sooner). */
  fogScale?: number;
  /** False: no sky dome — the shape editor's side views draw the room over the canvas's own ground
   *  (components/scene/ortho-underlay.tsx), and a dome would paint over it. Fixed per viewer. With no
   *  dome there is no sky to reflect either: the studio box. */
  sky?: boolean;
  /** False: no fog — an orthographic camera 15 m out would fog the item it is looking at. Fixed per
   *  viewer (a fog toggled at run time recompiles every lit program). */
  fog?: boolean;
  /** False: the studio box outdoors too — a product's own room (the catalog's dialogs and editor),
   *  tuned against the suppliers' studio photographs. Fixed per viewer. */
  skyEnvironment?: boolean;
  /** Filled with the rig's lock while mounted (the viewer's handle: the export's camera). */
  lockRef?: MutableRefObject<RigLock | null>;
  /** An event's room is lit as an event is (./room-light.ts): its levels follow the rig. null = it is not. */
  hall?: RoomLight | null;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const get = useThree((s) => s.get);
  // A product's own room (no sky reflected: the catalog's dialog and editor) is lit as a product photo.
  const rig = rigOf(mood, !skyEnvironment, hall !== null);
  const { cx, cz, diag } = frameOf(bounds);
  const sunRef = useRef<DirectionalLight>(null);
  const skyFillRef = useRef<HemisphereLight>(null);
  const interiorRef = useRef<HemisphereLight>(null);
  const boundsKey = `${bounds.minX},${bounds.minY},${bounds.maxX},${bounds.maxY}`;
  const distance = diag + 10;

  // The dome always shows the SUN where the sun stands, whatever the rig is lighting the room with: a
  // window in a hall shows the evening sky, not a sun overhead.
  const outdoorToLight = useMemo(() => {
    const d = toLightPlan(rig.sun.elevationDeg);
    return new Vector3(d.x, d.z, d.y).normalize();
  }, [rig.sun.elevationDeg]);

  const sky = useMemo(() => skyMaterial(), []);
  useEffect(() => () => sky.dispose(), [sky]);

  // The two environments: the studio box (always — under a roof), and the mood's own sky (outdoors,
  // when this viewer has a sky and the mood reflects it). The sky is baked again on a mood change.
  const room = useMemo(() => bakeRoom(gl), [gl]);
  useEffect(() => () => room.dispose(), [room]);
  const envScene = useMemo(() => skyEnvScene(sky), [sky]);
  useEffect(() => () => envScene.dispose(), [envScene]);
  const wantsSky = withSky && skyEnvironment && rig.skyEnvironment !== null;
  const skyEnv = useMemo(() => {
    if (!wantsSky) return null;
    paintSky(sky, rig, outdoorToLight);
    envScene.ground.color.set(rig.ground);
    return bakeSky(gl, envScene);
  }, [wantsSky, sky, rig, outdoorToLight, envScene, gl]);
  useEffect(() => () => skyEnv?.dispose(), [skyEnv]);

  // Where the rig stands (0 = the sky's light, 1 = the house light), where it is fading to, and
  // whether another camera holds it (the export).
  // `fit`: the live camera's fitted shadow box (null = the plan-wide one), set on settle and dropped on
  // the first frame the camera leaves `fitPose`; `top`: the tallest thing, read once per built scene;
  // `target` is the live camera's last answer, the aerial view's hysteresis (light-rig.ts indoorTarget).
  const state = useRef({
    t: 0,
    locked: false,
    ceilingsCast: null as boolean | null,
    fit: null as { room: FitBox; seen: FitBox } | null,
    fitPose: { p: new Vector3(), q: new Quaternion() },
    drawn: { p: new Vector3(), q: new Quaternion() },
    top: null as number | null,
    target: undefined as 0 | 1 | undefined,
  });

  /** The light along the rig's direction: aimed at what the settled camera sees, its shadow camera
   *  fitted to that — or at the plan's centre, its shadow camera over the whole plan. */
  const place = (light: DirectionalLight, toLight: Vector3) => {
    const fit = state.current.fit;
    if (fit) {
      fitLight(light, toLight, fit.room, fit.seen);
      return;
    }
    light.target.position.set(cx, 0, cz);
    light.target.updateMatrixWorld();
    light.position.set(cx, 0, cz).addScaledVector(toLight, distance);
    const cam = light.shadow.camera;
    const half = diag / 2 + 1;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = 0.1;
    cam.far = distance * 2 + diag;
    cam.updateProjectionMatrix();
    light.shadow.needsUpdate = true;
  };

  /** Write the rig at `t` onto the lights, the environment and the ceilings. Uniforms and flags only —
   *  nothing is added, removed or recompiled. */
  const apply = (t: number) => {
    const b = blendRig(rig, t);
    const light = sunRef.current;
    if (light) {
      const d = toLightPlan(b.elevationDeg);
      place(light, scratchToLight.set(d.x, d.z, d.y).normalize());
      light.color.set(b.colour);
      light.intensity = b.intensity;
      light.shadow.needsUpdate = true;
      hall?.set(roomLevelsAt(mood, t), scratchToLight);
    }
    if (skyFillRef.current) skyFillRef.current.intensity = b.skyHemisphere;
    const env = b.useSky && skyEnv ? skyEnv : room;
    // eslint-disable-next-line react-hooks/immutability -- three.js scene state is written by the rig; that is how R3F works
    scene.environment = env.texture;
    scene.environmentIntensity = b.environmentIntensity;
    const s = state.current;
    if (s.ceilingsCast !== b.ceilingsCast) {
      s.ceilingsCast = b.ceilingsCast;
      scene.traverse((o) => {
        if (o.userData.roof) o.castShadow = b.ceilingsCast;
      });
    }
  };
  const applyRef = useRef(apply);
  // eslint-disable-next-line react-hooks/refs -- the "latest value" ref the frame callback reads; deliberate
  applyRef.current = apply;

  /** The settled live camera's fit: what it sees out to LIVE_REACH_M past where it looks
   *  (shadow-fit.ts), or the plan-wide fit when that gains nothing. Never per frame. */
  const refit = (camera: Camera) => {
    const s = state.current;
    const light = sunRef.current;
    // No shadow map (MODEST, a touch laptop): nothing to fit, but the rig is still written — the
    // lock's release relies on this to put the live camera's light back after an export.
    if (!shadows || !light) {
      s.fit = null;
      applyRef.current(s.t);
      return;
    }
    if (s.top === null) s.top = sceneTop(scene);
    const room = roomBox(bounds, s.top);
    const seen = liveSeen(camera, room);
    // Kept only when it is tighter than the plan-wide fit, in the light's own view.
    const toLight = light.position.clone().sub(light.target.position).normalize();
    s.fit = seen && fitGains(fitPlacement(toLight, room, seen).bounds, diag + 2) ? { room, seen } : null;
    s.fitPose.p.copy(camera.position);
    s.fitPose.q.copy(camera.quaternion);
    applyRef.current(s.t);
  };
  const refitRef = useRef(refit);
  // eslint-disable-next-line react-hooks/refs -- the "latest value" ref the settle and the lock read; deliberate
  refitRef.current = refit;

  /** Where `camera` wants the rig: 1 under a roof (or looking down into one from above it), else 0. */
  const targetFor = (camera: Camera, prev?: 0 | 1): 0 | 1 => {
    if (!withSky || roofs.length === 0) return 0;
    const p = camera.position;
    const f = camera.getWorldDirection(scratchDir);
    return indoorTarget(fromWorld(p.x, p.y, p.z), { x: f.x, y: f.z, z: f.y }, roofs, prev);
  };
  const targetRef = useRef(targetFor);
  // eslint-disable-next-line react-hooks/refs -- the "latest value" ref the frame callback reads; deliberate
  targetRef.current = targetFor;

  // A rebuilt scene may stand taller: its top is read again at the next fit. Before the effect below.
  useLayoutEffect(() => {
    state.current.top = null;
  }, [bounds]);

  // Before the frame (layout), and before FrameGate compiles (its layout effect runs after this one):
  // the environment is part of every lit program. A new scene, mood or frame: the rig stands where
  // the camera stands, at once — a cut is right when the whole room changes.
  useLayoutEffect(() => {
    const light = sunRef.current;
    if (light) {
      light.shadow.mapSize.setScalar(fineShadows ? 2 * SHADOW_MAP : SHADOW_MAP);
      light.shadow.bias = -0.0005;
      light.shadow.normalBias = 0.02;
    }
    paintSky(sky, rig, outdoorToLight);
    const s = state.current;
    // Forget the ceilings' flag, so apply() walks the scene again: a new scene's ceilings mount casting.
    // `roofs` is derived from the same `scene` SceneNodes draws its bodies from (scene-viewer.tsx), so
    // every remount of a ceiling comes with a new `roofs` and runs this effect after the meshes exist.
    s.ceilingsCast = null;
    if (!s.locked) s.t = s.target = targetRef.current(get().camera);
    // A new frame or mood on a camera that is not moving (so no settle will come): its fit made again
    // over the new bounds, at once.
    if (s.fit && !s.locked) refitRef.current(get().camera);
    else applyRef.current(s.t);
    invalidate();
    // boundsKey stands in for the four numbers.
  }, [sky, rig, outdoorToLight, diag, distance, cx, cz, boundsKey, shadows, fineShadows, roofs, skyEnv, room, hall, get, invalidate]);

  useLayoutEffect(
    () => () => {
      if (scene.environment === room.texture || scene.environment === skyEnv?.texture) scene.environment = null;
    },
    [scene, room, skyEnv],
  );

  // Every drawn frame: the camera may have walked under a roof or out from under one. The fade asks
  // for its own frames until it is done; a still camera costs a point-in-polygon per frame drawn.
  useFrame((_, delta) => {
    const s = state.current;
    if (s.locked) return;
    const camera = get().camera;
    // Frames are on demand: one drawn with the camera where the last one had it was asked for by a change
    // in the room, a picture arriving or a settle (what is near is drawn finer), so its shadows may differ.
    if (stillShadows && sunRef.current) {
      if (s.drawn.p.equals(camera.position) && s.drawn.q.equals(camera.quaternion)) sunRef.current.shadow.needsUpdate = true;
      s.drawn.p.copy(camera.position);
      s.drawn.q.copy(camera.quaternion);
    }
    // The camera moved off the pose its fit was made for: the plan-wide fit, at once, until it settles
    // again (a fitted box would leave what the camera turns to without shadows).
    if (s.fit && !(s.fitPose.p.equals(camera.position) && s.fitPose.q.equals(camera.quaternion))) {
      s.fit = null;
      applyRef.current(s.t);
    }
    const target = targetRef.current(camera, s.target);
    s.target = target;
    if (s.t === target) return;
    s.t = fadeStep(s.t, target, Math.min(delta, MAX_FADE_DT_S));
    applyRef.current(s.t);
    invalidate();
  });

  useCameraSettle((camera) => {
    if (state.current.locked || !shadows) return;
    refitRef.current(camera);
    invalidate();
  });

  // Here and in the lock: another renderer keeps its own idea of whether the map is drawn.
  const ownShadows = (light: DirectionalLight | null) => {
    if (!light) return;
    light.shadow.autoUpdate = !stillShadows || state.current.locked;
    light.shadow.needsUpdate = true;
  };
  useLayoutEffect(() => {
    ownShadows(sunRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the function is this render's; only the flag matters
  }, [stillShadows]);

  const wantsSkyRef = useRef(wantsSky);
  // eslint-disable-next-line react-hooks/refs -- the "latest value" ref the lock reads; deliberate
  wantsSkyRef.current = wantsSky;
  useEffect(() => {
    if (!lockRef) return;
    lockRef.current = (camera, fadeS) => {
      const s = state.current;
      const live = camera === null;
      const held = s.locked;
      s.locked = !live;
      ownShadows(sunRef.current);
      const at = targetRef.current(camera ?? get().camera);
      // A video's next frame fades as the live view does (EVE-109: no cut in the light at a doorway).
      s.t = !live && held && fadeS !== undefined ? fadeStep(s.t, at, Math.min(fadeS, MAX_FADE_DT_S)) : at;
      // Another camera draws with the plan-wide fit (a still fits its own, export/renderer.ts); back to
      // the live camera, its own fit at once — it has not moved, so no settle would come.
      if (live) {
        s.target = at;
        refitRef.current(get().camera);
      } else {
        s.fit = null;
        applyRef.current(s.t);
      }
      if (live) invalidate();
      const indoor = s.t >= 0.5;
      const sun = sunRef.current;
      const fills = [skyFillRef.current, interiorRef.current].filter((f): f is HemisphereLight => f !== null);
      const moodSky = wantsSkyRef.current ? { scene: envScene.scene, key: mood } : null;
      return { indoor, sky: indoor ? null : moodSky, moodSky, lights: sun ? { sun, fills } : null };
    };
    return () => {
      lockRef.current = null;
    };
  });

  useEffect(() => {
    invalidate();
  }, [mood, fogScale, invalidate]);

  // Exposure per mood: an evening hall is bright where the candles are, not dimmer overall.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- three.js renderer state is set in an effect; that is how R3F works
    gl.toneMappingExposure = rig.exposure;
    invalidate();
  }, [gl, rig.exposure, invalidate]);

  const scale = Math.max(0.2, fogScale);
  // The studio's floor melts into its backdrop a few metres behind the piece: no line where they meet.
  const fogNear = mood === "studio" ? diag * 1.3 + 2 : (diag + 10) * scale;
  const fogFar = mood === "studio" ? fogNear + 3 : fogNear + Math.max(80, diag * 4) * scale;

  return (
    <>
      <hemisphereLight ref={skyFillRef} color={rig.sky} groundColor={rig.ground} />
      {roofedMm !== null && <hemisphereLight ref={interiorRef} color={rig.interior.colour} groundColor="#2a2018" intensity={rig.interior.intensity} />}
      {/* The sun, the moon at night, the house light under a roof: ONE light, whatever it stands for
          (the light count never changes — EmitterLights says why). Its position, colour and
          intensity are the rig's (apply). */}
      <directionalLight ref={sunRef} castShadow={shadows} />
      {/* Last of the opaque pass, on the far plane: only the pixels nothing else covered run the sky
          shader. noPick: a double-click focus (scene-camera.tsx) looks through it to the floor. */}
      {withSky && (
        <mesh position={[cx, 0, cz]} frustumCulled={false} material={sky} userData={{ noPick: true }} renderOrder={1000} onBeforeRender={skyThroughGlass} onAfterRender={skyDrawn}>
          <sphereGeometry args={[SKY_RADIUS_M, 24, 12]} />
        </mesh>
      )}
      {withFog && <fog attach="fog" args={[rig.fog, fogNear, fogFar]} />}
    </>
  );
}

const NO_ROOFS: Roof[] = [];
const scratchDir = new Vector3();
const scratchToLight = new Vector3();

// --- the emitters' real lights --------------------------------------------------------------------

const HALL_POINTS = 0.1;

interface Placed {
  node: EmitterNode;
  /** World metres. */
  position: Vector3;
  radiusM: number;
  lamp: boolean;
}

/** How a re-aim of the pool is asked: `invalidate: false` writes the lights and asks the live root
 *  for no frame. */
export interface AssignOpts {
  invalidate?: boolean;
}

/** `count` point lights for the nearest emitters (lamps and bulbs before candles), re-picked at
 *  every camera settle; none by day, and none at all when `count` is 0 (a phone). */
export function EmitterLights({
  emitters,
  mood,
  count,
  hall = false,
  relightRef,
}: {
  emitters: EmitterNode[];
  mood: Mood;
  count: number;
  /** The room's own light map holds what these emitters throw (./room-light.ts): here only what shines off glass and metal is left. */
  hall?: boolean;
  /** Filled with `assign` while mounted — the viewer's handle lets another camera (the export's)
   *  aim the pool, without redrawing the live view (`{ invalidate: false }`). Absent = nothing is
   *  exposed. */
  relightRef?: MutableRefObject<((camera: Camera, opts?: AssignOpts) => void) | null>;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  const lights = useRef<(PointLight | null)[]>([]);
  const factor = LIGHT_BY_MOOD[mood] * (hall ? HALL_POINTS : 1);
  // The pool is mounted whatever the mood and lights go DARK rather than invisible: three counts the
  // visible lights into every material's shader, so a mood switch that changed the count recompiled
  // the whole room (seen headless on 2026-10-23: a 30 s frame) and hitches on a real GPU.
  // For the same reason the pool is the profile's FULL size whenever there is anything to light —
  // never one light per candle: sized `min(count, candles)`, every event with its own candle count
  // compiled the whole room afresh (plan A at 9 lights: 5.3 s frozen; at 11: 6.0 s; 2026-10-27). So
  // a machine compiles two sets at most — with the pool and without — and keeps them in its cache.
  const n = emitters.length > 0 ? Math.max(0, count) : 0;

  const placed = useMemo<Placed[]>(
    () =>
      emitters.filter((node) => !node.glowOnly).map((node) => {
        const [x, y, z] = toWorld(node.at);
        const [radiusM] = toWorld({ x: node.radiusMm, y: 0, z: 0 });
        return { node, position: new Vector3(x, y, z), radiusM, lamp: node.strength >= LAMP_CLASS };
      }),
    [emitters],
  );

  // `invalidate: false` — another renderer draws this frame (the export's): the live root is not
  // asked for a frame of its own per export frame.
  const assign = (camera: Camera, opts?: AssignOpts) => {
    if (n === 0) return;
    const eye = camera.position;
    const chosen = pickLit(
      placed.map((p, index) => ({ index, lamp: p.lamp, distance: p.position.distanceToSquared(eye) })),
      n,
    );
    let changed = false;
    for (let i = 0; i < n; i++) {
      const light = lights.current[i];
      if (!light) continue;
      const pick = chosen[i] === undefined ? null : placed[chosen[i]];
      if (!pick) {
        if (light.intensity !== 0) changed = true;
        light.intensity = 0;
        continue;
      }
      const intensity = intensityOf(pick.node.strength) * factor * (mood === "studio" ? closeLampShare(pick.radiusM) : 1);
      if (!light.position.equals(pick.position) || light.intensity !== intensity) changed = true;
      light.position.copy(pick.position);
      light.color.set(pick.node.colour);
      light.intensity = intensity;
      light.distance = lightDistanceM(pick.radiusM);
    }
    if (changed && opts?.invalidate !== false) invalidate();
  };
  const assignRef = useRef(assign);
  // eslint-disable-next-line react-hooks/refs -- the "latest value" ref the frame callback reads; deliberate
  assignRef.current = assign;

  useCameraSettle((camera) => assignRef.current(camera));
  useEffect(() => {
    if (!relightRef) return;
    relightRef.current = (camera, opts) => assignRef.current(camera, opts);
    return () => {
      relightRef.current = null;
    };
  }, [relightRef]);
  // A new emitter list, mood or pool: re-aim against the camera where it stands.
  useLayoutEffect(() => {
    assignRef.current(get().camera);
  }, [placed, factor, n, get]);

  return (
    <>
      {Array.from({ length: n }, (_, i) => (
        <pointLight
          key={i}
          ref={(light) => {
            lights.current[i] = light;
          }}
          decay={2}
          castShadow={false}
        />
      ))}
    </>
  );
}
