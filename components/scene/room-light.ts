// A hall lit as an event is lit (docs/decisions/scene-3d.md "A hall is lit as an event is lit"): the ceiling's
// lamps focused on the tables and dark between them, every candle and lamp warming what stands near it, and
// lamps grazing the walls from above.
//
// None of it is a light of three's. A light more is a program more for every material and is paid per pixel
// once for each: eight of them lit eight candles of nine hundred, and a phone had none. It is one small map of
// the plan instead, BAKED on the processor when the room changes, and read twice per pixel by every lit
// material: how much of the one directional light falls here (`key`), how much warm light the candles and the
// lamps nearby give, at a table's height and above people's heads, and how near a lit wall this is. So a
// hundred tables cost what one does, a phone draws the same light as a computer, and a change of mood or of
// the camera's place writes uniforms and compiles nothing.
import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, type MeshPhysicalMaterial, type MeshStandardMaterial, RGBAFormat, ShaderChunk, Vector2, Vector4, type WebGLProgramParametersWithUniforms } from "three";
import { toWorld } from "@/lib/scene/frame";
import type { Scene } from "@/lib/scene/types";
import { pointInPolygon } from "@/lib/venues/faces";
import type { Roof } from "./light-rig";
import { LAMP_CLASS, intensityOf } from "./scene-rules";

/** The map's longer side, in cells. A 40 m hall is 10 cm a cell, and a pool's edge is softer than that. */
const CELLS = 384;
/** How wide a pool's edge is: a focused lamp's, soft only because two or three overlap. */
const EDGE_MM = 180;
/** The two heights the lamps' warm light is known at (m): a table's top, and above people's heads. */
const LOW_M = 0.8;
const HIGH_M = 3.2;
/** How far a candle and a lamp are felt (m). */
const CANDLE_REACH_M = 1.4;
const LAMP_REACH_M = 4;
/** A glow no bigger than this is a flame, however strong the recipe or the AI that built it says it is. */
const FLAME_MM = 30;
/** What a candle's light is softened by right beside it: the flame has a size, and a white cloth under a
 *  point would burn. */
const NEAR_M2 = 0.05;
/** A flame's candela, and how much of a lamp's reaches what is round it. */
const FLAME_CD = 1.5;
const SHARE = 0.045;
/** A flame this high is a chandelier's: seen as a hundred together, each lights little. */
const HUNG_M = 2.2;
/** …and a shade or a crystal is wide, so what stands against it is not burnt white. */
const LAMP_NEAR_M2 = 0.35;
const LAMP_SHARE = 0.07;
/** Beside a white key a flame is amber: a camera balanced for the key sees it so. */
const AMBER = [1, 0.62, 0.34] as const;
/** However many candles stand together, a cloth under them goes no brighter than this. */
const WARM_MOST = 3.6;
/** A lamp on the wall about every so far, and how far off the wall its light is still on things. */
const WALL_LAMP_MM = 3200;
const WALL_DEEP_MM = 1100;

export interface RoomLightMap {
  /** rgba per cell, `h` rows at LOW_M then `h` rows at HIGH_M. rgb = the lamps' warm light; a = the key's
   *  share below, the wall lamps' above. */
  data: Float32Array;
  w: number;
  h: number;
  /** The plan rectangle it covers, mm. */
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
}

/** The map of one room. Pure: the check reads it in Node. */
export function bakeRoomLight(scene: Pick<Scene, "bounds" | "pools" | "nodes">, roofs: readonly Roof[]): RoomLightMap {
  const pad = 1000;
  const x = scene.bounds.minX - pad;
  const y = scene.bounds.minY - pad;
  const widthMm = scene.bounds.maxX - scene.bounds.minX + 2 * pad;
  const heightMm = scene.bounds.maxY - scene.bounds.minY + 2 * pad;
  const cell = Math.max(widthMm, heightMm) / CELLS;
  const w = Math.max(2, Math.ceil(widthMm / cell));
  const h = Math.max(2, Math.ceil(heightMm / cell));
  const data = new Float32Array(w * h * 8);
  const high = w * h * 4;
  /** Every cell of a box on the plan. */
  const over = (x0: number, y0: number, x1: number, y1: number, f: (o: number, px: number, py: number) => void) => {
    const [i0, i1] = [Math.max(0, Math.floor((x0 - x) / cell)), Math.min(w - 1, Math.ceil((x1 - x) / cell))];
    const [j0, j1] = [Math.max(0, Math.floor((y0 - y) / cell)), Math.min(h - 1, Math.ceil((y1 - y) / cell))];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f((j * w + i) * 4, x + (i + 0.5) * cell, y + (j + 0.5) * cell);
  };

  // The key: nothing until a pool falls there (the sun and the moon ask no map: levels at t = 0).
  for (const p of scene.pools ?? []) {
    const b = boxOf(p.outline);
    const m = p.spillMm + EDGE_MM;
    over(b.x0 - m, b.y0 - m, b.x1 + m, b.y1 + m, (o, px, py) => {
      const d = pointInPolygon({ x: px, y: py }, p.outline) ? 0 : toOutline(px, py, p.outline);
      // Brightest on the thing itself, a little less round it, and then the edge.
      const k = p.strength * (1 - 0.22 * ease(0, p.spillMm, d)) * (1 - ease(p.spillMm - EDGE_MM / 2, p.spillMm + EDGE_MM / 2, d));
      data[o + 3] = 1 - (1 - data[o + 3]) * (1 - k);
    });
  }

  // The lamps on the walls: along every side of a roof, each narrow at the top (the shader opens it).
  for (const r of roofs)
    for (let i = 0; i < r.outline.length; i++) {
      const a = r.outline[i];
      const b = r.outline[(i + 1) % r.outline.length];
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      if (long < WALL_LAMP_MM / 2) continue;
      const [ux, uy] = [(b.x - a.x) / long, (b.y - a.y) / long];
      const every = long / Math.round(long / WALL_LAMP_MM);
      over(Math.min(a.x, b.x) - WALL_DEEP_MM, Math.min(a.y, b.y) - WALL_DEEP_MM, Math.max(a.x, b.x) + WALL_DEEP_MM, Math.max(a.y, b.y) + WALL_DEEP_MM, (o, px, py) => {
        const along = (px - a.x) * ux + (py - a.y) * uy;
        const off = Math.abs((px - a.x) * uy - (py - a.y) * ux);
        if (along < 0 || along > long || off > WALL_DEEP_MM) return;
        const v = (0.5 - 0.5 * Math.cos((along / every) * 2 * Math.PI)) * (0.4 + 0.6 * Math.abs(Math.sin(Math.floor(along / every) * 2.4 + i * 1.7))) + 0.04;
        data[high + o + 3] = Math.max(data[high + o + 3], v * (1 - ease(WALL_DEEP_MM * 0.6, WALL_DEEP_MM, off)));
      });
    }

  // Flames standing close are one, as bright as all of them: a hall holds two thousand.
  const near = new Map<string, { x: number; y: number; up: number; flame: boolean; power: number; c: [number, number, number] }>();
  for (const e of scene.nodes) {
    if (e.kind !== "emitter" || e.glowOnly) continue;
    const flame = e.radiusMm <= FLAME_MM || e.strength < LAMP_CLASS;
    const cellMm = flame ? 150 : 400;
    const key = `${flame}:${Math.round(e.at.x / cellMm)}:${Math.round(e.at.y / cellMm)}:${Math.round(e.at.z / cellMm)}`;
    const power = flame ? Math.min(FLAME_CD, intensityOf(e.strength)) * SHARE * (toWorld(e.at)[1] < HUNG_M ? 1 : 0.3) : intensityOf(e.strength) * LAMP_SHARE;
    tone.set(e.colour);
    const c: [number, number, number] = [tone.r, tone.g, tone.b];
    const hit = near.get(key);
    if (hit) hit.power += power;
    else near.set(key, { x: e.at.x, y: e.at.y, up: toWorld(e.at)[1], flame, power, c });
  }
  for (const e of near.values()) {
    const reach = e.flame ? CANDLE_REACH_M : LAMP_REACH_M;
    const reachMm = reach * 1000;
    over(e.x - reachMm, e.y - reachMm, e.x + reachMm, e.y + reachMm, (o, px, py) => {
      const flat = ((px - e.x) ** 2 + (py - e.y) ** 2) / 1e6;
      for (let k = 0; k < 2; k++) {
        const d2 = flat + (e.up - (k ? HIGH_M : LOW_M)) ** 2;
        const left = 1 - d2 / (reach * reach);
        if (left <= 0) continue;
        const v = (e.power * left * left) / (d2 + (e.flame && e.up < HUNG_M ? NEAR_M2 : LAMP_NEAR_M2));
        const at = k ? high + o : o;
        data[at] += AMBER[0] * e.c[0] * v;
        data[at + 1] += AMBER[1] * e.c[1] * v;
        data[at + 2] += AMBER[2] * e.c[2] * v;
      }
    });
  }
  for (let o = 0; o < data.length; o += 4) {
    const most = Math.max(data[o], data[o + 1], data[o + 2]);
    if (most <= 0) continue;
    const k = 1 / (1 + most / (o < high ? WARM_MOST : WARM_MOST / 5));
    data[o] *= k;
    data[o + 1] *= k;
    data[o + 2] *= k;
  }
  return { data, w, h, x, y, widthMm, heightMm };
}

const tone = new Color();
const ease = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function boxOf(p: readonly { x: number; y: number }[]): { x0: number; y0: number; x1: number; y1: number } {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of p) {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
  }
  return { x0, y0, x1, y1 };
}

function toOutline(px: number, py: number, line: readonly { x: number; y: number }[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length; i++) {
    const a = line[i];
    const b = line[(i + 1) % line.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / len2)) : 0;
    best = Math.min(best, (px - a.x - dx * t) ** 2 + (py - a.y - dy * t) ** 2);
  }
  return Math.sqrt(best);
}

/** How the room's own light stands: the rig's numbers (light-rig.ts HallLight) at a point of its fade. */
export interface RoomLevels {
  /** What of the key is left between the pools, 0 to 1; 1 = an even light. */
  between: number;
  /** What of the soft light all round is left there. */
  betweenFill: number;
  /** How much of a pool the floor takes, beside a table's top. */
  floor: number;
  /** The lamps on the tables where the key is the sun or the moon (irradiance). */
  outside: number;
  /** How much a dark ceiling shows of itself (emitted). */
  ceiling: number;
  warm: number;
  walls: number;
}

/** One viewer's room light: the map and the levels, as the uniforms every lit material shares. */
export class RoomLight {
  private readonly uniforms = {
    roomMap: { value: null as DataTexture | null },
    /** The plan rectangle: its corner (m), and one over its size. */
    roomAt: { value: new Vector4(0, 0, 1, 1) },
    /** Half a cell of the map, so the two heights never mix at their seam. */
    roomSeam: { value: 0 },
    roomLevels: { value: new Vector4(1, 1, 0, 0) },
    /** The ceiling (m). */
    roomTop: { value: 4 },
    /** How far the key slides across the plan for a metre of height. */
    roomSlant: { value: new Vector2() },
    /** How much of a pool the floor under it takes. */
    roomFloor: { value: 1 },
    /** The lamps on the tables of a garden, which no shadow goes with. */
    roomOut: { value: 0 },
    /** What a dark ceiling shows of itself. */
    roomLid: { value: 0 },
    roomWall: { value: new Color("#ffcf9c") },
  };

  /** The room as it now stands. */
  show(scene: Pick<Scene, "bounds" | "pools" | "nodes" | "roofedMm">, roofs: readonly Roof[]): void {
    const m = bakeRoomLight(scene, roofs);
    const half = new Uint16Array(m.data.length);
    for (let i = 0; i < half.length; i++) half[i] = DataUtils.toHalfFloat(m.data[i]);
    const t = new DataTexture(half, m.w, m.h * 2, RGBAFormat, HalfFloatType);
    t.minFilter = t.magFilter = LinearFilter;
    t.needsUpdate = true;
    this.uniforms.roomMap.value?.dispose();
    this.uniforms.roomMap.value = t;
    this.uniforms.roomSeam.value = 0.5 / m.h;
    this.uniforms.roomAt.value.set(m.x / 1000, m.y / 1000, 1000 / m.widthMm, 1000 / m.heightMm);
    this.uniforms.roomTop.value = Math.max(2.2, (scene.roofedMm ?? 4000) / 1000);
  }

  /** The mood, and where the rig stands between the sky and the hall. `toLight`: world, unit. */
  set(l: RoomLevels, toLight: { x: number; y: number; z: number }): void {
    this.uniforms.roomLevels.value.set(l.between, l.betweenFill, l.warm, l.walls);
    this.uniforms.roomOut.value = l.outside;
    this.uniforms.roomLid.value = l.ceiling;
    this.uniforms.roomFloor.value = l.floor;
    this.uniforms.roomSlant.value.set(toLight.x / toLight.y, toLight.z / toLight.y);
  }

  /** `mat` lit by it, whatever else its program already does. */
  light(mat: MeshStandardMaterial): void {
    const before = mat.onBeforeCompile;
    const key = mat.customProgramCacheKey();
    const glass = mat.transparent || ("transmission" in mat && (mat as MeshPhysicalMaterial).transmission > 0);
    mat.onBeforeCompile = (shader, renderer) => {
      before.call(mat, shader, renderer);
      const lit = withRoomLight(shader.fragmentShader, glass);
      if (lit === null) {
        if (process.env.NODE_ENV !== "production") console.warn("room-light: three moved an anchor of its lights - the hall is lit evenly");
        return;
      }
      shader.fragmentShader = lit;
      Object.assign((shader as WebGLProgramParametersWithUniforms).uniforms, this.uniforms);
    };
    mat.customProgramCacheKey = () => `${key}|room${glass ? "-glass" : ""}`;
  }

  dispose(): void {
    this.uniforms.roomMap.value?.dispose();
    this.uniforms.roomMap.value = null;
  }
}

/** Clear glass lets a candle's light through: lit as plaster is, a crystal vase beside one was a white blot. */
const GLASS_WARM = "0.2";
const KEY_ANCHOR = "getDirectionalLightInfo( directionalLight, directLight );";
const BEGIN = "#include <lights_fragment_begin>";
const MAPS = "#include <lights_fragment_maps>";

/** A lit material's program with the room's light in it; null when three has moved an anchor. */
export function withRoomLight(fragmentShader: string, glass = false): string | null {
  const begin = ShaderChunk.lights_fragment_begin;
  if (!fragmentShader.includes(BEGIN) || !fragmentShader.includes(MAPS) || !begin.includes(KEY_ANCHOR)) return null;
  return `uniform sampler2D roomMap;
uniform vec4 roomAt;
uniform float roomSeam;
uniform vec4 roomLevels;
uniform float roomTop;
uniform vec2 roomSlant;
uniform float roomFloor;
uniform float roomOut;
uniform float roomLid;
uniform vec3 roomWall;
${fragmentShader
    .replace(
      BEGIN,
      `vec3 roomP = ( ( vec4( - vViewPosition, 1.0 ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz;
  vec3 roomN = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz );
  vec2 roomUv = ( roomP.xz - roomAt.xy ) * roomAt.zw;
  // Where the ray that lights this point crosses a table's height: a pool is as wide as its table there.
  vec2 roomKeyUv = ( roomP.xz + roomSlant * ( 0.75 - roomP.y ) - roomAt.xy ) * roomAt.zw;
  float roomPool = texture2D( roomMap, vec2( roomKeyUv.x, clamp( roomKeyUv.y, roomSeam, 1.0 - roomSeam ) * 0.5 ) ).a;
  vec4 roomLow = texture2D( roomMap, vec2( roomUv.x, clamp( roomUv.y, roomSeam, 1.0 - roomSeam ) * 0.5 ) );
  vec4 roomHigh = texture2D( roomMap, vec2( roomUv.x, 0.5 + clamp( roomUv.y, roomSeam, 1.0 - roomSeam ) * 0.5 ) );
  // The ceiling is above the lamps: no pool is thrown up on it.
  roomPool = mix( roomPool, 0.6, smoothstep( roomTop - 0.5, roomTop - 0.05, roomP.y ) );
  // The lamps are aimed at what stands on the tables, so the floor round them takes half of it.
  float roomKey = mix( roomLevels.x, 1.0, roomPool * mix( roomFloor, 1.0, smoothstep( 0.25, 0.7, roomP.y ) ) );
  float roomFill = mix( roomLevels.y, 1.0, roomPool );
  ${begin.replace(KEY_ANCHOR, `${KEY_ANCHOR}\n		directLight.color *= roomKey;`)}
  #if defined( RE_IndirectDiffuse )
    // Where no lamp is aimed only the candles' light comes back off the room: dim and brown, never grey.
    // Under the sky the one light with a shadow is the sun or the moon. The lamps on the tables are added here.
    irradiance += vec3( 1.0, 0.96, 0.9 ) * texture2D( roomMap, vec2( roomUv.x, clamp( roomUv.y, roomSeam, 1.0 - roomSeam ) * 0.5 ) ).a * roomOut * ( 0.3 + 0.7 * max( roomN.y, 0.0 ) ) * ( 1.0 - 0.6 * smoothstep( 2.0, 5.0, roomP.y ) ) * mix( 0.45, 1.0, smoothstep( 0.1, 0.7, roomP.y ) );
    irradiance *= mix( roomLevels.y * mix( vec3( 1.0 ), vec3( 1.5, 0.82, 0.48 ), min( 1.0, 3.0 * ( 1.0 - roomLevels.y ) ) ), vec3( 1.0 ), roomPool );
    // Candles stand on the tables: the floor under them has the cloth's shade, the cloth has it all.
    // …and what stands over them only its foot: an urn is amber below, the flowers on it keep their colour.
    float roomUp = smoothstep( 1.4, 3.2, roomP.y );
    vec3 roomWarm = mix( roomLow.rgb * mix( 0.3, 1.0, smoothstep( 0.05, 0.75, roomP.y ) ) * exp( -1.6 * max( roomP.y - 0.85, 0.0 ) ), roomHigh.rgb / ( 1.0 + 0.2 * pow( max( roomP.y - 3.2, 0.0 ), 2.0 ) ), roomUp );
    // Candles light the underside of what stands over them, and the top of what lies round them.
    float roomSide = 1.0 - 2.0 * smoothstep( 0.85, 1.15, roomP.y ) * ( 1.0 - smoothstep( 1.9, 2.4, roomP.y ) );
    irradiance += roomWarm * ${glass ? GLASS_WARM : "1.0"} * roomLevels.z * ( 0.66 + 0.34 * roomN.y * roomSide );
    // A lamp at the ceiling's edge: narrow and bright at the top of the wall, opening as it falls.
    float roomH = clamp( roomP.y / roomTop, 0.0, 1.0 );
    float roomBeam = pow( max( roomHigh.a, 1e-3 ), mix( 0.5, 3.0, roomH ) ) * mix( 0.25, 1.0, roomH * roomH ) * step( 0.001, roomHigh.a );
    irradiance += roomWall * roomBeam * roomLevels.w * ( 1.0 - abs( roomN.y ) );
    // A dark ceiling is never black: what the room throws up shows its boards.
    totalEmissiveRadiance += vec3( 0.0058, 0.0041, 0.0034 ) * step( roomTop - 0.12, roomP.y ) * step( 0.9, - roomN.y ) * roomLid;
  #endif`,
    )
    .replace(MAPS, `${MAPS}\n  #if defined( RE_IndirectDiffuse )\n    iblIrradiance *= roomFill;\n  #endif`)}`;
}
