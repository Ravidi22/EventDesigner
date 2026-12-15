// npm run check:cut-edit — the self-check of ./cut-edit.ts (a chair's seat and back edited: board S4, plan
// docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 8, rulings T5-c and T8-a), kept beside it so
// it never ships in the browser bundle (EVE-54).
import { addedHole, cutShapeOf, cutTake, holeName, kept, OPENING_SHARE, pickedOwn, pickedTile, withEdge, withFill, withHole, withOutline, withoutHole, withThickness } from "./cut-edit";
import { movedPoint, outlineBox } from "./cut-outline";
import { cleanForms, cutGallery, formWords, OPENINGS_MAX, type PartForm } from "./part-forms";
import { insideOutline, type Outline } from "./stones";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const json = (v: unknown) => JSON.stringify(v);
const xy = (x: number, y: number) => ({ x, y });
const tile = (key: "seat" | "back", k: string) => cutGallery("chair", key).find((p) => p.key === k)!;
const BACK = { w: 420, h: 400 };

console.log("check:cut-edit");

// ── what a part is now, and its first edit written EXPLICITLY (T5-c) ──
{
  const plain = cutShapeOf("chair", "seat", undefined, false);
  assert(plain.asBuilt && !plain.drawn && plain.openings.length === 0 && plain.outline.points.length === 4, "no form: the part as built — the unit box, no openings");
  const round = cutShapeOf("chair", "seat", undefined, true);
  assert(round.asBuilt && json(round.outline.points) === json(tile("seat", "round").outline), "…a round one as built is the gallery's circle");

  const e1 = withEdge("chair", "seat", undefined, plain, "rounded");
  assert(e1.preset === "square" && !e1.outline && json(e1.openings) === "[]" && e1.edge === "rounded", `a square seat's first edit writes its tile, "ריבוע", and no openings (${json(e1)})`);
  const e2 = withEdge("chair", "seat", undefined, round, "carved");
  assert(e2.preset === "round" && !e2.outline, `a round seat's first edit writes "עגול" (${json(e2)})`);
  const e3 = withEdge("chair", "back", undefined, cutShapeOf("chair", "back", undefined, true), "rounded");
  assert(!e3.preset && e3.outline?.length === 4 && e3.edgeCurves?.every(Boolean) === true, "a round back as built (a disc: no back tile is round) is written as its drawn circle");
  const back = withEdge("chair", "back", undefined, cutShapeOf("chair", "back", undefined, false), "straight");
  assert(back.preset === "rect" && json(back.openings) === "[]", `a back as built is written "מלבן" (${json(back)})`);

  // A ladder's slots come with its tile until the form states its own — the first edit states them.
  const ladder = cutShapeOf("chair", "back", { preset: "ladder" }, false);
  const thick = withThickness("chair", "back", { preset: "ladder" }, ladder, 2.5)!;
  assert(thick.openings?.length === 4 && thick.thicknessMm === 25, "a ladder's thickness typed (2.5 ס״מ → 25 מ״מ) writes its four slots too");
  assert(withThickness("chair", "back", undefined, ladder, 0.1)!.thicknessMm === 5 && withThickness("chair", "back", undefined, ladder, 4.26)!.thicknessMm === 43, "a thickness is whole mm, held to 5–200");
  assert(withThickness("chair", "back", undefined, ladder, NaN) === null, "…and NaN is refused");
}

// ── INSIDE (T8-a) ──
{
  // An as-built round seat holding an opening at its corner — outside the circle (Task 5's gap).
  const corner: Outline = { points: [xy(0.02, 0.02), xy(0.1, 0.02), xy(0.1, 0.1), xy(0.02, 0.1)], curves: [null, null, null, null] };
  const form: PartForm = { openings: [{ outline: corner.points, fill: "cane" }] };
  const shape = cutShapeOf("chair", "seat", form, true);
  const out = withEdge("chair", "seat", form, shape, "rounded");
  assert(out.preset === "round" && json(out.openings) === "[]", "writing an as-built round seat explicitly drops an opening outside its circle");

  // A medallion back with a cane opening in its middle.
  const med = tile("back", "medallion");
  const added = addedHole("chair", "back", { preset: "medallion" }, cutShapeOf("chair", "back", { preset: "medallion" }, false), BACK)!;
  assert(!!added && added.index === 0 && added.form.openings?.length === 1 && added.form.openings[0].fill === "empty", "+ פתח: one empty opening");
  const caned = withFill("chair", "back", added.form, cutShapeOf("chair", "back", added.form, false), 0, "cane")!;
  assert(caned.openings![0].fill === "cane" && caned.preset === "medallion", "its fill: קש");
  assert(formWords("chair", "back", caned) === "מדליון · פתח אחד", `in words: "מדליון · פתח אחד" (${formWords("chair", "back", caned)})`);
  const s = cutShapeOf("chair", "back", caned, false);
  const ob = outlineBox(s.openings[0].outline);
  const side = OPENING_SHARE * Math.min(BACK.w, BACK.h);
  assert(Math.abs((ob.maxY - ob.minY) * BACK.h - side) < 0.5 && Math.abs((ob.minY + ob.maxY) / 2 - 0.5) < 0.01, `the opening is ${OPENING_SHARE * 100} % of the smaller side, at the middle`);
  assert(holeName(s.openings[0].outline, BACK) === "אליפסה", "an opened opening is an אליפסה");
  // A small one, stored to a thousandth of the part, is still the tile it was opened as.
  const tiny = addedHole("chair", "back", { preset: "rect" }, cutShapeOf("chair", "back", { preset: "rect" }, false), { w: 450, h: 300 }, xy(0.5, 0.2))!;
  const stored = cleanForms("chair", { back: tiny.form })!.back!;
  assert(holeName(cutShapeOf("chair", "back", stored, false).openings[0].outline, { w: 450, h: 300 }) === "אליפסה", "…a small one rounded as a save stores it is still an אליפסה");

  // The outline pulled in over the opening: refused.
  const top = s.outline.points.findIndex((p) => p.y === Math.max(...s.outline.points.map((q) => q.y)));
  const squeezed = movedPoint(s.outline, top, xy(0.5, 0.52));
  assert(squeezed !== s.outline && withOutline("chair", "back", caned, s, squeezed) === null, "an outline edit that would leave the opening outside is refused");
  const fine = movedPoint(s.outline, top, xy(0.5, 0.95));
  const reshaped = withOutline("chair", "back", caned, s, fine)!;
  assert(!!reshaped && reshaped.outline?.length === 4 && reshaped.preset === "medallion" && reshaped.openings?.length === 1, "…one that keeps it inside is written as a drawing, its preset kept, its opening with it");
  assert(formWords("chair", "back", reshaped) === "משלכם · 4 נקודות · פתח אחד", `…"משלכם · 4 נקודות · פתח אחד" (${formWords("chair", "back", reshaped)})`);

  // The opening dragged out of the outline, or onto another: refused.
  const hole = s.openings[0].outline;
  assert(withHole("chair", "back", caned, s, 0, movedPoint(hole, 0, xy(0.1, 0.1))) === null, "an opening's point dragged outside the outline is refused");
  const moved = withHole("chair", "back", caned, s, 0, movedPoint(hole, 0, xy(0.5, 0.3)));
  assert(!!moved && insideOutline(cutShapeOf("chair", "back", moved, false).openings[0].outline, s.outline), "…one dragged within it is kept");
  const second = addedHole("chair", "back", caned, s, BACK, xy(0.5, 0.19));
  assert(!!second && second.index === 1, "a double-click lower down opens a second opening there");
  assert(addedHole("chair", "back", caned, s, BACK) === null, "+ פתח at the middle, where one already is: refused");
  const s2 = cutShapeOf("chair", "back", second!.form, false);
  assert(withHole("chair", "back", second!.form, s2, 1, s2.openings[0].outline) === null, "an opening moved onto another is refused");
  assert(withoutHole("chair", "back", second!.form, s2, 0)!.openings?.length === 1, "an opening taken out");
  assert(json(withoutHole("chair", "back", caned, s, 0)!.openings) === "[]", "…the last one leaves an empty list: none, not the preset's");

  // A tile picked: the openings that still fit are kept, the rest dropped; a tile with its own takes its own.
  const rect = pickedTile("chair", "back", caned, s, tile("back", "rect"));
  assert(rect.preset === "rect" && rect.openings?.length === 1 && rect.openings[0].fill === "cane", "the medallion → מלבן: the middle opening still fits and is kept");
  const off = { ...caned, openings: [{ outline: [xy(0.05, 0.85), xy(0.2, 0.85), xy(0.2, 0.95), xy(0.05, 0.95)], fill: "lattice" as const }] };
  const offShape = cutShapeOf("chair", "back", { preset: "rect", openings: off.openings }, false);
  const toMed = pickedTile("chair", "back", { preset: "rect", openings: off.openings }, offShape, med);
  assert(toMed.preset === "medallion" && json(toMed.openings) === "[]", "מלבן → מדליון: an opening in the corner falls outside the oval and is dropped");
  const toLadder = pickedTile("chair", "back", caned, s, tile("back", "ladder"));
  assert(toLadder.openings?.length === 4 && toLadder.openings.every((o) => o.fill === "empty"), "סולם brings its own four slots");
  assert(holeName(cutShapeOf("chair", "back", toLadder, false).openings[0].outline, BACK) === "מלבן", "…each a מלבן");
  const own = pickedOwn("chair", "back", caned, s);
  assert(own.outline?.length === med.outline.length && own.preset === "medallion" && own.openings?.length === 1, "משלכם: the outline shown, as a drawing, the preset kept");
  // Ruling T8-a′, both halves: a tile with no openings of its own keeps what fits (above: the medallion →
  // מלבן keeps its cane, מלבן → מדליון drops the corner one); a tile that brings its own REPLACES them.
  assert(!toLadder.openings!.some((o) => o.fill === "cane") && json(toLadder.openings!.map((o) => o.outline)) === json(tile("back", "ladder").openings!.map((o) => o.outline)), "T8-a′: סולם over a caned medallion — its own slots, the cane opening gone");
  const ladderThenRect = pickedTile("chair", "back", toLadder, cutShapeOf("chair", "back", toLadder, false), tile("back", "rect"));
  assert(ladderThenRect.openings?.length === 4, "T8-a′: …and סולם → מלבן keeps the four slots, which fit");

  // The no-op path: what would be kept is what is stored — "same" (no step, no message), never "refused".
  const onMed = kept("chair", "back", { ...caned, edge: "rounded" })!;
  const sOnMed = cutShapeOf("chair", "back", onMed, false);
  assert(cutTake("chair", "back", onMed, pickedTile("chair", "back", onMed, sOnMed, med)).take === "same", "the tile already on (מדליון) picked again: \"same\", not refused");
  const drawn = kept("chair", "back", pickedOwn("chair", "back", onMed, sOnMed))!;
  const sDrawn = cutShapeOf("chair", "back", drawn, false);
  assert(sDrawn.drawn && cutTake("chair", "back", drawn, pickedOwn("chair", "back", drawn, sDrawn)).take === "same", "משלכם picked when the outline is already drawn: \"same\"");
  assert(cutTake("chair", "back", onMed, withEdge("chair", "back", onMed, sOnMed, "rounded")).take === "same", "an edge picked that is already on: \"same\"");
  const toRect = cutTake("chair", "back", onMed, pickedTile("chair", "back", onMed, sOnMed, tile("back", "rect")));
  assert(toRect.take === "changed" && "form" in toRect && toRect.form?.preset === "rect", "another tile: \"changed\", the form to store");
  const outside = { ...onMed, outline: tile("back", "rect").outline.map((p) => ({ x: p.x * 0.2, y: p.y * 0.2 })) };
  assert(cutTake("chair", "back", onMed, outside).take === "refused", "an outline that would leave the opening outside: \"refused\"");
  assert(cutTake("chair", "back", undefined, null).take === "same" && cutTake("chair", "back", onMed, null).take === "changed", "null against none is \"same\"; against a form it clears it");

  // As many as OPENINGS_MAX.
  let f: PartForm = { preset: "square" };
  let n = 0;
  for (let y = 0.1; y < 0.95 && n < OPENINGS_MAX + 2; y += 0.14) {
    const a = addedHole("chair", "seat", f, cutShapeOf("chair", "seat", f, false), { w: 450, h: 1600 }, xy(0.5, y));
    if (a) {
      f = a.form;
      n++;
    }
  }
  assert(n === OPENINGS_MAX && addedHole("chair", "seat", f, cutShapeOf("chair", "seat", f, false), { w: 450, h: 1600 }, xy(0.2, 0.5)) === null, `at most ${OPENINGS_MAX} openings`);
}

// ── `kept`: what a save stores, never quietly less ──
{
  const ok = kept("chair", "seat", { preset: "round", openings: [], edge: "rounded" });
  assert(json(ok) === json(cleanForms("chair", { seat: { preset: "round", openings: [], edge: "rounded" } })!.seat), "a sound form is kept as a save cleans it");
  assert(kept("chair", "seat", { outline: [xy(0, 0), xy(1, 0), xy(0.5, 0)], openings: [] }) === undefined, "an outline a save would drop (no area) is refused, not stored as nothing");
  assert(kept("chair", "seat", null) === null, "null is none");
}

console.log("check:cut-edit — ok");
