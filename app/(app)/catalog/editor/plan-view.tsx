"use client";

import { useRef } from "react";
import { drawnBounds, drawnPieces, patchedPart } from "@/lib/catalog/shape-list";
import { CHAIR_D_MM, seatsAround } from "@/lib/studio/seating";
import { type Footprint, placedPartOutline, resolveContent, shapeFootprint, shapePieces } from "@/lib/studio/footprint";
import { aisleViewOf } from "@/lib/studio/catalog-resolver";
import { chairStyleOf, drawStyleOf, symbolCount, type SymbolKind } from "@/lib/catalog/symbols";
import { canHollow, type Product, type ShapePart, usesDiameter } from "@/lib/catalog/types";
import { emptyStructure, type StructureFeature } from "@/lib/venues/structure";
import type { SelectedRef } from "@/lib/studio/use-outline-editor";
import { faceStrokeD } from "@/lib/studio/geometry";
import { hasSurface } from "@/lib/catalog/textures";
import { bandResize } from "@/lib/element/elevation";
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { chandelierDrawOf } from "@/lib/catalog/chandelier";
import { chairDrawOf, lampDrawOf } from "@/lib/catalog/plan-draw";
import { planDesignOf } from "@/lib/catalog/model-plan";
import { chuppahDrawOf } from "@/lib/catalog/chuppah";
import { candleSpecOf } from "@/lib/catalog/candles";
import { fireSpecOf } from "@/lib/catalog/fire";
import { pergolaPostOf } from "@/lib/venues/pergola";
import { climbRise } from "@/lib/studio/climb-item";
import { borderOf } from "@/lib/catalog/border";
import { labelAnchor } from "@/lib/studio/label-anchor";
import { type HostSnapOptions, PlanCanvas } from "@/components/plan-canvas";
import { SeatChairs } from "@/components/seat-sides-picker";
import { OutlinePath } from "@/components/footprint-shape";
import { ItemSurface } from "@/components/surface-fill";
import { StructureFeatures } from "@/components/venue-plan";
import { Dim } from "@/components/venue-dims";
import { AisleDrawing } from "@/components/placed-piece";
import { FootprintBorder, ItemSymbol } from "@/components/item-symbol";
import { planShapeTargets } from "@/lib/catalog/shape-joins";
import { partBox, type ShapeEditor } from "./use-shape-editor";
import { isRailShape, SPIRAL } from "./add-part";
import { mmToCm } from "./shape-bars";
import { PlanContent } from "../appearance-preview";
import { PlanInfill } from "./infill-drawing";

// Product footprints are cm-scale — feed the shared canvas a small frame + fine grid so a ~1.6m
// table doesn't render as a speck inside the hall-scale (22m) default.
export const PRODUCT_FRAME = { padMm: 200, minExtentMm: { w: 2000, h: 2000 }, gridMm: 100 };
const NEVER_PICK = () => false;

/** THE PLAN — the shape editor's תוכנית canvas: every shape a feature of the hall plan's own layer
 *  (moved, turned, resized with its grips and snaps), the shape being drawn point by point, the
 *  chairs, a repeated shape's copies, the figures and the item's picture over it all. Moved out of
 *  appearance-modal.tsx as it was. */
export function PlanView({
  ed,
  itemAt,
  drawn,
  chairs,
  copies,
  textured,
  itemColor,
  footprint,
  aisle,
  previewSymbol,
  preview,
  shadeTone,
  shadeId,
}: {
  ed: ShapeEditor;
  /** Where the item's footprint is centred on the canvas — the box of everything drawn. */
  itemAt: { x: number; y: number };
  drawn: ReturnType<typeof drawnBounds> | null;
  chairs: ReturnType<typeof seatsAround> | null;
  copies: ReturnType<typeof drawnPieces>;
  textured: boolean;
  itemColor: string | undefined;
  footprint: Footprint | null;
  aisle: ReturnType<typeof aisleViewOf> | null;
  previewSymbol: SymbolKind | null;
  preview: Product;
  shadeTone: string | undefined;
  /** The shade shown, whose pieces' colours a chair's or a lamp's picture shows (lib/catalog/plan-draw.ts). */
  shadeId: string | undefined;
}) {
  const { hist, draft, shapes, partEd, drawingPart, closeDrawn, clearDrawing, addDrawnVertex, drawClosePreview, flipDrawClose, marquee, menuItems, armedShape, place, setSel, shown, selected, one, selShapes, startDrawing, features, setContextHit, dragShapes, alignLine } = ed;
  // One live group drag: every selected shape's place frozen when the gesture starts, so the whole
  // group is re-derived each frame from one shared delta rather than drifting.
  const groupDrag = useRef<{ from: { x: number; y: number }; origins: Map<string, { x: number; y: number }> } | null>(null);
  // One live resize: the shape's box as the press found it — what the feature layer's grips measure
  // their pull from (a square's side is read against it, SH-11).
  const resizeFrom = useRef<StructureFeature | null>(null);
  /** The canvas's own alignment pull, fed every shape's box but the ones being moved. */
  const snapOpts = (moving: readonly string[], self?: { widthMm: number; depthMm: number }): HostSnapOptions => ({
    boxes: shapes.filter((x) => !moving.includes(x.id)).map(partBox),
    ...(self ? { self } : {}),
  });
  const straight = (deg: number) => Math.abs(((deg % 180) + 180) % 180) < 0.01;

  return (
    <PlanCanvas
      // A footprint is a cm-scale thing: typed and shown in centimetres. A drawn side goes
      // where the pointer is (pulled square by the points already drawn); Alt holds it to
      // 45° steps from the FIRST side (the stage tool's rule).
      lengthUnit="cm"
      drawAngleStepDeg={45}
      drawAngleFromFirstSide
      drawAngleFree
      {...(drawingPart && drawingPart.plane !== "front"
        ? {
            // The shape being drawn owns the canvas's outline editor.
            mode: partEd.mode,
            outline: partEd.outline,
            edgeCurves: partEd.edgeCurves,
            lockedEdges: partEd.lockedEdges,
            selected: partEd.selected,
            onSelect: (r: SelectedRef | null) => partEd.setSelected(r ? [r] : []),
            onToggleSelect: partEd.toggleSelected,
            onSelectMany: partEd.selectMany,
            // A click back on the shape the drawing started on closes along it (EVE-157).
            onAddVertex: addDrawnVertex,
            closePreview: drawClosePreview,
            onFlipClose: flipDrawClose,
            onCloseOutline: closeDrawn,
            onCancelDraw: clearDrawing,
            onRemoveLastVertex: partEd.removeLastVertex,
            openEdges: drawingPart.open ? [partEd.outline.length - 1] : undefined,
            onMoveVertex: partEd.moveVertex,
            onMoveWall: partEd.moveWall,
            onInsertVertex: partEd.insertVertexAt,
            onRemoveVertex: partEd.removeVertex,
            onMoveWallHandle: partEd.moveWallHandle,
            onMoveSelection: partEd.moveSelection,
            onToggleWallLock: partEd.toggleWallLock,
            cursor: "default",
            onCanvasClick: () => {},
            onCommit: partEd.commit,
            canUndo: partEd.canUndo,
            canRedo: partEd.canRedo,
            onUndo: partEd.undo,
            onRedo: partEd.redo,
          }
        : {
            // Every shape is a feature on the canvas; the outline editor rests.
            mode: "edit" as const,
            outline: [],
            edgeCurves: [],
            selected: [],
            onSelect: () => {},
            onAddVertex: () => {},
            onCloseOutline: () => {},
            onMoveVertex: () => {},
            onMoveWallHandle: () => {},
            onMarquee: marquee,
            contextMenuItems: menuItems,
            cursor: armedShape ? "crosshair" : "default",
            onCanvasClick: (p: { x: number; y: number }) => {
              if (armedShape) place(armedShape, p);
              else setSel([]);
            },
            onCommit: hist.commit,
            canUndo: hist.canUndo,
            canRedo: hist.canRedo,
            onUndo: hist.undo,
            onRedo: hist.redo,
          })}
      onDropAt={(e, p) => {
        const id = e.dataTransfer.getData("text/plain");
        if (!drawingPart && (isRailShape(id) || id === SPIRAL)) place(id, p);
      }}
      // A drawn point and a dragged corner land on the item's other shapes (EVE-155; never a pinned
      // or repeated one, DECIDE 20).
      joinTargets={drawingPart && drawingPart.plane !== "front" ? () => planShapeTargets(shapes, drawingPart.id) : undefined}
      // The item opens in the MIDDLE of the canvas: a frame the canvas's minimum extent wide,
      // centred on it, plus every shape so none opens off-screen.
      framePoints={[
        { x: itemAt.x - PRODUCT_FRAME.minExtentMm.w / 2, y: itemAt.y - PRODUCT_FRAME.minExtentMm.h / 2 },
        { x: itemAt.x + PRODUCT_FRAME.minExtentMm.w / 2, y: itemAt.y + PRODUCT_FRAME.minExtentMm.h / 2 },
        // …with room round it for its figures and clear of the toolbar and the quick bar.
        ...(drawn
          ? (() => {
              const m = Math.max(drawn.w, drawn.h) * 0.18;
              return [
                { x: drawn.minX - m, y: drawn.minY - m },
                { x: drawn.maxX + m, y: drawn.maxY + m },
              ];
            })()
          : []),
      ]}
      backdrop={
        // The chairs, drawn on the canvas itself (tables only) — the same ring the plan will
        // draw, so a blocked side is seen emptying where the designer is looking.
        chairs && (
          <g transform={`translate(${itemAt.x} ${itemAt.y})`} className="pointer-events-none">
            <SeatChairs seats={chairs} />
          </g>
        )
      }
      topmost={
        <>
          {/* Each shape's fill pattern (EVE-134) — a quilted diamond's lattice, drips as their grid —
              over the shapes (their fills would hide it underneath), taking no pointer. */}
          {shown.some((p) => p.infill) && (
            <g className="pointer-events-none">
              {shown
                .filter((p) => p.infill)
                .map((p) => (
                  <PlanInfill key={`infill-${p.id}`} part={p} itemHeightMm={preview.dimensions.heightMm ?? 0} />
                ))}
            </g>
          )}
        {/* A repeated shape's copies, dashed, OVER the shapes (the first shape's fill would
            hide them underneath) and taking no pointer — the posts seen in the corners while
            their prototype is dragged. */}
        {copies.length > 0 && (
          <g className="pointer-events-none">
            {copies.map((o, i) => (
              <OutlinePath
                key={i}
                outline={o.outline}
                edgeCurves={o.edgeCurves}
                open={o.open}
                fill="none"
                className="stroke-accent"
                strokeWidth={1.25}
                strokeDasharray="6 4.5"
                vectorEffect="non-scaling-stroke"
                opacity={0.7}
              />
            ))}
          </g>
        )}
        </>
      }
      defaultDims
      padMm={PRODUCT_FRAME.padMm}
      minExtentMm={PRODUCT_FRAME.minExtentMm}
      gridMm={PRODUCT_FRAME.gridMm}
      overlay={(ctx) => (
        <>
          {/* A front shape's FACE, marked on its band — which way the backdrop faces. */}
          {shown
            .filter((p) => p.plane === "front")
            .map((p) => {
              const o = placedPartOutline(p);
              const d = faceStrokeD(o.outline, o.edgeCurves, o.face);
              return d ? (
                <path
                  key={`face-${p.id}`}
                  d={d}
                  className="pointer-events-none"
                  fill="none"
                  stroke={selected.includes(p.id) ? "var(--color-accent)" : "var(--color-ink)"}
                  strokeWidth={3}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              ) : null;
            })}
          {/* Each hollow shape's band, under its (clear-filled) outline — the feature layer
              drags and sizes the shape's outside. */}
          {shown
            .filter((p) => p.hollow && canHollow(p.shape) && p.plane !== "front")
            .map((p) => (
              <g key={`band-${p.id}`} transform={`translate(${p.x} ${p.y})${p.rotation ? ` rotate(${p.rotation})` : ""}`} className="pointer-events-none">
                {shapePieces(p.shape, p).map((o, i) => (
                  <OutlinePath
                    key={i}
                    outline={o.outline}
                    edgeCurves={o.edgeCurves}
                    fill={p.style?.fill ?? draft.appearance?.style?.fill ?? "var(--color-inset)"}
                    stroke="var(--color-ink-soft)"
                    strokeWidth={1.25}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            ))}
          {/* A lines-only shape's lines — its feature underneath is clear, there for the
              pointer and the handles. */}
          {shown
            .filter((p) => p.open && p.shape === "custom" && p.plane !== "front")
            .map((p) => (
              <g key={`lines-${p.id}`} transform={`translate(${p.x} ${p.y})${p.rotation ? ` rotate(${p.rotation})` : ""}`} className="pointer-events-none">
                {shapePieces(p.shape, p).map((o, i) => (
                  <OutlinePath
                    key={i}
                    outline={o.outline}
                    edgeCurves={o.edgeCurves}
                    open
                    fill="none"
                    stroke={selected.includes(p.id) ? "var(--color-accent)" : (p.style?.stroke ?? draft.appearance?.style?.stroke ?? "var(--color-ink-soft)")}
                    strokeWidth={selected.includes(p.id) ? 2.5 : 1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                ))}
              </g>
            ))}
          {/* Each shape's own surface, under its (clear-filled) outline. */}
          {textured &&
            shown
              .filter((p) => hasSurface(p))
              .map((p) => (
                <g key={p.id} transform={`translate(${p.x} ${p.y})${p.rotation ? ` rotate(${p.rotation})` : ""}`} className="pointer-events-none">
                  <ItemSurface appearance={{ texture: p.texture, textureImage: p.textureImage }} footprint={shapeFootprint(p.shape, p)} color={p.style?.fill ?? itemColor} seed={p.id} />
                </g>
              ))}
          {/* A double-click on a shape opens its outline, point by point — the first click
              has already selected it. */}
          <g
            onDoubleClick={() => {
              if (one && !drawingPart) startDrawing(one);
            }}
          >
            <StructureFeatures
              structure={{ ...emptyStructure(), features }}
              mm={ctx.mm}
              clientToMm={ctx.clientToMm}
              // An armed tile places where it is clicked, on top of a shape too (/halls' rule).
              interactive={armedShape ? NEVER_PICK : undefined}
              selectedIds={drawingPart ? [] : selected}
              onSelect={
                drawingPart
                  ? undefined
                  : (id, additive) =>
                      setSel((cur) => (additive ? (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]) : cur.includes(id) ? cur : [id]))
              }
              onContextMenu={(id) => {
                setContextHit(id);
              }}
              onMove={
                drawingPart
                  ? undefined
                  : (id, p) => {
                      const part = shapes.find((x) => x.id === id);
                      if (!part) return;
                      const group = selected.length > 1 && selected.includes(id);
                      const b = partBox(part);
                      const at = ctx.snap(p, snapOpts(group ? selected : [id], { widthMm: b.widthMm, depthMm: b.depthMm }));
                      if (!group) {
                        dragShapes((l) => l.map((s) => (s.id === id ? { ...s, x: Math.round(at.x), y: Math.round(at.y) } : s)));
                        return;
                      }
                      if (!groupDrag.current)
                        groupDrag.current = { from: { x: part.x, y: part.y }, origins: new Map(selShapes.map((s) => [s.id, { x: s.x, y: s.y }])) };
                      const g = groupDrag.current;
                      const dx = at.x - g.from.x;
                      const dy = at.y - g.from.y;
                      dragShapes((l) =>
                        l.map((s) => {
                          const o = g.origins.get(s.id);
                          return o ? { ...s, x: Math.round(o.x + dx), y: Math.round(o.y + dy) } : s;
                        }),
                      );
                    }
              }
              onResize={
                drawingPart
                  ? undefined
                  : (id, r) => {
                      const part = shapes.find((x) => x.id === id);
                      const before = features.find((f) => f.id === id);
                      if (!part || !before) return;
                      if (part.plane === "front") {
                        // On the plan a front shape's band: a flat one's width and thickness; a bent one's grips change nothing.
                        const patch = bandResize(part, before, r);
                        if (Object.keys(patch).length) dragShapes((l) => l.map((s) => (s.id === id ? { ...s, ...patch } : s)));
                        return;
                      }
                      if (part.shape === "line" && Math.round(r.depthMm) !== Math.round(before.depthMm)) return;
                      let { widthMm, depthMm, x, y } = r;
                      // The edge being dragged is pulled onto the guides; the opposite one
                      // stays where it was. Only square to the plan — a turned edge has no
                      // axis to line up.
                      if (straight(part.rotation || 0)) {
                        if (part.shape === "half-circle" || part.shape === "quarter-circle") {
                          // Grown from its chord or its corner by the feature layer (SH-7) —
                          // its edge is not where a centred circle's would be.
                        } else if (usesDiameter(part.shape)) {
                          const edge = ctx.snap({ x: x + widthMm / 2, y }, snapOpts([id])).x;
                          widthMm = depthMm = Math.max(100, 2 * (edge - x));
                        } else {
                          if (widthMm !== before.widthMm) {
                            const right = Math.abs(x + widthMm / 2 - (before.x + before.widthMm / 2)) > Math.abs(x - widthMm / 2 - (before.x - before.widthMm / 2));
                            const fixed = right ? x - widthMm / 2 : x + widthMm / 2;
                            const moved = ctx.snap({ x: right ? x + widthMm / 2 : x - widthMm / 2, y }, snapOpts([id])).x;
                            widthMm = Math.max(100, Math.abs(moved - fixed));
                            x = (moved + fixed) / 2;
                          }
                          if (depthMm !== before.depthMm) {
                            const down = Math.abs(y + depthMm / 2 - (before.y + before.depthMm / 2)) > Math.abs(y - depthMm / 2 - (before.y - before.depthMm / 2));
                            const fixed = down ? y - depthMm / 2 : y + depthMm / 2;
                            const moved = ctx.snap({ x, y: down ? y + depthMm / 2 : y - depthMm / 2 }, snapOpts([id])).y;
                            depthMm = Math.max(100, Math.abs(moved - fixed));
                            y = (moved + fixed) / 2;
                          }
                        }
                      }
                      if (part.shape === "square") {
                        // ONE number (SH-11): the side is the grip's pull — a corner's larger
                        // one — and the edge or corner it was pulled from stays put, in the
                        // shape's own turned frame. Read against the box as the press found it
                        // (the grips measure from there), never the last frame's.
                        const from = (resizeFrom.current ??= before);
                        const wMoved = Math.abs(widthMm - from.widthMm) > 0.5;
                        const dMoved = Math.abs(depthMm - from.depthMm) > 0.5;
                        const side = Math.max(100, wMoved && dMoved ? Math.max(widthMm, depthMm) : dMoved ? depthMm : widthMm);
                        const t = ((part.rotation || 0) * Math.PI) / 180;
                        const [c, s] = [Math.cos(t), Math.sin(t)];
                        const lx = (x - from.x) * c + (y - from.y) * s;
                        const ly = -(x - from.x) * s + (y - from.y) * c;
                        // Where the side's centre goes along one axis: kept off the edge that stayed.
                        const along = (at: number, was: number, now: number) => {
                          const minStays = Math.abs(at - now / 2 + was / 2) < 0.5;
                          const maxStays = Math.abs(at + now / 2 - was / 2) < 0.5;
                          return minStays && !maxStays ? -was / 2 + side / 2 : maxStays && !minStays ? was / 2 - side / 2 : at;
                        };
                        const ax = along(lx, from.widthMm, widthMm);
                        const ay = along(ly, from.depthMm, depthMm);
                        x = from.x + ax * c - ay * s;
                        y = from.y + ax * s + ay * c;
                        widthMm = depthMm = side;
                      }
                      const patch: Partial<ShapePart> = {
                        ...(usesDiameter(part.shape)
                          ? { diameterMm: Math.round(widthMm * (part.shape === "quarter-circle" ? 2 : 1)) }
                          : { widthMm: Math.round(widthMm), depthMm: Math.round(depthMm) }),
                        x: Math.round(x),
                        y: Math.round(y),
                      };
                      dragShapes((l) => l.map((s) => (s.id === id ? patchedPart(s, patch) : s)));
                    }
              }
              onRotate={drawingPart ? undefined : (id, deg) => dragShapes((l) => l.map((s) => (s.id === id ? { ...s, rotation: deg } : s)))}
              onCommit={() => {
                ctx.endSnap();
                groupDrag.current = null;
                resizeFrom.current = null;
                hist.commit();
              }}
            />
          </g>
          {/* The line the יישור row under the pointer would align to. */}
          {alignLine && (
            <line
              className="pointer-events-none"
              aria-hidden
              x1={alignLine.axis === "x" ? alignLine.at : alignLine.from}
              y1={alignLine.axis === "x" ? alignLine.from : alignLine.at}
              x2={alignLine.axis === "x" ? alignLine.at : alignLine.to}
              y2={alignLine.axis === "x" ? alignLine.to : alignLine.at}
              stroke="var(--color-accent)"
              strokeWidth={1.5}
              vectorEffect="non-scaling-stroke"
            />
          )}
          {/* THE FIGURES (the toolbar's ruler, on from the start): the selected shape's size
              round its turned box — a diameter for an unturned circle — else the whole
              item's, outside its chairs. The hall editor's own dimension line. */}
          {ctx.dims &&
            !drawingPart &&
            (() => {
              const box = one ? partBox(one) : drawn ? { x: drawn.cx, y: drawn.cy, widthMm: drawn.w, depthMm: drawn.h } : null;
              if (!box || selShapes.length > 1) return null;
              const reach = !one && chairs ? CHAIR_D_MM + 120 : 0;
              const gap = ctx.mm(14);
              const minX = box.x - box.widthMm / 2;
              const maxX = box.x + box.widthMm / 2;
              const minY = box.y - box.depthMm / 2 - reach;
              const maxY = box.y + box.depthMm / 2;
              // A selected shape wears its rotate knob over its top edge, so its width is
              // figured along the bottom (the hall editor's rule); the whole item, along
              // the top.
              const across = one ? maxY + gap : minY - gap;
              const side = maxX + reach + gap;
              const roundOne = one ? one.shape === "circle" && !((one.rotation || 0) % 360) && !(one.arc && one.arc.sweepDeg < 360) : false;
              const tone = one ? "accent" : "ink";
              return (
                <>
                  <Dim a={{ x: minX, y: across }} b={{ x: maxX, y: across }} text={`${roundOne ? `⁦⌀${mmToCm(box.widthMm)}⁩` : mmToCm(box.widthMm)} ס״מ`} mm={ctx.mm} tone={tone} rtl />
                  {!roundOne && <Dim a={{ x: side, y: box.y - box.depthMm / 2 }} b={{ x: side, y: maxY }} text={`${mmToCm(box.depthMm)} ס״מ`} mm={ctx.mm} tone={tone} rtl />}
                </>
              );
            })()}
          {/* What the plan draws over the outline — the category's picture over the whole
              item, or its name or icon at the item's own label point — drawn where the item's
              footprint is centred. */}
          {footprint && drawn && !drawingPart && (
            <g transform={`translate(${itemAt.x} ${itemAt.y})`} className="pointer-events-none text-ink-soft">
              {aisle ? (
                <AisleDrawing view={aisle} />
              ) : previewSymbol || planDesignOf(preview, shadeId ?? preview.id) ? (
                <ItemSymbol
                  kind={previewSymbol ?? "design"}
                  footprint={footprint}
                  count={previewSymbol ? symbolCount(preview, previewSymbol) : 1}
                  flowers={
                    previewSymbol === "flowers" || previewSymbol === "centerpiece"
                      ? flowerDrawSpecOf(preview, footprint, shadeTone)
                      : undefined
                  }
                  tone={shadeTone}
                  overhead={preview.layer === "ceiling"}
                  chairStyle={chairStyleOf(preview)}
                  chair={chairDrawOf(preview, shadeId ?? preview.id)}
                  lamp={lampDrawOf(preview, shadeId ?? preview.id)}
                  design={planDesignOf(preview, shadeId ?? preview.id)}
                  drawStyle={drawStyleOf(preview)}
                  chandelier={chandelierDrawOf(preview.appearance, preview.variants)} chuppah={chuppahDrawOf(preview.appearance)} candles={candleSpecOf(preview.appearance)} fire={fireSpecOf(preview.appearance)}
                  postMm={pergolaPostOf(preview)}
                  rise={climbRise(preview)}
                  border={previewSymbol === "runner" ? borderOf(undefined, preview) : undefined}
                />
              ) : (
                <>
                  {/* A cloth's contour, inside the outline being drawn — on the plan it is the
                      hem round the table the cloth falls over. */}
                  {borderOf(undefined, preview) && <FootprintBorder footprint={footprint} border={borderOf(undefined, preview)!} />}
                  <PlanContent content={resolveContent(preview)} w={drawn.w} h={drawn.h} at={labelAnchor(footprint)} />
                </>
              )}
            </g>
          )}
        </>
      )}
    />
  );
}
