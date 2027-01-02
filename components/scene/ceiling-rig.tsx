"use client";
// What a dark hall's ceiling looks like at an event (docs/decisions/scene-3d.md "A hall is lit as an event is
// lit"): black trusses under it, the lamps that light the tables hanging on them, and the haze their beams
// show in. Without it the light on the tables came from a black void. Drawn, never a light: what the lamps
// light is ./room-light.ts's. A picture of the room only, in the evening and at night, never picked.
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BoxGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, type InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, ShaderMaterial, Vector3 } from "three";
import { useThree } from "@react-three/fiber";
import type { LightPool } from "@/lib/scene/light-plan";
import { pointInPolygon } from "@/lib/venues/faces";
import type { Roof } from "./light-rig";

/** A lower ceiling has no room for a truss. */
export const RIG_MIN_MM = 4500;
const UNDER_MM = 450;
const TRUSS_EVERY_MM = 5200;
const LAMP_EVERY_MM = 2600;
/** A beam is seen in the haze near its lamp only. */
const BEAM_M = 6.5;
/** …and not every lamp's. */
const BEAMS = 26;

export interface CeilingRig {
  /** Each a straight run, metres, at its height. */
  trusses: { from: [number, number]; to: [number, number]; up: number }[];
  /** Each a lamp and the place on a table it is aimed at. */
  lamps: { at: [number, number, number]; to: [number, number, number] }[];
}

/** The trusses and lamps of a room. Pure. */
export function ceilingRig(roofs: readonly Roof[], pools: readonly LightPool[]): CeilingRig {
  const out: CeilingRig = { trusses: [], lamps: [] };
  const aims = pools.map((p) => ({ x: p.outline.reduce((s, q) => s + q.x, 0) / p.outline.length, y: p.outline.reduce((s, q) => s + q.y, 0) / p.outline.length }));
  for (const r of roofs) {
    if (r.ceilingMm < RIG_MIN_MM) continue;
    const xs = r.outline.map((p) => p.x);
    const ys = r.outline.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const up = (r.ceilingMm - UNDER_MM) / 1000;
    const runs = Math.max(1, Math.round((y1 - y0) / TRUSS_EVERY_MM));
    for (let i = 0; i < runs; i++) {
      const y = y0 + ((i + 0.5) * (y1 - y0)) / runs;
      // The stretch of this run that is under the roof.
      const inside: number[] = [];
      for (let x = x0 + 300; x <= x1 - 300; x += 200) if (pointInPolygon({ x, y }, r.outline)) inside.push(x);
      if (inside.length < 5) continue;
      const [a, b] = [inside[0], inside[inside.length - 1]];
      out.trusses.push({ from: [a / 1000, y / 1000], to: [b / 1000, y / 1000], up });
      const n = Math.max(1, Math.round((b - a) / LAMP_EVERY_MM));
      for (let k = 0; k < n && aims.length; k++) {
        const x = a + ((k + 0.5 + 0.22 * Math.sin(k * 7 + i * 3)) * (b - a)) / n;
        // Across from its own table, never straight down: a lamp lights a place from beside it.
        const far = aims.map((p) => ({ p, d: Math.abs(Math.hypot(p.x - x, p.y - y) - 3500) })).sort((p, q) => p.d - q.d)[0].p;
        out.lamps.push({ at: [x / 1000, up - 0.35, y / 1000], to: [far.x / 1000, 0.75, far.y / 1000] });
      }
    }
  }
  return out;
}

const DOWN = new Vector3(0, -1, 0);
const m4 = new Matrix4();
const q4 = new Quaternion();
const at = new Vector3();
const toward = new Vector3();
const size = new Vector3();

function place(mesh: InstancedMesh | null, n: number, put: (i: number) => void): void {
  if (!mesh) return;
  for (let i = 0; i < n; i++) {
    put(i);
    mesh.setMatrixAt(i, m4.compose(at, q4, size));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

/** `level`: the beams' strength, by mood; 0 hides the lot. */
export function CeilingRigView({ roofs, pools, level }: { roofs: Roof[]; pools: LightPool[]; level: number }) {
  const invalidate = useThree((s) => s.invalidate);
  const rig = useMemo(() => ceilingRig(roofs, pools), [roofs, pools]);
  const kit = useMemo(() => {
    const cone = new ConeGeometry(0.72, 1, 20, 1, true);
    cone.translate(0, -0.5, 0);
    return {
      bar: new BoxGeometry(1, 1, 1),
      can: new CylinderGeometry(0.1, 0.13, 0.34, 10),
      face: new CylinderGeometry(0.04, 0.04, 0.02, 12),
      cone,
      black: new MeshBasicMaterial({ color: new Color(0.024, 0.017, 0.013) }),
      lit: new MeshBasicMaterial({ color: new Color(3, 2.8, 2.5) }),
      beam: new ShaderMaterial({
        uniforms: { level: { value: 0 } },
        vertexShader: `varying vec3 vN; varying vec3 vV; varying float vD;
void main() { mat4 m = modelViewMatrix * instanceMatrix; vec4 p = m * vec4( position, 1.0 ); vN = mat3( m ) * vec3( normal.x, 0.0, normal.z ); vV = - p.xyz; vD = - position.y; gl_Position = projectionMatrix * p; }`,
        fragmentShader: `uniform float level; varying vec3 vN; varying vec3 vV; varying float vD;
void main() { float f = abs( dot( normalize( vN ), normalize( vV ) ) ); float a = pow( f, 2.5 ) * pow( 1.0 - vD, 2.2 ) / ( 0.3 + vD * 2.0 ); gl_FragColor = vec4( vec3( 0.88, 0.94, 1.0 ) * a * level, 1.0 ); }`,
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        toneMapped: false,
      }),
    };
  }, []);
  useEffect(() => () => Object.values(kit).forEach((k) => k.dispose()), [kit]);
  const [bars, cans, faces, beams] = [useRef<InstancedMesh>(null), useRef<InstancedMesh>(null), useRef<InstancedMesh>(null), useRef<InstancedMesh>(null)];
  // A truss is four chords and its rungs: twelve thin bars read as one from the floor.
  const pieces = useMemo(
    () =>
      rig.trusses.flatMap(({ from, to, up }) => {
        const long = to[0] - from[0];
        const mid = (from[0] + to[0]) / 2;
        const chords = [-0.15, 0.15].flatMap((z) => [0, 0.3].map((y) => ({ at: [mid, up + y, from[1] + z], size: [long, 0.05, 0.05], turn: 0 })));
        const n = Math.round(long / 0.55);
        const rungs = Array.from({ length: n }, (_, i) => ({ at: [from[0] + ((i + 0.5) * long) / n, up + 0.15, from[1] + (i % 2 ? 0.15 : -0.15)], size: [0.025, 0.62, 0.025], turn: i % 2 ? 1 : -1 }));
        return [...chords, ...rungs];
      }),
    [rig],
  );
  const shown = useMemo(() => {
    const every = Math.max(1, Math.ceil(rig.lamps.length / BEAMS));
    return rig.lamps.filter((_, i) => i % every === 0);
  }, [rig]);
  useLayoutEffect(() => {
    place(bars.current, pieces.length, (i) => {
      const p = pieces[i];
      at.set(p.at[0], p.at[1], p.at[2]);
      size.set(p.size[0], p.size[1], p.size[2]);
      q4.setFromAxisAngle(toward.set(0, 0, 1), p.turn * 0.95);
    });
    const aim = (l: CeilingRig["lamps"][number], forward: number) => {
      toward.set(l.to[0] - l.at[0], l.to[1] - l.at[1], l.to[2] - l.at[2]).normalize();
      q4.setFromUnitVectors(DOWN, toward);
      at.set(...l.at).addScaledVector(toward, forward);
    };
    place(cans.current, rig.lamps.length, (i) => (aim(rig.lamps[i], 0), size.set(1, 1, 1)));
    place(faces.current, rig.lamps.length, (i) => (aim(rig.lamps[i], 0.175), size.set(1, 1, 1)));
    place(beams.current, shown.length, (i) => (aim(shown[i], 0.17), size.set(1, BEAM_M, 1)));
    invalidate();
  }, [pieces, rig, shown, bars, cans, faces, beams, invalidate]);
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- a three.js uniform is written in place; that is how R3F works
    kit.beam.uniforms.level.value = level;
    invalidate();
  }, [kit, level, invalidate]);
  if (rig.trusses.length === 0) return null;
  const common = { userData: NO_PICK, castShadow: false, receiveShadow: false } as const;
  return (
    <group visible={level > 0}>
      <instancedMesh key={`b${pieces.length}`} ref={bars} args={[kit.bar, kit.black, pieces.length]} {...common} />
      <instancedMesh key={`c${rig.lamps.length}`} ref={cans} args={[kit.can, kit.black, rig.lamps.length]} {...common} />
      <instancedMesh key={`f${rig.lamps.length}`} ref={faces} args={[kit.face, kit.lit, rig.lamps.length]} {...common} />
      <instancedMesh key={`h${shown.length}`} ref={beams} args={[kit.cone, kit.beam, shown.length]} renderOrder={9} {...common} />
    </group>
  );
}
const NO_PICK = { noPick: true };
