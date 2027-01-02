"use client";

import type { ReactNode } from "react";
import { ArrowUpFromLine, BrickWall, ChartPie, Cylinder, Donut, Frame, Magnet, Move, Paintbrush, Rainbow, Repeat as RepeatIcon } from "lucide-react";
import { ARC_SWEEP, type ArcSpec, canHollow, FRONT_BEND_MAX_DEG, FRONT_THICK_MM, type HollowSpec, type MapShape, type Pin, type PinMode, type Repeat, type RepeatAlong, type RevolvePoint, RING_GAP, type RingSpec, SHAPE_LABEL, type ShapeInfill, type ShapePart } from "@/lib/catalog/types";
import { arcSpecOf, buildHollow, type BuiltOutline, defaultHollowBand, frontFace, hollowGapSide, hollowOuter, hollowSideNames, placedPartOutline, type RingShape, ringSpecOf, roundSizeMm, sampledBounds, uShapeBandOf } from "@/lib/studio/footprint";
import { flatRing, inradiusOf } from "@/lib/studio/label-anchor";
import { REVOLVE_LABEL, revolveFormOf } from "@/lib/element/revolve";
import { bakesTurn, hollowAcross } from "@/lib/catalog/shape-list";
import { DIAMOND_RELIEF_MM, DIAMOND_SIZE_MM, DRIP_DROP_MM, DRIP_SPACING_MM, cleanInfill, defaultInfill, diamondRelief, infillLabel, type InfillKind } from "@/lib/catalog/infill";
import { bendKeepingMiddle, toPlan } from "@/lib/element/front";
import { Segmented } from "@/components/segmented";
import { ltr, Note, PanelRow } from "@/components/inspector-bar";
import { NumberField } from "@/components/number-field";
import { Select } from "@/components/select";
import { fieldLabelClassName } from "@/components/control";
import { FoldRow } from "@/components/fold-row";
import { Button } from "@/components/button";
import { StyleFields } from "@/components/style-fields";
import { cmOf, mmToCm, PaintSummary } from "./shape-bars";
import { RevolveFields, type RevolveTiles } from "../revolve-editor";
import { ElevationView } from "../elevation-view";
import { surfaceLabel, SurfacePicker } from "../surface-picker";
import { LIBRARY_DATA_MAX, SAVED_OUTLINE_MAX, libraryDataBytes, shapeToLibrary } from "@/lib/catalog/library";
import { SaveToLibrary } from "./library-save";

const DEFAULT_PRESET_MM = { w: 1600, h: 900 };

const SWEEP_PRESETS = [
  ["180", "חצי"],
  ["120", "שליש"],
  ["90", "רבע"],
  ["270", "¾"],
] as const;

/** The two numbers an arc has beyond its diameter — how much of the circle, and how wide the band.
 *  Shared by the base shape and by a part, which is an arc by exactly the same rule. */
function ArcFields({
  idPrefix,
  diameterMm,
  arc,
  onChange,
}: {
  idPrefix: string;
  diameterMm: number;
  arc?: ArcSpec;
  onChange: (arc: ArcSpec) => void;
}) {
  const spec = arcSpecOf(diameterMm || DEFAULT_PRESET_MM.w, arc);
  return (
    <div className="space-y-2.5">
      <Segmented
        label="כמה מהעיגול"
        value={String(spec.sweepDeg)}
        options={SWEEP_PRESETS}
        onChange={(v) => onChange({ ...spec, sweepDeg: Number(v) })}
      />
      <div>
        <PanelRow label="זווית (°)" htmlFor={`${idPrefix}-sweep`}>
          <NumberField
            id={`${idPrefix}-sweep`}
            decimals={0}
            min={ARC_SWEEP.min}
            max={ARC_SWEEP.max}
            commitOnBlur
            value={spec.sweepDeg}
            onChange={(v) => onChange({ ...spec, sweepDeg: v })}
            className="w-20"
          />
        </PanelRow>
        <PanelRow label="רוחב הרצועה (ס״מ)" htmlFor={`${idPrefix}-band`}>
          <NumberField
            id={`${idPrefix}-band`}
            decimals={0}
            min={5}
            commitOnBlur
            value={mmToCm(spec.bandMm)}
            onChange={(v) => onChange({ ...spec, bandMm: Math.round(v * 10) })}
            className="w-20"
          />
        </PanelRow>
      </div>
    </div>
  );
}

const CIRCLE_SWEEPS = [["360", "מלא"], ...SWEEP_PRESETS] as const;

/** How much of a circle it is (MapAppearance.arc.sweepDeg on a "circle") — all of it, a half, a
 *  third, a quarter, or any angle. Under 360 it is a solid slice; the "מילוי" chip hollows it, and
 *  its two radii opened make the old קשת חלולה. */
function CircleSweepFields({ idPrefix, sweepDeg, onChange }: { idPrefix: string; sweepDeg: number; onChange: (sweepDeg: number) => void }) {
  return (
    <div className="space-y-2.5">
      <Segmented label="כמה מהעיגול" value={String(sweepDeg)} options={CIRCLE_SWEEPS} onChange={(v) => onChange(Number(v))} />
      <PanelRow label="זווית (°)" htmlFor={`${idPrefix}-sweep`}>
        <NumberField id={`${idPrefix}-sweep`} decimals={0} min={ARC_SWEEP.min} max={360} commitOnBlur value={sweepDeg} onChange={onChange} className="w-20" />
      </PanelRow>
    </div>
  );
}

/** A circle's sweep as stored: absent for the whole circle. */
const sweepPatch = (deg: number): ArcSpec | undefined => (deg >= 360 ? undefined : { sweepDeg: Math.max(ARC_SWEEP.min, Math.round(deg)), bandMm: 0 });
const sweepValue = (arc: ArcSpec | undefined) => (arc && arc.sweepDeg < 360 ? ltr(`${arc.sweepDeg}°`) : "מלא");

/** A slice's straight sides — its two radii, or the one chord of a half — as edge numbers; null for
 *  the whole circle. A slice made hollow, or re-cut while hollow, is opened along them: that is the
 *  banana table, the curved partition, what the קשת חלולה was. Closed again by hand if wanted. */
function sliceRadii(diameterMm: number | undefined, arc: ArcSpec | undefined): number[] | null {
  if (!arc || arc.sweepDeg >= 360) return null;
  const o = hollowOuter("circle", { diameterMm, arc });
  return o.outline.map((_, i) => i).filter((i) => !o.edgeCurves?.[i]);
}

const GAP_AT = [
  ["left", "שמאל"],
  ["center", "מרכז"],
  ["right", "ימין"],
] as const;

/** The hollow curved shapes, which share a spec (RingSpec) and these fields; null for any other. */
const ringShapeOf = (s: MapShape): RingShape | null => (s === "oval-ring" || s === "horseshoe" || s === "rounded-u" ? s : null);

/** The chip on the bar that opens the ring fields, named for the thing being set. */
const RING_LABEL: Record<RingShape, string> = { "oval-ring": "טבעת", horseshoe: "פרסה", "rounded-u": "ח מעוגלת" };

/** What a hollow curved shape has beyond its two measurements: how wide the band is, and the opening
 *  the staff get in by — how wide, and (on the oval) where along the bottom run. Shared by the base
 *  shape and by a part, which is a ring by exactly the same rule. */
function RingFields({
  idPrefix,
  shape,
  widthMm,
  depthMm,
  ring,
  onChange,
}: {
  idPrefix: string;
  shape: RingShape;
  widthMm: number;
  depthMm: number;
  ring?: RingSpec;
  onChange: (ring: RingSpec) => void;
}) {
  const spec = ringSpecOf(widthMm || DEFAULT_PRESET_MM.w, depthMm || DEFAULT_PRESET_MM.h, ring, shape);
  const oval = shape === "oval-ring";
  // A rounded ח has no opening to set: its sides are the arcs, and its modules cannot be shortened.
  const opens = shape !== "rounded-u";
  return (
    <div className="space-y-2.5">
      <div>
        <PanelRow label="רוחב הרצועה (ס״מ)" htmlFor={`${idPrefix}-band`}>
          <NumberField
            id={`${idPrefix}-band`}
            decimals={0}
            min={5}
            commitOnBlur
            value={mmToCm(spec.bandMm)}
            onChange={(v) => onChange({ ...spec, bandMm: Math.round(v * 10) })}
            className="w-20"
          />
        </PanelRow>
        {opens && (
          <PanelRow label={oval ? "פתח (ס״מ)" : "פתח ליד הקיר (ס״מ)"} htmlFor={`${idPrefix}-gap`}>
            <NumberField
              id={`${idPrefix}-gap`}
              decimals={0}
              min={0}
              commitOnBlur
              value={mmToCm(spec.gapMm)}
              onChange={(v) => onChange({ ...spec, gapMm: Math.round(v * 10) })}
              className="w-20"
            />
          </PanelRow>
        )}
      </div>
      {oval && <Segmented label="מיקום הפתח" value={spec.gapAt} options={GAP_AT} onChange={(gapAt) => onChange({ ...spec, gapAt })} />}
      <Note>
        {oval
          ? `הפתח ברצועה הישרה התחתונה - לפחות ${mmToCm(RING_GAP.min)} ס״מ, או 0 לטבעת סגורה (כניסה דרך דלפק מתרומם; קו דק מסמן אותו). סובבו את הפריט על התוכנית כדי להפנות אותו.`
          : shape === "horseshoe"
            ? "הצד הפתוח הוא צד הקיר. הפתח הוא כמה הרגל התחתונה נעצרת לפני הקיר - 0 כשהיא מגיעה עד אליו. סובבו או שקפו את הפריט על התוכנית כדי להפנות אותו."
            : "החצי העליון של אליפסה חלולה: הצלע הישרה למעלה ורבע קשת יורד מכל צד עד הקיר, שהוא הצד הפתוח למטה. סובבו את הפריט על התוכנית כדי להפנות אותו."}
      </Note>
    </div>
  );
}

/** The square ח's one number beyond its box: how deep its counter is (uShapeBandOf). Stored as the
 *  band of its RingSpec, like the curved bars' — so stretching the bar keeps a 60cm counter at 60cm
 *  instead of thickening it with the arms. Shared by the base shape and a part. */
function CounterFields({ idPrefix, widthMm, depthMm, ring, onChange }: { idPrefix: string; widthMm: number; depthMm: number; ring?: RingSpec; onChange: (ring: RingSpec) => void }) {
  const band = uShapeBandOf(widthMm || DEFAULT_PRESET_MM.w, depthMm || DEFAULT_PRESET_MM.h, ring);
  return (
    <div className="space-y-2">
      <PanelRow label="עומק הדלפק (ס״מ)" htmlFor={`${idPrefix}-band`}>
        <NumberField
          id={`${idPrefix}-band`}
          decimals={0}
          min={5}
          commitOnBlur
          value={mmToCm(band)}
          onChange={(v) => onChange({ ...ring, bandMm: Math.round(v * 10) })}
          className="w-20"
        />
      </PanelRow>
      <Note>{ring?.bandMm ? "נשאר קבוע כשמשנים את הרוחב והעומק של הח׳." : "כרגע שליש מהצלע הקצרה - מספר שתקלידו יישאר קבוע גם כשמשנים את הגודל."}</Note>
    </div>
  );
}

const FILL_OPTIONS = [
  ["solid", "מלא"],
  ["hollow", "חלול"],
] as const;

const GAP_ALONG = [
  ["start", "התחלה"],
  ["center", "מרכז"],
  ["end", "סוף"],
] as const;

const INFILL_OPTIONS = [
  ["plain", "רגיל"],
  ["diamond", "יהלום"],
  ["drips", "נטיפים"],
] as const;

/** A length in centimetres to one decimal, as a field shows it. */
const cm1 = (mm: number) => Math.round(mm) / 10;

/** The shape's FILL PATTERN (EVE-134, lib/catalog/infill.ts): plain, a quilted diamond across its face,
 *  or hanging drips filling it — and their sizes, typed in centimetres and stored in whole mm (every
 *  change ONE step, through cleanInfill). Shared by the base shape and a part. */
function InfillFields({ idPrefix, infill, onChange }: { idPrefix: string; infill?: ShapeInfill; onChange: (infill: ShapeInfill | undefined) => void }) {
  const now = cleanInfill(infill);
  const set = (next: ShapeInfill) => onChange(cleanInfill(next));
  const field = (key: string, label: string, valueMm: number, range: { min: number; max: number }, decimals: number, write: (mm: number) => ShapeInfill) => (
    <PanelRow label={label} htmlFor={`${idPrefix}-${key}`}>
      <NumberField
        id={`${idPrefix}-${key}`}
        decimals={decimals}
        min={range.min / 10}
        max={range.max / 10}
        commitOnBlur
        value={cm1(valueMm)}
        onChange={(v) => {
          if (v > 0) set(write(Math.round(v * 10)));
        }}
        className="w-20"
      />
    </PanelRow>
  );
  return (
    <div className="mb-3 space-y-2.5">
      <Segmented label="דוגמת מילוי" value={now?.kind ?? "plain"} options={INFILL_OPTIONS} onChange={(v) => onChange(v === now?.kind ? now : defaultInfill(v as InfillKind | "plain"))} />
      {now?.kind === "diamond" && (
        <div>
          {field("diamond-size", "גודל יהלום (ס״מ)", now.sizeMm, DIAMOND_SIZE_MM, 0, (mm) => ({ ...now, sizeMm: mm }))}
          {field("diamond-relief", "עומק התפר (ס״מ)", diamondRelief(now), DIAMOND_RELIEF_MM, 1, (mm) => ({ ...now, reliefMm: mm }))}
        </div>
      )}
      {now?.kind === "drips" && (
        <div>
          {field("drips-spacing", "מרווח בין שורות (ס״מ)", now.spacingMm, DRIP_SPACING_MM, 1, (mm) => ({ ...now, spacingMm: mm }))}
          {field("drips-drop", "גודל טיפה (ס״מ)", now.dropMm, DRIP_DROP_MM, 1, (mm) => ({ ...now, dropMm: mm }))}
        </div>
      )}
      {now?.kind === "diamond" && <Note>תפרים בצורת יהלום על פני הצורה, עם כפתור בכל מפגש - בחדר התלת-ממדי ובתצוגות.</Note>}
      {now?.kind === "drips" && <Note>הצורה מתמלאת בשורות של טיפות קריסטל תלויות במקום גוף מלא. בפריט אחד עד 2,000 טיפות - מעבר לזה השורות מתרווחות ומתקצרות מלמטה.</Note>}
    </div>
  );
}

/** What the "מילוי" chip reads on a bar. */
const hollowValue = (h: HollowSpec | undefined, swallowed = false) => (h ? (swallowed ? `מלא · רצועה ${mmToCm(h.bandMm)} עמוקה מהצורה` : `חלול · ${mmToCm(h.bandMm)} ס״מ`) : "מלא");

/** Whether a band this deep leaves nothing inside the shape, which is then drawn solid
 *  (lib/studio/footprint.ts buildHollow — SH-12: a ⌀60 circle with a 53 cm band drew a "diamond" hole
 *  while the panel said "חלול · 53"). */
const bandSwallows = (outer: BuiltOutline, hollow: HollowSpec | undefined) => !!hollow && buildHollow(outer, hollow)[0] === outer;

/** Solid or hollow (HollowSpec), and how hollow: the band's depth, the sides left open, and — on a
 *  band that runs all the way round — an entrance cut through it. Shared by the base shape and a
 *  part. `outer` is the shape's own outline drawn SOLID, as it stands on the canvas: its edges are
 *  the sides, named by the way they face there. */
function HollowFields({
  idPrefix,
  outer,
  hollow,
  defaultBand,
  onChange,
}: {
  idPrefix: string;
  outer: BuiltOutline;
  hollow?: HollowSpec;
  defaultBand: number;
  onChange: (hollow: HollowSpec | undefined) => void;
}) {
  const names = hollowSideNames(outer);
  // Only sides this outline has — a spec from before a corner was taken away may name one that is gone.
  const open = (hollow?.openSides ?? []).filter((i) => i < names.length);
  const gap = hollow?.gapMm ?? 0;
  // A band as deep as the largest circle the shape holds leaves nothing inside (SH-12): the field
  // stops there, and a band already past it says the shape is drawn solid.
  const maxBandCm = Math.max(1, Math.floor(inradiusOf(flatRing(outer)) / 10));
  const swallowed = bandSwallows(outer, hollow);
  return (
    <div className="space-y-2.5">
      <Segmented
        label="מילוי"
        hideLabel
        value={hollow ? "hollow" : "solid"}
        options={FILL_OPTIONS}
        onChange={(v) => onChange(v === "hollow" ? (hollow ?? { bandMm: defaultBand }) : undefined)}
      />
      {hollow ? (
        <>
          <PanelRow label="עומק הרצועה (ס״מ)" htmlFor={`${idPrefix}-band`}>
            <NumberField
              id={`${idPrefix}-band`}
              decimals={0}
              min={1}
              max={maxBandCm}
              commitOnBlur
              value={mmToCm(hollow.bandMm)}
              onChange={(v) => {
                if (v > 0) onChange({ ...hollow, bandMm: Math.round(v * 10) });
              }}
              className="w-20"
            />
          </PanelRow>
          {swallowed && <Note>{`הרצועה עמוקה כמו הצורה עצמה ולא נשאר בה חלל - הצורה מצוירת מלאה. רצועה חלולה בצורה הזו: עד ${maxBandCm} ס״מ.`}</Note>}
          <div>
            <span className={fieldLabelClassName}>צדדים פתוחים</span>
            <div className="grid grid-cols-2 gap-1" role="group" aria-label="צדדים פתוחים">
              {names.map((name, i) => {
                const on = open.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      const next = on ? open.filter((x) => x !== i) : [...open, i].sort((a, b) => a - b);
                      onChange({ ...hollow, openSides: next.length ? next : undefined });
                    }}
                    className={`h-8 min-w-0 truncate rounded-sm border px-2 text-xs transition-colors ${
                      on ? "border-accent bg-accent-tint font-semibold text-accent" : "border-border text-ink-soft hover:border-accent-line"
                    }`}
                  >
                    {name}
                  </button>
                );
              })}
            </div>
          </div>
          {/* An entrance only makes sense in a band that runs all the way round — with a side open,
              that side IS the way in. */}
          {open.length === 0 && (
            <div>
              <PanelRow label="כניסה (ס״מ)" htmlFor={`${idPrefix}-gap`}>
                <NumberField
                  id={`${idPrefix}-gap`}
                  decimals={0}
                  min={0}
                  commitOnBlur
                  value={mmToCm(gap)}
                  onChange={(v) => onChange({ ...hollow, gapMm: v > 0 ? Math.round(v * 10) : undefined })}
                  className="w-20"
                />
              </PanelRow>
              {gap > 0 && (
                <div className="mt-1.5 space-y-2.5">
                  <PanelRow label="בצד" stack>
                    <Select
                      value={String(hollowGapSide(outer, hollow))}
                      onChange={(v) => onChange({ ...hollow, gapSide: Number(v) })}
                      options={names.map((label, i) => ({ value: String(i), label }))}
                      aria-label="הצד שבו הכניסה"
                      className="w-full"
                    />
                  </PanelRow>
                  <Segmented label="מיקום הכניסה בצד" value={hollow.gapAt ?? "center"} options={GAP_ALONG} onChange={(gapAt) => onChange({ ...hollow, gapAt })} />
                </div>
              )}
            </div>
          )}
          <Note>{open.length ? "צד פתוח - הרצועה מגיעה עד קו הצד ונעצרת בו, כמו ח׳." : "צד פתוח - הרצועה מגיעה עד קו הצד ונעצרת בו, כמו ח׳. כניסה - פתח ברצועה הסגורה; 0 - בלי פתח."}</Note>
        </>
      ) : (
        <Note>חלול - רצועה לאורך קו הצורה: בר ח׳, אליפסה חלולה, מזנון סביב.</Note>
      )}
    </div>
  );
}

/** What the "גוף" chip reads: a cylinder, a preset's name, or a profile of the designer's own. */
function bodyValue(part: ShapePart, tiles?: RevolveTiles): string {
  if (!part.revolve) return tiles?.none ?? "גליל";
  const same = (a: readonly RevolvePoint[], b: readonly RevolvePoint[]) => a.length === b.length && a.every((q, i) => Math.abs(q.r - b[i].r) < 1e-6 && Math.abs(q.z - b[i].z) < 1e-6);
  if (tiles) return tiles.forms.find((f) => same(f.points, part.revolve!))?.label.split(" - ")[0] ?? "מותאם";
  const form = revolveFormOf(part.revolve);
  return form ? REVOLVE_LABEL[form] : "מותאם";
}

// ── Pins and repeats (the element model, Stage 3) ────────────────────────────────────────────────
// How a shape follows a resize of the item (ShapePart.pin — Figma's constraints, against the first
// shape's box) and whether it is laid in copies against the first shape (ShapePart.repeat — posts in
// the corners, a beam along every side, slats at a spacing). Both are read by the one footprint
// engine (lib/studio/footprint.ts sizedShapes / repeatCopies), so the canvas's faint copies, the
// plan and the room agree.

const PIN_X: { value: PinMode; label: string }[] = [
  { value: "scale", label: "יחסי - זז וגדל עם הפריט" },
  { value: "start", label: "צמוד לשמאל" },
  { value: "end", label: "צמוד לימין" },
  { value: "center", label: "ממורכז - במרחק קבוע מהאמצע" },
  { value: "stretch", label: "נמתח - צמוד לשני הצדדים" },
];
const PIN_Y: { value: PinMode; label: string }[] = [
  { value: "scale", label: "יחסי - זז וגדל עם הפריט" },
  { value: "start", label: "צמוד למעלה" },
  { value: "end", label: "צמוד למטה" },
  { value: "center", label: "ממורכז - במרחק קבוע מהאמצע" },
  { value: "stretch", label: "נמתח - צמוד לשני הצדדים" },
];
const PIN_SHORT: Record<PinMode, string> = { scale: "יחסי", start: "התחלה", end: "סוף", center: "מרכז", stretch: "נמתח" };

function pinValue(pin: Pin | undefined): string {
  const x = pin?.x ?? "scale";
  const y = pin?.y ?? "scale";
  if (x === "scale" && y === "scale") return "יחסי";
  return `${PIN_SHORT[x]} · ${PIN_SHORT[y]}`;
}

/** The pin with one axis set; "scale" is the default and is not stored; none left = no pin. */
function withPin(pin: Pin | undefined, axis: "x" | "y", mode: PinMode): Pin | undefined {
  const next: Pin = { ...pin };
  if (mode === "scale") delete next[axis];
  else next[axis] = mode;
  return next.x || next.y ? next : undefined;
}

const REPEAT_LABEL: Record<RepeatAlong, string> = { corners: "בפינות", edges: "לאורך הצלעות", row: "בשורה", grid: "ברשת" };
const REPEAT_OPTIONS: { value: RepeatAlong | ""; label: string }[] = [
  { value: "", label: "ללא - הצורה הזו בלבד" },
  { value: "corners", label: "בפינות הצורה הראשונה" },
  { value: "edges", label: "לאורך כל צלע של הצורה הראשונה" },
  { value: "row", label: "בשורה - לרוחב הצורה הראשונה, במרווח" },
  { value: "grid", label: "ברשת - בתוך הצורה הראשונה" },
];
const REPEAT_HINT: Record<RepeatAlong, string> = {
  corners: "עותק אחד בתוך כל פינה של הצורה הראשונה, פניו על שני הקווים - עמודי פרגולה.",
  edges: "עותק לאורך כל צלע, באורך הצלע ובעומק הצורה הזו, פניו החיצוניים על הקו - קורה, מעקה, אבן שפה.",
  row: "עותקים במרווח קבוע, מהאמצע החוצה, כל אחד חוצה את הצורה הראשונה מצד לצד - רפפות, קורות תקרה.",
  grid: "עותקים בגודל הצורה הזו על רשת, רק אלה שמרכזם בתוך הצורה הראשונה - באלוסטרים, עמודים.",
};
const DEFAULT_SPACING_MM = 300;

function repeatValue(r: Repeat | undefined): string {
  if (!r) return "ללא";
  const s = r.along === "row" || r.along === "grid" ? ` ${Math.round((r.spacingMm ?? DEFAULT_SPACING_MM) / 10)}` : "";
  return `${REPEAT_LABEL[r.along]}${s}`;
}

/** The editor's side-panel groups (2026-11-09, the user's redesign): one folding section per subject,
 *  each reading back its value on its end. Which are open is kept across selections — a designer
 *  working down a row of posts keeps "חזרה" open from one to the next. */
export type GroupKey = "picture" | "content" | "seats" | "border" | "look" | "lamp" | "chair" | "pos" | "height" | "body" | "pin" | "rep" | "arc" | "sweep" | "ring" | "fill" | "texture" | "front" | "finish" | "size" | "arrange" | "extras" | "measures";
export const GROUPS_OPEN: Record<GroupKey, boolean> = {
  front: true,
  lamp: false,
  chair: false,
  finish: true,
  // A reshapeable part's מידות (editor/size-fields.tsx) — open, as board S1 draws it.
  size: true,
  // What a part of an AI's design may be given (editor/extras-card.tsx).
  extras: true,
  // …and its size and place (editor/model-size-card.tsx).
  measures: true,
  // A part's סידור (editor/arrange-card.tsx) — open, as board S5a draws it.
  arrange: true,
  picture: true,
  content: false,
  seats: false,
  border: false,
  look: false,
  pos: false,
  height: true,
  body: false,
  pin: false,
  rep: true,
  arc: true,
  sweep: false,
  ring: false,
  fill: false,
  texture: false,
};
export type Groups = { open: Record<GroupKey, boolean>; toggle: (k: GroupKey) => void };
export const group = (g: Groups, k: GroupKey) => ({ open: g.open[k], onToggle: () => g.toggle(k), variant: "panel" as const });

/** A selected shape's side-panel groups — what its quick bar leaves out, one folding section each:
 *  מיקום, גובה, גוף, עיגון, חזרה, the round shapes' own (קשת, חלק מהעיגול, רצועה / ח), מילוי,
 *  טקסטורה. The same for every shape of the item. */
export function ShapePanel({
  part,
  others,
  textured,
  color,
  base,
  shapes,
  itemHeightMm,
  onItemHeight,
  onChange,
  onLive,
  onCommit,
  groups,
  bodyTiles,
  bodyOff,
  outlineOnlyRead,
  onOpenElevation,
  finish,
  onSaveToLibrary,
}: {
  /** The shape's "גימור" card, in place of the old "חומר" group. */
  finish?: ReactNode;
  /** "שמירת החלק" (part shapes Plan 8, Task 7, ruling L6): the shape kept in the business's library —
   *  true once kept, or why not. Absent: no button. */
  onSaveToLibrary?: (name: string) => Promise<true | string>;
  /** The first shape of a picture nothing of which a profile would change (a bar, a runner, a rotunda):
   *  the body group is not offered. */
  bodyOff?: boolean;
  /** Whether the room reads the first shape's "מתאר בלבד" (body "none"): an item the element model
   *  builds (no picture — a table's top too) or flowers covering their shapes. A picture is built on
   *  the first shape whatever it says (SH-2). */
  outlineOnlyRead: boolean;
  /** Goes to the חזית view with this shape kept selected — the height drawn at full size, and the
   *  body dragged on it. */
  onOpenElevation?: () => void;
  /** The tiles the "גוף" group offers instead of the vessels' — a chandelier's silhouettes. */
  bodyTiles?: RevolveTiles;
  part: ShapePart;
  /** The centre of the box the item's OTHER shapes stand in — what "מיקום" is measured from — or
   *  null when this is the only shape. */
  others: { x: number; y: number } | null;
  /** Whether this is the FIRST shape — the one stored as the row's base, which stands on the floor
   *  and is the item's height (the element model: a part's own z and height are the others'). */
  base: boolean;
  /** Every shape, for the חזית view. */
  shapes: readonly ShapePart[];
  itemHeightMm: number;
  onItemHeight: (mm: number) => void;
  /** Whether the item's shapes take a surface here (not where it is drawn as its picture). */
  textured: boolean;
  /** The item's fill, for the texture tiles. */
  color?: string;
  onChange: (p: Partial<ShapePart>) => void;
  /** A colour picker on this shape being dragged — folded into one undo step, closed by onCommit. */
  onLive?: (p: Partial<ShapePart>) => void;
  onCommit?: () => void;
  groups: Groups;
}) {
  const id = `shape-${part.id}`;
  const cm = cmOf;
  const D = roundSizeMm(part.shape, part);
  const spec = part.shape === "arc" ? arcSpecOf(D || DEFAULT_PRESET_MM.w, part.arc) : null;
  const front = part.plane === "front";
  // A front shape's own (backdrops S2): its plan-only groups — a body, a pin, a repeat, a slice, a
  // ring — do not apply to a face.
  const ringShape = front ? null : ringShapeOf(part.shape);
  const ringSpec = ringShape ? ringSpecOf(part.widthMm || DEFAULT_PRESET_MM.w, part.depthMm || DEFAULT_PRESET_MM.h, part.ring, ringShape) : null;
  // The outline a band is cut in: the shape as it stands on the canvas — a front shape's FACE (a frame).
  const fillOuter = front ? frontFace(part.shape, { ...part, hollow: undefined }).pieces[0] : placedPartOutline(part);
  return (
    <>
      {/* The base has no turn of its own: a first shape turned at an angle it is not its own image
          under is saved as a FREE DRAWING of what the canvas shows (lib/catalog/shape-list.ts upright).
          Said before it happens (SH-9) — afterwards a typed width stretches its corners. */}
      {base && bakesTurn(part) && (
        <div className="px-4 pb-3">
          <Note>{`הצורה הראשונה מסובבת ב־${Math.round(part.rotation || 0)}° - בשמירה היא תישמר כצורה חופשית בזווית הזו, ושינוי רוחב או עומק אחר כך ימתח את הקווים. כדי שתישאר ${SHAPE_LABEL[part.shape]}: החזירו אותה ל־0° וסובבו את הפריט על הסקיצה.`}</Note>
        </div>
      )}
      {front && (
        <FoldRow
          {...group(groups, "front")}
          icon={Frame}
          title="חזית"
          summary={ltr(`עובי ${cm(part.thicknessMm ?? FRONT_THICK_MM)}${part.bendDeg ? ` · כיפוף ${part.bendDeg}°` : ""}${part.faceTurnDeg ? ` · ${part.faceTurnDeg}°` : ""}`)}
        >
          <PanelRow label="עובי (ס״מ)" htmlFor={`${id}-thick`}>
            <NumberField id={`${id}-thick`} decimals={1} min={0.1} commitOnBlur value={(part.thicknessMm ?? FRONT_THICK_MM) / 10} onChange={(v) => onChange({ thicknessMm: Math.max(1, Math.round(v * 10)) })} className="w-20" />
          </PanelRow>
          <PanelRow label="כיפוף (°)" htmlFor={`${id}-bend`}>
            <NumberField
              id={`${id}-bend`}
              decimals={0}
              min={-FRONT_BEND_MAX_DEG}
              max={FRONT_BEND_MAX_DEG}
              commitOnBlur
              value={part.bendDeg ?? 0}
              onChange={(v) => onChange(bendKeepingMiddle(part, v))}
              className="w-20"
            />
          </PanelRow>
          <PanelRow label="סיבוב בחזית (°)" htmlFor={`${id}-fturn`}>
            <NumberField id={`${id}-fturn`} decimals={0} commitOnBlur value={part.faceTurnDeg ?? 0} onChange={(v) => onChange({ faceTurnDeg: ((Math.round(v) % 360) + 360) % 360 || undefined })} className="w-20" />
          </PanelRow>
          <Note>כיפוף חיובי - הקצוות באים קדימה, אל מה שעומד מול הקיר; שלילי - המרכז בולט קדימה. הצורה מתכופפת סביב האמצע שלה.</Note>
          {onOpenElevation && (
            <Button type="button" variant="outline" size="sm" className="w-full" onClick={onOpenElevation}>
              פתיחה בחזית
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => onChange(toPlan(part))}>
            החזרה לתוכנית - צורה על הרצפה
          </Button>
        </FoldRow>
      )}
      {others && (
        <FoldRow {...group(groups, "pos")} icon={Move} title="מיקום" summary={ltr(`${cm(part.x - others.x)}, ${cm(part.y - others.y)}`)}>
          <PanelRow label="אופקי (ס״מ)" htmlFor={`${id}-x`}>
            <NumberField id={`${id}-x`} decimals={0} commitOnBlur value={cm(part.x - others.x)} onChange={(v) => onChange({ x: Math.round(v * 10 + others.x) })} className="w-20" />
          </PanelRow>
          <PanelRow label="אנכי (ס״מ)" htmlFor={`${id}-y`}>
            <NumberField id={`${id}-y`} decimals={0} commitOnBlur value={cm(part.y - others.y)} onChange={(v) => onChange({ y: Math.round(v * 10 + others.y) })} className="w-20" />
          </PanelRow>
          <Note>מרכז הצורה, ביחס למרכז שאר הצורות.</Note>
        </FoldRow>
      )}
      {/* HEIGHT (the element model, Stage 2): the first shape is the item's height from the floor;
          any other may stand at a z of its own, as tall as it says — a shelf a metre up a back-bar,
          a basin's upper tier — which the 3D room builds and the חזית view shows. The plan is
          unchanged: a raised shape is drawn over the shapes under it. */}
      <FoldRow
        {...group(groups, "height")}
        icon={ArrowUpFromLine}
        title="גובה"
        summary={ltr(base ? `${cm(itemHeightMm) || "—"}` : part.zMm ? `${cm(part.heightMm ?? itemHeightMm)} ↑${cm(part.zMm)}` : `${cm(part.heightMm ?? itemHeightMm) || "—"}`)}
      >
        <div className="space-y-1.5">
          <ElevationView shapes={shapes} itemHeightMm={itemHeightMm} selectedId={part.id} />
          {onOpenElevation && (
            <Button type="button" variant="outline" size="sm" className="w-full" onClick={onOpenElevation}>
              פתיחה בחזית
            </Button>
          )}
          {base ? (
            <>
              <PanelRow label="גובה הפריט (ס״מ)" htmlFor={`${id}-height`}>
                <NumberField id={`${id}-height`} decimals={0} min={0} commitOnBlur value={cm(itemHeightMm)} onChange={(v) => onItemHeight(Math.max(0, Math.round(v * 10)))} className="w-20" />
              </PanelRow>
              {/* OUTLINE ONLY (ShapePart.body "none", the element model, Stage 3): the first shape is
                  the item's reach on the plan and builds nothing in the room — the other shapes are the
                  body (a pergola: its posts, beams and slats under the roof's line). Offered only where
                  the room reads it (SH-2): an item drawn as its category's picture is built on its first
                  shape whatever it says — a switch that changes nothing in the 3D is not offered, and
                  one already on is said to be plan only. */}
              {(outlineOnlyRead || part.body === "none") && (
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => onChange({ body: part.body === "none" ? undefined : "none" })}>
                  {part.body === "none" ? "עם גוף - מלאה בגובה הפריט" : "מתאר בלבד - בלי גוף בתלת־ממד"}
                </Button>
              )}
              <Note>
                {!outlineOnlyRead
                  ? part.body === "none"
                    ? "״מתאר בלבד״ חל על התוכנית בלבד: בתלת־ממד הפריט נבנה לפי הציור של הקטגוריה שלו, על הצורה הראשונה."
                    : "הצורה הראשונה עומדת על הרצפה בגובה הפריט - אותו גובה שבטופס. בתלת־ממד הפריט נבנה עליה לפי הציור של הקטגוריה שלו."
                  : part.body === "none"
                    ? "הצורה הראשונה היא קו המתאר של הפריט בלבד; הגוף בחדר הוא שאר הצורות - בפרגולה: העמודים, הקורות והרפפות."
                    : "הצורה הראשונה עומדת על הרצפה בגובה הפריט - אותו גובה שבטופס."}
              </Note>
            </>
          ) : front ? (
            <>
              <PanelRow label="גובה מהרצפה (ס״מ)" htmlFor={`${id}-z`}>
                <NumberField id={`${id}-z`} decimals={0} min={0} commitOnBlur value={cm(part.zMm ?? 0)} onChange={(v) => onChange({ zMm: Math.max(0, Math.round(v * 10)) })} className="w-20" />
              </PanelRow>
              <Note>גובה הצורה הוא גובה החזית שלה - בסרגל למטה, או במשיכה בחזית.</Note>
            </>
          ) : (
            <>
              <PanelRow label="גובה הצורה (ס״מ)" htmlFor={`${id}-height`}>
                <NumberField
                  id={`${id}-height`}
                  decimals={0}
                  min={1}
                  commitOnBlur
                  value={cm(part.heightMm ?? itemHeightMm)}
                  onChange={(v) => onChange({ heightMm: Math.max(10, Math.round(v * 10)) })}
                  className="w-20"
                />
              </PanelRow>
              <PanelRow label="גובה מהרצפה (ס״מ)" htmlFor={`${id}-z`}>
                <NumberField id={`${id}-z`} decimals={0} min={0} commitOnBlur value={cm(part.zMm ?? 0)} onChange={(v) => onChange({ zMm: Math.max(0, Math.round(v * 10)) })} className="w-20" />
              </PanelRow>
              {(part.zMm !== undefined || part.heightMm !== undefined) && (
                <Button type="button" variant="outline" size="sm" className="w-full" onClick={() => onChange({ zMm: undefined, heightMm: undefined })}>
                  כמו הפריט - על הרצפה, בגובה הפריט
                </Button>
              )}
              <Note>בתוכנית הצורה מצוירת כרגיל; בחדר התלת-ממדי היא עומדת בגובה הזה.</Note>
            </>
          )}
        </div>
      </FoldRow>
      {/* THE BODY of a round shape (the element model, lib/element/revolve.ts): a cylinder, or a body
          turned from a side profile — a bowl, a vase, a basin's tier — for the 3D room and the חזית
          view; the plan still draws the circle, which is the body's widest ring. Not for a band or
          a slice, which have no body of revolution. */}
      {!front && !bodyOff && (part.shape === "circle" || part.shape === "ellipse") && !part.hollow && !part.infill && !(part.arc?.sweepDeg && part.arc.sweepDeg < 360) && (
        <FoldRow {...group(groups, "body")} icon={Cylinder} title={bodyTiles ? bodyTiles.title.split(" - ")[0] : "גוף"} summary={bodyValue(part, bodyTiles)}>
          <RevolveFields value={part.revolve} onChange={(revolve) => onChange({ revolve })} tiles={bodyTiles} onEditInView={onOpenElevation} />
        </FoldRow>
      )}
      {/* PIN (Stage 3): how this shape follows a resize of the item on the sketch — against the first
          shape's box. Absent = scaled with the whole, as every part was. Not for the first shape,
          which IS the box, nor for a repeated one, whose copies are laid afresh at every size. */}
      {!base && !part.repeat && !front && (
        <FoldRow {...group(groups, "pin")} icon={Magnet} title="עיגון" summary={pinValue(part.pin)}>
          <PanelRow label="אופקי" stack>
            <Select aria-label="עיגון אופקי" value={part.pin?.x ?? "scale"} onChange={(v) => onChange({ pin: withPin(part.pin, "x", v as PinMode) })} options={PIN_X} className="w-full" />
          </PanelRow>
          <PanelRow label="אנכי" stack>
            <Select aria-label="עיגון אנכי" value={part.pin?.y ?? "scale"} onChange={(v) => onChange({ pin: withPin(part.pin, "y", v as PinMode) })} options={PIN_Y} className="w-full" />
          </PanelRow>
          <Note>מה קורה לצורה הזו כשהפריט נמתח על הסקיצה: נמדד מול הצורה הראשונה. מדף צמוד לימין נשאר במרחקו מהקצה הימני ובגודלו; נמתח - גדל עם הפריט.</Note>
        </FoldRow>
      )}
      {/* REPEAT (Stage 3): this shape laid in copies against the first shape. The copies are drawn
          faint on the canvas; the shape itself is the prototype — its size is the copies' section. */}
      {!base && !front && (
        <FoldRow {...group(groups, "rep")} icon={RepeatIcon} title="חזרה" summary={repeatValue(part.repeat)}>
          <PanelRow label="פריסה" stack>
            <Select
              aria-label="פריסה"
              value={part.repeat?.along ?? ""}
              onChange={(v) => {
                if (!v) return onChange({ repeat: undefined });
                const along = v as RepeatAlong;
                const spacing = along === "row" || along === "grid" ? { spacingMm: part.repeat?.spacingMm ?? DEFAULT_SPACING_MM } : {};
                onChange({ repeat: { ...part.repeat, ...spacing, along }, pin: undefined });
              }}
              options={REPEAT_OPTIONS}
              className="w-full"
            />
          </PanelRow>
          {part.repeat && (part.repeat.along === "row" || part.repeat.along === "grid") && (
            <PanelRow label={part.repeat.along === "grid" ? "מרווח אופקי (ס״מ)" : "מרווח (ס״מ)"} htmlFor={`${id}-rep-s`}>
              <NumberField
                id={`${id}-rep-s`}
                decimals={0}
                min={1}
                commitOnBlur
                value={cm(part.repeat.spacingMm ?? DEFAULT_SPACING_MM)}
                onChange={(v) => onChange({ repeat: { ...part.repeat!, spacingMm: Math.max(10, Math.round(v * 10)) } })}
                className="w-20"
              />
            </PanelRow>
          )}
          {part.repeat?.along === "grid" && (
            <PanelRow label="מרווח אנכי (ס״מ)" htmlFor={`${id}-rep-sy`}>
              <NumberField
                id={`${id}-rep-sy`}
                decimals={0}
                min={1}
                commitOnBlur
                value={cm(part.repeat.spacingYMm ?? part.repeat.spacingMm ?? DEFAULT_SPACING_MM)}
                onChange={(v) => onChange({ repeat: { ...part.repeat!, spacingYMm: Math.max(10, Math.round(v * 10)) } })}
                className="w-20"
              />
            </PanelRow>
          )}
          {part.repeat?.along === "row" && (
            <PanelRow label="כיוון" stack>
              <Select
                aria-label="כיוון השורה"
                value={part.repeat.axis ?? ""}
                onChange={(v) => onChange({ repeat: { ...part.repeat!, axis: v ? (v as "x" | "y") : undefined } })}
                options={[
                  { value: "", label: "לאורך הצד הארוך" },
                  { value: "x", label: "לרוחב - העותקים זה לצד זה" },
                  { value: "y", label: "לעומק - העותקים זה מעל זה" },
                ]}
                className="w-full"
              />
            </PanelRow>
          )}
          {part.repeat && (part.repeat.along === "row" || part.repeat.along === "edges" || part.repeat.along === "grid") && (
            <PanelRow label="שוליים (ס״מ)" htmlFor={`${id}-rep-m`}>
              <NumberField
                id={`${id}-rep-m`}
                decimals={0}
                min={0}
                commitOnBlur
                value={cm(part.repeat.marginMm ?? 0)}
                onChange={(v) => onChange({ repeat: { ...part.repeat!, marginMm: Math.max(0, Math.round(v * 10)) } })}
                className="w-20"
              />
            </PanelRow>
          )}
          <Note>{part.repeat ? REPEAT_HINT[part.repeat.along] : "הצורה הזו תונח בעותקים מול הצורה הראשונה - והעותקים ייפרסו מחדש בכל גודל שהפריט יימתח אליו על הסקיצה."}</Note>
        </FoldRow>
      )}
      {spec && (
        <FoldRow {...group(groups, "arc")} icon={Rainbow} title="קשת" summary={ltr(`${spec.sweepDeg}°`)}>
          <ArcFields idPrefix={id} diameterMm={D ?? 0} arc={part.arc} onChange={(arc) => onChange({ arc })} />
        </FoldRow>
      )}
      {part.shape === "circle" && !front && (
        <FoldRow {...group(groups, "sweep")} icon={ChartPie} title="חלק מהעיגול" summary={sweepValue(part.arc)}>
          <CircleSweepFields
            idPrefix={id}
            sweepDeg={part.arc?.sweepDeg ?? 360}
            onChange={(deg) => {
              const arc = sweepPatch(deg);
              const hollow = hollowAcross(part.hollow, "circle");
              const radii = hollow && sliceRadii(D, arc);
              onChange({ arc, hollow: radii ? { ...hollow, openSides: radii } : hollow });
            }}
          />
        </FoldRow>
      )}
      {ringShape && ringSpec && (
        <FoldRow {...group(groups, "ring")} icon={Donut} title={RING_LABEL[ringShape]} summary={`רצועה ${cm(ringSpec.bandMm)}`}>
          <RingFields idPrefix={id} shape={ringShape} widthMm={part.widthMm ?? 0} depthMm={part.depthMm ?? 0} ring={part.ring} onChange={(ring) => onChange({ ring })} />
        </FoldRow>
      )}
      {part.shape === "u-shape" && !front && (
        <FoldRow {...group(groups, "ring")} icon={Donut} title="ח" summary={`דלפק ${cm(uShapeBandOf(part.widthMm || DEFAULT_PRESET_MM.w, part.depthMm || DEFAULT_PRESET_MM.h, part.ring))}`}>
          <CounterFields idPrefix={id} widthMm={part.widthMm ?? 0} depthMm={part.depthMm ?? 0} ring={part.ring} onChange={(ring) => onChange({ ring })} />
        </FoldRow>
      )}
      {canHollow(part.shape) && !part.open && !part.revolve && (
        <FoldRow {...group(groups, "fill")} icon={Donut} title="מילוי" summary={part.infill && !part.hollow ? (infillLabel(part.infill) ?? hollowValue(undefined)) : [infillLabel(part.infill), hollowValue(part.hollow, bandSwallows(fillOuter, part.hollow))].filter(Boolean).join(" · ")}>
          {/* The fill pattern first (EVE-134): a quilted diamond or hanging drips. */}
          <InfillFields idPrefix={`${id}-infill`} infill={part.infill} onChange={(infill) => onChange({ infill })} />
          {/* The shape's sides named as it stands on the canvas, turn included. */}
          <HollowFields
            idPrefix={`${id}-hollow`}
            outer={fillOuter}
            hollow={part.hollow}
            defaultBand={(() => {
              const b = front ? frontFace(part.shape, { ...part, hollow: undefined }) : sampledBounds([hollowOuter(part.shape, part)]);
              return defaultHollowBand(b.w, b.h);
            })()}
            onChange={(hollow) => {
              const radii = hollow && !part.hollow && part.shape === "circle" && sliceRadii(D, part.arc);
              onChange({ hollow: radii ? { ...hollow, openSides: radii } : hollow });
            }}
          />
        </FoldRow>
      )}
      {/* What THIS shape is finished in (ShapePart.finish, per shade too) — the finish card, built by
          the editor on the shape's level (finish-edit.ts shapeFinishAt / patchShapeFinish). */}
      {finish}
      {/* This shape's OWN colours (ShapePart.style): laid over the item's look and kept in every
          shade, a black counter on a white bar. Empty = the item's, as every shape was. */}
      {textured && (
        <FoldRow {...group(groups, "look")} icon={Paintbrush} title="מראה" summary={<PaintSummary style={part.style} />}>
          <StyleFields
            style={part.style}
            onChange={(style) => onChange({ style })}
            onLiveChange={onLive ? (style) => onLive({ style }) : undefined}
            onCommit={onCommit}
            strokeWidthDefault={1.5}
            lineOnly={!!part.open}
            emptyLabel="כמו הפריט"
            // A texture or a picture NEXT TO the fill colour (EVE-133): the same surface the טקסטורה
            // fold below sets — wood, marble, or a picture of the designer's own.
            fillExtraTab={{
              label: "טקסטורה",
              content: (
                <SurfacePicker
                  idPrefix={`${id}-tab`}
                  value={{ texture: part.texture, textureImage: part.textureImage }}
                  color={color}
                  onChange={(sf) => onChange({ texture: sf.texture, textureImage: sf.textureImage })}
                />
              ),
            }}
          />
          <Note>{part.open ? "צבע משלה לקווים של הצורה הזו. ריק - כמו הפריט." : "צבעים משלה לצורה הזו בלבד - נשארים כך בכל גוון של הפריט. ריק - כמו הפריט."}</Note>
        </FoldRow>
      )}
      {/* This shape's own surface — a layer of its own, whatever the other shapes wear. */}
      {textured && !part.open && (
        <FoldRow {...group(groups, "texture")} icon={BrickWall} title="טקסטורה" summary={surfaceLabel(part)}>
          <SurfacePicker
            idPrefix={id}
            value={{ texture: part.texture, textureImage: part.textureImage }}
            color={color}
            onChange={(sf) => onChange({ texture: sf.texture, textureImage: sf.textureImage })}
          />
        </FoldRow>
      )}
      {onSaveToLibrary && (
        <div className="px-4 py-3">
          <SaveToLibrary label="שמירת החלק" defaultName={part.shape === "custom" ? "צורה חופשית" : SHAPE_LABEL[part.shape]} disabled={saveRefusal(part)} onSave={onSaveToLibrary} />
        </div>
      )}
    </>
  );
}

/** What saving leaves out (shapeToLibrary): where the shape stands, and its per-shade answers. */
const NOT_SAVED: ReadonlySet<string> = new Set(["id", "x", "y", "pin", "shadeFinishes"]);
/** The same shape as far as the library is concerned: every saved field the same value (by reference —
 *  an edit replaces what it changes, so an untouched outline is the same array). */
function sameSaved(a: ShapePart, b: ShapePart): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) if (!NOT_SAVED.has(k) && a[k as keyof ShapePart] !== b[k as keyof ShapePart]) return false;
  return true;
}
/** The last answer, kept for the shape it was worked out for: the panel renders on every frame of a
 *  drag, and a MOVE (a new x and y) leaves the answer as it was, so the cleaner and the byte count run
 *  only when something saved has changed — a pure function's memo, one entry. */
let lastRefusal: { part: ShapePart; why: string | undefined } | null = null;

/** Why a shape cannot be kept in the library, or undefined when it can: the cleaner refuses it, or what
 *  would be sent is over the server's LIBRARY_DATA_MAX (measured as the server measures it). */
function saveRefusal(part: ShapePart): string | undefined {
  if (lastRefusal && sameSaved(lastRefusal.part, part)) return lastRefusal.why;
  const shape = shapeToLibrary(part);
  const why = !shape
    ? (part.outline?.length ?? 0) > SAVED_OUTLINE_MAX
      ? `בספרייה נשמרת צורה של עד ${SAVED_OUTLINE_MAX} נקודות`
      : "אי אפשר לשמור את הצורה הזו בספרייה"
    : libraryDataBytes({ kind: "shape", shape }) > LIBRARY_DATA_MAX
      ? "הצורה מפורטת מדי לשמירה בספרייה"
      : undefined;
  lastRefusal = { part, why };
  return why;
}
