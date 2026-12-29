// A bulb, the ONE builder of a bulb's glass, filament and light (Track G, QA fix cycle 4 — glass-kinds.md
// §2.3). Pure: zero Three.js. Every bulb builder calls it — sami-pendants.ts addEdisonBulb and lamps.ts
// bulbAt are thin wrappers — so the bulb rounds (G1: an envelope lit by the mood, a hairpin or cage
// filament, one emitter per bulb) change this file and not forty call sites.
//
// Round G0 builds EXACTLY today's bulb: the caller hands the parts and the light it built before
// (`today`), and addBulb lays them as they were, the envelope TAGGED as a bulb (MaterialRef.glass
// "bulb") — and with its type (MaterialRef.bulb) only where one is stated: the row's `appearance.bulb`,
// set on the tagged envelope by items.ts withGlassKinds. Nothing reads either tag yet, so the room is
// drawn as before. The spec's fields (shape, size, filament) are carried for G1, which builds from them.
import type { BulbKind } from "@/lib/catalog/types";
import type { EmitterRequest, ItemBuild } from "./collect";
import type { Part, Vec3 } from "./types";

/** The glass's form: an ST64 teardrop, a round globe, a big G125 globe, a tube, a candle flame bulb. */
export type BulbShape = "edison" | "globe" | "g125" | "tube" | "candle";
/** What glows inside it: two strands from the stem, a squirrel cage, a helix, or none seen (opal). */
export type FilamentShape = "hairpin" | "cage" | "spiral" | "none";

/** A bulb today, exactly as its builder made it before round G0 (in the build's frame, each part already
 *  tagged with its piece): its glass, its filament, a glow inside it, and its light. G1 drops this and
 *  builds the bulb from the spec. */
export interface TodayBulb {
  envelope: Part;
  filament?: Part;
  core?: Part;
  emitter?: EmitterRequest;
}

export interface BulbSpec {
  /** The bulb's axis on the plan (x, y) and the foot of its glass (z), in the build's frame. */
  at: Vec3;
  /** The top of its glass, where the socket holds it. */
  topZ: number;
  shape: BulbShape;
  radiusMm: number;
  heightMm: number;
  /** Amber, clear or warm — only when someone STATED it (the row's `appearance.bulb`); absent = the
   *  builder's own look. Never a default chosen here. */
  type?: BulbKind;
  filament: FilamentShape;
  /** G0: the bulb as it was built (`TodayBulb`). */
  today: TodayBulb;
}

/** Lay one bulb in `b`: in G0 the parts and the light it always had, in that order, its envelope tagged
 *  `glass: "bulb"` (and `bulb: type` where a type is stated). */
export function addBulb(b: ItemBuild, spec: BulbSpec): void {
  const { envelope, filament, core, emitter } = spec.today;
  b.parts.push(envelope.material ? { ...envelope, material: { ...envelope.material, glass: "bulb", ...(spec.type ? { bulb: spec.type } : {}) } } : envelope);
  if (filament) b.parts.push(filament);
  if (core) b.parts.push(core);
  if (emitter) b.emitters.push(emitter);
}
