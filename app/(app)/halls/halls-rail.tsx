"use client";

import { memo, useCallback, useMemo, useState, type ReactNode } from "react";
import { MousePointerClick, PenLine, Plus, SlidersHorizontal, SquareDashed } from "lucide-react";
import { ToolTile } from "@/components/tool-tile";
import { SheetPanel, type SheetTab } from "@/components/panel-sheet";
import { UnderlineTabs, tabPanelProps } from "@/components/underline-tabs";
import { SearchInput } from "@/components/search-input";
import { Skeleton, SkeletonText } from "@/components/skeleton";
import { VirtualSectionList } from "@/components/virtual-section-list";
import { CATEGORY_BY_ID, CATEGORY_GROUPS } from "@/lib/catalog/categories";
import { ProductImage } from "../catalog/product-image";
import { ADD_TOOL_ICON, addToolIconKey } from "@/components/venue-inspector";
import { SURFACE_BASE } from "@/components/surface-fill";
import { formatDimensions } from "@/lib/catalog/format";
import { chunkRows } from "@/lib/ui/grid-columns";
import { DRAW_SURFACE_ID, catalogTools, railSections, type AddTool } from "@/lib/venues/add-tools";
import type { VenueStructure } from "@/lib/venues/structure";
import { ToolGlyph, hasToolGlyph } from "./tool-glyph";

// The venue's START RAIL (2026-11-09, the user's "Studio + Halls" board): what can be drawn and
// what can be put on the plan, always in view — it replaces the toolbar's שרטוט button and the
// add-element flyout, which hid forty tools behind one. Drawing first (walls, then a new zone), then
// one grid per ADD_TOOL_SECTIONS section; click to arm and click the plan to place, or drag a tile
// onto the plan, as the flyout did.
//
// Two TABS (2026-11-19, the user: "add all the things from my catalog, but make it separate"):
// בנייה is what the venue is BUILT of — walls, zones, its pool, its bars and stages — as tiles;
// מהקטלוג is everything else the studio's catalog holds that has a place of its own (lib/venues/
// item.ts venueItemOffered), as the studio's catalog rail lists it — search, departments, a row per
// item with its picture — so the two never read as one list. A row from it lands as the venue's own
// copy of the item (kind "item"), drawn as itself and never priced or counted.

/** What a tile says on hover, and whether it can be used yet — an opening needs a wall to sit in. */
export function toolTileState(tool: AddTool, structure: VenueStructure): { title: string; disabled: boolean } {
  const needsWall = tool.id === "entrance" || tool.id === "window" || tool.id === "curtain";
  const disabled = needsWall && !structure.walls.some((w) => w.kind === "wall");
  const title = tool.surface
    ? `${tool.label} - לחיצה בשטח סגור ממלאת אותו מקיר לקיר; בשטח פתוח מניחה משטח לשינוי גודל`
    : tool.pool
      ? tool.pool === "free"
        ? "בריכה בציור חופשי - לחיצה לכל פינה, Backspace מוחק נקודה, Enter או לחיצה כפולה לסגירה; הקווים מתעקמים ומתעגלים אחר כך"
        : `בריכה · ${tool.label} - הקווים מתעקמים והפינות מתעגלות ב״עריכת הקווים״`
      : tool.kind === "seating"
        ? `${tool.label} - חמש שורות של חמישה${tool.chair ? ` · ${tool.chair.name}` : ""}; השורות, הרווחים ומעבר באמצע בסרגל`
        : tool.product
          ? `${tool.label} · ${formatDimensions(tool.product.dimensions)}`
          : tool.label;
  return { title: disabled ? `${tool.label} - קודם משרטטים קיר` : title, disabled };
}


/** /halls' sheets on a phone. A viewer has nothing to add. */
export const hallsSheets = (adds: boolean, selected: boolean): SheetTab[] => [
  ...(adds ? [{ id: "rail" as const, label: "הוספה", icon: Plus }] : []),
  { id: "panel", label: selected ? "פרטי הבחירה" : "המקום", icon: SlidersHorizontal },
];

// The rail's frame, its tabs' row and the build tab's body — shared with HallsRailPending so the
// pending rail is this one's geometry (spec 2026-11-29 §3.2).
const RAIL_FRAME = "flex w-[232px] shrink-0 flex-col border-e border-border bg-surface";
const RAIL_HEAD = "shrink-0 px-2.5 pt-1";
const BUILD_BODY = "scroll-slim flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-2.5";

const noop = () => {};

/** The rail before the plan has been read (halls/loading.tsx, and the screen until its first plan):
 *  the two tabs real, the catalog's count an inline text bar, and the build tab's tools as tiles of
 *  bars — whether this person may draw here at all is not known yet (DECIDE 14: a viewer's rail goes
 *  when the answer comes). */
export function HallsRailPending() {
  return (
    <SheetPanel id="rail" title="הוספה למתחם" className={RAIL_FRAME}>
      <div className={RAIL_HEAD}>
        <UnderlineTabs
          label="מה מוסיפים"
          idBase="halls-rail"
          value="build"
          onChange={noop}
          options={[
            { id: "build", label: "בנייה" },
            { id: "catalog", label: "מהקטלוג", count: "pending" },
          ]}
        />
      </div>
      <div className={BUILD_BODY} {...tabPanelProps("halls-rail", "build")}>
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-10 w-full rounded-md" />
          <Skeleton className="h-10 w-full rounded-md" />
        </div>
        {[6, 6, 3].map((n, g) => (
          <div key={g} className="flex flex-col gap-1.5">
            <span className="ps-0.5 text-xs">
              <SkeletonText width="4rem" />
            </span>
            <div className="grid grid-cols-3 gap-1">
              {Array.from({ length: n }, (_, i) => (
                <Skeleton key={i} className="h-[58px] rounded-sm" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </SheetPanel>
  );
}

export function HallsRail({
  tools,
  catalogReady,
  structure,
  armedId,
  drawingWalls,
  drawingSurface,
  onDrawWalls,
  onNewZone,
  onPick,
}: {
  tools: AddTool[];
  /** The studio's catalog has answered. Until then the catalog tab's count is a bar and its rows are
   *  skeletons, never "nothing in the catalog" (spec 2026-11-29 §5). */
  catalogReady: boolean;
  structure: VenueStructure;
  armedId: string | null;
  drawingWalls: boolean;
  /** A surface is being traced from "ציור חופשי" — its tile reads pressed. */
  drawingSurface?: boolean;
  onDrawWalls: () => void;
  onNewZone: () => void;
  /** A tile pressed: the tool's id, or DRAW_SURFACE_ID — the flyout's own contract. */
  onPick: (id: string) => void;
}) {
  const [tab, setTab] = useState<"build" | "catalog">("build");
  const fromCatalog = useMemo(() => catalogTools(tools), [tools]);
  return (
    <SheetPanel id="rail" title="הוספה למתחם" className={RAIL_FRAME}>
      <div className={RAIL_HEAD}>
        <UnderlineTabs
          label="מה מוסיפים"
          idBase="halls-rail"
          value={tab}
          onChange={setTab}
          options={[
            { id: "build", label: "בנייה" },
            { id: "catalog", label: "מהקטלוג", count: catalogReady ? fromCatalog.length || undefined : "pending" },
          ]}
        />
      </div>
      {tab === "catalog" ? (
        <CatalogTab tools={fromCatalog} ready={catalogReady} armedId={armedId} onPick={onPick} />
      ) : (
        <BuildTab
          tools={tools}
          structure={structure}
          armedId={armedId}
          drawingWalls={drawingWalls}
          drawingSurface={!!drawingSurface}
          onDrawWalls={onDrawWalls}
          onNewZone={onNewZone}
          onPick={onPick}
        />
      )}
    </SheetPanel>
  );
}

/** One cell of the build tab's grid: a tool, or the ground section's "ציור חופשי". */
type BuildCell = AddTool | typeof DRAW_SURFACE_ID;
const BUILD_COLUMNS = 3;
/** A line of tiles before it is measured: the 58px tile (a two-line name grows it — the list measures). */
const BUILD_LINE_PX = 58;

/** The build tab (2026-12-10, the user: "the lists are getting slow to scroll… focus on the venue
 *  first"): its sections take their bars and stages from the catalog, so a seeded catalog put
 *  hundreds of tiles — each an SVG of its shape — on the page at once. Now it is a VirtualSectionList
 *  like the catalog tab, a list row being a LINE of three tiles (measured: a two-line name makes a
 *  taller line), and the two drawing buttons the list's `before`. Same look as ToolGrid: the heading
 *  6px over its grid, 4px between lines, 12px between sections. */
function BuildTab({
  tools,
  structure,
  armedId,
  drawingWalls,
  drawingSurface,
  onDrawWalls,
  onNewZone,
  onPick,
}: {
  tools: AddTool[];
  structure: VenueStructure;
  armedId: string | null;
  drawingWalls: boolean;
  drawingSurface: boolean;
  onDrawWalls: () => void;
  onNewZone: () => void;
  onPick: (id: string) => void;
}) {
  const sections = useMemo(
    () =>
      railSections(tools).map((r) => {
        const cells: BuildCell[] = r.section === "ground" ? [DRAW_SURFACE_ID, ...r.tools] : r.tools;
        return { id: r.section as string, label: r.label, items: chunkRows(cells, BUILD_COLUMNS) };
      }),
    [tools],
  );
  const renderRow = useCallback(
    (line: BuildCell[]) => <BuildLine line={line} structure={structure} armedId={armedId} drawingSurface={drawingSurface} onPick={onPick} />,
    [structure, armedId, drawingSurface, onPick],
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col" {...tabPanelProps("halls-rail", "build")}>
      <VirtualSectionList
        className="scroll-slim min-h-0 flex-1 p-2.5"
        sections={sections}
        estimateRowPx={BUILD_LINE_PX}
        estimateHeadingPx={22}
        rowGapPx={4}
        sectionGapPx={12}
        renderHeading={renderBuildHeading}
        renderRow={renderRow}
        before={
          <div className="flex flex-col gap-1.5 pb-3">
            <button
              type="button"
              data-guide="draw-walls"
              onClick={onDrawWalls}
              aria-pressed={drawingWalls}
              title="שרטוט קירות - לחיצה לכל פינה, Backspace מוחק פינה, לחיצה כפולה לסיום · W"
              className={
                "flex h-10 w-full items-center gap-2 rounded-md border px-3 text-[13px] font-semibold transition-colors " +
                (drawingWalls ? "border-accent bg-accent-tint text-accent-hover" : "border-border bg-surface text-ink hover:border-accent-line hover:bg-inset")
              }
            >
              <PenLine className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
              שרטוט קירות
              <kbd className="ms-auto font-mono text-[11px] font-normal text-muted">W</kbd>
            </button>
            <button
              type="button"
              onClick={onNewZone}
              title="אזור חדש - הקפת שטח בנקודות, Backspace מוחק נקודה, Enter או לחיצה כפולה לסגירה"
              className="flex h-10 w-full items-center gap-2 rounded-lg card px-3 text-[13px] font-semibold text-ink transition-colors hover:border-accent-line hover:bg-inset"
            >
              <SquareDashed className="h-4 w-4 shrink-0 text-accent" strokeWidth={1.75} aria-hidden />
              אזור חדש
            </button>
          </div>
        }
      />
    </div>
  );
}

function renderBuildHeading(h: { label: ReactNode }) {
  return <span className="block pb-1.5 ps-0.5 text-xs font-semibold text-muted">{h.label}</span>;
}

// MEMO: the build tab's virtual list re-renders as it scrolls, and a tile may draw an SVG of its shape.
const BuildLine = memo(function BuildLine({
  line,
  structure,
  armedId,
  drawingSurface,
  onPick,
}: {
  line: BuildCell[];
  structure: VenueStructure;
  armedId: string | null;
  drawingSurface: boolean;
  onPick: (id: string) => void;
}) {
  // ToolGrid's grid, one line of it: a line stretches to its tallest tile, as the grid's rows did.
  return (
    <div className="grid grid-cols-3 gap-1">
      {line.map((cell) => {
        if (cell === DRAW_SURFACE_ID) {
          return (
            <ToolTile
              key={cell}
              icon={PenLine}
              label="ציור חופשי"
              title="ציור משטח בכל צורה - לחיצה לכל פינה, Backspace מוחק נקודה, Enter או לחיצה כפולה לסגירה, ואז בחירת החומר"
              armed={drawingSurface}
              onClick={() => onPick(DRAW_SURFACE_ID)}
            />
          );
        }
        const tool = cell;
        const { title, disabled } = toolTileState(tool, structure);
        return (
          <ToolTile
            key={tool.id}
            glyph={hasToolGlyph(tool) ? <ToolGlyph tool={tool} /> : undefined}
            icon={ADD_TOOL_ICON[addToolIconKey(tool)]}
            swatch={tool.surface ? SURFACE_BASE[tool.surface] : undefined}
            label={tool.label}
            title={title}
            armed={armedId === tool.id}
            disabled={disabled}
            onClick={() => onPick(tool.id)}
            dragId={tool.id}
          />
        );
      })}
    </div>
  );
});

/** The catalog tab: a search, then the rows by department, each a picture, a name and a size. A
 *  click arms the row (then a click on the plan places it), a drag lays it — the build tab's own
 *  contract, so the canvas does not care which tab a tool came from. Only the headings and rows on
 *  screen are drawn (spec 2026-11-29 §5); before the catalog answers, the rows are skeletons. */
function CatalogTab({ tools, ready, armedId, onPick }: { tools: AddTool[]; ready: boolean; armedId: string | null; onPick: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const q = query.trim();
  const sections = useMemo(() => {
    const shown = q ? tools.filter((t) => t.label.includes(q)) : tools;
    return CATEGORY_GROUPS.map((g) => {
      const items = shown.filter((t) => t.product && CATEGORY_BY_ID[t.product.category]?.group === g.id);
      return { id: g.id as string, label: g.label, count: items.length, items };
    }).filter((g) => g.items.length > 0);
  }, [tools, q]);
  return (
    <div className="flex min-h-0 flex-1 flex-col" {...tabPanelProps("halls-rail", "catalog")}>
      <div className="flex shrink-0 flex-col gap-1.5 p-2.5 pb-1.5">
        <SearchInput value={query} onChange={setQuery} placeholder="חיפוש בקטלוג" aria-label="חיפוש בקטלוג" />
        <p className="ps-0.5 text-[11px] leading-snug text-muted">נשמר כחלק מהמקום, כפי שהוא מצויר בקטלוג - בלי מחיר, ולא נספר בהצעות.</p>
      </div>
      {!ready ? (
        <div className="scroll-slim flex min-h-0 flex-1 flex-col gap-0.5 overflow-hidden px-2.5 pb-2.5" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => (
            <CatalogRowSkeleton key={i} />
          ))}
          <span className="sr-only">טוען את הקטלוג…</span>
        </div>
      ) : (
        <VirtualSectionList
          className="scroll-slim min-h-0 flex-1 px-2.5 pb-2.5"
          sections={sections}
          estimateRowPx={CATALOG_ROW_PX}
          estimateHeadingPx={18}
          rowGapPx={2}
          sectionGapPx={12}
          renderHeading={(h) => (
            <span className="flex items-baseline gap-1.5 pb-0.5 ps-0.5 text-xs font-semibold text-muted">
              {h.label}
              <span className="nums text-[11px] font-normal text-quiet">{h.count}</span>
            </span>
          )}
          renderRow={(tool) => <CatalogRow tool={tool} armed={armedId === tool.id} onPick={onPick} />}
          after={
            tools.length === 0 ? (
              <p className="px-1 py-6 text-center text-xs leading-relaxed text-muted">אין בקטלוג פריטים שעומדים בעצמם - נברשות, ספות, עצים ועוד מוסיפים ב״קטלוג מוצרים״.</p>
            ) : sections.length === 0 ? (
              <p className="px-1 py-6 text-center text-xs text-muted">לא נמצאו פריטים</p>
            ) : null
          }
        />
      )}
    </div>
  );
}

/** A catalog row's frame — shared with CatalogRowSkeleton so the two cannot drift (spec §3.2). */
const CATALOG_ROW_FRAME = "flex w-full items-center gap-2 rounded-md border p-1";
/** A row's height: the 36px picture, its padding and border. */
const CATALOG_ROW_PX = 46;

/** A row before the catalog has answered: the picture's box, the name and the size line. */
function CatalogRowSkeleton() {
  return (
    <div className={`${CATALOG_ROW_FRAME} border-transparent`} aria-hidden data-halls-row-skeleton>
      <Skeleton className="h-9 w-9 shrink-0 rounded-sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px]">
          <SkeletonText width="70%" />
        </span>
        <span className="block text-[11px]">
          <SkeletonText width="40%" />
        </span>
      </span>
    </div>
  );
}

// MEMO: the tab's virtual list re-renders as it scrolls, and a row draws the item's picture.
const CatalogRow = memo(function CatalogRow({ tool, armed, onPick }: { tool: AddTool; armed: boolean; onPick: (id: string) => void }) {
  const product = tool.product!;
  return (
    <div data-halls-row>
      <button
        type="button"
        draggable
        aria-pressed={armed}
        title={armed ? "לחיצה על התוכנית מניחה אותו · Esc מפסיק" : `${tool.label} - לחיצה ואז לחיצה על התוכנית, או גרירה`}
        onClick={() => onPick(tool.id)}
        onDragStart={(e) => {
          e.dataTransfer.setData("text/plain", tool.id);
          e.dataTransfer.effectAllowed = "copy";
        }}
        className={
          `${CATALOG_ROW_FRAME} cursor-grab text-start transition-colors active:cursor-grabbing ` +
          (armed ? "border-accent-line bg-accent-tint" : "border-transparent hover:border-border hover:bg-bg")
        }
      >
        <span className="h-9 w-9 shrink-0 overflow-hidden rounded-sm bg-inset">
          <ProductImage product={product} />
        </span>
        <span className="min-w-0 flex-1">
          <span className={"block truncate text-[13px] font-medium " + (armed ? "text-accent" : "text-ink")}>{tool.label}</span>
          <span className="nums block truncate text-[11px] text-muted">{formatDimensions(product.dimensions)}</span>
        </span>
        {armed && <MousePointerClick className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={2} aria-hidden />}
      </button>
    </div>
  );
});
