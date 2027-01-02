// Where the builders put what they build — and where instancing happens.
//
// A builder describes ONE thing in that thing's own frame (a chair, an arrangement's heads, a
// candlestick) and says where it stands. The collector places it: a one-off becomes a body with
// one instance; anything that asks to be INSTANCED (`InstanceRequest`, by key) is merged with
// every other request of the same key in the room — all the chiavari chairs in ivory, all the rose
// heads in blush — into one BodyNode with many instances, which the viewer draws as one instanced
// mesh. No builder needs to know what else is in the room, and no viewer needs to group anything.
//
// Transforms compose through ./frame.ts: a request's `at` is in the frame of the item it belongs
// to, the item's `at` in the room (or a table's frame, composed by the caller) — the SVG nesting,
// in data.
import { applyTransform, compose } from "./frame";
import { withCutBeads } from "./gems";
import { contactRequest, footprintBox, type ContactOn } from "./contact";
import type { Footprint } from "@/lib/studio/footprint";
import { type BodyNode, type EmitterNode, type LabelNode, type MaterialRef, type NodeTag, type Part, type SceneNode, type Transform, type Vec3 } from "./types";

/** "Draw this geometry here, and share it with everything else that asks with the same key." */
export interface InstanceRequest {
  /** Everything that must be equal for two requests to share a geometry: kind, style, size,
   *  colour — e.g. `chair:chiavari:#f7f6fc:420x340x900`. */
  key: string;
  parts: Part[];
  material: MaterialRef;
  tag: NodeTag;
  lod?: BodyNode["lod"];
  castShadow?: boolean;
  /** BodyNode.fine: a bead, a wire or a bud, which far off may be drawn in a simpler form. */
  fine?: true;
  /** In the frame of the item (or table, or stage) the request belongs to. */
  at: Transform;
  /** A copy hung on an arm (Part.tie's reading): the rod and size passes move it with its point of that arm. */
  tie?: Part["tie"];
}

export interface EmitterRequest {
  /** In the item's frame. */
  at: Vec3;
  radiusMm: number;
  colour: string;
  strength: number;
  /** EmitterNode.glowOnly. */
  glowOnly?: true;
  /** A light tied to a point of an arm — Part.tie's reading (plan 2026-12-16 part shapes 7, G7): the rod
   *  pass moves it as that point of the arm moved, the size pass by that arm's lift. A lamp ties EVERY
   *  light its head carries, at any f — along the arm (a globe on a gooseneck, a candle on an antler) or
   *  at its end (f = 1, lamps.ts onArm) — so a lamp's lights never go by `riddenBy`. An untied light at a
   *  run's end (a candlestick's flame) rides that end by where it stands (`riddenBy`). Never drawn:
   *  `emit` copies the fields above alone. */
  tie?: Part["tie"];
}

/** What an item builder returns: the item's own one-off parts (in the item's frame), the parts it
 *  wants instanced across the room, and what glows. */
export interface ItemBuild {
  parts: Part[];
  material: MaterialRef;
  instanced: InstanceRequest[];
  emitters: EmitterRequest[];
}

export const emptyBuild = (material: MaterialRef): ItemBuild => ({ parts: [], material, instanced: [], emitters: [] });

/** Does this material carry a PICTURE — the designer's `image` (stretched or tiled) or a fabric photo
 *  pattern: something printed on one face, which a mirror must never turn backwards? */
const hasPicture = (m: MaterialRef | undefined): boolean => !!m && (!!m.image?.url || (m.pattern?.kind === "image" && !!m.pattern.url));

const flipped = (m: MaterialRef): MaterialRef => (hasPicture(m) ? { ...m, pictureFlipped: true } : m);

/** A PICTURE NEVER READS MIRRORED (EVE-184, Ravid 2026-12-26). A mirrored thing — a rug, a table, a
 *  stage, a backdrop, any item (`Placement.mirrored`, or a mirrored frame it stands in) — is drawn
 *  with a mirrored transform, which turns its SHAPE over (a half-moon rug's curve to the other side)
 *  and, with it, every picture laid on it: lettering read backwards. A picture is printed on one face,
 *  so its instances that stand mirrored get their pictures' materials marked `pictureFlipped`, and the
 *  viewer lays those UVs flipped across (components/scene/scene-geometry.ts) — the shape stays
 *  mirrored, the picture reads as it was printed. A body standing both ways is split in two, the
 *  mirrored half under `<id>|read`. Every body passes here, whatever built it. Bodies with no
 *  picture, or no mirrored instance, are the same objects. */
export function readRight(bodies: readonly BodyNode[]): BodyNode[] {
  const out: BodyNode[] = [];
  for (const b of bodies) {
    if (!b.instances.some((t) => t.mirrored) || !(hasPicture(b.material) || b.parts.some((p) => hasPicture(p.material)))) {
      out.push(b);
      continue;
    }
    const plain = b.instances.filter((t) => !t.mirrored);
    const mirrored = b.instances.filter((t) => t.mirrored);
    const turned: BodyNode = { ...b, material: flipped(b.material), parts: b.parts.map((p) => (p.material && hasPicture(p.material) ? { ...p, material: flipped(p.material) } : p)), instances: mirrored };
    if (plain.length) out.push({ ...b, instances: plain }, { ...turned, id: `${b.id}|read` });
    else out.push(turned);
  }
  return out;
}

export class SceneCollector {
  private readonly oneOffs: BodyNode[] = [];
  private readonly shared = new Map<string, BodyNode>();
  private readonly whole: BodyNode[] = [];
  private readonly emitters: EmitterNode[] = [];
  private readonly labels: LabelNode[] = [];
  private n = 0;

  /** A one-off body at one or many transforms (a wall, a table top, a stage deck). */
  body(id: string, tag: NodeTag, material: MaterialRef, parts: Part[], instances: Transform[], extra?: Partial<Pick<BodyNode, "lod" | "castShadow">>): void {
    if (!parts.length || !instances.length) return;
    this.oneOffs.push({ kind: "body", id, parts, material, instances, tag, ...extra });
  }

  /** A shared geometry placed at `at` (composed with `outer` when the request lives in a nested
   *  frame): merged with every other request of the same key. */
  instance(req: InstanceRequest, outer?: Transform): void {
    if (!req.parts.length) return;
    const at = outer ? compose(outer, req.at) : req.at;
    const have = this.shared.get(req.key);
    if (have) {
      have.instances.push(at);
      return;
    }
    const node: BodyNode = { kind: "body", id: `i:${req.key}`, parts: req.parts, material: req.material, instances: [at], tag: req.tag };
    if (req.lod) node.lod = req.lod;
    if (req.castShadow !== undefined) node.castShadow = req.castShadow;
    if (req.fine) node.fine = true;
    this.shared.set(req.key, node);
  }

  /** A contact shadow (./contact.ts) under a footprint `widthMm` × `depthMm` centred on `at`'s
   *  origin, on the floor `at` stands on — merged with every contact of its size in the room. */
  contact(widthMm: number, depthMm: number, at: Transform, centre?: { x: number; y: number }, on: ContactOn = Math.abs(at.at.z) < 1 ? "floor" : "platform", minMm?: number): void {
    const req = contactRequest(widthMm, depthMm, centre && (centre.x || centre.y) ? { at: { x: centre.x, y: centre.y, z: 0 }, rotationDeg: 0 } : undefined, on, minMm);
    if (req) this.instance(req, at);
  }

  /** A contact under a footprint, at the thing's own transform `at` (`share` of its box — ./contact.ts
   *  footprintBox). */
  contactUnder(footprint: Footprint, at: Transform, share = 1, minMm?: number): void {
    const box = footprintBox(footprint, share);
    this.contact(box.w, box.d, at, box.centre, undefined, minMm);
  }

  emit(e: EmitterRequest, outer?: Transform): void {
    const at = outer ? applyTransform(outer, e.at) : e.at;
    this.emitters.push({ kind: "emitter", id: `e:${this.n++}`, at, radiusMm: e.radiusMm, colour: e.colour, strength: e.strength, ...(e.glowOnly ? { glowOnly: true } : {}) });
  }

  label(id: string, at: Vec3, text: string): void {
    this.labels.push({ kind: "label", id, at, text });
  }

  /** Place a whole `ItemBuild` at `at`: its own parts as one body there, its instanced parts
   *  merged by key, its emitters carried into the room. */
  item(id: string, tag: NodeTag, built: ItemBuild, at: Transform, extra?: Partial<Pick<BodyNode, "lod" | "castShadow">>): void {
    // Its crystal beads as cut stones (./gems.ts), once every pass that moves a part is done.
    const build = withCutBeads(built);
    this.body(id, tag, build.material, build.parts, [at], extra);
    for (const req of build.instanced) this.instance(req, at);
    for (const e of build.emitters) this.emit(e, at);
  }

  /** Bodies already standing in the room (./flower-area-nodes.ts). */
  add(nodes: readonly BodyNode[]): void {
    this.whole.push(...nodes);
  }

  nodes(): SceneNode[] {
    return [...this.whole, ...readRight(this.oneOffs), ...readRight([...this.shared.values()]), ...this.emitters, ...this.labels];
  }

  stats(): { bodies: number; instances: number; emitters: number } {
    let instances = 0;
    for (const b of this.whole) instances += b.instances.length;
    for (const b of this.oneOffs) instances += b.instances.length;
    for (const b of this.shared.values()) instances += b.instances.length;
    return { bodies: this.whole.length + this.oneOffs.length + this.shared.size, instances, emitters: this.emitters.length };
  }
}
