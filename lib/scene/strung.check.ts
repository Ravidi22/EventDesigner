// npm run check:scene-strung — a chandelier's crystal and a candlestick's drops hung on their STRAND (plan
// docs/superpowers/plans/2026-12-11-part-shapes-4-cut.md Task 4, DECIDE 28, C6), through itemBody as a
// row builds them. Kept beside the recipes so it never ships in the browser bundle (EVE-54).
import type { Footprint } from "@/lib/studio/footprint";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import type { PartForm } from "@/lib/catalog/part-forms";
import type { PartSize } from "@/lib/catalog/part-sizes";
import { finishesFor } from "@/lib/catalog/finish";
import { CHANDELIER_STYLES, chandelierOf, chandelierTiers, rectStrands } from "@/lib/catalog/chandelier";
import type { ChandelierCrystals } from "@/lib/catalog/types";
import { STONE_COUNT, STONE_SIZE_MM, STRAND_RUNS_MAX, type CustomStone, type Stone, type Strand } from "@/lib/catalog/stones";
import { STONES_MAX, STRAND_GAP_DEFAULT_MM, colourAt, dropPlaces, strandPlaces, type StonePlace } from "@/lib/catalog/strand-layout";
import { DEFAULT_TONE } from "@/components/item-symbol";
import type { InstanceRequest, ItemBuild } from "./collect";
import type { ItemContext } from "./item-context";
import { itemBody } from "./items";
import { CRYSTAL } from "./overhead";
import { hashOf, strungKeys, turnedStacks, withForms } from "./part-forms";
import { STONE_LINK_MM } from "./stone-parts";
import { rodRuns } from "./rod-forms";
import { vec3, type Part, type Vec3 } from "./types";

const assert = (ok: boolean, what: string) => {
  if (!ok) throw new Error("FAIL: " + what);
  console.log(`  ok   ${what}`);
};
const json = (v: unknown) => JSON.stringify(v);
const oct = (sizeMm: number): Stone => ({ shape: "octagon", sizeMm });
const pear = (sizeMm: number): Stone => ({ shape: "pear", sizeMm });
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const minus = (a: Vec3, b: Vec3) => vec3(a.x - b.x, a.y - b.y, a.z - b.z);

/** A row's context as lib/scene/tables.ts builds one: the appearance on its product, its finishes off it. */
function rowCtx(kind: "candlestick" | "chandelier", footprint: Footprint, heightMm: number, appearance: Record<string, unknown>, extra: Partial<ItemContext> = {}): ItemContext {
  const a = appearance as unknown as MapAppearance;
  const w = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" ? footprint.widthMm : 400;
  const d = footprint.kind === "circle" ? footprint.diameterMm : footprint.kind === "rect" ? footprint.depthMm : 400;
  const product: Product = { id: `${kind}-row`, name: kind, category: kind === "candlestick" ? "candlesticks" : "chandeliers", layer: kind === "candlestick" ? "table" : "ceiling", dimensions: { widthMm: w, depthMm: d, heightMm }, categoryFields: {}, styleTags: [], variants: [], appearance: a };
  const finishes = finishesFor(a, kind, product.id, (extra.drawStyle ?? a.symbolStyle) as string | undefined);
  return { product, resolved: undefined, footprint, widthMm: w, depthMm: d, heightMm, tone: kind === "candlestick" ? DEFAULT_TONE.candlestick : "#c9a24a", count: 1, author: false, ...(Object.keys(finishes).length ? { finishes } : {}), ...extra };
}

const D = 1000;
const H = 800;
const R = D / 2;
const ROUND: Footprint = { kind: "circle", diameterMm: D };
type Spec = NonNullable<ItemContext["chandelier"]>;
/** A chandelier row of `style`, its crystal `spec`, strung with `strand` when one is given. */
const ch = (style: string, spec: Spec, strand?: Strand, more: { forms?: Record<string, PartForm>; sizes?: Record<string, PartSize>; finishes?: Record<string, unknown>; stones?: CustomStone[] } = {}, footprint: Footprint = ROUND) => {
  const forms = { ...(more.forms ?? {}), ...(strand ? { crystal: { strand } } : {}) };
  return itemBody(
    "chandelier",
    rowCtx("chandelier", footprint, H, { shape: footprint.kind, content: "none", symbolStyle: style, ...(Object.keys(forms).length ? { forms } : {}), ...(more.sizes ? { sizes: more.sizes } : {}), ...(more.finishes ? { finishes: more.finishes } : {}), ...(more.stones ? { stones: more.stones } : {}) }, { count: 12, drawStyle: style as ItemContext["drawStyle"], chandelier: spec }),
  );
};
const isStonePiece = (p: Part) => p.piece === "crystal" || !!p.piece?.endsWith(".stones");
/** A strand's stones (the parts tagged `stone`), its links (thin rods of a stone part, no `stone` tag). */
const stonesOf = (b: ItemBuild) => b.parts.filter((p) => !!p.stone);
const linksOf = (b: ItemBuild) => b.parts.filter((p) => p.link === true);
/** A stone's top, the point it hangs from (an unrolled panel: its base + its face's height). */
const topOf = (p: Part) => (p.shape === "panel" ? p.at.z + p.faceHeightMm : p.shape === "sphere" ? p.at.z + p.r : p.shape === "cylinder" ? p.at.z + p.h : p.at.z);
const bottomOf = (p: Part) => (p.shape === "sphere" ? p.at.z - p.r : p.at.z);
const countBy = <T,>(xs: readonly T[], key: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
  return m;
};
const linksWanted = (places: readonly StonePlace[]) => places.length - new Set(places.map((p) => p.strand)).size;

// ── no strand: today's build to the digit ─────────────────────────────────────────────────────────
{
  const LEAF: CustomStone = { id: "leaf", name: "עלה", outline: [{ x: 0, y: 0 }, { x: 0.5, y: -0.4 }, { x: 0, y: -1 }, { x: -0.5, y: -0.4 }], thicknessMm: 4, facet: "flat", hang: "top" } as unknown as CustomStone;
  let n = 0;
  for (const style of CHANDELIER_STYLES)
    for (const crystals of ["drops", "strands", "garlands", "none"] as ChandelierCrystals[]) {
      const plain = ch(style, { tiers: 2, crystals });
      // A row that keeps drawn stones and a crystal form with no strand builds the same.
      const kept = ch(style, { tiers: 2, crystals }, undefined, { forms: { crystal: {} }, stones: [LEAF] });
      if (json(kept) !== json(plain)) throw new Error(`FAIL: ${style} / ${crystals}: a row with no strand built otherwise`);
      n++;
    }
  assert(n === CHANDELIER_STYLES.length * 4, `no strand: all ${n} chandelier style × crystal builds are today's, to the digit`);
  for (const drops of ["some", "full"] as const)
    for (const style of ["ring", "tiered"] as const) {
      const cs = (forms?: Record<string, PartForm>) => itemBody("candlestick", rowCtx("candlestick", { kind: "circle", diameterMm: 400 }, 600, { shape: "circle", content: "none", candles: { drops }, ...(forms ? { forms } : {}) }, { count: style === "tiered" ? 9 : 6, drawStyle: style, candles: { drops } }));
      assert(json(cs({ drops: {} })) === json(cs()), `no strand: a ${style} candlestick's ${drops} drops are today's`);
    }
  const b = ch("crystal", { tiers: 2 });
  assert(withForms(b, "chandelier", { crystal: { strand: { run: [{ stone: oct(10), count: 3 }] } } }) === b, "withForms: a strand is no turned, rod or sized form — the same build object");
  assert(strungKeys(b, undefined, []) === b, "strungKeys: no strand — the same build object");
}

// ── :t: — two rows that differ only by a strand never share a request ───────────────────────────
{
  const req: InstanceRequest = { key: "bead", parts: [], material: CRYSTAL, tag: { kind: "item", id: "x" } as unknown as InstanceRequest["tag"], at: { at: vec3(0, 0, 0), rotationDeg: 0 } } as unknown as InstanceRequest;
  const b: ItemBuild = { parts: [], material: CRYSTAL, instanced: [req], emitters: [] };
  const s1: Strand = { run: [{ stone: oct(10), count: 3 }] };
  const s2: Strand = { run: [{ stone: oct(12), count: 3 }] };
  const k1 = strungKeys(b, s1, []).instanced[0].key;
  const k2 = strungKeys(b, s2, []).instanced[0].key;
  assert(k1 === `bead:t:${hashOf(json([s1, []]))}` && k2 !== k1, `a strung request is keyed :t: by its strand and its drawn stones (${k1} / ${k2})`);
}

// ── crystal / strands: the stones where the layout lays them, linked, cut ────────────────────────
const SIX: Strand = { run: [{ stone: oct(14), count: 6 }] };
{
  const spec: Spec = { tiers: 3, crystals: "strands" };
  const c = chandelierOf("crystal", spec);
  const tiers = chandelierTiers(c, 12);
  const strand: Strand = { run: [{ stone: oct(14), count: 4 }, { stone: oct(18), count: 2 }], end: pear(26), colours: { kind: "alternate", colours: ["#aa2233", "#2233aa"] } };
  const places = strandPlaces(c, tiers, strand, R, H, []);
  const b = ch("crystal", spec, strand);
  const st = stonesOf(b);
  const seqLen = 4 + 2 + 1;
  const lowest = places.filter((p) => p.tier === 0);
  const strands0 = new Set(lowest.map((p) => p.strand)).size;
  assert(st.length === places.length && st.every((p, i) => p.piece === `tier:${places[i].tier}.stones`), `crystal / strands strung: ${st.length} stones, each tagged its tier's stones`);
  assert(lowest.length === seqLen * strands0 && countBy(st, (p) => p.piece!).get("tier:0.stones") === seqLen * strands0, `…the lowest tier hangs run × strands = ${seqLen} × ${strands0} whole`);
  for (const k of [1, 2]) {
    const want = places.filter((p) => p.tier === k).length;
    assert(countBy(st, (p) => p.piece!).get(`tier:${k}.stones`) === want && want < seqLen * new Set(places.filter((p) => p.tier === k).map((p) => p.strand)).size, `…tier ${k}: ${want} stones, cut above the tier below (Task 3)`);
  }
  assert(st.every((p, i) => Math.abs(topOf(p) - places[i].hang.z) < 1e-6 && Math.hypot(p.at.x - places[i].hang.x, p.at.y - places[i].hang.y) < 1e-6), "…each stone's top is its place's hang point");
  const links = linksOf(b);
  assert(links.length === linksWanted(places), `…one link between consecutive stones: ${links.length}`);
  assert(links.every((l) => isStonePiece(l) && !l.stone && l.shape === "cylinder" && l.rTop === STONE_LINK_MM && l.rBottom === STONE_LINK_MM) && b.parts.filter((p) => isStonePiece(p) && !p.stone && p.shape === "cylinder" && p.rTop === STONE_LINK_MM).every((p) => p.link), "…every link is TAGGED a link (Part.link), and only the links");
  // I-3: stones that touch (a gap of 0) are strung with nothing between them; a gap of 1 mm keeps its link.
  const at = (gapMm: number) => ch("crystal", spec, { ...strand, gapMm });
  assert(linksOf(at(0)).length === 0 && stonesOf(at(0)).length > 0, `a gap of 0: ${stonesOf(at(0)).length} stones touching, no link`);
  assert(linksOf(at(1)).length === linksWanted(strandPlaces(c, tiers, { ...strand, gapMm: 1 }, R, H, [])), "a gap of 1 mm: every link kept");
  // A link runs from a stone's bottom to the next one's top: a gap long (rod: at least 1 mm).
  assert(links.every((l) => l.shape === "cylinder" && Math.abs(l.h - Math.max(1, STRAND_GAP_DEFAULT_MM)) < 1e-6), "…each a gap long, from one stone's foot to the next one's top");
  const idx = new Map<number, number>();
  const colours = places.map((p) => {
    const i = idx.get(p.strand) ?? 0;
    idx.set(p.strand, i + 1);
    return colourAt(strand.colours, i, 0, p.strand);
  });
  assert(st.every((p, i) => p.material?.colour === colours[i] && p.material?.kind === "crystal" && p.stone?.colour === colours[i]), "…coloured as colourAt (alternate), still cut crystal, the colour on the stone's tag too");
  const old = ch("crystal", spec);
  assert(!b.parts.some((p) => p.piece?.endsWith(".stones") && p.shape === "sphere"), "…no bead of today's strands is left");
  assert(json(b.parts.filter((p) => !isStonePiece(p))) === json(old.parts.filter((p) => !isStonePiece(p))), "…and everything that is not crystal is as built");

  // The finish of a tier's stones still dresses them (look.stone): its material and colour, a strand's colour over it.
  const plainStrand: Strand = { run: [{ stone: oct(14), count: 4 }] };
  const amber = ch("crystal", spec, plainStrand, { finishes: { "tier:0.stones": { colour: "#d9a441" } } });
  const s0 = stonesOf(amber).filter((p) => p.piece === "tier:0.stones");
  const sRest = stonesOf(amber).filter((p) => p.piece !== "tier:0.stones");
  assert(s0.length > 0 && s0.every((p) => p.material?.colour === "#d9a441" && p.material?.kind === "crystal") && sRest.every((p) => p.material === CRYSTAL), `{ "tier:0.stones": amber } dresses tier 0's ${s0.length} stones; every other stone the clear crystal`);
  assert(linksOf(amber).filter((p) => p.piece === "tier:0.stones").every((p) => p.material?.colour === "#d9a441"), "…and its links");
  const metal = ch("crystal", spec, strand, { finishes: { "tier:0.stones": { material: "metal", colour: "#1f1f1f" } } });
  const m0 = stonesOf(metal).filter((p) => p.piece === "tier:0.stones");
  assert(m0.length > 0 && m0.every((p) => p.material?.kind === "metal" && (p.material?.colour === "#aa2233" || p.material?.colour === "#2233aa")), "…a metal finish builds them in metal, the strand's colours over it");

  // C6: a three-tier crystal / strands piece strung with 6 octagons builds at most twice today's crystal parts.
  const today = old.parts.filter(isStonePiece).length;
  const six = ch("crystal", spec, SIX);
  const strung = six.parts.filter(isStonePiece).length;
  console.log(`  C6   three tiers, crystal / strands: today ${today} crystal parts; strung with 6 octagons ${strung} (${stonesOf(six).length} stones + ${linksOf(six).length} links); ×${(strung / today).toFixed(2)}`);
  assert(strung <= 2 * today, `C6: strung with 6 octagons builds ${strung} ≤ 2 × ${today} crystal parts`);
}

// ── the other styles: drops, garlands, a basket, a spiral, a linear piece ─────────────────────────
{
  for (const [style, spec] of [["crystal", { tiers: 2, crystals: "drops" }], ["crystal", { tiers: 2, crystals: "garlands" }], ["hoop", { tiers: 2, crystals: "strands" }], ["empire", { tiers: 2 }], ["spiral", {}]] as [string, Spec][]) {
    const c = chandelierOf(style, spec);
    const places = strandPlaces(c, chandelierTiers(c, 12), SIX, R, H, []);
    const b = ch(style, spec, SIX);
    const st = stonesOf(b);
    assert(places.length > 0 && st.length === places.length && st.every((p, i) => p.piece === (places[i].tier === undefined ? "crystal" : `tier:${places[i].tier}.stones`)) && linksOf(b).length === linksWanted(places), `${style} / ${spec.crystals ?? "its own"}: ${st.length} stones where the layout lays them, ${linksOf(b).length} links`);
    if (style === "empire" || style === "spiral") assert(!b.parts.some((p) => isStonePiece(p) && p.shape === "sphere" && !p.stone && (style === "spiral" || p.piece !== "crystal")), `…${style}: none of today's beads left on its strands`);
  }
  // A garland's pendant links from the chain's lowest point.
  const gar: Strand = { run: [{ stone: oct(12), count: 2 }], end: pear(30) };
  const c = chandelierOf("crystal", { tiers: 1, crystals: "garlands" });
  const places = strandPlaces(c, chandelierTiers(c, 12), gar, R, H, []);
  const b = ch("crystal", { tiers: 1, crystals: "garlands" }, gar);
  const ends = places.map((p, i) => ({ p, i })).filter(({ p }) => p.end);
  const links = linksOf(b);
  assert(ends.length > 0 && ends.every(({ p }) => links.some((l) => dist(l.at, p.hang) <= 15 && l.at.z >= p.hang.z - 1e-6)), `a garland's ${ends.length} pendants each hang on a link from the chain's lowest point`);

  // A LINEAR piece: each strand round its rectangle a free drop from the frame, never cut (T3-a).
  const RECT: Footprint = { kind: "rect", widthMm: 1200, depthMm: 400 } as Footprint;
  const lin = ch("linear", { crystals: "strands" }, SIX, {}, RECT);
  const pts = rectStrands(1200, 400);
  const topZ = H * 0.92;
  const want = pts.flatMap((p, i) => dropPlaces({ x: p.x, y: p.y, z: topZ }, SIX, -Infinity, [], i));
  const ls = stonesOf(lin);
  assert(ls.length === pts.length * 6 && ls.length === want.length && ls.every((p, i) => p.piece === "crystal" && Math.abs(topOf(p) - want[i].hang.z) < 1e-6), `linear / strands: ${pts.length} strands × 6 stones, each from the frame (${ls.length})`);
  assert(linksOf(lin).length === pts.length * 5 && !lin.parts.some((p) => p.piece === "crystal" && !p.stone && p.shape === "cylinder" && p.rTop !== STONE_LINK_MM), "…linked, no strand of today's cylinder left");
  const bar = ch("linear", { crystals: "drops" }, { run: [{ stone: oct(12), count: 2 }], end: pear(22) }, {}, RECT);
  assert(stonesOf(bar).length > 0 && stonesOf(bar).length % 3 === 0 && !bar.parts.some((p) => p.piece === "crystal" && p.shape === "sphere"), `linear / drops: the bar's drops strung (${stonesOf(bar).length / 3} drops of 3)`);
}

// ── the arms style: strands and garlands tied as today's beads (R23); drops ride their ends ─────────
{
  const tierOf = (p: Part) => Number(/^tier:(\d+)\.stones$/.exec(p.piece ?? "")?.[1] ?? NaN);
  /** Per tier: the radius and height of its arms' ends as they stand. */
  const ringsOf = (b: ItemBuild) => {
    const out = new Map<number, { r: number; z: number }>();
    for (const r of rodRuns(b.parts)) {
      const k = Number(r.run.split(":")[0]);
      if (!out.has(k)) out.set(k, { r: Math.hypot(r.end.x, r.end.y), z: r.end.z });
    }
    return out;
  };
  const reshape: Record<string, PartForm> = { arms: { path: [{ x: 0, y: 0 }, { x: 1.2, y: 0.3 }] } };
  for (const crystals of ["strands", "garlands"] as const) {
    const spec: Spec = { tiers: 2, crystals };
    const today = ch("arms", spec);
    const tieAt = new Map(today.parts.filter((p) => p.piece?.endsWith(".stones")).map((p) => [p.piece!, json(p.tie)]));
    const b0 = ch("arms", spec, SIX);
    const strung = b0.parts.filter((p) => p.piece?.endsWith(".stones"));
    assert(strung.length > 0 && strung.every((p) => !!p.tie && json(p.tie) === tieAt.get(p.piece!)), `the arms style's ${crystals}, strung: each of ${strung.length} stones and links carries its tier's tie, as today's beads (${[...tieAt.values()].join(" ")})`);
    const b1 = ch("arms", spec, SIX, { forms: reshape, sizes: { arms: { reachMm: 600 } } });
    const st0 = b0.parts.filter((p) => p.piece?.endsWith(".stones"));
    const st1 = b1.parts.filter((p) => p.piece?.endsWith(".stones"));
    const ring0 = ringsOf(b0);
    const ring1 = ringsOf(b1);
    let worst = 0;
    st0.forEach((p, i) => {
      const q = st1[i];
      const k = tierOf(p);
      const out = Math.hypot(q.at.x, q.at.y) - ring1.get(k)!.r - (Math.hypot(p.at.x, p.at.y) - ring0.get(k)!.r);
      const up = q.at.z - ring1.get(k)!.z - (p.at.z - ring0.get(k)!.z);
      worst = Math.max(worst, Math.abs(out), Math.abs(up));
    });
    assert(st1.length === st0.length && worst <= 1, `…its arms drawn (a Plan 2 form) and reached to 600 (Plan 3): every stone keeps its place to its arm ends (worst ${worst.toFixed(4)} mm)`);
  }
  // Drops hang right under the ends and ride them.
  const spec: Spec = { tiers: 2, crystals: "drops" };
  const d0 = ch("arms", spec, SIX);
  const d1 = ch("arms", spec, SIX, { forms: reshape, sizes: { arms: { reachMm: 600 } } });
  const runs0 = rodRuns(d0.parts);
  const runs1 = new Map(rodRuns(d1.parts).map((r) => [r.run, r]));
  const s0 = stonesOf(d0);
  const s1 = stonesOf(d1);
  let worst = 0;
  s0.forEach((p, i) => {
    const r = runs0.reduce((a, b) => (Math.hypot(p.at.x - b.b.x, p.at.y - b.b.y) < Math.hypot(p.at.x - a.b.x, p.at.y - a.b.y) ? b : a));
    worst = Math.max(worst, dist(minus(s1[i].at, runs1.get(r.run)!.end), minus(p.at, r.b)));
  });
  assert(s0.length > 0 && s1.length === s0.length && worst <= 1, `the arms style's drops, strung: each of ${s0.length} stones rides its arm's end through a reach (worst ${worst.toFixed(4)} mm)`);
}

// ── a sized column keeps every strung strand whole (ruling R23, Plan 3's size pass) ─────────────────
{
  /** Each strand (the stones on one plan axis of one part), top-down, as the gaps between their tops. */
  const pitches = (b: ItemBuild) => {
    const m = new Map<string, number[]>();
    for (const p of stonesOf(b)) {
      const k = `${p.piece}|${p.at.x.toFixed(1)}|${p.at.y.toFixed(1)}`;
      m.set(k, [...(m.get(k) ?? []), topOf(p)]);
    }
    return [...m.values()].filter((zs) => zs.length >= 2).map((zs) => zs.sort((a, b) => b - a).slice(1).map((z, j) => zs[j] - z));
  };
  for (const style of ["crystal", "arms"] as const)
    for (const times of [1.5, 0.6]) {
      const spec: Spec = { tiers: 2, crystals: "strands" };
      const c0 = ch(style, spec, SIX);
      const col = turnedStacks(c0.parts).find((s) => s.piece === "column")!;
      const c1 = ch(style, spec, SIX, { sizes: { column: { heightMm: Math.round((times * (col.z1 - col.z0)) / 10) * 10 } } });
      const p0 = pitches(c0);
      const p1 = pitches(c1);
      const worst = Math.max(...p0.flatMap((g, i) => g.map((d, j) => Math.abs(p1[i][j] - d))));
      const lk0 = linksOf(c0);
      const lk1 = linksOf(c1);
      assert(p0.length >= 8 && p1.length === p0.length && worst < 0.01 && lk1.length === lk0.length, `the ${style} style strung, its column ×${times}: each of ${p0.length} strands keeps its pitch (worst ${worst.toFixed(3)} mm)`);
    }
}

// ── a candlestick's drops ─────────────────────────────────────────────────────────────────────────
{
  const cs = (drops: "some" | "full", style: "ring" | "tiered", strand?: Strand, sizes?: Record<string, PartSize>) =>
    itemBody("candlestick", rowCtx("candlestick", { kind: "circle", diameterMm: 400 }, 600, { shape: "circle", content: "none", candles: { drops }, ...(strand ? { forms: { drops: { strand } } } : {}), ...(sizes ? { sizes } : {}) }, { count: style === "tiered" ? 9 : 6, drawStyle: style, candles: { drops } }));
  const strand: Strand = { run: [{ stone: oct(10), count: 3 }], end: pear(18) };
  /** Today's drops by their plan axis: the highest point each hangs from. */
  const axes = (parts: Part[]) => {
    const m = new Map<string, Part[]>();
    for (const p of parts) {
      const k = `${p.at.x.toFixed(0)}|${p.at.y.toFixed(0)}`;
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  };
  for (const style of ["ring", "tiered"] as const) {
    const today = cs("full", style);
    const b = cs("full", style, strand);
    const st = stonesOf(b);
    const groups = axes(st);
    const todayGroups = axes(today.parts.filter((p) => p.piece === "drops"));
    assert(st.length > 0 && st.every((p) => p.piece === "drops") && groups.size === todayGroups.size && [...groups.values()].every((g) => g.length === 4), `a ${style} candlestick's full drops, strung: the sequence (4 stones) from each of ${groups.size} drop points`);
    assert(linksOf({ ...b, parts: b.parts.map((p) => (p.piece === "drops" ? { ...p, piece: "crystal" } : p)) }).length === groups.size * 3, "…linked stone to stone");
    // Each hangs from the drop point: its top stone's top where today's chain hangs from (10 under the arm).
    const tops = [...groups.values()].map((g) => Math.max(...g.map(topOf)));
    assert(new Set(tops.map((z) => z.toFixed(3))).size <= 2 && tops.every((z) => z > 100), `…hung from the drop points (tops at ${[...new Set(tops.map((z) => z.toFixed(1)))].join(", ")} mm)`);
    // Tied as today: the chain under each arm.
    const tied = today.parts.filter((p) => p.piece === "drops" && p.tie);
    const tiedNow = st.filter((p) => p.tie);
    assert(tied.length === 0 ? tiedNow.length === 0 : tiedNow.length > 0 && tiedNow.every((p) => tied.some((t) => json(t.tie) === json(p.tie))), `…tied where today's drops are (${tiedNow.length} stones tied)`);
  }
  // Clipped 20 mm above the floor.
  const long: Strand = { run: [{ stone: oct(40), count: 40 }] };
  const lb = cs("full", "ring", long);
  const lowest = Math.min(...stonesOf(lb).map(bottomOf));
  const perAxis = [...axes(stonesOf(lb)).values()].map((g) => g.length);
  assert(lowest >= 20 - 1e-6 && perAxis.every((n) => n < 40) && lowest < 20 + 40 + STRAND_GAP_DEFAULT_MM, `a strand longer than the drop: clipped at the last whole stone 20 mm over the floor (lowest bottom ${lowest.toFixed(1)} mm, ${perAxis[0]} of 40 stones)`);
  // The drops ride their arm through a reach (ties as today; the between-arm drops stay as today's do).
  const b0 = cs("full", "ring", strand);
  const b1 = cs("full", "ring", strand, { arms: { reachMm: 220 } });
  const t0 = cs("full", "ring");
  const t1 = cs("full", "ring", undefined, { arms: { reachMm: 220 } });
  const moveOf = (a: Part[], b: Part[]) => {
    const m = new Map<string, Vec3>();
    a.forEach((p, i) => m.set(`${p.at.x.toFixed(0)}|${p.at.y.toFixed(0)}`, minus(b[i].at, p.at)));
    return m;
  };
  const todayMove = moveOf(t0.parts.filter((p) => p.piece === "drops"), t1.parts.filter((p) => p.piece === "drops"));
  const s0 = b0.parts.filter((p) => p.piece === "drops");
  const s1 = b1.parts.filter((p) => p.piece === "drops");
  let worst = 0;
  let moved = 0;
  s0.forEach((p, i) => {
    const want = todayMove.get(`${p.at.x.toFixed(0)}|${p.at.y.toFixed(0)}`)!;
    const got = minus(s1[i].at, p.at);
    if (Math.hypot(got.x, got.y, got.z) > 1) moved++;
    worst = Math.max(worst, dist(got, want));
  });
  assert(s1.length === s0.length && moved > 0 && worst <= 1, `…the arms reached to 220: every strung drop moves as today's drop on its axis (${moved} moved, worst ${worst.toFixed(4)} mm)`);
}

// ── the item's stone budget (ruling F-a): the longest strand the card allows on the biggest pieces ──
{
  // The most stones a strand can name: eight runs of forty of the smallest stone, touching, and an end.
  const most: Strand = { run: Array.from({ length: STRAND_RUNS_MAX }, (_, i) => ({ stone: { shape: i % 2 ? "octagon" : "ball", sizeMm: STONE_SIZE_MM[0] } as Stone, count: STONE_COUNT[1] })), end: pear(38), gapMm: 0 };
  const big14: Strand = { run: Array.from({ length: STRAND_RUNS_MAX }, (_, i) => ({ stone: { shape: i % 2 ? "octagon" : "ball", sizeMm: 14 } as Stone, count: STONE_COUNT[1] })), end: pear(38) };
  const LINEAR: Footprint = { kind: "rect", widthMm: 1600, depthMm: 300 };
  const cases: [string, ItemBuild][] = [];
  for (const [name, strand] of [["4 mm touching", most], ["14 mm", big14]] as const) {
    cases.push([`linear 1600 mm strands, ${name}`, ch("linear", { tiers: 1, crystals: "strands" }, strand, {}, LINEAR)]);
    cases.push([`linear 1600 mm bar drops, ${name}`, ch("linear", { tiers: 1, crystals: "drops" }, strand, {}, LINEAR)]);
    cases.push([`arms, 1 tier of 12, ${name}`, ch("arms", { tiers: 1, crystals: "strands" }, strand)]);
    cases.push([`arms, 3 tiers of 12, ${name}`, ch("arms", { tiers: 3, crystals: "strands" }, strand)]);
    cases.push([`crystal, 3 tiers of garlands, ${name}`, ch("crystal", { tiers: 3, crystals: "garlands" }, strand)]);
    cases.push([`empire, ${name}`, ch("empire", { tiers: 3, crystals: "strands" }, strand)]);
  }
  for (const [name, b] of cases) {
    const st = stonesOf(b);
    assert(st.length > 0 && st.length <= STONES_MAX, `${name}: ${st.length} stones ≤ ${STONES_MAX}${st.some((p) => p.stone?.trimmed) ? " (trimmed)" : ""}`);
  }
  const caseOf = (name: string) => cases.find(([n]) => n === name)![1];
  const linear = caseOf("linear 1600 mm strands, 4 mm touching");
  const linear14 = caseOf("linear 1600 mm strands, 14 mm");
  assert(stonesOf(linear).every((p) => p.stone?.trimmed) && stonesOf(linear14).every((p) => p.stone?.trimmed) && linksOf(linear14).length > 0, "…the linear piece's strands were cut: every stone marked trimmed, a gapped strand still linked");
  assert(json(ch("linear", { tiers: 1, crystals: "strands" }, most, {}, LINEAR)) === json(linear), "…deterministic: built twice, the same parts");
  const typical = ch("linear", { tiers: 1, crystals: "strands" }, { run: [{ stone: oct(14), count: 3 }], end: pear(38) }, {}, LINEAR);
  assert(stonesOf(typical).length > 0 && stonesOf(typical).length <= STONES_MAX && stonesOf(typical).every((p) => !p.stone?.trimmed), `a typical strand on the same piece: ${stonesOf(typical).length} stones, none trimmed`);
  // A candlestick's drops count against the same budget.
  const tall = itemBody("candlestick", rowCtx("candlestick", { kind: "circle", diameterMm: 1200 }, 3000, { shape: "circle", content: "none", candles: { drops: "full" }, forms: { drops: { strand: most } } }, { count: 24, drawStyle: "ring", candles: { drops: "full" } }));
  assert(stonesOf(tall).length > 0 && stonesOf(tall).length <= STONES_MAX, `a 3 m candlestick of 24 arms, full drops of the longest strand: ${stonesOf(tall).length} stones ≤ ${STONES_MAX}`);
}

console.log("scene-strung: all checks passed");
