// npm run check:overhead — the self-check of ./overhead.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { flowerDrawSpecOf } from "@/lib/catalog/flower-spec";
import { CASCADE, CHANDELIER_PROFILES, CHANDELIER_STYLES, EMPIRE, FITTING_COLOUR, PENDANT_GLASS, SPIRAL, chandelierDrawOf, chandelierOf, chandelierTiers, profileAt, sweptCandleZ } from "@/lib/catalog/chandelier";
import { lampSpecOf } from "@/lib/catalog/lamp";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import { finishesFor, type Pattern } from "@/lib/catalog/finish";
import type { InstanceRequest, ItemBuild } from "./collect";
import { type ItemContext } from "./item-context";
import { flowerBuild } from "./flowers";
import { applyTransform } from "./frame";
import { ENVELOPE, glassMaterial } from "./materials";
import { type Part, vec3 } from "./types";
import { type ClothRun } from "@/lib/studio/ceiling-cloth";
import { BULB, CABLE_R_MM, CANDLE_SLEEVE, ceilingDrapeBody, chandelierFinishesOf, chandelierLookOf, ceilingUndersideMm, CHAIN_R_MM, CRYSTAL, CHANDELIER_H_MM, CURTAIN_PLEATS, curtainBody, FAIRY_R_MM, flipPart, flipZ, GLOBE, hungFlowersBody, LAMP_MAX_R_MM, openBelow, overheadKindBody, partSpan, PLEAT_MM, POST_MM, ROD_R_MM, SAIL_GRID, sailBody, sailGrid, SWAG_ACROSS, SWAG_ONE_ACROSS, SWAG_ONE_ALONG } from "./overhead";

const GLASS = glassMaterial();

// ponytail: self-check. Run: npm run check:overhead
const assert = (ok: boolean, msg: string) => {
  if (!ok) {
    console.error("FAIL", msg);
    process.exit(1);
  }
};
const near = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;
const ctxOf = (diameterMm: number, heightMm: number, extra: Partial<ItemContext> = {}): ItemContext => ({
  product: undefined,
  resolved: undefined,
  footprint: { kind: "circle", diameterMm },
  widthMm: diameterMm,
  depthMm: diameterMm,
  heightMm,
  tone: "#c9a24a",
  count: 1,
  author: false,
  ...extra,
});
/** A context as lib/scene/tables.ts builds one for a chandelier ROW: the appearance on its product, and
 *  its finishes resolved off it — the recipes read the row's own levels off the product. */
const rowCtxOf = (diameterMm: number, heightMm: number, appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}): ItemContext => {
  const a = appearance as unknown as MapAppearance;
  const style = (extra.drawStyle ?? a.symbolStyle) as string | undefined;
  const product: Product = { id: "row", name: "נברשת", category: "chandeliers", layer: "ceiling", dimensions: { widthMm: diameterMm, depthMm: diameterMm, heightMm }, categoryFields: {}, styleTags: [], variants: [], appearance: a };
  const finishes = finishesFor(a, "chandelier", product.id, style);
  return ctxOf(diameterMm, heightMm, { product, ...(Object.keys(finishes).length ? { finishes } : {}), ...extra });
};
const top = (p: Part) => partSpan(p)[1];
const cylinders = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "cylinder" }> => p.shape === "cylinder");
const crystals = (b: ItemBuild) => b.parts.filter((p) => p.material?.kind === "crystal");
const sleeves = (b: ItemBuild) => cylinders(b).filter((p) => p.material?.colour === CANDLE_SLEEVE);
/** An arm's runs: the frame's leaned rods, as thin as an arm. */
const armRods = (b: ItemBuild) => cylinders(b).filter((p) => p.tiltDeg !== undefined && p.material === b.material && p.rBottom <= 9);

// A ⌀1200 chandelier, 600 high, eight arms: a turned column, eight arms curving out of its collar
// to eight candles at 0.74 R — no ring at the arms (a real one has none) — each lit.
const eight = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8 }));
assert(!eight.parts.some((p) => p.shape === "torus" && near(p.r, 444)), "no ring where the arms end");
assert(armRods(eight).length === 8 * 3, `eight arms, three runs each (${armRods(eight).length})`);
assert(sleeves(eight).length === 8 && sleeves(eight).every((p) => near(Math.hypot(p.at.x, p.at.y), 444) && p.rBottom <= 14), "eight candles at 0.74 R, at their real size");
assert(eight.emitters.length === 8 && eight.emitters.every((e) => e.strength === BULB && e.colour === ENVELOPE.bulb && e.at.z > 120 && near(Math.hypot(e.at.x, e.at.y), 444)), "eight flames glow over the arms' tier");
assert(eight.parts.filter((p) => p.shape === "sphere" && p.material?.kind === "emissive").every((p) => p.shape === "sphere" && p.r <= LAMP_MAX_R_MM), "a flame is a flame's size, never the plan's dot");
const column = eight.parts.find((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.material === eight.material && p.at.z === 0);
assert(!!column && Math.max(...column.profile.map((q) => q.z)) === 540 && Math.max(...column.profile.map((q) => q.r)) < 1200 * 0.1, "a turned column from the finial up to the crown at 0.9 h, slender");
const crownCup = eight.parts.find((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && near(p.at.z, 540));
assert(!!crownCup && near(crownCup.at.z + Math.max(...crownCup.profile.map((q) => q.z)), 600), "the crown joins the column to the top — nothing floats");
// The arms style's crystal is DROPS (lib/catalog/chandelier.ts): a bead and a pear under every
// candle; a garland of beads round the arms' dip at 0.48 R; a crystal finial.
assert(crystals(eight).length > 16 + 16 && crystals(eight).every((p) => partSpan(p)[0] >= -1e-9), `drops, a garland and a finial, all cut crystal, none under the underside (${crystals(eight).length})`);
assert(crystals(eight).filter((p) => p.shape === "sphere" && near(Math.hypot(p.at.x, p.at.y), 288)).length >= 16, "…the garland at 0.48 R");
assert(Math.max(...eight.parts.map(top)) <= 600 + 1e-6 && eight.parts.every((p) => partSpan(p)[0] >= -1e-9), "open sky: nothing above h and nothing under the underside");
assert(eight.material.kind === "metal" && eight.material.colour === "#c9a24a", "a gold chandelier's frame is its metal");
assert(overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, tone: "#f7f6fc" })).material.kind === "glass", "a crystal one's frame is faint glass");

// The chain reaches the ceiling exactly; a long drop is three cables.
const chained = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chainMm: 1500 }));
const chains = chained.parts.filter((p) => p.shape === "cylinder" && p.at.z === 600);
assert(chains.length === 1 && chains[0].shape === "cylinder" && chains[0].rBottom === CHAIN_R_MM && near(top(chains[0]), 2100), "one chain from h to h + chainMm");
const cabled = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chainMm: 4000 }));
const cables = cabled.parts.filter((p) => p.shape === "cylinder" && p.at.z === 600);
assert(cables.length === 3 && cables.every((p) => p.shape === "cylinder" && p.rBottom === CABLE_R_MM && near(top(p), 4600)), "a 4 m drop is three cables, each to the ceiling");
assert(sleeves(overheadKindBody("chandelier", ctxOf(800, 500, { count: 3 }))).length === 3, "three arms");
assert(sleeves(overheadKindBody("chandelier", ctxOf(800, 500, { count: 1 }))).length === 3, "never fewer than three (item-symbol.tsx:925)");
assert(sleeves(overheadKindBody("chandelier", ctxOf(800, 500, { count: 0 }))).length === 8, "no count: the plan's eight");
assert(Math.max(...overheadKindBody("chandelier", ctxOf(800, 0, { count: 5 })).parts.map(top)) <= CHANDELIER_H_MM + 1e-6, "no height: 600");

// The styles and the build (lib/catalog/chandelier.ts): a crystal piece is two tiers of strands,
// a three-tier one three tiers of arms; a hoop no arms and cables to every ring; a sputnik rods;
// pendants globes on cables; a linear piece a bar; a floral one foliage and blooms on a hoop.
const tori = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "torus" }> => p.shape === "torus" && p.material?.kind !== "crystal" && p.material?.kind !== "emissive");
const crystal = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, drawStyle: "crystal" }));
assert(tori(crystal).length === 2 && near(tori(crystal)[0].r, 600 * 0.84 * 1.05) && tori(crystal)[0].at.z < tori(crystal)[1].at.z, "a crystal piece: two thin rings that carry its strands, the lower at 0.84 R");
assert(crystal.emitters.length === 8 + 6, `…eight candles below, six above (${crystal.emitters.length})`);
assert(crystals(crystal).length > 60 && crystals(crystal).every((p) => partSpan(p)[0] >= -1e-9), `…strands of cut crystal, none under the underside (${crystals(crystal).length})`);
const threeTier = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 12, drawStyle: "arms", chandelier: { tiers: 3, crystals: "garlands" } }));
assert(sleeves(threeTier).length === 12 + 10 + 8 && armRods(threeTier).length === 3 * 30, `three tiers: thirty arms, thirty candles (${sleeves(threeTier).length})`);
assert(crystals(threeTier).filter((p) => p.shape === "sphere" && Math.abs(p.r - Math.max(5, 0.028 * 600)) < 1e-6).length >= 7 * 30, "…garlands of seven beads between every pair of arms");
const noneAtAll = crystals(overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chandelier: { crystals: "none" } })));
assert(noneAtAll.length < crystals(eight).length - 8 - 8 * 2 - 16 && noneAtAll.every((p) => Math.abs(p.at.x) < 1e-9 && Math.abs(p.at.y) < 1e-9), "no crystal when asked for none — the drops, the pears AND the garland go (the hard pass of 2026-11-26: an all-gold iron piece); only the finial on the axis stays");
const hoop = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, drawStyle: "hoop" }));
assert(armRods(hoop).length === 3 && tori(hoop).length === 1 && near(tori(hoop)[0].r, 540) && hoop.emitters.length === 8 && sleeves(hoop).length === 0, "a hoop: one ring at 0.9 R, eight lamps along its LED strip, no arms, three cables");
assert(hoop.parts.some((p) => p.shape === "torus" && p.material?.kind === "emissive"), "…the strip lit inside it");
// The photographs' three (2026-11-08): drum shades are lit drums, top-widest, with a tail; a cascade
// of rods a faceted crystal bar per rod; a basket three rings and its hundreds of beads.
const rgbOf = (c: string) => [1, 3, 5].map((i) => Number.parseInt(c.slice(i, i + 2), 16));
const brightOf = (c: string) => rgbOf(c).reduce((n, v) => n + v, 0);
/** The same hue: each channel's share of the light within 6 points. */
const toneOf = (c: string, tone: string) => rgbOf(c).every((v, i) => Math.abs(v / brightOf(c) - rgbOf(tone)[i] / brightOf(tone)) < 0.06);
const drums = overheadKindBody("chandelier", ctxOf(1000, 700, { count: 8, drawStyle: "drums" }));
const drumBands = drums.parts.filter((p): p is Extract<Part, { shape: "cylinder" }> => p.shape === "cylinder" && p.material?.kind === "lit");
assert(drumBands.length === 3 && drumBands[2].rBottom > drumBands[0].rBottom && near(drumBands[2].rBottom, 500) && drumBands[0].at.z < drumBands[2].at.z, `drum shades: three lit drums, the top the full radius (${drumBands.map((p) => p.rBottom).join(",")})`);
assert(tori(drums).length === 6 && drums.emitters.length === chandelierTiers(chandelierOf("drums", undefined), 8).reduce((n, t) => n + t.count, 0), "…a rim top and bottom of each, its lamps inside");
assert(drums.parts.some((p) => p.shape === "cylinder" && near(p.at.z, 0) && p.material?.kind === "metal") && toneOf(drumBands[0].material!.colour, "#c9a24a") && toneOf(drumBands[0].material!.hot!.colour, "#c9a24a") && brightOf(drumBands[0].material!.hot!.colour) > brightOf(drumBands[0].material!.colour), "…the rod down to the tail; the cloth in its own tone, lit from within (MaterialKind lit), brightest where the lamp stands");
const prisms = overheadKindBody("chandelier", ctxOf(1200, 1500, { count: 10, drawStyle: "prisms" }));
const rodsOf = cylinders(prisms).filter((p) => p.material?.kind === "crystal" && p.segments === 6 && p.rTop === p.rBottom);
const rodTiers = chandelierTiers(chandelierOf("prisms", undefined), 10);
assert(rodsOf.length === rodTiers.reduce((n, t) => n + t.count * 6, 0) && rodsOf.every((p) => near(p.h, 1500 * (rodTiers[0].h ?? 0))), `a cascade of rods: a faceted crystal bar per rod, each a band tall (${rodsOf.length})`);
assert(tori(prisms).length === 5 && prisms.emitters.length === rodTiers.reduce((n, t) => n + t.count, 0), "…a frame ring on every band, the lamps inside");
assert(armRods(prisms).length === 5 * 4, "…every ring held by four spokes off the rod");
assert(crystals(prisms).some((p) => p.at.z < 1500 * CASCADE.bottom && Math.hypot(p.at.x, p.at.y) < 1), "…a crystal tail under the lowest band, not a bare pole");
const drumOfRods = overheadKindBody("chandelier", ctxOf(600, 300, { count: 8, drawStyle: "prisms", chandelier: { tiers: 1 } }));
assert(cylinders(drumOfRods).every((p) => p.material?.kind === "crystal" || p.at.z >= 300 * (CASCADE.top - (CASCADE.top - CASCADE.bottom) * (1 - CASCADE.band)) - 1 || Math.hypot(p.at.x, p.at.y) > 1), "a single drum of crystal: no rod through the middle of it");
const empireB = overheadKindBody("chandelier", ctxOf(1100, 1100, { count: 8, drawStyle: "empire" }));
assert(tori(empireB).length === 3 && near(tori(empireB)[1].r, 550) && near(tori(empireB)[1].at.z, 1100 * EMPIRE.ringZ), "a basket: crown, wide ring at the full radius, small ring");
assert(crystals(empireB).length > 400 && crystals(empireB).every((p) => partSpan(p)[0] >= -1e-9 && Math.hypot(p.at.x, p.at.y) <= 550 * 1.03 + 1e-6) && empireB.emitters.length === 8, `…hundreds of beads, none outside the ring or under the underside, eight lamps in the bag (${crystals(empireB).length})`);
const empire3 = overheadKindBody("chandelier", ctxOf(1000, 1800, { count: 8, drawStyle: "empire", chandelier: { tiers: 3 } }));
assert(tori(empire3).length === 5 && empire3.emitters.length > 8, "three baskets: crown, three rings, the small ring; lamps in every basket");
const spiralB = overheadKindBody("chandelier", ctxOf(500, 1800, { count: 8, drawStyle: "spiral" }));
const balls = crystals(spiralB).filter((p): p is Extract<Part, { shape: "sphere" }> => p.shape === "sphere" && p.r > 0.03 * 250);
assert(balls.length === SPIRAL.strands && cylinders(spiralB).filter((p) => p.rBottom === 1.2).length === SPIRAL.strands, `a spiral: a ball at the end of each of ${SPIRAL.strands} threads (${balls.length})`);
assert(spiralB.emitters.length >= 3 && spiralB.parts.some((p) => p.shape === "cylinder" && near(p.rBottom, 245) && near(p.at.z, 1800 * SPIRAL.plateZ)), "…hung from a plate the size of the piece, its downlights glowing");
const ringsB = overheadKindBody("chandelier", ctxOf(1000, 1500, { count: 8, drawStyle: "rings", chandelier: { tiers: 7 } }));
const leaned = ringsB.parts.filter((p): p is Extract<Part, { shape: "torus" }> => p.shape === "torus" && p.material === ringsB.material);
assert(leaned.length === 7 && leaned.every((p) => Math.abs(p.tiltDeg ?? 0) > 5) && leaned[6].r > leaned[0].r, "floating rings: seven, each leaned, the widest on top");
assert(ringsB.parts.filter((p) => p.shape === "sphere" && p.material?.colour === GLOBE).length === 7 && armRods(ringsB).length === 7 * 2, "…a lit amber globe in each, two cables to every ring");
const sputnik = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, drawStyle: "sputnik" }));
const rods = sputnik.parts.filter((p): p is Extract<Part, { shape: "cylinder" }> => p.shape === "cylinder" && p.tiltDeg !== undefined);
assert(rods.length === 12 && sputnik.emitters.length === 12 && rods.every((p) => near(p.at.z, 300)), "a sputnik: twelve rods from the core at half height, a lamp on each");
assert(rods.some((p) => p.tiltDeg! > 90) && rods.some((p) => p.tiltDeg! < 90) && rods.some((p) => near(p.tiltDeg!, 90)), "…some down, some up, some level");
// Glass pendants (2026-11-08): every globe a glass lathe in its shade, a cap, an Edison bulb round a
// lit filament, its own cord to the canopy; a single globe IS the underside; a mixed group's globes
// take the row's shades in turn; under a ceiling every cord runs to it.
type Lathe = Extract<Part, { shape: "lathe" }>;
const globesOf = (b: ItemBuild) => b.parts.filter((p): p is Lathe => p.shape === "lathe" && Math.max(...p.profile.map((q) => q.r)) >= 40 && p.material?.colour !== "#f6ead2");
const cords = (b: ItemBuild) => cylinders(b).filter((p) => p.rBottom === 2.5 && p.material?.kind !== "emissive");
const pendants = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 6, drawStyle: "pendants" }));
assert(globesOf(pendants).length === 6 && pendants.emitters.length === 6 && cylinders(pendants).filter((p) => p.material?.kind === "emissive").length === 6, "pendants: six glass globes, an Edison filament glowing in each");
assert(cords(pendants).length === 6 && pendants.parts.every((p) => partSpan(p)[1] <= 600 + 1e-9) && Math.min(...globesOf(pendants).map((p) => p.at.z)) === 0, "…each on its own cord, nothing above the top, the lowest at the underside");
const single = overheadKindBody("chandelier", ctxOf(250, 320, { count: 1, drawStyle: "pendants", tone: "#C8862A", chainMm: 2000 }));
const globe = globesOf(single);
assert(globe.length === 1 && globe[0].at.z === 0 && near(Math.max(...globe[0].profile.map((q) => q.r)), 125 * 0.98) && globe[0].material?.kind === "glass" && globe[0].material.colour === "#C8862A", "a single amber globe: the plan's circle, at the underside, in amber glass");
assert(cords(single).length === 1 && near(top(cords(single)[0]), 320 + 2000 - 25) && !single.parts.some((p) => p.shape === "cylinder" && p.rBottom === CHAIN_R_MM), "…its cord up to the canopy at the ceiling — a cord, never a chandelier's chain");
const group = overheadKindBody("chandelier", {
  ...ctxOf(1000, 900, { count: 5, drawStyle: "pendants" }),
  chandelier: { glassMix: true, equal: true, fitting: "brass", palette: [{ name: "ענבר", swatch: "#C8862A" }, { name: "עשן", swatch: "#6E6F73" }, { name: "שקוף", swatch: "#E8F0F5" }, { name: "כרום", swatch: "#C9CDD3" }] },
});
const gl = globesOf(group);
assert(gl.length === 5 && new Set(gl.map((p) => Math.round(Math.max(...p.profile.map((q) => q.r))))).size === 1, "a group of five, all one size");
assert(gl[0].material?.colour === "#C8862A" && gl[1].material?.colour === "#6E6F73" && gl[2].material?.opacity === 0.2 && gl[3].material?.kind === "metal" && gl[4].material?.colour === "#C8862A", "…amber, smoke, clear, chrome, amber again");
assert(new Set(gl.map((p) => p.at.z)).size === 5 && cords(group).every((p) => p.material?.colour === FITTING_COLOUR.brass), "…every one at its own drop, on a brass cord");
const bell = overheadKindBody("chandelier", { ...ctxOf(400, 400, { count: 1, drawStyle: "pendants" }), chandelier: { profile: PENDANT_GLASS.bell } });
assert(globesOf(bell)[0].profile[0].r > 150, "a bell's glass is open underneath, its rim the plan's circle");
const linear = overheadKindBody("chandelier", ctxOf(2400, 600, { count: 5, drawStyle: "linear" }));
const bar = linear.parts.find((p): p is Extract<Part, { shape: "box" }> => p.shape === "box" && p.w > 2000);
assert(!!bar && near(bar.at.z, 420) && !bar.rotDeg && linear.emitters.length === 5, "a linear piece: a bar along its length at 0.7 h, five lamps under it");
assert(!!overheadKindBody("chandelier", ctxOf(600, 600, { count: 5, drawStyle: "linear" })).parts.find((p) => p.shape === "box" && p.rotDeg === 90) === false, "…a square one lies along x");
// The supplier audit of 2026-11-25: a rectangle hung with strands; square drums; a totem of globes.
const strandBox = overheadKindBody("chandelier", { ...ctxOf(1500, 600, { count: 1, drawStyle: "linear" }), footprint: { kind: "rect", widthMm: 1500, depthMm: 500 }, widthMm: 1500, depthMm: 500, chandelier: { crystals: "strands" } });
// Each a string of cut beads hung whole (./gems.ts beadString), one shared shape per length.
const strands = strandBox.instanced.filter((r) => r.parts[0].piece === "crystal" && r.key.includes("string:"));
assert(strands.length >= 60 && strands.every((p) => Math.abs(Math.abs(p.at.at.x) - 750) < 1 || Math.abs(Math.abs(p.at.at.y) - 250) < 1), "strands on a linear piece: a curtain all round the rectangle's edge");
const boxes = overheadKindBody("chandelier", { ...ctxOf(1000, 1200, { drawStyle: "drums" }), chandelier: { tiers: 2 }, lamp: { sides: 4 } });
assert(boxes.parts.filter((p) => p.shape === "lathe" && p.faceted && p.segments === 4).length === 2, "drums with four sides: two boxes of cloth");
const totem = overheadKindBody("chandelier", { ...ctxOf(400, 1200, { count: 1, drawStyle: "pendants" }), lamp: { stack: 3 } });
const totemBalls = globesOf(totem);
assert(totemBalls.length === 3 && totemBalls.every((g) => Math.max(...g.profile.map((q) => q.r)) * 2 < (Math.max(...g.profile.map((q) => q.z)) - Math.min(...g.profile.map((q) => q.z))) * 1.4), "a totem of three globes: three balls, never three flat discs");
const floral = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 5, drawStyle: "floral" }));
assert(floral.parts.filter((p) => p.shape === "blob").length === 18 && floral.parts.filter((p) => p.shape === "bloom").length === 25 && floral.emitters.length === 5, "a floral hoop: eighteen clumps, twenty-five blooms, five lights");

// THE SILHOUETTE: the base's body shapes the tiers — a cone of arms narrows upward, a spindle of
// rods widens and narrows — and never stands in the room as a solid of its own.
const cone = overheadKindBody("chandelier", ctxOf(1500, 1300, { count: 16, chandelier: { tiers: 4, profile: CHANDELIER_PROFILES.cone } }));
const coneR = [...new Set(sleeves(cone).map((p) => Math.round(Math.hypot(p.at.x, p.at.y))))].sort((a, b) => b - a);
assert(coneR.length === 4 && near(coneR[0], 750 * 0.74 * profileAt(CHANDELIER_PROFILES.cone, 0.12), 1), `a cone of arms: four tiers of candles, the lowest widest (${coneR.join(",")})`);
assert(!cone.parts.some((p) => p.shape === "lathe" && Math.max(...p.profile.map((q) => q.r)) > 750 * 0.5), "…and no solid the size of the piece");

// EVE-145: ONE tier of arms sweeps its arms along the silhouette. A funnel (wide on top) is a tulip:
// eight candles still on the plan's ring at 0.74 R, now high (0.7 h); every arm drops from its collar
// near the column and opens up and out to its candle, in seven runs; the garland rides the climb.
const tulip3d = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chandelier: { profile: CHANDELIER_PROFILES.funnel } }));
const candleZ = (b: ItemBuild) => [...new Set(sleeves(b).map((p) => Math.round(p.at.z)))];
assert(sleeves(tulip3d).length === 8 && sleeves(tulip3d).every((p) => near(Math.hypot(p.at.x, p.at.y), 444)) && candleZ(tulip3d).length === 1 && candleZ(tulip3d)[0] > 400, `a funnel of arms: eight candles on the plan's ring, high up (z ${candleZ(tulip3d)})`);
assert(candleZ(eight)[0] < 130, `…where a piece with no silhouette keeps them low (z ${candleZ(eight)})`);
assert(armRods(tulip3d).length === 8 * 7, `…each arm in seven runs (${armRods(tulip3d).length})`);
assert(Math.min(...armRods(tulip3d).map((p) => partSpan(p)[0])) < 0.1 * 600, "…dropping to near the underside before it climbs");
const tulipGarland = crystals(tulip3d).filter((p) => p.shape === "sphere" && near(Math.hypot(p.at.x, p.at.y), 288));
assert(tulipGarland.length >= 16 && tulipGarland.every((p) => p.at.z > 0.1 * 600 && p.at.z < 0.7 * 600) && tulipGarland.every((p) => !!p.tie && p.tie.piece === "arms"), "…the garland at 0.48 R, tied to the arms where they climb through it");
const globe3d = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chandelier: { profile: CHANDELIER_PROFILES.globe } }));
assert(candleZ(globe3d).length === 1 && near(candleZ(globe3d)[0], 0.5 * 600, 20), `a globe of arms: the candles at its middle (z ${candleZ(globe3d)})`);
const twoTier = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chandelier: { tiers: 2, profile: CHANDELIER_PROFILES.funnel } }));
assert(armRods(twoTier).length % 3 === 0, "two tiers with a silhouette keep their three-run arms (only one tier is swept)");
// A swept arm leaves the column LOW — out of the foot's bulb — and only climbs: never a collar at
// candle height with the arm dropping beside the column and climbing back (a tall "V", the review of
// #103). Its first run starts under 0.2 h; every run after it starts higher than the one before.
const runsOf = (b: ItemBuild) => {
  const by = new Map<string, Part[]>();
  for (const p of armRods(b)) by.set(p.run ?? "", [...(by.get(p.run ?? "") ?? []), p]);
  return [...by.values()];
};
for (const [f, body] of [["funnel", tulip3d], ["globe", globe3d]] as const) {
  const arms = runsOf(body);
  assert(arms.length === 8 && arms.every((rods) => rods[0].at.z < 0.2 * 600 && rods.slice(2).every((p, k) => p.at.z > rods[k + 1].at.z)), `a ${f} of arms: every arm leaves the column low and climbs (collars at z ${[...new Set(arms.map((rods) => Math.round(rods[0].at.z)))].join(",")})`);
}
// …and the column has no collar left at the candles' height with nothing coming out of it.
const columnOf = (b: ItemBuild) => b.parts.find((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.piece === "column");
const wideAt = (b: ItemBuild, z: number) => Math.max(0, ...columnOf(b)!.profile.filter((q) => Math.abs(q.z - z) < 0.04 * 600).map((q) => q.r));
assert(wideAt(tulip3d, 0.7 * 600) < wideAt(eight, 0.2 * 600) * 0.8, `…no collar at the candles' height (${Math.round(wideAt(tulip3d, 0.7 * 600))} mm against an arms collar's ${Math.round(wideAt(eight, 0.2 * 600))} mm)`);
// A row whose lamp draws its arms as fixed SCROLLS (scroll / rococo) is never swept — the same answer
// as the plan's (chandelierDrawOf carries it): its one tier where the silhouette always put it.
const scrollRow = { shape: "circle", content: "none", revolve: CHANDELIER_PROFILES.funnel, lamp: { armStyle: "scroll" } } as unknown as MapAppearance;
const scroll3d = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chandelier: chandelierDrawOf(scrollRow), lamp: lampSpecOf(scrollRow) }));
const oldRing = 600 * 0.74 * profileAt(CHANDELIER_PROFILES.funnel, 0.2);
assert(sleeves(scroll3d).length > 0 && sleeves(scroll3d).every((p) => near(Math.hypot(p.at.x, p.at.y), oldRing, 1)) && candleZ(scroll3d).length === 1 && candleZ(scroll3d)[0] < 130, `one tier of scroll arms with a silhouette: its candles on the old ring (${Math.round(oldRing)} mm), low (z ${candleZ(scroll3d)})`);
const rococoBare = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chandelier: { profile: CHANDELIER_PROFILES.funnel }, lamp: { armStyle: "rococo" } }));
assert(sleeves(rococoBare).every((p) => near(Math.hypot(p.at.x, p.at.y), oldRing, 1)) && candleZ(rococoBare)[0] < 130, "…and so is a rococo lamp whose drawing never said so: the room asks the lamp too");
// An arranged ring narrower than the garland (0.48 R): the arm never reaches it, so the garland is tied
// at the arm's END (f = 1) — and hangs there, not at the old dip's height.
const narrow = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, chandelier: { profile: CHANDELIER_PROFILES.funnel }, arrange: { arms: { levels: [{ id: "0", diameterMm: 400 }] } } }));
const narrowGarland = crystals(narrow).filter((p) => p.shape === "sphere" && near(Math.hypot(p.at.x, p.at.y), 288));
const narrowEnd = 600 * sweptCandleZ(CHANDELIER_PROFILES.funnel) - 600 * 0.012;
assert(narrowGarland.length >= 16 && narrowGarland.every((p) => near(p.tie?.f ?? 0, 1, 1e-9) && near(p.at.z, narrowEnd, 1)), `…a ring narrower than the garland: tied at the arm's end and hung there (z ${[...new Set(narrowGarland.map((p) => Math.round(p.at.z)))].join(",")}, the end at ${Math.round(narrowEnd)})`);

// A hung dome: the same heads as on a table, upside down.
const product = {
  id: "p-hung",
  name: "ורדים ואקליפטוס תלויים",
  category: "flower-arrangements",
  layer: "ceiling" as const,
  dimensions: { diameterMm: 600, heightMm: 400 },
  categoryFields: {},
  styleTags: [],
  variants: [],
  flowers: [
    { id: "l1", name: "ורד", qty: 30 },
    { id: "l2", name: "אקליפטוס", qty: 10 },
  ],
};
const spec = flowerDrawSpecOf(product, { kind: "circle", diameterMm: 600 }, "#e8bcce");
assert(spec.form === "dome", `a 40 cm arrangement is a dome (${spec.form})`);
// A head's centre: a ball and a bloom are both built about their own middle (flowers.ts headPart).
const centreOf = (r: InstanceRequest) => r.at.at.z + r.parts[0].at.z;
const upright = flowerBuild(spec, 400, { type: "flowers" });
const hung = hungFlowersBody(ctxOf(600, 400, { flowers: spec }));
const heads = hung.instanced.filter((r) => r.key.startsWith("flower:"));
assert(heads.length > 5, `a ⌀60 hung dome has heads (${heads.length})`);
assert(heads.every((r) => centreOf(r) >= 0 && centreOf(r) <= 400), "every head's centre is between the underside and the top");
const lowest = heads.reduce((a, b) => (centreOf(b) < centreOf(a) ? b : a));
const nearest = heads.reduce((a, b) => (Math.hypot(b.at.at.x, b.at.at.y) < Math.hypot(a.at.at.x, a.at.at.y) ? b : a));
assert(lowest === nearest, "the head nearest the middle hangs lowest — the dome law, inverted");
const upHeads = upright.instanced.filter((r) => r.key.startsWith("flower:"));
assert(upHeads.length === heads.length && upHeads.every((r, i) => r.key === heads[i].key && near(centreOf(r) + centreOf(heads[i]), 400)), "every head is the table's head mirrored about H/2, keyed the same (one geometry for both)");
const looks = (r: InstanceRequest) => applyTransform({ ...r.at, at: vec3(0, 0, 0) }, vec3(0, 0, 1)).z;
const hungBlooms = heads.filter((r) => r.parts[0].shape === "bloom");
assert(hungBlooms.length > 5 && hungBlooms.every((r, i) => near(looks(r), -looks(upHeads.filter((u) => u.parts[0].shape === "bloom")[i]), 1e-9)), "a hung bloom turns over with its arrangement: it looks down as far as the upright one looks up");
const disc = hung.parts.find((p) => p.shape === "cylinder" && near(p.rBottom, 300));
assert(!!disc && near(disc.at.z, 370) && near(top(disc), 400) && disc.material?.kind === "foliage", "a foliage disc the footprint's width at the top");
assert(hung.parts.every((p) => p.shape === "blob" || p.shape === "leaves" || partSpan(p)[0] >= 400 * 0.3 - 1e-9), "every part (the disc, any stem) is in the upper mass, not among the hanging heads — the filler and the leaves round it flip with it");
const leafy = hung.parts.find((p): p is Extract<Part, { shape: "blob" }> => p.shape === "blob");
assert(!!leafy && near(partSpan(leafy)[0], 400 - 400 * 0.8, 400 * 0.05), "…and the filler the heads sit in hangs from the top, flipped with them, its underside above the lowest heads");
// A modelled green (the eucalyptus) is its sprig (./plant-mesh.ts), flipped as a leaf is.
const leaves = hung.instanced.filter((r) => r.key.startsWith("leaf:") || r.key.startsWith("sprig:"));
const upLeaves = upright.instanced.filter((r) => r.key.startsWith("leaf:") || r.key.startsWith("sprig:"));
assert(
  leaves.length > 0 &&
    leaves.length === upLeaves.length &&
    leaves.every((r, i) => near(r.at.at.z, 400 - upLeaves[i].at.at.z) && near(looks(r), -looks(upLeaves[i]), 1e-9)),
  "the sprigs laid over the surface turn over with it: each has its foot mirrored and looks down where it looked up",
);
const hungChained = hungFlowersBody(ctxOf(600, 400, { flowers: spec, chainMm: 2000 }));
const cable = hungChained.parts.filter((p) => p.shape === "cylinder" && p.at.z === 400);
assert(cable.length === 1 && near(top(cable[0]), 2400), "a hung arrangement's cable reaches the ceiling");
const cascade = hungFlowersBody(ctxOf(600, 400, { flowers: { ...spec, form: "cascade", seed: 3 } }));
const cHeads = cascade.instanced.filter((r) => r.key.startsWith("flower:"));
const fall = cHeads.filter((r) => r.at.at.x > 150).sort((a, b) => a.at.at.x - b.at.at.x);
const massLevel = 400 - 400 * Math.sqrt(1 - (0.85 / 1.1) ** 2);
assert(fall.length >= 3 && centreOf(fall[fall.length - 1]) < centreOf(fall[0]) && centreOf(fall[fall.length - 1]) < 400 * 0.2, "a hung cascade's fall trails DOWN to the underside at its tip (not up, as the plain flip would have it)");
assert(fall.every((r) => centreOf(r) <= massLevel + 1e-6) && cHeads.every((r) => centreOf(r) >= -1e-9 && centreOf(r) <= 400), "…from the inverted rim's level, and every head's centre stays between the underside and the top");
const ball = hungFlowersBody(ctxOf(500, 500, { chainMm: 1000 }));
assert(ball.parts.some((p) => p.shape === "sphere" && p.r === 250 && p.at.z === 250) && ball.material.kind === "foliage", "no spec: a foliage ball at the top");
assert(ball.parts.some((p) => p.shape === "cylinder" && p.at.z === 500 && near(top(p), 1500)), "…on its cable");

// flipZ on every shape.
const every: Part[] = [
  { shape: "box", w: 10, d: 10, h: 100, at: vec3(0, 0, 50), tiltDeg: 20 },
  { shape: "cylinder", rTop: 5, rBottom: 10, h: 100, at: vec3(0, 0, 0) },
  { shape: "sphere", r: 20, at: vec3(0, 0, 300) },
  { shape: "torus", r: 50, tube: 5, at: vec3(0, 0, 100) },
  { shape: "extrude", outline: { outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] }, h: 40, at: vec3(0, 0, 10) },
  { shape: "lathe", profile: [{ r: 10, z: 0 }, { r: 20, z: 50 }, { r: 5, z: 80 }], at: vec3(0, 0, 100) },
  { shape: "plane", outline: { outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }] }, at: vec3(0, 0, 250) },
  { shape: "ribbon", path: [{ x: 0, y: 0 }, { x: 100, y: 0 }], h: 60, at: vec3(0, 0, 20) },
];
const flipped = flipZ({ parts: every, material: GLASS, instanced: [], emitters: [{ at: vec3(1, 2, 30), radiusMm: 5, colour: "#fff", strength: 1 }] }, 400);
every.forEach((p, i) => {
  const [lo, hi] = partSpan(p);
  const [flo, fhi] = partSpan(flipped.parts[i]);
  assert(near(flo, 400 - hi) && near(fhi, 400 - lo), `${p.shape}: spans [${lo}, ${hi}] → [${400 - hi}, ${400 - lo}] (got [${flo}, ${fhi}])`);
});
const fc = flipped.parts[1];
assert(fc.shape === "cylinder" && fc.rTop === 10 && fc.rBottom === 5, "a tapered cylinder swaps its radii");
const fb = flipped.parts[0];
assert(fb.shape === "box" && fb.tiltDeg === -20, "a lean tips the other way");
const fl = flipped.parts[5];
assert(fl.shape === "lathe" && fl.profile[0].r === 5 && fl.profile[0].z === 0 && fl.profile[2].r === 10 && fl.profile[2].z === 80, "a lathe's profile is read the other way up, still bottom to top");
const fp = flipped.parts[6];
assert(fp.shape === "plane" && fp.side === "down", "a plane that faced up faces down");
assert(near(flipped.emitters[0].at.z, 370), "an emitter flips by its point");

// A curtain along a 4 m wall under a 4 m ceiling.
const curtain = curtainBody([{ x: 0, y: 0 }, { x: 4000, y: 0 }], 4000, "#a98db8", { type: "item" });
const ribbons = curtain.parts.filter((p) => p.shape === "ribbon");
assert(ribbons.length === 1 && ribbons[0].shape === "ribbon" && ribbons[0].h === 4000 && ribbons[0].pleatMm === PLEAT_MM && ribbons[0].amplitudeMm === 62 && ribbons[0].path.length === 2, "one pleated ribbon 4000 high, a pleat every 150, 62 either side");
assert(curtain.material.kind === "fabric" && curtain.material.colour === "#a98db8", "in the row's cloth");
const rod = curtain.parts.find((p) => p.shape === "cylinder");
assert(!!rod && rod.shape === "cylinder" && rod.at.z === 4030 && rod.h === 4000 && rod.rTop === ROD_R_MM && rod.tiltDeg === 90 && near(rod.rotDeg ?? 0, -90) && rod.at.x === 0 && rod.at.y === 0, "a rod along the chord at 4030: tilted flat from the path's start, turned to lie along +x");
const slanted = curtainBody([{ x: 0, y: 0 }, { x: 0, y: 3000 }], 2800, "#a98db8", { type: "item" }).parts.find((p) => p.shape === "cylinder");
assert(!!slanted && slanted.shape === "cylinder" && near(slanted.rotDeg ?? 0, 0) && slanted.h === 3000, "a wall down the plan needs no turn: a tilted cylinder already lies along +y");
assert(curtainBody([{ x: 0, y: 0 }], 3000, "#a98db8", { type: "item" }).parts.length === 0, "a path of one point is no curtain");
// 2026-11-07: a style is its pleat, a drop stops the cloth short of the floor, a rod brings posts.
const sheer = curtainBody([{ x: 0, y: 0 }, { x: 4000, y: 0 }], 4000, "#ffffff", { type: "item" }, { style: "sheer", dropMm: 2500 }).parts.find((p) => p.shape === "ribbon");
assert(!!sheer && sheer.shape === "ribbon" && sheer.pleatMm === CURTAIN_PLEATS.sheer.pleatMm && sheer.h === 2500 && sheer.at.z === 1500, "a sheer curtain's long soft pleat, its cloth 2.5 m down from a 4 m rail");
assert(curtainBody([{ x: 0, y: 0 }, { x: 4000, y: 0 }], 3000, "#ffffff", { type: "item" }, { dropMm: 9000 }).parts.find((p) => p.shape === "ribbon")?.h === 3000, "a drop longer than the height is to the floor");
const onRod = curtainBody([{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 2000 }], 2400, "#ffffff", { type: "item" }, { posts: [{ x: 0, y: 0 }, { x: 3000, y: 0 }] });
const posts = onRod.parts.filter((p) => p.shape === "box");
assert(posts.length === 2 && posts.every((p) => p.shape === "box" && p.at.z === 0 && p.h > 2400), "a rod's two posts stand from the floor past the rod, none under its arm");
assert(posts.every((p) => p.shape === "box" && p.w === POST_MM) && onRod.parts.some((p) => p.shape === "cylinder" && p.rTop === ROD_R_MM), "…the 3 cm rod on 5 cm posts it always was, with no thickness typed");
// A BARE ROD (2026-11-13 — the built-in מוט וילון placed by itself): the rod and its posts, no cloth,
// at its typed thickness.
const bareRod = curtainBody([{ x: 0, y: 0 }, { x: 3000, y: 0 }], 2400, "#ffffff", { type: "item" }, { posts: [{ x: 0, y: 0 }, { x: 3000, y: 0 }], bare: true, rodMm: 80, postMm: 100, rodColour: "#c9a24a" });
assert(!bareRod.parts.some((p) => p.shape === "ribbon") && bareRod.parts.filter((p) => p.shape === "box").length === 2, "a bare rod has no cloth — two posts and a rod");
assert(bareRod.parts.some((p) => p.shape === "cylinder" && p.rTop === 40) && bareRod.parts.every((p) => p.shape !== "box" || p.w === 100), "…an 8 cm rod on 10 cm posts when that is what was typed");
assert(onRod.parts.filter((p) => p.shape === "cylinder").length === 2, "…and the rod bends round its corner, one length per stretch");

assert(ceilingUndersideMm(4000, 600) === 2800, "under a 4 m ceiling a chandelier's underside is at 2.8 m");
assert(ceilingUndersideMm(6000, 1900) === 4100 && ceilingUndersideMm(6000, 1000) === 4800, "…and one taller than that clearance hangs its own height below the ceiling, never through it");
assert(ceilingUndersideMm(null, 600) === 3000, "under open sky it hangs at 3 m");
assert(ceilingUndersideMm(800, 600) === 0, "…and never below the floor");

// 2026-11-07: a SAIL — a 4 × 3 m quad tied at 3 m, 3.2 m, 2.6 m and 2.8 m, sagging 40 cm; one post.
const quad = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
const sail = sailBody({ polygon: quad, heights: [3000, 3200, 2600, 2800], sagMm: 400, posts: [quad[2]] }, "#f4f1ea");
const sheet = sail.parts.find((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet")!;
const g = sheet.rows;
assert(!!sheet && g.length === SAIL_GRID + 1 && g.every((r) => r.length === SAIL_GRID + 1), "a sail is one sheet, a 12 × 12 grid");
assert(near(g[0][0].z, 3000) && near(g[0][SAIL_GRID].z, 3200) && near(g[SAIL_GRID][SAIL_GRID].z, 2600) && near(g[SAIL_GRID][0].z, 2800), "…its corners at their tie heights");
assert(near(g[6][6].z, 2900 - 400) && near(g[6][6].x, 2000) && near(g[6][6].y, 1500), "…its middle 40 cm under the ties' mean");
assert(near(g[0][6].z, 3100), "…every edge taut between its ties");
assert(sail.material.kind === "fabric" && sail.material.colour === "#f4f1ea", "…in its cloth");
const pole = sail.parts.find((p) => p.shape === "cylinder");
assert(!!pole && pole.at.x === 4000 && pole.at.z === 0 && pole.shape === "cylinder" && pole.h > 2600, "a pole from the ground to the tie on a post of its own");
const tri = sailGrid([{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 1500, y: 3000 }], [3000, 3000, 3600], 300, 6);
const centroid = tri[2][3];
assert(near(centroid.x, 1500) && near(centroid.y, 1000) && near(centroid.z, 3200 - 300), "a triangle sags at its centroid, under its ties' mean");
assert(partSpan(sheet)[1] === 3200 && flipPart(sheet, 4000).shape === "sheet", "a sheet's span is its grid's");
// A SWAG — a 6 m run at 3.5 m, four scallops, 30 cm of sag, 1.2 m wide.
const run: ClothRun = { a: { x: 0, y: 0 }, b: { x: 6000, y: 0 }, heightMm: 3500, sagMm: 300, widthMm: 1200, waves: 4, lengthMm: 6000, lights: false };
const swag = ceilingDrapeBody([run, { ...run, a: { x: 0, y: 1500 }, b: { x: 6000, y: 1500 } }], "#f3ede2");
const strips = swag.parts.filter((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet");
assert(strips.length === 2 && swag.emitters.length === 0 && swag.parts.length === 2, "a canopy's runs are a swag each, and nothing else without lights");
// …with fairy lights woven in: a warm point and a faint emitter at every light, under the cloth.
const lit = ceilingDrapeBody([{ ...run, lights: true }], "#f3ede2");
const fairy = lit.parts.filter((p): p is Extract<Part, { shape: "sphere" }> => p.shape === "sphere");
assert(fairy.length === 24 && lit.emitters.length === 24 && fairy.every((p) => p.material?.kind === "emissive" && p.at.z < 3500 && p.at.z > 3500 - 300 - 45 - FAIRY_R_MM * 2 - 1e-6), `a lit run: twenty-four fairy lights under its cloth (${fairy.length})`);
assert(lit.emitters.every((e) => e.strength < 0.4), "…each too faint to be taken for a candle");
// ONE SWAG hung from 4 m down to 2.6 m, 70 cm deep (2026-11-13): its line runs from one height to
// the other, the cloth under it, and a light near the low end hangs under the LOW end's line.
const slope: ClothRun = { ...run, heightMm: 4000, heightBMm: 2600, waves: 1, sagMm: 700, lights: true };
const sloped = ceilingDrapeBody([slope], "#f3ede2");
const slopeEdge = sloped.parts.find((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet")!.rows[0];
assert(Math.abs(slopeEdge[0].z - 4000) < 1 && Math.abs(slopeEdge[slopeEdge.length - 1].z - 2600) < 1, "a swag hung end to end at two heights starts at one and ends at the other");
const midCol = slopeEdge[Math.floor(slopeEdge.length / 2)];
assert(Math.abs(midCol.z - (3300 - 700)) < 1, `…its middle its depth under the line between them (${Math.round(midCol.z)})`);
const lastLight = sloped.parts.filter((p): p is Extract<Part, { shape: "sphere" }> => p.shape === "sphere").reduce((a, q) => (q.at.x > a.at.x ? q : a));
assert(lastLight.at.z < 2700 && lastLight.at.z > 2400, `…and its lights ride it down (${Math.round(lastLight.at.z)})`);
const spine = sloped.parts.find((p): p is Extract<Part, { shape: "sheet" }> => p.shape === "sheet")!.rows[SWAG_ONE_ACROSS / 2];
assert(spine.length === SWAG_ONE_ALONG + 1 && spine[SWAG_ONE_ALONG / 2].z < midCol.z - 100 && Math.abs(spine[0].z - 4000) < 1, "…one swag bellies between its edges and is tied tight at its ends");
const mid = strips[0].rows[SWAG_ACROSS / 2];
const atS = (s: number) => mid[Math.round(s * (mid.length - 1))];
assert(near(atS(0).z, 3500) && near(atS(1 / 4).z, 3500) && near(atS(1 / 8).z, 3500 - 300 - 45), "it hangs from its height where gathered and sags in every scallop");
const edge = strips[0].rows[0];
assert(near(Math.abs(edge[0].y), 600 * 0.7) && near(Math.abs(edge[Math.round((edge.length - 1) / 8)].y), 600), "…gathered to 70% of its width, full width mid-scallop");

// The supplier gaps round 1 — pieces: a straw pendant is open underneath, a Maria Theresa's arms are
// glass, amber crystal is amber.
{
  const straw = overheadKindBody("chandelier", rowCtxOf(400, 400, { pieces: { shade: { material: "rattan", colour: "#c9a66b" } } }, { count: 1, drawStyle: "pendants" }));
  const shell = straw.parts.find((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.material?.colour === "#c9a66b");
  assert(!!shell && shell.material?.kind === "fabric" && shell.material.twoSided === true && shell.profile[0].r > 30, "a straw pendant: an opaque woven shade, seen from inside, open underneath");
  const glassy = overheadKindBody("chandelier", ctxOf(400, 400, { count: 1, drawStyle: "pendants" }));
  assert(glassy.parts.some((p) => p.shape === "lathe" && p.material?.kind === "glass"), "…and with no pieces, glass as before");
  const mt = overheadKindBody("chandelier", rowCtxOf(900, 800, { pieces: { arms: { material: "glass-clear" }, crystal: { colour: "#d9a650" } } }, { count: 8, drawStyle: "arms", tone: "#c9a24a" }));
  assert(mt.parts.some((p) => p.material?.kind === "glass") && mt.parts.some((p) => p.material?.kind === "metal"), "Maria Theresa: glass arms on a gold frame");
  assert(!mt.parts.some((p) => p.material === CRYSTAL) && mt.parts.some((p) => p.material?.kind === "crystal" && p.material.colour === "#d9a650"), "…every crystal re-dressed amber");
  assert(openBelow([{ r: 0, z: 0 }, { r: 0.6, z: 0.05 }, { r: 1, z: 0.5 }, { r: 0.2, z: 1 }])[0].r === 0.6, "a shade's profile is opened at its lowest real rim");
}

// The supplier gaps round 3 — a bare bulb is its own glass, a cloud spreads the drops, a cage is open.
{
  const lathes = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe");
  const bare = overheadKindBody("chandelier", ctxOf(200, 400, { count: 1, drawStyle: "pendants", chandelier: { profile: PENDANT_GLASS.edison, bare: true } }));
  assert(lathes(bare).length === 1 && bare.parts.some((p) => p.material?.kind === "emissive") && bare.emitters.length === 1, "a bare Edison bulb: one glass, its own filament lit, no bulb inside it");
  const caged = overheadKindBody("chandelier", rowCtxOf(300, 400, { pieces: { shade: { material: "metal", colour: "#1f1f1f", open: true } } }, { count: 1, drawStyle: "pendants" }));
  assert(caged.parts.filter((p) => p.shape === "torus").length >= 3 && lathes(caged).length === 1 && lathes(caged)[0].material?.kind === "glass", "a wire cage: ribs and rings, the bulb inside it seen");
  const cloudZ = (cloud: boolean) => {
    const b = overheadKindBody("chandelier", ctxOf(800, 1200, { count: 12, drawStyle: "pendants", chandelier: { equal: true, ...(cloud ? { drops: "cloud" as const } : {}) } }));
    return new Set(globesOf(b).map((p) => Math.round(p.at.z)));
  };
  assert(cloudZ(true).size > cloudZ(false).size, "a cloud hangs its globes at more drops than the even steps");
  // The hard pass of 2026-11-26: LEVEL drops, shades on the candles, a fringe under every drum, and
  // one tube of glass that fills its row's height.
  const level = overheadKindBody("chandelier", ctxOf(800, 1200, { count: 6, drawStyle: "pendants", chandelier: { equal: true, drops: "level" } }));
  assert(new Set(globesOf(level).map((p) => Math.round(p.at.z))).size === 1 && Math.min(...lathes(level).map((p) => p.at.z)) === 0, "level: every globe at one drop, the lowest");
  const shaded = overheadKindBody("chandelier", rowCtxOf(1200, 600, { pieces: { shade: { material: "velvet", colour: "#ede3cf" } } }, { count: 8, drawStyle: "arms", chandelier: { armShades: true } }));
  const cones = lathes(shaded).filter((p) => p.profile.length === 2 && p.profile[0].r > p.profile[1].r);
  assert(cones.length === 8 && cones.every((p) => p.material?.kind === "fabric" && p.material.colour === "#ede3cf" && p.material.twoSided), "arm shades: a cream cloth cone over every candle, open");
  const tubes = lathes(overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, drawStyle: "arms", chandelier: { armShades: "tube" } }))).filter((p) => p.profile.length === 2 && p.profile[0].r === p.profile[1].r);
  assert(tubes.length === 8 && tubes.every((p) => p.material?.kind === "glass"), "…or a frosted glass tube round each");
  const fringed = overheadKindBody("chandelier", { ...ctxOf(1000, 1400, { count: 6, drawStyle: "drums", chandelier: { tiers: 3 } }), lamp: { fringe: { lengthMm: 350, colour: "#dccfbd" } } });
  const fringes = fringed.parts.filter((p): p is Extract<Part, { shape: "ribbon" }> => p.shape === "ribbon");
  assert(fringes.length === 3 && fringes.every((p) => p.h === 350 && p.material?.colour === "#dccfbd"), "drums: a fringe under every tier, as long as the row says, in its colour");
  const chimney = overheadKindBody("chandelier", ctxOf(160, 1000, { count: 1, drawStyle: "pendants", chandelier: { profile: PENDANT_GLASS.cylinder } }));
  const glass = lathes(chimney).find((p) => p.profile.length > 10)!;
  assert(partSpan(glass)[1] - partSpan(glass)[0] > 850, `one tube of glass fills its row's height (${Math.round(partSpan(glass)[1] - partSpan(glass)[0])} of 1000)`);
  const ball = overheadKindBody("chandelier", ctxOf(160, 1000, { count: 1, drawStyle: "pendants" }));
  const globe = lathes(ball).find((p) => p.profile.length > 10)!;
  assert(partSpan(globe)[1] - partSpan(globe)[0] <= 160 + 1e-6, "…a closed ball still hangs at most twice its radius tall");
}

// Item editor plan 1, task 8 — a pendant's shade and a drum read their finishes (lib/catalog/finish.ts):
// the globes (and the shade they inherit from) and the drum, read off the row's own levels.
{
  const lathes = (b: ItemBuild) => b.parts.filter((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe");
  const pendant = (appearance: Record<string, unknown>, d = 400) => overheadKindBody("chandelier", rowCtxOf(d, 400, appearance, { count: 1, drawStyle: "pendants" }));
  const globes = (b: ItemBuild) => lathes(b).filter((p) => p.piece === "globes");
  // The old shade piece and the new finish are the same pendant.
  const same = (a: ItemBuild, b: ItemBuild) => JSON.stringify(a) === JSON.stringify(b);
  assert(same(pendant({ pieces: { shade: { material: "rattan", colour: "#c9a66b" } } }), pendant({ finishes: { shade: { material: "rattan", colour: "#c9a66b" } } })), "a straw pendant: the old shade piece and the new finish build the same");
  const straw = globes(pendant({ finishes: { globes: { material: "rattan", colour: "#c9a66b" } } }))[0];
  assert(straw.material?.kind === "fabric" && straw.material.colour === "#c9a66b" && straw.material.twoSided === true && straw.profile[0].r > 30, "a straw globe finish of its own: woven, seen from inside, open underneath");
  // The ROOT is the frame's: a metal row's globes are still glass (the tree would hand them its metal).
  assert(globes(pendant({ material: "metal" })).every((p) => p.material?.kind === "glass"), "a metal pendant row: its globes glass, as before");
  // Open on the finish: a cage.
  const cage = pendant({ finishes: { shade: { open: true, material: "metal", colour: "#1f1f1f" } } });
  assert(cage.parts.filter((p) => p.shape === "torus" && p.piece === "globes").length >= 3 && lathes(cage).some((p) => p.piece === "bulb" && p.material?.kind === "glass"), "an open shade finish: a wire cage round its bulb");
  // Stripes down a pendant's shade fitted round it.
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [30, 30], direction: "along" };
  const striped = globes(pendant({ finishes: { globes: { material: "velvet", colour: "#ffffff", pattern: ST } } }))[0];
  const rep = striped.material?.pattern?.kind === "stripes" ? striped.material.pattern.widthsMm.reduce((a, b) => a + b, 0) : NaN;
  const n = (2 * Math.PI * Math.max(...striped.profile.map((q) => q.r))) / rep;
  assert(Math.abs(n - Math.round(n)) < 1e-6 && rep !== 60, `a striped pendant shade: a whole number of repeats round it (${n.toFixed(4)})`);
  // A drum in its own colour, lit; the old shade piece the same as the finish.
  const drum = (appearance: Record<string, unknown>) => overheadKindBody("chandelier", rowCtxOf(1000, 1400, appearance, { count: 6, drawStyle: "drums", chandelier: { tiers: 3 } }));
  const cloth = (b: ItemBuild) => b.parts.filter((p) => p.piece === "drum" && p.material?.kind === "lit");
  assert(cloth(drum({ finishes: { drum: { colour: "#334455" } } })).length === 3 && cloth(drum({ finishes: { drum: { colour: "#334455" } } })).every((p) => p.material?.colour === "#334455"), "a drum finish of its own: every drum that colour, lit");
  assert(same(drum({ pieces: { shade: { colour: "#334455" } } }), drum({ finishes: { shade: { colour: "#334455" } } })), "…the old shade piece and the new shade finish build the same drums");
}

// Item editor plan 1, task 9 — a chandelier's frame, arms, candles, arm shades, crystal and each tier
// in their own finishes (lib/catalog/finish.ts), read off the row's own levels. The ROOT is the
// frame's: the whole item's colour, material, pattern and shine build the frame (and the arms and the
// tier rings it carries) — never the crystal, the candles, the shades.
{
  const ch = (appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}, d = 1000, h = 800) => overheadKindBody("chandelier", rowCtxOf(d, h, appearance, { count: 8, ...extra }));
  const bare = (extra: Partial<ItemContext> = {}, d = 1000, h = 800) => overheadKindBody("chandelier", ctxOf(d, h, { count: 8, ...extra }));
  // (An instanced request names its row — a context with no row has none to name: not what is built.)
  const json = (b: ItemBuild) => JSON.stringify(b, (k, v) => (k === "tag" ? undefined : v));
  const isStone = (p: Part) => p.piece === "crystal" || !!p.piece?.endsWith(".stones");
  const stones = (b: ItemBuild) => b.parts.filter(isStone);
  const tagged = (b: ItemBuild, piece: string) => b.parts.filter((p) => p.piece === piece);
  const is = (p: Part, colour: string, kind: string) => p.material?.colour === colour && p.material.kind === kind;
  const GOLD = "#c9a24a";
  const OPTS: (ItemContext["chandelier"] | undefined)[] = [undefined, { crystals: "strands" }, { tiers: 3, crystals: "garlands" }, { armShades: true }, { armShades: "tube" }, { crystals: "none" }];
  // The old pieces, and the same written as finishes.
  const OLD = [
    { frame: { colour: "#1f1f1f", material: "metal" }, arms: { material: "glass-clear" }, crystal: { colour: "#d9a650" }, shade: { material: "velvet", colour: "#ede3cf" } },
    { frame: { colour: "#f4f2ee" }, arms: { colour: "#334455" }, crystal: { material: "wood", colour: "#b98c5e" }, shade: { colour: "#a3182a" } },
  ];
  for (const style of CHANDELIER_STYLES)
    for (const opts of OPTS)
      for (const tone of [GOLD, "#f7f6fc"]) {
        const extra: Partial<ItemContext> = { drawStyle: style, tone, ...(opts ? { chandelier: opts } : {}) };
        const what = `${style} ${JSON.stringify(opts ?? {})} ${tone}`;
        // No finishes: a row that says nothing builds the picture a context with no row builds, part
        // for part, material for material.
        assert(json(ch({}, extra)) === json(bare(extra)), `no finishes, the picture it always was: ${what}`);
        for (const old of OLD) assert(json(ch({ pieces: old }, extra)) === json(ch({ finishes: old }, extra)), `the old pieces and the same finishes build the same chandelier: ${what} ${JSON.stringify(old)}`);
      }

  // The look itself (chandelierLookOf): nothing said, the frame in the tone's metal, the arms the
  // same object, cream wax, the clear crystal and every ring the frame; a metal row, the metal the
  // frame's alone.
  const L0 = chandelierLookOf(GOLD, undefined, undefined);
  assert(L0.arms === L0.frame && L0.frame.colour === GOLD && L0.frame.kind === "metal" && L0.candles.colour === CANDLE_SLEEVE && L0.stone("crystal") === CRYSTAL && L0.stone("tier:1.stones") === CRYSTAL && L0.ring(1, L0.frame) === L0.frame && !L0.frameSaid, "the look with nothing said: a gold frame, its arms, cream candles, clear crystal, the rings the frame");
  const LM = chandelierLookOf(GOLD, "metal", chandelierFinishesOf({ material: "metal" } as unknown as MapAppearance, "row", undefined, "arms"), "arms");
  assert(LM.stone("crystal") === CRYSTAL && LM.candles.colour === CANDLE_SLEEVE && LM.armShade(true).kind === "lit" && !LM.frameSaid && LM.frame.kind === "metal", "a metal row: its metal the frame's alone — not the crystal, the wax or the arm shades");

  // A tier's stones in their own colour: only that tier's beads — every other stone the clear crystal.
  const TIERED: Partial<ItemContext>[] = [
    { drawStyle: "crystal", chandelier: { tiers: 3, crystals: "strands" } },
    { drawStyle: "arms", chandelier: { tiers: 3 } },
    { drawStyle: "arms", chandelier: { tiers: 3, crystals: "garlands" } },
    { drawStyle: "prisms", chandelier: { tiers: 3 } },
    { drawStyle: "empire", chandelier: { tiers: 2 } },
    { drawStyle: "hoop", chandelier: { tiers: 2, crystals: "strands" } },
  ];
  for (const extra of TIERED) {
    const what = `${extra.drawStyle} ${JSON.stringify(extra.chandelier)}`;
    const plain = ch({}, extra);
    const amber1 = ch({ finishes: { "tier:1.stones": { colour: "#d9a441" } } }, extra);
    const one = tagged(amber1, "tier:1.stones");
    const rest = stones(amber1).filter((p) => p.piece !== "tier:1.stones");
    assert(one.length > 0 && one.every((p) => is(p, "#d9a441", "crystal")), `{ "tier:1.stones": amber } colours tier 1's beads: ${what} (${one.length})`);
    assert(rest.length > 0 && rest.every((p) => p.material === CRYSTAL), `…and no other bead: ${what}`);
    assert(JSON.stringify(amber1.parts.filter((p) => !isStone(p))) === JSON.stringify(plain.parts.filter((p) => !isStone(p))), `…nor anything that is not a stone: ${what}`);
    // The crystal: every bead, every tier's and its own.
    const amber = ch({ finishes: { crystal: { colour: "#d9a441" } } }, extra);
    assert(stones(amber).length === stones(plain).length && stones(amber).every((p) => is(p, "#d9a441", "crystal")), `{ crystal: amber } colours every bead: ${what}`);
    // A tier's own beats the crystal's.
    const both = ch({ finishes: { crystal: { colour: "#d9a441" }, "tier:0.stones": { material: "metal", colour: "#1f1f1f" } } }, extra);
    assert(tagged(both, "tier:0.stones").every((p) => is(p, "#1f1f1f", "metal")) && stones(both).filter((p) => p.piece !== "tier:0.stones").every((p) => is(p, "#d9a441", "crystal")), `…a tier's own stones over the crystal's: ${what}`);
  }
  for (const style of CHANDELIER_STYLES) {
    const plain = ch({}, { drawStyle: style });
    if (!stones(plain).length) continue;
    const amber = ch({ finishes: { crystal: { colour: "#d9a441" } } }, { drawStyle: style });
    assert(stones(amber).every((p) => is(p, "#d9a441", "crystal")) && !amber.parts.some((p) => p.material === CRYSTAL), `{ crystal: amber } leaves no clear bead: ${style}`);
  }

  // The candles: their colour reaches the wax — every sleeve, none left cream — and the flames stay lit.
  for (const extra of [{ drawStyle: "arms" }, { drawStyle: "crystal" }, { drawStyle: "arms", chandelier: { armShades: true } }] as Partial<ItemContext>[]) {
    const black = ch({ finishes: { candles: { colour: "#111111" } } }, extra);
    const wax = tagged(black, "candles").filter((p) => p.shape === "cylinder");
    assert(wax.length === sleeves(ch({}, extra)).length && wax.length >= 8 && wax.every((p) => is(p, "#111111", "matte")) && sleeves(black).length === 0, `candle colour reaches the wax: ${extra.drawStyle}${extra.chandelier ? " shaded" : ""}`);
    assert(tagged(black, "candles").filter((p) => p.shape === "sphere").every((p) => p.material?.kind === "emissive") && black.emitters.length === ch({}, extra).emitters.length, "…the flames still the light");
    assert(tagged(black, "armShades").length === tagged(ch({}, extra), "armShades").length, "…a shade still over every candle");
  }

  // The frame, and the root that is its: the column, the crown, the chain — and the arms and the tier
  // rings with it; never the crystal or the wax.
  // (Since 2026-12-08 the column, the crown and the chain are parts of their own under the frame, the
  // drip pans under the arms — the frame's family all the same.)
  const FAMILY = ["frame", "column", "crown", "chain", "arms", "bobeches"];
  const frameParts = (b: ItemBuild) => b.parts.filter((p) => FAMILY.includes(p.piece ?? "") || /^tier:\d+$/.test(p.piece ?? ""));
  for (const fin of [{ frame: { colour: "#1f1f1f", material: "metal" } }, { item: { colour: "#1f1f1f" } }]) {
    for (const style of ["arms", "crystal", "hoop", "prisms", "empire", "rings"] as const) {
      const b = ch({ finishes: fin }, { drawStyle: style });
      const fp = frameParts(b).filter((p) => p.material?.kind !== "emissive" && p.material?.kind !== "glass");
      assert(fp.length > 0 && fp.every((p) => is(p, "#1f1f1f", "metal")) && b.material.colour === "#1f1f1f" && b.material.kind === "metal", `${JSON.stringify(fin)}: a black frame, its arms and its rings — ${style}`);
      assert(stones(b).every((p) => p.material === CRYSTAL) && tagged(b, "candles").filter((p) => p.shape === "cylinder").every((p) => p.material?.colour === CANDLE_SLEEVE), `…its crystal clear and its candles cream: ${style}`);
    }
  }
  assert(stones(ch({ material: "metal" }, { drawStyle: "arms" })).every((p) => p.material === CRYSTAL), "a metal row's crystal is crystal (the root's material is the frame's)");
  const ownArms = ch({ finishes: { arms: { colour: "#334455" } } }, { drawStyle: "arms" });
  assert(tagged(ownArms, "arms").every((p) => is(p, "#334455", "metal")) && tagged(ownArms, "frame").filter((p) => p.material?.kind === "metal").every((p) => p.material?.colour === GOLD), "arms of their own: blue arms on a gold frame");

  // A tier's ring in its own finish (tier:<k> → tiers → the frame): only that ring.
  const red1 = ch({ finishes: { "tier:1": { colour: "#aa0000" } } }, { drawStyle: "crystal" });
  assert(tagged(red1, "tier:1").length > 0 && tagged(red1, "tier:1").every((p) => is(p, "#aa0000", "metal")) && tagged(red1, "tier:0").every((p) => is(p, GOLD, "metal")), "{ \"tier:1\": red }: the upper ring red, the lower the frame's gold");
  const redAll = ch({ finishes: { tiers: { colour: "#aa0000" } } }, { drawStyle: "rings", chandelier: { tiers: 3 } });
  assert([0, 1, 2].every((k) => tagged(redAll, `tier:${k}`).length > 0 && tagged(redAll, `tier:${k}`).every((p) => is(p, "#aa0000", "metal"))), "{ tiers: red }: every ring");
  // Drums: a pale cloth's rims are gold until the frame says otherwise; a tier's rims its own.
  const drums = (fin: Record<string, unknown>) => ch(fin, { count: 6, drawStyle: "drums", tone: "#f4f2ee", chandelier: { tiers: 3 } }, 1000, 1400);
  const rims = (b: ItemBuild, k: number) => tagged(b, `tier:${k}`);
  assert([0, 1, 2].every((k) => rims(drums({}), k).every((p) => is(p, GOLD, "metal"))), "drums on a pale cloth: gold rims, as before");
  assert([0, 1, 2].every((k) => rims(drums({ finishes: { frame: { colour: "#1f1f1f" } } }), k).every((p) => is(p, "#1f1f1f", "metal"))), "…a frame of its own: the rims are the frame");
  assert([0, 1, 2].every((k) => rims(drums({ finishes: { item: { colour: "#1f1f1f" } } }), k).every((p) => is(p, "#1f1f1f", "metal"))), "…the whole item's colour is the frame's: so are the rims");
  assert(rims(drums({ material: "metal" }), 0).every((p) => is(p, GOLD, "metal")), "…the row's material alone leaves them gold (it was always the drums' metal)");
  const drum0 = drums({ finishes: { "tier:0": { colour: "#aa0000" } } });
  assert(rims(drum0, 0).every((p) => is(p, "#aa0000", "metal")) && rims(drum0, 1).every((p) => is(p, GOLD, "metal")), "…a tier's rims in its own colour, the others gold");

  // Arm shades in their own finish, over the shade's.
  const velvetShades = ch({ finishes: { armShades: { material: "velvet", colour: "#ede3cf" } } }, { drawStyle: "arms", chandelier: { armShades: true } });
  assert(tagged(velvetShades, "armShades").length === 8 && tagged(velvetShades, "armShades").every((p) => is(p, "#ede3cf", "fabric") && p.material?.twoSided === true), "arm shades of their own: a velvet cone over every candle");

  // A pattern on the frame runs a whole number of times round the turned column.
  const ST: Pattern = { kind: "stripes", colours: ["#ffffff", "#1f3a5f"], widthsMm: [30, 30], direction: "along" };
  const striped = ch({ finishes: { frame: { pattern: ST } } }, { drawStyle: "arms" });
  const col = tagged(striped, "column").find((p): p is Extract<Part, { shape: "lathe" }> => p.shape === "lathe" && p.at.z === 0)!;
  const rep = col.material?.pattern?.kind === "stripes" ? col.material.pattern.widthsMm.reduce((a, b) => a + b, 0) : NaN;
  const turns = (2 * Math.PI * Math.max(...col.profile.map((q) => q.r))) / rep;
  assert(col.material?.kind === "metal" && Math.abs(turns - Math.round(turns)) < 1e-6 && rep !== 60, `a striped frame: the column wears its stripes a whole number of times round (${turns.toFixed(4)})`);
  // Item editor plan 1, task 10 — a tier's ring given a material alone keeps the colour it inherits
  // (its tier's, else the frame's): a black chandelier's wooden ring is black wood, not wood's own tone.
  const woodRing = ch({ finishes: { item: { colour: "#111111" }, "tier:1": { material: "wood" } } }, { drawStyle: "crystal" });
  assert(tagged(woodRing, "tier:1").length > 0 && tagged(woodRing, "tier:1").every((p) => p.material?.colour === "#111111" && p.material.texture === "wood") && tagged(woodRing, "tier:0").every((p) => is(p, "#111111", "metal")), '{ item: black, "tier:1": wood }: the upper ring black wood, the lower the black frame');
  const LW = chandelierLookOf(GOLD, undefined, chandelierFinishesOf({ finishes: { "tier:1": { material: "wood" } } } as unknown as MapAppearance, "row", undefined, "crystal"), "crystal");
  assert(LW.ring(1, LW.frame).colour === GOLD && LW.ring(1, LW.frame).texture === "wood", "…with nothing above it saying a colour, the ring's base's (the gold frame) in wood");
  // A stone whose own level says nothing keeps what it was built in — never the constant crystal.
  const BUILT = { colour: "#88aacc", kind: "glass" as const, opacity: 0.5 };
  assert(L0.stone("crystal", BUILT) === BUILT && L0.stone("tier:1.stones", BUILT) === BUILT && L0.stone("crystal") === CRYSTAL, "a stone with nothing said: the surface it was built in, the same object");
  const LA = chandelierLookOf(GOLD, undefined, chandelierFinishesOf({ finishes: { crystal: { colour: "#d9a441" } } } as unknown as MapAppearance, "row"));
  assert(LA.stone("crystal", BUILT).colour === "#d9a441" && LA.stone("crystal", BUILT).kind === "glass" && LA.stone("crystal").kind === "crystal", "…a colour said: what it was built in, in that colour");

  // Part shapes, Plan 1 task 1 (2026-12-08): the frame split into the column, the crown and the chain,
  // the drip pans out of the arms — each tagged, each in its parent's surface until it says otherwise.
  const plainArms = ch({}, { drawStyle: "arms" });
  const lights = tagged(plainArms, "candles").filter((p) => p.shape === "cylinder").length;
  assert(tagged(plainArms, "column").length === 1 && tagged(plainArms, "column")[0].shape === "lathe", "a classic arms chandelier: its turned column");
  assert(tagged(plainArms, "crown").length === 1 && tagged(plainArms, "crown")[0].shape === "lathe", "…its crown");
  assert(lights >= 8 && tagged(plainArms, "bobeches").length === lights, `…a drip pan under each of its ${lights} candles`);
  assert(tagged(plainArms, "chain").length === 0 && tagged(ch({}, { drawStyle: "arms", chainMm: 600 }), "chain").length === 1, "…and its chain once there is a ceiling to hang from");
  const blackFrame = ch({ finishes: { frame: { colour: "#1f1f1f", material: "metal" } } }, { drawStyle: "arms", chainMm: 600 });
  for (const k of ["column", "crown", "chain", "bobeches"]) assert(tagged(blackFrame, k).length > 0 && tagged(blackFrame, k).every((p) => is(p, "#1f1f1f", "metal")), `{ frame: black } reaches the ${k}`);
  const blueArms = ch({ finishes: { arms: { colour: "#334455" } } }, { drawStyle: "arms" });
  assert(tagged(blueArms, "bobeches").every((p) => is(p, "#334455", "metal")) && tagged(blueArms, "column").every((p) => is(p, GOLD, "metal")), "the drip pans are the arms': blue arms, blue pans, a gold column");
  const ownPans = ch({ finishes: { bobeches: { material: "glass-clear" } } }, { drawStyle: "arms" });
  assert(tagged(ownPans, "bobeches").every((p) => p.material?.kind === "glass"), "drip pans of their own: clear glass");
  const notPans = (b: ItemBuild) => JSON.stringify(b.parts.filter((p) => p.piece !== "bobeches"));
  assert(notPans(ownPans) === notPans(plainArms), "…nothing else changed");
}
// Every arm a recipe builds is NAMED (Part.run, plan 2026-12-10 P6): the arms style's three rods per
// arm are one run, the crystal style's rod one, a sputnik's cylinder one — unique by tier and arm.
{
  const armsOf = (b: ItemBuild) => b.parts.filter((p) => p.piece === "arms");
  const twoTier = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 5, drawStyle: "arms", chandelier: { tiers: 2 } }));
  const lights = chandelierTiers(chandelierOf("arms", { tiers: 2 }), 5).map((t) => t.count);
  const runs = new Set(armsOf(twoTier).map((p) => p.run));
  assert(lights.length === 2 && lights[0] === 5 && runs.size === lights[0] + lights[1], `a 2-tier classic arms chandelier: one run per light (${lights.join(" + ")} = ${runs.size})`);
  assert([...runs].every((r) => armsOf(twoTier).filter((p) => p.run === r).length === 3), "…each run three rods");
  const crystalStyle = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, drawStyle: "crystal" }));
  assert(new Set(armsOf(crystalStyle).map((p) => p.run)).size === armsOf(crystalStyle).length && armsOf(crystalStyle).length > 0, "a crystal chandelier: one rod, one run, per arm");
  const sputnik = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 12, drawStyle: "sputnik" }));
  assert(new Set(armsOf(sputnik).map((p) => p.run)).size === 12 && armsOf(sputnik).length === 12, "a sputnik: twelve arms, twelve runs");
  for (const style of CHANDELIER_STYLES)
    for (const extra of [{}, { tiers: 2 }, { armShades: true }] as ItemContext["chandelier"][]) {
      const b = overheadKindBody("chandelier", ctxOf(1200, 600, { count: 8, drawStyle: style, chandelier: extra }));
      assert(armsOf(b).every((p) => typeof p.run === "string" && p.run.length > 0), `every primitive tagged arms has a run (${style} ${JSON.stringify(extra)})`);
    }
}
// A sweep hung upside down turns over its path AND the run it was built from (asBuilt, about the same
// `at`), or the editor would read the arm upright (final review 4a).
{
  const path = [vec3(0, 0, 0), vec3(100, 0, -40), vec3(200, 0, 30)];
  const swept: Part = { shape: "sweep", path, r: [5, 4], section: "round", at: vec3(10, 20, 300), asBuilt: { a: vec3(0, 0, 0), b: vec3(200, 0, 30), r: 5, section: "round", path } };
  const down = flipPart(swept, 1000) as Extract<Part, { shape: "sweep" }> & Part;
  assert(down.at.z === 700 && down.path.every((q, i) => q.z === -path[i].z && q.x === path[i].x), "a flipped sweep: its at at H − z, its path's heights turned over");
  assert(!!down.asBuilt && down.asBuilt.b.z === -30 && down.asBuilt.path.every((q, i) => q.z === -path[i].z && q.x === path[i].x) && down.asBuilt.r === 5, "…and its asBuilt with it, ends and points");
  assert(swept.asBuilt!.b.z === 30 && path[1].z === -40, "…the one it was given untouched");
}
// A part TIED along an arm (Part.tie) carries `from`, where the recipe put its `at`, in the item frame:
// hung upside down, `from` flips exactly as `at` does — else a second rod pass moves it from a stale
// place (plan 2026-12-11-part-shapes-3-sizes Task 8).
{
  const tie = { piece: "arms", runs: "0", f: 0.4, from: vec3(10, 20, 300) };
  const bead: Part = { shape: "sphere", r: 4, at: vec3(12, 22, 310), piece: "crystal", tie };
  const down = flipPart(bead, 1000);
  assert(down.at.z === 690 && !!down.tie?.from && down.tie.from.x === 10 && down.tie.from.y === 20 && down.tie.from.z === 700, "a flipped tied bead: its tie's from flips with its at (z 300 → 700)");
  assert(down.tie!.piece === "arms" && down.tie!.runs === "0" && down.tie!.f === 0.4 && bead.tie!.from!.z === 300, "…the rest of the tie kept, the one it was given untouched");
  const link: Part = { shape: "box", w: 6, d: 6, h: 20, at: vec3(0, 0, 400), piece: "drops", tie: { piece: "arms", runs: "1", f: 0.7, from: vec3(0, 0, 380) } };
  const linkDown = flipPart(link, 1000);
  assert(linkDown.at.z === 580 && linkDown.tie!.from!.z === 600, "a flipped tied box: its from flips by its own shape's rule, H − (z + h), as its at does");
  const fresh: Part = { shape: "sphere", r: 4, at: vec3(0, 0, 300), piece: "crystal", tie: { piece: "arms", runs: "0", f: 0.4 } };
  const freshDown = flipPart(fresh, 1000);
  assert(freshDown.tie === fresh.tie && freshDown.tie!.from === undefined, "a tie the rod pass has not set: no from invented");
}
console.log("scene overhead ok");
