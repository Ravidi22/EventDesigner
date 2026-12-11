// THE PARTS A ROOM BUILT — what the item editor's tree lists (every part a recipe named and the
// one-item scene drew) and the look each was drawn in (its row's swatch), and who a click in the
// viewer names: the part (`Part.piece`, lib/catalog/part-registry.ts) and the body it belongs to.
// The picking itself is the viewer's (components/scene/drawn-bodies.ts pieceOfHit).
//
// Pure. Run: npm run check:scene-pieces
import type { PartKey } from "@/lib/catalog/part-registry";
import { stackOutline, turnedStacks } from "./part-forms";
import type { RevolvePoint } from "@/lib/catalog/types";
import type { BodyNode, MaterialRef, Scene } from "./types";

/** What a click in the viewer landed on: a part, and the body that owns it (`ownerOf`) — a composite's
 *  arrangement has a seat on every chair. */
export type PieceHit = { piece: PartKey; owner: string };

/** Who a body's picks name: the document or venue thing its tag names, else the body itself. */
export const ownerOf = (body: BodyNode): string => body.tag.id ?? body.id;

/** The bodies the viewer draws: those placed at least once. */
const drawn = (scene: Scene): BodyNode[] => scene.nodes.filter((n): n is BodyNode => n.kind === "body" && n.instances.length > 0);

/** Every part a recipe named in `scene`, once each. */
export function builtPieces(scene: Scene): Set<PartKey> {
  const out = new Set<PartKey>();
  for (const b of drawn(scene)) for (const p of b.parts) if (p.piece !== undefined) out.add(p.piece);
  return out;
}

/** Each built part's look: the material of the FIRST part tagged with it — its own, else its body's. */
export function pieceLooks(scene: Scene): Map<PartKey, MaterialRef> {
  const out = new Map<PartKey, MaterialRef>();
  for (const b of drawn(scene)) for (const p of b.parts) if (p.piece !== undefined && !out.has(p.piece)) out.set(p.piece, p.material ?? b.material);
  return out;
}

/** Who owns each built part: the owner (`ownerOf`) of the FIRST body tagged with it. In a one-item
 *  scene these are the item's bodies — an untagged builder body is owned by its builder id, which
 *  encodes the shade, so the editor reads it off each build rather than naming the item itself. */
export function pieceOwners(scene: Scene): Map<PartKey, string> {
  const out = new Map<PartKey, string>();
  for (const b of drawn(scene)) for (const p of b.parts) if (p.piece !== undefined && !out.has(p.piece)) out.set(p.piece, ownerOf(b));
  return out;
}

/** A turned part's envelope in the build, in mm: its widest radius, its height and where its bottom
 *  stands — the FIRST stack's (./part-forms.ts `turnedStacks`): part mode's proportions and the
 *  read-only מידות under the "צורה" card. */
export type PartEnvelope = {
  r: number;
  h: number;
  z0: number;
  /** What r 1 of the part's form is in mm — its own stack's radius, also once it was reshaped. */
  unitR: number;
  /** Its axis in the body's frame: parts on one axis are each other's neighbours in part mode. */
  x: number;
  y: number;
  /** Its side outline as built, as a form's fractions (./part-forms.ts stackOutline) — what part mode
   *  and "משלכם" start from when the part has no form of its own. */
  outline: RevolvePoint[];
};

/** Which built parts can take a turned form (spec 2026-12-08 §3, Plan 1 Task 4): those with at least
 *  one axis-standing stack in a drawn body — loose and instanced alike — and each one's first
 *  envelope. What the stack rule refuses (a tilted rod, a chain of balls) is not turnable. */
export function turnableParts(scene: Scene): { turnable: Set<PartKey>; envelopes: Map<PartKey, PartEnvelope> } {
  const turnable = new Set<PartKey>();
  const envelopes = new Map<PartKey, PartEnvelope>();
  for (const b of drawn(scene))
    for (const s of turnedStacks(b.parts)) {
      turnable.add(s.piece);
      if (!envelopes.has(s.piece)) envelopes.set(s.piece, { r: s.r, h: s.z1 - s.z0, z0: s.z0, unitR: s.unitR, x: s.x, y: s.y, outline: stackOutline(b.parts, s) });
    }
  return { turnable, envelopes };
}
