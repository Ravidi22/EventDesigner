"use client";

import type { Composition } from "@/lib/catalog/types";
import type { DesignDocumentContent, Point } from "@/lib/design-document/types";
import type { Footprint } from "@/lib/studio/footprint";
import { footprintBounds } from "@/lib/studio/footprint";
import { CATEGORY_BY_ID } from "@/lib/catalog/categories";
import { clothDraw, resolve } from "@/lib/studio/catalog-resolver";
import { resolveStyle } from "@/lib/element-style";
import { MIRROR_TRANSFORM } from "@/lib/design-document/mirror";
import { blockSeats } from "@/lib/design-document/block";
import { groupSeats } from "@/lib/design-document/groups";
import { CHAIR_D_MM, seatTransform, type Seat } from "@/lib/studio/seating";
import { chairLookOf, type ChairLook } from "@/lib/catalog/chairs";
import { FootprintShape, blockClothOf, dressBlockOf, dressingSpots, paintOrder, placementFootprint, productStyle, spotKey, tableBlock, tableFootprint, tableSeats } from "./footprint-shape";
import { ClothDrape, SeatChair } from "./item-symbol";
import { PlacedPiece as Piece } from "./placed-piece";
import { useMounted } from "@/lib/use-mounted";

// A composite catalog item (Product.composition, lib/catalog/composition.ts) drawn the way the plan
// will draw it once placed: its tables in their cloths with their chairs round them (a block's round
// the block), what stands on them where it stands, what hangs over them dashed, and the rest on the
// floor about them. The catalog card, the rail's row and the picture a drag off the rail carries are
// all this one drawing, so what is picked up is what lands.
//
// A still picture: no pointer, no selection, no zoom-sized type. Nothing here is written — a set is
// recognised by its shape and its colours, and its name is on the card beside it.

/** How far the drawing reaches past the pieces' own box: the chairs, and a little air. */
const CHAIR_REACH_MM = CHAIR_D_MM + 160;

export function CompositionDrawing({ composition, className }: { composition: Composition; className?: string }) {
  // Drawn once the page is the browser's, as the catalog's own preview is (appearance-preview.tsx:
  // trigonometry drawn by Node and by the browser can differ in the last digit — a hydration warning).
  const mounted = useMounted();
  if (!mounted) return <svg className={className} role="img" aria-label="תצוגה של הפריט המורכב" />;
  return <CompositionDrawn composition={composition} className={className} />;
}

function CompositionDrawn({ composition, className }: { composition: Composition; className?: string }) {
  const box = compositionBox(composition);
  const reach = CHAIR_REACH_MM + Math.max(box.maxX - box.minX, box.maxY - box.minY) * 0.04;
  const vb = `${box.minX - reach} ${box.minY - reach} ${box.maxX - box.minX + reach * 2} ${box.maxY - box.minY + reach * 2}`;
  return (
    <svg viewBox={vb} className={className} role="img" aria-label="תצוגה של הפריט המורכב" style={{ overflow: "visible" }}>
      <CompositionPieces composition={composition} />
    </svg>
  );
}

/** The pieces themselves, in the item's own frame (its origin is where a drop lands it) — for a
 *  drawing that is already inside an SVG: the canvas's armed ghost, the drag image. */
export function CompositionPieces({
  composition,
  outline = false,
}: {
  composition: Composition;
  /** A dashed accent box round the lot — "being carried". */
  outline?: boolean;
}) {
  const doc: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: composition.tables, placements: composition.placements, groups: composition.groups };
  const box = compositionBox(composition);

  // Chairs: a block's round the block, a lone table's round itself (the canvas's two passes).
  // Each in the chair its table names (chairLookOf; a block's first member's), at its real size.
  const rings: { key: string; transform: string; seats: Seat[]; look: ChairLook }[] = [];
  const frames = new Map<string, ReturnType<typeof tableBlock>>();
  for (const g of composition.groups) {
    const members = composition.tables.filter((t) => t.groupId === g.id);
    const blk = tableBlock(members);
    frames.set(g.id, blk);
    const seats = groupSeats(doc, g.id);
    const look = chairLookOf(members[0] ?? {});
    if (blk && seats > 0) rings.push({ key: `g-${g.id}`, transform: `translate(${blk.centre.x} ${blk.centre.y})${blk.rotation ? ` rotate(${blk.rotation})` : ""}`, seats: blockSeats(blk, seats, look), look });
  }
  const blocked = new Set(rings.map((r) => r.key));
  for (const t of composition.tables) {
    if (t.groupId && blocked.has(`g-${t.groupId}`)) continue;
    if (!t.seats) continue;
    rings.push({ key: t.id, transform: tableTransform(t.position, t.rotation, t.mirrored), seats: tableSeats(t), look: chairLookOf(t) });
  }

  const onTable = (tableId: string) => composition.placements.filter((p) => p.layer === "table" && p.tableId === tableId && resolve(p.variantId)?.anchor !== "table");
  const coverOf = (tableId: string) => composition.placements.find((p) => p.layer === "table" && p.tableId === tableId && resolve(p.variantId)?.anchor === "table");
  // A table set saved off a whole table (Composition.frame) is drawn ON that table — its size and
  // shape, wearing the set's cloth — so the card shows a dressed table, not a cloth lying loose.
  const ghost = setTable(composition);
  const ghostCloth = ghost ? composition.placements.find((p) => !p.tableId && p.layer === "table" && resolve(p.variantId)?.anchor === "table") : undefined;
  const ghostLook = clothDraw(ghostCloth, "var(--color-accent-tint)");
  const ghostColour = ghostLook?.colour;
  // A block dressed alike wears ONE cloth (blockClothOf, EVE-131): no fall, crease or hem on a seam.
  const blockCloths = composition.groups.flatMap((g) => {
    const view = blockClothOf(composition.tables.filter((t) => t.groupId === g.id), coverOf, frames.get(g.id) ?? null);
    return view ? [{ id: g.id, view, transform: `translate(${view.centre.x} ${view.centre.y})${view.rotation ? ` rotate(${view.rotation})` : ""}` }] : [];
  });
  const inBlockCloth = new Set(blockCloths.map((c) => c.id));
  const floor = composition.placements.filter((p) => !p.tableId && p.layer !== "ceiling" && resolve(p.variantId)?.anchor !== "wall" && p !== ghostCloth);
  const overhead = composition.placements.filter((p) => !p.tableId && p.layer === "ceiling");

  return (
    <g>
      {rings.map((r) => (
        <g key={r.key} transform={r.transform}>
          {r.seats.map((seat, i) => (
            <g key={i} transform={seatTransform(seat)}>
              <SeatChair widthMm={r.look.widthMm} depthMm={r.look.depthMm} style={r.look.style} chair={r.look.draw} tone={r.look.tone} />
            </g>
          ))}
        </g>
      ))}
      {ghost && (
        <g>
          {ghostColour && <ClothDrape footprint={ghost} colour={ghostColour} border={ghostLook?.border} />}
          <FootprintShape
            footprint={ghost}
            fill={ghostColour ?? "var(--color-surface)"}
            stroke="var(--color-ink)"
            strokeOpacity={ghostColour ? 0.22 : 0.35}
            strokeWidth={1}
            strokeDasharray={ghostColour ? undefined : "4 3"}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      )}
      {floor.map((p) => (
        <Piece key={p.id} placement={p} at={p.position} rotation={p.rotation} />
      ))}
      {blockCloths.map((c) => {
        const look = clothDraw(c.view.cover, "var(--color-accent-tint)")!;
        return (
          <g key={`cloth-${c.id}`} transform={c.transform}>
            <ClothDrape footprint={c.view.footprint} colour={look.colour} border={look.border} />
          </g>
        );
      })}
      {composition.tables.map((t) => {
        const cloth = coverOf(t.id);
        const seamless = !!t.groupId && inBlockCloth.has(t.groupId);
        const clothLook = clothDraw(cloth, "var(--color-accent-tint)");
        const clothColour = clothLook?.colour;
        const style = resolveStyle(productStyle(t.variantId ? resolve(t.variantId)?.product : undefined, t.style), "screen", {
          fill: "var(--color-surface)",
          stroke: "var(--color-ink)",
          strokeWidth: 1.5,
        });
        const f = tableFootprint(t);
        return (
          <g key={t.id} transform={tableTransform(t.position, t.rotation, t.mirrored)}>
            {clothColour && !seamless && <ClothDrape footprint={f} colour={clothColour} border={clothLook?.border} />}
            <FootprintShape
              footprint={f}
              fill={clothColour ?? style.fill}
              fillOpacity={clothColour ? 1 : style.fillOpacity}
              stroke={clothColour ? (seamless ? "none" : "var(--color-item-ink)") : style.stroke}
              strokeOpacity={clothColour ? 0.22 : style.strokeOpacity}
              strokeWidth={clothColour ? 1 : style.strokeWidth}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
      {blockCloths.map((c) => (
        <g key={`cloth-edge-${c.id}`} transform={c.transform}>
          <FootprintShape footprint={c.view.footprint} fill="none" stroke="var(--color-item-ink)" strokeOpacity={0.22} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
      {/* In ONE paint order (paintOrder): an item in a block's one garden bed drawn over it. */}
      {paintOrder(composition.tables.flatMap((t) => dressingSpots(t, onTable(t.id), dressBlockOf(composition.tables, t, onTable)))).map((sp) => (
        <Piece key={spotKey(sp)} placement={sp.p} at={sp.at} rotation={sp.rotation} footprint={sp.footprint} />
      ))}
      {overhead.map((p) => (
        <Piece key={p.id} placement={p} at={p.position} rotation={p.rotation} overhead />
      ))}
      {outline && (
        <rect
          x={box.minX}
          y={box.minY}
          width={box.maxX - box.minX}
          height={box.maxY - box.minY}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={1.5}
          strokeDasharray="5 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
}

const tableTransform = (at: Point, rotation: number, mirrored?: boolean) =>
  `translate(${at.x} ${at.y})${rotation ? ` rotate(${rotation})` : ""}${mirrored ? ` ${MIRROR_TRANSFORM}` : ""}`;

/** The table a whole-table set (Composition.frame) was dressed on, as a footprint at the origin. */
function setTable(c: Composition): Footprint | null {
  const f = c.tables.length === 0 ? c.frame : undefined;
  if (!f) return null;
  if (!f.round) return { kind: "rect", widthMm: f.widthMm, depthMm: f.depthMm };
  return f.widthMm === f.depthMm ? { kind: "circle", diameterMm: f.widthMm } : { kind: "ellipse", widthMm: f.widthMm, depthMm: f.depthMm };
}

/** The box the pieces stand in — tables by their turned footprints, free items by theirs — without
 *  the chairs, which is how the plan measures a table and what a drop is centred on. */
export function compositionBox(c: Composition): { minX: number; minY: number; maxX: number; maxY: number } {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const ghost = setTable(c);
  if (ghost) {
    const b = footprintBounds(ghost);
    box.minX = -b.w / 2;
    box.maxX = b.w / 2;
    box.minY = -b.h / 2;
    box.maxY = b.h / 2;
  }
  const take = (at: Point, f: Footprint, rotation: number) => {
    const b = footprintBounds(f);
    const t = (rotation * Math.PI) / 180;
    const w = Math.abs(b.w * Math.cos(t)) + Math.abs(b.h * Math.sin(t));
    const h = Math.abs(b.w * Math.sin(t)) + Math.abs(b.h * Math.cos(t));
    box.minX = Math.min(box.minX, at.x - w / 2);
    box.maxX = Math.max(box.maxX, at.x + w / 2);
    box.minY = Math.min(box.minY, at.y - h / 2);
    box.maxY = Math.max(box.maxY, at.y + h / 2);
  };
  for (const t of c.tables) take(t.position, tableFootprint(t), t.rotation || 0);
  for (const p of c.placements) {
    if (p.tableId || resolve(p.variantId)?.anchor === "wall") continue;
    if (CATEGORY_BY_ID[resolve(p.variantId)?.category ?? ""]?.anchor === "wall") continue;
    take(p.position, placementFootprint(p), p.rotation || 0);
  }
  if (!Number.isFinite(box.minX)) return { minX: -500, minY: -500, maxX: 500, maxY: 500 };
  return box;
}
