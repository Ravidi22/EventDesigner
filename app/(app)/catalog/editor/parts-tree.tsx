"use client";
// THE PARTS TREE (Plan 2, board B1) — the editor's start column: the item, the parts its picture
// builds, its shapes; one compact line each (DECIDE 31), the swatch each is built in, "כמו <part>"
// on a part that inherits, "ללא" on one this design does not build, the accent dot on one that
// differs in the shade looked at. A row is a plain button (no tree roles — a tree would owe arrow-key navigation): a part selects the part, a shape the shape;
// the root and "צורות" fold what is under them. Rows come from lib/catalog/editor-tree.ts.
import { ChevronDown, ChevronLeft } from "lucide-react";
import type { EditorSelection, TreeRow } from "@/lib/catalog/editor-tree";
import { FinishSwatch } from "./finish-swatch";
import { FORM_NAME, FormGlyph } from "./form-glyph";

const INDENT = ["ps-2.5", "ps-[30px]", "ps-[50px]"] as const;

const isSelected = (row: TreeRow, sel: EditorSelection) =>
  sel.kind === "shapes" ? row.kind === "shape" && !!row.shapeId && sel.ids.includes(row.shapeId) : (row.kind === "root" || row.kind === "part" || row.kind === "slot") && row.key === sel.key;

export function PartsTree({
  rows,
  selection,
  open,
  onToggle,
  onSelect,
}: {
  rows: readonly TreeRow[];
  selection: EditorSelection;
  /** The collapsible rows that are open. */
  open: ReadonlySet<string>;
  onToggle: (id: string) => void;
  /** A row pressed; `additive` = with Shift / Ctrl, for a shape row. */
  onSelect: (row: TreeRow, additive: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-px" role="group" aria-label="חלקי הפריט">
      {rows.map((row) => {
        const selected = isSelected(row, selection);
        const isOpen = open.has(row.id);
        const size = row.depth === 2 ? 12 : 14;
        const Chevron = isOpen ? ChevronDown : ChevronLeft;
        return (
          <button
            key={row.id}
            type="button"
            aria-expanded={row.collapsible ? isOpen : undefined}
            aria-current={selected ? "true" : undefined}
            title={row.form ? `${row.label} · ${FORM_NAME[row.form]}` : undefined}
            onClick={(e) => (row.kind === "shapes" ? onToggle(row.id) : onSelect(row, e.shiftKey || e.ctrlKey || e.metaKey))}
            className={`flex w-full min-w-0 items-center gap-2.5 rounded-md py-[9px] pe-2.5 text-start text-sm transition-colors ${INDENT[row.depth]} ${
              selected ? "bg-accent-tint font-bold text-accent" : `font-semibold hover:bg-inset ${row.absent ? "text-quiet" : "text-ink-soft"}`
            }`}
          >
            {row.collapsible && (
              // The fold: its own target inside the row — on the root a press on the row selects the item.
              <span
                aria-hidden
                className="-ms-1.5 -me-1 inline-flex shrink-0 text-muted"
                onClick={(e) => {
                  if (row.kind === "shapes") return;
                  e.stopPropagation();
                  onToggle(row.id);
                }}
              >
                <Chevron className="h-3.5 w-3.5 rtl:-scale-x-100" strokeWidth={2} />
              </span>
            )}
            {row.kind !== "shapes" &&
              (row.absent ? (
                <span aria-hidden className="inline-block shrink-0 rounded-full border border-dashed border-quiet" style={{ width: size, height: size }} />
              ) : (
                <span className={row.inheritsFrom ? "inline-flex opacity-55" : "inline-flex"}>
                  <FinishSwatch look={row.look} size={size} shape={row.kind === "shape" ? "square" : "circle"} />
                </span>
              ))}
            <span className="min-w-0 flex-1 truncate">{row.label}</span>
            {row.badge && <span className="shrink-0 rounded-pill bg-accent-wash px-2 py-px text-[11px] font-semibold text-accent-hover">{row.badge}</span>}
            {row.formWords ? (
              // The shape it was given takes the place of "כמו …" (which the swatch still says, at 55%).
              <span className="nums max-w-[96px] shrink-0 truncate text-xs font-normal text-quiet">{row.formWords}</span>
            ) : row.differs ? null : row.inheritsFrom && !row.absent ? (
              <span className="shrink-0 text-xs font-normal text-quiet">{`כמו ${row.inheritsFromDefinite ?? row.inheritsFrom}`}</span>
            ) : (
              row.note && <span className="nums shrink-0 text-xs font-normal text-quiet">{row.note}</span>
            )}
            {row.differs && <span title="שונה בגוון הזה" aria-label="שונה בגוון הזה" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />}
            {row.form && <FormGlyph form={row.form} className={`shrink-0 ${selected ? "text-accent" : "text-quiet"} ${row.absent ? "opacity-50" : ""}`} />}
          </button>
        );
      })}
    </div>
  );
}

/** The part panel's header: the selection's path, and what inherits from it (`breadcrumb`). */
export function PartHeader({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="min-w-0 px-4 pb-2 pt-3">
      <div className="truncate text-[13px] font-bold text-ink">{title}</div>
      {sub && <div className="truncate text-xs text-muted">{sub}</div>}
    </div>
  );
}
