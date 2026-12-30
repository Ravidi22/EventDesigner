import { useId, type ReactNode } from "react";
import { fitScale, scaleBarSteps, type Extent } from "@/lib/outputs/scale";
import type { PlanSheet } from "@/lib/outputs/sheets";
import { OVERHEAD_DASH } from "@/components/footprint-shape";
import { docTheme, type DocTheme } from "@/lib/documents/theme";

// THE DRAFTING FRAME. Every plan sheet — hall, ceiling, stage, chairs — is drawn inside this one
// component, so the border, the title block, the graphic scale bar and the north point are defined
// once and cannot drift between five sheets that each happen to remember them slightly differently.
//
// The mechanism is the one lib/outputs/scale.ts documents: this whole component is laid out in real
// millimetres. The outer <svg>'s width/height are set in mm (never a percentage — that is what turns
// a drawing into a picture of a drawing), its viewBox spans the same paper-mm numbers, and the
// `children` — the actual drawing, authored in WORLD millimetres with its own origin at (0,0) — sits
// inside a <g scale(1/denominator)>. One mm of paper is then exactly `denominator` mm of room, on
// screen and out of the printer.
//
// Black and white only: every stroke below is ink-black or a grey tint of it, and the three <pattern>
// defs this component owns (hatch-diagonal, hatch-cross, dot-ghost) are how a designer's element
// style reads on a photocopy — a hue does not survive one, a hatch does.

/** CSS px per printed millimetre. `vector-effect: non-scaling-stroke` computes the stroke in the
 *  VIEWPORT coordinate system, deliberately ignoring the viewBox transform — so a strokeWidth is
 *  px on paper whatever the viewBox says, and a number authored as millimetres has to be converted
 *  or it silently comes out 3.78x too thin. It did: every line on this sheet was a quarter of its
 *  stated weight, and the 0.18mm annotation landed under one dot at 600dpi. */
const MM = 96 / 25.4;

/** Line weights in PRINTED millimetres. Paired with vectorEffect="non-scaling-stroke", so they stay
 *  constant as the scale changes — a 0.6mm wall is 0.6mm at 1:20 and at 1:500, which is the whole
 *  point of a weight hierarchy. */
export const LINE_WEIGHTS = {
  wall: 0.6 * MM,
  feature: 0.35 * MM,
  furniture: 0.25 * MM,
  annotation: 0.18 * MM,
  overhead: 0.25 * MM,
} as const;

const INK = "#1b1725";
const INK_SOFT = "#4a4658";
const MUTED = "#7c7889";
const HAIRLINE = "#c7c4d1";

/** A4 portrait — the sensible default when a caller has not decided on a sheet yet. */
const DEFAULT_PAPER: Extent = { widthMm: 210, heightMm: 297 };
/** Matches `@page { margin: 16mm }` in globals.css — the printed border sits on the same line the
 *  printer itself leaves blank. */
const DEFAULT_MARGIN_MM = 16;

/** Height of the bottom strip: the ruled title-block cells plus the graphic-scale band above them. */
// 16mm: a label, a value and a muted second line. It was 20mm of one value per cell across eight
// cells, and the values ran into each other ("51 שולחנות · 562 מקומותאירית עיצובים").
const TITLE_CELLS_MM = 16;
const SCALE_BAND_MM = 11;
const TITLE_BLOCK_MM = TITLE_CELLS_MM + SCALE_BAND_MM;
/** The north arrow sits over the drawing's top-end corner. There used to be a 46mm side column for
 *  it and the legend, reserved on every sheet that had either — a fifth of an A4's width spent on a
 *  box holding two swatches, while the plan beside it dropped a whole scale step to fit what was
 *  left. The legend now runs along the scale band (which was empty but for the bar), so the drawing
 *  gets the full width of the frame. */
const NORTH_BOX_MM = 18;
/** Legend layout along the scale band, in paper mm. */
const SWATCH_MM = 4;
const LEGEND_FONT_MM = 2.8;

/** The legend's "overhead" swatch is a few millimetres wide, not a whole plan — OVERHEAD_DASH's 120/90
 *  world-mm pair is reused at the same on:off ratio, scaled down to fit, rather than a second dash
 *  pattern invented just for this box. */
const OVERHEAD_SWATCH_DASH = OVERHEAD_DASH.split(" ")
  .map(Number)
  .map((n) => (n / 120) * 1.6)
  .join(" ");

/** A HIDDEN edge on a sheet, in world mm — a rug's edge running under the stage painted over it
 *  (placement-map, EVE-124): the draughtsman's hidden line, longer than OVERHEAD_DASH's so the two
 *  never read as one. Its legend swatch is scaled down the way the overhead one is. */
export const HIDDEN_DASH = "220 110";
const HIDDEN_SWATCH_DASH = HIDDEN_DASH.split(" ")
  .map(Number)
  .map((n) => (n / 120) * 1.6)
  .join(" ");

export type LegendSwatch = "hatch-diagonal" | "hatch-cross" | "dot-ghost" | "solid" | "outline" | "overhead" | "hidden" | "mark" | "fill" | "dash-dot" | "flowers-light" | "flowers-regular" | "flowers-dense";

/** The "dash-dot" swatch — an LED strip's line on a crew sheet (placement-map LED_DASH), at the
 *  legend box's size. */
const LED_SWATCH_DASH = "1.4 0.45 0.3 0.45";

export interface LegendRow {
  label: string;
  swatch: LegendSwatch;
  /** The character in a "mark" swatch — the same mark the drawing prints (a chair type's number). */
  mark?: string;
  /** A "fill" swatch's colour (the stage sheet's deck heights). */
  color?: string;
}

/** One row of the notes column: a mark (the callout number on the drawing), a line, and an optional
 *  muted second line. */
export interface NoteRow {
  mark?: string;
  text: string;
  detail?: string;
  /** A product photo, drawn at the row's end so the crew can match the piece in the crate. */
  image?: string;
}

/** Width of the notes column, when a sheet has one (the table details). Start side — the right, in
 *  RTL — because it is read before the drawing: what this kit is, then where it goes. */
const NOTES_MM = 72;
const NOTE_FONT_MM = 2.8;
const NOTE_DETAIL_MM = 2.4;

export interface SheetFrameProps {
  /** The drawing's own extent, in world millimetres — feeds `fitScale`. */
  world: Extent;
  /** Paper trim, in millimetres. Defaults to A4 portrait. */
  paper?: Extent;
  marginMm?: number;
  sheet: PlanSheet;
  /** Venue and event — the title block's widest cell. */
  title: string;
  /** Client name, appended to `title` in the same cell. */
  subtitle?: string;
  studio?: string;
  sheetNumber: number;
  sheetCount: number;
  version: number;
  date: string;
  /** Degrees clockwise from "up the page" that true north points. Omitted (the ordinary case, until
   *  a venue plan states one) draws no arrow at all — a guessed north is worse than none. */
  north?: number;
  legend?: LegendRow[];
  /** A column of notes at the sheet's start side — a heading line and numbered rows. */
  notes?: { heading: string; sub?: string; rows: NoteRow[] };
  /** "24 שולחנות · 240 מקומות" — a title-block cell, when the sheet has tables to count. */
  summary?: string;
  /** The drawing itself, authored in world millimetres with its bounding box's top-left at (0,0).
   *  A function receives the fitted denominator, so text inside the drawing can be sized in PRINTED
   *  millimetres: a table number authored in room millimetres is 6mm tall at 1:100 and a 1mm smudge
   *  at 1:500, and the crew reads the page, not the room. */
  children: ReactNode | ((denominator: number) => ReactNode);
  /** The studio's document direction, in ink (`docTheme(…, { ink: true })`): the title block's
   *  faces and structure and the foot line. Absent = the default direction, stationery. */
  theme?: DocTheme;
  /** The drawing alone — no border, scale bar, legend or title block. For a plan shown to a CLIENT
   *  (the quote's sketch page), where a drafting frame reads as a construction document. */
  bare?: boolean;
}

/** The scale a drawing would print at on this paper — the same frame arithmetic SheetFrame lays
 *  itself out by, so the set can try both orientations and keep the one that draws it larger. */
export function sheetScale(world: Extent, paper: Extent, marginMm = DEFAULT_MARGIN_MM, withNotes = false): number {
  const frame = {
    widthMm: Math.max(0, paper.widthMm - marginMm * 2 - (withNotes ? NOTES_MM + 4 : 0)),
    heightMm: Math.max(0, paper.heightMm - marginMm * 2 - TITLE_BLOCK_MM),
  };
  return fitScale(world, frame).denominator;
}

const trim = (n: number) => {
  const r = Math.round(n * 100) / 100;
  return String(r);
};

export function SheetFrame({
  world,
  paper = DEFAULT_PAPER,
  marginMm = DEFAULT_MARGIN_MM,
  sheet,
  title,
  subtitle,
  studio,
  sheetNumber,
  sheetCount,
  version,
  date,
  north,
  legend,
  notes,
  summary,
  children,
  theme,
  bare = false,
}: SheetFrameProps) {
  const t = theme ?? docTheme(null, { ink: true });
  const rows = legend ?? [];
  const clipId = `sheet-clip-${useId().replace(/:/g, "")}`;

  // The usable frame: paper, minus the printed margin on every edge, minus the bottom strip.
  const frame: Extent = {
    widthMm: Math.max(0, paper.widthMm - marginMm * 2 - (notes ? NOTES_MM + 4 : 0)),
    heightMm: Math.max(0, paper.heightMm - marginMm * 2 - (bare ? 0 : TITLE_BLOCK_MM)),
  };
  const { denominator, paperMm } = fitScale(world, frame);
  const scale = 1 / denominator;
  // Centred in whichever axis the fitted drawing doesn't fill.
  const drawX = marginMm + Math.max(0, (frame.widthMm - paperMm.widthMm) / 2);
  const drawY = marginMm + Math.max(0, (frame.heightMm - paperMm.heightMm) / 2);

  const titleTop = paper.heightMm - marginMm - TITLE_CELLS_MM;
  const barTop = titleTop - SCALE_BAND_MM;
  const left = marginMm;
  const right = paper.widthMm - marginMm;

  // The graphic scale bar: bottom-start (the sheet's start edge — the right, in this RTL app), and
  // reading "0" at that end, nearest the edge a Hebrew reader starts from. Budgeted independently of
  // the drawing's own width — a small room's drawing should not get a scale bar sized to match it.
  // Inset off the border so the "0" over its last tick does not sit on the frame line.
  const { metres, steps } = scaleBarSteps(denominator, Math.min(60, frame.widthMm || 60));
  const barTotalMm = (metres * 1000) / denominator;
  const barRight = right - 3;
  const barLeft = barRight - barTotalMm;
  const stepMm = barTotalMm / steps;

  // The legend, laid start to end (right to left) along the band after the bar: a swatch, then its
  // label on the swatch's end side. Widths are estimated — SVG has no text measurement before paint
  // — at a generous Hebrew glyph average, so items never collide; one that would run off the frame
  // is dropped rather than drawn over the border.
  // The count, at the band's far end — read last, after the drawing and its key.
  const summaryRoom = summary ? summary.length * LEGEND_FONT_MM * 0.52 + 6 : 0;
  // Two lines in the band when one will not hold them (a colour booklet's key names every kind on
  // the sheet, and the stage sheet adds a row per deck height): a row that would run past the
  // summary starts the second line back at the bar; only one that fits on neither is dropped.
  const laidLegend: (LegendRow & { swatchX: number; textX: number; fits: boolean; line: number })[] = [];
  for (let i = 0, cursor = barLeft - 10, line = 0; i < rows.length; i++) {
    const width = SWATCH_MM + 1.6 + rows[i].label.length * LEGEND_FONT_MM * 0.55 + 6;
    if (cursor - width <= left + summaryRoom && line === 0 && cursor < barLeft - 10) {
      line = 1;
      cursor = barLeft - 10;
    }
    const swatchX = cursor - SWATCH_MM;
    const textX = swatchX - 1.6;
    cursor -= width;
    laidLegend.push({ ...rows[i], swatchX, textX, fits: cursor > left + summaryRoom, line });
  }
  // The second line sits under the first, inside the band (SCALE_BAND_MM).
  const legendY = (line: number) => barTop + (laidLegend.some((r) => r.line === 1) ? 0.6 : 1.6) + line * (SWATCH_MM + 1.2);

  // FIVE cells, start (right) to end (left) in the order they are read, each a value and an optional
  // muted second line — what belongs together shares a cell (the sheet and its number in the set,
  // the date and the version) instead of standing in a cell of its own. The tables-and-seats count
  // is not title-block business; it rides on the scale band (below).
  const cells: { weight: number; label: string; value: string; sub?: string }[] = [
    { weight: 1.7, label: "אירוע", value: subtitle || title, sub: subtitle ? title : undefined },
    { weight: 1.5, label: "גיליון", value: sheet.label, sub: `${sheetNumber} מתוך ${sheetCount}` },
    { weight: 0.7, label: "קנה מידה", value: `1:${denominator}` },
    { weight: 1, label: "הודפס", value: date, sub: `גרסה ${version}` },
    { weight: 1.1, label: "סטודיו", value: studio ?? "" },
  ];
  const cellUnit = (right - left) / cells.reduce((s, c) => s + c.weight, 0);
  let cursor = right;
  const laidCells = cells.map((c) => {
    const w = c.weight * cellUnit;
    const x = cursor - w;
    cursor -= w;
    return { ...c, x, w };
  });

  const northX = left + 3;
  const northY = marginMm + 3;

  return (
    <svg
      width={`${paper.widthMm}mm`}
      height={`${paper.heightMm}mm`}
      viewBox={`0 0 ${paper.widthMm} ${paper.heightMm}`}
      role="img"
      aria-label={`${sheet.label} - 1:${denominator}`}
    >
      <defs>
        {/* The drawing stops at the frame. The whole property travels with every plan (the event's
            zone is FRAMED, not cut out), and unclipped its far walls ran past the border, through
            the margin and across the title block. The clip is the whole frame rather than just the
            fitted drawing, so the leftover space on the slack axis shows the property around the
            room rather than a white band. */}
        <clipPath id={clipId}>
          <rect x={left} y={marginMm} width={frame.widthMm} height={frame.heightMm} />
        </clipPath>
        {/* Each pattern is emitted TWICE, at two tile sizes. `userSpaceOnUse` tiles in whatever
            space the filled shape lives in: the drawing is inside a `<g>` scaled to world
            millimetres, where a 300mm tile is the right hatch spacing for a room — but a legend
            swatch is 5 PAPER millimetres, and a 300mm tile inside it renders as one blank corner
            of a tile, i.e. a plain white box. The `-sw` set is the same pattern at 1/60th, which
            is what makes the key legible. */}
        {hatchDefs("", 1)}
        {hatchDefs("-sw", 1 / 60)}
      </defs>

      {/* The border — the drafting frame's printed edge, one line inside the paper margin. */}
      {!bare && (
      <rect
        x={left}
        y={marginMm}
        width={right - left}
        height={paper.heightMm - marginMm * 2}
        fill="none"
        stroke={INK}
        strokeWidth={LINE_WEIGHTS.feature}
        vectorEffect="non-scaling-stroke"
      />
      )}

      {/* The drawing itself — world millimetres, scaled to the sheet's fitted denominator. Callers
          draw walls, tables, hatched features and dashed overhead items in here, all authored at
          real-world size; this is the one place that size becomes a stated, printed scale. */}
      <g clipPath={`url(#${clipId})`}>
        <g transform={`translate(${drawX} ${drawY}) scale(${scale})`}>{typeof children === "function" ? children(denominator) : children}</g>
      </g>

      {!bare && (
      <>
      {/* North arrow — top-end, and only when the venue plan actually states an orientation. */}
      {north !== undefined && (
        <g transform={`translate(${northX + NORTH_BOX_MM / 2} ${northY + NORTH_BOX_MM / 2}) rotate(${north})`}>
          <line x1={0} y1={NORTH_BOX_MM / 2 - 1} x2={0} y2={-(NORTH_BOX_MM / 2 - 1)} stroke={INK} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />
          <path
            d={`M 0 ${-(NORTH_BOX_MM / 2 - 1)} L 2.6 ${-(NORTH_BOX_MM / 2 - 5)} L 0 ${-(NORTH_BOX_MM / 2 - 7)} L -2.6 ${-(NORTH_BOX_MM / 2 - 5)} Z`}
            fill={INK}
          />
          <text x={0} y={NORTH_BOX_MM / 2 + 3.6} textAnchor="middle" fontSize={3} fontFamily="Assistant, sans-serif" fill={MUTED}>
            צפון
          </text>
        </g>
      )}

      {/* The legend — along the scale band, start to end after the bar. Text is right-anchored
          explicitly (direction="rtl", anchor "start"): the side-column version inherited RTL from
          the page and drew every label leftwards out of its own box, over its swatch. */}
      {laidLegend.length > 0 && (
        <g>
          {laidLegend.map((r, i) =>
            r.fits ? (
              <g key={i}>
                <LegendSwatchGlyph swatch={r.swatch} mark={r.mark} color={r.color} x={r.swatchX} y={legendY(r.line)} size={SWATCH_MM} />
                <text
                  x={r.textX}
                  y={legendY(r.line) + SWATCH_MM / 2}
                  direction="rtl"
                  textAnchor="start"
                  dominantBaseline="central"
                  fontSize={LEGEND_FONT_MM}
                  fontFamily="Assistant, sans-serif"
                  fill={INK_SOFT}
                >
                  {r.label}
                </text>
              </g>
            ) : null,
          )}
        </g>
      )}

      {summary && (
        <text x={left + 2} y={barTop + 1.6 + SWATCH_MM / 2} direction="rtl" textAnchor="end" dominantBaseline="central" fontSize={LEGEND_FONT_MM} fontWeight={600} fontFamily="Assistant, sans-serif" fill={INK_SOFT} className="nums">
          {summary}
        </text>
      )}

      {/* The graphic scale bar — drawn as well as stated, so a photocopy at the wrong percentage is
          still readable with a ruler even though the "1:denominator" cell below it is now lying. */}
      <g>
        {Array.from({ length: steps }).map((_, i) => (
          <rect
            key={i}
            x={barRight - (i + 1) * stepMm}
            y={barTop + 2}
            width={stepMm}
            height={2.4}
            fill={i % 2 === 0 ? INK : "#ffffff"}
            stroke={INK}
            strokeWidth={LINE_WEIGHTS.annotation}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {Array.from({ length: steps + 1 }).map((_, i) => {
          const x = barRight - i * stepMm;
          const figure = trim((i * metres) / steps);
          return (
            <g key={i}>
              <line x1={x} y1={barTop} x2={x} y2={barTop + 2} stroke={INK} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />
              <text x={x} y={barTop - 0.8} textAnchor="middle" fontSize={2.4} fontFamily="Assistant, sans-serif" fill={MUTED} className="nums">
                {i === steps ? `${figure} מ׳` : figure}
              </text>
            </g>
          );
        })}
      </g>

      {notes && <NotesColumn notes={notes} x={right - NOTES_MM} top={marginMm + 4} bottom={barTop - 3} width={NOTES_MM} />}

      <TitleBlock t={t} cells={laidCells} top={titleTop} left={left} right={right} />

      {/* The foot line, in the paper margin under the border: when it was printed, and by what. In
          stationery the two meet at the page's middle: the date runs to its right, so "Eve." must END
          on the left of it - started there, it was printed over the date (EVE-221). */}
      {marginMm >= 9 && (
        <g>
          <text
            x={t.dir === "stationery" ? paper.widthMm / 2 + 1 : right}
            y={paper.heightMm - marginMm + 5}
            direction="rtl"
            textAnchor={t.dir === "stationery" ? "end" : "start"}
            fontSize={2.3}
            style={{ fontFamily: t.mono }}
            fill={MUTED}
          >
            {`הופק ב־${date}`}
          </text>
          <text
            x={t.dir === "stationery" ? paper.widthMm / 2 - 1 : left}
            y={paper.heightMm - marginMm + 5}
            direction="ltr"
            textAnchor={t.dir === "stationery" ? "end" : "start"}
            fontSize={3}
            fontWeight={900}
            style={{ fontFamily: "var(--font-wordmark)" }}
            fill={INK}
          >
            Eve.
          </text>
        </g>
      )}
      </>
      )}
    </svg>
  );
}

type LaidCell = { label: string; value: string; sub?: string; x: number; w: number };

/** The title block in the studio's document direction — the same five cells and the same facts in
 *  each, set the way the direction sets a page's head (./crew-doc.tsx):
 *    stationery  a hairline over centred cells, Bellefair values, no dividers but short hairlines;
 *    lookbook    a 1.4px rule, values flush to the cell's start, the event in big Karantina;
 *    studio      a fully ruled grid, Plex Mono labels and figures, Plex values. */
function TitleBlock({ t, cells, top, left, right }: { t: DocTheme; cells: LaidCell[]; top: number; left: number; right: number }) {
  const H = TITLE_CELLS_MM;
  const condensed = t.style.headFont === "Karantina";
  const per = condensed ? 0.36 : 0.54;
  const rule = t.dir === "lookbook" ? 1.4 : t.dir === "studio" ? LINE_WEIGHTS.feature : LINE_WEIGHTS.annotation;
  const centred = t.dir === "stationery";
  return (
    <g>
      <line x1={left} y1={top} x2={right} y2={top} stroke={INK} strokeWidth={rule} vectorEffect="non-scaling-stroke" />
      {cells.map((c, i) => {
        const big = t.dir === "lookbook" && i === 0;
        const value = fitText(c.value, c.w - 4, big ? 6.4 : t.dir === "stationery" ? 3.8 : 3.4, 2.4, per);
        const sub = c.sub ? fitText(c.sub, c.w - 4, 2.5, 2) : null;
        const x = centred ? c.x + c.w / 2 : c.x + c.w - 2;
        const anchor = centred ? "middle" : "start";
        // Figures — the scale, the date, the sheet's number — are Plex Mono in the studio direction.
        const figures = t.dir === "studio" && (c.label === "קנה מידה" || c.label === "הודפס");
        return (
          <g key={i}>
            {i > 0 &&
              (t.dir === "studio" ? (
                <line x1={c.x + c.w} y1={top} x2={c.x + c.w} y2={top + H} stroke={INK} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />
              ) : t.dir === "stationery" ? (
                <line x1={c.x + c.w} y1={top + 4} x2={c.x + c.w} y2={top + H - 4} stroke={HAIRLINE} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />
              ) : null)}
            <text x={x} y={top + 3.6} direction="rtl" textAnchor={anchor} fontSize={t.dir === "studio" ? 1.9 : 2.2} style={{ fontFamily: t.dir === "studio" ? t.mono : t.body }} fill={MUTED}>
              {c.label}
            </text>
            <text
              x={x}
              y={top + (big ? 10 : 8.6)}
              direction="rtl"
              textAnchor={anchor}
              fontSize={value.size}
              fontWeight={big || t.dir === "stationery" ? t.wHead : 500}
              style={{ fontFamily: figures ? t.mono : big || t.dir !== "studio" ? t.head : t.body }}
              fill={INK}
              className="nums"
            >
              {value.text}
            </text>
            {sub && (
              <text x={x} y={top + 12.8} direction="rtl" textAnchor={anchor} fontSize={sub.size} style={{ fontFamily: t.dir === "studio" ? t.mono : t.body }} fill={INK_SOFT} className="nums">
                {sub.text}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** The three fill patterns, at a given tile scale. See the note at the `<defs>` that calls this. */
/** A title-block value at the largest size that fits its cell, down to `min`; past that, cut with an
 *  ellipsis rather than printed into the next cell. Widths are estimated (SVG has no measuring
 *  before paint) at a generous glyph average. */
function fitText(text: string, widthMm: number, base: number, min: number, per = 0.54): { text: string; size: number } {
  if (!text) return { text, size: base };
  const size = Math.max(min, Math.min(base, widthMm / (text.length * per)));
  if (text.length * per * size <= widthMm) return { text, size };
  const keep = Math.max(1, Math.floor(widthMm / (per * size)) - 1);
  return { text: text.slice(0, keep) + "…", size };
}

/** Hebrew has no hyphenation and SVG no wrapping: split on spaces at an estimated glyph width. */
function wrap(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && (line + " " + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  return lines;
}

function NotesColumn({ notes, x, top, bottom, width }: { notes: NonNullable<SheetFrameProps["notes"]>; x: number; top: number; bottom: number; width: number }) {
  const right = x + width;
  const textRight = right - 9;
  // A row with a photo gives its end 11mm to the picture.
  const IMG_MM = 10;
  const withImages = notes.rows.some((r) => r.image);
  const textWidth = width - 11 - (withImages ? IMG_MM + 1.5 : 0);
  const maxChars = Math.floor(textWidth / (NOTE_FONT_MM * 0.5));
  const text = (y: number, body: string, size: number, weight: number, fill: string, at = textRight) => (
    <text x={at} y={y} direction="rtl" textAnchor="start" fontSize={size} fontWeight={weight} fontFamily="Assistant, sans-serif" fill={fill}>
      {body}
    </text>
  );
  const out: ReactNode[] = [];
  let y = top + 4;
  for (const line of wrap(notes.heading, Math.floor(width / (3.6 * 0.5)))) {
    out.push(<g key={`h${y}`}>{text(y, line, 3.6, 700, INK, right - 1)}</g>);
    y += 4.8;
  }
  if (notes.sub) {
    for (const line of wrap(notes.sub, Math.floor(width / (NOTE_DETAIL_MM * 0.5)))) {
      out.push(<g key={`s${y}`}>{text(y, line, NOTE_DETAIL_MM, 400, INK_SOFT, right - 1)}</g>);
      y += 3.4;
    }
  }
  y += 2;
  out.push(<line key="rule" x1={x} y1={y} x2={right} y2={y} stroke={HAIRLINE} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />);
  y += 5;
  for (let i = 0; i < notes.rows.length; i++) {
    const r = notes.rows[i];
    const lines = wrap(r.text, maxChars);
    const details = r.detail ? wrap(r.detail, Math.floor(textWidth / (NOTE_DETAIL_MM * 0.5))) : [];
    const need = Math.max(lines.length * 3.6 + details.length * 3.1 + 2.4, r.image ? IMG_MM + 1.5 : 0);
    if (y + need > bottom) {
      out.push(<g key="more">{text(y, `ועוד ${notes.rows.length - i} פריטים`, NOTE_DETAIL_MM, 400, MUTED)}</g>);
      break;
    }
    out.push(
      <g key={i}>
        {r.mark && (
          <>
            <circle cx={right - 3.6} cy={y - 1} r={2.5} fill="#ffffff" stroke={INK} strokeWidth={LINE_WEIGHTS.furniture} vectorEffect="non-scaling-stroke" />
            <text x={right - 3.6} y={y - 1} textAnchor="middle" dominantBaseline="central" fontSize={2.6} fontWeight={700} fontFamily="Assistant, sans-serif" fill={INK} className="nums">
              {r.mark}
            </text>
          </>
        )}
        {r.image && (
          <>
            <image href={r.image} x={x} y={y - 3.4} width={IMG_MM} height={IMG_MM} preserveAspectRatio="xMidYMid slice" />
            <rect x={x} y={y - 3.4} width={IMG_MM} height={IMG_MM} fill="none" stroke={HAIRLINE} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />
          </>
        )}
        {lines.map((l, k) => (
          <g key={`l${k}`}>{text(y + k * 3.6, l, NOTE_FONT_MM, 600, INK)}</g>
        ))}
        {details.map((l, k) => (
          <g key={`d${k}`}>{text(y + lines.length * 3.6 + k * 3.1 - 0.4, l, NOTE_DETAIL_MM, 400, INK_SOFT)}</g>
        ))}
      </g>,
    );
    y += need + 1.6;
  }
  return (
    <g>
      <line x1={x - 2} y1={top - 4} x2={x - 2} y2={bottom + 1} stroke={HAIRLINE} strokeWidth={LINE_WEIGHTS.annotation} vectorEffect="non-scaling-stroke" />
      {out}
    </g>
  );
}

function hatchDefs(suffix: string, k: number) {
  return (
    <>
      {/* A stage: 45° diagonal ink on white. */}
      <pattern id={`hatch-diagonal${suffix}`} patternUnits="userSpaceOnUse" width={300 * k} height={300 * k} patternTransform="rotate(45)">
        <rect width={300 * k} height={300 * k} fill="#ffffff" />
        <line x1={150 * k} y1={-50 * k} x2={150 * k} y2={350 * k} stroke={INK} strokeWidth={22 * k} />
      </pattern>
      {/* A pool: ink cross-hatched on white. */}
      <pattern id={`hatch-cross${suffix}`} patternUnits="userSpaceOnUse" width={280 * k} height={280 * k}>
        <rect width={280 * k} height={280 * k} fill="#ffffff" />
        <line x1={0} y1={140 * k} x2={280 * k} y2={140 * k} stroke={INK} strokeWidth={18 * k} />
        <line x1={140 * k} y1={0} x2={140 * k} y2={280 * k} stroke={INK} strokeWidth={18 * k} />
      </pattern>
      {/* A flower area (EVE-211): little flowers on whatever the sheet fills it with, closer the denser it
          is, in a brick pattern so a photocopy never reads it as a grid. */}
      {([["light", 620], ["regular", 440], ["dense", 300]] as const).map(([d, step]) => (
        <pattern key={d} id={`flowers-${d}${suffix}`} patternUnits="userSpaceOnUse" width={step * k} height={step * 1.6 * k}>
          {[[0.25, 0.25], [0.75, 0.75]].map(([u, v]) => (
            <g key={u} transform={`translate(${u * step * k} ${v * step * 1.6 * k}) scale(${k})`}>
              {[0, 72, 144, 216, 288].map((a) => (
                <ellipse key={a} cx={0} cy={-46} rx={26} ry={40} transform={`rotate(${a})`} fill="none" stroke={INK} strokeWidth={9} />
              ))}
              <circle r={14} fill={INK} />
            </g>
          ))}
        </pattern>
      ))}
      {/* A ghosted table: a sparse grey half-tone, not a hue, so a photocopy still shows it as
          de-emphasised rather than as a different colour that turns flat grey anyway. */}
      <pattern id={`dot-ghost${suffix}`} patternUnits="userSpaceOnUse" width={260 * k} height={260 * k}>
        <rect width={260 * k} height={260 * k} fill="#ffffff" />
        <circle cx={130 * k} cy={130 * k} r={20 * k} fill={HAIRLINE} />
      </pattern>
    </>
  );
}

function LegendSwatchGlyph({ swatch, mark, color, x, y, size = 5 }: { swatch: LegendSwatch; mark?: string; color?: string; x: number; y: number; size?: number }) {
  if (swatch === "mark") {
    return (
      <g>
        <rect x={x} y={y} width={size} height={size} rx={0.6} fill="#ffffff" stroke={INK} strokeWidth={LINE_WEIGHTS.furniture} vectorEffect="non-scaling-stroke" />
        <text x={x + size / 2} y={y + size / 2} textAnchor="middle" dominantBaseline="central" fontSize={size * 0.62} fontWeight={700} fontFamily="Assistant, sans-serif" fill={INK} className="nums">
          {mark}
        </text>
      </g>
    );
  }
  if (swatch === "overhead") {
    return <line x1={x} y1={y + size / 2} x2={x + size} y2={y + size / 2} stroke={INK} strokeWidth={LINE_WEIGHTS.overhead} strokeDasharray={OVERHEAD_SWATCH_DASH} vectorEffect="non-scaling-stroke" />;
  }
  if (swatch === "hidden") {
    return <line x1={x} y1={y + size / 2} x2={x + size} y2={y + size / 2} stroke={INK} strokeWidth={LINE_WEIGHTS.annotation} strokeDasharray={HIDDEN_SWATCH_DASH} vectorEffect="non-scaling-stroke" />;
  }
  if (swatch === "dash-dot") {
    return <line x1={x} y1={y + size / 2} x2={x + size} y2={y + size / 2} stroke={INK} strokeWidth={LINE_WEIGHTS.feature} strokeDasharray={LED_SWATCH_DASH} vectorEffect="non-scaling-stroke" />;
  }
  const fill =
    swatch === "solid" ? INK : swatch === "outline" ? "#ffffff" : swatch === "fill" ? (color ?? "#ffffff") : `url(#${swatch}-sw)`;
  return (
    <rect
      x={x}
      y={y}
      width={size}
      height={size}
      fill={fill}
      stroke={INK}
      strokeWidth={LINE_WEIGHTS.annotation}
      vectorEffect="non-scaling-stroke"
    />
  );
}
