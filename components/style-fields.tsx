"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { withStyleChange, type ElementStyle, type DashPattern, type StyleChange, type StyleKey } from "@/lib/element-style";
import { controlClassName, fieldLabelClassName } from "./control";
import { NumberField } from "./number-field";
import { Select, type SelectOption } from "./select";
import { ColourPopover, type ColourExtraTab } from "./colour-picker";

const DASH_OPTIONS: SelectOption[] = [
  { value: "solid", label: "רציף" },
  { value: "dashed", label: "מקווקו" },
  { value: "dotted", label: "מנוקד" },
];

const HEX_RE = /^[0-9a-fA-F]{0,6}$/;

/** How a field reads when a multi-selection's members differ on it (EVE-187): a colour or the dash
 *  says it in words, the way the studio's block of mixed chairs does ("כיסאות שונים"); a number is a
 *  blank box with the dash placeholder, as a mixed rotation is (QuickTurn). */
const MIXED_LABEL = "שונים";
const MIXED_DASH = "__mixed";

const toHex = (value: string | undefined) => (value ?? "").replace("#", "").toUpperCase();

// One paint row, the side panel's colour field (2026-11-09, the user's redesign): the label over a
// control-high box holding the swatch (it opens THE colour picker, components/colour-picker.tsx —
// names, saved, recent, the full picker; EVE-142), the hex code beside it, and — once a colour is set
// — its opacity and the ✕ that takes it away. A paint that isn't set reads as `emptyLabel` over a
// checkerboard swatch; typing a full 6-digit hex or picking a colour turns it on, emptying the hex
// field or the ✕ turns it off.
export function ColorField({
  label,
  value,
  opacity,
  emptyLabel,
  onChange,
  onLive,
  onCommit,
  onOpacityChange,
  onClear,
  hideLabel = false,
  extraTab,
  opacityMixed = false,
}: {
  label: string;
  /** The label is not drawn — a heading of the caller's says it. It still names the field. */
  hideLabel?: boolean;
  value: string | undefined;
  /** 0–1; undefined reads as fully opaque, same convention as resolveStyle's own default. */
  opacity: number | undefined;
  /** The opacity differs across a multi-selection (EVE-187): the box is blank until one is typed,
   *  which then reaches every member. */
  opacityMixed?: boolean;
  emptyLabel: string;
  onChange: (value: string | undefined) => void;
  /** Given, every move of a drag in the picker goes here instead of `onChange`, and `onCommit` comes
   *  when the drag ends — so a host with an undo history makes one drag ONE step (QA VS-8). */
  onLive?: (value: string) => void;
  onCommit?: () => void;
  /** A second tab in the picker's panel beside "צבע" (an image or texture, EVE-133). */
  extraTab?: ColourExtraTab;
  /** Absent = no opacity field (a shade's swatch is a colour, no more). */
  onOpacityChange?: (opacity: number | undefined) => void;
  /** The colour AND its opacity gone, in ONE change. Two changes in a row both read the style as it
   *  was before either: the second put back the colour the first had just taken away, which is how
   *  the ✕ used to do nothing. */
  onClear: () => void;
}) {
  const hasColor = value != null;
  const focused = useRef(false);
  const [hexText, setHexText] = useState(() => toHex(value));
  useEffect(() => {
    if (!focused.current) setHexText(toHex(value));
  }, [value]);

  const pct = Math.round((opacity ?? 1) * 100);

  return (
    <div className="min-w-0">
      <span className={hideLabel ? "sr-only" : fieldLabelClassName}>{label}</span>
      {/* Built on controlClassName's own geometry (h-10, rounded-sm) so it stands level with the
          NumberFields and Selects round it, and focused like one: `control-group` (app/globals.css)
          moves the focus ring off whichever input inside has it and onto this box. */}
      <div className={`${controlClassName} control-group flex items-center gap-1.5 px-1.5`}>
        {/* The swatch opens the app's colour picker (a press, not the OS dialog). */}
        <ColourPopover label={label} value={value} onChange={onChange} onLive={onLive} onCommit={onCommit ? () => onCommit() : undefined} extraTab={extraTab} />

        {/* The code reads left to right but sits against the swatch, at the box's start. */}
        <input
          type="text"
          dir="ltr"
          value={hexText}
          placeholder={emptyLabel}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(e) => {
            const raw = e.target.value.replace("#", "");
            if (!HEX_RE.test(raw)) return;
            setHexText(raw.toUpperCase());
            if (raw.length === 6) onChange(`#${raw}`);
            else if (raw.length === 0) onClear();
          }}
          onBlur={() => {
            focused.current = false;
            setHexText(toHex(value)); // an incomplete hex (1–5 digits) snaps back to the last real value
          }}
          aria-label={`${label} - קוד צבע`}
          className="w-0 min-w-0 flex-1 bg-transparent text-right text-xs nums text-ink placeholder:text-quiet"
        />

        {hasColor && onOpacityChange && (
          <>
            <div className="h-4 w-px shrink-0 bg-border" />
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={opacityMixed ? "" : pct}
              placeholder={opacityMixed ? "—" : undefined}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw !== "" && !/^\d{0,3}$/.test(raw)) return;
                const n = raw === "" ? 0 : parseInt(raw, 10);
                onOpacityChange(Math.max(0, Math.min(100, n)) / 100);
              }}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  onOpacityChange(Math.min(100, pct + 5) / 100);
                } else if (e.key === "ArrowDown") {
                  e.preventDefault();
                  onOpacityChange(Math.max(0, pct - 5) / 100);
                }
              }}
              aria-label={`${label} - שקיפות`}
              className="w-7 bg-transparent text-end text-xs nums text-ink placeholder:text-quiet"
            />
            <span className="text-xs text-muted">%</span>
            <button
              type="button"
              onClick={onClear}
              aria-label={`הסרת ${label}`}
              title={`הסרת ${label}`}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:bg-inset hover:text-ink"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// Free-form per-element style controls (fill/stroke colour + opacity, stroke width, dash) — shared
// by the hall editor's stage/bar inspector, the studio table inspector, and the catalog appearance
// editor (the item's look, and each shape's own). Walls don't carry a style (see
// lib/element-style.ts), so this never appears for one.
export function StyleFields({
  style,
  onChange,
  strokeWidthDefault,
  fillLabel = "מילוי",
  strokeLabel = "קו מתאר",
  fillOnly = false,
  lineOnly = false,
  emptyLabel = "ללא",
  onLiveChange,
  onCommit,
  fillExtraTab,
  mixed,
}: {
  style: ElementStyle | undefined;
  /** A second way in BESIDE the fill colour, in its picker (EVE-133 — a texture or a picture). */
  fillExtraTab?: ColourExtraTab;
  /** The whole style after the edit, and beside it what the edit changed (EVE-187): a host that
   *  edits several styles at once writes the change alone onto each one's own (`featuresStyleWrite`,
   *  lib/venues/colour-writes.ts), never the shown style, which holds only what they share. */
  onChange: (style: ElementStyle | undefined, change: StyleChange) => void;
  /** A colour picker being dragged — every move, before the colour is settled; then `onCommit`.
   *  Absent, every move is an `onChange` (ColorField's onLive). */
  onLiveChange?: (style: ElementStyle | undefined, change: StyleChange) => void;
  /** The keys a multi-selection's members differ on (`sharedStyle`, lib/element-style.ts): each such
   *  field reads as mixed, and whatever is set in it reaches all of them. `style` is then what they
   *  share. */
  mixed?: ReadonlySet<StyleKey>;
  onCommit?: () => void;
  /** The caller's own default stroke width — shown at rest so the field never displays a number the element isn't actually drawn with. */
  strokeWidthDefault: number;
  fillLabel?: string;
  strokeLabel?: string;
  /** Only the colour row — for what is drawn as a picture rather than an outline (a lawn, a palm),
   *  whose drawing reads the fill as its tint and has no line of its own to style. Offering the line
   *  rows there was offering controls that did nothing. */
  fillOnly?: boolean;
  /** Only the line rows — for what is lines and no inside (a shape drawn as lines only). */
  lineOnly?: boolean;
  /** What an unset colour reads as — "ללא", or "כמו הפריט" where unset means inherited. */
  emptyLabel?: string;
}) {
  const id = useId();
  // The change laid over the style shown (`withStyleChange` drops what it takes away, and an
  // all-cleared style collapses back to `undefined` instead of leaving an empty `{}` in the saved
  // document), handed on with the change itself.
  const patch = (p: StyleChange, to: (style: ElementStyle | undefined, change: StyleChange) => void = onChange) => to(withStyleChange(style, p), p);
  const isMixed = (key: StyleKey) => mixed?.has(key) ?? false;
  const live = (key: "fill" | "stroke") => (onLiveChange ? (v: string) => patch({ [key]: v }, onLiveChange) : undefined);

  return (
    <div className="flex w-full min-w-0 flex-col gap-2.5">
      {!lineOnly && (
        <ColorField
          label={fillLabel}
          value={style?.fill}
          opacity={style?.fillOpacity}
          opacityMixed={isMixed("fillOpacity")}
          emptyLabel={isMixed("fill") ? MIXED_LABEL : emptyLabel}
          onChange={(v) => patch({ fill: v })}
          onLive={live("fill")}
          onCommit={onCommit}
          onOpacityChange={(v) => patch({ fillOpacity: v })}
          onClear={() => patch({ fill: undefined, fillOpacity: undefined })}
          extraTab={fillExtraTab}
        />
      )}
      {!fillOnly && (
        <>
          <ColorField
            label={strokeLabel}
            value={style?.stroke}
            opacity={style?.strokeOpacity}
            opacityMixed={isMixed("strokeOpacity")}
            emptyLabel={isMixed("stroke") ? MIXED_LABEL : emptyLabel}
            onChange={(v) => patch({ stroke: v })}
            onLive={live("stroke")}
            onCommit={onCommit}
            onOpacityChange={(v) => patch({ strokeOpacity: v })}
            onClear={() => patch({ stroke: undefined, strokeOpacity: undefined })}
          />
          {/* Side by side, each label over its field, the two halves of the panel's width. */}
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <label htmlFor={`${id}-width`} className={fieldLabelClassName}>
                עובי קו
              </label>
              <NumberField
                id={`${id}-width`}
                decimals={1}
                min={0.5}
                step={0.5}
                value={style?.strokeWidthPx ?? strokeWidthDefault}
                blank={isMixed("strokeWidthPx")}
                placeholder={isMixed("strokeWidthPx") ? "—" : undefined}
                onChange={(v) => patch({ strokeWidthPx: v })}
                className="w-full"
              />
            </div>
            <div className="min-w-0">
              <span className={fieldLabelClassName}>סגנון קו</span>
              <Select
                value={isMixed("dash") ? MIXED_DASH : (style?.dash ?? "solid")}
                onChange={(v) => v !== MIXED_DASH && patch({ dash: v === "solid" ? undefined : (v as DashPattern) })}
                options={isMixed("dash") ? [{ value: MIXED_DASH, label: MIXED_LABEL }, ...DASH_OPTIONS] : DASH_OPTIONS}
                className="w-full"
                aria-label="סגנון קו"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
