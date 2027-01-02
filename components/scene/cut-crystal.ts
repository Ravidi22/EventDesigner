// CUT CRYSTAL and what METAL reflects at night (docs/decisions/scene-3d.md "Cut crystal and gold").
//
// Crystal sparkles by CONTRAST: a facet shows either a lamp or the dark beside it. The studio box the
// rest of the room reflects (./environment.ts) is bright all round, so a bead in it was milk and gold was
// yellow plastic. Both read ONE map here instead: a dark hall with small, very bright lamps. It is a
// plain texture, not a render target, because the export draws these materials on a context of its own.
//
// A bead is drawn unlit and opaque: the light it shows is the map's, bent through it and split a little
// by colour. No light, no sorting, no transmission pass; one program for every bead of every colour.
import { Color, CustomBlending, DataTexture, DataUtils, DoubleSide, EquirectangularReflectionMapping, FrontSide, HalfFloatType, LinearFilter, MeshBasicMaterial, type MeshStandardMaterial, OneFactor, OneMinusSrcAlphaFactor, RepeatWrapping, RGBAFormat } from "three";
import type { MaterialRef, Mood } from "@/lib/scene/types";
import { seeThrough } from "./scene-rules";

/** 1024 across, so three bakes it for metal at the size of the room's own environment: no new program. */
const W = 1024;
const H = 512;

type Lamp = { u: number; v: number; w: number; h: number; rgb: [number, number, number] };

/** The hall's lamps, in shares of the map (v 0 the floor, 1 straight up). */
function lamps(): Lamp[] {
  const out: Lamp[] = [];
  const add = (u: number, v: number, w: number, h: number, c: [number, number, number], s: number) => out.push({ u, v, w, h, rgb: [c[0] * s, c[1] * s, c[2] * s] });
  for (let k = 0; k < 9; k++) add((k + 0.5) / 9, 0.4 + 0.05 * (k % 2), 0.024, 0.1, k % 3 ? [0.86, 0.94, 1] : [1, 0.8, 0.55], 5);
  for (let k = 0; k < 12; k++) add((k + 0.2) / 12, 0.66 + 0.05 * (k % 3), 0.018, 0.034, [1, 0.94, 0.86], 24);
  for (let k = 0; k < 10; k++) add((k * 0.382) % 1, 0.5 + 0.04 * Math.sin(k * 5), 0.009, 0.018, [1, 0.62, 0.28], 20);
  return out;
}

/** What lies behind the lamps at a height (0 the floor, 1 straight up): for crystal, the dark. */
const dark = (up: number): [number, number, number] => {
  const k = up < 0.5 ? 0.05 + 0.03 * up : 0.05;
  return [k, k * 1.02, k * 1.12];
};
/** …and for metal a room in lamplight: a dim floor, warm walls brightest at eye level, a soft ceiling. Against the
 *  dark alone polished gold was mustard between its glints (2027-01-01). */
const room = (up: number): [number, number, number] => {
  const wall = Math.exp(-(((up - 0.56) / 0.13) ** 2));
  const top = up > 0.72 ? 0.16 * Math.min(1, (up - 0.72) / 0.1) : 0;
  const k = 0.055 + 0.62 * wall + top;
  return [k, k * (1 - 0.13 * wall), k * (1.02 - 0.3 * wall)];
};

let shared: DataTexture | null = null;
let sharedRoom: DataTexture | null = null;
/** The dark hall, made once a page and never let go: every viewer's crystal reads it. */
export const lampHall = (): DataTexture => (shared ??= hall(dark));
/** The lamplit room every metal reflects. */
export const metalRoom = (): DataTexture => (sharedRoom ??= hall(room));
function hall(behind: (up: number) => [number, number, number]): DataTexture {
  const data = new Uint16Array(W * H * 4);
  const half = DataUtils.toHalfFloat;
  const one = half(1);
  for (let y = 0; y < H; y++) {
    const up = (y + 0.5) / H;
    const [r, g, b] = behind(up).map(half);
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = one;
    }
  }
  for (const l of lamps()) {
    const rgb = l.rgb.map(half);
    for (let y = Math.round((l.v - l.h / 2) * H); y < (l.v + l.h / 2) * H; y++)
      for (let x = Math.round((l.u - l.w / 2) * W); x < (l.u + l.w / 2) * W; x++) {
        const o = (y * W + (((x % W) + W) % W)) * 4;
        for (let c = 0; c < 3; c++) data[o + c] = rgb[c];
      }
  }
  const t = new DataTexture(data, W, H, RGBAFormat, HalfFloatType);
  t.mapping = EquirectangularReflectionMapping;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.wrapS = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** A bead by mood: how strong its lamps are, and the plain light of the room it passes. By day the
 *  room itself is bright, so a facet that misses a lamp is clear and pale, not dark. */
export const CUT_BY_MOOD: Record<Mood, { lamps: number; air: number }> = {
  day: { lamps: 0.75, air: 1.1 },
  evening: { lamps: 1, air: 0.95 },
  night: { lamps: 1, air: 0.6 },
  studio: { lamps: 1, air: 0.62 },
};
/** Whether metal reflects the hall of lamps, by mood. By day it reflects the room it always did. */
export const LAMPLIT_METAL: Record<Mood, boolean> = { day: false, evening: true, night: true, studio: true };

/** Metal under lamps: the hall in it, and no paint under the reflection. By day, as it always was. */
export function lampMetal(m: MeshStandardMaterial, lit: boolean): void {
  m.userData.dayMetal ??= { metalness: m.metalness, envMapIntensity: m.envMapIntensity };
  const day = m.userData.dayMetal as { metalness: number; envMapIntensity: number };
  m.envMap = lit ? metalRoom() : null;
  m.metalness = lit ? 1 : day.metalness;
  m.envMapIntensity = lit ? ((m.userData.lamps as number | undefined) ?? 1) : day.envMapIntensity;
}

const VERTEX_ANCHOR = "#include <fog_vertex>";
const FRAGMENT_ANCHOR = "#include <opaque_fragment>";

const VERTEX = `
  mat4 gemM = modelMatrix;
  #ifdef USE_INSTANCING
    gemM = modelMatrix * instanceMatrix;
  #endif
  vGemW = ( gemM * vec4( transformed, 1.0 ) ).xyz;
  vGemC = gemM[ 3 ].xyz;
  vGemSeed = fract( dot( vGemC, vec3( 91.7, 57.3, 33.1 ) ) );`;

const FRAGMENT = `
  vec3 gemN = normalize( cross( dFdx( vGemW ), dFdy( vGemW ) ) );
  vec3 gemV = normalize( vGemW - cameraPosition );
  if ( dot( gemN, gemV ) > 0.0 ) gemN = - gemN;
  float gemF = 0.05 + 0.95 * pow( 1.0 + dot( gemN, gemV ), 5.0 );
  vec3 gemQ = ( vGemW - vGemC ) / max( length( vGemW - vGemC ), 1e-5 );
  vec3 gemT = refract( gemV, gemN, 0.631 );
  // The facet on the far side that the ray meets: snapped, so it changes in steps as the eye moves.
  vec3 gemK = normalize( floor( ( gemQ - gemT * 1.3 ) * 3.0 + 0.5 ) + vec3( 0.13, 0.21, 0.07 ) * ( 0.5 + vGemSeed ) );
  vec3 gemB = reflect( gemT, - gemK );
  vec3 gemO1 = refract( gemB, - gemN, 1.52 );
  vec3 gemO2 = refract( gemB, - gemN, 1.6 );
  if ( dot( gemO1, gemO1 ) < 0.1 ) gemO1 = gemB;
  if ( dot( gemO2, gemO2 ) < 0.1 ) gemO2 = gemB;
  vec3 gemA = gemHall( gemO1 );
  vec3 gemE = gemHall( gemO2 );
  vec3 gemS = vec3( gemA.r, mix( gemA.g, gemE.g, 0.5 ), gemE.b ) * 0.55 + gemHall( mix( gemV, gemT, 0.8 ) + gemK * 0.55 ) * 0.5;
  gemS = gemS * mix( 0.6, 1.45, smoothstep( 0.02, 0.45, dot( gemS, vec3( 0.33 ) ) ) ) * gemLamps;
  // The air of the room through it, a little warm, and shaded facet by facet.
  float gemL = abs( gemK.y * 0.7 + gemK.x * 0.5 - gemN.y * 0.3 );
  gemS += gemAir * ( vec3( 1.0, 0.97, 0.92 ) * ( 0.2 + 2.3 * gemL * gemL ) + vec3( 1.0, 0.6, 0.26 ) * smoothstep( 0.62, 0.9, dot( gemK, normalize( vec3( sin( vGemSeed * 40.0 ), 0.5, cos( vGemSeed * 40.0 ) ) ) ) ) );
  outgoingLight = diffuseColor.rgb * gemS * ( 1.0 - gemF ) + gemHall( reflect( gemV, gemN ) ) * gemLamps * ( gemF + 0.03 );
  ${FRAGMENT_ANCHOR}`;

/** The hall, looked up along a direction. */
const HALL_GLSL =
  "uniform sampler2D gemMap;\nuniform float gemLamps;\nuniform float gemAir;\n" +
  "vec3 gemHall( vec3 d ) { d = normalize( d ); return texture2D( gemMap, vec2( atan( d.z, d.x ) * 0.15915494 + 0.5, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.31830989 + 0.5 ) ).rgb; }\n";

/** The basic shader with the bead's light written in; null when three no longer has the anchors. */
export function withCutCrystal(vertexShader: string, fragmentShader: string): { vertexShader: string; fragmentShader: string } | null {
  if (!vertexShader.includes(VERTEX_ANCHOR) || !fragmentShader.includes(FRAGMENT_ANCHOR)) return null;
  const varyings = "varying vec3 vGemW;\nvarying vec3 vGemC;\nvarying float vGemSeed;\n";
  return {
    vertexShader: varyings + vertexShader.replace(VERTEX_ANCHOR, `${VERTEX_ANCHOR}${VERTEX}`),
    fragmentShader:
      varyings +
      HALL_GLSL +
      fragmentShader.replace(FRAGMENT_ANCHOR, FRAGMENT),
  };
}

/** The level every bead of one viewer shares (MaterialCache.setMood writes it: uniforms, no recompile). */
export interface CutLevel {
  lamps: { value: number };
  air: { value: number };
}
export const cutLevel = (mood: Mood): CutLevel => ({ lamps: { value: CUT_BY_MOOD[mood].lamps }, air: { value: CUT_BY_MOOD[mood].air } });

export function cutCrystal(colour: string, level: CutLevel): MeshBasicMaterial {
  const mat = new MeshBasicMaterial({ color: new Color(colour) });
  mat.onBeforeCompile = (shader) => {
    const patched = withCutCrystal(shader.vertexShader, shader.fragmentShader);
    if (!patched) {
      if (process.env.NODE_ENV !== "production") console.warn("cut-crystal: three's basic shader has moved its anchors - crystal beads draw as plain white");
      return;
    }
    shader.uniforms.gemMap = { value: lampHall() };
    shader.uniforms.gemLamps = level.lamps;
    shader.uniforms.gemAir = level.air;
    Object.assign(shader, patched);
  };
  mat.customProgramCacheKey = () => "cut-crystal";
  return mat;
}

// ── a pressed or cut VESSEL: a crystal vase, a glass candlestick ────────────────────────────────────
// Seen through, so what stands in it shows, and read by its light: a rib throws a lamp as a thin bright
// line, and the glass thickens to grey toward its outline. It adds that light over what is behind it
// (premultiplied: a lamp in the glass is as bright as the lamp), with no transmission pass, so an
// event's tables wear it as well as the product's own room. The grey sheet it replaces was one even
// milk; transmission kept the walls clear and lost the ribs.

/** The glass by mood: how strong its lamps are, how bright its thick outline stands, and how much a rib
 *  shades what is behind it. In a bright room clear glass is read by its dark lines, at night by its lit ones. */
export const VESSEL_BY_MOOD: Record<Mood, { lamps: number; edge: number; shade: number }> = {
  day: { lamps: 0.42, edge: 0.4, shade: 0.75 },
  evening: { lamps: 1, edge: 0.8, shade: 0.4 },
  night: { lamps: 0.9, edge: 0.5, shade: 0.4 },
  studio: { lamps: 1, edge: 0.72, shade: 0.4 },
};
/** The level every vessel of one viewer shares: uniforms, so a mood recompiles nothing. */
export interface VesselLevel {
  lamps: { value: number };
  edge: { value: number };
  shade: { value: number };
}
export const vesselLevel = (mood: Mood): VesselLevel => ({ lamps: { value: VESSEL_BY_MOOD[mood].lamps }, edge: { value: VESSEL_BY_MOOD[mood].edge }, shade: { value: VESSEL_BY_MOOD[mood].shade } });

const VESSEL_VERTEX = `
  vec3 gemO = normal;
  #ifdef USE_INSTANCING
    gemO = mat3( instanceMatrix ) * gemO;
  #endif
  vGemN = mat3( modelMatrix ) * gemO;
  vec4 gemP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    gemP = instanceMatrix * gemP;
  #endif
  vGemW = ( modelMatrix * gemP ).xyz;`;

/** The lamps as a ribbed wall draws them: soft upright strips round the hall, warm and cool, a line down
 *  a rib each. Smooth, so a coarse wall's shading does not break them up as a small hard lamp would. */
const STRIPS_GLSL = `vec3 gemStrips( vec3 d ) {
  float a = atan( d.z, d.x );
  float n = pow( 0.5 + 0.5 * cos( a * 9.0 + 0.8 * sin( a * 2.0 ) ), 9.0 );
  float w = pow( 0.5 + 0.5 * cos( a * 5.0 - 1.3 ), 26.0 );
  return ( vec3( 0.9, 0.96, 1.0 ) * n * 1.1 + vec3( 1.0, 0.84, 0.64 ) * w * 1.7 + 0.02 ) * ( 0.4 + 0.6 * smoothstep( -0.7, 0.4, normalize( d ).y ) );
}
`;

const VESSEL_FRAGMENT = `
  vec3 gemN = normalize( vGemN );
  vec3 gemV = normalize( vGemW - cameraPosition );
  if ( dot( gemN, gemV ) > 0.0 ) gemN = - gemN;
  float gemC = clamp( - dot( gemN, gemV ), 0.0, 1.0 );
  float gemF = 0.045 + 0.955 * pow( 1.0 - gemC, 5.0 );
  // The wall bends what it passes twice, once at each face, so a rib sweeps the hall across its width.
  vec3 gemT = refract( gemV, gemN, 0.64 );
  vec3 gemU = normalize( gemT - gemN * ( 1.0 - gemC ) * 1.6 );
  vec3 gemI = gemStrips( gemU );
  vec3 gemS = gemStrips( reflect( gemV, gemN ) ) * ( gemF * 1.4 + 0.07 ) + vec3( gemI.rg, gemStrips( gemU + gemN * 0.05 ).b ) * mix( 0.17, 0.5, 1.0 - gemC );
  // A blown wall is too thin to bend much: its middle passes the room as it is, its outline holds the light.
  float gemW = mix( 1.0, 0.06 + 0.75 * pow( 1.0 - gemC, 2.2 ), gemThin );
  // …and only so much of it: at a cut wall's evening level forty drinking glasses are forty lamps.
  float gemQ = mix( 1.0, min( 1.0, 0.5 / max( 0.01, gemLamps ) ), gemThin );
  // Far off, a whole rib falls within one pixel: it is then as bright as its average, never as its brightest line.
  float gemFar = 1.0 - 0.72 * smoothstep( 0.3, 1.1, length( fwidth( vGemN ) ) );
  gemS *= gemLamps * gemW * gemQ * gemFar;
  float gemR = smoothstep( 0.25, 1.0, 1.0 - gemC );
  float gemB = 0.02 + 0.4 * gemR * gemR * gemR * gemFar;
  outgoingLight = diffuseColor.rgb * ( gemS + gemAir * gemQ * gemB );
  // Where a rib shows the dark between two lamps it hides a little of what is behind it.
  diffuseColor.a = clamp( gemB * 0.8 + dot( gemS, vec3( 0.3 ) ) + gemShade * mix( 1.0, 0.55, gemThin ) * ( 1.0 - gemC ) * ( 1.0 - min( 1.0, gemI.g * 2.0 ) ), 0.0, 0.96 );
  ${FRAGMENT_ANCHOR}`;

/** A see-through crystal vessel or a solid clear-glass piece, as the row's Material says (GlassKind). */
export const isCutVessel = (ref: MaterialRef): boolean => (ref.kind === "crystal" || (ref.kind === "glass" && !!ref.thin)) && (ref.glass === "clear-wall" || ref.glass === "clear-solid" || ref.glass === "tinted") && !ref.pattern && seeThrough(ref);

export function cutVessel(ref: MaterialRef, level: VesselLevel): MeshBasicMaterial {
  const mat = new MeshBasicMaterial({ color: new Color(ref.colour), transparent: true, depthWrite: false, fog: false, side: ref.twoSided ? DoubleSide : FrontSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
  mat.onBeforeCompile = (shader) => {
    const { vertexShader: v, fragmentShader: f } = shader;
    if (!v.includes(VERTEX_ANCHOR) || !f.includes(FRAGMENT_ANCHOR)) return;
    const varyings = "varying vec3 vGemW;\nvarying vec3 vGemN;\n";
    shader.uniforms.gemLamps = level.lamps;
    shader.uniforms.gemAir = level.edge;
    shader.uniforms.gemShade = level.shade;
    shader.uniforms.gemThin = { value: ref.thin ? 1 : 0 };
    shader.vertexShader = varyings + v.replace(VERTEX_ANCHOR, `${VERTEX_ANCHOR}${VESSEL_VERTEX}`);
    shader.fragmentShader = varyings + "uniform float gemLamps;\nuniform float gemAir;\nuniform float gemShade;\nuniform float gemThin;\n" + STRIPS_GLSL + f.replace(FRAGMENT_ANCHOR, VESSEL_FRAGMENT);
  };
  mat.customProgramCacheKey = () => "cut-vessel";
  return mat;
}
