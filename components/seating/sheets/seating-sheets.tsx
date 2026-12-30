"use client";
// The two sheets a hall works from, drawn (EVE-213, spec §4.5): the seating sheet (a map of the numbers,
// then table → names) and the entrance list (name → table). Ink on white in the studio's document
// direction; read by weight, size and rule, never by colour. The pages are lib/seating/pages.ts'.
import { useMemo, type CSSProperties, type ReactNode } from "react";
import { blockLabelRoom, FootprintShape, placementFootprint, placementLabelPoint, tableBlock, tableFootprint, tableLabelPoint } from "@/components/footprint-shape";
import { MIRROR_TRANSFORM } from "@/lib/design-document/mirror";
import type { DesignDocumentContent } from "@/lib/design-document/types";
import type { DocTheme } from "@/lib/documents/theme";
import type { EventPlan } from "@/lib/events/plan";
import { SPECIAL_MEALS } from "@/lib/hosting/types";
import { BLOCK, COLUMN_MM, ENTRANCE, entrancePages, PAGE, partyLines, rowLines, seatingPages, type BlockPart, type EntranceLine } from "@/lib/seating/pages";
import { MEAL_MARK, mealsLine, type EntranceList, type SeatingSheet } from "@/lib/seating/sheets";
import type { SeatingUnit } from "@/lib/seating/units";
import { footprintBounds } from "@/lib/studio/footprint";

export interface SheetFacts {
  theme: DocTheme;
  /** The event's name and day, on every page. */
  event: string;
  date: string;
}

const mm = (n: number) => `${n}mm`;
const DIGITS: CSSProperties = { fontFamily: "var(--font-mono)", fontVariantNumeric: "tabular-nums" };

function Page({ facts: { theme: t, event, date }, title, at, of, foot, children }: { facts: SheetFacts; title: string; at: number; of: number; foot?: ReactNode; children: ReactNode }) {
  return (
    <article
      dir="rtl"
      className="sheet seating-page flex shrink-0 flex-col overflow-hidden bg-white shadow-lifted"
      style={{ width: mm(PAGE.widthMm), height: mm(PAGE.heightMm), padding: mm(PAGE.marginMm), fontFamily: t.body, color: t.text }}
    >
      <header className="flex shrink-0 items-end justify-between gap-6" style={{ height: mm(PAGE.headMm - 5), marginBottom: mm(5), borderBottom: `1px solid ${t.rule}`, paddingBottom: mm(2) }}>
        <h2 className="min-w-0 truncate" style={{ fontFamily: t.head, fontWeight: t.wHead, fontSize: 28, lineHeight: 1.1 }}>
          {title}
        </h2>
        <p className="min-w-0 truncate text-end" style={{ fontSize: 13 }}>
          <bdi style={{ fontWeight: 700 }}>{event}</bdi>
          {date && <span style={{ color: t.soft }}> · {date}</span>}
        </p>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
      <footer className="flex shrink-0 items-end justify-between gap-6" style={{ height: mm(PAGE.footMm), fontSize: 11, color: t.soft }}>
        <span className="min-w-0">{foot}</span>
        <span className="shrink-0">
          עמוד {at} מתוך {of}
        </span>
      </footer>
    </article>
  );
}

function Columns({ count, gapMm, columns, children }: { count: number; gapMm: number; columns: readonly unknown[]; children: (at: number) => ReactNode }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, columnGap: mm(gapMm), height: mm(COLUMN_MM) }}>
      {columns.map((_, i) => (
        <div key={i} className="min-w-0">
          {children(i)}
        </div>
      ))}
    </div>
  );
}

function MealMark({ mark, t }: { mark: string; t: DocTheme }) {
  return (
    <span className="inline-flex shrink-0 items-center justify-center" style={{ width: 14, height: 14, border: `1px solid ${t.text}`, fontSize: 10, fontWeight: 700, lineHeight: 1 }}>
      {mark}
    </span>
  );
}

function Block({ block: b, t }: { block: BlockPart; t: DocTheme }) {
  const over = b.seats !== null && b.seated > b.seats;
  return (
    <section style={{ marginBottom: mm(BLOCK.gapMm) }}>
      <h3 className="flex items-end justify-between gap-2" style={{ height: mm(BLOCK.headMm), borderBottom: `1px solid ${t.rule}`, paddingBottom: mm(1) }}>
        <span className="min-w-0 truncate" style={/^[R\d]/.test(b.short) ? { ...DIGITS, fontSize: 26, fontWeight: 700, lineHeight: 1 } : { fontSize: 16, fontWeight: 700, lineHeight: 1.1 }}>
          {b.short || b.label}
          {b.part > 0 && <span style={{ fontFamily: t.body, fontSize: 11, fontWeight: 400 }}> (המשך)</span>}
        </span>
        <span dir="ltr" className="shrink-0" style={{ ...DIGITS, fontSize: 13, fontWeight: over ? 700 : 500, textDecoration: over ? "underline" : undefined }}>
          {b.seats === null ? b.seated : `${b.seated}/${b.seats}`}
        </span>
      </h3>
      {b.parties.map((p) => (
        <p key={p.id} className="flex items-center gap-1.5 overflow-hidden" style={{ height: mm(BLOCK.rowMm * partyLines(p)), fontSize: BLOCK.font, lineHeight: 1.3, borderBottom: `0.5px solid ${t.hair}` }}>
          <bdi className="min-w-0 [overflow-wrap:anywhere]">{p.name}</bdi>
          {p.count > 1 && <span className="shrink-0" style={{ fontWeight: 700 }}>×{p.count}</span>}
          {p.meal && (
            <span className="ms-auto flex">
              <MealMark mark={MEAL_MARK[p.meal]} t={t} />
            </span>
          )}
        </p>
      ))}
    </section>
  );
}

/** Where each number stands: the zones' outlines and the tables, nothing of the design (DECIDE 13). */
function NumbersMap({ doc, plan, units, t }: { doc: DesignDocumentContent; plan: EventPlan; units: readonly SeatingUnit[]; t: DocTheme }) {
  const shapes = useMemo(() => {
    const tables = new Map(doc.tables.map((x) => [x.id, x]));
    const placements = new Map(doc.placements.map((x) => [x.id, x]));
    return units.map((unit) => {
      const bench = unit.placementId ? placements.get(unit.placementId) : undefined;
      const parts = bench ? [{ ...bench, footprint: placementFootprint(bench) }] : unit.tableIds.flatMap((id) => (tables.has(id) ? [{ ...tables.get(id)!, footprint: tableFootprint(tables.get(id)!) }] : []));
      // Where the plan itself writes it: the middle of a ח of tables is the floor between them.
      const members = unit.tableIds.flatMap((id) => tables.get(id) ?? []);
      const block = members.length > 1 ? tableBlock(members) : null;
      const at = bench ? placementLabelPoint(bench) : block ? blockLabelRoom(block) : members[0] ? tableLabelPoint(members[0]) : null;
      // A table with no number has only the letter that tells it from the others; alone, nothing.
      const text = unit.unnumbered && !unit.reserve ? (unit.mark ?? "") : unit.short;
      const wide = Math.max(1, ...parts.map((p) => footprintBounds(p.footprint).w));
      return { unit, parts, at, text, fits: (wide * 0.9) / Math.max(1, text.length * 0.62) };
    });
  }, [doc, units]);
  const zones = plan.zones.filter((z) => !z.detached && z.boundary.length > 2);
  const points = [...zones.flatMap((z) => z.boundary), ...shapes.flatMap((s) => s.parts.flatMap((p) => [-1200, 1200].map((d) => ({ x: p.position.x + d, y: p.position.y + d }))))];
  if (points.length === 0) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x || 1, Math.max(...ys) - y || 1];
  // One printed millimetre, in the room's.
  const unitMm = Math.max(w / (PAGE.widthMm - PAGE.marginMm * 2), h / COLUMN_MM);
  return (
    <svg viewBox={`${x - unitMm} ${y - unitMm} ${w + unitMm * 2} ${h + unitMm * 2}`} style={{ width: "100%", height: mm(COLUMN_MM) }} role="img" aria-label="מפת מספרי השולחנות">
      {zones.map((z) => (
        <polygon key={z.zone.id} points={z.boundary.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke={t.text} strokeWidth={unitMm * 0.5} strokeLinejoin="round" />
      ))}
      {shapes.map(({ unit, parts, at, text, fits }) => (
        <g key={unit.id}>
          {parts.map((p) => (
            <g key={p.id} transform={`translate(${p.position.x} ${p.position.y})${p.rotation ? ` rotate(${p.rotation})` : ""}${p.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`}>
              <FootprintShape footprint={p.footprint} fill="#ffffff" stroke={t.text} strokeWidth={unitMm * 0.25} />
            </g>
          ))}
          {at && text && (
            <text x={at.x} y={at.y} textAnchor="middle" dominantBaseline="central" fill={t.text} style={{ ...DIGITS, fontSize: Math.max(unitMm * 2.4, Math.min(900, unitMm * 7, fits)), fontWeight: 700 }}>
              {text}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}

export function SeatingPages({ facts, sheet, map }: { facts: SheetFacts; sheet: SeatingSheet; map?: { doc: DesignDocumentContent; plan: EventPlan; units: readonly SeatingUnit[] } }) {
  const pages = useMemo(() => seatingPages(sheet), [sheet]);
  const t = facts.theme;
  const first = map && map.units.length > 0 ? 1 : 0;
  const total = pages.length + first;
  const used = SPECIAL_MEALS.filter((k) => sheet.meals[k]);
  return (
    <>
      {!!first && map && (
        <Page facts={facts} title="מפת השולחנות" at={1} of={total}>
          <NumbersMap {...map} t={t} />
        </Page>
      )}
      {pages.map((columns, i) => (
        <Page
          key={i}
          facts={facts}
          title="סידור הושבה"
          at={i + 1 + first}
          of={total}
          foot={
            i === pages.length - 1 && (
              <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span style={{ fontWeight: 700, color: t.text }}>סה״כ {sheet.people} אורחים</span>
                {used.map((k) => (
                  <span key={k} className="inline-flex items-center gap-1">
                    <MealMark mark={MEAL_MARK[k]} t={t} /> {mealsLine({ [k]: sheet.meals[k] })}
                  </span>
                ))}
              </span>
            )
          }
        >
          <Columns count={BLOCK.columns} gapMm={PAGE.gapMm} columns={columns}>
            {(c) => columns[c].map((b) => <Block key={`${b.id}-${b.part}`} block={b} t={t} />)}
          </Columns>
        </Page>
      ))}
    </>
  );
}

function Line({ line, t }: { line: EntranceLine; t: DocTheme }) {
  if (line.kind !== "row")
    return (
      <h3 className="flex items-end" style={{ height: mm(ENTRANCE.letterMm), borderBottom: `1px solid ${t.rule}`, fontSize: line.kind === "letter" ? 20 : 15, fontWeight: 700, lineHeight: 1.15 }}>
        {line.kind === "letter" ? line.letter : `ללא שולחן · ${line.people}`}
      </h3>
    );
  const { name, count, table } = line.row;
  return (
    <p className="flex items-end gap-1.5" style={{ height: mm(ENTRANCE.rowMm * rowLines(line.row)), fontSize: ENTRANCE.font, lineHeight: 1.2 }}>
      <bdi className="min-w-0 [overflow-wrap:anywhere]">{name}</bdi>
      {count > 1 && <span className="shrink-0" style={{ fontWeight: 700 }}>×{count}</span>}
      <span aria-hidden className="mb-1 min-w-4 flex-1" style={{ borderBottom: `1px dotted ${t.muted}` }} />
      {/* The dash is the print's own sign for "no table" (spec §4.5), not a sentence's. */}
      <span className="shrink-0" style={table && /^[R\d]/.test(table) ? { ...DIGITS, fontSize: ENTRANCE.tableFont, fontWeight: 700, lineHeight: 1 } : { fontSize: ENTRANCE.wordFont, fontWeight: 700 }}>
        {table ?? "\u2014"}
      </span>
    </p>
  );
}

export function EntrancePages({ facts, list }: { facts: SheetFacts; list: EntranceList }) {
  const pages = useMemo(() => entrancePages(list), [list]);
  return pages.map((columns, i) => (
    <Page key={i} facts={facts} title="רשימת כניסה" at={i + 1} of={pages.length} foot={i === pages.length - 1 && <span style={{ fontWeight: 700 }}>סה״כ {list.people} אורחים</span>}>
      <Columns count={ENTRANCE.columns} gapMm={ENTRANCE.gapMm} columns={columns}>
        {(c) => columns[c].map((l) => <Line key={l.kind === "row" ? l.id : l.kind === "letter" ? `l-${l.letter}` : "unseated"} line={l} t={facts.theme} />)}
      </Columns>
    </Page>
  ));
}

/** One A4 page per article, whatever else the screen around them says about its paper. */
export const PRINT_CSS = `@media print { @page seating { size: A4 portrait; margin: 0; } .sheet.seating-page { padding: ${PAGE.marginMm}mm !important; } .seating-page { page: seating; break-after: page; break-inside: avoid; box-shadow: none !important; } .seating-page:last-of-type { break-after: auto; } }`;
