// What each control of StyleFields (components/style-fields.tsx) sends, as plain functions of the
// style it shows (EVE-187's review). StyleFields holds hooks, so no check can call it and fire its
// controls: an edit built wrong there (an empty change, the wrong key) made every /halls look do
// nothing, and no check saw it. Here it is pure, and lib/venues/colour-writes.check.ts drives every
// control through the writers /halls hands them to. StyleFields only lays these onto its fields.
import { withStyleChange, type DashPattern, type ElementStyle, type StyleChange, type StyleKey } from "./element-style";

/** One of StyleFields' two ways out (`onChange` / `onLiveChange`): the whole style after the edit,
 *  and beside it what the edit changed. */
export type StyleSink = (style: ElementStyle | undefined, change: StyleChange) => void;

/** The dash Select's value while the members differ on it: an option that says so, and that sets
 *  nothing when it is picked again. */
export const DASH_MIXED = "__mixed";

/** A colour row (the fill, or the line). */
export interface PaintControls {
  /** The colour shown: undefined when none is set, or when the members differ on it. */
  value: string | undefined;
  opacity: number | undefined;
  /** The members differ on the colour. The row still offers its opacity and its ✕, so one press
   *  takes the colour away from all of them (a mixed colour had no ✕, review of PR #132). */
  mixed: boolean;
  /** The opacity box reads "—": the opacities differ, or the colours do (then a member may have no
   *  colour of its own, and the box would claim a number it is not drawn with). */
  opacityMixed: boolean;
  pick: (colour: string | undefined) => void;
  /** Every move of a picker drag, when the host has a live path; otherwise the picker sends `pick`. */
  live: ((colour: string) => void) | undefined;
  setOpacity: (opacity: number | undefined) => void;
  /** The ✕: the colour and its opacity gone, in ONE change. */
  clear: () => void;
}

export interface StyleControls {
  fill: PaintControls;
  stroke: PaintControls;
  width: { value: number | undefined; mixed: boolean; set: (px: number) => void };
  /** `value` is DASH_MIXED while the members differ. */
  dash: { value: DashPattern | typeof DASH_MIXED; mixed: boolean; pick: (value: string) => void };
}

/** StyleFields' controls over `style` (for a multi-selection, what its members share, `sharedStyle`),
 *  `mixed` the keys they differ on. Each edit is the change laid over the style shown
 *  (`withStyleChange`, which drops what it takes away and collapses an emptied style to undefined),
 *  handed on WITH the change, so a host editing several styles writes the change alone onto each
 *  one's own (`featuresStyleWrite`, lib/venues/colour-writes.ts). */
export function styleControls(style: ElementStyle | undefined, mixed: ReadonlySet<StyleKey> | undefined, onChange: StyleSink, onLiveChange?: StyleSink): StyleControls {
  const send = (change: StyleChange, to: StyleSink = onChange) => to(withStyleChange(style, change), change);
  const isMixed = (key: StyleKey) => mixed?.has(key) ?? false;
  const paint = (colour: "fill" | "stroke", opacity: "fillOpacity" | "strokeOpacity"): PaintControls => ({
    value: style?.[colour],
    opacity: style?.[opacity],
    mixed: isMixed(colour),
    opacityMixed: isMixed(opacity) || isMixed(colour),
    pick: (v) => send({ [colour]: v }),
    live: onLiveChange ? (v) => send({ [colour]: v }, onLiveChange) : undefined,
    setOpacity: (v) => send({ [opacity]: v }),
    clear: () => send({ [colour]: undefined, [opacity]: undefined }),
  });
  return {
    fill: paint("fill", "fillOpacity"),
    stroke: paint("stroke", "strokeOpacity"),
    width: { value: style?.strokeWidthPx, mixed: isMixed("strokeWidthPx"), set: (px) => send({ strokeWidthPx: px }) },
    dash: {
      value: isMixed("dash") ? DASH_MIXED : (style?.dash ?? "solid"),
      mixed: isMixed("dash"),
      pick: (v) => {
        if (v !== DASH_MIXED) send({ dash: v === "solid" ? undefined : (v as DashPattern) });
      },
    },
  };
}

/** ArrowUp (1) / ArrowDown (-1) in a colour's opacity box (ColorField): 5% from the number it
 *  shows, held to 0–100%. NOTHING (null) while it shows "—": there is no number to step from, and
 *  stepping from an unset opacity's 100% wrote 95% onto every member of the selection. */
export function opacityStep(opacity: number | undefined, mixed: boolean, dir: 1 | -1): number | null {
  if (mixed) return null;
  const pct = Math.round((opacity ?? 1) * 100);
  return Math.max(0, Math.min(100, pct + 5 * dir)) / 100;
}
