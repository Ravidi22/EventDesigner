// WHICH FINISH FIELDS A PART REALLY TAKES — the item editor offers a field on a part only where the
// 3D reads it (2026-11-30, plan 2 task 2; spec docs/superpowers/specs/2026-11-29-item-editor-parts-
// and-finishes-design.md). "Do not offer what does nothing": a colour on a chandelier's bulb, a pattern
// on its drum shade, an open frame on a chair's seat would each be a control that changes nothing.
//
// The table is PROVEN, not believed: scripts/part-fields.check.ts builds a sample of every converted
// kind in every style, sets each field on each part and compares the scenes — every field offered
// must change the build, on its own style wherever that style builds the part; a part withheld
// entirely must take no colour; and every field a style does read is offered, but the few that check
// names in NOT_OFFERED (each with why, and said again here where it is withheld). When a recipe starts
// reading a field (or stops), that check fails and says where; `npx tsx scripts/part-fields.check.ts
// --print` shows what it proves, sample by sample.
//
// A part a style does not build in a given row (a cushion on a chair without one, a lamp's fringe) is
// still offered when its kind's recipe can build it: the editor's tree shows it as absent. A part the
// style never reads is withheld there.
//
// Pure: no React, no three. Run: npm run check:part-fields
import type { SymbolKind } from "./symbols";
import { partsOf, ROOT, type PartDef, type PartKey } from "./part-registry";
import { CATEGORY_BY_ID } from "./categories";

export type FinishField = "colour" | "material" | "shine" | "pattern" | "relief" | "open";
/** Every field, in the finish card's order. */
export const FINISH_FIELDS: readonly FinishField[] = ["colour", "material", "shine", "pattern", "relief", "open"];
/** The fields the ROOT may take. Never its colour — the root's colour is the shown shade's swatch —
 *  and never an open frame, which is a shade's. */
export const ROOT_FIELDS: readonly FinishField[] = ["material", "shine", "pattern", "relief"];

/** Whether a picture has no parts of its own in the registry (lib/catalog/part-registry.ts partsOf) —
 *  its root alone; a row with no picture (`kind` absent) counts. The one predicate: the room's generic
 *  root dressing (lib/scene/items.ts rootDressed), the migration (./finish-migrate.ts) and the table
 *  below all ask it. */
export const isUnconverted = (kind: SymbolKind | undefined | null, style?: string): boolean => !kind || partsOf(kind, style).length === 0;

/** The unconverted kinds whose root MATERIAL the room's generic dressing leaves alone (lib/scene/
 *  items.ts rootDressed): a recipe that builds in it already or keeps its own (a bar, the no-picture
 *  fallback's extrude, a column's metal). Their shine is still dressed, so the root offers it alone. And
 *  the migration (./finish-migrate.ts) promotes an old root material into the root's finish for these
 *  alone — on every other unconverted kind it was never built in, and is dropped. */
export const ROOT_MATERIAL_ELSEWHERE: ReadonlySet<SymbolKind | null> = new Set<SymbolKind | null>([null, "bar", "column"]);

/** The unconverted kinds whose root takes no finish at all: flowers (each bloom its own colour,
 *  instanced), light (an LED strip's glowing face) and the cloth on a rail — a sail and a ceiling drape,
 *  which the event room builds along their ties (./build.ts sailBody, ceilingDrapeBody) without the
 *  generic dressing, as it does a curtain. */
export const NO_ROOT_FINISH: ReadonlySet<SymbolKind> = new Set<SymbolKind>(["flowers", "centerpiece", "led", "sail", "ceiling-drape", "curtain"]);

/** The style a kind is built in when its row names none — the recipe reads "no style" as this one
 *  (chairStyleOf, chandelierOf, lampShadeOf), so the table does too. A kind not here builds "no style"
 *  as a picture of its own (a candlestick by its footprint, a vase by its name). */
export const DEFAULT_STYLE: Partial<Record<SymbolKind, string>> = { chair: "dining", chandelier: "arms", lamp: "empire" };

type Fields = readonly FinishField[];
const NONE: Fields = [];
/** A surface: its colour, material, shine and pattern. */
const SURFACE: Fields = ["colour", "material", "shine", "pattern"];
/** A surface that may be turned glass: and its relief. */
const GLASSY: Fields = [...SURFACE, "relief"];
/** A shade: all of it, and an open frame of ribs and rings. */
const SHADE: Fields = [...GLASSY, "open"];

interface KindFields {
  /** Every part of the kind (its slots, its root) → the fields it takes in every style… */
  parts: Record<PartKey, Fields>;
  /** …unless its style says otherwise: style → part → the fields it takes in that style. */
  styles?: Record<string, Record<PartKey, Fields>>;
}

/** The converted kinds (lib/catalog/part-registry.ts), as scripts/part-fields.check.ts proves them. */
const TABLE: Partial<Record<SymbolKind, KindFields>> = {
  chair: {
    // Nothing on a chair is turned glass, and nothing on it is a shade.
    parts: { [ROOT]: ["material", "shine", "pattern"], frame: SURFACE, legs: SURFACE, seat: SURFACE, back: SURFACE, backPanel: SURFACE, cushion: SURFACE, skirt: SURFACE },
    // A ghost chair is one clear moulding: no frame of its own to finish (its legs still take theirs).
    styles: { ghost: { frame: NONE } },
  },
  lamp: {
    parts: {
      [ROOT]: ["material", "shine", "pattern", "relief"],
      base: GLASSY,
      stem: GLASSY,
      shade: SHADE,
      "shade.outside": SHADE,
      // The lining: built once it says something; never relief of its own (it follows the outside's).
      "shade.inside": SURFACE,
      trim: SURFACE,
      fringe: SURFACE,
      bulb: GLASSY,
      finial: SURFACE,
      arm: SURFACE,
    },
  },
  candlestick: {
    // The frame's parts (2026-12-08: base · neck · body · cup) take what the frame reaches on them; a
    // relief only where the part is turned (a foot's lathe, a turned body) — a collar and a cup are
    // cylinders, never pressed; a single candle's foot is a plain disc (its own relief comes from the
    // frame's, which still reaches a foot that is turned).
    parts: { [ROOT]: ["material", "shine", "pattern", "relief"], frame: GLASSY, base: SURFACE, neck: SURFACE, body: GLASSY, finial: SURFACE, cup: SURFACE, arms: SURFACE, candles: SURFACE, guards: GLASSY, drops: SURFACE, shades: GLASSY },
    styles: {
      // Glass sleeves on a metal frame, rods on a base: no glass frame to press a relief into.
      sleeves: { frame: SURFACE, body: SURFACE },
      rods: { frame: SURFACE, body: SURFACE },
      // A candelabrum's foot is turned; a row's stems and a fan's stem are cylinders (no body relief).
      ring: { base: GLASSY },
      tiered: { base: GLASSY },
      row: { base: GLASSY, body: SURFACE },
      fan: { base: GLASSY, body: SURFACE },
      // A cluster of glasses (pillar, floating or powder candles), a tray of pillars, a lantern and a
      // fire trough build their own body as they always did: no frame finish, and the item's material,
      // shine and pattern reach nothing (the candles are wax) — but a fire trough's low body is built in
      // the item's material (concrete unless it says; read through the finish model since plan 2 task 3,
      // so the root's new material reaches it as the old `material` always did). The floating and
      // powder candles' glasses and a round trough's glass chimney still take the item's relief; a
      // lantern's flat panes are its guards' — never pressed. The tray's 12 mm lip does turn ribbed
      // under a relief (the glass rule reaches any wide lathe), but a tray is not a glass to press —
      // withheld (NOT_OFFERED in scripts/part-fields.check.ts).
      // Their candles' cups are their own metal, never the frame's: no cup finish either.
      cluster: { [ROOT]: NONE, frame: NONE, cup: NONE },
      floating: { [ROOT]: ["relief"], frame: NONE, cup: NONE },
      powder: { [ROOT]: ["relief"], frame: NONE, cup: NONE },
      fire: { [ROOT]: ["material", "relief"], frame: NONE, cup: NONE },
      pillars: { [ROOT]: NONE, frame: NONE, cup: NONE },
      lantern: { [ROOT]: NONE, frame: NONE, guards: SURFACE, cup: NONE },
    },
  },
  vase: {
    parts: { [ROOT]: ["material", "shine", "pattern", "relief"], body: GLASSY, "body.outside": GLASSY, "body.inside": GLASSY, foot: GLASSY, rim: SURFACE, handles: SURFACE },
  },
  chandelier: {
    parts: {
      [ROOT]: ["material", "shine", "pattern"],
      frame: SURFACE,
      // Split out of the frame (2026-12-08): the turned column, the crown, the chain; the drip pans out
      // of the arms.
      column: SURFACE,
      crown: SURFACE,
      // The chain rises to a CEILING, and the one-item room has none, so nothing the editor shows builds
      // it: withheld until that room hangs it (the event room dresses it as stated all the same).
      chain: NONE,
      bobeches: SURFACE,
      arms: SURFACE,
      candles: SURFACE,
      // The light itself: its glass and filament are the bulb's own (a pendant's Edison bulb turns
      // ribbed under a relief only because the glass rule reaches any lathe) — withheld (NOT_OFFERED).
      bulb: NONE,
      shade: GLASSY,
      armShades: GLASSY,
      // A drum's cloth takes its colour alone — no material, shine or pattern yet.
      drum: ["colour"],
      globes: SHADE,
      // The floral hoop's greenery and blooms are drawn in their own colours.
      flowers: NONE,
      tiers: SURFACE,
      crystal: SURFACE,
    },
    styles: {
      // A classic arms piece hangs its stones on tiers but builds no tier ring of its own.
      // …its turned column and crown take a relief, as the frame does.
      arms: { [ROOT]: ["material", "shine", "pattern", "relief"], frame: GLASSY, column: GLASSY, crown: GLASSY, tiers: NONE },
      crystal: { [ROOT]: ["material", "shine", "pattern", "relief"], frame: GLASSY, column: GLASSY, crown: GLASSY },
      pendants: { [ROOT]: ["material", "shine", "pattern", "relief"], shade: SHADE },
      drums: { shade: ["colour"] },
    },
  },
};

const keysOf = (kind: SymbolKind | undefined, style: string | undefined): PartKey[] => partsOf(kind, style).flatMap((p) => [p.key, ...(p.slots ?? []).map((s) => s.key)]);

/**
 * The finish fields part `key` of a picture of `kind` in `style` takes — what the editor's finish card
 * shows for it; [] = the editor does not offer the part. A key the registry does not list for that
 * kind and style takes nothing.
 */
export function finishFieldsOf(kind: SymbolKind | undefined, style: string | undefined, key: PartKey, category?: string): readonly FinishField[] {
  const table = kind && TABLE[kind];
  if (isUnconverted(kind, style) || !table) {
    // An unconverted kind, or no picture: its root alone — its material and its shine, which the room
    // builds its body in (lib/scene/items.ts rootDressed; scripts/part-fields.check.ts proves each on
    // the kind's first row). A kind whose recipe keeps its own material says so (ROOT_MATERIAL_ELSEWHERE).
    // A row hung on a rail (a curtain, a rod, a strip) is built along it, never by the generic dressing.
    if (key !== ROOT || (kind && NO_ROOT_FINISH.has(kind)) || (category && CATEGORY_BY_ID[category]?.rails?.length)) return NONE;
    return ROOT_MATERIAL_ELSEWHERE.has(kind ?? null) ? ["shine"] : ["material", "shine"];
  }
  if (key !== ROOT && !keysOf(kind, style).includes(key)) return NONE;
  const s = style ?? DEFAULT_STYLE[kind];
  return (s !== undefined ? table.styles?.[s]?.[key] : undefined) ?? table.parts[key] ?? NONE;
}

/**
 * The parts the editor offers for a picture of `kind` in `style`: the registry's (partsOf), in its
 * order, each that takes a field itself or through one of its slots — with only the slots that take
 * one. `category` withholds what a railed row (a curtain, a rod, a strip) takes nothing on, as
 * finishFieldsOf does.
 */
export function offeredParts(kind: SymbolKind | undefined, style: string | undefined, category?: string): PartDef[] {
  const takes = (key: PartKey) => finishFieldsOf(kind, style, key, category).length > 0;
  const out: PartDef[] = [];
  for (const p of partsOf(kind, style)) {
    const slots = p.slots?.filter((s) => takes(s.key));
    if (!takes(p.key) && !slots?.length) continue;
    out.push(slots && slots.length !== p.slots?.length ? { ...p, slots } : p);
  }
  return out;
}
