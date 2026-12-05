// THE MANUFACTURING DRAWING SET — A3 landscape sheets in real millimetres (420 × 297), the way a workshop
// is handed a job: sheet 1 the views with their dimensions, sheet 2 the parts schedule with the stock list
// and what the sheet assumes, then the part cards (each part alone, every side and angle).
//
// Real boxes, like the quote's pages (app/(app)/outputs/quote-document.tsx): the screen shows them
// scaled, the PDF photographs them whole (quote-pdf.ts, `trueSize`). No price, cost or supplier is
// anywhere in a sheet (`check:costs` scans app/(app)/outputs; this folder reads lib/build-sheet only).
import type { ReactElement, ReactNode } from "react";
import { PART_KIND_LABEL, partSizeWords, type BuildPart, type BuildSheet } from "@/lib/build-sheet/derive";
import { INK, PartDrawing, scaleFor, Views } from "./drawings";

export const SHEET_W_MM = 420;
export const SHEET_H_MM = 297;
const MARGIN = 10;
const TITLE_H = 30;
/** Rows of the schedule on one sheet, and cards on a card sheet. */
const ROWS_PER_SHEET = 11;
const CARDS_PER_SHEET = 6;
const fmt = (n: number) => String(Math.round(n * 10) / 10);

export interface SheetContext {
  studio: string;
  /** Printed date, "05.12.2026". */
  date: string;
  /** A picture of the finished item (a JPEG data URL) for the views sheet — colour and pattern. */
  picture?: string;
}

type PageSpec =
  | { kind: "views" }
  | { kind: "schedule"; rows: BuildPart[]; first: boolean }
  | { kind: "cards"; parts: BuildPart[] };

/** The sheets this item needs, in order. */
function layout(sheet: BuildSheet): PageSpec[] {
  const made = sheet.parts.filter((p) => p.kind !== "outline");
  const pages: PageSpec[] = [{ kind: "views" }];
  const rows = sheet.parts;
  for (let i = 0; i < Math.max(1, rows.length); i += ROWS_PER_SHEET) pages.push({ kind: "schedule", rows: rows.slice(i, i + ROWS_PER_SHEET), first: i === 0 });
  for (let i = 0; i < made.length; i += CARDS_PER_SHEET) pages.push({ kind: "cards", parts: made.slice(i, i + CARDS_PER_SHEET) });
  return pages;
}

export function sheetCount(sheet: BuildSheet): number {
  return layout(sheet).length;
}

/** Every sheet of the set, as boxes `[data-build-page]` of true size. */
export function BuildSheetPages({ sheet, ctx }: { sheet: BuildSheet; ctx: SheetContext }): ReactElement {
  const pages = layout(sheet);
  return (
    <>
      {pages.map((p, i) => (
        <Page key={i} sheet={sheet} ctx={ctx} no={i + 1} of={pages.length} title={titleOf(p)}>
          {p.kind === "views" ? <ViewsSheet sheet={sheet} picture={ctx.picture} /> : p.kind === "schedule" ? <ScheduleSheet sheet={sheet} rows={p.rows} first={p.first} /> : <CardsSheet parts={p.parts} />}
        </Page>
      ))}
    </>
  );
}

const titleOf = (p: PageSpec) => (p.kind === "views" ? "שרטוט ייצור — מראות ומידות" : p.kind === "schedule" ? "פירוט חלקים וחומרי גלם" : "פרטי חלקים — צלעות וזוויות");

/** The frame, the sheet's body and the title block that every sheet carries. */
function Page({ sheet, ctx, no, of, title, children }: { sheet: BuildSheet; ctx: SheetContext; no: number; of: number; title: string; children: ReactNode }): ReactElement {
  return (
    <section
      data-build-page
      dir="rtl"
      style={{ width: `${SHEET_W_MM}mm`, height: `${SHEET_H_MM}mm`, background: "#fff", color: INK, position: "relative", overflow: "hidden", boxSizing: "border-box", fontFamily: "inherit" }}
    >
      {/* The drawing frame: a heavy line inset from the paper edge. */}
      <div style={{ position: "absolute", inset: `${MARGIN}mm`, border: `0.7mm solid ${INK}`, boxSizing: "border-box" }} />
      <div style={{ position: "absolute", insetInline: `${MARGIN}mm`, top: `${MARGIN}mm`, bottom: `${MARGIN + TITLE_H}mm` }}>{children}</div>
      <TitleBlock sheet={sheet} ctx={ctx} no={no} of={of} title={title} />
    </section>
  );
}

function TitleBlock({ sheet, ctx, no, of, title }: { sheet: BuildSheet; ctx: SheetContext; no: number; of: number; title: string }): ReactElement {
  const cell = (label: string, value: ReactNode, flex: number, strong = false) => (
    <div style={{ flex, borderInlineStart: `0.35mm solid ${INK}`, padding: "1.6mm 3mm", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 }}>
      <span style={{ fontSize: "2.6mm", color: "#555" }}>{label}</span>
      <span style={{ fontSize: strong ? "5mm" : "3.6mm", fontWeight: strong ? 700 : 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
  const scale = sheetScaleLabel(sheet);
  return (
    <div
      style={{
        position: "absolute",
        insetInline: `${MARGIN}mm`,
        bottom: `${MARGIN}mm`,
        height: `${TITLE_H}mm`,
        borderTop: `0.7mm solid ${INK}`,
        display: "flex",
        direction: "rtl",
        boxSizing: "border-box",
      }}
    >
      {cell("שם הפריט", sheet.name, 3.2, true)}
      {cell("שרטוט", title, 2.4)}
      {cell("מק״ט", <bdi>{sheet.code}</bdi>, 1.2)}
      {cell("קנה מידה", <bdi>{scale}</bdi>, 0.9)}
      {cell("מידות ב", "מ״מ", 0.7)}
      {cell("סבילות כללית", sheet.tolerance, 2)}
      {cell("תאריך", <bdi>{ctx.date}</bdi>, 1.1)}
      {cell("גרסה", <bdi>{sheet.revision}</bdi>, 0.6)}
      {cell("גיליון", <bdi>{`${no} / ${of}`}</bdi>, 0.8)}
      <div style={{ flex: 1.8, borderInlineStart: `0.35mm solid ${INK}`, padding: "1.6mm 3mm", display: "flex", flexDirection: "column", justifyContent: "space-between", minWidth: 0 }}>
        <span style={{ fontSize: "2.6mm", color: "#555" }}>הופק עבור</span>
        <span style={{ fontSize: "3.6mm", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ctx.studio || "—"}</span>
        <span style={{ fontSize: "2.4mm", color: "#555" }}>הופק ב-Eve.</span>
      </div>
    </div>
  );
}

/** The views' area inside the body, paper mm — what both the sheet and its scale are worked from. */
const BODY_W = SHEET_W_MM - 2 * MARGIN;
const BODY_H = SHEET_H_MM - 2 * MARGIN - TITLE_H;

function viewsScale(sheet: BuildSheet): number {
  const { widthMm: W, depthMm: D, heightMm: H } = sheet.overall;
  // The views, the gap between them and the room their dimensions take, against the notes column.
  const availW = BODY_W - 110 - 24 - 14 - 30;
  const availH = BODY_H - 8 - 30 - 8 - 16;
  return scaleFor(W + D, H + D, availW, availH);
}

const sheetScaleLabel = (sheet: BuildSheet) => `1:${viewsScale(sheet)}`;

function ViewsSheet({ sheet, picture }: { sheet: BuildSheet; picture?: string }): ReactElement {
  const scale = viewsScale(sheet);
  const notesW = 110;
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <svg
        viewBox={`0 0 ${BODY_W - notesW} ${BODY_H}`}
        width={`${BODY_W - notesW}mm`}
        height={`${BODY_H}mm`}
        style={{ position: "absolute", left: 0, top: 0, direction: "ltr" }}
        fontFamily="inherit"
      >
        <Views sheet={sheet} area={{ x: 4, y: 4, w: BODY_W - notesW - 8, h: BODY_H - 8 }} scale={scale} />
      </svg>
      <aside style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: `${notesW}mm`, borderLeft: `0.35mm solid ${INK}`, padding: "5mm 5mm", boxSizing: "border-box", fontSize: "3.3mm", lineHeight: 1.45, overflow: "hidden" }}>
        <h3 style={{ fontSize: "4mm", fontWeight: 700, margin: 0 }}>מידות כלליות</h3>
        <p style={{ margin: "1.5mm 0 4mm" }}>
          <bdi>{fmt(sheet.overall.widthMm)} × {fmt(sheet.overall.depthMm)} × {fmt(sheet.overall.heightMm)}</bdi> מ״מ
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
            <img src={picture} alt="הדמיית הפריט" style={{ display: "block", width: "100%", height: "58mm", objectFit: "cover", border: `0.25mm solid ${INK}` }} />
            <figcaption style={{ fontSize: "2.6mm", color: "#555", marginTop: "0.8mm" }}>הדמיה להמחשת צבע ודוגמה בלבד — המידות והחומרים לפי השרטוט והטבלה.</figcaption>
          </figure>
        )}
        <h3 style={{ fontSize: "4mm", fontWeight: 700, margin: 0 }}>חלקים</h3>
        <ol style={{ listStyle: "none", margin: "1.5mm 0 4mm", padding: 0 }}>
          {sheet.parts.map((p) => (
            <li key={p.id} style={{ display: "flex", gap: "2mm", alignItems: "baseline", padding: "0.4mm 0" }}>
              <span style={{ width: "5mm", fontWeight: 700 }}>{p.no}</span>
              <span style={{ flex: 1 }}>{p.shape}{p.qty > 1 ? ` ×${p.qty}` : ""}</span>
              <span style={{ color: "#555" }}>{p.materialWord}</span>
            </li>
          ))}
        </ol>
        {sheet.notes && (
          <>
            <h3 style={{ fontSize: "4mm", fontWeight: 700, margin: 0 }}>הערות</h3>
            <p style={{ margin: "1.5mm 0 4mm", whiteSpace: "pre-wrap" }}>{sheet.notes}</p>
          </>
        )}
        <h3 style={{ fontSize: "4mm", fontWeight: 700, margin: 0 }}>הנחות יסוד</h3>
        <ul style={{ margin: "1.5mm 0 0", paddingInlineStart: "4mm", fontSize: "3mm", color: "#333" }}>
          <li>כל המידות במ״מ; הכמויות ליחידה אחת של הפריט.</li>
          <li>המידות הן מידות גמורות, אלא אם צוין אחרת.</li>
          <li>מס׳ בעיגול מפנה לטבלת החלקים (גיליון 2).</li>
          {sheet.assumptions.length > 0 && <li>{sheet.assumptions.length} הנחות על חומרי גלם — ראו גיליון 2.</li>}
        </ul>
      </aside>
    </div>
  );
}

const TH: React.CSSProperties = { textAlign: "start", fontWeight: 700, fontSize: "3mm", padding: "1.4mm 2mm", borderBottom: `0.5mm solid ${INK}`, background: "#f1f1f1", whiteSpace: "nowrap" };
const TD: React.CSSProperties = { fontSize: "3.1mm", padding: "1.4mm 2mm", borderBottom: "0.2mm solid #999", verticalAlign: "top" };

function ScheduleSheet({ sheet, rows, first }: { sheet: BuildSheet; rows: BuildPart[]; first: boolean }): ReactElement {
  return (
    <div style={{ position: "absolute", inset: 0, padding: "5mm 6mm", boxSizing: "border-box", overflow: "hidden" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
        <colgroup>
          <col style={{ width: "8mm" }} />
          <col style={{ width: "30mm" }} />
          <col style={{ width: "42mm" }} />
          <col style={{ width: "20mm" }} />
          <col style={{ width: "13mm" }} />
          <col style={{ width: "22mm" }} />
          <col style={{ width: "50mm" }} />
          <col style={{ width: "24mm" }} />
          <col style={{ width: "46mm" }} />
          <col />
        </colgroup>
        <thead>
          <tr>
            <th style={TH}>מס׳</th>
            <th style={TH}>חלק</th>
            <th style={TH}>מידות (מ״מ)</th>
            <th style={TH}>רום מהרצפה</th>
            <th style={TH}>כמות</th>
            <th style={TH}>חומר</th>
            <th style={TH}>חומר גלם</th>
            <th style={TH}>מלאכה</th>
            <th style={TH}>גימור</th>
            <th style={TH}>חיבור · הערות</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td style={{ ...TD, fontWeight: 700 }}>{p.no}</td>
              <td style={TD}>
                {p.shape}
                <div style={{ fontSize: "2.5mm", color: "#555" }}>{PART_KIND_LABEL[p.kind]}</div>
              </td>
              <td style={TD}>
                <bdi>{partSizeWords(p)}</bdi>
                {p.bandMm ? <div style={{ fontSize: "2.5mm", color: "#555" }}>חלול, רוחב רצועה <bdi>{fmt(p.bandMm)}</bdi></div> : null}
                {p.turnDeg ? <div style={{ fontSize: "2.5mm", color: "#555" }}>מסובב <bdi>{fmt(p.turnDeg)}°</bdi></div> : null}
              </td>
              <td style={TD}><bdi>{fmt(p.zMm)}</bdi></td>
              <td style={TD}><bdi>{p.qty}</bdi></td>
              <td style={TD}>{p.materialWord}</td>
              <td style={TD}>
                {p.kind === "outline" ? "—" : p.stock}
                {p.stockIsDefault && p.kind !== "outline" && <div style={{ fontSize: "2.5mm", color: "#555" }}>ברירת מחדל — לאישור</div>}
              </td>
              <td style={TD}>{p.kind === "outline" ? "—" : p.tradeWord}</td>
              <td style={TD}>
                {p.colour && <span style={{ display: "inline-block", width: "3mm", height: "3mm", marginInlineEnd: "1.5mm", verticalAlign: "-0.5mm", border: `0.2mm solid ${INK}`, background: p.colour }} />}
                {p.finish || (p.colour ? <bdi>{p.colour}</bdi> : "—")}
              </td>
              <td style={TD}>
                {[p.joint, p.how, p.note].filter(Boolean).map((t, i) => (
                  <div key={i} style={i ? { fontSize: "2.7mm", color: "#444" } : undefined}>{t}</div>
                ))}
                {!p.joint && !p.note && !p.how && "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {first && (
        <div style={{ display: "flex", gap: "8mm", marginTop: "6mm", alignItems: "flex-start" }}>
          <div style={{ flex: 1.1 }}>
            <h3 style={{ fontSize: "3.8mm", fontWeight: 700, margin: "0 0 1.5mm" }}>רשימת חומרי גלם</h3>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr><th style={TH}>חומר גלם</th><th style={TH}>מלאכה</th><th style={TH}>חלקים</th><th style={TH}>שטח לוחות</th></tr>
              </thead>
              <tbody>
                {sheet.stock.map((s) => (
                  <tr key={s.stock}>
                    <td style={TD}>{s.stock}</td>
                    <td style={TD}>{s.tradeWord}</td>
                    <td style={TD}><bdi>{s.qty}</bdi></td>
                    <td style={TD}>{s.areaM2 ? <bdi>{s.areaM2} מ״ר</bdi> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ fontSize: "2.8mm", color: "#444", margin: "1.5mm 0 0" }}>השטח הוא שטח החיתוך נטו, ללא פחת וללא מרווחי חיתוך — להוסיף לפי הסדנה.</p>
          </div>
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: "3.8mm", fontWeight: 700, margin: "0 0 1.5mm" }}>הנחות והערות להבהרה</h3>
            {sheet.assumptions.length === 0 ? (
              <p style={{ fontSize: "3mm", margin: 0 }}>כל חומרי הגלם הוגדרו במפורש.</p>
            ) : (
              <ul style={{ margin: 0, paddingInlineStart: "4.5mm", fontSize: "3mm", lineHeight: 1.45 }}>
                {sheet.assumptions.slice(0, 9).map((a, i) => <li key={i}>{a}</li>)}
                {sheet.assumptions.length > 9 && <li>ועוד {sheet.assumptions.length - 9} הנחות דומות.</li>}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CardsSheet({ parts }: { parts: BuildPart[] }): ReactElement {
  const cardW = (BODY_W - 12 - 2 * 6) / 3;
  const cardH = (BODY_H - 10 - 6) / 2;
  return (
    <div style={{ position: "absolute", inset: 0, padding: "5mm 6mm", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gridTemplateRows: "repeat(2, 1fr)", gap: "6mm", boxSizing: "border-box" }}>
      {parts.map((p) => (
        <PartCard key={p.id} part={p} w={cardW} h={cardH} />
      ))}
    </div>
  );
}

function PartCard({ part, w, h }: { part: BuildPart; w: number; h: number }): ReactElement {
  const drawingH = h - 36;
  const rows: [string, ReactNode][] = [
    ["מידות", <bdi key="m">{partSizeWords(part)}</bdi>],
    ["רום מהרצפה", <bdi key="z">{fmt(part.zMm)}</bdi>],
    ["חומר גלם", part.stock + (part.stockIsDefault ? " (ברירת מחדל)" : "")],
    ["גימור", part.finish || "—"],
  ];
  if (part.joint) rows.push(["חיבור", part.joint]);
  if (part.note) rows.push(["הערה", part.note]);
  return (
    <div style={{ border: `0.35mm solid ${INK}`, display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "3mm", padding: "1.5mm 3mm", borderBottom: `0.35mm solid ${INK}`, background: "#f1f1f1" }}>
        <span style={{ width: "6.5mm", height: "6.5mm", borderRadius: "50%", border: `0.5mm solid ${INK}`, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: "3.6mm", background: "#fff" }}>{part.no}</span>
        <b style={{ fontSize: "3.8mm" }}>{part.shape}</b>
        <span style={{ fontSize: "3mm", color: "#444" }}>{PART_KIND_LABEL[part.kind]}</span>
        <span style={{ marginInlineStart: "auto", fontSize: "3.8mm", fontWeight: 700 }}><bdi>×{part.qty}</bdi></span>
      </div>
      <svg viewBox={`0 0 ${w} ${drawingH}`} width={`${w}mm`} height={`${drawingH}mm`} style={{ direction: "ltr", flexShrink: 0 }}>
        <PartDrawing part={part} w={w} h={drawingH} />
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

