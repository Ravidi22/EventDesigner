// The drawn bodies' arithmetic on three's objects, kept apart from React and drei so the Node checks
// load neither (drei's CJS build asks for `require("three")` and Node warns): which bodies are drawn as
// ONE instanced mesh (`mergeBodies`), each instance's matrix in the set it is drawn in
// (`instanceMatrix`, `instanceMatrixIn` — ./scene-rules.ts splitMirrored says which set), and the part
// a hit on a drawn mesh names (`pieceOfHit`). ./scene-nodes.tsx draws with all of it.
import { Matrix4, type Object3D, Quaternion, Vector3 } from "three";
import { toWorld, worldRotationY } from "@/lib/scene/frame";
import type { BodyNode, Transform } from "@/lib/scene/types";
import { ownerOf, type PieceHit } from "@/lib/scene/pieces";
import { geometrySignature } from "./scene-geometry";

const UP = new Vector3(0, 1, 0);
const ACROSS = new Vector3(1, 0, 0);
const scratchP = new Vector3();
const scratchQ = new Quaternion();
const scratchLean = new Quaternion();
const scratchSpin = new Quaternion();
const scratchS = new Vector3();

/** A transform's turn as three's quaternion: the plan's rotation about +y, then its lean about the
 *  thing's own x (plan +z toward +y is three's +y toward +z, a positive turn about x — the box
 *  part's tilt rule), then its spin about its own up axis (lib/scene/frame.ts applyTransform). */
export function instanceQuaternion(t: Transform, out: Quaternion): Quaternion {
  out.setFromAxisAngle(UP, worldRotationY(t.rotationDeg));
  if (t.tiltDeg) out.multiply(scratchLean.setFromAxisAngle(ACROSS, (t.tiltDeg * Math.PI) / 180));
  if (t.spinDeg) out.multiply(scratchSpin.setFromAxisAngle(UP, worldRotationY(t.spinDeg)));
  return out;
}

/** An instance's matrix, three's own T·R·S from `toWorld` and `worldRotationY`: position =
 *  toWorld(at), the turn above, and a scale of (mirrored ? −1 : 1)·s across and s along — the plan's
 *  translate · rotate · mirror · scale, in metres. */
export function instanceMatrix(t: Transform, out: Matrix4): Matrix4 {
  const [x, y, z] = toWorld(t.at);
  scratchP.set(x, y, z);
  instanceQuaternion(t, scratchQ);
  const s = t.scale ?? 1;
  scratchS.set(t.mirrored ? -s : s, 1, s);
  return out.compose(scratchP, scratchQ, scratchS);
}

/** The scale a MIRRORED SET's mesh wears (./scene-rules.ts splitMirrored): a mirror across its own x.
 *  Its object matrix then has a negative determinant, and three draws it as it draws one mirrored
 *  mesh — front faces wound clockwise — so the set is right side out: a lined lamp's lining inside,
 *  its cloth outside, lit from the side it faces. */
export const SET_MIRROR: readonly [number, number, number] = [-1, 1, 1];
const MIRROR = new Matrix4().makeScale(...SET_MIRROR);

/** An instance's matrix inside the mesh of its set: in a plain set its own; in a mirrored set with the
 *  set's mirror taken back off first (SET_MIRROR × this = the instance where it stands), so every
 *  instance of that set is a proper matrix and the winding is turned by the mesh alone. */
export function instanceMatrixIn(t: Transform, mirroredSet: boolean, out: Matrix4): Matrix4 {
  instanceMatrix(t, out);
  return mirroredSet ? out.premultiply(MIRROR) : out;
}

/** A body as the viewer draws it — merged with its twins (`mergeBodies`) — and the owner its picks
 *  name: the builder's node's (lib/scene/pieces.ts ownerOf), read BEFORE the merge renames it. */
export type DrawnBody = BodyNode & { owner: string };

const drawnOf = new WeakMap<BodyNode, DrawnBody>();
const kept = new WeakSet<DrawnBody>();

/** Bodies that would draw the same geometry in the same material with the same shadow and level-of-
 *  detail behaviour are drawn as ONE instanced mesh: forty identical candlesticks, thirty tables of
 *  one type. The builder keeps them apart (each has its own tag for the checks and the author's
 *  hover name); the viewer is where the draw calls are counted. */
export function mergeBodies(nodes: readonly BodyNode[]): DrawnBody[] {
  const out = new Map<string, DrawnBody>();
  for (const b of nodes) {
    // A body built once and handed over again (BodyNode.kept): the same drawn body, so its mesh stays.
    const was = b.kept && drawnOf.get(b);
    if (was && !out.has(was.id)) {
      out.set(was.id, was);
      continue;
    }
    // A body that hides past a distance was cut by REGION on purpose (lib/scene/tableware.ts: the
    // settings of each part of the room): merged, its nearest instance would always be close. The same
    // for one that shows only PAST a distance (a flower area's far flowers): merged, the whole hall's
    // would vanish the moment the camera came near any of them.
    // A `keepPieces` body (the one-item scene) is its own mesh per part: never merged with another.
    const key = `${b.keepPieces ? `${b.id}|` : ""}${geometrySignature(b)}|${b.tag.type}|${b.castShadow ?? true}|${b.lod ? `${b.lod.tier}:${b.lod.beyondMm}|${b.id}` : ""}`;
    const id = `m:${key}`;
    const have = out.get(id);
    if (have) {
      // Never into a kept one: it is handed to the next rebuild too.
      if (kept.has(have)) out.set(id, { ...have, instances: [...have.instances, ...b.instances] });
      else have.instances.push(...b.instances);
      continue;
    }
    const drawn = { ...b, id, owner: ownerOf(b), instances: [...b.instances] };
    if (b.kept) {
      drawnOf.set(b, drawn);
      kept.add(drawn);
    }
    out.set(id, drawn);
  }
  return [...out.values()];
}

/** The part a pick landed on, and its owner: the nearest `userData.piece` on the hit object or above
 *  it, with the nearest `userData.owner` from there up. Null for a part no recipe named (`piece:
 *  null` — the floor, a merged room body), for anything carrying no piece at all, for a piece nobody
 *  owns, and for the sky (`noPick`). For the editor's click-to-select. */
export function pieceOfHit(object: Object3D): PieceHit | null {
  for (let o: Object3D | null = object; o; o = o.parent) {
    const data = o.userData;
    if (!data) continue;
    if (data.noPick) return null;
    if (!("piece" in data)) continue;
    if (typeof data.piece !== "string") return null;
    for (let p: Object3D | null = o; p; p = p.parent) if (typeof p.userData?.owner === "string") return { piece: data.piece, owner: p.userData.owner };
    return null;
  }
  return null;
}
