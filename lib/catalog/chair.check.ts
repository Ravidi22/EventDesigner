// npm run check:chair — the self-check of ./chair.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { BAR_SEAT_MM, chairDesignKey, chairDesignOf, chairDesignPatch, cushionOf, legHeightEdit, seatHeightOf, seatZOf } from "./chair";
import type { MapAppearance, Product } from "./types";

// Self-check. Run: npm run check:chair
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
assert(chairDesignOf(undefined) === undefined && chairDesignOf({ chair: { cushion: "pillow", seat: "square", skirt: "none", legs: "straight", pattern: "plain" } }) === undefined, "nothing, or only defaults, is no design");
assert(chairDesignOf({ chair: { cushion: "seat-back" } })?.cushion === "seat-back", "a cushion on the seat and the back");
assert(cushionOf(undefined) === "none" && cushionOf({ cushion: "seat" }) === "seat", "a cushion only when the design asks for one");
assert(chairDesignPatch({ cushion: "seat" }, { cushion: "none" }) === undefined, "back to none stores nothing");
const bar = chairDesignOf({ chair: { seatMm: BAR_SEAT_MM, seat: "round", skirt: "scalloped", legs: "cross", pattern: "stripes", patternColour: "#E8B23A" } })!;
assert(bar.seatMm === 750 && bar.seat === "round" && bar.skirt === "scalloped" && bar.legs === "cross" && bar.pattern === "stripes" && bar.patternColour === "#e8b23a", "a bar chair, round seat, scalloped skirt, folding legs, striped");
assert(chairDesignOf({ chair: { seatMm: 5000 } }) === undefined && chairDesignOf({ chair: { patternColour: "#ffffff" } }) === undefined, "an absurd seat and a pattern colour with no pattern are nothing");
assert(chairDesignKey(undefined) === "" && chairDesignKey(bar) !== chairDesignKey({ ...bar, seat: undefined }), "the key tells designs apart");
assert(chairDesignOf({ chair: { backPanel: true } })?.backPanel === true && chairDesignOf({ chair: { backPanel: false } }) === undefined && chairDesignKey({ backPanel: true }) !== chairDesignKey({}), "a filled back is kept, an open one is nothing, and the key tells them apart");

// The legs' height IS the seat's (plan 2026-12-16 part shapes 7, G9).
{
  const row = (heightMm: number, chair?: Record<string, unknown>): Pick<Product, "appearance" | "dimensions"> => ({ appearance: { shape: "rect", ...(chair ? { chair } : {}) } as MapAppearance, dimensions: { widthMm: 450, depthMm: 480, heightMm } });
  assert(seatZOf(900, undefined) === 450 && seatZOf(800, undefined) === 400 && seatZOf(150, undefined) === 100 && seatZOf(1050, { seatMm: 750 }) === 750 && seatZOf(800, { seatMm: 750 }) === 680, "the seat as the recipe lays it: a dining chair's 45 cm, half a low chair's height, its own at most 12 cm under the top");
  assert(seatHeightOf(row(900)) === 450 && seatHeightOf(row(1050, { seatMm: 750 })) === 750 && seatHeightOf(row(900, { seatMm: 5000 })) === 450, "seatHeightOf reads the row's design as chairDesignOf cleans it");
  const plain = row(900, { cushion: "seat" });
  const up = legHeightEdit(plain, 600)!;
  assert(chairDesignOf(up.appearance)?.seatMm === 600 && up.dimensions.heightMm === 1050 && chairDesignOf(up.appearance)?.cushion === "seat" && up.dimensions.widthMm === 450 && up.dimensions.depthMm === 480, "a seat 15 cm higher: seatMm 600 and the chair 15 cm taller, the rest of its design and its plan kept");
  const down = legHeightEdit(plain, 400)!;
  assert(chairDesignOf(down.appearance)?.seatMm === 400 && down.dimensions.heightMm === 850, "…5 cm lower: seatMm 400 and the chair 5 cm shorter (never part-fit's \"never shrinks\")");
  assert(legHeightEdit(plain, 450) === null && legHeightEdit(plain, 450.3) === null && legHeightEdit(plain, Number.NaN) === null, "…the same seat height, or no number: nothing to do");
  const low = legHeightEdit(plain, 150)!;
  const high = legHeightEdit(plain, 1200)!;
  assert(chairDesignOf(low.appearance)?.seatMm === 200 && low.dimensions.heightMm === 650 && chairDesignOf(high.appearance)?.seatMm === 1000 && high.dimensions.heightMm === 1450, "…a seat under 20 cm or over 100 is held at the bound, and the chair moves by what the seat did");
  // A seat stored higher than the chair lets it stand: moved from where it IS (h − 12 cm).
  const tall = row(800, { seatMm: 760 });
  const fixed = legHeightEdit(tall, 690)!;
  assert(seatHeightOf(tall) === 680 && chairDesignOf(fixed.appearance)?.seatMm === 690 && fixed.dimensions.heightMm === 810 && fixed.dimensions.heightMm >= 690 + 120, "…a seat stored past its chair's room moves from where it stands, the top 12 cm over it at least");
  for (const [h, seat] of [[900, 600], [620, 250], [1050, 300]] as const) {
    const r = row(h);
    const e = legHeightEdit(r, seat)!;
    assert(seatHeightOf({ ...r, ...e }) === seat && e.dimensions.heightMm - seat === h - seatHeightOf(r), `…${h} mm to a ${seat} mm seat: the edited row's seat IS the typed one, its back as tall as it was`);
  }
}
console.log("chair self-check passed");
