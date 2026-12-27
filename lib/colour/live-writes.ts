// How a colour field reaches a history (EVE-167 on /halls, EVE-186 in the studio): one drag in the
// colour picker is ONE undo step.
//
// The picker (components/colour-picker.tsx) sends a drag across its square or hue bar as `onLive` on
// every move and ONE `onCommit` at the end, and a one-shot pick (a name, a swatch, a typed hex) as
// `onChange`. A host with history reaches it three ways: `apply` is one undo step; `live` is a frame
// of a gesture still running, where the first frame opens the step and every later one overwrites
// it; `settle` is its end. A field handed `onChange` alone gets every move there instead, and one
// drag is dozens of Ctrl+Z.
//
// Each screen builds the three ways from its own history in lib, and its files only pass them on:
// /halls with `structureWrites` / `zoneWrites` (lib/venues/colour-writes.ts, over
// lib/studio/use-history.ts), the studio with `designWrites` (lib/studio/colour-writes.ts, over
// lib/design-document/actions.ts's `gestureFrame` / `gestureEnd`). check:colour-writes (/halls) and
// check:studio-colour-writes replay drags through each factory, and read every colour control on
// both screens for its live path and every host for the pass-through (lib/colour/control-wiring.ts).

/** The three ways an edit reaches the history. `W` is what one edit is: a structure updater on the
 *  /halls selection bar, a zone patch in the zone dialog, a style or a contour in the studio. */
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

/** The same for StyleFields, whose live path is `onLiveChange`. StyleFields sends the whole style and,
 *  beside it, what the edit changed (`StyleChange`, lib/element-style.ts); a writer that needs the
 *  change (a multi-selection's look, EVE-187) takes it as its second argument, and both reach it. */
export function styleWrites<S, W, M extends unknown[] = []>(to: PlanWrites<W>, write: (style: S, ...more: M) => W) {
  return {
    onChange: (style: S, ...more: M) => to.apply(write(style, ...more)),
    onLiveChange: (style: S, ...more: M) => to.live(write(style, ...more)),
    onCommit: () => to.settle(),
  };
}
