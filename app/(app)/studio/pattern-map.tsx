"use client";

import { useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from "react";
import type { DesignTable } from "@/lib/design-document/types";
import { FootprintShape, blockLabelRoom, pointOnTable, tableBlock, tableBox, tableFootprint, tableLabelPoint } from "@/components/footprint-shape";
import { MIRROR_TRANSFORM } from "@/lib/design-document/mirror";
import { resolve } from "@/lib/studio/catalog-resolver";
import { tableShapeWords } from "@/lib/outputs/quote-sections";
import { mapKeyMove, mapPlace, mapRows, mapTableName, type MapSpot } from "@/lib/studio/pattern-map-keys";
import { patternUnits, type DressUnit } from "./dressing-units";

// Step 3 of the דפוס dialog (EVE-148): the room, with the tables the apply will land on lit BEFORE
// the button is pressed. Every table but the source is a toggle — a click adds one the pattern left
// out or takes out one it took (bug round 2026-11-21 §6).
//
// BY KEYBOARD (EVE-166): the map is ONE Tab stop (a roving tabindex). The arrow keys walk the tables
// in reading order — RTL, so ← is the next table and → the previous (lib/studio/pattern-map-keys.ts)
// — and Space or Enter toggles the one in focus. The rows are the ones "שורה כן־לא" reads with
// "כל השולחנות": every unit as the patterns see it (patternUnits — a block at its box's centre,
// measured by its whole extent), banded over the whole room. A unit (a lone table, or a block as
// one) is ONE button, named as a screen reader says it: the number the plan shows, else its kind and
// its place.
// The source is in the walk too, disabled, so the designer can find it. The focus ring is drawn,
// not the browser's outline (a box round an SVG group), so it hugs the table's own shape.
//
// The numbers are the PLAN's (studio-sketch rule): a block wears its ONE number at its label point,
// a member's own number stays hidden under it, a head table and an unnumbered one wear none.

/** The map's size on screen: `h-[260px]` below, and at most the dialog's 620px less its padding. */
const MAP_PX = { w: 580, h: 260 };
/** How tall a table's number reads on screen, px. */
const NUMBER_PX = 11;
/** The focus ring, as stroke widths in screen px drawn UNDER the table: only their outer halves
 *  show, so the ring hugs the shape at a fixed distance whatever the room's scale — a gap of canvas,
 *  then the accent (DESIGN.md: a 2px accent ring, offset). */
const RING_PX = { gap: 5, ring: 9 };
/** DressUnit.number for a unit out of the numbering (dressing-units.ts unitsOf). */
const UNNUMBERED = Number.MAX_SAFE_INTEGER;

const placeOf = (t: DesignTable) => `translate(${t.position.x} ${t.position.y})${t.rotation ? ` rotate(${t.rotation})` : ""}${t.mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`;

export function PatternMap({
  tables,
  units,
  keyOf,
  isSource,
  picked,
  fillFor,
  shadeName,
  interactive,
  onToggle,
  label,
  reserve,
}: {
  tables: DesignTable[];
  /** Every lone table and block on the plan (unitsOf) — the numbers the plan shows, and what is one. */
  units: readonly DressUnit[];
  /** A table's key in `picked` — its unit's, or the table's own inside a block. */
  keyOf: (tableId: string) => string;
  isSource: (tableId: string) => boolean;
  picked: ReadonlySet<string>;
  /** The fill of a lit table (and of the source when two shades split the room). */
  fillFor: (key: string) => string;
  /** With two shades: the name of the one a lit table gets, said after its name. */
  shadeName?: (key: string) => string | undefined;
  /** Tables toggle by hand — not inside a block, where "שאר הבלוק" is every other member. */
  interactive: boolean;
  onToggle: (key: string) => void;
  label: string;
  /** A reserve table's name by table id ("R", "R1"… — reserveLabels), worn where its number would be. */
  reserve?: ReadonlyMap<string, string>;
}) {
  const hintId = useId();
  // The room's box, padded.
  const box = useMemo(() => {
    if (tables.length === 0) return { x: 0, y: 0, w: 1, h: 1 };
    const half = (t: DesignTable) => {
      const b = tableBox(t);
      return Math.max(b.widthMm, b.depthMm) / 2;
    };
    const minX = Math.min(...tables.map((t) => t.position.x - half(t)));
    const maxX = Math.max(...tables.map((t) => t.position.x + half(t)));
    const minY = Math.min(...tables.map((t) => t.position.y - half(t)));
    const maxY = Math.max(...tables.map((t) => t.position.y + half(t)));
    const pad = Math.max(maxX - minX, maxY - minY) * 0.06 + 200;
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  }, [tables]);
  // The numbers are sized for the SCREEN (PR #107 review): the room is fitted (`meet`) into MAP_PX,
  // so a mm is the smaller of the two fits. Read off the width alone, a tall, narrow hall's numbers
  // shrank to a few px and a wide one's grew past its tables. Never more than 0.6 of the typical
  // table's short side, so a crowded room's numbers stay inside their tables.
  const fontSize = useMemo(() => {
    const sides = tables
      .map((t) => {
        const b = tableBox(t);
        return Math.min(b.widthMm, b.depthMm);
      })
      .sort((a, b) => a - b);
    const typical = sides[Math.floor(sides.length / 2)] ?? 1000;
    const pxPerMm = Math.min(MAP_PX.w / box.w, MAP_PX.h / box.h);
    return Math.min(NUMBER_PX / pxPerMm, typical * 0.6);
  }, [tables, box]);

  // What toggles as one — a unit, or inside the source's block each table — with where it stands.
  const groups = useMemo(() => {
    const by = new Map<string, DesignTable[]>();
    for (const t of tables) {
      const k = keyOf(t.id);
      by.set(k, [...(by.get(k) ?? []), t]);
    }
    return [...by].map(([key, members]) => ({ key, members }));
  }, [tables, keyOf]);
  // Each unit where the patterns read it (PR #115 review) — so a row the keys walk is a row "שורה
  // כן־לא" lights. Inside the source's block (not walked: the map is a picture there) a member stands
  // at its own centre.
  const rows = useMemo(() => {
    const read = new Map<string, MapSpot>(patternUnits(units).map((p) => [p.id, p]));
    return mapRows(
      groups.map(
        ({ key, members }): MapSpot =>
          read.get(key) ?? {
            id: key,
            position: { x: members.reduce((s, t) => s + t.position.x, 0) / members.length, y: members.reduce((s, t) => s + t.position.y, 0) / members.length },
            sizeMm: Math.max(...members.map((t) => Math.max(tableBox(t).widthMm, tableBox(t).depthMm))),
          },
      ),
    );
  }, [groups, units]);
  // The plan's numbers: one per unit, where the plan writes it, on whichever table is under it.
  const labels = useMemo(() => {
    const byId = new Map(tables.map((t) => [t.id, t]));
    return units.flatMap((u) => {
      // A reserve unit wears its R name (reserveLabels, EVE-175) where a number would be.
      const spare = reserve?.get(u.ids[0]);
      if (!spare && (u.number <= 0 || u.number >= UNNUMBERED)) return [];
      const members = u.ids.map((id) => byId.get(id)).filter((t): t is DesignTable => !!t);
      if (!members.length) return [];
      const block = members.length > 1 ? tableBlock(members) : null;
      const at = block ? blockLabelRoom(block) : tableLabelPoint(members[0]);
      const host = members.find((t) => pointOnTable(t, at)) ?? members[0];
      return [{ key: u.key, text: spare ?? String(u.number), at, host }];
    });
  }, [units, tables, reserve]);
  // A table's fill: the source's accent, a lit table's (its shade, with two), else the canvas.
  const fillOf = (t: DesignTable) => (isSource(t.id) ? "var(--color-accent)" : picked.has(keyOf(t.id)) ? fillFor(keyOf(t.id)) : "var(--color-canvas)");
  const nameOf = (key: string, members: DesignTable[], source: boolean) => {
    const u = units.find((x) => x.key === key);
    const number = u && u.number < UNNUMBERED ? u.number : undefined;
    // The catalog row's name ("עגול 180"); without one, the shape in Hebrew — a legacy or AI-made
    // table's `type` is "round" or "rectangle" (PR #115 review).
    const kind = members.length === 1 ? ((members[0].variantId ? resolve(members[0].variantId)?.product.name : undefined) ?? (tableShapeWords(members[0].type)[0] || undefined)) : undefined;
    const spare = reserve?.get(members[0].id);
    return mapTableName({ number, reserve: spare, kind, tables: members.length }, number === undefined && !spare ? mapPlace(rows, key) : undefined, {
      source,
      shade: !source && picked.has(key) ? shadeName?.(key) : undefined,
    });
  };

  // The roving tab stop: the table last focused, else the first in reading order.
  const [active, setActive] = useState<string | null>(null);
  const flat = rows.flat();
  const stop = flat.some((s) => s.id === active) ? active : (flat[0]?.id ?? null);
  const nodes = useRef(new Map<string, SVGGElement>());
  // The column a run of ↑/↓ keeps (mapKeyMove): set by the first of them, dropped by any other map
  // key, a press on the map, or the focus leaving it.
  const goal = useRef<number | null>(null);
  const keyDown = (key: string, toggles: boolean) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault(); // Space would scroll the dialog's body
      if (toggles && !e.repeat) onToggle(key);
      return;
    }
    const move = mapKeyMove(rows, key, e.key, goal.current);
    if (move === null) return;
    e.preventDefault();
    goal.current = move.goalX;
    if (move.to === key) return;
    setActive(move.to);
    nodes.current.get(move.to)?.focus();
  };
  const leave = (e: FocusEvent<SVGSVGElement>) => {
    if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) goal.current = null;
  };

  return (
    <>
      {interactive && (
        <p id={hintId} className="sr-only">
          החיצים עוברים בין השולחנות, רווח או Enter מוסיפים שולחן או מוציאים אותו
        </p>
      )}
      <svg
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        className="h-[260px] w-full rounded-md border border-border-soft bg-canvas"
        role={interactive ? "group" : "img"}
        aria-label={label}
        aria-describedby={interactive ? hintId : undefined}
        onPointerDown={
          interactive
            ? () => {
                goal.current = null;
              }
            : undefined
        }
        onBlur={interactive ? leave : undefined}
      >
        {groups.map(({ key, members }) => {
          const source = isSource(members[0].id);
          const on = picked.has(key);
          const toggles = interactive && !source;
          return (
            <g
              key={key}
              ref={(el) => {
                if (el) nodes.current.set(key, el);
                else nodes.current.delete(key);
              }}
              role={interactive ? "button" : undefined}
              tabIndex={interactive ? (key === stop ? 0 : -1) : undefined}
              aria-pressed={toggles ? on : undefined}
              aria-disabled={interactive && source ? true : undefined}
              aria-label={interactive ? nameOf(key, members, source) : undefined}
              onClick={toggles ? () => onToggle(key) : undefined}
              onKeyDown={interactive ? keyDown(key, toggles) : undefined}
              onFocus={interactive ? () => setActive(key) : undefined}
              // The ring below is the focus; the global :focus-visible outline (unlayered, so no
              // utility class beats it) would draw a box round the group as well.
              style={interactive ? { outline: "none" } : undefined}
              className={interactive ? `group/table${toggles ? " cursor-pointer" : ""}` : undefined}
            >
              {interactive && (
                <g className="pointer-events-none opacity-0 group-focus-visible/table:opacity-100" aria-hidden>
                  {/* Every member's accent first, then every gap, so a block's seams stay clean. */}
                  {members.map((t) => (
                    <g key={t.id} transform={placeOf(t)}>
                      <FootprintShape footprint={tableFootprint(t)} fill="none" stroke="var(--color-accent)" strokeWidth={RING_PX.ring} vectorEffect="non-scaling-stroke" />
                    </g>
                  ))}
                  {members.map((t) => (
                    <g key={t.id} transform={placeOf(t)}>
                      <FootprintShape footprint={tableFootprint(t)} fill="none" stroke="var(--color-canvas)" strokeWidth={RING_PX.gap} vectorEffect="non-scaling-stroke" />
                    </g>
                  ))}
                </g>
              )}
              {members.map((t) => (
                <g key={t.id} transform={placeOf(t)}>
                  <FootprintShape
                    footprint={tableFootprint(t)}
                    fill={fillOf(t)}
                    stroke={source || on ? "var(--color-accent)" : "var(--color-faint)"}
                    strokeWidth={source ? 2 : 1}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              ))}
            </g>
          );
        })}
        {/* Haloed in the fill of the table under it, as the canvas's block number is: a block's
            middle is where two of its tables meet, and the seam would run through the digits. */}
        <g className="pointer-events-none" aria-hidden>
          {labels.map((l) => (
            <text
              key={l.key}
              x={l.at.x}
              y={l.at.y}
              textAnchor="middle"
              dominantBaseline="central"
              className="nums"
              fontSize={fontSize}
              fontWeight={600}
              fill={isSource(l.host.id) ? "var(--color-canvas)" : "var(--color-ink-soft)"}
              stroke={fillOf(l.host)}
              strokeWidth={fontSize * 0.3}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {l.text}
            </text>
          ))}
        </g>
      </svg>
    </>
  );
}
