// THE MANUFACTURING DRAWING SET: A3 landscape sheets in real millimetres (420 × 297), the way a workshop
// is handed a job and the way an IKEA sheet shows a product (spec docs/superpowers/specs/2026-12-05-
// build-sheet-real-drawing-design.md):
//   1 · מבט כללי        front, side and top of the REAL parts, the sizes on them, the 3D picture
//   2 · פריסת חלקים     the exploded isometric view, every part lettered, and the parts table
//   then · אבנים        a strung piece's stones per tier, then the total to order (only when it has any)
//   3… · פרטי חלקים    one card per distinct part, fully dimensioned, ×N
//   last · רשימת חיתוך  stock by material, hardware, what the sheet assumes
//
// Real boxes, like the quote's pages (app/(app)/outputs/quote-document.tsx): the screen shows them
// scaled, the PDF photographs them whole (quote-pdf.ts, `trueSize`). No price, cost or supplier is
// anywhere in a sheet. No long dash in anything printed (Ravid, 2026-12-05).
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { cardWords, PART_KIND_LABEL, ROLE_LABEL, stoneTotals, stoneWords, type BuildPart, type BuildSheet, type CutLine, type StoneLine } from "@/lib/build-sheet/derive";
import { Balloon, Exploded, INK, leanWords, PartDrawing, ProjectionSymbol, scaleFor, Thumb, Views } from "./drawings";
import { STONE_ROW_MM, STONE_TH_MM, stonesPages, strandBandMm, type StoneRow, type StonesPage } from "./stone-pages";

export const SHEET_W_MM = 420;
export const SHEET_H_MM = 297;
const MARGIN = 10;
const TITLE_H = 30;
const CARDS_PER_SHEET = 6;
/** Rows of the parts table beside the exploded view. */
const TABLE_ROWS = 9;
const fmt = (n: number) => String(Math.round(n * 10) / 10);

export interface SheetContext {
  studio: string;
  /** Printed date, "05.12.2026". */
  date: string;
  /** A picture of the finished item (a JPEG data URL) for the overview: colour and pattern. */
  picture?: string;
}

type PageSpec =
  | { kind: "overview" }
  | { kind: "exploded"; rows: BuildPart[]; first: boolean }
  | { kind: "stones"; page: StonesPage }
  | { kind: "cards"; parts: BuildPart[] }
  | { kind: "cut" };

const made = (sheet: BuildSheet) => sheet.parts.filter((p) => p.kind !== "mass");
/** A part's kind in words: a stone or a link by what it is, anything else by its primitive. */
const kindWord = (p: BuildPart) => (p.role ? ROLE_LABEL[p.role] : PART_KIND_LABEL[p.kind]);

/** The sheets this item needs, in order. */
function layout(sheet: BuildSheet): PageSpec[] {
  const parts = made(sheet);
  const pages: PageSpec[] = [{ kind: "overview" }];
  if (parts.length) {
    for (let i = 0; i < parts.length; i += TABLE_ROWS) pages.push({ kind: "exploded", rows: parts.slice(i, i + TABLE_ROWS), first: i === 0 });
    // The stones follow the parts list.
    // Cut to what a sheet holds (./stone-pages.ts): the tiers and the total to order, each its own column.
    if (sheet.stones.length) for (const page of stonesPages(sheet.stones, totalRows(sheet), sheet.strand)) pages.push({ kind: "stones", page });
    for (let i = 0; i < parts.length; i += CARDS_PER_SHEET) pages.push({ kind: "cards", parts: parts.slice(i, i + CARDS_PER_SHEET) });
  }
  pages.push({ kind: "cut" });
  return pages;
}

export function sheetCount(sheet: BuildSheet): number {
  return layout(sheet).length;
}

const TITLES: Record<PageSpec["kind"], string> = {
  overview: "מבט כללי ומידות",
  exploded: "פריסת חלקים",
  stones: "אבנים",
  cards: "פרטי חלקים",
  cut: "רשימת חיתוך ופרזול",
};

/** Every sheet of the set, as boxes `[data-build-page]` of true size. */
export function BuildSheetPages({ sheet, ctx }: { sheet: BuildSheet; ctx: SheetContext }): ReactElement {
  const pages = layout(sheet);
  return (
    <>
      {pages.map((p, i) => (
        <Page key={i} sheet={sheet} ctx={ctx} no={i + 1} of={pages.length} title={TITLES[p.kind]} scale={p.kind === "overview" ? `1:${viewsScale(sheet)}` : "ללא קנ״מ"}>
          {p.kind === "overview" ? (
            <OverviewSheet sheet={sheet} picture={ctx.picture} />
          ) : p.kind === "exploded" ? (
            <ExplodedSheet sheet={sheet} rows={p.rows} first={p.first} />
          ) : p.kind === "stones" ? (
            <StonesSheet sheet={sheet} page={p.page} />
          ) : p.kind === "cards" ? (
            <CardsSheet sheet={sheet} parts={p.parts} />
          ) : (
            <CutSheet sheet={sheet} />
          )}
        </Page>
      ))}
    </>
  );
}

/** The frame, the sheet's body and the title block that every sheet carries. */
function Page({ sheet, ctx, no, of, title, scale, children }: { sheet: BuildSheet; ctx: SheetContext; no: number; of: number; title: string; scale: string; children: ReactNode }): ReactElement {
  return (
    <section
      data-build-page
      dir="rtl"
      style={{ width: `${SHEET_W_MM}mm`, height: `${SHEET_H_MM}mm`, background: "#fff", color: INK, position: "relative", overflow: "hidden", boxSizing: "border-box", fontFamily: "inherit" }}
    >
      <div style={{ position: "absolute", inset: `${MARGIN}mm`, border: `0.7mm solid ${INK}`, boxSizing: "border-box" }} />
      <div style={{ position: "absolute", insetInline: `${MARGIN}mm`, top: `${MARGIN}mm`, bottom: `${MARGIN + TITLE_H}mm` }}>{children}</div>
      <TitleBlock sheet={sheet} ctx={ctx} no={no} of={of} title={title} scale={scale} />
    </section>
  );
}

function TitleBlock({ sheet, ctx, no, of, title, scale }: { sheet: BuildSheet; ctx: SheetContext; no: number; of: number; title: string; scale: string }): ReactElement {
  const cell = (label: string, value: ReactNode, flex: number, strong = false) => (
    <div style={{ flex, borderInlineStart: `0.35mm solid ${INK}`, padding: "1.6mm 3mm", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 }}>
      <span style={{ fontSize: "2.6mm", color: "#555" }}>{label}</span>
      <span style={{ fontSize: strong ? "5mm" : "3.6mm", fontWeight: strong ? 700 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
  return (
    <div style={{ position: "absolute", insetInline: `${MARGIN}mm`, bottom: `${MARGIN}mm`, height: `${TITLE_H}mm`, borderTop: `0.7mm solid ${INK}`, display: "flex", direction: "rtl", boxSizing: "border-box" }}>
      {cell("שם הפריט", sheet.name, 3, true)}
      {cell("שרטוט", title, 2)}
      {cell("מק״ט", <bdi>{sheet.code}</bdi>, 1.2)}
      {cell("קנה מידה", <bdi>{scale}</bdi>, 0.9)}
      {cell("מידות ב", "מ״מ", 0.6)}
      <div style={{ flex: 1, borderInlineStart: `0.35mm solid ${INK}`, padding: "1.6mm 3mm", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 }}>
        <span style={{ fontSize: "2.6mm", color: "#555" }}>היטל</span>
        <svg viewBox="-2 -5 22 10" width="20mm" height="9mm" style={{ direction: "ltr" }}>
          <ProjectionSymbol x={0} y={0} />
        </svg>
      </div>
      {cell("סבילות כללית", sheet.tolerance, 1.9)}
      {cell("תאריך", <bdi>{ctx.date}</bdi>, 1.1)}
      {cell("גרסה", <bdi>{sheet.revision}</bdi>, 0.6)}
      {cell("גיליון", <bdi>{`${no} / ${of}`}</bdi>, 0.8)}
      <div style={{ flex: 1.7, borderInlineStart: `0.35mm solid ${INK}`, padding: "1.6mm 3mm", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 }}>
        <span style={{ fontSize: "2.6mm", color: "#555" }}>הופק עבור</span>
        <span style={{ fontSize: "3.6mm", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ctx.studio}</span>
        <span style={{ fontSize: "2.4mm", color: "#555" }}>הופק ב-Eve.</span>
      </div>
    </div>
  );
}

/** The views' area inside the body, paper mm: what both the sheet and its scale are worked from. */
const BODY_W = SHEET_W_MM - 2 * MARGIN;
const BODY_H = SHEET_H_MM - 2 * MARGIN - TITLE_H;
const NOTES_W = 110;

function viewsScale(sheet: BuildSheet): number {
  const { widthMm: W, depthMm: D, heightMm: H } = sheet.overall;
  const availW = BODY_W - NOTES_W - 8 - 30 - 34 - 14;
  const availH = BODY_H - 8 - 8 - 34 - 20;
  return scaleFor(W + D, H + D, availW, availH);
}

const H3: CSSProperties = { fontSize: "4mm", fontWeight: 700, margin: 0 };

function OverviewSheet({ sheet, picture }: { sheet: BuildSheet; picture?: string }): ReactElement {
  const scale = viewsScale(sheet);
  const parts = made(sheet);
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <svg viewBox={`0 0 ${BODY_W - NOTES_W} ${BODY_H}`} width={`${BODY_W - NOTES_W}mm`} height={`${BODY_H}mm`} style={{ position: "absolute", left: 0, top: 0, direction: "ltr" }} fontFamily="inherit">
        {sheet.solids.length > 0 && <Views sheet={sheet} area={{ x: 4, y: 4, w: BODY_W - NOTES_W - 8, h: BODY_H - 8 }} scale={scale} />}
      </svg>
      <aside style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: `${NOTES_W}mm`, borderLeft: `0.35mm solid ${INK}`, padding: "5mm", boxSizing: "border-box", fontSize: "3.3mm", lineHeight: 1.45, overflow: "hidden" }}>
        <h3 style={H3}>מידות כלליות</h3>
        <p style={{ margin: "1.5mm 0 4mm" }}>
          <bdi>
            {fmt(sheet.overall.widthMm)} × {fmt(sheet.overall.depthMm)} × {fmt(sheet.overall.heightMm)}
          </bdi>{" "}
          מ״מ
          <br />
          <span style={{ color: "#555" }}>רוחב × עומק × גובה</span>
        </p>
        {sheet.shade && (
          <p style={{ margin: "0 0 4mm" }}>
            גוון: <b>{sheet.shade}</b>
          </p>
        )}
        {picture && (
          <figure style={{ margin: "0 0 4mm" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a data URL the PDF photographs */}
            <img src={picture} alt="הדמיית הפריט" style={{ display: "block", width: "100%", height: "54mm", objectFit: "cover", border: `0.25mm solid ${INK}` }} />
            <figcaption style={{ fontSize: "2.6mm", color: "#555", marginTop: "0.8mm" }}>הדמיה להמחשת צבע ודוגמה בלבד. המידות והחומרים לפי השרטוט.</figcaption>
          </figure>
        )}
        <h3 style={H3}>חלקים</h3>
        <ol style={{ listStyle: "none", margin: "1.5mm 0 4mm", padding: 0 }}>
          {parts.slice(0, 12).map((p) => (
            <li key={p.key} style={{ display: "flex", gap: "2mm", alignItems: "baseline", padding: "0.3mm 0" }}>
              <b style={{ width: "5mm" }}>{p.letter}</b>
              <span style={{ flex: 1, minWidth: 0 }}>
                {p.name}
                {p.qty > 1 ? ` ×${p.qty}` : ""}
              </span>
              <bdi style={{ color: "#333", fontSize: "3mm" }}>{cardWords(p.card)}</bdi>
            </li>
          ))}
          {parts.length > 12 && <li style={{ color: "#555" }}>ועוד {parts.length - 12} חלקים, ראו פריסת חלקים.</li>}
        </ol>
        {sheet.notes && (
          <>
            <h3 style={H3}>הערות</h3>
            <p style={{ margin: "1.5mm 0 4mm", whiteSpace: "pre-wrap" }}>{sheet.notes}</p>
          </>
        )}
        <h3 style={H3}>כללי</h3>
        <ul style={{ margin: "1.5mm 0 0", paddingInlineStart: "4mm", fontSize: "3mm", color: "#333" }}>
          <li>כל המידות במ״מ, מידות גמורות. הכמויות ליחידה אחת.</li>
          <li>היטל אירופי: המבט משמאל מימין לחזית, מבט העל מתחתיה.</li>
          <li>״ציר״: ממרכז למרכז.</li>
          {sheet.assumptions.length > 0 && <li>{sheet.assumptions.length} הנחות לאישור, ראו רשימת החיתוך.</li>}
        </ul>
      </aside>
    </div>
  );
}

const TH: CSSProperties = { textAlign: "start", fontWeight: 700, fontSize: "3mm", padding: "1.2mm 2mm", borderBottom: `0.5mm solid ${INK}`, background: "#f1f1f1", whiteSpace: "nowrap" };
const TD: CSSProperties = { fontSize: "3.1mm", padding: "1.2mm 2mm", borderBottom: "0.2mm solid #999", verticalAlign: "middle" };

const TABLE_W = 170;

function ExplodedSheet({ sheet, rows, first }: { sheet: BuildSheet; rows: BuildPart[]; first: boolean }): ReactElement {
  const drawW = BODY_W - TABLE_W;
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {first && (
        <svg viewBox={`0 0 ${drawW} ${BODY_H}`} width={`${drawW}mm`} height={`${BODY_H}mm`} style={{ position: "absolute", left: 0, top: 0, direction: "ltr" }}>
          <Exploded sheet={sheet} box={{ x: 6, y: 6, w: drawW - 12, h: BODY_H - 12 }} />
        </svg>
      )}
      <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: first ? `${TABLE_W}mm` : "100%", borderLeft: first ? `0.35mm solid ${INK}` : undefined, padding: "5mm", boxSizing: "border-box", overflow: "hidden" }}>
        <h3 style={{ ...H3, marginBottom: "2mm" }}>רשימת חלקים</h3>
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <colgroup>
            <col style={{ width: "26mm" }} />
            <col style={{ width: "9mm" }} />
            <col />
            <col style={{ width: "11mm" }} />
            <col style={{ width: "38mm" }} />
          </colgroup>
          <thead>
            <tr>
              <th style={TH} />
              <th style={TH}>חלק</th>
              <th style={TH}>שם · חומר</th>
              <th style={TH}>כמות</th>
              <th style={TH}>מידות (מ״מ)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.key}>
                <td style={{ ...TD, padding: "0.8mm 1mm" }}>
                  <svg viewBox="0 0 24 17" width="24mm" height="17mm" style={{ display: "block", direction: "ltr" }}>
                    <Thumb sheet={sheet} part={p} w={24} h={17} />
                  </svg>
                </td>
                <td style={TD}>
                  <svg viewBox="0 0 8 8" width="8mm" height="8mm" style={{ display: "block", direction: "ltr" }}>
                    <Balloon at={{ x: 4, y: 4 }} letter={p.letter} r={3.4} />
                  </svg>
                </td>
                <td style={TD}>
                  <div>{p.name}</div>
                  {p.form && (
                    <div style={{ fontSize: "2.6mm", color: "#555" }}>
                      <bdi>{p.form}</bdi>
                    </div>
                  )}
                  <div style={{ fontSize: "2.6mm", color: "#555" }}>
                    {kindWord(p)} · {p.materialWord}
                  </div>
                </td>
                <td style={{ ...TD, fontWeight: 700, fontSize: "3.6mm" }}>
                  <bdi>×{p.qty}</bdi>
                </td>
                <td style={TD}>
                  <bdi>{cardWords(p.card)}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CardsSheet({ sheet, parts }: { sheet: BuildSheet; parts: BuildPart[] }): ReactElement {
  const cardW = (BODY_W - 12 - 2 * 6) / 3;
  const cardH = (BODY_H - 10 - 6) / 2;
  return (
    <div style={{ position: "absolute", inset: 0, padding: "5mm 6mm", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gridTemplateRows: "repeat(2, 1fr)", gap: "6mm", boxSizing: "border-box" }}>
      {parts.map((p) => (
        <PartCardBox key={p.key} sheet={sheet} part={p} w={cardW} h={cardH} />
      ))}
    </div>
  );
}

function PartCardBox({ sheet, part, w, h }: { sheet: BuildSheet; part: BuildPart; w: number; h: number }): ReactElement {
  const drawingH = h - 40;
  const lean = leanWords(part);
  const rows: [string, ReactNode][] = [
    ["מידות", <bdi key="m">{cardWords(part.card)}</bdi>],
    ["גובה מהרצפה", <bdi key="z">{`${part.zMm} עד ${part.topMm}`}</bdi>],
    ["חומר גלם", part.stock + (part.stockIsDefault ? " (לאישור)" : "")],
    ["גימור", part.finish || part.materialWord],
  ];
  if (lean) rows.splice(1, 0, ["מיקום", lean]);
  if (part.card.kind === "ring") rows.splice(1, 0, ["אורך פריסה", <bdi key="l">{fmt(Math.PI * part.card.centreD)}</bdi>]);
  if (part.joint) rows.push(["חיבור", part.joint]);
  if (part.note) rows.push(["הערה", part.note]);
  return (
    <div style={{ border: `0.35mm solid ${INK}`, display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "3mm", padding: "1.5mm 3mm", borderBottom: `0.35mm solid ${INK}`, background: "#f1f1f1" }}>
        <svg viewBox="0 0 8 8" width="7mm" height="7mm" style={{ direction: "ltr", flexShrink: 0 }}>
          <Balloon at={{ x: 4, y: 4 }} letter={part.letter} r={3.6} />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <b style={{ fontSize: "3.8mm" }}>{part.name}</b>
          {part.form && (
            <span style={{ fontSize: "2.6mm", color: "#555", overflowWrap: "anywhere", lineHeight: 1.25 }}>
              <bdi>{part.form}</bdi>
            </span>
          )}
        </div>
        <span style={{ fontSize: "3mm", color: "#444" }}>{kindWord(part)}</span>
        <span style={{ marginInlineStart: "auto", fontSize: "3.8mm", fontWeight: 700 }}>
          <bdi>×{part.qty}</bdi>
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${drawingH}`} width={`${w}mm`} height={`${drawingH}mm`} style={{ direction: "ltr", flexShrink: 0 }}>
        <PartDrawing part={part} w={w} h={drawingH} />
        <g transform={`translate(${w - 24} 2)`}>
          <Thumb sheet={sheet} part={part} w={22} h={16} />
        </g>
      </svg>
      <dl style={{ margin: 0, padding: "0 3mm 2mm", display: "grid", gridTemplateColumns: "auto 1fr", columnGap: "3mm", rowGap: "0.3mm", fontSize: "2.9mm", lineHeight: 1.35 }}>
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: "contents" }}>
            <dt style={{ color: "#555" }}>{k}</dt>
            <dd style={{ margin: 0 }}>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** A stone's colour: its swatch and its NAME (ruling T9-e — a tone's name, else "צבע N" by its place in
 *  the strand's sequence; never a code, which means nothing printed in black and white), or the finish's
 *  when the strand gives none. */
function StoneColour({ line }: { line: Pick<StoneLine, "colour" | "colourName"> }): ReactElement {
  if (!line.colour) return <span style={{ color: "#555" }}>לפי הגימור</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "1.5mm", verticalAlign: "middle", lineHeight: 1 }}>
      <span style={{ width: "3.2mm", height: "3.2mm", background: line.colour, border: `0.25mm solid ${INK}`, flexShrink: 0 }} />
      <span>{line.colourName}</span>
    </span>
  );
}

/** The total to order as table rows: every tier summed. */
const totalRows = (sheet: BuildSheet): StoneRow[] => stoneTotals(sheet.stones).map((t) => ({ line: { ...t, tier: null } }));

/** A stones table's cell: one line at a fixed height, an ellipsis past its width, so a row is
 *  STONE_ROW_MM exactly and ./stone-pages.ts can count what a sheet holds (I-1). */
const ROW_CELL: CSSProperties = { ...TD, paddingBlock: 0, height: `${STONE_ROW_MM - 0.2}mm`, boxSizing: "border-box", lineHeight: `${STONE_ROW_MM - 0.4}mm`, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
const HEAD_CELL: CSSProperties = { ...TH, paddingBlock: 0, height: `${STONE_TH_MM - 0.5}mm`, boxSizing: "border-box", lineHeight: `${STONE_TH_MM - 0.7}mm` };

function StoneTable({ rows }: { rows: readonly StoneRow[] }): ReactElement {
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
      <colgroup>
        <col style={{ width: "50%" }} />
        <col style={{ width: "34%" }} />
        <col style={{ width: "16%" }} />
      </colgroup>
      <thead>
        <tr>
          <th style={HEAD_CELL}>אבן</th>
          <th style={HEAD_CELL}>צבע</th>
          <th style={HEAD_CELL}>כמות</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) =>
          "heading" in r ? (
            <tr key={i}>
              <td colSpan={3} style={{ ...ROW_CELL, fontWeight: 700, background: "#fafafa" }}>
                {r.heading}
              </td>
            </tr>
          ) : (
            <tr key={i}>
              <td style={ROW_CELL}>{stoneWords(r.line)}</td>
              <td style={ROW_CELL}>
                <StoneColour line={r.line} />
              </td>
              <td style={{ ...ROW_CELL, fontWeight: 700 }}>
                <bdi>{r.line.count}</bdi>
              </td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

/** The room the strand's words take under a column's heading on the first stones sheet. */
const StrandBand = ({ sheet }: { sheet: BuildSheet }) => <div style={{ height: `${strandBandMm(sheet.strand)}mm` }} />;

/** One stones sheet: the tiers on one side and the total to order beside them, each cut to what the
 *  sheet holds and headed "(המשך)" where it goes on (./stone-pages.ts). */
function StonesSheet({ sheet, page }: { sheet: BuildSheet; page: StonesPage }): ReactElement {
  const all = sheet.stones.reduce((n, l) => n + l.count, 0);
  const head = (words: string, goOn: boolean) => <h3 style={{ ...H3, lineHeight: 1.5, marginBottom: "2mm" }}>{goOn ? `${words} (המשך)` : words}</h3>;
  return (
    <div style={{ position: "absolute", inset: 0, padding: "5mm 6mm", boxSizing: "border-box", overflow: "hidden" }}>
      {page.first && sheet.strand && (
        // Across both columns, under their headings; each column keeps its room (StrandBand).
        <div style={{ fontSize: "3.1mm", lineHeight: 1.45, position: "absolute", insetInline: "6mm", top: "13mm" }}>
          <div>
            <span style={{ color: "#555" }}>מחרוזת: </span>
            {sheet.strand.words}
          </div>
          {sheet.strand.colours && (
            <div>
              <span style={{ color: "#555" }}>צבעים: </span>
              {sheet.strand.colours}
            </div>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: "8mm" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          {!page.tiersDone && (
            <>
              {head("אבנים", page.tiersGoOn)}
              {page.first && <StrandBand sheet={sheet} />}
              <StoneTable rows={page.tiers} />
              {page.tierNote && <p style={{ fontSize: "2.8mm", lineHeight: 1.45, color: "#444", margin: "1.5mm 0 0" }}>קומה 1 היא התחתונה. הכמויות כפי שנבנו בשרטוט, לפריט אחד.</p>}
            </>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {!page.totalsDone && (
            <>
              {head("סה״כ להזמנה", page.totalsGoOn)}
              {page.first && <StrandBand sheet={sheet} />}
              {page.totals.length > 0 && <StoneTable rows={page.totals} />}
              {page.totalsTail && (
                <>
                  <p style={{ fontSize: "3mm", lineHeight: 1.45, fontWeight: 700, margin: "2mm 0 0" }}>
                    סה״כ אבנים: <bdi>{all}</bdi>
                  </p>
                  <p style={{ fontSize: "2.8mm", lineHeight: 1.45, color: "#444", margin: "1.5mm 0 0" }}>נטו, בלי רזרבה לשבר. המידה היא אורך האבן לאורך ציר התלייה.</p>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const CUT_GROUP: Record<CutLine["group"], string> = {
  sheet: "לוחות ויריעות",
  linear: "מוטות וצינורות",
  piece: "חלקים מעובדים ומוגמרים",
  mass: "מסה אורגנית (פרחים, ירק, בד)",
};

function CutSheet({ sheet }: { sheet: BuildSheet }): ReactElement {
  const groups = (["sheet", "linear", "piece", "mass"] as const).map((g) => ({ g, lines: sheet.cut.filter((l) => l.group === g) })).filter((x) => x.lines.length);
  return (
    <div style={{ position: "absolute", inset: 0, padding: "5mm 6mm", boxSizing: "border-box", display: "flex", gap: "8mm", overflow: "hidden" }}>
      <div style={{ flex: 1.25, minWidth: 0 }}>
        <h3 style={{ ...H3, marginBottom: "2mm" }}>רשימת חיתוך</h3>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={TH}>חומר גלם</th>
              <th style={TH}>חלקים</th>
              <th style={TH}>יח׳</th>
              <th style={TH}>כמות נטו</th>
              <th style={TH}>מלאכה</th>
            </tr>
          </thead>
          <tbody>
            {groups.map(({ g, lines }) => [
              <tr key={g}>
                <td colSpan={5} style={{ ...TD, fontWeight: 700, background: "#fafafa", paddingTop: "2mm" }}>
                  {CUT_GROUP[g]}
                </td>
              </tr>,
              ...lines.map((l, i) => (
                <tr key={`${g}${i}`}>
                  <td style={TD}>{l.stock}</td>
                  <td style={TD}>
                    <bdi>{l.letters.join(", ")}</bdi>
                  </td>
                  <td style={TD}>
                    <bdi>{l.qty}</bdi>
                  </td>
                  <td style={TD}>{l.amount !== undefined ? <bdi>{`${l.amount} ${l.unit}`}</bdi> : ""}</td>
                  <td style={TD}>{g === "mass" ? "" : l.tradeWord}</td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
        <p style={{ fontSize: "2.8mm", color: "#444", margin: "1.5mm 0 0" }}>כמויות נטו לפריט אחד, בלי פחת ובלי מרווחי חיתוך. טבעת כפופה נמדדת באורך הפריסה שלה בציר.</p>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h3 style={{ ...H3, marginBottom: "2mm" }}>פרזול</h3>
        {sheet.hardware.length === 0 ? (
          <p style={{ fontSize: "3mm", margin: "0 0 5mm", color: "#444" }}>לא הוגדר פרזול. הסדנה בוחרת ברגים וחיבורים.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", marginBottom: "5mm" }}>
            <thead>
              <tr>
                <th style={TH}>פריט</th>
                <th style={TH}>מידה</th>
                <th style={TH}>כמות</th>
              </tr>
            </thead>
            <tbody>
              {sheet.hardware.map((h, i) => (
                <tr key={i}>
                  <td style={TD}>{h.name}</td>
                  <td style={TD}>
                    <bdi>{h.size ?? ""}</bdi>
                  </td>
                  <td style={TD}>
                    <bdi>{h.qty}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {sheet.notes && (
          <>
            <h3 style={{ ...H3, marginBottom: "1.5mm" }}>הערות כלליות</h3>
            <p style={{ fontSize: "3mm", margin: "0 0 5mm", whiteSpace: "pre-wrap" }}>{sheet.notes}</p>
          </>
        )}
        <h3 style={{ ...H3, marginBottom: "1.5mm" }}>לאישור לפני ייצור</h3>
        {sheet.assumptions.length === 0 ? (
          <p style={{ fontSize: "3mm", margin: 0 }}>כל חומרי הגלם הוגדרו במפורש.</p>
        ) : (
          <ul style={{ margin: 0, paddingInlineStart: "4.5mm", fontSize: "3mm", lineHeight: 1.45 }}>
            {sheet.assumptions.slice(0, 14).map((a, i) => (
              <li key={i}>{a}</li>
            ))}
            {sheet.assumptions.length > 14 && <li>ועוד {sheet.assumptions.length - 14} הנחות דומות.</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
