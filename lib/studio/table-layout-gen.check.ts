// npm run check:layout-gen — tables laid from a guest count (./table-layout-gen.ts, EVE-212 §3.3).
import type { DesignTable, Point } from "@/lib/design-document/types";
import type { KeepOut, KeepOutArea } from "./keep-out";
import { wallGapMm } from "./keep-out";
import { footprintPolygons, insidePolys, polysBox, polysGap, type Poly } from "./proximity";
import { STANDARD_CHAIR } from "./seating";
import { generateLayouts, isLong, thinnedLayout, type LaidStyle, type TableSpec } from "./table-layout-gen";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const rect = (x0: number, y0: number, x1: number, y1: number): Poly => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const area = (key: string, poly: Poly, o: Partial<KeepOutArea> = {}): KeepOutArea => ({ key, polys: [poly], box: polysBox([poly]), meant: true, label: key, ...o });
const room = (poly: Poly, areas: KeepOutArea[] = []): KeepOut => ({ areas, regions: [poly], walls: poly.map((p, i) => [p, poly[(i + 1) % poly.length]]) });
const round: TableSpec = { key: "r180", table: { type: "עגול 180", variantId: "r180", diameterMm: 1800, seats: 12 }, footprint: { kind: "circle", diameterMm: 1800 }, seats: 12, chair: STANDARD_CHAIR };
const long: TableSpec = { key: "k240", table: { type: "אבירים", variantId: "k240", widthMm: 2400, depthMm: 1000, seats: 10 }, footprint: { kind: "rect", widthMm: 2400, depthMm: 1000 }, seats: 10, chair: STANDARD_CHAIR };
let n = 0;
const newId = () => `t${++n}`;
const all: LaidStyle[] = ["grid", "staggered", "long-rows"];
const gen = (keepOut: KeepOut, o: Partial<Parameters<typeof generateLayouts>[0]> = {}) => ((n = 0), generateLayouts({ keepOut, guests: 240, reserve: 0, capacity: null, styles: all, tables: [round, long], gapMm: 1500, newId, ...o }));

const outline = (t: DesignTable) => footprintPolygons(t.diameterMm ? round.footprint : long.footprint, t.position, t.rotation);
/** What every layout keeps, read back off the tables and not off the generator's own tests. */
function held(keepOut: KeepOut, tables: DesignTable[], gapMm: number, longRows: boolean) {
  const out = STANDARD_CHAIR.depthMm - 110;
  tables.forEach((t, i) => {
    const own = outline(t);
    assert(own[0].every((p) => insidePolys(p, keepOut.regions)), "a table stands inside the zone");
    for (const w of keepOut.walls) assert(polysGap(own, [w]).distance >= wallGapMm(STANDARD_CHAIR) - 2, "…with room to walk behind its chairs");
    for (const a of keepOut.areas) assert(polysGap(own, a.polys).distance >= out - 2, `…its chairs clear of ${a.key}`);
    for (const u of tables.slice(i + 1)) {
      const gap = polysGap(own, outline(u)).distance;
      assert(gap >= (longRows ? Math.min(gapMm, out * 2) : gapMm) - 3, `two tables ${Math.round(gap)} apart, ${gapMm} asked`);
    }
  });
  const shown = tables.filter((t) => !t.unnumbered).map((t) => t.number);
  assert(new Set(tables.map((t) => t.number)).size === tables.length && Math.max(...shown) === shown.length, "every number once, 1 to the last");
}

const dance = area("dance", rect(11000, 6000, 17000, 12000), { reason: "dance" });
const hall = room(rect(0, 0, 28000, 18000), [dance, area("door", rect(13000, 0, 15000, 1200)), area("bar", rect(1000, 16000, 5000, 17200), { meant: false })]);
const laid = gen(hall);
assert(laid.map((c) => c.key).join(" ") === "grid:r180 grid:k240 staggered:r180 staggered:k240 long-rows:k240", `a layout per style and table, no long rows of a round: ${laid.map((c) => c.key)}`);
for (const c of laid) {
  held(hall, c.tables, 1500, c.style === "long-rows");
  assert(c.fits === c.tables.length && c.wanted === Math.ceil(240 / (c.specKey === "r180" ? 12 : 10)), `${c.key}: ${c.fits}/${c.wanted}`);
}
const grid = laid[0];
assert(grid.fits === 20 && grid.seats === 240 && grid.warnings.length === 0, `240 guests at twelve is twenty tables: ${grid.fits}`);
assert(JSON.stringify(gen(hall)) === JSON.stringify(laid), "the same input, the same layout");
assert(JSON.stringify(gen(hall, { styles: ["grid"], tables: [round] })[0]) === JSON.stringify(grid), "…whatever else was asked for with it");

// Never squeezed.
const crowd = gen(hall, { guests: 1200, styles: ["grid"], tables: [round] })[0];
held(hall, crowd.tables, 1500, false);
assert(crowd.wanted === 100 && crowd.fits < 100 && crowd.warnings[0].includes("מתוך"), "too many guests: fewer tables, and it says so");
const wide = gen(hall, { guests: 1200, styles: ["grid"], tables: [round], gapMm: 1800 })[0];
held(hall, wide.tables, 1800, false);
assert(wide.fits < crowd.fits, "a wider gap holds fewer");

// The reserve, the capacity, nobody's count.
const spare = gen(hall, { reserve: 2, styles: ["grid"], tables: [round] })[0];
assert(spare.fits === 22 && spare.seats === 240 && spare.tables.filter((t) => t.reserve && t.unnumbered).length === 2, "two reserve tables, out of the count of places and of the numbering");
assert(gen(hall, { guests: 1200, reserve: 2, styles: ["grid"], tables: [round] })[0].tables.every((t) => !t.reserve), "no reserve while a guest has no seat");
assert(gen(hall, { capacity: 200, styles: ["grid"], tables: [round] })[0].warnings.length === 1, "more guests than the place is for");
const full = gen(hall, { guests: null, styles: ["grid"], tables: [round] })[0];
assert(full.fits === full.wanted && full.fits === crowd.fits && !full.warnings.length, "no guest count: as many as fit");

// Round the dance floor, not in a far corner.
const far = (c: { tables: DesignTable[] }) => Math.max(...c.tables.map((t) => Math.hypot(t.position.x - 14000, t.position.y - 9000)));
assert(far(gen(hall, { guests: 96, styles: ["grid"], tables: [round] })[0]) < 9000, "a few tables gather round the dance floor");

// A hall drawn at an angle is laid along itself; an L keeps out of its missing corner; no zone, nothing.
const turned = (deg: number) => (p: Point) => ({ x: p.x * Math.cos((deg * Math.PI) / 180) - p.y * Math.sin((deg * Math.PI) / 180), y: p.x * Math.sin((deg * Math.PI) / 180) + p.y * Math.cos((deg * Math.PI) / 180) });
const slanted = room(rect(0, 0, 28000, 18000).map(turned(30)));
for (const c of gen(slanted)) held(slanted, c.tables, 1500, c.style === "long-rows");
assert([30, 120].includes(gen(slanted, { styles: ["grid"], tables: [long] })[0].tables[0].rotation), "its tables turned with it");
const ell = room([{ x: 0, y: 0 }, { x: 26000, y: 0 }, { x: 26000, y: 9000 }, { x: 12000, y: 9000 }, { x: 12000, y: 20000 }, { x: 0, y: 20000 }]);
for (const c of gen(ell, { guests: 600 })) held(ell, c.tables, 1500, c.style === "long-rows");
assert(gen({ areas: [], walls: [], regions: [] }).length === 0 && gen(room(rect(0, 0, 2500, 2500))).length === 0, "nowhere to lay is no layout");
assert(isLong(long.footprint) && !isLong(round.footprint) && !isLong({ kind: "rect", widthMm: 1800, depthMm: 1500 }), "long is long");

// The venue's own layout, or a saved sketch's.
const own = (id: string, x: number, y: number, o: Partial<DesignTable> = {}): DesignTable => ({ id, type: "עגול 180", number: 50, position: { x, y }, rotation: 0, diameterMm: 1800, seats: 12, seated: 3, ...o });
const saved = [own("a", 3000, 3000), own("b", 8000, 3000), own("c", 14000, 9000), own("d", 24000, 15000), own("e", 20000, 3000, { groupId: "g" }), own("f", 1300, 9000)];
const thin = (guests: number | null, reserve = 0) => ((n = 0), thinnedLayout({ keepOut: hall, guests, reserve, capacity: null, key: "saved:s", style: "saved" as const, tables: saved, holdOf: outline, newId }));
const kept = thin(null)!;
assert(kept.tables.length === 4 && kept.seats === 48 && kept.warnings.length === 1, "less the one on the dance floor and the joined one, said; near a wall is the venue's own choice");
assert(kept.tables.every((t) => t.seated === undefined && !saved.some((s) => s.id === t.id)), "new tables, nobody at them yet");
assert(thin(24)!.tables.length === 2 && thin(24, 1)!.tables.length === 3 && thin(24, 1)!.seats === 24, "thinned to the guests, and the reserve");
const short = thin(100)!;
assert(short.fits === 4 && short.wanted === 9 && short.warnings[0].includes("מתוך"), `too few says so: ${short.wanted}`);

const t0 = performance.now();
gen(hall, { guests: 1200 });
const ms = performance.now() - t0;
console.log(`layout-gen ok (five layouts of a full hall in ${Math.round(ms)}ms)`);
