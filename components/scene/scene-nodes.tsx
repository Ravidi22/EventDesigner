"use client";
// Every node of a Scene drawn: a body as one mesh per material group under its instance's
// transform, or as one instanced mesh per group when it stands many times; an emitter as an
// additive halo sprite dimmed by the mood; a label as a floating pill, for the author only.
//
// The viewer never reads the document — only the Scene — and re-renders only when the Scene's
// identity changes. Geometries and materials live in two caches owned by this component for its
// lifetime (built on first use, disposed on unmount; a body whose signature holds across rebuilds
// keeps its geometry). Instance matrices are composed as three's own T·R·S from `toWorld` and
// `worldRotationY`: position = toWorld(at), rotation about +y, and a scale of (mirrored ? −1 : 1)·s
// on x and s on depth — the plan's translate · rotate · mirror · scale, in metres (./drawn-bodies.ts).
//
// MIRRORED INSTANCES are drawn as a set of their own (./scene-rules.ts splitMirrored). Three turns the
// front faces round per OBJECT (its world matrix's determinant), never per instance, so a mirrored
// instance in a plain set showed its back faces — a lined lamp its lining outside, everything lit
// from the wrong side. A mirrored set's mesh wears the mirror itself (SET_MIRROR) and its instances
// are the proper matrices left once it is taken off, so three draws the set as it draws one mirrored
// mesh: right side out, in the same materials as the plain set. Its outline does the same.
//
// LEVEL OF DETAIL has two halves. A thing that stands many times draws each of its instances in the form
// its distance asks for (./scene-forms.ts, EVE-228). The other is a visibility toggle, never a geometry swap: a body with `lod` (a flower
// fill's `near`/15 m) or a box stand-in (every chair past 40 m, scene-rules.ts) registers its
// world positions and its two groups — the body as built, the far box — in the registry below,
// and `evaluate` runs ONLY when the camera settles (scene-settle.ts) or the scene changes, writing
// `visible` on the groups and invalidating once. The distance read is to the body's NEAREST
// instance: a near body stays while any of it is in range, a far one shows once all of it is past
// the threshold, so a fill head beside the camera is never dropped because its room-wide instanced
// body is centred far away. Nothing is uploaded twice: the far box is a second mesh over the same
// instance matrices, hidden until it is wanted.
//
// COPLANAR FLOORS (the ground a millimetre under the zone floors, surface features a millimetre
// over them) are ranked by `floorRank`: the material takes a polygon offset by rank and the mesh a
// render order, so three planes at the same depth never z-fight at distance.
//
// PICKING (the item editor): every body mesh carries `userData = { piece, owner }` — the part a recipe
// named (null for one it did not) and the body that owns it (lib/scene/pieces.ts ownerOf) — read back
// by ./drawn-bodies.ts pieceOfHit. Always an object, never undefined: R3F leaves the last value on a
// mesh when a prop goes away, and a kept-pieces mesh reused for another part would keep answering with
// the old one. The part the host highlights wears drei's outline (`PieceOutline`); with no highlight
// nothing extra is mounted. A viewer that picks keeps the outline's programs compiled from the start
// (`OutlineWarmup`), so the first click draws its outline without compiling anything.
import { type MutableRefObject, type ReactNode, memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, Color, type Camera, Float32BufferAttribute, type Group, InstancedBufferAttribute, type InstancedMesh, type Material, Matrix4, type Mesh, Object3D, Quaternion, Vector3 } from "three";
import { Html, Outlines } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { fromWorld, toWorld } from "@/lib/scene/frame";
import { vec3, type BodyNode, type EmitterNode, type LabelNode, type Mood, type NodeType, type Scene, type Transform } from "@/lib/scene/types";
import type { PieceHit } from "@/lib/scene/pieces";
import type { PartKey } from "@/lib/catalog/part-registry";
import { type DrawnBody, SET_MIRROR, instanceMatrixIn, instanceQuaternion, mergeBodies } from "./drawn-bodies";
import { GeometryCache, outlineGeometry } from "./scene-geometry";
import { MaterialCache, refsOf } from "./scene-materials";
import { BOUNCE_BY_MOOD, CONTACT_BY_MOOD, GLOW_BY_MOOD, LIT_BY_MOOD, OUTLINE_PX, WASH_BY_MOOD, splitMirrored } from "./scene-rules";
import { CONTACT_ORDER, HALO_BY_MOOD, castsShadow, floorRank, hasFarBox, lodMatters, lodVisibility, renderOrderOf, shellOrder, surfaceDetailOf } from "./scene-rules";
import { DealtMesh, FormDealer, hasForms, judgedHeight, stretchOf, trianglesOf } from "./scene-forms";
import type { RoomLight } from "./room-light";
import { useCameraSettle } from "./scene-settle";

/** The picture's height at its full pixel ratio, also while it is drawn with fewer (MotionQuality). */
const fullHeight = (s: { size: { height: number }; viewport: { dpr: number } }): number => s.size.height * s.viewport.dpr;

/** What a shadow may fall on. Receiving is one lookup per fragment; casting is what costs, and
 *  the builder decides that per body. */
const RECEIVES = new Set<NodeType>(["ground", "floor", "ceiling", "wall", "deck", "stage", "table", "cloth", "feature"]);
/** In an event's hall it falls on everything: a carpet is an `item`, and until 2027-01-02 no table and no chair
 *  threw a shadow on a carpeted floor. A product by itself is drawn as it was matched to its photograph. */
const receives = (type: NodeType, hall: boolean): boolean => (hall && type !== "contact") || RECEIVES.has(type);

/** Hung, as a whole, above people's heads. */
const OVERHEAD_MM = 2200;
const isOverhead = (b: DrawnBody): boolean => b.tag.type === "item" && b.instances.length > 0 && b.instances.every((t) => t.at.z > OVERHEAD_MM);

const scratchM = new Matrix4();
const scratchC = new Color();

/** A camera distance read in metres, back to plan mm — through the one mapping. */
const lengthMm = (metres: number) => fromWorld(metres, 0, 0).x;

interface Caches {
  geometry: GeometryCache;
  material: MaterialCache;
  /** An event's hall, lit by ./room-light.ts. */
  hall: boolean;
}

// --- level of detail ------------------------------------------------------------------------------

interface LodEntry {
  /** Every instance's world position, xyz in metres, flat. */
  positions: Float32Array;
  lod: BodyNode["lod"];
  main: Group | null;
  far: Group | null;
}

/** The bodies that take part in the distance evaluation, by id. One per mounted SceneNodes. */
class LodRegistry extends FormDealer {
  readonly entries = new Map<string, LodEntry>();

  /** The distance from `eye` (metres) to the nearest instance, in plan mm. */
  static nearestMm(entry: LodEntry, eye: Vector3): number {
    const p = entry.positions;
    let best = Infinity;
    for (let i = 0; i < p.length; i += 3) {
      const dx = p[i] - eye.x;
      const dy = p[i + 1] - eye.y;
      const dz = p[i + 2] - eye.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < best) best = d;
    }
    return lengthMm(Math.sqrt(best));
  }

  /** Write every entry's visibility for the camera where it stands, and deal every thing its form
   *  (`heightPx`: the picture's); true when anything changed. */
  evaluate(camera: Camera, lodScale: number, areaScale: number, heightPx: number): boolean {
    let changed = this.deal(camera, lodScale, heightPx);
    for (const entry of this.entries.values()) {
      const distMm = LodRegistry.nearestMm(entry, camera.position);
      const v = lodVisibility(entry.lod, entry.far !== null, distMm, lodScale, areaScale);
      if (entry.main && entry.main.visible !== v.main) {
        entry.main.visible = v.main;
        changed = true;
      }
      if (entry.far && entry.far.visible !== v.far) {
        entry.far.visible = v.far;
        changed = true;
      }
    }
    return changed;
  }
}

function instancePositions(instances: Transform[]): Float32Array {
  const out = new Float32Array(instances.length * 3);
  instances.forEach((t, i) => {
    const [x, y, z] = toWorld(t.at);
    out[i * 3] = x;
    out[i * 3 + 1] = y;
    out[i * 3 + 2] = z;
  });
  return out;
}

// --- bodies ---------------------------------------------------------------------------------------

function Instanced({
  geometry,
  material,
  instances,
  castShadow,
  shadowDepth,
  receiveShadow,
  renderOrder,
  vary = false,
  piece,
  owner,
  roof = false,
  children,
  mirroredSet = false,
  forms = null,
  stretch = 1,
}: {
  geometry: BufferGeometry;
  material: ReturnType<MaterialCache["forBody"]>;
  instances: Transform[];
  castShadow: boolean;
  /** What it casts into the shadow map when not three's solid depth: a see-through surface's partial
   *  shadow (MaterialCache.shadowDepth). */
  shadowDepth?: Material;
  receiveShadow: boolean;
  renderOrder?: number;
  /** Shade each instance a little differently (flower heads, the venue's plants): no two blooms of
   *  one variety are the same colour, no two trees of one size the same green, and identical heads
   *  read as plastic. Deterministic by index. */
  vary?: boolean;
  /** The part this mesh is (a one-item scene keeps them apart); read back by `pieceOfHit`. */
  piece?: PartKey;
  /** The body it belongs to, for the same read. */
  owner: string;
  /** A ceiling that casts: the light rig turns its shadow off under a roof (scene-lights.tsx apply). */
  roof?: boolean;
  /** The picked part's outline, when it is this one. */
  children?: ReactNode;
  /** These are a body's MIRRORED instances (./scene-rules.ts splitMirrored): the mesh wears the mirror
   *  (SET_MIRROR) and each instance the proper matrix left under it, so the set is right side out. */
  mirroredSet?: boolean;
  /** Where its instances are dealt out between simpler forms (./scene-forms.ts); null = always as built. */
  forms?: LodRegistry | null;
  /** How many times tighter a form is held in height (stretchOf). */
  stretch?: number;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    instances.forEach((t, i) => mesh.setMatrixAt(i, instanceMatrixIn(t, mirroredSet, scratchM)));
    if (vary) {
      instances.forEach((_, i) => {
        // A hash of the index → lightness 0.82–1.06, and a faint warm/cool lean per head.
        const h = Math.sin((i + 1) * 12.9898) * 43758.5453;
        const f = 0.82 + 0.24 * (h - Math.floor(h));
        const g = Math.sin((i + 1) * 78.233) * 12345.678;
        const lean = ((g - Math.floor(g)) - 0.5) * 0.06;
        mesh.setColorAt(i, scratchC.setRGB(f * (1 + lean), f, f * (1 - lean)));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    mesh.count = instances.length;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    if (!forms) return;
    const dealt = new DealtMesh(mesh, forms.maker, stretch);
    forms.dealt.add(dealt);
    return () => {
      forms.dealt.delete(dealt);
      dealt.dispose();
    };
  }, [instances, geometry, material, vary, mirroredSet, forms, stretch]);
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, instances.length]}
      castShadow={castShadow}
      customDepthMaterial={shadowDepth}
      receiveShadow={receiveShadow}
      renderOrder={renderOrder}
      userData={material.userData.noPick ? { noPick: true } : { piece: piece ?? null, owner, ...(roof ? { roof: true } : {}) }}
      {...(mirroredSet ? { scale: MIRRORED_SET_SCALE } : {})}
    >
      {children}
    </instancedMesh>
  );
}

/** SET_MIRROR as fiber's scale prop. */
const MIRRORED_SET_SCALE: [number, number, number] = [...SET_MIRROR];

/** What drei's Outlines reads off its parent: a geometry, and for an instanced part its instances. */
type OutlineCarrier = Object3D & { geometry: BufferGeometry; isInstancedMesh?: boolean; count?: number; instanceMatrix?: InstancedBufferAttribute };

/** The picked part's outline: drei's back-face shell, `OUTLINE_PX` CSS px wide, hung on a CARRIER —
 *  a bare Object3D where the part stands, drawn and picked as nothing, holding a COPY of the part's
 *  triangles with smooth normals weighted by angle (./scene-geometry.ts outlineGeometry: the shell
 *  closes over a hard edge — on the part's own normals a pad's end, seen edge-on, had no outline at
 *  all — and no sliver of a fan folds onto the face as a dotted line) and, for an instanced part, the
 *  same instance matrices. Never drei's own crease (`angle`) on the part itself: three's toCreasedNormals
 *  rewrites a NON-indexed geometry's normals in place — every merged part here is one
 *  (./scene-geometry.ts mergeNonIndexed) — and drei then disposes it when the outline goes. A MIRRORED
 *  set's carrier holds the set's own instance matrices and hangs under the set's mirrored mesh, so its
 *  back-face shell is a shell round the part, never drawn over it. The shell is a small unlit shader
 *  in the accent as it is (`toneMapped` off), its programs compiled before the first click
 *  (`OutlineWarmup`); no program of the room's is touched. */
function PieceOutline({ geometry, instances, mirroredSet = false, colour }: { geometry: BufferGeometry; instances?: Transform[]; mirroredSet?: boolean; colour?: string }) {
  const dpr = useThree((s) => s.viewport.dpr);
  const carrier = useMemo(() => {
    const o = new Object3D() as OutlineCarrier;
    o.geometry = outlineGeometry(geometry);
    if (instances) {
      const m = new InstancedBufferAttribute(new Float32Array(instances.length * 16), 16);
      instances.forEach((t, i) => instanceMatrixIn(t, mirroredSet, scratchM).toArray(m.array, i * 16));
      o.isInstancedMesh = true;
      o.count = instances.length;
      o.instanceMatrix = m;
    }
    return o;
  }, [geometry, instances, mirroredSet]);
  useEffect(() => () => carrier.geometry.dispose(), [carrier]);
  // drei makes one material per <Outlines> and never disposes it: every highlight change left one
  // behind. It is gathered off the carrier once drei has hung its shell there (a child's layout effect
  // runs first) and let go with the outline. (Drei moves the same material onto a new carrier, so it
  // is never let go before then.)
  const made = useRef<Set<Material>>(new Set());
  useLayoutEffect(() => {
    carrier.traverse((o) => {
      if (o !== carrier && (o as Mesh).isMesh) made.current.add((o as Mesh).material as Material);
    });
  });
  useLayoutEffect(() => {
    const materials = made.current;
    return () => {
      for (const m of materials) m.dispose();
      materials.clear();
    };
  }, []);
  return (
    <primitive object={carrier}>
      <Outlines angle={0} color={colour} thickness={OUTLINE_PX * dpr} toneMapped={false} />
    </primitive>
  );
}

/** The warm-up's one instance. */
const AT_ORIGIN: Transform[] = [{ at: vec3(0, 0, 0), rotationDeg: 0 }];

/** For a viewer that picks: both outline programs — a part's shell, an instanced part's — compiled
 *  with `compileAsync` as the viewer mounts, so the first click draws its outline at once instead of
 *  compiling on the spot. Two shells round a speck, in a group that is never shown (compile walks
 *  hidden objects; a frame does not), kept mounted while the host picks: a material keeps its
 *  program alive, so a picked part's shell let go (PieceOutline) never sends the next click back to
 *  the compiler. */
export function OutlineWarmup({ colour }: { colour?: string }) {
  const get = useThree((s) => s.get);
  const shells = useRef<Group>(null);
  const speck = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0.001, 0, 0, 0, 0, 0.001], 3));
    return g;
  }, []);
  useEffect(() => () => speck.dispose(), [speck]);
  useLayoutEffect(() => {
    const group = shells.current;
    if (!group) return;
    const { gl, camera, scene } = get();
    gl.compileAsync(group, camera, scene).catch(() => undefined);
  }, [get]);
  return (
    <group ref={shells} visible={false}>
      <PieceOutline geometry={speck} colour={colour} />
      <PieceOutline geometry={speck} instances={AT_ORIGIN} colour={colour} />
    </group>
  );
}

const BodyView = memo(function BodyView({
  body,
  caches,
  registry,
  lit,
  outlineColour,
}: {
  body: DrawnBody;
  caches: Caches;
  registry: LodRegistry;
  /** The part of this body the host highlights; null = none. */
  lit: PartKey | null;
  outlineColour?: string;
}) {
  const built = caches.geometry.get(body);
  const n = body.instances.length;
  // A chair's shadow on the floor is most of what says where a hall's light comes from.
  const castShadow = (caches.hall && body.tag.type === "chair") || (body.castShadow ?? true);
  // `roof`: a ceiling that casts, whose shadow the light rig turns off under a roof (light-rig.ts) —
  // on EVERY mesh of it (one or many instances, near or far), or a far proxy would still shade the
  // hall. One built not to cast is never marked, so the rig never turns its shadow on.
  // What hangs over people's heads is the same: the lamps that light the tables are aimed from beside it.
  const roof = castShadow && (body.tag.type === "ceiling" || (caches.hall && isOverhead(body)));
  const receiveShadow = receives(body.tag.type, caches.hall);
  const rank = floorRank(body);
  const renderOrder = body.material.kind === "contact" && body.material.floor ? CONTACT_ORDER : rank === null ? shellOrder(body) : renderOrderOf(rank);
  const offsetRank = rank ?? 0;
  const proxy = n > 0 && built.length > 0 && hasFarBox(body) ? caches.geometry.proxy(body) : null;
  const tracked = n > 0 && built.length > 0 && lodMatters(body);
  const mainRef = useRef<Group>(null);
  const farRef = useRef<Group>(null);
  // The instances as the sets they are drawn in: the plain ones, and the mirrored ones in a mesh of
  // their own (none when there are none — most bodies are one plain set, as before).
  const sets = useMemo(() => {
    const { plain, mirrored } = splitMirrored(body.instances);
    return [
      { key: "p", instances: plain, mirroredSet: false },
      { key: "m", instances: mirrored, mirroredSet: true },
    ].filter((s) => s.instances.length > 0);
  }, [body.instances]);

  useLayoutEffect(() => {
    if (!tracked) return;
    const far = farRef.current;
    if (far) far.visible = false;
    registry.entries.set(body.id, { positions: instancePositions(body.instances), lod: body.lod, main: mainRef.current, far });
    return () => {
      registry.entries.delete(body.id);
    };
  }, [body, registry, tracked]);

  if (n === 0 || built.length === 0) return null;
  if (n === 1) {
    const t = body.instances[0];
    const s = t.scale ?? 1;
    const q = instanceQuaternion(t, new Quaternion());
    return (
      <group position={toWorld(t.at)} quaternion={[q.x, q.y, q.z, q.w]} scale={[t.mirrored ? -s : s, 1, s]}>
        <group ref={mainRef}>
          {built.map((b, i) => (
            <mesh
              key={i}
              geometry={b.geometry}
              material={caches.material.insideGlass(caches.material.forBody(b.material, !!t.mirrored, offsetRank, surfaceDetailOf(body.tag.type, b.material)), b.material, b.piece)}
              castShadow={castShadow && castsShadow(b.material)}
              customDepthMaterial={caches.material.shadowDepth(b.material)}
              receiveShadow={receiveShadow}
              renderOrder={caches.material.glassOrder(b.material, b.piece) ?? renderOrder}
              userData={b.material.kind === "contact" ? { noPick: true } : { piece: b.piece ?? null, owner: body.owner, ...(roof ? { roof: true } : {}) }}
            >
              {lit !== null && b.piece === lit && <PieceOutline geometry={b.geometry} colour={outlineColour} />}
            </mesh>
          ))}
        </group>
        {proxy && (
          <group ref={farRef}>
            <mesh geometry={proxy} material={caches.material.forBody(body.material, !!t.mirrored)} castShadow={castShadow} receiveShadow={receiveShadow} userData={roof ? { roof: true } : {}} />
          </group>
        )}
      </group>
    );
  }
  // Both sets in the plain material: the mirrored set is right side out by its own mesh's mirror, so
  // it needs no two-sided stand-in (which showed a mirrored instance's back faces, lit from behind).
  return (
    <>
      <group ref={mainRef}>
        {built.map((b, i) =>
          sets.map((set) => (
            <Instanced
              key={`${i}${set.key}`}
              geometry={b.geometry}
              material={caches.material.insideGlass(caches.material.forBody(b.material, false, offsetRank, surfaceDetailOf(body.tag.type, b.material)), b.material, b.piece)}
              instances={set.instances}
              mirroredSet={set.mirroredSet}
              // A leaf card's shadow is its square: the crown's clumps under the cards cast the tree's. A
              // see-through surface casts a partial one (scene-rules.ts shadowShare).
              castShadow={castShadow && castsShadow(b.material)}
              shadowDepth={caches.material.shadowDepth(b.material)}
              receiveShadow={receiveShadow}
              renderOrder={caches.material.glassOrder(b.material, b.piece) ?? renderOrder}
              piece={b.piece}
              owner={body.owner}
              roof={roof}
              forms={hasForms(body, b.material, set.instances.length, trianglesOf(b.geometry)) ? registry : null}
              stretch={stretchOf(body)}
              vary={body.tag.type === "flowers" || body.id.includes(":flower:") || (body.tag.type === "feature" && body.material.kind === "foliage")}
            >
              {lit !== null && b.piece === lit && <PieceOutline geometry={b.geometry} instances={set.instances} mirroredSet={set.mirroredSet} colour={outlineColour} />}
            </Instanced>
          )),
        )}
      </group>
      {proxy && (
        <group ref={farRef}>
          {sets.map((set) => (
            <Instanced
              key={set.key}
              geometry={proxy}
              material={caches.material.forBody(body.material, false)}
              instances={set.instances}
              mirroredSet={set.mirroredSet}
              castShadow={castShadow}
              receiveShadow={receiveShadow}
              owner={body.owner}
              roof={roof}
            />
          ))}
        </group>
      )}
    </>
  );
});

/** Every emitter halo of one colour, size and strength as ONE point cloud — a room of five hundred
 *  candles is a handful of draw calls, not five hundred sprites (it was 1,364 calls on reference
 *  plan A before this). Each point is the halo texture at the emitter's size in metres, attenuated
 *  by distance like the sprite was; additive, so overlapping halos brighten as glow does. */
interface Cloud {
  key: string;
  colour: string;
  sizeM: number;
  strength: number;
  positions: Float32Array;
}

export function emitterClouds(nodes: readonly EmitterNode[]): Cloud[] {
  const groups = new Map<string, { colour: string; sizeM: number; strength: number; pts: number[] }>();
  for (const e of nodes) {
    const sizeM = Math.max(0.02, Math.round((2 * e.radiusMm) / 10) / 100);
    const strength = Math.round(e.strength * 10) / 10;
    const key = `${e.colour}|${sizeM}|${strength}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { colour: e.colour, sizeM, strength, pts: [] }));
    g.pts.push(...toWorld(e.at));
  }
  return [...groups.entries()].map(([key, g]) => ({ key, colour: g.colour, sizeM: g.sizeM, strength: g.strength, positions: new Float32Array(g.pts) }));
}

/** A halo never grows past HALO_MAX_PX on screen: attenuated by distance alone, a candle a metre
 *  from the camera became a white blob a fifth of the frame wide (seen headless, 2026-10-23). */
const HALO_MAX_PX = 44;
/** …but one piece alone in the studio is LOOKED at: its bulb's bloom is most of what says it is lit. */
const STUDIO_HALO_MAX_PX = 260;
/** A portrait's glow is amber where it thins out over the dark backdrop, or it reads as grey fog. */
const warmHalo = (colour: string) => new Color(colour).multiply(new Color(1, 0.5, 0.2));
/** …and a flame's in a room is amber, not the lemon that adding its yellow to cream made. */
const hallHalo = (colour: string) => new Color(colour).multiply(new Color(0.9, 0.46, 0.16));
/** A flame a centimetre wide still glows a hand wide in a dark room; drawn at its own size nobody saw it lit. */
const FLAME_M = 0.07;
const clampHalo = (most: number) => (shader: { vertexShader: string }) => {
  shader.vertexShader = shader.vertexShader.replace("#include <fog_vertex>", `gl_PointSize = min( gl_PointSize, ${most.toFixed(1)} );
#include <fog_vertex>`);
};
const clampHallHalo = clampHalo(HALO_MAX_PX);
const clampStudioHalo = clampHalo(STUDIO_HALO_MAX_PX);

const EmitterCloudView = memo(function EmitterCloudView({ cloud, mood, caches }: { cloud: Cloud; mood: Mood; caches: Caches }) {
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(cloud.positions, 3));
    g.computeBoundingSphere();
    return g;
  }, [cloud.positions]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const opacity = Math.min(1, HALO_BY_MOOD[mood] * cloud.strength * 1.4);
  const map = caches.material.haloMap();
  if (opacity <= 0 || !map) return null;
  return (
    <points geometry={geometry} frustumCulled={false} renderOrder={10}>
      <pointsMaterial map={map} color={mood === "studio" ? warmHalo(cloud.colour) : caches.hall ? hallHalo(cloud.colour) : cloud.colour} size={Math.max(cloud.sizeM, caches.hall ? FLAME_M : 0) * 2.2} sizeAttenuation transparent opacity={opacity} blending={AdditiveBlending} depthWrite={false} toneMapped={false} onBeforeCompile={mood === "studio" ? clampStudioHalo : clampHallHalo} customProgramCacheKey={() => (mood === "studio" ? "halo-studio" : "halo")} key={mood === "studio" ? "studio" : "hall"} />
    </points>
  );
});

const LabelView = memo(function LabelView({ node }: { node: LabelNode }) {
  return (
    <Html center position={toWorld(node.at)} zIndexRange={[20, 0]}>
      <span dir="rtl" className="pointer-events-none select-none whitespace-nowrap rounded-pill bg-surface px-2 py-0.5 text-caption text-ink shadow-floating">
        {node.text}
      </span>
    </Html>
  );
});

export function SceneNodes({
  scene,
  mood,
  author,
  lodScale = 1,
  areaScale = 1,
  highlight = null,
  outlineColour,
  lodRef,
  physicalGlass = false,
  hall = null,
}: {
  scene: Scene;
  mood: Mood;
  author: boolean;
  lodScale?: number;
  /** A drawn flower area's distance again (DeviceProfile.areaScale). */
  areaScale?: number;
  /** Filled with the level-of-detail evaluation (a camera and a scale → near/far visibility) while
   *  mounted — the viewer's handle lets another camera (the export's) set detail. Absent = nothing
   *  is exposed. */
  lodRef?: MutableRefObject<((camera: Camera, lodScale: number, areaScale: number) => void) | null>;
  /** The part to outline, on the body that owns it — every mesh of it (a part may be built in
   *  several materials); null = none. */
  highlight?: PieceHit | null;
  /** The outline's colour — the page's accent, read by the viewer. */
  outlineColour?: string;
  /** A product's own room: see-through glass is physical (MaterialCache, DECIDE 3b). Fixed per viewer. */
  physicalGlass?: boolean;
  /** The event's own light, in every lit material (./room-light.ts). Fixed per viewer. */
  hall?: RoomLight | null;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const get = useThree((s) => s.get);
  // The picture's height: a bigger one keeps the full shapes farther.
  // The store's ratio and never the canvas's own: that one falls while the camera moves (MotionQuality),
  // and shapes must not change with it.
  const heightPx = useThree(fullHeight);
  // Created once per mount; disposed on unmount. A disposed geometry or texture is re-uploaded by
  // three on its next draw, so a StrictMode double-mount costs an upload, never a blank frame.
  const gl = useThree((s) => s.gl);
  const caches = useMemo<Caches>(
    () => ({ geometry: new GeometryCache(), material: new MaterialCache(invalidate, gl.capabilities.getMaxAnisotropy(), physicalGlass, null, hall), hall: hall !== null }),
    [invalidate, gl, physicalGlass, hall],
  );
  // Read by what runs between renders: a form just made is drawn, and a camera's detail asked for again.
  const detail = useRef([lodScale, areaScale] as const);
  useLayoutEffect(() => {
    detail.current = [lodScale, areaScale];
  }, [lodScale, areaScale]);
  /** True while another camera's detail is on (an export): a form made meanwhile waits for the live one. */
  const lent = useRef(false);
  const registry = useMemo(() => new LodRegistry(), []);
  useLayoutEffect(
    () =>
      registry.onForm(() => {
        if (lent.current) return;
        // The forms alone: the camera may be on its way, and what is near or far waits for it to settle.
        if (registry.deal(get().camera, detail.current[0], fullHeight(get()))) invalidate();
      }),
    [registry, get, invalidate],
  );
  useEffect(() => () => registry.maker.dispose(), [registry]);
  const bodies = useMemo(() => mergeBodies(scene.nodes.filter((n): n is BodyNode => n.kind === "body")), [scene]);
  const clouds = useMemo(() => emitterClouds(scene.nodes.filter((n): n is EmitterNode => n.kind === "emitter")), [scene]);
  useEffect(
    () => () => {
      caches.geometry.dispose();
      caches.material.dispose();
    },
    [caches],
  );
  useEffect(() => {
    caches.geometry.sweep(new Set(bodies.map((b) => b.id)));
    registry.maker.sweep();
    // …and the pictures made for a colour or a print the scene no longer has (a colour tried on a cloth
    // and left): up to 1024² each, in a viewer that is never unmounted (MaterialCache.sweepPictures).
    caches.material.sweepPictures(refsOf(bodies));
    invalidate();
  }, [bodies, caches, registry, invalidate]);
  useEffect(() => {
    invalidate();
  }, [mood, author, invalidate]);
  // Every LED face shines by the mood (lib/scene/led.ts): a uniform written in place before the frame,
  // and again whenever a new body may have made a glow material — never a light, never a recompile.
  useLayoutEffect(() => {
    const glow = caches.material.setGlow(GLOW_BY_MOOD[mood]);
    // …every shade lit from within glows over its own shading by the mood too…
    const lit = caches.material.setLit(LIT_BY_MOOD[mood]);
    // …and every contact shadow is as dark as the mood says (lib/scene/contact.ts), the same way.
    const contact = caches.material.setContact(CONTACT_BY_MOOD[mood]);
    // …and so are petals hung overhead as bright.
    const bounce = caches.material.setBounce(BOUNCE_BY_MOOD[mood]);
    // …and the up-lights on the curtains as strong.
    const wash = caches.material.setWash(WASH_BY_MOOD[mood]);
    // …and the lamps that crystal and metal show are the mood's (./cut-crystal.ts).
    const lamps = caches.material.setLamps(mood);
    if (glow || lit || contact || bounce || wash || lamps) invalidate();
  }, [mood, bodies, caches, invalidate]);

  // The bodies register in their own layout effects, which run before this one: a new scene is
  // evaluated against the camera where it stands before its first frame.
  useLayoutEffect(() => {
    registry.evaluate(get().camera, lodScale, areaScale, fullHeight(get()));
    invalidate();
  }, [scene, lodScale, areaScale, registry, get, invalidate, heightPx]);
  useCameraSettle((camera) => {
    if (registry.evaluate(camera, lodScale, areaScale, fullHeight(get()))) invalidate();
  });
  // Nothing is made while the camera moves (./scene-forms.ts). On a walk or a tour the things ahead take
  // their finer forms on the way, every REDEAL_M, before this very frame is drawn: waiting for the camera
  // to settle would walk up to a table still drawn for across the hall.
  const pose = useRef(new Matrix4());
  useFrame(({ camera }) => {
    if (pose.current.equals(camera.matrixWorld)) return;
    pose.current.copy(camera.matrixWorld);
    registry.cameraMoved(camera, lodScale, fullHeight(get()), lent.current);
  });
  useEffect(() => {
    if (!lodRef) return;
    lodRef.current = (camera, scale, areas) => {
      lent.current = camera !== get().camera;
      registry.evaluate(camera, scale, areas, judgedHeight(fullHeight(get()), lent.current));
    };
    return () => {
      lodRef.current = null;
    };
  }, [lodRef, registry, get]);

  return (
    <>
      {bodies.map((body) => (
        <BodyView
          key={`b:${body.id}`}
          body={body}
          caches={caches}
          registry={registry}
          lit={highlight !== null && highlight.owner === body.owner ? highlight.piece : null}
          outlineColour={outlineColour}
        />
      ))}
      {clouds.map((cloud) => (
        <EmitterCloudView key={`c:${cloud.key}`} cloud={cloud} mood={mood} caches={caches} />
      ))}
      {author && scene.nodes.map((node) => (node.kind === "label" ? <LabelView key={`l:${node.id}`} node={node} /> : null))}
    </>
  );
}
