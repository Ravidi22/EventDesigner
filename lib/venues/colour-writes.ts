// A /halls colour field's writes (EVE-167): one drag in the colour picker is ONE undo step.
//
// The picker (components/colour-picker.tsx) sends a drag across its square or hue bar as `onLive` on
// every move and ONE `onCommit` at the end, and a one-shot pick (a name, a swatch, a typed hex) as
// `onChange`. /halls reaches the venue's history three ways (app/(app)/halls/halls-screen.tsx):
// `apply` is one undo step (`editStructure`, hist.set); `live` is a frame of a gesture still running,
// where the first frame opens the step and every later one overwrites it (`dragStructure`,
// hist.amend); `settle` is its end (hist.commit). Before this every /halls colour field passed only
// `onChange`, so the picker sent each move there and one drag was dozens of Ctrl+Z.
//
// The three ways in are built HERE, from the plan's history (`structureWrites`, `zoneWrites`), and the
// screen only passes them through: halls-screen hands the selection bar and the zone dialog what the
// factories return, and halls-selection.tsx, led-panel.tsx and zone-dialog.tsx spread
// `colourWrites` / `styleWrites` over it with one of the fields' writers below. So which history call
// a frame makes is decided in one place the check drives: check:colour-writes replays drags through
// the factories over the real history rules (lib/studio/use-history.ts), and reads every colour
// control on /halls for its live path and every host for the pass-through (PR #129's review: the
// mapping used to sit in the screen, where no check reached it).
import type { ElementStyle } from "@/lib/element-style";
import { doorLookPatch } from "./door-look";
import { ledColourPatch } from "./led";
import { rimPatch } from "./rim";
import { updateEntrance, updateFeature, type VenueStructure } from "./structure";
import type { Zone } from "./zone";

/** The three ways an edit reaches the history. `W` is what one edit is: a structure updater on the
 *  selection bar, a zone patch in the zone dialog. */
export interface PlanWrites<W> {
  /** One undo step. */
  apply: (w: W) => void;
  /** A frame of a gesture still running: the first opens the step, every later one overwrites it. */
  live: (w: W) => void;
  /** The gesture's end: the step closes, so the next edit is a step of its own. */
  settle: () => void;
}

/** ColorField's and ColourPopover's three callbacks, from ONE writer of the value. */
export function colourWrites<V, W>(to: PlanWrites<W>, write: (value: V) => W) {
  return {
    onChange: (value: V) => to.apply(write(value)),
    onLive: (value: V) => to.live(write(value)),
    onCommit: () => to.settle(),
  };
}

/** The same for StyleFields, whose live path is `onLiveChange`. */
export function styleWrites<S, W>(to: PlanWrites<W>, write: (style: S) => W) {
  return {
    onChange: (style: S) => to.apply(write(style)),
    onLiveChange: (style: S) => to.live(write(style)),
    onCommit: () => to.settle(),
  };
}

export type StructureEdit = (s: VenueStructure) => VenueStructure;

/** The part of the plan's history (lib/studio/use-history.ts) the writes use: `set` is one step,
 *  `amend` a frame of a gesture (the first opens the step, every later one overwrites it), `commit`
 *  its end. A read-only plan's `set` and `amend` do nothing (halls-screen), and so do the writes. */
export interface PlanHistory<P> {
  set: (next: (prev: P) => P) => void;
  amend: (next: (prev: P) => P) => void;
  commit: () => void;
}

/** What the writes reach of /halls' plan state (halls-screen's PlanState). */
interface PlanParts {
  structure: VenueStructure;
  zones: Zone[];
}

/** The plan's structure edits: a pick through `set`, a drag's frames through `amend`, its end through
 *  `commit`. `settleWalls` re-lays what follows the walls (face surfaces, LED, curtains) inside the
 *  same entry, frame by frame. It is halls-screen's `editStructure` / `dragStructure` too, so the
 *  selection bar and the plan's own drags write one way. */
export function structureWrites<P extends PlanParts>(hist: PlanHistory<P>, settleWalls: (before: VenueStructure, after: VenueStructure) => VenueStructure): PlanWrites<StructureEdit> {
  const edit = (fn: StructureEdit) => (p: P): P => ({ ...p, structure: settleWalls(p.structure, fn(p.structure)) });
  return {
    apply: (fn) => hist.set(edit(fn)),
    live: (fn) => hist.amend(edit(fn)),
    settle: () => hist.commit(),
  };
}

/** One zone's edits from its dialog (zone-dialog.tsx), as patches of that zone: the same three ways. */
export function zoneWrites<P extends PlanParts>(hist: PlanHistory<P>, zoneId: string): PlanWrites<Partial<Zone>> {
  const edit = (patch: Partial<Zone>) => (p: P): P => ({ ...p, zones: p.zones.map((z) => (z.id === zoneId ? { ...z, ...patch } : z)) });
  return {
    apply: (patch) => hist.set(edit(patch)),
    live: (patch) => hist.amend(edit(patch)),
    settle: () => hist.commit(),
  };
}

// Each writer reads its element off the structure being edited, never the render's copy: a drag's
// frames can land faster than the bar re-renders.

/** A door's colour (EVE-135's look; absent = its finish's own tone). */
export const doorColourWrite =
  (doorId: string) =>
  (colour: string | undefined): StructureEdit =>
  (s) => {
    const door = s.entrances.find((e) => e.id === doorId);
    return door ? updateEntrance(s, doorId, doorLookPatch(door, { colour: colour ?? null })) : s;
  };

/** The look of one feature, or of several at once (the multi-selection's "מראה"). */
export const featuresStyleWrite =
  (ids: readonly string[]) =>
  (style: ElementStyle | undefined): StructureEdit =>
  (s) =>
    ids.reduce((acc, id) => updateFeature(acc, id, { style }), s);

/** A pool's or a surface's rim tint (lib/venues/rim.ts). */
export const rimStyleWrite =
  (featureId: string) =>
  (style: ElementStyle | undefined): StructureEdit =>
  (s) => {
    const f = s.features.find((x) => x.id === featureId);
    return f ? updateFeature(s, featureId, rimPatch(f, { style })) : s;
  };

/** A venue LED strip's colour (lib/venues/led.ts). */
export const ledColourWrite =
  (featureId: string) =>
  (colour: string): StructureEdit =>
  (s) => {
    const f = s.features.find((x) => x.id === featureId);
    return f ? updateFeature(s, featureId, ledColourPatch(f, colour)) : s;
  };

/** A zone's tint and frame, from its dialog (zone-dialog.tsx): a patch of the zone. */
export const zoneStyleWrite = (style: ElementStyle | undefined): Partial<Zone> => ({ style });
