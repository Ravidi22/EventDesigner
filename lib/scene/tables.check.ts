// npm run check:tables — the self-check of ./tables.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import type { Product } from "@/lib/catalog/types";
import type { DesignDocumentContent, Placement } from "@/lib/design-document/types";
import { resolve } from "@/lib/studio/catalog-resolver";
import { CLOTH_DROP_MM } from "@/lib/catalog/symbols";
import { DEFAULT_TONE } from "@/components/item-symbol";
import { primeCatalog } from "@/lib/catalog/storage";
import { SceneCollector } from "./collect";
import { applyTransform } from "./frame";
import { type BodyNode, type LabelNode, transform, vec3 } from "./types";
import { BARE_TABLE_TONE, blockTopAt, CLOTH_FOLD_DEPTH_MM, CLOTH_THICK_MM, clothBuild, clothLookMaterial, clothParts, itemContextOf, LEG_INSET_MM, LEG_MM, offsetOutline, polySize, tableNodes } from "./tables";
import { clothFabric, CONTOUR_HEIGHT_MM, SKIRT_INSET_MM } from "@/lib/catalog/cloth";
import { nearestOnLoop, skirtAt, skirtTurnShare } from "./cloth";
import type { Part } from "./types";

// ponytail: self-check. Run: npm run check:tables
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

const isBody = (n: { kind: string }): n is BodyNode => n.kind === "body";
const isLabel = (n: { kind: string }): n is LabelNode => n.kind === "label";

{
  const round: Product = { id: "tbl-round", name: "שולחן עגול 180", category: "tables", layer: "floor", dimensions: { diameterMm: 1800, heightMm: 750 }, categoryFields: { seats: 10 }, styleTags: [], variants: [] };
  const rect: Product = { id: "tbl-rect", name: "שולחן מלבן 240×120", category: "tables", layer: "floor", dimensions: { widthMm: 2400, depthMm: 1200, heightMm: 750 }, categoryFields: { seats: 8 }, styleTags: [], variants: [] };
  const chair: Product = {
    id: "chair",
    name: "כיסא נפוליאון",
    category: "chairs",
    layer: "floor",
    dimensions: { widthMm: 450, depthMm: 500, heightMm: 900 },
    categoryFields: {},
    styleTags: [],
    variants: [{ id: "chair-ivory", name: "שנהב", swatch: "#f7f6fc" }],
    appearance: { shape: "rect", content: "none", symbolStyle: "chiavari" },
  };
  const cloth: Product = { id: "cloth", name: "מפה עגולה", category: "tablecloths", layer: "table", dimensions: { diameterMm: 3000, heightMm: 0 }, categoryFields: {}, styleTags: [], variants: [{ id: "cloth-plum", name: "חציל", swatch: "#4b3a6e" }], appearance: { shape: "circle", content: "none", cloth: { contour: { on: true }, skirt: { on: true } } } } as Product;
  // The same cloth with nothing turned on: the plain cloth, the default (Ravid, 2026-12-24).
  const plainCloth: Product = { ...cloth, id: "cloth-plain", variants: [{ id: "cloth-bare", name: "לבן", swatch: "#ffffff" }], appearance: undefined } as unknown as Product;
  const candle: Product = { id: "candle", name: "פמוט 5 קנים", category: "candlesticks", layer: "table", dimensions: { widthMm: 300, depthMm: 300, heightMm: 600 }, categoryFields: { arms: 5 }, styleTags: [], variants: [] };
  const tall: Product = { ...rect, id: "tbl-rect-tall", name: "שולחן בר 240×120", dimensions: { widthMm: 2400, depthMm: 1200, heightMm: 1100 } };
  // A table whose row has a body of its own (lib/element): a raised tier down its middle.
  const tiered: Product = {
    ...rect,
    id: "tbl-rect-tier",
    name: "שולחן עם מדרגה",
    appearance: { shape: "rect", content: "none", parts: [{ id: "tier", shape: "rect", widthMm: 1800, depthMm: 300, x: 0, y: 0, rotation: 0, zMm: 750, heightMm: 200 }] },
  };
  primeCatalog([round, rect, tall, tiered, chair, cloth, plainCloth, candle]);

  const onTable = (id: string, variantId: string, tableId: string): Placement => ({ id, variantId, layer: "table", quantity: 1, tableId, position: { x: 0, y: 0 }, rotation: 0, scale: 1 });

  // One round table, dressed: a cloth and two candlesticks.
  const doc: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [{ id: "t1", type: "round", number: 1, position: { x: 5000, y: 5000 }, rotation: 0, seats: 10, variantId: "tbl-round" }],
    placements: [onTable("p-cloth", "cloth-plum", "t1"), onTable("p-c1", "candle", "t1"), onTable("p-c2", "candle", "t1")],
  };
  const out = new SceneCollector();
  tableNodes({ doc, author: true }, out, () => 0);
  const nodes = out.nodes();
  const bodies = nodes.filter(isBody);

  const chairs = bodies.filter((b) => b.tag.type === "chair");
  assert(chairs.length === 1, `ten chairs of one style and shade are ONE body (got ${chairs.length})`);
  assert(chairs[0].id.startsWith("i:chair:chiavari:#f7f6fc"), `the chair body is keyed by style and shade (${chairs[0].id})`);
  assert(chairs[0].instances.length === 10, `…with ten instances (got ${chairs[0].instances.length})`);
  for (const inst of chairs[0].instances) {
    const front = applyTransform(transform(vec3(0, 0, 0), inst.rotationDeg, !!inst.mirrored), vec3(0, 1, 0));
    const toCentre = { x: 5000 - inst.at.x, y: 5000 - inst.at.y };
    const len = Math.hypot(toCentre.x, toCentre.y);
    const cos = (front.x * toCentre.x + front.y * toCentre.y) / len;
    assert(cos > Math.cos((2 * Math.PI) / 180), `every chair's front (+y in its frame) points at the table centre within 2° (chair at ${Math.round(inst.at.x)},${Math.round(inst.at.y)} turned ${inst.rotationDeg.toFixed(1)}°)`);
    assert(near(inst.at.z, 0), "a chair stands on the floor");
    // The plan lays the ring for the chair's own size (2026-11-30, B2): this 45×50 chair stands half its
    // own depth out, less the tuck — never the standard 34cm chair's offset.
    assert(near(len, 900 + 500 / 2 - 110, 15), "…tucked under the rim as the plan tucks a chair of its own depth (seatOffsetFor)");
  }

  const table = bodies.find((b) => b.tag.type === "table");
  assert(!!table && table.instances.length === 1 && near(table.instances[0].at.x, 5000) && near(table.instances[0].at.y, 5000), "the table body stands at the table's position");
  const top = table!.parts.find((p) => p.shape === "extrude");
  assert(!!top && top.shape === "extrude" && near(top.at.z, 720) && near(top.h, 30 - CLOTH_THICK_MM), "the top is extruded from 720 — its face at the table height, a fabric's thickness under the cloth");
  assert(table!.parts.filter((p) => p.shape === "cylinder").length === 0, "a table under a cloth has no legs — a pedestal's foot would stand out through a tapered skirt (EVE-130)");
  assert(table!.material.texture === "wood" && table!.material.colour === BARE_TABLE_TONE, "a bare table is timber");

  // EVE-130: the cloth is three bodies — top, קונטור, skirt — each in its own fabric, all tagged by
  // the cover, so a click on any of them picks the cloth.
  const clothBodies = bodies.filter((b) => b.tag.type === "cloth");
  assert(clothBodies.map((b) => b.id).join() === "cloth:p-cloth,cloth-contour:p-cloth,cloth-skirt:p-cloth", `a cloth is its top, its קונטור and its skirt (got ${clothBodies.map((b) => b.id).join()})`);
  assert(clothBodies.every((b) => b.tag.id === "p-cloth" && b.material.kind === "fabric" && b.material.colour === "#4b3a6e"), "…each a fabric in the variant's swatch when nothing says otherwise, tagged by the cover placement");
  const [sheetBody, bandBody, skirtBody] = clothBodies;
  const sheet = sheetBody.parts[0];
  assert(sheetBody.parts.length === 1 && sheet.shape === "extrude" && near(sheet.at.z + sheet.h, 750), "the top: a sheet over the table at the table height");
  const band = bandBody.parts[0];
  assert(band.shape === "drape" && near(band.at.z, 750 - CONTOUR_HEIGHT_MM) && near(band.h, CONTOUR_HEIGHT_MM) && band.foldDepthMm === 0 && band.flareMm === 0 && !band.foot, "the קונטור: a straight band 8 cm deep hanging from the rim");
  const fall = skirtBody.parts[0];
  assert(fall.shape === "drape" && near(fall.at.z, 0) && near(fall.h, 750 - CONTOUR_HEIGHT_MM), "the skirt: from the bottom of the קונטור to the floor");
  const rimR = fall.shape === "drape" ? Math.max(...fall.outline.map((q) => Math.hypot(q.x, q.y))) : 0;
  assert(near(rimR, 900 + CLOTH_DROP_MM, 2), `…leaving the rim CLOTH_DROP_MM past the top (${Math.round(rimR)})`);
  assert(fall.shape === "drape" && fall.foldDepthMm! > 0 && fall.flareMm === 0, "…folding as it falls, no outward flare on a taper");
  const footR = fall.shape === "drape" && fall.foot ? fall.foot.map((q) => Math.hypot(q.x, q.y)) : [];
  assert(footR.length > 8 && footR.every((r) => near(r, 900 - SKIRT_INSET_MM, 3)), `…meeting the floor 75 cm inside a ⌀180's outline (${Math.min(...footR).toFixed(0)}–${Math.max(...footR).toFixed(0)})`);

  // Chairs pushed in sit under the edge without passing through the skirt: at the seat's height, the
  // skirt (its folds at their deepest) is further in than the front of every seat.
  const skirtClears = (skirt: Part, at: { x: number; y: number }, seats: { at: { x: number; y: number }; rotationDeg: number; mirrored?: boolean }[], depthMm: number, seatZ: number): number => {
    if (skirt.shape !== "drape" || !skirt.foot) return -Infinity;
    const t = 1 - seatZ / skirt.h;
    const turn = skirtTurnShare(skirt.h);
    const fold = CLOTH_FOLD_DEPTH_MM * Math.pow(t, 1.3);
    let worst = Infinity;
    for (const seat of seats) {
      // The seat's front edge, in the table's frame: its centre less half its depth toward the table.
      const front = applyTransform(transform(vec3(0, 0, 0), seat.rotationDeg, !!seat.mirrored), vec3(0, 1, 0));
      const edge = { x: seat.at.x - at.x + (front.x * depthMm) / 2, y: seat.at.y - at.y + (front.y * depthMm) / 2 };
      // The skirt's rim point nearest that edge, where it falls to at the seat's height.
      const rim = nearestOnLoop(edge, skirt.outline);
      const there = skirtAt(rim, nearestOnLoop(rim, skirt.foot), t, turn);
      // How far the seat's edge is OUTSIDE the skirt there, along the seat's own front (+ = clear).
      worst = Math.min(worst, -((edge.x - there.x) * front.x + (edge.y - there.y) * front.y) - fold);
    }
    return worst;
  };
  const roundClear = skirtClears(fall, { x: 5000, y: 5000 }, chairs[0].instances, 500, 450);
  assert(roundClear > 50, `chairs at a ⌀180 slide in under the edge clear of the skirt (${roundClear.toFixed(0)}mm to spare)`);

  // Gathered and fringed (./cloth-trim.ts): bodies of their own, all of them still the cloth's.
  const worn = (cloth: Placement["cloth"]): string => {
    const c = new SceneCollector();
    tableNodes({ doc: { ...doc, placements: [{ ...onTable("p-cloth", "cloth-plum", "t1"), cloth }] }, author: true }, c, () => 0);
    return c.nodes().filter(isBody).filter((b) => b.tag.type === "cloth").map((b) => b.id.split(":")[0]).join();
  };
  const bareCloth = { contour: { on: false }, skirt: { on: false } };
  assert(worn(bareCloth) === "cloth,cloth-skirt", `a plain cloth has neither folds nor fringe (${worn(bareCloth)})`);
  const dressed = worn({ ...bareCloth, top: { gathered: true, colour2: "#7d564c" }, fringe: { on: true } });
  assert(dressed === "cloth-first,cloth-second,cloth-cord,cloth-fringe,cloth-skirt", `a gathered top is its two tones, a fringe its cord and its strands (${dressed})`);

  const candles = bodies.filter((b) => b.id === "p-c1" || b.id === "p-c2");
  assert(candles.length === 2, `the two candlesticks are two bodies (got ${candles.length})`);
  for (const c of candles) {
    assert(c.tag.type === "item" && near(c.instances[0].at.z, 750), "a candlestick stands on the top face, at the table height");
    const d = Math.hypot(c.instances[0].at.x - 5000, c.instances[0].at.y - 5000);
    assert(d < 900, "…inside the table's rim, where dressingSpots put it");
  }
  assert(candles[0].instances[0].at.x !== candles[1].instances[0].at.x || candles[0].instances[0].at.y !== candles[1].instances[0].at.y, "…and not on the same spot");

  const labels = nodes.filter(isLabel);
  assert(labels.length === 0, "no table number floats over a table, even for the author");
  const quiet = new SceneCollector();
  tableNodes({ doc, author: false }, quiet, () => 0);
  assert(!quiet.nodes().some((n) => n.kind === "label"), "…and the client sees no label");

  // Two rectangles pushed into a head table: one ring, the block's; four legs each; one number.
  const block: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [
      { id: "a", type: "rect", number: 3, position: { x: 10000, y: 5000 }, rotation: 0, seats: 8, variantId: "tbl-rect", groupId: "g1" },
      { id: "b", type: "rect", number: 4, position: { x: 12400, y: 5000 }, rotation: 0, seats: 8, variantId: "tbl-rect", groupId: "g1" },
    ],
    placements: [onTable("p-c3", "candle", "a")],
    groups: [{ id: "g1", number: 2 }],
  };
  const out2 = new SceneCollector();
  tableNodes({ doc: block, author: true }, out2, () => 0);
  const nodes2 = out2.nodes();
  const bodies2 = nodes2.filter(isBody);
  const ring = bodies2.filter((n) => n.tag.type === "chair");
  assert(ring.length === 1 && ring[0].instances.length === 16, `a block's chairs are one ring of what its members seat (got ${ring.map((r) => r.instances.length).join("+") || 0})`);
  assert(ring[0].tag.id === "g1", "…tagged with the group");
  const seam = ring[0].instances.filter((i) => Math.abs(i.at.x - 11200) < 300 && Math.abs(i.at.y - 5000) < 500);
  assert(seam.length === 0, "no chair sits in the seam between the two tables");
  const rects = bodies2.filter((n) => n.tag.type === "table");
  assert(rects.length === 2 && rects.every((r) => r.parts.filter((p) => p.shape === "box").length === 4), "a long table stands on four legs");
  const leg = rects[0].parts.find((p) => p.shape === "box");
  assert(!!leg && leg.shape === "box" && near(Math.abs(leg.at.x), 1200 - LEG_INSET_MM - LEG_MM / 2) && near(Math.abs(leg.at.y), 600 - LEG_INSET_MM - LEG_MM / 2) && near(leg.h, 720), "…inset 80 from the corners, up to the top's underside");
  const labels2 = nodes2.filter(isLabel);
  assert(labels2.length === 0, "…nor over a block");
  const candle3 = bodies2.find((n) => n.id === "p-c3");
  assert(!!candle3 && near(candle3.instances[0].at.z, 750) && near(candle3.instances[0].at.x, 11200, 1), "a lone item on an auto-laid block stands on the block's middle — the seam — at the top height");

  // THE BLOCK'S ONE CLOTH (EVE-131): the same head table dressed alike wears ONE cloth over its
  // 480×120 outline — one sheet, one fall round the outside, none down the seam — tagged by the first
  // member's cover; each table keeps its own cover (packing, the quote).
  const dressedBlock: DesignDocumentContent = { ...block, placements: [onTable("p-ca", "cloth-plum", "a"), onTable("p-cb", "cloth-plum", "b")] };
  const out3 = new SceneCollector();
  tableNodes({ doc: dressedBlock, author: true }, out3, () => 0);
  const tops = (o: SceneCollector) => o.nodes().filter(isBody).filter((n) => n.tag.type === "cloth" && n.id.startsWith("cloth:"));
  const cloths3 = tops(out3);
  assert(cloths3.length === 1 && cloths3[0].id === "cloth:block:g1" && cloths3[0].tag.id === "p-ca", `a block dressed alike wears ONE cloth (got ${cloths3.map((c) => c.id).join(", ")})`);
  const blockSkirt = out3.nodes().filter(isBody).find((n) => n.id === "cloth-skirt:block:g1");
  const blockFall = blockSkirt?.parts.find((q) => q.shape === "drape");
  const blockRim = blockFall?.shape === "drape" ? polySize(blockFall.outline) : { w: 0, h: 0 };
  assert(near(blockRim.w, 4800 + 2 * CLOTH_DROP_MM, 1) && near(blockRim.h, 1200 + 2 * CLOTH_DROP_MM, 1), `…its fall round the block's outside only (${blockRim.w.toFixed(0)}×${blockRim.h.toFixed(0)})`);
  const blockAt = cloths3[0].instances[0].at;
  assert(near(blockAt.x, 11200, 1) && near(blockAt.y, 5000, 1) && near(blockAt.z, 0), "…centred on the block");
  // Two shades on one block: a cloth each, as before.
  const mixed: DesignDocumentContent = { ...block, placements: [onTable("p-ca", "cloth-plum", "a"), onTable("p-cb", "cloth", "b")] };
  const out4 = new SceneCollector();
  tableNodes({ doc: mixed, author: true }, out4, () => 0);
  const cloths4 = tops(out4);
  assert(cloths4.length === 2 && cloths4.every((c) => !c.id.startsWith("cloth:block:")), "a block in two cloths wears a cloth per table");
  // On two floors (one table on a stage): a cloth each — one sheet would float over the lower one.
  const out5 = new SceneCollector();
  tableNodes({ doc: dressedBlock, author: true }, out5, (id) => (id === "a" ? 400 : 0));
  assert(tops(out5).length === 2, "a block on two floors wears a cloth per table");
  // At two heights (a bar table against a dining one): a cloth each, for the same reason (PR #75 review).
  const twoHeights: DesignDocumentContent = { ...dressedBlock, tables: dressedBlock.tables.map((t) => (t.id === "b" ? { ...t, variantId: "tbl-rect-tall" } : t)) };
  const out6 = new SceneCollector();
  tableNodes({ doc: twoHeights, author: true }, out6, () => 0);
  const cloths6 = tops(out6);
  assert(cloths6.length === 2 && cloths6.every((c) => !c.id.startsWith("cloth:block:")), "a block at two heights wears a cloth per table");
  // Tables whose rows build a body of their own (a raised tier): each is draped as its own top
  // (`own.rest`), and one sheet over the outline would run through the tiers — a cloth each (PR #75 review).
  const tieredBlock: DesignDocumentContent = { ...dressedBlock, tables: dressedBlock.tables.map((t) => ({ ...t, variantId: "tbl-rect-tier" })) };
  const out8 = new SceneCollector();
  tableNodes({ doc: tieredBlock, author: true }, out8, () => 0);
  const cloths8 = tops(out8);
  assert(cloths8.length === 2 && cloths8.every((c) => !c.id.startsWith("cloth:block:")), `a block of tables with bodies of their own wears a cloth per table (got ${cloths8.map((c) => c.id).join(", ")})`);
  // An L of three (PR #75 review): ONE cloth whose fall follows the L — the shaped path through
  // clothParts/offsetOutline, not a box round it.
  const ellDoc: DesignDocumentContent = {
    calibration: { mmPerUnit: 1 },
    tables: [
      { id: "a", type: "rect", number: 3, position: { x: -1200, y: 0 }, rotation: 0, seats: 8, variantId: "tbl-rect", groupId: "g1" },
      { id: "b", type: "rect", number: 4, position: { x: 1200, y: 0 }, rotation: 0, seats: 8, variantId: "tbl-rect", groupId: "g1" },
      { id: "c", type: "rect", number: 5, position: { x: 1800, y: 1800 }, rotation: 90, seats: 8, variantId: "tbl-rect", groupId: "g1" },
    ],
    placements: [onTable("p-ca", "cloth-plum", "a"), onTable("p-cb", "cloth-plum", "b"), onTable("p-cc", "cloth-plum", "c")],
    groups: [{ id: "g1", number: 2 }],
  };
  const out7 = new SceneCollector();
  tableNodes({ doc: ellDoc, author: true }, out7, () => 0);
  const cloths7 = tops(out7);
  assert(cloths7.length === 1 && cloths7[0].id === "cloth:block:g1", `an L dressed alike wears ONE cloth (got ${cloths7.length})`);
  const ellFall = out7.nodes().filter(isBody).find((n) => n.id === "cloth-skirt:block:g1")?.parts.find((q) => q.shape === "drape");
  assert(ellFall?.shape === "drape", "…with a fall");
  // In the room: the L's rim, every point the drop off the L — so none stands in the hollow of the L
  // (x < 1200, y > 600 + drop), where a box round it would put a fall.
  const ellAt = cloths7[0].instances[0];
  const rimRoom = ellFall!.shape === "drape" ? ellFall!.outline.map((q) => applyTransform(ellAt, vec3(q.x, q.y, 0))) : [];
  const ellSize = ellFall!.shape === "drape" ? polySize(ellFall!.outline) : { w: 0, h: 0 };
  assert(near(ellSize.w, 4800 + 2 * CLOTH_DROP_MM, 1) && near(ellSize.h, 3600 + 2 * CLOTH_DROP_MM, 1), `…its rim the L's box grown by the drop (${ellSize.w.toFixed(0)}×${ellSize.h.toFixed(0)})`);
  assert(!rimRoom.some((q) => q.x < 1200 - CLOTH_DROP_MM - 1 && q.y > 600 + CLOTH_DROP_MM + 1), "…and none of it out in the hollow of the L");
  assert(rimRoom.some((q) => near(q.x, 1200 - CLOTH_DROP_MM, 2) && q.y > 1500), "…its inner side the drop off the L's leg");

  // The L's skirt meets the floor inside the L — none of its floor line out in the L's hollow either.
  const ellFoot = ellFall!.shape === "drape" && ellFall!.foot ? ellFall!.foot.map((q) => applyTransform(ellAt, vec3(q.x, q.y, 0))) : [];
  assert(ellFoot.length >= 6 && !ellFoot.some((q) => q.x < 1200 - 1 && q.y > 600 + 1), "…and its skirt's floor line inside the L, not in its hollow");

  // A cloth on a rectangle: the outline grown by the drop, rounded at the corners; the skirt under it.
  const rectCloth = clothParts({ kind: "rect", widthMm: 2400, depthMm: 1200 }, 750, CONTOUR_HEIGHT_MM, SKIRT_INSET_MM);
  assert(rectCloth.length === 3 && rectCloth[0].shape === "extrude" && rectCloth[1].shape === "drape" && rectCloth[2].shape === "drape", "a rectangle's cloth is a sheet over the top, a קונטור and a skirt");
  const fallR = rectCloth[2];
  assert(fallR.shape === "drape" && near(fallR.at.z, 0) && near(fallR.h, 750 - CONTOUR_HEIGHT_MM), "…the skirt from the floor to the bottom of the קונטור");
  // 120 deep is less than twice 75 cm: the inset is CLAMPED, the floor line a thin loop along the
  // middle that never crosses itself or the centre.
  const footRect = fallR.shape === "drape" && fallR.foot ? polySize(fallR.foot) : { w: 0, h: 0 };
  assert(footRect.h > 0 && footRect.h < 300 && near(footRect.w - footRect.h, 1200, 2), `…its 75 cm inset clamped on a 120-deep table, the same inset from every side (${footRect.w.toFixed(0)}×${footRect.h.toFixed(0)})`);
  // A straight skirt (inset 0) is the old fall: no floor line, flaring at the hem; no קונטור = one fall.
  const straight = clothBuild({ kind: "circle", diameterMm: 1800 }, 750, 0, 0);
  assert(straight.contour.length === 0 && straight.skirt.length === 1 && straight.skirt[0].shape === "drape" && !straight.skirt[0].foot && straight.skirt[0].flareMm! > 0 && near(straight.skirt[0].h, 750), "inset 0, קונטור 0: the cloth that fell straight to the floor before EVE-130");
  // A small table holds the inset to what fits: ⌀60 with 75 cm in is a floor line round its middle.
  const small = clothBuild({ kind: "circle", diameterMm: 600 }, 750, CONTOUR_HEIGHT_MM, SKIRT_INSET_MM).skirt[0];
  assert(JSON.stringify(clothParts({ kind: "circle", diameterMm: 1800 }, 750)) === JSON.stringify([...straight.top, ...straight.skirt]), "no sizes given: the plain cloth");
  const smallR = small.shape === "drape" && small.foot ? small.foot.map((q) => Math.hypot(q.x, q.y)) : [];
  assert(smallR.length > 8 && smallR.every((r) => r > 20 && r < 80), `…a ⌀60's skirt clamped, its floor line a small ring round the centre (${smallR.length ? Math.min(...smallR).toFixed(0) : "none"})`);

  // A cloth with nothing turned on (the default): its top and the straight fall, in the top's fabric.
  {
    const plain: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [{ id: "q", type: "round", number: 1, position: { x: 0, y: 0 }, rotation: 0, seats: 10, variantId: "tbl-round" }], placements: [onTable("p-q", "cloth-bare", "q")] };
    const o = new SceneCollector();
    tableNodes({ doc: plain, author: true }, o, () => 0);
    const cb = o.nodes().filter(isBody).filter((b) => b.tag.type === "cloth");
    assert(cb.map((b) => b.id).join() === "cloth:p-q,cloth-skirt:p-q", `a plain cloth is its top and its fall, no קונטור (got ${cb.map((b) => b.id).join()})`);
    const fallQ = cb[1].parts[0];
    assert(fallQ.shape === "drape" && !fallQ.foot && fallQ.flareMm! > 0 && near(fallQ.h, 750) && cb[1].material.colour === "#ffffff", "…falling straight from the rim, flaring at the hem, in the cloth's own colour");
  }

  // Chairs at a 240×120 slide in clear of its (clamped) skirt too, and at a block's.
  {
    const lone: DesignDocumentContent = { calibration: { mmPerUnit: 1 }, tables: [{ id: "r", type: "rect", number: 1, position: { x: 0, y: 0 }, rotation: 0, seats: 8, variantId: "tbl-rect" }], placements: [onTable("p-r", "cloth-plum", "r")] };
    const o = new SceneCollector();
    tableNodes({ doc: lone, author: true }, o, () => 0);
    const ob = o.nodes().filter(isBody);
    const skirt = ob.find((b) => b.id === "cloth-skirt:p-r")!.parts[0];
    const ring = ob.find((b) => b.tag.type === "chair")!;
    const clear = skirtClears(skirt, { x: 0, y: 0 }, ring.instances, 500, 450);
    assert(clear > 20, `chairs at a 240×120 slide in clear of the skirt (${clear.toFixed(0)}mm to spare)`);
    const blockRing = out3.nodes().filter(isBody).find((b) => b.tag.type === "chair")!;
    const blockAtXY = cloths3[0].instances[0].at;
    const blockClear = skirtClears(blockFall!, blockAtXY, blockRing.instances, 500, 450);
    assert(blockClear > 20, `…and at a block's one cloth (${blockClear.toFixed(0)}mm to spare)`);
  }
  const rimSize = fallR.shape === "drape" ? polySize(fallR.outline) : { w: 0, h: 0 };
  assert(near(rimSize.w, 2400 + 2 * CLOTH_DROP_MM) && near(rimSize.h, 1200 + 2 * CLOTH_DROP_MM), "…its rim the top grown by the drop all round");
  // Every point of the rim is exactly the drop from the top's edge — a mitred corner would stand
  // √2 times that out at the diagonal.
  const reach = fallR.shape === "drape" ? fallR.outline.reduce((m, p) => Math.max(m, Math.hypot(Math.max(Math.abs(p.x) - 1200, 0), Math.max(Math.abs(p.y) - 600, 0))), 0) : 0;
  assert(near(reach, CLOTH_DROP_MM, 0.5) && fallR.shape === "drape" && fallR.outline.length > 8, "…with corners rounded at the drop, not mitred");

  // A hollow ח (a notch): the concave corners mitre, the convex ones round.
  const notch = offsetOutline({ outline: [{ x: -1000, y: -500 }, { x: 1000, y: -500 }, { x: 1000, y: 500 }, { x: 300, y: 500 }, { x: 300, y: 0 }, { x: -300, y: 0 }, { x: -300, y: 500 }, { x: -1000, y: 500 }] }, 90);
  assert(notch.some((p) => near(p.x, 210) && near(p.y, 90)), "a concave corner of a ח moves to its mitre, 90 in from both sides");
  assert(!notch.some((p) => p.y > 590.5), "nothing grows further than the drop past the shape");

  // itemContextOf: the canvas's colour rule, the count, the style.
  const ctx = itemContextOf(onTable("x", "candle", "t1"), candle, resolve("candle"), { kind: "rect", widthMm: 300, depthMm: 300 }, false);
  assert(ctx.count === 5 && ctx.tone === DEFAULT_TONE.candlestick.toLowerCase() && ctx.heightMm === 600 && !ctx.flowers, "a candlestick's context: its arms, the kind's tone when it has no shade, its height");
  const chairCtx = itemContextOf(onTable("y", "chair-ivory", "t1"), chair, resolve("chair-ivory"), { kind: "rect", widthMm: 450, depthMm: 500 }, false);
  assert(chairCtx.tone === "#f7f6fc" && chairCtx.chairStyle === "chiavari", "a chair's context: its variant's swatch and its style");

  // A table with its OWN place setting (EVE-132) lays its pieces at every place, the illustration
  // not at all — and does so even with the illustration switched off; a block shares one setting.
  {
    const plate: Product = { id: "plate", name: "צלחת ראשונה", category: "plates", layer: "table", dimensions: { diameterMm: 270, heightMm: 25 }, categoryFields: {}, styleTags: [], variants: [] };
    const knife: Product = { id: "knife", name: "סכין", category: "cutlery", layer: "table", dimensions: { widthMm: 20, depthMm: 230, heightMm: 5 }, categoryFields: {}, styleTags: [], variants: [], appearance: { shape: "rect", content: "none", symbolStyle: "knife" } };
    primeCatalog([round, rect, chair, cloth, candle, plate, knife]);
    const setting = { pieces: [{ id: "s1", variantId: "plate", x: 0, y: 150, rotationDeg: 0 }, { id: "s2", variantId: "knife", x: 170, y: 150, rotationDeg: 0 }] };
    const kinds = (o: SceneCollector) => o.nodes().filter(isBody).filter((b) => b.tag.type === "tableware");
    for (const tableware of [true, false]) {
      const dressed: DesignDocumentContent = { ...doc, tables: [{ ...doc.tables[0], setting }] };
      const o = new SceneCollector();
      tableNodes({ doc: dressed, author: true, settings: { tableware } }, o, () => 0);
      const ware = kinds(o);
      assert(!ware.some((b) => b.id.includes("tableware:setting")), `a table with its own setting draws no illustration (tableware ${tableware})`);
      const pl = ware.find((b) => b.id.includes("setting:plate"));
      const kn = ware.find((b) => b.id.includes("setting:knife"));
      assert(!!pl && !!kn && pl.instances.length === 10 && kn.instances.length === 10, `…but its plate and knife at each of the ten places (tableware ${tableware}; got ${ware.map((b) => `${b.id}×${b.instances.length}`).join(", ")})`);
      assert(pl!.instances.every((i) => near(i.at.z, 750) && Math.hypot(i.at.x - 5000, i.at.y - 5000) < 900), "…on the top, inside its rim");
    }
    const plain = new SceneCollector();
    tableNodes({ doc, author: true }, plain, () => 0);
    assert(kinds(plain).some((b) => b.id.includes("tableware:setting")), "a table with no setting keeps the illustration");
    const blockDressed: DesignDocumentContent = { ...block, tables: block.tables.map((t, i) => (i === 1 ? { ...t, setting } : t)) };
    const ob = new SceneCollector();
    tableNodes({ doc: blockDressed, author: true }, ob, () => 0);
    // (Its places straddle a cell's edge at x 12000: one body per cell, so count across them.)
    const bp = kinds(ob).filter((b) => b.id.includes("setting:plate")).reduce((n, b) => n + b.instances.length, 0);
    assert(bp === 16, `a block's setting is laid at every place of its ring, once (got ${bp})`);

    // EVE-203: a table at a height of its own builds its top THERE — the cloth's sheet, its skirt,
    // what stands on it and its place settings with it.
    const bar: DesignDocumentContent = { ...doc, tables: [{ ...doc.tables[0], heightMm: 1050, setting }] };
    const oh = new SceneCollector();
    tableNodes({ doc: bar, author: true }, oh, () => 0);
    const hb = oh.nodes().filter(isBody);
    const hTop = hb.find((b) => b.tag.type === "table")?.parts.find((q) => q.shape === "extrude");
    assert(!!hTop && near(hTop.at.z, 1020) && near(hTop.h, 30 - CLOTH_THICK_MM), `a table at its own 105 cm builds its top from 1020, its face at 1050 (got ${hTop?.at.z})`);
    const hSheet = hb.find((b) => b.id === "cloth:p-cloth")?.parts[0];
    assert(!!hSheet && hSheet.shape === "extrude" && near(hSheet.at.z + hSheet.h, 1050), "…its cloth's sheet over it at 1050");
    const hFall = hb.find((b) => b.id === "cloth-skirt:p-cloth")?.parts[0];
    assert(!!hFall && hFall.shape === "drape" && near(hFall.at.z, 0) && near(hFall.h, 1050 - CONTOUR_HEIGHT_MM), "…its skirt from the קונטור down to the floor");
    const hCandles = hb.filter((b) => b.id === "p-c1" || b.id === "p-c2");
    assert(hCandles.length === 2 && hCandles.every((c) => near(c.instances[0].at.z, 1050)), "…what stands on it, on its top");
    const hPlates = kinds(oh).filter((b) => b.id.includes("setting:plate")).flatMap((b) => b.instances);
    assert(hPlates.length === 10 && hPlates.every((i) => near(i.at.z, 1050)), `…and its place settings at every seat, on its top (got ${hPlates.map((i) => i.at.z).join(",")})`);
    // Unset is the row's, exactly as before.
    const o0 = new SceneCollector();
    tableNodes({ doc: { ...doc, tables: [{ ...doc.tables[0], setting }] }, author: true }, o0, () => 0);
    assert(kinds(o0).filter((b) => b.id.includes("setting:plate")).flatMap((b) => b.instances).every((i) => near(i.at.z, 750)), "a table with no height of its own: its row's, as before");

    // A block whose tables stand at different heights: each keeps its own top, wears its own cloth,
    // and each place of the block's setting lies on the table it is laid at.
    const twoTall: DesignDocumentContent = {
      ...block,
      tables: block.tables.map((t) => (t.id === "b" ? { ...t, heightMm: 1050, setting } : { ...t, setting })),
      placements: [onTable("p-ca", "cloth-plum", "a"), onTable("p-cb", "cloth-plum", "b")],
    };
    const ot = new SceneCollector();
    tableNodes({ doc: twoTall, author: true }, ot, () => 0);
    const tb = ot.nodes().filter(isBody);
    const topZ = (id: string) => {
      const q = tb.find((b) => b.id === `table:${id}`)?.parts.find((x) => x.shape === "extrude");
      return q ? q.at.z + 30 : NaN;
    };
    assert(near(topZ("a"), 750) && near(topZ("b"), 1050), `each table of a block keeps its own height (a ${topZ("a")}, b ${topZ("b")})`);
    assert(!tb.some((b) => b.id.startsWith("cloth:block:")) && tb.filter((b) => b.id === "cloth:p-ca" || b.id === "cloth:p-cb").length === 2, "…a block at two heights wears a cloth per table");
    const tPlates = kinds(ot).filter((b) => b.id.includes("setting:plate")).flatMap((b) => b.instances);
    const onA = tPlates.filter((i) => i.at.x < 11200);
    const onB = tPlates.filter((i) => i.at.x > 11200);
    assert(tPlates.length === 16 && onA.length > 0 && onB.length > 0, `…its setting at all 16 places (got ${tPlates.length})`);
    assert(onA.every((i) => near(i.at.z, 750)) && onB.every((i) => near(i.at.z, 1050)), `…each place on its own table's top (a ${[...new Set(onA.map((i) => i.at.z))]}, b ${[...new Set(onB.map((i) => i.at.z))]})`);
    // …and the illustration, on a block with no setting of its own, the same.
    const oi = new SceneCollector();
    tableNodes({ doc: { ...block, tables: block.tables.map((t) => (t.id === "b" ? { ...t, heightMm: 1050 } : t)) }, author: true }, oi, () => 0);
    const ill = kinds(oi).filter((b) => b.id.includes("tableware:setting")).flatMap((b) => b.instances);
    assert(ill.length > 0 && ill.every((i) => near(i.at.z, i.at.x < 11200 ? 750 : 1050)), `…the illustrated places too (got ${ill.map((i) => `${Math.round(i.at.x)}@${i.at.z}`).join(" ")})`);
    // A place probed off every top (the gap between two rounds) takes the NEAREST table's, never the
    // tallest's (#168 review): ⌀180 rounds at x 5000 and 7000 leave a gap from 5900 to 6100.
    const rounds = [
      { id: "r1", type: "round", number: 1, position: { x: 5000, y: 5000 }, rotation: 0, variantId: "tbl-round", groupId: "g2" },
      { id: "r2", type: "round", number: 2, position: { x: 7000, y: 5000 }, rotation: 0, variantId: "tbl-round", groupId: "g2", heightMm: 1050 },
    ];
    const topAt = blockTopAt(rounds, 0);
    assert(!!topAt && topAt({ x: 5000, y: 5000 }) === 750 && topAt({ x: 7000, y: 5000 }) === 1050, "on a top: that table's height");
    assert(topAt!({ x: 5950, y: 5000 }) === 750 && topAt!({ x: 6050, y: 5000 }) === 1050, `in the gap: the nearest table's (got ${topAt!({ x: 5950, y: 5000 })}, ${topAt!({ x: 6050, y: 5000 })})`);
    assert(blockTopAt(rounds.map((r) => ({ ...r, heightMm: undefined })), 0) === null, "a block at one height: no per-place lookup at all");
  }
  // EVE-133: a cloth row's own picture is laid on the cloth in the room; none = its colour alone.
  {
    const pic = { url: "https://example.test/damask.jpg", fit: "tile" as const, tileMm: 400 };
    const of = (product: Product | undefined) => clothLookMaterial(clothFabric(product, "#eeeeee", "#000000"));
    const cloth = of({ appearance: { textureImage: pic } } as unknown as Product);
    assert(cloth.kind === "fabric" && cloth.colour === "#eeeeee" && cloth.image?.url === pic.url && cloth.image.tileMm === 400, "a cloth row's picture: laid on the fabric at its repeat");
    const plain = of(undefined);
    assert(plain.image === undefined && plain.texture === undefined && plain.kind === "fabric", "a cloth with no picture: its colour, as before");
    const marble = of({ appearance: { texture: "marble" } } as unknown as Product);
    const both = of({ appearance: { texture: "marble", textureImage: pic } } as unknown as Product);
    assert(marble.texture === "marble" && !marble.image && both.image?.url === pic.url && !both.texture, "…a built-in texture is laid as a rug's is, and a picture wins over it (PR #79 review)");
  }

  // EVE-210: a spread draws EVERY copy in the room, each where the plan lays it, one tag for all.
  for (const [kind, count] of [["scatter", 16], ["groups", 16], ["line", 3]] as const) {
    const spreadDoc: DesignDocumentContent = {
      ...doc,
      placements: [{ ...onTable("p-spread", "candle", "t1"), quantity: count, spread: { kind } }],
    };
    const so = new SceneCollector();
    tableNodes({ doc: spreadDoc, author: true }, so, () => 0);
    const copies = so.nodes().filter(isBody).filter((b) => b.tag.id === "p-spread").flatMap((b) => b.instances);
    const spots = new Set(copies.map((i) => `${Math.round(i.at.x)},${Math.round(i.at.y)}`));
    assert(spots.size === count, `${kind} ×${count}: every copy is drawn in the room, each in its own place (got ${spots.size} places)`);
    assert(copies.every((i) => Math.hypot(i.at.x - 5000, i.at.y - 5000) < 900), `${kind}: every copy stands on the top`);
  }

  console.log("scene tables ok");
}
