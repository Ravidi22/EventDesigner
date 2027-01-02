// Chair 3D builders — extracted from items.ts for modular ownership.
// Pure: no React, no three.
import type { Point } from "@/lib/studio/hall";
import type { MapAppearance, Product } from "@/lib/catalog/types";
import type { ChairStyle } from "@/lib/catalog/symbols";
import type { Material } from "@/lib/catalog/material";
import { partBox } from "@/lib/build-sheet/solids";
import { chairDesignKey, chairDesignOf, cushionOf, seatZOf, type ChairCushion, type ChairDesign, type ChairModel } from "@/lib/catalog/chair";
import { MODEL_CATEGORIES, storedModel, type ItemModel } from "@/lib/catalog/item-model";
import { chairPatternOf, resolveIn, type Finish } from "@/lib/catalog/finish";
import { ROOT, type PartKey } from "@/lib/catalog/part-registry";
import { shineApplies } from "@/components/scene/scene-rules";
import type { InstanceRequest, ItemBuild } from "./collect";
import { type ItemContext, type PartFinishes, ctxFinishes, dressedIn, fallbackBody, partFinishesOf, saidBelowRoot, saysSurface } from "./item-context";
import { clothMaterial, glassMaterial, materialRefOf, metalMaterial } from "./materials";
import { rod } from "./cage";
import { panelPoint } from "@/lib/element/front";
import { namedLegs } from "./chair-legs";
import { modelBody } from "./model-body";
import { hashOf } from "./part-forms";
import { type MaterialRef, type NodeTag, type Part, type Transform, type Vec3, tagRest, tagged, transform, vec3 } from "./types";
import { CHIAVARI_LEG_R_MM, LEG_MM, SEAT_THICK_MM, along, box, cyl, darkened, extrude, isRound, lathe, matte, polar, rad, refKey, seatHeight, sphere, tagOf, tube, turned } from "./item-primitives";

// ── chairs (item-symbol.tsx:729 chair, :911 pouf) ───────────────────────────────────────────────
//
// Every chair in the same frame: `w` across, `d` deep, its BACK along −y and the edge you sit down
// from along +y; the seat's top at seatHeight(h), the back up to h. The styles differ in what makes
// them recognisable — a Chiavari's posts and ladder rails, a cross-back's X, a ghost chair's clear
// shell, an armchair's arms — and agree on everything else, so a room laid in several reads as one
// set of chairs. Parts are kept few: a chair is instanced six hundred times.

/** A chair's parts as the room builds them, each in its own finish (lib/catalog/finish.ts — the parts
 *  lib/catalog/part-registry.ts names): the seat; the back and the frame's legs, which are the seat's
 *  and the frame's unless they say (the SAME object then — `back === seat`, `legs === frame`); the
 *  frame (posts, rails, rings — whatever is not a named part); a filled back and a skirt when they
 *  say anything of their own; a cushion when the design has one. */
export interface ChairLook {
  seat: MaterialRef;
  /** The back — and an armchair's arms, its upholstery wrapped round to the front. */
  back: MaterialRef;
  frame: MaterialRef;
  legs: MaterialRef;
  /** A filled back (ChairDesign.backPanel) of its own; absent = the seat's. */
  backPanel?: MaterialRef;
  /** A skirt of its own; absent = the cushion's cloth, else the seat's. */
  skirt?: MaterialRef;
  cushion?: { material: MaterialRef; back: boolean };
  /** Its construction (lib/catalog/chair.ts — the supplier gaps round 5): seat height and shape, skirt,
   *  legs. Absent = the style's. */
  design?: ChairDesign;
  /** A design made of parts by an AI app (lib/catalog/item-model.ts): the whole chair, in place of its style. */
  model?: { design: ItemModel; row: Product; shade?: string; tone: string };
  /** Two chairs with the same key share one geometry. */
  key: string;
}

/**
 * What a chair's look is made from — BOTH records (./item-context.ts PartFinishes): the resolved one
 * and what each PART says itself, which today's exceptions need: the resolved record alone cannot
 * tell a frame that names the row's own metal from one that inherits it, nor a cushion's velvet from
 * the row's metal. Built from a row by chairFinishesOf — the one way in from data.
 */
export type ChairFinishes = PartFinishes<"chair">;

/** A chair row's finishes in one shade (`variantId`, else the row's own) — what chairLookOf is made
 *  from. `resolved` may be handed in already resolved (`ctx.finishes`, lib/scene/tables.ts), so it is
 *  not resolved twice. */
export const chairFinishesOf = (appearance: MapAppearance | undefined, variantId?: string, resolved?: Record<PartKey, Finish>): ChairFinishes => partFinishesOf(appearance, "chair", variantId, resolved);

/**
 * A chair's look from its tone and what the row says of its parts (chairFinishesOf). Every part is
 * read off the resolved record by the finish model's own walk (lib/catalog/finish.ts resolveIn): a
 * part that says nothing is its parent's — the back the seat's, the legs the frame's, the root the
 * row's `material` (the record's root first). With nothing said it is today's chair, to the digit:
 * the seat in the tone and the frame a step darker, both matte.
 *
 * Today's exceptions, read off `own` where the tree's inheritance would answer otherwise:
 *  - a material on the row or the shade (the root's) builds every piece in it, in the tone — the
 *    frame too, though the tree's frame says no colour;
 *  - a frame (or legs) with a material OF ITS OWN and no colour is in that material's tone — even
 *    the row's own material, named again on the frame;
 *  - the cushion (its parent is the root) is velvet in the seat's colour unless it says otherwise —
 *    never the row's metal;
 *  - the skirt is the cushion's cloth, else the seat's, unless it says.
 * The old weave (`design.pattern`) stands in for the seat's pattern when the record has none.
 */
export function chairLookOf(tone: string, material?: Material, finishes?: ChairFinishes, design: ChairCushion | ChairDesign = "none"): ChairLook {
  const D: ChairDesign = typeof design === "string" ? (design === "none" ? {} : { cushion: design }) : design;
  const cushion = cushionOf(D);
  const shaped = !!(D.seatMm || D.seat || D.skirt || D.legs || D.pattern || D.backPanel || D.model);
  // Both records read defensively: a record handed in where a ChairFinishes belongs (the type refuses
  // it) is read as nothing said — never as the parts' own.
  const given = finishes?.resolved ?? {};
  const own = finishes?.own ?? {};
  if (!material && !Object.values(given).some(saysSurface) && cushion === "none" && !shaped) {
    const seat = matte(tone);
    const frame = matte(darkened(tone));
    return { seat, back: seat, frame, legs: frame, key: tone };
  }
  // The record the parts are read off: its root filled with the row's material, and — when the record
  // carries no pattern on the seat — the fabric's old weave there (stripes, cane, chevron, bouclé: the
  // finish model's reading of the old fields, lib/catalog/finish.ts chairPatternOf — stripes two 45 mm
  // bands, a 60 mm chevron, in the seat's own colour (the word "tone", settled to the part's colour
  // where it has one) and the row's second, else "darker"; the words are read against the surface's
  // colour by lib/scene/pattern.ts).
  const record: Record<PartKey, Finish> = { ...given, [ROOT]: { ...(material ? { material } : {}), ...given[ROOT] } };
  const legacy = chairPatternOf(D);
  if (legacy && !given.seat?.pattern) record.seat = { ...given.seat, pattern: legacy };
  const part = (key: PartKey): Finish => resolveIn(record, "chair", key);
  /** What a part — and its parents below the root — say themselves. */
  const mine = (key: PartKey): Finish => (finishes ? saidBelowRoot(finishes, key) : {});
  /** A seat-like part (seat, back, a filled back, a skirt): in the tone unless it has a colour. */
  const upholstered = (f: Finish): MaterialRef => dressedIn(f.material ? chairMaterialOf(f.material, f.colour ?? tone) : matte(f.colour ?? tone), f);
  /** A frame-like part (the frame, the legs): its colour, else — when it or the frame names a material
   *  of its own — that material's tone, else the tone in the row's material, else a step darker. */
  const framed = (key: PartKey): MaterialRef => {
    const f = part(key);
    const colour = f.colour ?? (mine(key).material !== undefined ? undefined : f.material ? tone : darkened(tone));
    return dressedIn(f.material ? chairMaterialOf(f.material, colour) : matte(colour ?? darkened(tone)), f);
  };
  /** A part that looks as its parent does IS its parent's ref. */
  const or = (ref: MaterialRef, parent: MaterialRef): MaterialRef => (refKey(ref) === refKey(parent) ? parent : ref);
  const seatFinish = part("seat");
  const seat = upholstered(seatFinish);
  const back = or(upholstered(part("back")), seat);
  const frame = framed("frame");
  const legs = or(framed("legs"), frame);
  const look: ChairLook = { seat, back, frame, legs, key: `${refKey(seat)}|${refKey(frame)}` };
  if (back !== seat) look.key += `|b${refKey(back)}`;
  if (legs !== frame) look.key += `|l${refKey(legs)}`;
  const backPanel = or(upholstered(part("backPanel")), seat);
  if (backPanel !== seat) {
    look.backPanel = backPanel;
    look.key += `|bp${refKey(backPanel)}`;
  }
  // The skirt's own LEVEL — not walked: its parent is the seat, and a seat of its own colour is no
  // skirt of its own.
  if (saysSurface(own.skirt)) {
    look.skirt = upholstered(part("skirt"));
    look.key += `|s${refKey(look.skirt)}`;
  }
  if (shaped) {
    look.design = D;
    look.key += `|d${chairDesignKey(D)}`;
  }
  if (cushion !== "none") {
    const c0 = mine("cushion");
    const c = dressedIn(chairMaterialOf(c0.material ?? "velvet", c0.colour ?? seatFinish.colour ?? tone), c0);
    look.cushion = { material: c, back: cushion === "seat-back" };
    look.key += `|c${cushion}:${refKey(c)}`;
  }
  return look;
}

/** A chair's own material: the catalog's, except that WOOD is solid timber (lib/scene/types.ts SceneTexture)
 *  — a chair's frame and seat are not a run of 180 mm floor planks, whose dark seams crossed every seat two
 *  or three times and whose grain could not be seen (supplier QA cycle 3, Round 6: 13 Kiss chairs). */
export function chairMaterialOf(material: Material, colour?: string): MaterialRef {
  const ref = materialRefOf(material, colour);
  return ref.texture === "wood" ? { ...ref, texture: "timber" } : ref;
}

/** The measured model a STYLE's plain chair is drawn as (2026-12-30): Eve's own chiavari stands beside a
 *  supplier's in one hall, and the two were a turned chair and a drawing of one. A row's own model comes
 *  first; a design the models do not read (a round or skirted seat, folding legs) keeps the style's recipe,
 *  which reads all of it. */
const FILLED_MODEL: Partial<Record<ChairStyle, ChairModel>> = { chiavari: "chiavari-cane" };
const STYLE_MODEL: Partial<Record<ChairStyle, ChairModel>> = {
  chiavari: "chiavari",
  napoleon: "napoleon",
  crossback: "cross-light",
  lattice: "ixim",
  ring: "venezia",
  loops: "chanel",
  scroll: "romeo",
  wishbone: "viking",
  bolster: "madonna",
  pad: "belmond",
};

function ownModel(style: ChairStyle, D: ChairDesign): ChairModel | undefined {
  if (D.seat === "round" || D.skirt || D.legs) return undefined;
  return D.backPanel ? FILLED_MODEL[style] : STYLE_MODEL[style];
}

/** A measured chair's rod with fewer sides, and one ring to a bamboo knuckle where the model turns five (its
 *  two ridges and the dip between them are a millimetre): a supplier's chair is looked at alone, Eve's own
 *  stands three hundred to a hall. */
function lightRod(p: Part): Part {
  if (p.shape !== "tube" || p.r > 14) return p;
  const n = p.points.length;
  const out = { ...p, radialSegments: Math.min(8, p.radialSegments ?? 10), ...(p.tubularSegments ? { tubularSegments: Math.ceil(p.tubularSegments * 0.7) } : {}) };
  if (p.smooth !== false || !p.radii || n < 7 || (n - 2) % 5) return out;
  const points = [p.points[0]];
  const radii = [p.radii[0]];
  for (let i = 1; i + 4 < n; i += 5) {
    points.push(p.points[i], p.points[i + 2], p.points[i + 4]);
    radii.push(p.radii[i], Math.max(...p.radii.slice(i, i + 5)), p.radii[i + 4]);
  }
  points.push(p.points[n - 1]);
  radii.push(p.radii[n - 1]);
  return { ...out, points, radii };
}

/** Upholstered, so drawn full and soft: cloth, or the plain painted look a row with no material has. A
 *  wooden, metal, woven or see-through seat is a flat board with its edge rounded. */
const padded = (m: MaterialRef): boolean => m.kind === "fabric" || (m.kind === "matte" && !m.texture);

/** A stuffed seat: `outline(inset)` is its edge, that far in. Full at the sides, its top rising to `top` in
 *  the middle. One skin. */
function stuffedSeat(outline: (inset: number) => Point[], bottom: number, top: number, material: MaterialRef): Part {
  const t = top - bottom;
  const e = Math.min(18, t * 0.4);
  const crown = Math.min(9, t * 0.2);
  const rings: [number, number][] = [[e * 1.6, bottom], [e * 0.3, bottom + e * 0.25], [0, bottom + e], [0, top - crown - e], [e * 0.3, top - crown - e * 0.36], [e, top - crown], [e * 2.6, top - crown * 0.55], [e * 5, top - crown * 0.12]];
  const rows = rings.map(([inset, z]) => outline(inset).map((p) => vec3(p.x, p.y, z)));
  const last = rows[rows.length - 1];
  const mid = { x: last.reduce((n, p) => n + p.x, 0) / last.length, y: last.reduce((n, p) => n + p.y, 0) / last.length };
  const first = rows[0];
  return { shape: "sheet", closed: true, rows: [first.map((p) => vec3(mid.x + (p.x - mid.x) * 0.02, mid.y + (p.y - mid.y) * 0.02, bottom)), ...rows, last.map((p) => vec3(mid.x + (p.x - mid.x) * 0.02, mid.y + (p.y - mid.y) * 0.02, top))], at: vec3(0, 0, 0), material };
}

/** A stuffed ROUND seat: turned, so a cut (./cut-forms.ts) still knows it for round. */
function turnedSeat(r: number, y: number, bottom: number, top: number, material: MaterialRef): Part {
  const t = top - bottom;
  const e = t * 0.4;
  const crown = Math.min(8, t * 0.2);
  return lathe([{ r: 0, z: 0 }, { r: r - e, z: 0 }, { r: r - e * 0.3, z: e * 0.25 }, { r, z: e }, { r, z: t - crown - e * 0.6 }, { r: r - e * 0.3, z: t - crown - e * 0.2 }, { r: r - e, z: t - crown }, { r: r * 0.55, z: t - crown * 0.25 }, { r: 0, z: t }], vec3(0, y, bottom), material);
}

/** A stuffed back `w` wide and `thick` through, from `from` to `top`: curved round the sitter (its sides
 *  `hug` forward of its middle), leaning from `yFrom` to `yTop`, its corners `r` round. One skin. */
function stuffedBack(w: number, thick: number, from: number, top: number, yFrom: number, yTop: number, material: MaterialRef, { hug = w * 0.07, r = w * 0.16, foot = r * 0.35 }: { hug?: number; r?: number; foot?: number } = {}): Part {
  const N = 28;
  const tall = top - from;
  const e = thick / 2;
  // Close together where an edge turns, so a round corner is round: a quarter turn at each end.
  const quarter = (R: number, n: number) => Array.from({ length: n + 1 }, (_, i) => R * (1 - Math.cos((i / n) * (Math.PI / 2))));
  const [low, high] = [quarter(Math.max(foot, e), foot > e * 2 ? 6 : 4), quarter(Math.max(r, e), r > e * 6 ? 9 : 6)];
  const stations = [...low, ...high.reverse().map((v) => tall - v)];
  const round = (left: number, R: number) => (left >= R ? 0 : R - Math.sqrt(Math.max(0, R * R - (R - left) * (R - left))));
  const rows = stations.map((v, k) => {
    const end = k === 0 || k === stations.length - 1;
    const inset = Math.max(round(v, foot), round(tall - v, r));
    const hw = Math.max(1, w / 2 - inset);
    const hd = end ? 0.4 : Math.max(0.4, e - Math.max(round(v, e), round(tall - v, e)));
    const yMid = yFrom + ((yTop - yFrom) * v) / tall;
    return Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      // A full section: flat enough on its faces, round at its sides.
      const c = Math.cos(a);
      const sn = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** 0.62 * hw;
      const y = Math.sign(sn) * Math.abs(sn) ** 0.62 * hd;
      return vec3(x, yMid + y + hug * (x / (w / 2)) ** 2, from + v);
    });
  });
  return { shape: "sheet", closed: true, facing: "front", rows, at: vec3(0, 0, 0), material };
}

/** A turned leg: slim at the floor, full under the seat. */
const taperedLeg = (foot: Vec3, top: Vec3, r: number, mat: MaterialRef): Part => tube([foot, lerp3(foot, top, 0.9), top], r, vec3(0, 0, 0), mat, { radii: [r * 0.62, r, r], smooth: false, radialSegments: 12 });

/** One chair as parts in its own frame: back at −y, front (the table) at +y, seat at 450. `look` is a
 *  tone (today's chair) or its parts' finishes (chairLookOf). */
export function chairParts(style: ChairStyle, widthMm: number, depthMm: number, heightMm: number, look: string | ChairLook): { parts: Part[]; material: MaterialRef } {
  const w = Math.max(100, widthMm);
  const d = Math.max(100, depthMm);
  const h = Math.max(200, heightMm);
  const L = typeof look === "string" ? chairLookOf(look) : look;
  if (style === "stool") return poufParts(w, d, h, L);
  const m = Math.min(w, d);
  const D = L.design ?? {};
  // A bar or counter chair's seat stands where its design says (the 45 cm cap is a dining chair's) — the
  // one rule, lib/catalog/chair.ts seatZOf, which the legs' "גובה המושב" reads too.
  const seatZ = seatZOf(h, D);
  const seatBottom = seatZ - SEAT_THICK_MM;
  const body = L.seat;
  const frame = L.frame;
  // The parts that may be finished apart (lib/catalog/finish.ts): the back (and an armchair's arms) is
  // the seat's, the legs the frame's, a filled back the seat's — unless they say.
  const backM = L.back;
  const legsM = L.legs;
  const panelM = L.backPanel ?? body;
  const model = D.model ?? ownModel(style, D);
  if (model) {
    const built = chairModelParts(model, w, d, h, seatZ, L, D);
    if (D.model) return built;
    // Eve's own chair fills whole halls: the same rods, drawn with half the triangles.
    built.parts = built.parts.map(lightRod);
    if (!L.cushion) return built;
    // A cushion on a measured chair whose photo has none: laid on its seat.
    const top = Math.max(...built.parts.filter((p) => p.piece === "seat").map((p) => partBox(p)?.max.z ?? seatZ));
    if (!built.parts.some((p) => p.piece === "cushion")) built.parts.push(tagged("cushion", stuffedSeat((inset) => roundedRect(w * 0.41 - inset, d * 0.36 - inset, Math.max(6, 34 - inset * 0.5), d * 0.03, 0.1), top, top + 38, L.cushion.material)));
    if (!L.cushion.back) return built;
    // The pad on the back (ChairDesign.cushion "seat-back"), which no measured chair has: tied to the upper
    // part of its frame, leaning with it.
    const tall = (h - seatZ) * 0.44;
    return { ...built, parts: [...built.parts, tagged("cushion", { shape: "box", w: w * 0.68, d: 30, h: tall, at: vec3(0, -d * 0.41 - 4, seatZ + (h - seatZ) * 0.42), tiltDeg: -4, bevelMm: 13, material: L.cushion.material })] };
  }
  const parts: Part[] = [];
  /** Parts that are a named part of the chair (lib/catalog/part-registry.ts); whatever is left at the
   *  end — posts, rails, rings, a back's frame — is its frame. */
  const add = (piece: PartKey, ...ps: Part[]) => {
    for (const p of ps) parts.push(tagged(piece, p));
  };
  const round = D.seat === "round";
  /** Where the seat is, once laid (for the skirt): its middle, its half-extents or radius. */
  let seatSpot: { y: number; hw: number; hd: number } | null = null;
  /** The cushion (ChairDesign.cushion): a soft pad on the seat between the back and the front edge,
   *  and on the back's face when it is "seat-back". `backAt` is where the back's face stands. */
  const cushionOn = (seatFrom: number, seatTo: number, sw: number, backAt?: number) => {
    if (!L.cushion) return;
    const pad = Math.min(50, Math.max(25, h * 0.05));
    const cd = Math.max(40, (seatTo - seatFrom) * 0.92);
    if (round) {
      const r = Math.min(sw, seatTo - seatFrom) / 2;
      add("cushion", cyl(r * 0.94, pad, vec3(0, (seatFrom + seatTo) / 2, seatZ), L.cushion.material, r * 0.86, 32));
    } else add("cushion", stuffedSeat((inset) => roundedRect(sw * 0.45 - inset, cd / 2 - inset, Math.max(6, 28 - inset * 0.5), (seatFrom + seatTo) / 2, 0.08), seatZ, seatZ + pad, L.cushion.material));
    if (L.cushion.back && backAt !== undefined) {
      // The back's pad sits on the UPPER part of the back (the hard pass of 2026-11-26: on a crossback
      // it covered the X), from half its height to just under the top.
      const ch = (h - seatZ) * 0.42;
      add("cushion", { ...box(sw * 0.8, pad * 0.8, ch, vec3(0, backAt + (pad * 0.8) / 2, seatZ + (h - seatZ) * 0.5), L.cushion.material), bevelMm: pad * 0.36 } as Part);
    }
  };

  /** The seat: wider at the front (+y) than the back by `taper`, from `top` (its back edge) to
   *  `bottom` (its front edge) — the plan's seatPath (item-symbol.tsx:723), extruded. */
  const seat = (sw: number, top: number, bottom: number, taper: number, mat = body) => {
    if (round) {
      // A round seat (ChairDesign.seat): a disc between the back and the front edge.
      const r = Math.min(sw, bottom - top) / 2;
      seatSpot = { y: (top + bottom) / 2, hw: r, hd: r };
      const y = (top + bottom) / 2;
      // Stuffed (padded, with nothing lying on it): full sides and a crowned top, turned.
      if (padded(mat) && !L.cushion) add("seat", turnedSeat(r, y, seatBottom, seatZ, mat));
      else add("seat", cyl(r, SEAT_THICK_MM, vec3(0, y, seatBottom), mat, r, 32));
      return;
    }
    seatSpot = { y: (top + bottom) / 2, hw: sw / 2, hd: (bottom - top) / 2 };
    const hd = (bottom - top) / 2;
    const edge = (inset: number) => roundedRect(sw / 2 - inset, hd - inset, Math.max(6, Math.min(46, sw * 0.12) - inset * 0.5), (top + bottom) / 2, taper);
    if (padded(mat) && !L.cushion) add("seat", stuffedSeat(edge, seatBottom, seatZ, mat));
    else add("seat", { shape: "extrude", outline: { outline: edge(0) }, h: SEAT_THICK_MM, at: vec3(0, 0, seatBottom), bevel: { mm: 7, segments: 3 }, material: mat });
  };
  /** Four legs under the seat, `inset` in from the corners — or, folding (ChairDesign.legs "cross"),
   *  an X on each side. */
  const legs = (inset: number, mat = legsM, size = LEG_MM, to = seatBottom) => {
    if (D.legs === "cross") {
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - inset);
        add("legs", rod(vec3(x, -d / 2 + inset, 0), vec3(x, d / 2 - inset, to), size / 2, mat), rod(vec3(x, d / 2 - inset, 0), vec3(x, -d / 2 + inset, to), size / 2, mat));
      }
      return;
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) add("legs", taperedLeg(vec3(sx * (w / 2 - inset + 4), sy * (d / 2 - inset + 8), 0), vec3(sx * (w / 2 - inset), sy * (d / 2 - inset), to), size * 0.52, mat));
  };
  /** A back leg that runs on up as a post, built as two pieces split where it enters the seat (plan
   *  2026-12-16 part shapes 7, G8): the leg below (`legs`, a run of its own — so the legs are reshaped
   *  and the back stays) and the post above in `mat`. `piece(z, h, m)` builds the stretch from z, h
   *  high; one piece, a leg, when the post ends at or under `legTop`. */
  const rearLeg = (piece: (z: number, h: number, m: MaterialRef) => Part, top: number, mat: MaterialRef = frame, legTop = seatBottom) => {
    if (top <= legTop) {
      add("legs", piece(0, top, legsM));
      return;
    }
    add("legs", piece(0, legTop, legsM));
    parts.push(piece(legTop, top - legTop, mat));
  };
  /** A round post from z, h high, narrowing from `r0` at the floor to `r1` at `top` (the stretch's own
   *  radii read off that line, so the two pieces of a split post are the one post). */
  const roundPost = (x: number, y: number, r0: number, r1: number, top: number, segments?: number) => (z: number, ph: number, m: MaterialRef) => {
    const at = (zz: number) => r0 + ((r1 - r0) * zz) / top;
    return cyl(at(z), ph, vec3(x, y, z), m, at(z + ph), segments);
  };
  /** Two back posts from the floor up to `top` at `py`, `at` in from the sides, round: legs below the
   *  seat, posts above (`rearLeg`). */
  const posts = (py: number, top: number, at = 30, r = CHIAVARI_LEG_R_MM, mat = frame) => {
    for (const sx of [-1, 1]) rearLeg(roundPost(sx * (w / 2 - at), py, r, r, top), top, mat);
  };
  /** A ring standing up in the back's plane at `py`, its middle `zc` high. */
  const upright = (x: number, py: number, zc: number, r: number, tube: number, mat = frame): Part => ({ shape: "torus", r, tube, at: vec3(x, py, zc), segments: 40, tiltDeg: 90, material: mat });
  /** The back: a band `band` deep along the back edge, from the seat up to `top`. */
  const back = (bw: number, band: number, from: number, top: number, mat = backM) => {
    const thick = Math.min(70, Math.max(26, band));
    if (padded(mat)) add("back", stuffedBack(bw, thick, from, top, -d / 2 + thick / 2 + Math.min(34, d * 0.09), -d / 2 + thick / 2, mat));
    else add("back", { ...box(bw, band, top - from, vec3(0, -d / 2 + band / 2, from), mat), bevelMm: 9 } as Part);
  };

  switch (style) {
    case "chiavari": {
      // item-symbol.tsx:735: rail h·0.12 deep, posts r m·0.07 at ±0.42 w, the seat 0.96 w tapering 0.14.
      const rail = d * 0.12;
      const post = m * 0.07;
      seat(w * 0.96, -d / 2 + rail * 0.6, d / 2, 0.14);
      cushionOn(-d / 2 + rail, d / 2, w * 0.9, -d / 2 + rail);
      const py = -d / 2 + rail / 2;
      for (const sx of [-1, 1]) {
        add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
        // The back legs run on up as the posts, a ball at the top of each.
        rearLeg(roundPost(sx * w * 0.42, py, CHIAVARI_LEG_R_MM, CHIAVARI_LEG_R_MM, h - post), h - post);
        parts.push(sphere(post, vec3(sx * w * 0.42, py, h - post), frame));
      }
      // The ladder: a top rail and two below it, between the posts.
      parts.push(box(w * 0.84, rail * 0.6, 22, vec3(0, py, h - post - 22), frame));
      for (const f of [1 / 3, 2 / 3]) parts.push(box(w * 0.84, rail * 0.4, 14, vec3(0, py, seatZ + (h - post - 22 - seatZ) * f), frame));
      // A filled back (ChairDesign.backPanel): a cane panel behind the rails, in the seat's weave.
      if (D.backPanel) add("backPanel", box(w * 0.8, 10, Math.max(40, h - post - 22 - seatZ - 24), vec3(0, py - rail * 0.3 - 5, seatZ + 12), panelM));
      break;
    }
    case "crossback": {
      // item-symbol.tsx:754: back h·0.16, the seat tapering 0.06, the X between ±0.36 w.
      const band = d * 0.16;
      seat(w, -d / 2 + band * 0.7, d / 2, 0.06);
      cushionOn(-d / 2 + band, d / 2, w * 0.94, -d / 2 + band * 0.75);
      const py = -d / 2 + band / 2;
      for (const sx of [-1, 1]) {
        add("legs", box(LEG_MM, LEG_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
        rearLeg((z, ph, m) => box(28, 28, ph, vec3(sx * (w / 2 - 14), py, z), m), h);
      }
      const z0 = seatZ + 64;
      const z1 = h - 30;
      parts.push(box(w, band * 0.5, 30, vec3(0, py, z1), frame));
      parts.push(box(w, band * 0.5, 24, vec3(0, py, seatZ + 40), frame));
      // The X: a part has no tilt, so each diagonal is a short run of stepped bars.
      const steps = 5;
      const dx = (w * 0.72) / steps;
      const dz = (z1 - z0) / steps;
      for (let i = 0; i < steps; i++) {
        for (const sx of [-1, 1]) parts.push(box(dx + 6, band * 0.35, dz + 6, vec3(sx * (-w * 0.36 + dx * (i + 0.5)), py, z0 + dz * i), frame));
      }
      break;
    }
    case "ghost": {
      // item-symbol.tsx:772: clear polycarbonate — the shell a tint you see the floor through; back h·0.18.
      // A chair whose seat says what it is made of is built in that (a ghost chair in solid black).
      const clear: MaterialRef = typeof look === "string" || (L.seat.kind === "matte" && !L.seat.texture) ? { colour: L.seat.colour, kind: "glass", opacity: 0.35 } : L.seat;
      const band = d * 0.18;
      seat(w, -d / 2 + band * 0.6, d / 2, 0.08, clear);
      // One moulded shell: an oval back curved round the sitter, on turned clear legs.
      add("back", stuffedBack(w * 0.86, 16, seatZ - 8, h, -d / 2 + band * 0.8, -d / 2 + 14, backM === body ? clear : backM, { hug: w * 0.1, r: w * 0.42, foot: w * 0.2 }));
      legs(38, legsM === frame ? clear : legsM, 34);
      cushionOn(-d / 2 + band, d / 2, w * 0.92, -d / 2 + band);
      return { parts: namedLegs(tagRest(parts, "frame")), material: clear };
    }
    case "folding": {
      // The garden folding chair: on each side a long beam from the front foot up to the back's top and a
      // short one crossing it, a slatted (or stuffed) seat between them, two curved boards for a back.
      const x = w / 2 - 14;
      const foot = vec3(x, d / 2 - 14, 0);
      const crest = vec3(x, -d / 2 + 26, h - 12);
      const hip = lerp3(foot, crest, (seatZ - 24) / (h - 12));
      const flip = (v: Vec3, sx: number) => vec3(v.x * sx, v.y, v.z);
      const beam = (a: Vec3, b: Vec3, m: MaterialRef): Part => {
        const [dy, dz] = [b.y - a.y, b.z - a.z];
        return { ...box(20, 34, Math.hypot(dy, dz), a, m), tiltDeg: (Math.atan2(dy, dz) * 180) / Math.PI, bevelMm: 5 } as Part;
      };
      const seatBack = hip.y + 14;
      const seatFront = d / 2;
      const rear = vec3(x - 24, -d / 2 + 14, 0);
      const pivot = vec3(x - 24, seatFront - 60, seatZ - 26);
      for (const sx of [-1, 1]) {
        add("legs", beam(flip(foot, sx), flip(hip, sx), legsM), beam(flip(rear, sx), flip(pivot, sx), legsM));
        parts.push(beam(flip(hip, sx), flip(crest, sx), frame));
      }
      const low = lerp3(foot, crest, 0.2);
      const lowRear = lerp3(rear, pivot, 0.32);
      parts.push({ ...box(2 * x - 16, 18, 26, vec3(0, low.y, low.z), frame), bevelMm: 5 } as Part, { ...box(2 * x - 60, 18, 24, vec3(0, lowRear.y, lowRear.z), frame), bevelMm: 5 } as Part);
      const run = seatFront - seatBack;
      const n = 5;
      for (let i = 0; i < n; i++) add("seat", { ...box(2 * x - 24, run / n - 7, 20, vec3(0, seatBack + (run * (i + 0.5)) / n, seatZ - 20), body), bevelMm: 5 } as Part);
      cushionOn(seatBack, seatFront, w * 0.9);
      const board = (from: number, tall: number) => {
        const y = lerp(foot.y, crest.y, (from + tall / 2) / (h - 12));
        const arc = Array.from({ length: 13 }, (_, i) => {
          const u = i / 6 - 1;
          return vec3(u * (x - 8), y - 24 * (1 - u * u), from + tall / 2);
        });
        add("back", mouldedBand(arc, arc.map(() => vec3(0, 0, 1)), tall, 14, backM, false));
      };
      const space = h - seatZ;
      board(h - 22 - space * 0.2, space * 0.2);
      board(h - 22 - space * 0.52, space * 0.17);
      break;
    }
    case "armchair": {
      // item-symbol.tsx:805: a deep back h·0.24, an arm w·0.15 each side to 0.65 h, the cushion between.
      const band = d * 0.24;
      const armW = w * 0.15;
      const feet = 60;
      legs(40, legsM, LEG_MM, feet);
      add("seat", { ...box(w * 0.98, d * 0.98, seatZ - feet - 40, vec3(0, 0, feet), body), bevelMm: 24 } as Part);
      if (padded(backM)) add("back", stuffedBack(w * 0.96, band, seatZ - 60, h, -d / 2 + band / 2 + 16, -d / 2 + band / 2, backM, { hug: 0, r: w * 0.13 }));
      else back(w, band, seatZ - 40, h);
      const armLen = d - band * 0.5;
      // Its arms are the back's upholstery wrapped round to the front.
      for (const sx of [-1, 1]) add("back", { ...box(armW, armLen, h * 0.65 - feet - 10, vec3(sx * (w / 2 - armW / 2), band / 4, feet + 10), backM), bevelMm: Math.min(38, armW * 0.44) } as Part);
      const cw = w - armW * 2 - w * 0.04;
      const cd = d - band - d * 0.06;
      const pad = L.cushion?.material ?? body;
      const cy = -d / 2 + band + d * 0.02 + cd / 2;
      add(L.cushion ? "cushion" : "seat", stuffedSeat((inset) => roundedRect(cw / 2 - inset, cd / 2 - inset, Math.max(8, 34 - inset * 0.5), cy), seatZ - 40, seatZ + 48, pad));
      break;
    }
    case "bench": {
      // item-symbol.tsx:840: a long seat, no back, planks along its length — one per 120 mm of depth.
      const n = Math.max(2, Math.round(d / 120));
      for (let i = 0; i < n; i++) add("seat", { ...box(w, d / n - 8, SEAT_THICK_MM, vec3(0, -d / 2 + (d * (i + 0.5)) / n, seatBottom), body), bevelMm: 6 } as Part);
      legs(40);
      if (L.cushion) add("cushion", box(w * 0.96, d * 0.9, 45, vec3(0, 0, seatZ), L.cushion.material));
      break;
    }
    // ── the supplier gaps round 5: כיס-אות's backs ───────────────────────────────────────────────
    case "ring":
    case "loops":
    case "scroll": {
      // An open back: a ring (Venezia), two loops woven together (Chanel), or a pair of small iron
      // scrolls under a top rail (Romeo) — on posts rising from the back legs, chiavari legs below.
      const py = -d / 2 + 18;
      seat(w * 0.96, -d / 2 + 30, d / 2, 0.1);
      cushionOn(-d / 2 + 30, d / 2, w * 0.9, -d / 2 + 30);
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      const space = h - seatZ;
      const tube = style === "scroll" ? 6 : 11;
      if (style === "ring") {
        const r = Math.min(w * 0.38, space * 0.44);
        posts(py, seatZ + space - 2 * r, 30);
        parts.push(upright(0, py, h - r - tube, r, tube));
        for (const sx of [-1, 1]) parts.push(rod(vec3(sx * (w / 2 - 30), py, seatZ + space - 2 * r), vec3(sx * r * 0.5, py, h - 2 * r), tube * 0.8, frame));
        // A filled ring (ChairDesign.backPanel): a cane disc inside it, in the seat's weave.
        if (D.backPanel) add("backPanel", { shape: "cylinder", rTop: r - tube * 0.6, rBottom: r - tube * 0.6, h: 12, at: vec3(0, py - 6, h - r - tube), tiltDeg: 90, segments: 32, material: panelM });
      } else {
        // Two loops FILL the back (the hard pass of 2026-11-26: at 0.22 w they were a third of it).
        const r = style === "loops" ? Math.min(w * 0.3, space * 0.42) : Math.min(w * 0.22, space * 0.3);
        posts(py, h, 30);
        if (style === "scroll") parts.push(box(w - 60, 16, 16, vec3(0, py, h - 16), frame));
        for (const sx of [-1, 1]) parts.push(upright(sx * r * (style === "loops" ? 0.62 : 1.05), py, seatZ + space * 0.55, r, tube));
      }
      break;
    }
    case "pad": {
      // An upholstered OVAL PAD floating on two thin round posts up from the back legs, a round padded
      // seat on chiavari legs (כיס-אות's belmond and saint-tropez — the hard pass of 2026-11-26).
      const py = -d / 2 + 22;
      const pr = Math.min(w, d) * 0.46;
      seatSpot = { y: d * 0.04, hw: pr, hd: pr };
      add("seat", cyl(pr, SEAT_THICK_MM, vec3(0, d * 0.04, seatBottom), body, pr, 32));
      add(L.cushion ? "cushion" : "seat", cyl(pr * 0.96, 36, vec3(0, d * 0.04, seatZ), L.cushion?.material ?? body, pr * 0.9, 32));
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      const padR = Math.min(90, (h - seatZ) * 0.22);
      const padZ = h - padR;
      posts(py, padZ, 40, 7);
      add("back", rod(vec3(-(w / 2 - 40), py, padZ), vec3(w / 2 - 40, py, padZ), padR, backM, 20));
      break;
    }
    case "napoleon": {
      // An arched top rail on two posts and a row of spindles under it (Napoleon III).
      const py = -d / 2 + 18;
      seat(w * 0.96, -d / 2 + 30, d / 2, 0.12);
      cushionOn(-d / 2 + 30, d / 2, w * 0.9, -d / 2 + 30);
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      posts(py, h - 20, 30);
      // The arch: a run of short bars rising to the middle.
      const steps = 8;
      for (let i = 0; i < steps; i++) {
        const x0 = -(w / 2 - 30) + ((w - 60) * i) / steps;
        const x1 = -(w / 2 - 30) + ((w - 60) * (i + 1)) / steps;
        const arch = (x: number) => h - 40 + 30 * Math.cos((x / (w / 2)) * (Math.PI / 2));
        parts.push(rod(vec3(x0, py, arch(x0)), vec3(x1, py, arch(x1)), 11, frame));
      }
      for (let i = 1; i <= 5; i++) parts.push(cyl(6, h - 60 - seatZ, vec3(-(w / 2 - 30) + ((w - 60) * i) / 6, py, seatZ), frame));
      break;
    }
    case "lattice": {
      // A back frame filled with a lattice of X's (Ixim): posts, a top and a bottom rail, diagonals.
      const py = -d / 2 + 18;
      seat(w * 0.96, -d / 2 + 30, d / 2, 0.1);
      cushionOn(-d / 2 + 30, d / 2, w * 0.9, -d / 2 + 30);
      for (const sx of [-1, 1]) add("legs", cyl(CHIAVARI_LEG_R_MM, seatBottom, vec3(sx * (w / 2 - 30), d / 2 - 30, 0), legsM));
      posts(py, h, 30);
      const z0 = seatZ + 60;
      const z1 = h - 30;
      parts.push(box(w - 60, 18, 22, vec3(0, py, z1), frame), box(w - 60, 18, 18, vec3(0, py, z0 - 18), frame));
      const cells = 3;
      const cw = (w - 60) / cells;
      for (let i = 0; i < cells; i++) {
        const xa = -(w / 2 - 30) + cw * i;
        parts.push(rod(vec3(xa, py, z0), vec3(xa + cw, py, z1), 6, frame), rod(vec3(xa + cw, py, z0), vec3(xa, py, z1), 6, frame));
      }
      if (D.backPanel) add("backPanel", box(w - 70, 10, z1 - z0, vec3(0, py - 14, z0), panelM));
      break;
    }
    case "bentwood": {
      // Bentwood (Thonet): round turned legs, a ring between them, a round seat, and the back one loop
      // of steamed wood rising from the seat.
      const cy = d * 0.04;
      const r = Math.min(w, d) * 0.46;
      seatSpot = { y: cy, hw: r, hd: r };
      const inner = r - 26;
      // The seat in its hoop: a woven, wooden or stuffed middle, a bent rim round it.
      parts.push(lathe([{ r: inner, z: 0 }, { r: r - 4, z: 0 }, { r, z: 7 }, { r, z: 27 }, { r: r - 5, z: 34 }, { r: inner + 4, z: 34 }, { r: inner, z: 28 }], vec3(0, cy, seatBottom), frame));
      add("seat", padded(body) ? turnedSeat(inner + 4, cy, seatBottom + 6, seatZ, body) : cyl(inner + 2, 24, vec3(0, cy, seatBottom + 6), body, inner + 2, 40));
      cushionOn(cy - r, cy + r, 2 * r);
      const spread = (f: number, k: number) => r * (0.7 + 0.2 * (1 - f) ** 1.6) * k;
      for (const sx of [-1, 1]) {
        const leg = (sy: number) => tube([0, 0.3, 0.65, 1].map((f) => vec3(sx * spread(f, 0.98), cy + sy * spread(f, 0.98), f * (seatBottom + 4))), 13, vec3(0, 0, 0), legsM, { radii: [10, 12, 14, 15], radialSegments: 12, tubularSegments: 12 });
        add("legs", leg(1), leg(-1));
      }
      parts.push({ shape: "torus", r: r * 0.78, tube: 8, at: vec3(0, cy, seatBottom * 0.5), segments: 44, material: frame });
      // The back: one length of steamed beech up from the seat, over and down again, and a second hoop inside it.
      const foot = cy - r * 0.72;
      const lean = (z: number) => lerp(foot, -d / 2 + 14, (z - seatBottom) / (h - seatBottom));
      const hoop = (half: number, top: number, tubeR: number, from: number) => {
        const pts: Vec3[] = [vec3(half * 0.8, lean(from), from)];
        const spring = top - half * 1.05;
        for (let i = 0; i <= 12; i++) {
          const a = (i / 12) * Math.PI;
          const z = spring + Math.sin(a) * (top - tubeR - spring);
          pts.push(vec3(Math.cos(a) * half, lean(z), z));
        }
        pts.push(vec3(-half * 0.8, lean(from), from));
        return tube(pts, tubeR, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 44 });
      };
      const half = Math.min(w * 0.4, (h - seatZ) * 0.46);
      parts.push(hoop(half, h, 13, seatBottom + 8));
      if (D.backPanel) {
        // A filled loop (ChairDesign.backPanel): a cane panel inside it.
        const disc = half - 10;
        add("backPanel", { shape: "cylinder", rTop: disc, rBottom: disc, h: 10, at: vec3(0, lean(h - half - 14) - 5, h - half - 14), tiltDeg: 90, segments: 36, material: panelM });
      } else parts.push(hoop(half * 0.56, h - (h - seatZ) * 0.24, 9, seatBottom + 12));
      break;
    }
    case "wishbone": {
      // The wishbone (CH24): a curved top rail wrapping round the back at arm height, held up by a Y
      // from the seat's back, a woven seat.
      seat(w, -d / 2 + 20, d / 2, 0.04);
      cushionOn(-d / 2 + 20, d / 2, w * 0.94);
      legs(28, legsM, 26);
      const railZ = h - 25;
      const R0 = w / 2 - 15;
      const steps = 10;
      for (let i = 0; i < steps; i++) {
        const a0 = Math.PI + (Math.PI * i) / steps;
        const a1 = Math.PI + (Math.PI * (i + 1)) / steps;
        parts.push(rod(vec3(R0 * Math.cos(a0), R0 * Math.sin(a0) * 0.75, railZ), vec3(R0 * Math.cos(a1), R0 * Math.sin(a1) * 0.75, railZ), 13, frame));
      }
      // The back legs rise to the rail's ends; the Y from the seat's back to the rail's middle.
      for (const sx of [-1, 1]) rearLeg(roundPost(sx * R0, 0, 14, 12, railZ), railZ);
      const fork = seatZ + (railZ - seatZ) * 0.35;
      parts.push(rod(vec3(0, -d / 2 + 30, seatZ), vec3(0, -d / 2 + 22, fork), 10, frame));
      for (const sx of [-1, 1]) parts.push(rod(vec3(0, -d / 2 + 22, fork), vec3(sx * w * 0.16, -R0 * 0.72, railZ), 9, frame));
      break;
    }
    case "bolster": {
      // A bolster back (Madonna): two boards up from the back legs, a round cushion lying between
      // their tops, an upholstered seat.
      const py = -d / 2 + 20;
      seat(w, -d / 2 + 30, d / 2, 0.06);
      cushionOn(-d / 2 + 30, d / 2, w * 0.94, -d / 2 + 30);
      legs(30);
      const boardW = w * 0.1;
      for (const sx of [-1, 1]) parts.push(box(boardW, 26, h - seatBottom, vec3(sx * (w / 2 - boardW / 2), py, seatBottom), frame));
      const br = Math.min(70, (h - seatZ) * 0.16);
      add("back", rod(vec3(-(w / 2 - boardW), py + 10, h - br * 1.2), vec3(w / 2 - boardW, py + 10, h - br * 1.2), br, backM, 18));
      break;
    }
    default: {
      // item-symbol.tsx:826: a dining chair — the seat tapering 0.08, a curved back h·0.17 deep.
      const band = d * 0.17;
      seat(w, -d / 2 + band * 0.55, d / 2, 0.08);
      back(w * 0.96, band, seatBottom + 6, h);
      legs(34, legsM, 36);
      // The rail under the upholstery, which the legs stand in.
      if (!round) parts.push({ shape: "extrude", outline: { outline: roundedRect(w / 2 - 14, (d - band * 0.55) / 2 - 12, 20, (band * 0.55) / 2, 0.08, 3) }, h: 30, at: vec3(0, 0, seatBottom - 28), material: frame });
      cushionOn(-d / 2 + band, d / 2, w * 0.94, -d / 2 + band);
    }
  }
  // A bar or counter chair's ring for the feet; the skirt hanging from the seat's edge (a scalloped one
  // in soft folds).
  if (seatZ > 600) parts.push({ shape: "torus", r: Math.min(w, d) * 0.4, tube: 8, at: vec3(0, 0, seatZ * 0.32), segments: 40, material: frame });
  const spot = seatSpot as { y: number; hw: number; hd: number } | null;
  if (D.skirt && spot) {
    const len = Math.min(200, seatBottom * 0.42);
    const n = round ? 40 : 4;
    const path = round
      ? Array.from({ length: n + 1 }, (_, i) => ({ x: Math.cos((i / n) * Math.PI * 2) * spot.hw * 1.02, y: spot.y + Math.sin((i / n) * Math.PI * 2) * spot.hd * 1.02 }))
      : [
          { x: -spot.hw, y: spot.y - spot.hd },
          { x: spot.hw, y: spot.y - spot.hd },
          { x: spot.hw, y: spot.y + spot.hd },
          { x: -spot.hw, y: spot.y + spot.hd },
          { x: -spot.hw, y: spot.y - spot.hd },
        ];
    add("skirt", { shape: "ribbon", path, h: len, at: vec3(0, 0, seatZ - len), ...(D.skirt === "scalloped" ? { pleatMm: 70, amplitudeMm: 9 } : {}), material: { ...(L.skirt ?? L.cushion?.material ?? body), twoSided: true } });
  }
  return { parts: namedLegs(tagRest(parts, "frame")), material: body };
}

/** A round seat — a stool, a pouf: the cushion with its rim and button (item-symbol.tsx:911). */
function poufParts(w: number, d: number, h: number, look: ChairLook): { parts: Part[]; material: MaterialRef } {
  const r = Math.min(w, d) / 2;
  const seatZ = seatHeight(h);
  const body = look.seat;
  const top = look.cushion?.material ?? body;
  return {
    material: body,
    parts: [
      tagged("seat", cyl(r, seatZ - 20, vec3(0, 0, 0), body)),
      // The cushion's rim, a little proud of the body.
      tagged(look.cushion ? "cushion" : "seat", cyl(r * 1.03, 20, vec3(0, 0, seatZ - 20), top, r * 0.95)),
      tagged("frame", sphere(Math.min(w, d) * 0.05, vec3(0, 0, seatZ), look.frame)),
    ],
  };
}

/** The look of a chair ROW in one of its shades (`variantId`, else the row's own): its parts' finishes
 *  (the shade's over the row's, up the chair's tree — lib/catalog/finish.ts) and its cushion as the row
 *  says, in `tone` — what the ring round a table and a block of chairs in rows are built in, as a chair
 *  standing on its own is. The row's material is the finish model's root (materialOf(…, 0)'s answer). */
export function chairLookOfRow(row: Product | undefined, variantId: string | undefined, tone: string): ChairLook {
  const finishes = chairFinishesOf(row?.appearance, variantId ?? row?.id);
  const look = chairLookOf(tone, finishes.resolved[ROOT]?.material, finishes, chairDesignOf(row?.appearance) ?? "none");
  const design = row && MODEL_CATEGORIES.has(row.category) ? storedModel(row.appearance) : null;
  if (!row || !design) return look;
  const { finishes: worn, shadeFinishes } = row.appearance ?? {};
  return { ...look, model: { design, row, tone, ...(variantId ? { shade: variantId } : {}) }, key: `model:${hashOf(JSON.stringify([design, tone, worn, variantId && shadeFinishes?.[variantId]]))}` };
}

/** A chair to be instanced: same style, size and look → one geometry for the whole room. `look` is a
 *  tone (today's chair) or its parts' finishes (chairLookOf). */
export function chairRequest(style: ChairStyle, widthMm: number, depthMm: number, heightMm: number, look: string | ChairLook, at: Transform, tag: NodeTag): InstanceRequest {
  const L = typeof look === "string" ? chairLookOf(look) : look;
  const { parts, material } = L.model ? modelBody({ product: L.model.row, tone: L.model.tone, widthMm, depthMm, heightMm, ...(L.model.shade ? { resolved: { variant: { id: L.model.shade } } } : {}) }, L.model.design) : chairParts(style, widthMm, depthMm, heightMm, L);
  return { key: `chair:${style}:${L.key}:${Math.round(widthMm)}x${Math.round(depthMm)}x${Math.round(heightMm)}`, parts, material, tag, at, castShadow: false };
}

/** A chair standing on its own: one instance of its style at the item's origin, facing +y like
 *  every chair; a round footprint is a pouf (item-symbol.tsx:148). */
export function chairBody(ctx: ItemContext, finishes = ctxFinishes(ctx, "chair")): ItemBuild {
  const style: ChairStyle = isRound(ctx.footprint) ? "stool" : (ctx.chairStyle ?? "dining");
  // TODO(B3): a block of chairs in rows (Placement.rows) — its footprint is the block's, far wider
  // than any chair; until chairRowsLayout lays it, it is the honest box.
  if (style !== "bench" && (ctx.widthMm > 1200 || ctx.depthMm > 1200)) return fallbackBody(ctx);
  // Its parts' finishes (ctx.finishes, resolved by lib/scene/tables.ts) and what each says itself, read
  // off the row in the same shade (a context with no row says nothing of its own) — `finishes`.
  const req = chairRequest(style, ctx.widthMm, ctx.depthMm, ctx.heightMm, chairLookOf(ctx.tone, ctx.material, finishes, ctx.chair ?? "none"), transform(vec3(0, 0, 0)), tagOf(ctx, "chair"));
  return { parts: [], material: req.material, instanced: [req], emitters: [] };
}

// ── Bespoke 3D Chair Models (2026-12 QA precision pass — all 26 Kiss-Ot silhouettes) ─────────────

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: Vec3, b: Vec3, t: number): Vec3 => vec3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));

/** Closed smooth rounded trapezoid in plan XY (+y front wider, -y back narrower by `taper`). */
function roundedRect(hw: number, hd: number, r: number, yMid = 0, taper = 0, cornerSegs = 5): Point[] {
  const rr = Math.min(r, hw * 0.45, hd * 0.45);
  const bw = hw * (1 - taper);
  const fw = hw;
  const yB = yMid - hd;
  const yF = yMid + hd;
  const corners: { cx: number; cy: number; a0: number; a1: number }[] = [
    { cx: bw - rr, cy: yB + rr, a0: -Math.PI / 2, a1: 0 },
    { cx: fw - rr, cy: yF - rr, a0: 0, a1: Math.PI / 2 },
    { cx: -fw + rr, cy: yF - rr, a0: Math.PI / 2, a1: Math.PI },
    { cx: -bw + rr, cy: yB + rr, a0: Math.PI, a1: Math.PI * 1.5 },
  ];
  const pts: Point[] = [];
  for (const c of corners) {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = c.a0 + ((c.a1 - c.a0) * i) / cornerSegs;
      pts.push({ x: c.cx + rr * Math.cos(a), y: c.cy + rr * Math.sin(a) });
    }
  }
  return pts;
}

/** Closed elliptical face outline for `panel` (x across, y = -up). */
function ovalFace(rx: number, ry: number, n = 40): Point[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: rx * Math.cos(a), y: ry * Math.sin(a) };
  });
}

/** Smooth broad moulded flat-faced band swept along a 3D curve using a closed bevelled `sheet`.
 *  `outNormals` point radially outward in the band's plane; `frontNormal` points toward +y (front). */
function mouldedBand(
  centerPts: Vec3[],
  outNormals: Vec3[],
  faceW: number,
  depth: number,
  mat: MaterialRef,
  closed = true,
  frontNormal: Vec3 = vec3(0, 1, 0),
): Part {
  const hw = faceW / 2;
  const hd = depth / 2;
  // 8-point chamfered/moulded cross-section around (u = outNormal, v = frontNormal).
  const profile: [number, number][] = [
    [-hw, -hd * 0.65],
    [-hw * 0.68, -hd],
    [hw * 0.68, -hd],
    [hw, -hd * 0.65],
    [hw, hd * 0.65],
    [hw * 0.68, hd],
    [-hw * 0.68, hd],
    [-hw, hd * 0.65],
    [-hw, -hd * 0.65],
  ];
  const pts = closed ? [...centerPts, centerPts[0]] : centerPts;
  const nrms = closed ? [...outNormals, outNormals[0]] : outNormals;
  const rows: Vec3[][] = profile.map(([u, v]) =>
    pts.map((p, i) => {
      const n = nrms[i];
      return vec3(p.x + n.x * u + frontNormal.x * v, p.y + n.y * u + frontNormal.y * v, p.z + n.z * u + frontNormal.z * v);
    }),
  );
  return { shape: "sheet", rows, at: vec3(0, 0, 0), material: mat };
}

/** `mouldedBand` with its face width varying point by point (`widths[i]`, mm): a splat that broadens
 *  as it rises (Viking 010, QA cycle 4 K-A4). Same chamfered 8-point section, same frames. */
function taperedBand(
  centerPts: Vec3[],
  outNormals: Vec3[],
  widths: number[],
  depth: number,
  mat: MaterialRef,
  closed = false,
  frontNormal: Vec3 = vec3(0, 1, 0),
  depths?: number[],
): Part {
  // The section: half-width u and half-depth v, its corner chamfers a FIXED size (the stem and the
  // arms meet with their bevels in line, no step where a narrow band's bevel meets a wide one's).
  // [u sign, how far the corner is chamfered in from the side (0/1), v sign, the same through it]
  const profile: [number, number, number, number][] = [
    [-1, 0, -1, 1],
    [-1, 1, -1, 0],
    [1, 1, -1, 0],
    [1, 0, -1, 1],
    [1, 0, 1, 1],
    [1, 1, 1, 0],
    [-1, 1, 1, 0],
    [-1, 0, 1, 1],
    [-1, 0, -1, 1],
  ];
  const pts = closed ? [...centerPts, centerPts[0]] : centerPts;
  const nrms = closed ? [...outNormals, outNormals[0]] : outNormals;
  const ws = closed ? [...widths, widths[0]] : widths;
  const ds = depths ? (closed ? [...depths, depths[0]] : depths) : null;
  const rows: Vec3[][] = profile.map(([su, iu, sv, iv]) =>
    pts.map((p, i) => {
      const n = nrms[i];
      const hw = ws[i] / 2;
      const hd = (ds?.[i] ?? depth) / 2;
      const cv = hd * 0.35;
      const cu = Math.min(hw * 0.32, depth * 0.35);
      const u = su * (hw - iu * cu);
      const v = sv * (hd - iv * cv);
      return vec3(p.x + n.x * u + frontNormal.x * v, p.y + n.y * u + frontNormal.y * v, p.z + n.z * u + frontNormal.z * v);
    }),
  );
  return { shape: "sheet", rows, at: vec3(0, 0, 0), material: mat };
}

/** A bamboo-knuckled rod from `a` to `b` with tapered radius and paired Chiavari ring nodes. */
function bambooRod(a: Vec3, b: Vec3, rBot: number, rTop: number, knuckleTs: number[], mat: MaterialRef, knotBoost = 1.24, radialSegments = 10): Part {
  // Build dense control points along the segment so `tube` radii smoothly bulge at each bamboo node!
  const pts: Vec3[] = [];
  const radii: number[] = [];
  const ts = new Set<number>([0, 1]);
  const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  const dtNode = len > 1 ? Math.min(0.035, 9 / len) : 0.02;
  const dtRing = dtNode * 0.45;
  for (const kt of knuckleTs) {
    for (const d of [-dtNode, -dtRing, 0, dtRing, dtNode]) {
      const t = Math.max(0.005, Math.min(0.995, kt + d));
      ts.add(t);
    }
  }
  const sorted = [...ts].sort((u, v) => u - v);
  for (const t of sorted) {
    pts.push(lerp3(a, b, t));
    let r = lerp(rBot, rTop, t);
    for (const kt of knuckleTs) {
      const dist = Math.abs(t - kt);
      if (dist < dtNode * 0.99) {
        // Double-ridge bamboo knuckle profile: slight dip at very center, raised lip on both sides.
        const u = dist / dtNode;
        const ridge = Math.sin(u * Math.PI) * (knotBoost - 1) + (1 - u) * (knotBoost - 1) * 0.45;
        r *= 1 + ridge;
      }
    }
    radii.push(r);
  }
  return tube(pts, (rBot + rTop) / 2, vec3(0, 0, 0), mat, { radii, radialSegments, smooth: false });
}

// ── One continuous rear member: a rear leg that runs on up as a back post into the oval (Kiss RV1) ──
//
// Ravid's whole-chair review (2026-12-27) rejected 018 Nairobi and 009 Vienna because their backs sat on
// posts that started at the seat. The legs, the posts and the seat read as stacked pieces. In both
// photos each rear leg IS its back post, one member from the foot to the oval. So the member is ONE
// sheet with ONE section family. It is round (a 12-gon, the legs' own) from the foot through the seat,
// and turns into the oval band's chamfered section where it joins the band, along the band's own
// tangent. That leaves no seam at the seat and no joint at the oval. Two parts cannot hide the seam:
// a tube's end cap is shaded into its last ring (computeVertexNormals), which drew a band at the joint.

const v3add = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);
const v3sub = (a: Vec3, b: Vec3): Vec3 => vec3(a.x - b.x, a.y - b.y, a.z - b.z);
const v3mul = (a: Vec3, k: number): Vec3 => vec3(a.x * k, a.y * k, a.z * k);
const v3len = (a: Vec3): number => Math.hypot(a.x, a.y, a.z);
const v3unit = (a: Vec3): Vec3 => {
  const l = v3len(a);
  return l > 1e-9 ? v3mul(a, 1 / l) : vec3(0, 0, 1);
};
const v3cross = (a: Vec3, b: Vec3): Vec3 => vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

/** A section as 12 (depth, width) offsets, in turn from +depth toward +width. */
type Section12 = [number, number][];
/** A round section: the 12-gon a 12-segment tube lays. */
const round12 = (r: number): Section12 => Array.from({ length: 12 }, (_, k) => [r * Math.cos((k * Math.PI) / 6), r * Math.sin((k * Math.PI) / 6)] as [number, number]);
/** `mouldedBand`'s chamfered octagon, `hw` × `hd` half-sizes, with its four side middles added so that a
 *  round 12-gon morphs into it point for point. */
const chamfer12 = (hw: number, hd: number): Section12 => {
  const cu = hw * 0.68;
  const cv = hd * 0.65;
  return [[hd, 0], [hd, cu], [cv, hw], [0, hw], [-cv, hw], [-hd, cu], [-hd, 0], [-hd, -cu], [-cv, -hw], [0, -hw], [cv, -hw], [hd, -cu]];
};
const mixSection = (a: Section12, b: Section12, t: number): Section12 => a.map(([c, w], k) => [lerp(c, b[k][0], t), lerp(w, b[k][1], t)] as [number, number]);

/** A station of a swept member: its centre, its tangent and its section. */
interface RingStation {
  p: Vec3;
  t: Vec3;
  sec: Section12;
}

/** The sheet through `stations`. The depth axis is the front (+y) square to the tangent, the width axis
 *  the tangent × that. The band and the post that joins it use this one rule, so at the joint their rings
 *  are the same points. `closed` joins the last station back to the first (the oval band). */
function ringSheet(stations: RingStation[], mat: MaterialRef, closed = false): Part {
  const st = closed ? [...stations, stations[0]] : stations;
  const rings = st.map(({ p, t, sec }) => {
    const tu = v3unit(t);
    const dAxis = v3unit(v3sub(vec3(0, 1, 0), v3mul(tu, tu.y)));
    const wAxis = v3unit(v3cross(tu, dAxis));
    return sec.map(([c, w]) => v3add(p, v3add(v3mul(dAxis, c), v3mul(wAxis, w))));
  });
  const rows: Vec3[][] = Array.from({ length: 13 }, (_, k) => rings.map((ring) => ring[k % 12]));
  return { shape: "sheet", rows, at: vec3(0, 0, 0), material: mat };
}

/** An open centripetal Catmull-Rom through `pts`, as three's CatmullRomCurve3 lays a `tube` (ends
 *  extended straight), at parameter u ∈ [0, 1]. */
function catmullAt(pts: readonly Vec3[], u: number): Vec3 {
  const l = pts.length;
  const p = (l - 1) * u;
  let i = Math.floor(p);
  let wgt = p - i;
  if (i >= l - 1) {
    i = l - 2;
    wgt = 1;
  }
  const p0 = i > 0 ? pts[i - 1] : v3sub(v3mul(pts[0], 2), pts[1]);
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = i + 2 < l ? pts[i + 2] : v3sub(v3mul(pts[l - 1], 2), pts[l - 2]);
  let dt0 = Math.pow(v3len(v3sub(p1, p0)) ** 2, 0.25);
  let dt1 = Math.pow(v3len(v3sub(p2, p1)) ** 2, 0.25);
  let dt2 = Math.pow(v3len(v3sub(p3, p2)) ** 2, 0.25);
  if (dt1 < 1e-4) dt1 = 1;
  if (dt0 < 1e-4) dt0 = dt1;
  if (dt2 < 1e-4) dt2 = dt1;
  const axis = (x0: number, x1: number, x2: number, x3: number): number => {
    const t1 = ((x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1) * dt1;
    const t2 = ((x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2) * dt1;
    const c2 = -3 * x1 + 3 * x2 - 2 * t1 - t2;
    const c3 = 2 * x1 - 2 * x2 + t1 + t2;
    return x1 + t1 * wgt + c2 * wgt * wgt + c3 * wgt * wgt * wgt;
  };
  return vec3(axis(p0.x, p1.x, p2.x, p3.x), axis(p0.y, p1.y, p2.y, p3.y), axis(p0.z, p1.z, p2.z, p3.z));
}

/** A medallion's oval: centre height `cz`, half-sizes `rx` × `rz`, its plane raked by `yAt(z)` (dy/dz `dyDz`). */
interface OvalSpec {
  rx: number;
  rz: number;
  cz: number;
  yAt: (z: number) => number;
  dyDz: number;
}
const ovalPoint = (o: OvalSpec, a: number): Vec3 => {
  const z = o.cz + o.rz * Math.sin(a);
  return vec3(o.rx * Math.cos(a), o.yAt(z), z);
};
/** The oval's tangent at angle `a`, the way `a` grows: up its right side. */
const ovalTangent = (o: OvalSpec, a: number): Vec3 => v3unit(vec3(-o.rx * Math.sin(a), o.dyDz * o.rz * Math.cos(a), o.rz * Math.cos(a)));

/** Where on the oval's right side (angle in [−60°, 0]) a post rising from `seat`, leaving along `upDir`,
 *  meets the oval on the oval's own tangent in one curve with no S-bend. The post's average lean (dx/dz)
 *  must carry it from the seat out to the junction. */
function postJunction(o: OvalSpec, seat: Vec3, upDir: Vec3): number {
  const s0 = upDir.x / Math.max(1e-6, upDir.z);
  const f = (a: number) => {
    const j = ovalPoint(o, a);
    const tj = ovalTangent(o, a);
    return j.x - seat.x - ((s0 + tj.x / tj.z) / 2) * (j.z - seat.z);
  };
  let lo = rad(-60);
  let hi = 0;
  if (f(hi) <= 0) return hi;
  if (f(lo) >= 0) return lo;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** The post's line from `s` (leaving along `ts`) to `j` (arriving along `tj`): a cubic Hermite, `n` steps. */
function hermitePath(s: Vec3, ts: Vec3, j: Vec3, tj: Vec3, n: number): { p: Vec3; t: Vec3 }[] {
  const L = v3len(v3sub(j, s));
  const m0 = v3mul(v3unit(ts), L);
  const m1 = v3mul(v3unit(tj), L);
  const out: { p: Vec3; t: Vec3 }[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1;
    const h10 = u ** 3 - 2 * u ** 2 + u;
    const h01 = -2 * u ** 3 + 3 * u ** 2;
    const h11 = u ** 3 - u ** 2;
    const d00 = 6 * u ** 2 - 6 * u;
    const d10 = 3 * u ** 2 - 4 * u + 1;
    const d01 = -6 * u ** 2 + 6 * u;
    const d11 = 3 * u ** 2 - 2 * u;
    const p = v3add(v3add(v3mul(s, h00), v3mul(m0, h10)), v3add(v3mul(j, h01), v3mul(m1, h11)));
    const t = v3add(v3add(v3mul(s, d00), v3mul(m0, d10)), v3add(v3mul(j, d01), v3mul(m1, d11)));
    out.push({ p, t: i === 0 ? v3unit(ts) : i === n ? v3unit(tj) : v3unit(t) });
  }
  return out;
}

/** The oval band through `o` as one closed sheet with `chamfer12(hw, hd)`. Its stations include each
 *  post junction exactly (`joinA` and its mirror), so a post's last ring lies on a band ring. Below the
 *  junctions the lower arc slims to `lowScale` over `rampDeg`, so it leaves the post from inside it and
 *  never lies in the post's skin. `holdDeg` keeps it full that far below each junction first, so the
 *  band's skin at the joint runs smooth both ways and shades as the post's does (white Vienna showed a
 *  line where the slimming began at the joint itself). */
function forkedOvalBand(o: OvalSpec, joinA: number, hw: number, hd: number, mat: MaterialRef, lowScale = 0.9, rampDeg = 14, holdDeg = 0): Part {
  const n = 48;
  const angles = new Set<number>();
  for (let i = 0; i < n; i++) angles.add((i / n) * Math.PI * 2);
  const jR = ((joinA % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const jL = Math.PI - joinA;
  angles.add(jR);
  angles.add(jL);
  // No station within 2° of a junction but the junction itself (a sliver strip shades badly).
  for (const a of [...angles]) if (a !== jR && a !== jL && (Math.abs(angDelta(a, jR)) < rad(2) || Math.abs(angDelta(a, jL)) < rad(2))) angles.delete(a);
  // Laid from the right junction round, so the band's texture starts where the right post's does.
  const sorted = [...angles].sort((p, q) => ((p - jR + 4 * Math.PI) % (2 * Math.PI)) - ((q - jR + 4 * Math.PI) % (2 * Math.PI)));
  const full = chamfer12(hw, hd);
  const ramp = rad(rampDeg);
  const stations = sorted.map((a) => {
    // How far below the nearer junction, along the lower arc (0 on and above the junctions).
    const below = Math.max(0, Math.min(Math.abs(angDelta(a, jR)), Math.abs(angDelta(a, jL))) * (Math.sin(a) < Math.sin(joinA) ? 1 : 0));
    const e = Math.min(1, Math.max(0, below - rad(holdDeg)) / ramp);
    const k = lerp(1, lowScale, 1 - (1 - e) * (1 - e));
    return { p: ovalPoint(o, a), t: ovalTangent(o, a), sec: full.map(([c, w]) => [c * k, w * k] as [number, number]) };
  });
  return ringSheet(stations, mat, true);
}
const angDelta = (a: number, b: number): number => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const smoothstep01 = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** The two rear members from the +x one, `member` laid foot to joint. Each sheet is laid from its joint
 *  down, and the −x one with its tangents turned to the band's way round there, so each member's texture
 *  starts on the band's own ring at its joint: no grain step at the oval. */
function memberPair(member: RingStation[], mat: MaterialRef): Part[] {
  const down = [...member].reverse();
  return [1, -1].map((sx) =>
    ringSheet(
      down.map(({ p, t, sec }) => ({ p: vec3(sx * p.x, p.y, p.z), t: sx > 0 ? t : vec3(t.x, -t.y, -t.z), sec })),
      mat,
    ),
  );
}

/** The double-ridge radius factor of `bambooRod`'s knuckle at `dist` mm from its middle (half-width `half`). */
const knuckleFactor = (dist: number, half: number, boost: number): number => {
  if (dist >= half * 0.99) return 1;
  const u = dist / half;
  return 1 + Math.sin(u * Math.PI) * (boost - 1) + (1 - u) * (boost - 1) * 0.45;
};

/** Small turned Chiavari cap finial (barely wider than post, never an oversized sphere). */
function chiavariFinial(at: Vec3, rPost: number, mat: MaterialRef): Part {
  return lathe(
    [
      { r: rPost * 0.95, z: 0 },
      { r: rPost * 1.18, z: 3 },
      { r: rPost * 0.85, z: 7 },
      { r: rPost * 1.05, z: 12 },
      { r: rPost * 0.72, z: 17 },
      { r: 0, z: 20 },
    ],
    at,
    mat,
  );
}

/** Smooth plump round upholstered drum/cushion (`lathe` with rounded bevels + optional welt piping). */
function domedRoundDrum(r: number, thick: number, yCenter: number, zBottom: number, mat: MaterialRef, pipingMat?: MaterialRef, pipingBoth = false): { seatParts: Part[]; frameParts: Part[] } {
  const b = Math.min(14, thick * 0.28);
  const profile = [
    { r: 0, z: 0 },
    { r: r - b * 0.9, z: 0 },
    { r: r - b * 0.25, z: b * 0.35 },
    { r: r, z: b },
    { r: r, z: thick - b },
    { r: r - b * 0.25, z: thick - b * 0.35 },
    { r: r - b * 0.9, z: thick - 2 },
    { r: r * 0.45, z: thick + 4 },
    { r: 0, z: thick + 6 },
  ];
  const seatParts: Part[] = [{ shape: "lathe", profile, at: vec3(0, yCenter, zBottom), segments: 40, material: mat }];
  const frameParts: Part[] = [];
  if (pipingMat) {
    frameParts.push({ shape: "torus", r: r - 3, tube: 3.5, at: vec3(0, yCenter, zBottom + thick - 5), segments: 44, material: pipingMat });
    if (pipingBoth) frameParts.push({ shape: "torus", r: r - 3, tube: 3.5, at: vec3(0, yCenter, zBottom + 1), segments: 44, material: pipingMat });
  }
  return { seatParts, frameParts };
}

/** Plump rounded-trapezoid cushion (softly bevelled top, optional welt piping around perimeter).
 *  ONE bevelled extrude (QA cycle 4, K-A5): three stacked, inset extrudes read as hard terraces. */
function domedRectCushion(w: number, d: number, thick: number, yMid: number, zBottom: number, mat: MaterialRef, taper = 0.08, pipingMat?: MaterialRef): { cushionParts: Part[]; pipingParts: Part[] } {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.min(34, hw * 0.18, hd * 0.18);
  const cushionParts: Part[] = [
    { shape: "extrude", outline: { outline: roundedRect(hw, hd, r, yMid, taper) }, h: thick, at: vec3(0, 0, zBottom), bevel: { mm: Math.min(14, 0.4 * thick), segments: 4 }, material: mat },
  ];
  const pipingParts: Part[] = [];
  if (pipingMat) {
    // The welt round the cushion's middle, on its straight side between the two bevels.
    const rim = roundedRect(hw - 1, hd - 1, r, yMid, taper, 4).map((p) => vec3(p.x, p.y, zBottom + thick / 2));
    pipingParts.push(tube(rim, 3, vec3(0, 0, 0), pipingMat, { closed: true, smooth: false, radialSegments: 6 }));
  }
  return { cushionParts, pipingParts };
}

/** Rounded-front moulded solid wooden seat (optional raised outer rim + recessed center panel). ONE
 *  bevelled extrude, or a bevelled rim ring round an inset 0.1 of the thickness lower (QA cycle 4, K-A5:
 *  the stacked, inset extrudes read as hard steps). */
function rimmedWoodSeat(w: number, d: number, thick: number, yMid: number, zBottom: number, rimMat: MaterialRef, insetMat: MaterialRef, taper = 0.08, rimW = 36, recessed = true): { rimParts: Part[]; insetParts: Part[] } {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.min(46, hw * 0.24, hd * 0.24);
  const outer = roundedRect(hw, hd, r, yMid, taper);
  const bevel = { mm: Math.min(6, thick / 4), segments: 3 };
  if (!recessed) {
    return { rimParts: [{ shape: "extrude", outline: { outline: outer }, h: thick, at: vec3(0, 0, zBottom), bevel, material: rimMat }], insetParts: [] };
  }
  const innerR = Math.max(12, r - rimW * 0.6);
  const inner = roundedRect(hw - rimW, hd - rimW, innerR, yMid, taper);
  // The rim: one ring for the seat's full thickness, its hole the inset's outline.
  const rimParts: Part[] = [{ shape: "extrude", outline: { outline: outer }, holes: [{ outline: inner }], h: thick, at: vec3(0, 0, zBottom), bevel, material: rimMat }];
  // The inset: 2 mm wider than the hole all round (no gap at its edge), its top 0.1 of the thickness down.
  const insetParts: Part[] = [extrude(roundedRect(hw - rimW + 2, hd - rimW + 2, innerR + 1, yMid, taper), thick * 0.9, vec3(0, 0, zBottom), insetMat)];
  return { rimParts, insetParts };
}

/** A smooth closed curve through `ctrl` (centripetal Catmull-Rom), sampled about every `stepMm`. A
 *  control span longer than 30 mm is first split into collinear points, so a long straight edge (an
 *  outer opening's side, a triangle's top) stays straight instead of bowing out between short ones. */
function smoothClosed(ctrl: readonly Point[], stepMm = 5): Point[] {
  const pts: Point[] = [];
  ctrl.forEach((c, i) => {
    const d = ctrl[(i + 1) % ctrl.length];
    const k = Math.max(1, Math.ceil(Math.hypot(d.x - c.x, d.y - c.y) / 30));
    for (let j = 0; j < k; j++) pts.push({ x: lerp(c.x, d.x, j / k), y: lerp(c.y, d.y, j / k) });
  });
  const n = pts.length;
  const out: Point[] = [];
  const at = (i: number) => pts[((i % n) + n) % n];
  const knot = (a: Point, b: Point) => Math.sqrt(Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y)));
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const t1 = knot(p0, p1), t2 = t1 + knot(p1, p2), t3 = t2 + knot(p2, p3);
    const steps = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / stepMm));
    for (let k = 0; k < steps; k++) {
      const t = t1 + ((t2 - t1) * k) / steps;
      const mix = (a: Point, b: Point, ta: number, tb: number): Point => ({ x: ((tb - t) * a.x + (t - ta) * b.x) / (tb - ta), y: ((tb - t) * a.y + (t - ta) * b.y) / (tb - ta) });
      const a1 = mix(p0, p1, 0, t1), a2 = mix(p1, p2, t1, t2), a3 = mix(p2, p3, t2, t3);
      const b1 = mix(a1, a2, 0, t2), b2 = mix(a2, a3, t1, t3);
      out.push(mix(b1, b2, t1, t2));
    }
  }
  return out;
}

/** Art Deco 002's back (QA cycle 4, K-A1): ONE flat fretwork board, `w` × `h` × `thick`, its bottom at
 *  `at`, with nine openings read off the photograph for a 316 × 342 board (and scaled to this one): a
 *  waisted central opening, two pointed vesicas, two tall outer openings along the posts and four
 *  curved corner triangles. Untagged (never `backPanel`, which takes cane). */
function artDecoFretwork(w: number, h: number, thick: number, at: Vec3, mat: MaterialRef): Part {
  const sx = w / 316;
  const sz = h / 342;
  /** Board (x, z above its bottom) → the face's frame (y = −up about the middle). */
  const face = (x: number, z: number): Point => ({ x: x * sx, y: h / 2 - z * sz });
  const mirror = (pts: readonly [number, number][]): [number, number][] => pts.map(([x, z]) => [-x, z]);
  const holes: Point[][] = [];
  // H1, the waisted central opening (half-widths by height).
  const half: [number, number][] = [[320, 0], [310, 26], [298, 40], [286, 50], [270, 55], [252, 46], [234, 37], [204, 28], [171, 25], [138, 28], [108, 37], [90, 46], [72, 55], [56, 50], [44, 40], [32, 26], [22, 0]];
  const h1: [number, number][] = [...half.map(([z, x]) => [x, z] as [number, number]), ...half.slice(1, -1).reverse().map(([z, x]) => [-x, z] as [number, number])];
  holes.push(smoothClosed(h1.map(([x, z]) => face(x, z))));
  for (const side of [-1, 1]) {
    // H2, a vesica: two circular arcs, tips at z 113 and 229, half-width 12, centre x 71.
    const cx = side * 71;
    const R = 146.2;
    const off = R - 12;
    const span = Math.asin(58 / R);
    const lens: Point[] = [];
    const N = 24;
    for (let i = 0; i <= N; i++) {
      const a = -span + (2 * span * i) / N; // outer arc (away from the centre line), bottom → top
      lens.push(face(cx + side * (R * Math.cos(a) - off), 171 + R * Math.sin(a)));
    }
    for (let i = 1; i < N; i++) {
      const a = span - (2 * span * i) / N; // inner arc, top → bottom
      lens.push(face(cx - side * (R * Math.cos(a) - off), 171 + R * Math.sin(a)));
    }
    holes.push(lens);
    // H3, the tall outer opening along the post; H4 / H5, the corner triangles over and under it.
    const h3: [number, number][] = [[-150, 34], [-150, 308], [-146, 308], [-123, 298], [-108, 286], [-98, 263], [-105, 234], [-111, 204], [-115, 171], [-111, 138], [-105, 108], [-98, 79], [-108, 56], [-123, 44], [-146, 34]];
    const h4: [number, number][] = [[-131, 336], [-40, 336], [-53, 327], [-66, 315], [-77, 303], [-80, 296], [-88, 303], [-104, 315], [-124, 327]];
    const h5: [number, number][] = h4.map(([x, z]) => [x, 342 - z]);
    for (const loop of [h3, h4, h5]) holes.push(smoothClosed((side < 0 ? loop : mirror(loop)).map(([x, z]) => face(x, z))));
  }
  const hw = w / 2;
  const hh = h / 2;
  const rect: Point[] = [{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }];
  return { shape: "panel", face: [{ outline: rect }], holes: holes.map((outline) => ({ outline })), widthMm: w, faceHeightMm: h, thicknessMm: thick, bendDeg: 0, bevel: { mm: 3, segments: 2 }, at, material: mat };
}

/** A closed rounded-rectangle loop (x across, y = −up, about its middle), every edge sampled at most
 *  `stepMm` apart so it can be carried onto a bent panel's arc. The corner radius may reach the
 *  shorter half-side (less 1 mm), unlike `roundedFace`'s 0.48 cap. */
function roundedLoop(w: number, h: number, r: number, stepMm = 12, cornerSegs = 8): Point[] {
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.max(1, Math.min(r, hw - 1, hh - 1));
  const corners = [
    { cx: hw - rr, cy: -hh + rr, a0: -Math.PI / 2, a1: 0 },
    { cx: hw - rr, cy: hh - rr, a0: 0, a1: Math.PI / 2 },
    { cx: -hw + rr, cy: hh - rr, a0: Math.PI / 2, a1: Math.PI },
    { cx: -hw + rr, cy: -hh + rr, a0: Math.PI, a1: Math.PI * 1.5 },
  ];
  const pts: Point[] = [];
  corners.forEach((c, k) => {
    for (let i = 0; i <= cornerSegs; i++) {
      const a = c.a0 + ((c.a1 - c.a0) * i) / cornerSegs;
      pts.push({ x: c.cx + rr * Math.cos(a), y: c.cy + rr * Math.sin(a) });
    }
    // The straight side to the next corner, sampled.
    const n = corners[(k + 1) % corners.length];
    const from = pts[pts.length - 1];
    const to = { x: n.cx + rr * Math.cos(n.a0), y: n.cy + rr * Math.sin(n.a0) };
    const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / stepMm);
    for (let s = 1; s < steps; s++) pts.push({ x: lerp(from.x, to.x, s / steps), y: lerp(from.y, to.y, s / steps) });
  });
  return pts;
}

/** Wide curved rounded-rectangle upholstered backrest cushion (Belmond, Belmond Bouclé, Vegas): ONE
 *  core panel bent forward `bendDeg`, its outline inset T/2, wrapped in ONE round rim tube of radius
 *  T/2 carried onto the same arc — a plump pad with soft round edges, no stacked terraces (a bent
 *  panel cannot bevel). The core's faces meet the tube tangentially; its sides are buried in it.
 *  `r` = the pad's outer corner radius. (QA cycle 4, K-A3.) */
function curvedBackPad(w: number, h: number, thick: number, bendDeg: number, at: Vec3, mat: MaterialRef, r = Math.min(h * 0.36, w * 0.14)): Part[] {
  const T = thick;
  const coreW = w - T;
  const coreH = h - T;
  const loop = roundedLoop(coreW, coreH, r - T / 2);
  const midZ = at.z + T / 2 + coreH / 2;
  const rim = loop.map((p) => {
    const q = panelPoint(p.x, 0, coreW, T, bendDeg);
    return vec3(at.x + q.x, at.y + q.y, midZ - p.y);
  });
  return [
    { shape: "panel", face: [{ outline: loop }], widthMm: coreW, faceHeightMm: coreH, thicknessMm: T, bendDeg, at: vec3(at.x, at.y, at.z + T / 2), material: mat },
    tube(rim, T / 2, vec3(0, 0, 0), mat, { closed: true, radialSegments: 16, tubularSegments: Math.max(96, rim.length * 3) }),
  ];
}

/** Short scalloped valance skirt hanging from `zTop` with `nScallops` crisp semicircular lobes. */
function scallopedSkirt(r: number, yCenter: number, zTop: number, maxDrop: number, minDrop: number, nScallops: number, mat: MaterialRef): Part {
  const cols = 96;
  const vSteps = 5;
  const rows: Vec3[][] = [];
  for (let j = 0; j <= vSteps; j++) {
    const v = j / vSteps;
    const row: Vec3[] = [];
    for (let i = 0; i <= cols; i++) {
      const theta = (i / cols) * Math.PI * 2;
      const lobe = Math.pow(Math.abs(Math.sin((nScallops * theta) / 2)), 0.78);
      const drop = minDrop + (maxDrop - minDrop) * lobe;
      const z = zTop - drop * v;
      // Gentle outward flare toward the scalloped hem.
      const radOut = r + 7 * v * v + 2.5 * Math.sin(nScallops * theta) * v;
      row.push(vec3(radOut * Math.cos(theta), yCenter + radOut * Math.sin(theta), z));
    }
    rows.push(row);
  }
  return { shape: "sheet", rows, at: vec3(0, 0, 0), material: { ...mat, twoSided: true } };
}

/** Authentic Chiavari base (bamboo-knuckled tapered legs, 2 tiers of side stretchers + front & rear
 *  stretchers, raked rear posts, slim moulded seat rail). Returns exact back post centerline helper. */
function chiavariBase(
  w: number,
  d: number,
  seatZ: number,
  postTopZ: number,
  legsM: MaterialRef,
  frameM: MaterialRef,
  seatM: MaterialRef,
  opts: {
    legRTop?: number;
    legRBot?: number;
    backRakeMm?: number;
    finials?: boolean;
    seatThick?: number;
    solidSeat?: boolean;
    bamboo?: boolean;
    /** false: no rear legs. The recipe builds each as one member with its back post (Vienna, Kiss RV1). */
    rearLegs?: boolean;
  } = {},
): {
  legParts: Part[];
  frameParts: Part[];
  seatParts: Part[];
  postX: number;
  backYAt: (z: number) => number;
  rearSeatY: number;
  /** The +x rear leg's foot and top, built or not (the −x one is its mirror). */
  rearFoot: Vec3;
  rearTop: Vec3;
} {
  const legParts: Part[] = [];
  const frameParts: Part[] = [];
  const seatParts: Part[] = [];
  const legRTop = opts.legRTop ?? 14;
  const legRBot = opts.legRBot ?? 9.5;
  const seatThick = opts.seatThick ?? 24;
  const seatBottom = seatZ - seatThick;
  const fxTop = w * 0.43;
  const fyTop = d * 0.42;
  const rxTop = w * 0.39;
  const ryTop = -d * 0.41;
  // The stance (Kiss fix cycle 3, round 14: every review read the legs as vertical, parallel and
  // untapered). A Chiavari's rear legs kick back about 7° below the seat and its front legs splay a
  // little forward and out; the rear feet stand a little wider than the posts.
  const frontSplayX = 14;
  const frontSplayY = 14;
  const rearKickY = 55;
  const rearSplayX = 12;
  const backRake = opts.backRakeMm ?? 34;
  const bamboo = opts.bamboo !== false;

  const backYAt = (z: number): number => {
    if (z <= seatBottom) return lerp(ryTop - rearKickY, ryTop, Math.max(0, z / Math.max(1, seatBottom)));
    return lerp(ryTop, ryTop - backRake, (z - seatBottom) / Math.max(1, postTopZ - seatBottom));
  };

  const legStick = (a: Vec3, b: Vec3, r0: number, r1: number, ks: number[], m: MaterialRef) =>
    bamboo ? bambooRod(a, b, r0, r1, ks, m) : tube([a, b], (r0 + r1) / 2, vec3(0, 0, 0), m, { radii: [r0, r1], smooth: false, radialSegments: 10 });

  for (const sx of [-1, 1]) {
    // Front leg: cleanly enters underside of seat corner
    const fBot = vec3(sx * (fxTop + frontSplayX), fyTop + frontSplayY, 0);
    const fTop = vec3(sx * fxTop, fyTop, seatBottom + 6);
    legParts.push(legStick(fBot, fTop, legRBot, legRTop, [0.28, 0.54, 0.82], legsM));

    // Rear leg below seat + continuous raked back post above seat
    const rBot = vec3(sx * (rxTop + rearSplayX), ryTop - rearKickY, 0);
    const rSeat = vec3(sx * rxTop, ryTop, seatBottom + 6);
    if (opts.rearLegs !== false) legParts.push(legStick(rBot, rSeat, legRBot, legRTop, [0.28, 0.54, 0.82], legsM));

    if (postTopZ > seatZ + 10) {
      const pTop = vec3(sx * rxTop, backYAt(postTopZ), postTopZ);
      frameParts.push(legStick(vec3(sx * rxTop, ryTop, seatBottom), pTop, legRTop * 0.96, legRTop * 0.84, [0.25, 0.52, 0.78], frameM));
      if (opts.finials) frameParts.push(chiavariFinial(pTop, legRTop * 0.84, frameM));
    }

    // Two tiers of side stretchers (lower ~28%, upper ~52% of seatBottom)
    for (const f of [0.28, 0.52]) {
      const zS = seatBottom * f;
      const pFront = lerp3(fBot, fTop, f);
      const pRear = lerp3(rBot, rSeat, f);
      frameParts.push(legStick(vec3(pFront.x, pFront.y, zS), vec3(pRear.x, pRear.y, zS), 7.5, 7.5, [0.28, 0.5, 0.72], frameM));
    }
  }

  // Front stretcher (~34%) and rear stretcher (~34%)
  const fz = seatBottom * 0.34;
  const fL = lerp3(vec3(-(fxTop + frontSplayX), fyTop + frontSplayY, 0), vec3(-fxTop, fyTop, seatBottom + 6), 0.34);
  const fR = vec3(-fL.x, fL.y, fz);
  frameParts.push(legStick(vec3(fL.x, fL.y, fz), fR, 8, 8, [0.25, 0.5, 0.75], frameM));

  const rL = lerp3(vec3(-(rxTop + rearSplayX), ryTop - rearKickY, 0), vec3(-rxTop, ryTop, seatBottom + 6), 0.34);
  const rR = vec3(-rL.x, rL.y, fz);
  frameParts.push(legStick(vec3(rL.x, rL.y, fz), rR, 8, 8, [0.25, 0.5, 0.75], frameM));

  // Slim moulded rounded-front trapezoidal seat pan
  const seatFront = d * 0.48;
  const seatBack = ryTop - 8;
  const seatMid = (seatFront + seatBack) / 2;
  const seatDepth = seatFront - seatBack;
  const { rimParts } = rimmedWoodSeat(w * 0.96, seatDepth, seatThick, seatMid, seatBottom, seatM, seatM, 0.12, 0, false);
  seatParts.push(...rimParts);

  return { legParts, frameParts, seatParts, postX: rxTop, backYAt, rearSeatY: ryTop, rearFoot: vec3(rxTop + rearSplayX, ryTop - rearKickY, 0), rearTop: vec3(rxTop, ryTop, seatBottom + 6) };
}

/** Kiss 003's bistro weave, read off its photo (Ravid's RV1, 2026-12-27: "too rough and thick"):
 *  about 8.4 mm a row of white strands and 6.9 mm a black warp (measured off the photo: a white float
 *  every 41 mm across a row), so a V repeats every 50 mm down the back (~7 on the back, ~9 on the seat). */
export const BISTRO_ROW_MM = 8.4;
export const BISTRO_UNIT_MM = 6.9;

/** A bistro chair's woven surface: a finish's CHEVRON (the row's — two colours and a size meant for a
 *  bold printed V) laid instead as the fine twill of the photo (types.ts TwillPattern), its two colours
 *  kept — the first the warps, the second the strands across — at BISTRO_ROW_MM / BISTRO_UNIT_MM,
 *  whatever the stored size; one V across a part reaching `halfMm` either side of x = 0 (its UVs are
 *  the item's mm about the chair's middle line), and a satin sheen unless the finish names its own.
 *  Anything else (no pattern, stripes, a photo) is the ref as it was. */
function bistroWoven(ref: MaterialRef, halfMm: number): MaterialRef {
  const p = ref.pattern;
  if (p?.kind !== "chevron") return ref;
  return {
    ...ref,
    pattern: { kind: "twill", colours: [p.colours[0], p.colours[1]], rowMm: BISTRO_ROW_MM, unitMm: BISTRO_UNIT_MM, spanMm: 2 * (Math.ceil(halfMm) + 20) },
    shine: ref.shine ?? "satin",
  };
}

/** Curved bentwood under-seat legs + arched braces (Australian, Bistro Paris, Nairobi, Safari, Cross-light).
 *  Every leg stands firmly at z = 0 and connects solidly into the seat underside. */
function bentwoodUnderSeat(
  w: number,
  d: number,
  seatZ: number,
  frameM: MaterialRef,
  legsM: MaterialRef,
  opts: {
    frontX?: number;
    frontY?: number;
    rearX?: number;
    rearY?: number;
    legRTop?: number;
    legRBot?: number;
    ferruleMat?: MaterialRef;
    /** The ferrule's height (mm); 34 when not given. */
    ferruleH?: number;
    seatThick?: number;
    /** false: no rear legs. The recipe builds each as one member with its back post (Nairobi, Kiss RV1). */
    rearLegs?: boolean;
  } = {},
): { legParts: Part[]; braceParts: Part[]; fx: number; fy: number; rx: number; ry: number; rearPts: Vec3[]; rearRadii: number[] } {
  const legParts: Part[] = [];
  const braceParts: Part[] = [];
  const seatThick = opts.seatThick ?? 32;
  const seatUnder = seatZ - seatThick + 6;
  const fx = opts.frontX ?? w * 0.38;
  const fy = opts.frontY ?? d * 0.35;
  const rx = opts.rearX ?? w * 0.34;
  const ry = opts.rearY ?? -d * 0.35;
  const rTop = opts.legRTop ?? 16;
  const rBot = opts.legRBot ?? 11.5;

  for (const sx of [-1, 1]) {
    // Front leg: gentle outward curve from seat underside to floor z = 0
    const fPts = [
      vec3(sx * fx, fy, seatUnder),
      vec3(sx * (fx + 7), fy + 7, seatUnder * 0.65),
      vec3(sx * (fx + 14), fy + 14, seatUnder * 0.3),
      vec3(sx * (fx + 18), fy + 18, 0),
    ];
    legParts.push(tube(fPts, rTop, vec3(0, 0, 0), legsM, { radii: [rTop, lerp(rTop, rBot, 0.35), lerp(rTop, rBot, 0.72), rBot], radialSegments: 12, tubularSegments: 16 }));
    if (opts.ferruleMat) {
      legParts.push(cyl(rBot + 1.2, opts.ferruleH ?? 34, vec3(sx * (fx + 18), fy + 18, 0), opts.ferruleMat, rBot + 2, 16));
    }

    // Rear leg: sweeps backward smoothly toward floor z = 0
    const rPts = [
      vec3(sx * rx, ry, seatUnder + 10),
      vec3(sx * (rx + 4), ry - 12, seatUnder * 0.68),
      vec3(sx * (rx + 10), ry - 28, seatUnder * 0.32),
      vec3(sx * (rx + 16), ry - 44, 0),
    ];
    if (opts.rearLegs !== false) legParts.push(tube(rPts, rTop * 0.96, vec3(0, 0, 0), legsM, { radii: [rTop * 0.96, lerp(rTop, rBot, 0.35), lerp(rTop, rBot, 0.72), rBot], radialSegments: 12, tubularSegments: 16 }));
    if (opts.ferruleMat) {
      legParts.push(cyl(rBot + 1.2, opts.ferruleH ?? 34, vec3(sx * (rx + 16), ry - 44, 0), opts.ferruleMat, rBot + 2, 16));
    }

    // Side arched bentwood brace connecting front leg & rear leg directly under seat rim
    const sideArch = [
      vec3(sx * (fx + 6), fy + 6, seatUnder - 105),
      vec3(sx * (fx + 1), lerp(fy, ry, 0.22), seatUnder - 24),
      vec3(sx * lerp(fx, rx, 0.5), (fy + ry) / 2, seatUnder - 4),
      vec3(sx * (rx + 1), lerp(fy, ry, 0.78), seatUnder - 24),
      vec3(sx * (rx + 5), ry - 14, seatUnder - 105),
    ];
    braceParts.push(tube(sideArch, 10, vec3(0, 0, 0), frameM, { radialSegments: 10, tubularSegments: 20 }));
  }

  // Front arched bentwood brace connecting front-left & front-right legs under seat front
  const frontArch = [
    vec3(-(fx + 6), fy + 6, seatUnder - 105),
    vec3(-fx * 0.62, fy + 8, seatUnder - 22),
    vec3(0, fy + 10, seatUnder - 4),
    vec3(fx * 0.62, fy + 8, seatUnder - 22),
    vec3(fx + 6, fy + 6, seatUnder - 105),
  ];
  braceParts.push(tube(frontArch, 10, vec3(0, 0, 0), frameM, { radialSegments: 10, tubularSegments: 20 }));

  const rearPts = [vec3(rx, ry, seatUnder + 10), vec3(rx + 4, ry - 12, seatUnder * 0.68), vec3(rx + 10, ry - 28, seatUnder * 0.32), vec3(rx + 16, ry - 44, 0)];
  const rearRadii = [rTop * 0.96, lerp(rTop, rBot, 0.35), lerp(rTop, rBot, 0.72), rBot];
  return { legParts, braceParts, fx, fy, rx, ry, rearPts, rearRadii };
}

/** Bespoke chair builders keyed by `ChairDesign.model`. Every model honours `L` finishes & Part.piece tags. */
function chairModelParts(model: ChairModel, w: number, d: number, h: number, seatZ: number, L: ChairLook, D: ChairDesign): { parts: Part[]; material: MaterialRef } {
  const body = L.seat;
  const frame = L.frame;
  const backM = L.back;
  const legsM = L.legs;
  const panelM = L.backPanel ?? body;
  // A supplier's bamboo chair is one colour under its cushion; Eve's own (no model on the row) says its
  // seat's colour, so its pan wears it.
  const panM = D.model ? frame : body;
  const parts: Part[] = [];
  const add = (piece: PartKey, ...ps: Part[]) => {
    for (const p of ps) parts.push(tagged(piece, p));
  };

  switch (model) {
    // ── 1 & 2: Classic Chiavari (gold/silver/white/black/clear) & Washed Wood Chiavari ─────────
    case "chiavari":
    case "wash": {
      const isWash = model === "wash";
      const base = chiavariBase(w, d, seatZ, h - 20, legsM, frame, isWash ? body : panM, { finials: true, seatThick: 26 });
      add("legs", ...base.legParts);
      add("seat", ...base.seatParts);
      parts.push(...base.frameParts);

      const topZ = h - 42;
      const rail1Z = topZ - 110; // bottom of top spindle gallery
      const rail2Z = seatZ + (rail1Z - seatZ) * 0.64;
      const rail3Z = seatZ + (rail1Z - seatZ) * 0.3;
      const px = base.postX;

      // Four horizontal bamboo-knuckled rails (top rail + 3 below spindles)
      for (const [rz, rRail] of [[topZ, 11], [rail1Z, 9.5], [rail2Z, 9], [rail3Z, 9]] as const) {
        const y = base.backYAt(rz);
        parts.push(bambooRod(vec3(-px, y, rz), vec3(px, y, rz), rRail, rRail, [0.22, 0.5, 0.78], frame));
      }
      // Top spindle gallery: 5 short vertical bamboo spindles on Chiavari, 6 on Washed Wood
      const nSpindles = isWash ? 6 : 5;
      for (let i = 1; i <= nSpindles; i++) {
        const x = lerp(-px * 0.88, px * 0.88, i / (nSpindles + 1));
        const y0 = base.backYAt(rail1Z);
        const y1 = base.backYAt(topZ);
        parts.push(bambooRod(vec3(x, y0, rail1Z), vec3(x, y1, topZ), 5.5, 5.5, [0.35, 0.65], frame, 1.28, 8));
      }

      // Thin piped cushion when design asks for one
      if (L.cushion) {
        const seatFront = d * 0.48;
        const seatMid = (seatFront + base.rearSeatY - 4) / 2;
        const { cushionParts, pipingParts } = domedRectCushion(w * 0.94, seatFront - base.rearSeatY + 2, 32, seatMid, seatZ, L.cushion.material, 0.12, L.cushion.material);
        add("cushion", ...cushionParts, ...pipingParts);
      }
      break;
    }

    // ── 3 & 4: Chiavari with Upper Framed Cane Panel (Wood Cane & White Cane) ────────────────
    case "chiavari-cane": {
      // Seat rail is smooth frame/wood (NEVER cane!); cane is strictly inside upper backPanel!
      const base = chiavariBase(w, d, seatZ, h - 20, legsM, frame, body, { finials: true, seatThick: 26 });
      add("legs", ...base.legParts);
      add("seat", ...base.seatParts);
      parts.push(...base.frameParts);

      const px = base.postX;
      const topZ = h - 42;
      // Upper ~55% of back is framed cane panel; lower ~45% is open space down to seat!
      const botZ = seatZ + (topZ - seatZ) * 0.42;
      const yTop = base.backYAt(topZ);
      const yBot = base.backYAt(botZ);
      parts.push(bambooRod(vec3(-px, yTop, topZ), vec3(px, yTop, topZ), 11, 11, [0.22, 0.5, 0.78], frame));
      parts.push(bambooRod(vec3(-px, yBot, botZ), vec3(px, yBot, botZ), 10, 10, [0.22, 0.5, 0.78], frame));
      // Inner moulded rectangular frame bordering the cane panel
      const inX = px - 16;
      const inTop = topZ - 14;
      const inBot = botZ + 14;
      const yInTop = base.backYAt(inTop);
      const yInBot = base.backYAt(inBot);
      parts.push(
        tube([vec3(-inX, yInTop, inTop), vec3(inX, yInTop, inTop)], 6.5, vec3(0, 0, 0), frame, { smooth: false }),
        tube([vec3(-inX, yInBot, inBot), vec3(inX, yInBot, inBot)], 6.5, vec3(0, 0, 0), frame, { smooth: false }),
        tube([vec3(-inX, yInBot, inBot), vec3(-inX, yInTop, inTop)], 6.5, vec3(0, 0, 0), frame, { smooth: false }),
        tube([vec3(inX, yInBot, inBot), vec3(inX, yInTop, inTop)], 6.5, vec3(0, 0, 0), frame, { smooth: false }),
      );
      // Framed rectangular cane insert panel aligned cleanly to the raked posts
      const pW = inX * 2 - 4;
      const pH = Math.hypot(inTop - inBot - 4, yInTop - yInBot);
      const tiltBackDeg = -(Math.atan2(yInBot - yInTop, inTop - inBot) * 180) / Math.PI;
      add("backPanel", {
        shape: "box",
        w: pW,
        d: 8,
        h: pH,
        at: vec3(0, yInBot, inBot + 2),
        tiltDeg: tiltBackDeg,
        material: panelM,
      });

      if (L.cushion) {
        const seatFront = d * 0.48;
        const seatMid = (seatFront + base.rearSeatY - 4) / 2;
        const { cushionParts, pipingParts } = domedRectCushion(w * 0.94, seatFront - base.rearSeatY + 2, 36, seatMid, seatZ, L.cushion.material, 0.12, L.cushion.material);
        add("cushion", ...cushionParts, ...pipingParts);
      }
      break;
    }

    // ── 5: Ixim (Dense Diamond-Trellis Chiavari) ──────────────────────────────────────────────
    case "ixim": {
      const base = chiavariBase(w, d, seatZ, h - 18, legsM, frame, panM, { finials: true, seatThick: 24, backRakeMm: 42 });
      add("legs", ...base.legParts);
      add("seat", ...base.seatParts);
      parts.push(...base.frameParts);

      const px = base.postX;
      const topZ = h - 38;
      const botZ = seatZ + 38;
      const yTop = base.backYAt(topZ);
      const yBot = base.backYAt(botZ);
      parts.push(bambooRod(vec3(-px, yTop, topZ), vec3(px, yTop, topZ), 11, 11, [0.25, 0.5, 0.75], frame));
      parts.push(bambooRod(vec3(-px, yBot, botZ), vec3(px, yBot, botZ), 9.5, 9.5, [0.25, 0.5, 0.75], frame));

      // Dense diamond trellis: 4 columns × 5 rows of crisscrossing diagonal flat strips!
      const cols = 4;
      const innerW = px * 2 - 14;
      const innerH = topZ - botZ - 10;
      const stepX = innerW / cols;
      const slope = 1.28; // crisp ~52° diamond lattice angle matching photo
      const zMin = botZ + 5;
      const zMax = topZ - 5;
      const xMin = -innerW / 2;
      const xMax = innerW / 2;
      const clipLine = (x0: number, z0: number, dx: number, dz: number): [Vec3, Vec3] | null => {
        let t0 = -1e6;
        let t1 = 1e6;
        const clip = (p: number, q: number) => {
          if (Math.abs(p) < 1e-6) return q >= 0;
          const t = q / p;
          if (p < 0) t0 = Math.max(t0, t);
          else t1 = Math.min(t1, t);
          return t0 <= t1;
        };
        if (!clip(-dx, x0 - xMin) || !clip(dx, xMax - x0) || !clip(-dz, z0 - zMin) || !clip(dz, zMax - z0)) return null;
        if (t1 - t0 < 12) return null;
        const za = z0 + dz * t0;
        const zb = z0 + dz * t1;
        return [vec3(x0 + dx * t0, base.backYAt(za), za), vec3(x0 + dx * t1, base.backYAt(zb), zb)];
      };
      for (const dir of [-1, 1]) {
        for (let k = -cols; k <= cols * 2; k++) {
          const xStart = xMin + (k + 0.5) * stepX;
          const seg = clipLine(xStart, zMin, dir, slope);
          if (seg) parts.push(tube(seg, 4.5, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 6 }));
        }
      }

      if (L.cushion) {
        const seatFront = d * 0.48;
        const seatMid = (seatFront + base.rearSeatY - 4) / 2;
        const { cushionParts, pipingParts } = domedRectCushion(w * 0.94, seatFront - base.rearSeatY + 2, 32, seatMid, seatZ, L.cushion.material, 0.12, L.cushion.material);
        add("cushion", ...cushionParts, ...pipingParts);
      }
      break;
    }

    // ── 6, 7, 8, 9: Oval Medallion Chiavari Family (Vienna, Venezia, Chanel, Diamond) ─────────
    case "vienna":
    case "venezia":
    case "chanel":
    case "diamond": {
      const isVienna = model === "vienna";
      const isVenezia = model === "venezia";
      const isChanel = model === "chanel";
      const isDiamond = model === "diamond";

      // The rear legs run on above the seat as UPRIGHT posts into the oval's sides, the oval sitting on
      // them and as wide as they stand (Kiss fix cycle 3, round 11 and its revision: every review since
      // Round 2 saw a U-shaped cradle under the oval beside free-standing post stubs, and round 11's
      // narrower oval drew the posts in to it in a V). The oval's half-width is the posts' (Chanel's
      // hoop a little wider, Venezia's a little narrower, off the photos), its height that over the
      // photo's proportion (Diamond's ring nearly round: round 12 saw a tall oval sunk onto the seat),
      // hung from the top and never closer than 40 mm to the seat.
      const postX0 = w * 0.39; // chiavariBase's rear post (its rxTop)
      const ovalTopZ = h - 10;
      const ovalRx = postX0 * (isChanel ? 1.04 : isVenezia ? 0.95 : isVienna ? 0.98 : 1);
      const ovalBotZ = Math.max(seatZ + 40, ovalTopZ - (2 * ovalRx) / (isVienna ? 0.84 : isDiamond ? 0.92 : isChanel ? 0.8 : 0.78));
      const ovalCz = (ovalTopZ + ovalBotZ) / 2;
      const ovalRz = (ovalTopZ - ovalBotZ) / 2;
      const bandW = isVenezia ? 42 : isChanel ? 32 : isVienna ? 28 : 30;
      const bandD = isVenezia ? 30 : 24;

      const base = chiavariBase(w, d, seatZ, seatZ, legsM, frame, isDiamond ? body : panM, {
        legRTop: isVenezia || isChanel ? 15 : 14,
        legRBot: 10,
        finials: false,
        seatThick: 26,
        backRakeMm: 36,
        // Vienna's rear legs are its back posts (Kiss RV1): built below as one member each.
        rearLegs: !isVienna,
      });
      add("legs", ...base.legParts);
      add("seat", ...base.seatParts);
      parts.push(...base.frameParts);

      const rakeY = (z: number) => base.rearSeatY - ((z - seatZ) / Math.max(1, h - seatZ)) * (isVienna ? 16 : 36);

      if (isVienna) {
        // Kiss RV1 (Ravid, 2026-12-27: "the connections between the back and the sit are not exact"). In
        // the photo each Chiavari rear leg rises straight through the seat's back corner, past its turned
        // ring, into the medallion's side. So the leg and its post are ONE sheet: the leg's bamboo line from
        // the foot to its top in the seat, then the post on the leg's own tangent, round (r 14, the leg's
        // top) with the ring 45 mm above the seat, turning into the band's 28 × 24 section where it
        // meets the oval on the oval's tangent. The rear legs are the frame's (REAR_LEGS_IN_FRAME).
        const oval: OvalSpec = { rx: ovalRx, rz: ovalRz, cz: ovalCz, yAt: rakeY, dyDz: -16 / Math.max(1, h - seatZ) };
        const foot = base.rearFoot;
        const seam = base.rearTop;
        const legLen = v3len(v3sub(seam, foot));
        const upDir = v3unit(v3sub(seam, foot));
        const legHalf = Math.min(0.035 * legLen, 9);
        const member: RingStation[] = [];
        const legAt = new Set<number>([0]);
        for (const kt of [0.28, 0.54, 0.82]) for (const dd of [-legHalf, -legHalf * 0.45, 0, legHalf * 0.45, legHalf]) legAt.add(kt * legLen + dd);
        for (const sAt of [...legAt].sort((p, q) => p - q)) {
          let r = lerp(10, 14, sAt / legLen);
          for (const kt of [0.28, 0.54, 0.82]) r *= knuckleFactor(Math.abs(sAt - kt * legLen), legHalf, 1.24);
          member.push({ p: v3add(foot, v3mul(upDir, sAt)), t: upDir, sec: round12(r) });
        }
        const aJ = postJunction(oval, seam, upDir);
        const joint = ovalPoint(oval, aJ);
        // The post's line, dense, then laid at even steps and at the ring's five stations.
        const dense = hermitePath(seam, upDir, joint, ovalTangent(oval, aJ), 160);
        const arc = [0];
        for (let i = 1; i < dense.length; i++) arc.push(arc[i - 1] + v3len(v3sub(dense[i].p, dense[i - 1].p)));
        const postLen = arc[arc.length - 1];
        const at = (sAt: number): { p: Vec3; t: Vec3 } => {
          let i = 1;
          while (i < arc.length - 1 && arc[i] < sAt) i++;
          const f = Math.min(1, Math.max(0, (sAt - arc[i - 1]) / Math.max(1e-9, arc[i] - arc[i - 1])));
          return { p: lerp3(dense[i - 1].p, dense[i].p, f), t: v3unit(lerp3(dense[i - 1].t, dense[i].t, f)) };
        };
        let ringS = 0;
        while (ringS < postLen && at(ringS).p.z < seatZ + 45) ringS += 0.5;
        const ringHalf = Math.min(0.035 * postLen, 9);
        const postAt = new Set<number>();
        const steps = Math.ceil(postLen / 12);
        for (let i = 0; i <= steps; i++) postAt.add((postLen * i) / steps);
        for (const dd of [-ringHalf, -ringHalf * 0.45, 0, ringHalf * 0.45, ringHalf]) postAt.add(ringS + dd);
        const band = chamfer12(bandW / 2, bandD / 2);
        for (const sAt of [...postAt].sort((p, q) => p - q)) {
          if (sAt <= 1e-6) continue; // the seam is the leg's last station
          const { p, t } = sAt >= postLen - 1e-6 ? { p: joint, t: ovalTangent(oval, aJ) } : at(sAt);
          const round = round12(14 * knuckleFactor(Math.abs(sAt - ringS), ringHalf, 1.2));
          // Round up to 0.55 of the way, then filling into the band's section at the joint.
          const g = Math.min(1, (1 - sAt / postLen) / 0.45);
          member.push({ p, t, sec: mixSection(band, round, smoothstep01(g)) });
        }
        member.push({ p: seam, t: upDir, sec: round12(14) });
        member.sort((p, q) => p.p.z - q.p.z);
        parts.push(...memberPair(member, frame));
        parts.push(forkedOvalBand(oval, aJ, bandW / 2, bandD / 2, frame, 0.9, 14, 4));
      }

      // Each post: from the rear leg's top under the seat, straight up into the oval's side a little
      // under its waist (97% of its half-width), ending on the band. Vienna's carries the photo's
      // turned ring just above the seat.
      const px = base.postX;
      const postR = isVenezia || isChanel ? 15 : 14;
      const jx = Math.min(px, ovalRx * 0.97);
      const aJoin = -Math.acos(jx / ovalRx);
      const jz = ovalCz + ovalRz * Math.sin(aJoin) + bandW * 0.25;
      for (const sx of isVienna ? [] : [-1, 1]) {
        const foot = vec3(sx * px, base.rearSeatY, seatZ - 26);
        const top = vec3(sx * jx, rakeY(jz), jz);
        parts.push(
          isVienna
            ? bambooRod(foot, top, postR * 0.96, postR * 0.84, [(26 + 45) / Math.max(1, jz - seatZ + 26)], frame, 1.2, 12)
            : tube([foot, top], postR, vec3(0, 0, 0), frame, { radii: [postR * 0.96, postR * 0.84], smooth: false, radialSegments: 12 }),
        );
      }

      // Outer broad moulded vertical oval frame
      const segs = 48;
      const outerPts: Vec3[] = [];
      const outerNrms: Vec3[] = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const cx = ovalRx * Math.cos(a);
        const cz = ovalCz + ovalRz * Math.sin(a);
        outerPts.push(vec3(cx, rakeY(cz), cz));
        const nx = Math.cos(a) / ovalRx;
        const nz = Math.sin(a) / ovalRz;
        const nl = Math.hypot(nx, nz) || 1;
        outerNrms.push(vec3(nx / nl, 0, nz / nl));
      }
      if (!isVienna) parts.push(mouldedBand(outerPts, outerNrms, bandW, bandD, frame, true));

      if (isVienna) {
        // Vertical oval open-weave cane medallion filling inside the oval band
        const cRx = ovalRx - bandW * 0.42;
        const cRz = ovalRz - bandW * 0.42;
        add("backPanel", {
          shape: "panel",
          face: [{ outline: ovalFace(cRx, cRz, 40) }],
          widthMm: cRx * 2,
          faceHeightMm: cRz * 2,
          thicknessMm: 8,
          bendDeg: 0,
          at: vec3(0, rakeY(ovalCz), ovalCz - cRz),
          material: panelM,
        });
      }

      if (isChanel) {
        // QA cycle 4, KB-5 (spec kiss-shape-B, "025 Chanel, the inner oval"): ONE rod from a ball at the
        // lower left, sagging in to an X at the bottom centre, up the right side (widest at 0.65 of the
        // outer half-width), over the top just under the outer band, down the left side, through the X
        // again and out, sagging, to a ball at the lower right. (u, v) in units of the outer half-width
        // and half-height about its centre.
        const inTopV = (ovalRz - bandW / 2 - 11) / ovalRz; // the loop's top, tangent under the band
        const inCv = 0.26;
        const inRv = inTopV - inCv;
        const ell = (deg: number): [number, number] => [0.65 * Math.cos(rad(deg)), inCv + inRv * Math.sin(rad(deg))];
        // The ellipse from 20° under its right waist over the top to 20° under its left, its points set
        // about as far apart as the rest (close-set points beside a long span bent the curve into a corner).
        const loop: [number, number][] = [-20, 15, 50, 90, 130, 165, 200].map(ell);
        const ctrl: [number, number][] = [[-0.8, -0.36], [-0.4, -0.46], [0, -0.4], ...loop, [0, -0.4], [0.4, -0.46], [0.8, -0.36]];
        const P = ctrl.map(([u, v]) => ({ x: u * ovalRx, z: ovalCz + v * ovalRz }));
        // Centripetal Catmull-Rom through the points, ~6 mm a step, the ends extended straight.
        const path: { x: number; z: number; k: number }[] = [];
        const at = (i: number) => (i < 0 ? { x: 2 * P[0].x - P[1].x, z: 2 * P[0].z - P[1].z } : i >= P.length ? { x: 2 * P[P.length - 1].x - P[P.length - 2].x, z: 2 * P[P.length - 1].z - P[P.length - 2].z } : P[i]);
        for (let i = 0; i < P.length - 1; i++) {
          const p0 = at(i - 1);
          const p1 = at(i);
          const p2 = at(i + 1);
          const p3 = at(i + 2);
          const dt = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.max(1e-3, Math.sqrt(Math.hypot(b.x - a.x, b.z - a.z)));
          const t1 = dt(p0, p1);
          const t2 = t1 + dt(p1, p2);
          const t3 = t2 + dt(p2, p3);
          const n = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.z - p1.z) / 6));
          for (let s = 0; s < n; s++) {
            const t = t1 + ((t2 - t1) * s) / n;
            const L = (a: { x: number; z: number }, b: { x: number; z: number }, ta: number, tb: number) => {
              const f = (t - ta) / (tb - ta);
              return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f };
            };
            const a1 = L(p0, p1, 0, t1);
            const a2 = L(p1, p2, t1, t2);
            const a3 = L(p2, p3, t2, t3);
            const b1 = L(a1, a2, 0, t2);
            const b2 = L(a2, a3, t1, t3);
            const c = L(b1, b2, t1, t2);
            path.push({ x: c.x, z: c.z, k: i + s / n });
          }
        }
        path.push({ x: P[P.length - 1].x, z: P[P.length - 1].z, k: P.length - 1 });
        // The two passes through the X sit 4 mm apart in depth, easing back to the band's plane by the
        // first loop point after the X.
        const cross1 = 2;
        const lastLoop = P.length - 4; // the loop's last point; the X is the next
        const yOffAt = (k: number) => (k <= cross1 ? 4 : k < cross1 + 1 ? 4 * (cross1 + 1 - k) : k >= lastLoop + 1 ? -4 : k > lastLoop ? -4 * (k - lastLoop) : 0);
        const tailPts = path.map((q) => vec3(q.x, rakeY(q.z) + yOffAt(q.k), q.z));
        const tailNrms = path.map((q, i) => {
          const a = path[Math.max(0, i - 1)];
          const b = path[Math.min(path.length - 1, i + 1)];
          const tx = b.x - a.x;
          const tz = b.z - a.z;
          const l = Math.hypot(tx, tz) || 1;
          return vec3(tz / l, 0, -tx / l);
        });
        parts.push(mouldedBand(tailPts, tailNrms, 22, 18, frame, false));
        // Ball terminals (r 17, about 1.1 × the band's width across).
        parts.push(sphere(17, tailPts[0], frame), sphere(17, tailPts[tailPts.length - 1], frame));
      }

      if (isDiamond) {
        // Signature 4-pointed concave diamond/star inside the tall oval: 4 inward-curving arcs
        const inRx = ovalRx - bandW * 0.38;
        const inRz = ovalRz - bandW * 0.38;
        const topP = vec3(0, rakeY(ovalCz + inRz), ovalCz + inRz);
        const botP = vec3(0, rakeY(ovalCz - inRz), ovalCz - inRz);
        const rgtP = vec3(inRx, rakeY(ovalCz), ovalCz);
        const lftP = vec3(-inRx, rakeY(ovalCz), ovalCz);
        const arcs: [Vec3, Vec3, Vec3][] = [
          [topP, vec3(inRx * 0.24, rakeY(ovalCz + inRz * 0.24), ovalCz + inRz * 0.24), rgtP],
          [rgtP, vec3(inRx * 0.24, rakeY(ovalCz - inRz * 0.24), ovalCz - inRz * 0.24), botP],
          [botP, vec3(-inRx * 0.24, rakeY(ovalCz - inRz * 0.24), ovalCz - inRz * 0.24), lftP],
          [lftP, vec3(-inRx * 0.24, rakeY(ovalCz + inRz * 0.24), ovalCz + inRz * 0.24), topP],
        ];
        for (const [p0, pc, p1] of arcs) {
          const pts: Vec3[] = [];
          const nrms: Vec3[] = [];
          const kSteps = 16;
          for (let i = 0; i <= kSteps; i++) {
            const t = i / kSteps;
            const u = 1 - t;
            const x = u * u * p0.x + 2 * u * t * pc.x + t * t * p1.x;
            const z = u * u * p0.z + 2 * u * t * pc.z + t * t * p1.z;
            pts.push(vec3(x, rakeY(z), z));
            const tx = 2 * u * (pc.x - p0.x) + 2 * t * (p1.x - pc.x);
            const tz = 2 * u * (pc.z - p0.z) + 2 * t * (p1.z - pc.z);
            const tl = Math.hypot(tx, tz) || 1;
            nrms.push(vec3(-tz / tl, 0, tx / tl));
          }
          parts.push(mouldedBand(pts, nrms, 18, 18, frame, false));
        }
      }

      if (L.cushion) {
        const seatFront = d * 0.48;
        const seatMid = (seatFront + base.rearSeatY - 4) / 2;
        const { cushionParts, pipingParts } = domedRectCushion(w * 0.94, seatFront - base.rearSeatY + 2, 30, seatMid, seatZ, L.cushion.material, 0.12, L.cushion.material);
        add("cushion", ...cushionParts, ...pipingParts);
      }
      break;
    }

    // ── 10: Napoleon III (Scalloped Crest Rail + 5 Baluster Spindles + Turned Legs/Stretchers) ──
    case "napoleon": {
      // QA cycle 4, KB-3 (spec kiss-shape-B 013): a flat bevelled crest with three humps and five arches
      // over four balusters, the posts ending inside it, the stretchers high, a flat arched lower rail,
      // plain rear legs kicked back, ONE bevelled cushion, bolder turnings.
      const seatThick = 24;
      const seatBottom = seatZ - seatThick;
      const fx = w * 0.43;
      const fy = d * 0.42;
      const rx = w * 0.39;
      const ry = -d * 0.4;
      const backRake = 34;
      const backYAt = (z: number) => lerp(ry, ry - backRake, Math.max(0, (z - seatZ) / Math.max(1, h - seatZ)));

      // Turned front legs (`lathe`): the collars high, a long plain taper below (N10).
      const legProfile = [
        { r: 10, z: 0 },
        { r: 13, z: seatBottom * 0.5 },
        { r: 16, z: seatBottom * 0.545 },
        { r: 12.5, z: seatBottom * 0.58 },
        { r: 16, z: seatBottom * 0.615 },
        { r: 13.5, z: seatBottom * 0.65 },
        { r: 15, z: seatBottom * 0.69 },
        { r: 15, z: seatBottom * 0.79 },
        { r: 13, z: seatBottom * 0.82 },
        { r: 17.5, z: seatBottom * 0.86 },
        { r: 14, z: seatBottom * 0.89 },
        { r: 18, z: seatBottom * 0.925 },
        { r: 14, z: seatBottom * 0.955 },
        { r: 17, z: seatBottom + 6 },
      ];
      // The stretchers' height (N5): 0.74 of the seat's underside.
      const zS = seatBottom * 0.74;
      const rearAtS: Vec3[] = [];
      for (const sx of [-1, 1]) {
        add("legs", lathe(legProfile, vec3(sx * fx, fy, 0), legsM));
        // Plain rear leg, kicked back (N8), and a ring-turned back post ending INSIDE the crest (N4), 16 mm
        // up into its lower edge (K-A6 item 5: at h − 40 the post, thicker than the crest, showed in front
        // of its face to the top and read as a tip standing above the crest's end).
        const rBot = vec3(sx * (rx + 12), ry - 65, 0);
        const rSeat = vec3(sx * rx, ry, seatBottom + 6);
        add("legs", bambooRod(rBot, rSeat, 11.5, 16, [], legsM, 1.24, 12));
        const pTop = vec3(sx * rx, backYAt(h - 70), h - 70);
        parts.push(bambooRod(vec3(sx * rx, ry, seatBottom), pTop, 15.5, 13.5, [0.3, 0.36, 0.42, 0.48], frame, 1.32, 12));

        // Turned side stretcher, level, meeting the rear leg at its own height.
        const pR = lerp3(rBot, rSeat, zS / rSeat.z);
        rearAtS.push(pR);
        parts.push(bambooRod(vec3(sx * fx, fy, zS), vec3(pR.x, pR.y, zS), 8.5, 8.5, [0.3, 0.5, 0.7], frame, 1.32, 10));
      }
      // Turned front & rear stretchers at the same height (N6: the box of four stays).
      parts.push(bambooRod(vec3(-fx, fy, zS), vec3(fx, fy, zS), 9, 9, [0.22, 0.5, 0.78], frame, 1.35, 10));
      parts.push(bambooRod(vec3(rearAtS[0].x, rearAtS[0].y, zS), vec3(rearAtS[1].x, rearAtS[1].y, zS), 8.5, 8.5, [0.25, 0.5, 0.75], frame, 1.3, 10));

      // Slim moulded seat frame + ONE bevelled padded cushion (N9; the shared stepped cushion is not used).
      const seatFront = d * 0.48;
      const seatMid = (seatFront + ry - 8) / 2;
      const { rimParts } = rimmedWoodSeat(w * 0.96, seatFront - ry + 8, seatThick, seatMid, seatBottom, panM, panM, 0.12, 0, false);
      add("seat", ...rimParts);
      if (L.cushion) {
        const cHw = (w * 0.92) / 2;
        const cHd = (seatFront - ry - 2) / 2;
        const cR = Math.min(34, cHw * 0.18, cHd * 0.18);
        add("cushion", { shape: "extrude", outline: { outline: roundedRect(cHw, cHd, cR, seatMid + 2, 0.12) }, h: 26, at: vec3(0, 0, seatZ - 4), bevelMm: 10, material: L.cushion.material });
      }

      // The lower back rail (N7): a flat bevelled board between the posts' faces, 34 mm, its top edge in
      // five shallow arches whose cusps rise under each baluster.
      const railW = 290;
      const railH = 34;
      const railBotZ = seatZ + 20;
      const railTop: Point[] = [];
      for (let i = 0; i <= 60; i++) {
        const x = lerp(railW / 2, -railW / 2, i / 60);
        railTop.push({ x, y: railH / 2 - (railH - 6 * Math.abs(Math.cos((Math.PI * x) / 58))) });
      }
      parts.push({
        shape: "panel",
        face: [{ outline: [{ x: -railW / 2, y: railH / 2 }, { x: railW / 2, y: railH / 2 }, ...railTop] }],
        widthMm: railW,
        faceHeightMm: railH,
        thicknessMm: 18,
        bendDeg: 0,
        bevel: { mm: 4, segments: 2 },
        at: vec3(0, backYAt(railBotZ + railH / 2), railBotZ),
        material: frame,
      });

      // Four baluster-turned spindles (`lathe`, N3) at ±29 and ±87, from the rail's top to 6 mm into the
      // crest above its cusp line.
      const spinBotZ = railBotZ + railH;
      const crestBotZ = h - 86;
      const spinH = crestBotZ + 6 - spinBotZ;
      const balusterProfile = [
        { r: 6, z: 0 },
        { r: 8.5, z: spinH * 0.08 },
        { r: 5, z: spinH * 0.16 },
        { r: 10, z: spinH * 0.32 },
        { r: 6.5, z: spinH * 0.44 },
        { r: 9, z: spinH * 0.5 },
        { r: 6.5, z: spinH * 0.56 },
        { r: 9, z: spinH * 0.62 },
        { r: 5, z: spinH * 0.8 },
        { r: 7.5, z: spinH * 0.9 },
        { r: 5.5, z: spinH },
      ];
      const yMid = backYAt((spinBotZ + crestBotZ) / 2);
      for (const x of [-87, -29, 29, 87]) parts.push({ shape: "lathe", profile: balusterProfile, at: vec3(x, yMid, spinBotZ), segments: 16, material: frame });

      // The crest (N1 + N2): ONE flat bevelled panel. Top: two end ears and three humps, the centre
      // highest; bottom: five arches, one per gap, their cusps down onto the posts and balusters.
      // Outline in (x, z up from the cusp line), right half; the face frame is y = 41 − z.
      const crestTopR: [number, number][] = [[0, 82], [20, 79], [40, 71], [58, 66], [78, 70], [100, 76], [122, 71], [140, 65], [158, 70], [166, 76], [172, 74], [174, 66]];
      const crestBotR: [number, number][] = [[174, 12], [160, 4], [148, 0], [142, 0], [136, 9], [128, 15], [116, 18], [104, 15], [96, 9], [90, 0], [84, 0], [78, 9], [70, 15], [58, 18], [46, 15], [38, 9], [32, 0], [26, 0], [20, 9], [12, 15], [0, 18]];
      const half = [...crestTopR, ...crestBotR];
      // Right half from the top centre round to the bottom centre, then the left half mirrored back up.
      const crestFace: Point[] = [
        ...half.map(([x, z]) => ({ x, y: 41 - z })),
        ...half
          .slice(1, -1)
          .reverse()
          .map(([x, z]) => ({ x: -x, y: 41 - z })),
      ];
      parts.push({
        shape: "panel",
        face: [{ outline: crestFace }],
        widthMm: 344,
        faceHeightMm: 82,
        thicknessMm: 22,
        bendDeg: 0,
        bevel: { mm: 8, segments: 3 },
        at: vec3(0, backYAt(h - 50), crestBotZ),
        material: frame,
      });
      break;
    }

    // ── 11: Art Deco Brushed Wood (Flat Fretwork Back + Rimmed Saddle Seat + H-Stretcher) ─────
    case "art-deco": {
      // QA cycle 4, K-A1 (spec kiss-shape-A 002): a thick moulded saddle seat, the stretchers high, the
      // rear legs kicked back, and the back ONE flat fretwork board with nine openings between two
      // round rails — never two crossing wire ovals.
      const seatThick = 40;
      const seatBottom = seatZ - seatThick;
      const fx = w * 0.4;
      const fy = d * 0.38;
      const rx = w * 0.38;
      const ry = -d * 0.38;
      const backRake = 34;
      const backYAt = (z: number) => lerp(ry, ry - backRake, Math.max(0, (z - seatZ) / Math.max(1, h - seatZ)));
      /** A leg's control polyline read at height z (its points bottom to top or top to bottom). */
      const legAtZ = (pts: Vec3[], z: number): Vec3 => {
        const up = pts[0].z <= pts[pts.length - 1].z ? pts : [...pts].reverse();
        for (let i = 1; i < up.length; i++) {
          if (z <= up[i].z || i === up.length - 1) {
            const t = (z - up[i - 1].z) / Math.max(1e-6, up[i].z - up[i - 1].z);
            return lerp3(up[i - 1], up[i], Math.max(0, Math.min(1, t)));
          }
        }
        return up[up.length - 1];
      };

      // Sturdy legs, nearly even in girth; the front legs splay, the rear legs kick back in a low sabre.
      const zS = seatBottom * 0.7;
      const front: Vec3[] = [];
      const rear: Vec3[] = [];
      for (const sx of [-1, 1]) {
        const fPts = [vec3(sx * fx, fy, seatBottom + 8), vec3(sx * (fx + 8), fy + 8, seatBottom * 0.5), vec3(sx * (fx + 16), fy + 16, 0)];
        add("legs", tube(fPts, 17, vec3(0, 0, 0), legsM, { radii: [18, 17, 16], radialSegments: 14 }));

        const rPts = [
          vec3(sx * (rx + 15), ry - 55, 0),
          vec3(sx * (rx + 5), ry - 18, seatBottom * 0.5),
          vec3(sx * rx, ry, seatBottom + 8),
        ];
        add("legs", tube(rPts, 17, vec3(0, 0, 0), legsM, { radii: [16, 17, 17.5], radialSegments: 14 }));
        front.push(legAtZ(fPts, zS));
        rear.push(legAtZ(rPts, zS));

        // Thick back posts rising flush with top rail, rounded ends
        const postPts = [vec3(sx * rx, ry, seatBottom), vec3(sx * rx, backYAt(h - 14), h - 14)];
        parts.push(tube(postPts, 16, vec3(0, 0, 0), frame, { radii: [17, 15], smooth: false, radialSegments: 14 }));
        parts.push(sphere(15, vec3(sx * rx, backYAt(h - 14), h - 14), frame));
      }

      // Stretchers at 70 % of the seat's underside: a front one and the two sides; none at the back.
      const stretcher = (a: Vec3, b: Vec3) => tube([a, b], 12, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 10 });
      parts.push(stretcher(front[0], front[1]), stretcher(front[0], rear[0]), stretcher(front[1], rear[1]));

      // Thick saddle seat: ONE rim ring with a rounded moulded edge (outer arrises and the inner lip),
      // round a centre recessed 8 mm.
      const seatFront = d * 0.48;
      const seatBack = ry - 8;
      const seatMid = (seatFront + seatBack) / 2;
      const shw = (w * 0.96) / 2;
      const shd = (seatFront - seatBack) / 2;
      const seatTaper = 0.1;
      const seatR = Math.min(46, shw * 0.24, shd * 0.24);
      /** The seat's outline inset `by` mm all round (the back too, though it is tapered). */
      const insetSeat = (by: number, r: number) => roundedRect(shw - by, shd - by, r, seatMid, 1 - (shw * (1 - seatTaper) - by) / (shw - by));
      const outer = roundedRect(shw, shd, seatR, seatMid, seatTaper);
      add(
        "seat",
        { shape: "extrude", outline: { outline: outer }, holes: [{ outline: insetSeat(26, Math.max(12, seatR - 16)) }], h: seatThick, at: vec3(0, 0, seatBottom), bevel: { mm: 10, segments: 4 }, material: frame },
        extrude(insetSeat(24, Math.max(12, seatR - 15)), seatThick - 8, vec3(0, 0, seatBottom), body),
      );

      // Two straight round rails, the fretwork board between them.
      const railR = 15;
      const topRailZ = h - 19;
      const lowRailZ = seatZ + 59;
      for (const z of [topRailZ, lowRailZ]) parts.push(tube([vec3(-rx, backYAt(z), z), vec3(rx, backYAt(z), z)], railR, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 14 }));
      const boardZ0 = lowRailZ + railR;
      const boardH = topRailZ - railR - boardZ0;
      const boardW = 2 * (rx - 13);
      parts.push(artDecoFretwork(boardW, boardH, 18, vec3(0, backYAt(boardZ0 + boardH / 2), boardZ0), frame));
      break;
    }

    // ── 12: Australian Bentwood (Thonet No. 18 — Nested Tall Inverted-U Hoops + Rimmed Round Seat)
    case "australian": {
      const seatR = Math.min(w, d) * 0.45;
      const seatThick = 34;
      const seatY = d * 0.04;
      const seatBottom = seatZ - seatThick;

      // Thick round rimmed wooden seat (raised rounded rim + slightly recessed center panel!)
      const rimProf = [
        { r: 0, z: 0 },
        { r: seatR - 8, z: 0 },
        { r: seatR, z: 8 },
        { r: seatR, z: seatThick - 6 },
        { r: seatR - 6, z: seatThick },
        { r: seatR - 36, z: seatThick },
        { r: seatR - 42, z: seatThick - 5 },
        { r: 0, z: seatThick - 5 },
      ];
      add("seat", { shape: "lathe", profile: rimProf, at: vec3(0, seatY, seatBottom), segments: 44, material: body });

      // Front splayed tapered legs + curved bentwood under-seat arches (NO low leg ring!)
      const fx = seatR * 0.66;
      const fy = seatY + seatR * 0.56;
      const rx = seatR * 0.64;
      const ry = seatY - seatR * 0.64;
      const seatUnder = seatBottom + 6;
      for (const sx of [-1, 1]) {
        const fPts = [
          vec3(sx * fx, fy, seatUnder),
          vec3(sx * (fx + 8), fy + 8, seatUnder * 0.62),
          vec3(sx * (fx + 16), fy + 16, seatUnder * 0.28),
          vec3(sx * (fx + 22), fy + 22, 0),
        ];
        add("legs", tube(fPts, 14.5, vec3(0, 0, 0), legsM, { radii: [15.5, 14, 12.5, 11], radialSegments: 12, tubularSegments: 16 }));

        // Side bentwood arch brace under seat
        const sideArch = [
          vec3(sx * (fx + 6), fy + 6, seatUnder - 96),
          vec3(sx * (fx + 2), lerp(fy, ry, 0.25), seatUnder - 18),
          vec3(sx * lerp(fx, rx, 0.5), (fy + ry) / 2, seatUnder - 4),
          vec3(sx * (rx + 2), lerp(fy, ry, 0.75), seatUnder - 18),
          vec3(sx * (rx + 6), ry - 14, seatUnder - 96),
        ];
        parts.push(tube(sideArch, 10, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 18 }));
      }
      // Front bentwood arch brace under seat
      parts.push(
        tube(
          [
            vec3(-(fx + 6), fy + 6, seatUnder - 96),
            vec3(-fx * 0.58, fy + 10, seatUnder - 18),
            vec3(0, fy + 12, seatUnder - 4),
            vec3(fx * 0.58, fy + 10, seatUnder - 18),
            vec3(fx + 6, fy + 6, seatUnder - 96),
          ],
          10,
          vec3(0, 0, 0),
          frame,
          { radialSegments: 10, tubularSegments: 18 },
        ),
      );

      // ONE continuous outer bentwood hoop: rear-left foot (z=0) → curves up through seat rim →
      // tall narrow inverted-U arch over top (z=h) → down through rear-right seat rim → rear-right foot!
      const hoopTopZ = h - 14;
      const hoopHalfW = seatR * 0.78;
      const backY = seatY - seatR + 10;
      const rakeAt = (z: number) => backY - Math.max(0, (z - seatZ) / Math.max(1, hoopTopZ - seatZ)) * 34;

      const outerPts: Vec3[] = [
        vec3(-(rx + 18), ry - 48, 0),
        vec3(-(rx + 10), ry - 26, seatBottom * 0.42),
        vec3(-rx, ry, seatBottom + 6),
        vec3(-rx * 0.94, backY, seatZ + 30),
        vec3(-hoopHalfW * 0.88, rakeAt(seatZ + (hoopTopZ - seatZ) * 0.45), seatZ + (hoopTopZ - seatZ) * 0.45),
        vec3(-hoopHalfW * 0.94, rakeAt(hoopTopZ - 95), hoopTopZ - 95),
        vec3(-hoopHalfW * 0.62, rakeAt(hoopTopZ - 26), hoopTopZ - 26),
        vec3(0, rakeAt(hoopTopZ), hoopTopZ),
        vec3(hoopHalfW * 0.62, rakeAt(hoopTopZ - 26), hoopTopZ - 26),
        vec3(hoopHalfW * 0.94, rakeAt(hoopTopZ - 95), hoopTopZ - 95),
        vec3(hoopHalfW * 0.88, rakeAt(seatZ + (hoopTopZ - seatZ) * 0.45), seatZ + (hoopTopZ - seatZ) * 0.45),
        vec3(rx * 0.94, backY, seatZ + 30),
        vec3(rx, ry, seatBottom + 6),
        vec3(rx + 10, ry - 26, seatBottom * 0.42),
        vec3(rx + 18, ry - 48, 0),
      ];
      const outerRadii = [11, 13, 15, 14, 13.5, 13.5, 13.5, 13.5, 13.5, 13.5, 13.5, 14, 15, 13, 11];
      parts.push(tube(outerPts, 13.5, vec3(0, 0, 0), frame, { radii: outerRadii, radialSegments: 12, tubularSegments: 64 }));

      // Inner nested tall inverted-U hairpin bentwood loop springing from seat's rear rim!
      const inTopZ = hoopTopZ - 32;
      const inBotX = rx * 0.44;
      const inMidX = hoopHalfW * 0.62;
      const innerPts: Vec3[] = [
        vec3(-inBotX, backY + 8, seatBottom + 12),
        vec3(-inBotX * 1.04, backY + 4, seatZ + 60),
        vec3(-inMidX * 0.9, rakeAt(seatZ + (inTopZ - seatZ) * 0.52), seatZ + (inTopZ - seatZ) * 0.52),
        vec3(-inMidX, rakeAt(inTopZ - 85), inTopZ - 85),
        vec3(-inMidX * 0.62, rakeAt(inTopZ - 22), inTopZ - 22),
        vec3(0, rakeAt(inTopZ), inTopZ),
        vec3(inMidX * 0.62, rakeAt(inTopZ - 22), inTopZ - 22),
        vec3(inMidX, rakeAt(inTopZ - 85), inTopZ - 85),
        vec3(inMidX * 0.9, rakeAt(seatZ + (inTopZ - seatZ) * 0.52), seatZ + (inTopZ - seatZ) * 0.52),
        vec3(inBotX * 1.04, backY + 4, seatZ + 60),
        vec3(inBotX, backY + 8, seatBottom + 12),
      ];
      parts.push(tube(innerPts, 11.5, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 48 }));
      break;
    }

    // ── 13: Bistro Paris (Walnut Outer Hoop + Tall Oval Chevron Back + Rattan Wraps + Brass Caps)
    case "bistro-paris": {
      // QA cycle 4, K-A2 (spec kiss-shape-A 003): ONE thick rolled woven seat, a wide outer hoop, an
      // inner inverted-U hoop from the seat to the seat, a fuller shield panel, the wraps where the photo
      // has them, heavier legs and taller ferrules. The back's figures are the photo's in mm at the
      // stored 450 × 880 (seat 440); X and Z carry them to another size.
      const brassCap = metalMaterial("#8f7444");
      const wrapBlack = matte("#1a1918");
      const seatThick = 60;
      const seatBottom = seatZ - seatThick;
      const X = (x: number) => (x * w) / 450;
      const Z = (z: number) => seatZ + ((z - 440) * (h - seatZ)) / 440;

      // Rounded-trapezoid / D-shaped woven seat: one block, its top edge rolled (A).
      const seatFront = d * 0.46;
      const seatBack = -d * 0.38;
      const seatMid = (seatFront + seatBack) / 2;
      const seatD = seatFront - seatBack;
      const hw = w * 0.47;
      add("seat", { shape: "extrude", outline: { outline: roundedRect(hw, seatD / 2, 44, seatMid, 0.14) }, h: seatThick, at: vec3(0, 0, seatBottom), bevel: { mm: 18, segments: 5 }, material: bistroWoven(body, Math.max(hw, seatFront, -seatBack)) });

      // Tapered walnut legs with antique brass ferrule foot caps + curved under-seat arch braces (F)
      const under = bentwoodUnderSeat(w, d, seatZ, frame, legsM, {
        frontX: w * 0.38,
        frontY: seatFront - 48,
        rearX: w * 0.32,
        rearY: seatBack + 26,
        legRTop: 20.5,
        legRBot: 15.5,
        ferruleMat: brassCap,
        ferruleH: 45,
        seatThick,
      });
      add("legs", ...under.legParts);
      parts.push(...under.braceParts);

      const backY = seatBack + 14;
      const rakeY = (z: number) => backY - Math.max(0, (z - seatZ) / Math.max(1, h - seatZ)) * 18;
      // A left half (x ≤ 0, rising to the top centre) mirrored into a whole line.
      const mirrored = (left: Vec3[]): Vec3[] => [...left, ...left.slice(0, -1).reverse().map((p) => vec3(-p.x, p.y, p.z))];
      const onRake = (pts: [number, number][]) => pts.map(([x, z]) => vec3(X(x), rakeY(Z(z)), Z(z)));

      // C: the inner frame, an inverted-U bentwood hoop from inside the seat up and back down into it.
      const innerHoop = mirrored([
        vec3(X(-95), backY + 6, seatBottom + 10),
        ...onRake([[-95, 440], [-99, 467], [-104, 499], [-117, 562], [-128, 618], [-134, 656], [-136, 700], [-133, 730], [-124, 760], [-111, 782], [-92, 806], [-62, 828], [0, 838]]),
      ]);
      parts.push(tube(innerHoop, 11, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 72 }));

      // D: the woven panel, a rounded shield (superellipse n 2.6), fuller at the bottom than an ellipse.
      const pA = X(122);
      const pB = (Z(821) - Z(469)) / 2;
      const pC = Z(645);
      const shield: Point[] = [];
      for (let i = 0; i < 48; i++) {
        const t = (i / 48) * Math.PI * 2;
        const c = Math.cos(t);
        const s = Math.sin(t);
        shield.push({ x: pA * Math.sign(c) * Math.pow(Math.abs(c), 2 / 2.6), y: -pB * Math.sign(s) * Math.pow(Math.abs(s), 2 / 2.6) });
      }
      add("backPanel", {
        shape: "panel",
        face: [{ outline: shield }],
        widthMm: pA * 2,
        faceHeightMm: pB * 2,
        thicknessMm: 14,
        bendDeg: 0,
        at: vec3(0, rakeY(pC), pC - pB),
        material: bistroWoven(panelM, Math.max(pA, pB)),
      });

      // B: the outer bentwood hoop springing from the rear legs, widest at the shoulder, round the top.
      const outerLeft: [number, number][] = [[-129, 467], [-142, 499], [-166, 562], [-185, 618], [-195, 656], [-193, 700], [-185, 740], [-170, 770], [-150, 795], [-120, 822], [-70, 850], [0, 862]];
      const outerHoop = mirrored([
        vec3(-under.rx, under.ry, seatBottom + 6),
        vec3(X(-129), backY, Z(467)),
        ...onRake(outerLeft.slice(1)),
      ]);
      parts.push(tube(outerHoop, 13.5, vec3(0, 0, 0), frame, { radialSegments: 12, tubularSegments: 72 }));

      // E: black rattan wraps — on each side of the outer hoop from z 520 to 620, and one at the top
      // binding both hoops.
      const outerXAt = (z: number) => {
        for (let i = 1; i < outerLeft.length; i++) {
          const [x0, z0] = outerLeft[i - 1];
          const [x1, z1] = outerLeft[i];
          if (z <= z1) return lerp(x0, x1, (z - z0) / (z1 - z0));
        }
        return outerLeft[outerLeft.length - 1][0];
      };
      for (const sx of [-1, 1]) {
        const wrap = onRake([520, 570, 620].map((z) => [outerXAt(z), z] as [number, number])).map((p) => vec3(sx * -p.x, p.y, p.z));
        parts.push(tube(wrap, 17.5, vec3(0, 0, 0), wrapBlack, { radialSegments: 10 }));
      }
      parts.push(tube([vec3(X(-24), rakeY(Z(850)), Z(850)), vec3(X(24), rakeY(Z(850)), Z(850))], 26, vec3(0, 0, 0), wrapBlack, { smooth: false, radialSegments: 12 }));
      break;
    }

    // ── 14: Nairobi (Honey-Oak Bentwood Tall Oval Cane Medallion + Rounded-Square Rattan Seat) ─
    case "nairobi": {
      // QA cycle 4, KB-4 (spec kiss-shape-B, "018 Nairobi, the medallion mount"): the rear legs come in
      // under the seat's narrowed back and run on up as two broad posts, upright from the front and
      // raked with the back, into a wider oval's band — no necks.
      const seatThick = 34;
      const seatBottom = seatZ - seatThick;
      const seatFront = d * 0.45;
      const seatBack = -d * 0.37;
      const seatMid = (seatFront + seatBack) / 2;

      // Rounded-trapezoid honey-oak rimmed seat with a recessed woven rattan insert, only moderately
      // narrower at the back: about the oval's width there, ~0.85 of the front (R21, K-A6 item 1).
      const { rimParts, insetParts } = rimmedWoodSeat(w * 0.94, seatFront - seatBack, seatThick, seatMid, seatBottom, frame, body, 0.15, 32, true);
      add("seat", ...rimParts, ...insetParts);

      // Kiss RV1 (Ravid, 2026-12-27: "the connection between the back and the sit is not exact — should
      // look continuous"). In the photo each rear leg and its back post are ONE bentwood member. It rises
      // at the seat's back corner, half outside the seat (the seat is notched round it), runs on upright
      // with the back's rake, and becomes the oval's side. The oval's lower arc forks off its inner face.
      // So the rear leg (the bentwood leg's own line) and the post are one sheet: round from the foot,
      // turning into the band's section where it meets the band on the band's tangent. The rear legs are
      // the frame's (REAR_LEGS_IN_FRAME).
      const seatHw = (w * 0.94) / 2;
      const seatHd = (seatFront - seatBack) / 2;
      const cornerR = Math.min(46, seatHw * 0.24, seatHd * 0.24);
      const cornerCx = seatHw * 0.85 - cornerR;
      const cornerCy = seatBack + cornerR;
      const postX = w * 0.344;
      // The post's centre on the seat's outline at its back corner.
      const postY = postX > cornerCx ? cornerCy - Math.sqrt(Math.max(0, cornerR * cornerR - (postX - cornerCx) ** 2)) : seatBack;

      const under = bentwoodUnderSeat(w, d, seatZ, frame, legsM, {
        frontX: w * 0.38,
        frontY: seatFront - 46,
        rearX: postX,
        rearY: postY,
        legRTop: 16.5,
        legRBot: 11.5,
        seatThick,
        rearLegs: false,
      });
      add("legs", ...under.legParts);
      parts.push(...under.braceParts);

      // The oval as KB-4 sized it; its plane at the seat passes through the posts, raked 18 mm back by the top.
      const ovalTopZ = h - 14;
      const ovalBotZ = seatZ + 66;
      const ovalCz = (ovalTopZ + ovalBotZ) / 2;
      const ovalRz = (ovalTopZ - ovalBotZ) / 2;
      const ovalRx = ovalRz * 0.85;
      const backY = postY;
      const rakeY = (z: number) => backY - Math.max(0, (z - seatZ) / Math.max(1, h - seatZ)) * 18;
      const oval: OvalSpec = { rx: ovalRx, rz: ovalRz, cz: ovalCz, yAt: rakeY, dyDz: -18 / Math.max(1, h - seatZ) };

      // The member, +x side: the bentwood leg's line from the foot up to its top inside the seat's corner,
      // then the post on to the oval, leaving the leg along its own tangent.
      const legPts = under.rearPts;
      const legR = under.rearRadii;
      const seam = legPts[0];
      const upAtSeam = v3unit(v3sub(legPts[0], legPts[1]));
      const aJ = postJunction(oval, seam, upAtSeam);
      const joint = ovalPoint(oval, aJ);
      const band = chamfer12(16, 12);
      const member: RingStation[] = [];
      const legSteps = 16;
      for (let i = legSteps; i >= 1; i--) {
        const u = i / legSteps;
        const p = catmullAt(legPts, u);
        const q = catmullAt(legPts, Math.max(0, u - 1e-3));
        const f = u * (legPts.length - 1);
        const i0 = Math.min(legR.length - 2, Math.floor(f));
        member.push({ p, t: v3unit(v3sub(q, p)), sec: round12(lerp(legR[i0], legR[i0 + 1], f - i0)) });
      }
      const post = hermitePath(seam, upAtSeam, joint, ovalTangent(oval, aJ), 16);
      post.forEach(({ p, t }, i) => {
        // Round (the leg's top) at the seam, the band's section at the joint, eased so the post's skin runs
        // on from the band's with no crease (the band's lower arc slims, so it leaves the post from inside).
        const g = 1 - i / (post.length - 1);
        member.push({ p, t, sec: mixSection(band, round12(legR[0]), smoothstep01(g)) });
      });
      parts.push(...memberPair(member, frame));
      parts.push(forkedOvalBand(oval, aJ, 16, 12, frame));
      add("backPanel", {
        shape: "panel",
        face: [{ outline: ovalFace(ovalRx - 13, ovalRz - 13, 38) }],
        widthMm: (ovalRx - 13) * 2,
        faceHeightMm: (ovalRz - 13) * 2,
        thicknessMm: 8,
        bendDeg: 0,
        at: vec3(0, rakeY(ovalCz), ovalCz - (ovalRz - 13)),
        material: panelM,
      });
      break;
    }

    // ── 15: Safari (Bentwood Wide Curved Cord-Woven Back + Scroll-Ended Top Rail) ─────────────
    case "safari": {
      const seatThick = 34;
      const seatBottom = seatZ - seatThick;
      const seatFront = d * 0.45;
      const seatBack = -d * 0.37;
      const seatMid = (seatFront + seatBack) / 2;

      const { rimParts, insetParts } = rimmedWoodSeat(w * 0.94, seatFront - seatBack, seatThick, seatMid, seatBottom, frame, body, 0.1, 32, true);
      add("seat", ...rimParts, ...insetParts);

      const under = bentwoodUnderSeat(w, d, seatZ, frame, legsM, {
        frontX: w * 0.38,
        frontY: seatFront - 46,
        rearX: w * 0.34,
        rearY: seatBack + 24,
        legRTop: 16.5,
        legRBot: 11.5,
        seatThick,
      });
      add("legs", ...under.legParts);
      parts.push(...under.braceParts);

      const topZ = h - 24;
      const weaveBotZ = seatZ + (topZ - seatZ) * 0.4;
      const backY = seatBack + 14;
      const rakeY = (z: number) => backY - Math.max(0, (z - seatZ) / Math.max(1, h - seatZ)) * 38;

      // Continuous rear posts flaring slightly wider toward the curved top crest rail
      const topPostX = w * 0.43;
      const botPostX = under.rx;
      const postXAt = (z: number) => lerp(botPostX, topPostX, Math.max(0, (z - seatZ) / Math.max(1, topZ - seatZ)));
      for (const sx of [-1, 1]) {
        parts.push(
          tube(
            [
              vec3(sx * under.rx, under.ry, seatBottom + 6),
              vec3(sx * postXAt(seatZ + 90), rakeY(seatZ + 90), seatZ + 90),
              vec3(sx * postXAt(weaveBotZ), rakeY(weaveBotZ), weaveBotZ),
              vec3(sx * topPostX, rakeY(topZ) + 18, topZ),
            ],
            15,
            vec3(0, 0, 0),
            frame,
            { radii: [16.5, 15, 14.5, 13.5], radialSegments: 12 },
          ),
        );
      }

      // Concave curved wooden top crest rail with rolled/scrolled protruding end ears!
      const crestW = topPostX * 2 + 56;
      const crestPts: Vec3[] = [];
      const crestNrms: Vec3[] = [];
      for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        const x = lerp(-crestW / 2, crestW / 2, u);
        const curveFwd = 28 * Math.pow((u - 0.5) * 2, 2);
        crestPts.push(vec3(x, rakeY(topZ) + curveFwd, topZ));
        crestNrms.push(vec3(0, 0, 1));
      }
      parts.push(mouldedBand(crestPts, crestNrms, 30, 22, frame, false));
      // Rolled scroll end knobs protruding past both posts
      for (const sx of [-1, 1]) {
        parts.push(
          { shape: "cylinder", rTop: 16, rBottom: 16, h: 28, at: vec3(sx * (crestW / 2 + 4), rakeY(topZ) + 28, topZ - 14), rotDeg: 0, segments: 16, material: frame },
        );
      }

      // Open woven thick twisted paper-cord basket-lattice panel (3D cords + wrapped post coils!)
      const cordM = panelM;
      // Horizontal cord strands curving gently with the back
      const nRows = 12;
      for (let r = 0; r <= nRows; r++) {
        const z = lerp(weaveBotZ, topZ - 18, r / nRows);
        const px = postXAt(z);
        const rowPts: Vec3[] = [];
        for (let k = 0; k <= 10; k++) {
          const u = k / 10;
          const x = lerp(-px, px, u);
          const fwd = 20 * Math.pow((u - 0.5) * 2, 2);
          rowPts.push(vec3(x, rakeY(z) + fwd, z));
        }
        add("backPanel", tube(rowPts, 5.2, vec3(0, 0, 0), cordM, { radialSegments: 6, tubularSegments: 14 }));
      }
      // Vertical cord warp strands across the basket lattice
      const nCols = 11;
      for (let c = 0; c <= nCols; c++) {
        const u = (c + 0.5) / (nCols + 1);
        const colPts: Vec3[] = [];
        for (let k = 0; k <= 6; k++) {
          const z = lerp(weaveBotZ, topZ - 16, k / 6);
          const px = postXAt(z);
          const x = lerp(-px * 0.92, px * 0.92, u);
          const fwd = 20 * Math.pow((u - 0.5) * 2, 2);
          colPts.push(vec3(x, rakeY(z) + fwd + (c % 2 === 0 ? 2 : -2), z));
        }
        add("backPanel", tube(colPts, 4.6, vec3(0, 0, 0), cordM, { radialSegments: 6, tubularSegments: 10 }));
      }
      // Thick cord wraps coiled tightly around both side posts over the woven zone
      for (const sx of [-1, 1]) {
        const wrapPts = [
          vec3(sx * postXAt(weaveBotZ), rakeY(weaveBotZ) + 18, weaveBotZ - 4),
          vec3(sx * postXAt((weaveBotZ + topZ) / 2), rakeY((weaveBotZ + topZ) / 2) + 19, (weaveBotZ + topZ) / 2),
          vec3(sx * topPostX, rakeY(topZ - 18) + 20, topZ - 18),
        ];
        add("backPanel", tube(wrapPts, 17.5, vec3(0, 0, 0), cordM, { radialSegments: 10 }));
      }
      break;
    }

    // ── 16: Cross-Light (Light-Oak Bentwood Cross-Back — Smooth Curved X Slats + Bolts) ───────
    case "cross-light": {
      const seatThick = 34;
      const seatBottom = seatZ - seatThick;
      const seatFront = d * 0.45;
      const seatBack = -d * 0.37;
      const seatMid = (seatFront + seatBack) / 2;

      const { rimParts, insetParts } = rimmedWoodSeat(w * 0.94, seatFront - seatBack, seatThick, seatMid, seatBottom, panM, body, 0.1, 32, true);
      add("seat", ...rimParts, ...insetParts);

      const under = bentwoodUnderSeat(w, d, seatZ, frame, legsM, {
        frontX: w * 0.38,
        frontY: seatFront - 46,
        rearX: w * 0.34,
        rearY: seatBack + 24,
        legRTop: 16,
        legRBot: 11.5,
        seatThick,
      });
      add("legs", ...under.legParts);
      parts.push(...under.braceParts);

      const topZ = h - 22;
      const backY = seatBack + 14;
      const rakeY = (z: number) => backY - Math.max(0, (z - seatZ) / Math.max(1, h - seatZ)) * 42;
      const topPostX = w * 0.44;
      const postXAt = (z: number) => lerp(under.rx, topPostX, Math.max(0, (z - seatZ) / Math.max(1, topZ - seatZ)));

      // Smooth continuous curved rear posts flaring slightly outward toward crest rail
      for (const sx of [-1, 1]) {
        parts.push(
          tube(
            [
              vec3(sx * under.rx, under.ry, seatBottom + 6),
              vec3(sx * postXAt(seatZ + 120), rakeY(seatZ + 120) + 6, seatZ + 120),
              vec3(sx * postXAt(seatZ + 280), rakeY(seatZ + 280) + 14, seatZ + 280),
              vec3(sx * topPostX, rakeY(topZ) + 26, topZ),
            ],
            15,
            vec3(0, 0, 0),
            frame,
            { radii: [16, 15, 14, 13], radialSegments: 12 },
          ),
        );
      }

      // Wide concave-curved wooden top crest rail spanning over/between post tops (NO lower rail!)
      const crestW = topPostX * 2 + 44;
      const crestPts: Vec3[] = [];
      const crestNrms: Vec3[] = [];
      for (let i = 0; i <= 20; i++) {
        const u = i / 20;
        const x = lerp(-crestW / 2, crestW / 2, u);
        const fwd = 34 * Math.pow((u - 0.5) * 2, 2);
        crestPts.push(vec3(x, rakeY(topZ) + fwd, topZ));
        crestNrms.push(vec3(0, 0, 1));
      }
      parts.push(mouldedBand(crestPts, crestNrms, 42, 20, frame, false));

      // Two smooth curved slender flat wooden X-slats running from top rail ALL THE WAY to seat level!
      const boltMat = metalMaterial("#5a5248");
      const xBotZ = seatZ + 26;
      const xTopZ = topZ - 14;
      for (const dir of [-1, 1]) {
        const slatPts: Vec3[] = [];
        const slatNrms: Vec3[] = [];
        const kS = 18;
        for (let i = 0; i <= kS; i++) {
          const t = i / kS;
          const z = lerp(xBotZ, xTopZ, t);
          const px = postXAt(z) - 6;
          const x = dir * lerp(-px, px, t);
          const uX = x / topPostX;
          // Follow concave bow of back + slight front/back offset at center crossing
          const yCurve = rakeY(z) + 26 * uX * uX + dir * 4.5 * Math.sin(t * Math.PI);
          slatPts.push(vec3(x, yCurve, z));
          slatNrms.push(vec3(-dir * 0.72, 0, 0.69));
        }
        parts.push(mouldedBand(slatPts, slatNrms, 22, 11, frame, false));
        // Small metal bolts where slats meet posts
        parts.push(sphere(5, slatPts[0], boltMat), sphere(5, slatPts[slatPts.length - 1], boltMat));
      }
      // Central metal bolt at X intersection
      const xMidZ = (xBotZ + xTopZ) / 2;
      parts.push(sphere(6, vec3(0, rakeY(xMidZ) + 7, xMidZ), boltMat), sphere(6, vec3(0, rakeY(xMidZ) - 7, xMidZ), boltMat));
      break;
    }

    // ── 17: Viking (Hans Wegner CH24 Wishbone Chair — Steam-Bent Bow + Slotted Y-Splat) ───────
    case "viking": {
      // QA cycle 4, K-A4 (spec kiss-shape-A 010): one broad splat board with a V slot, the stretchers
      // high, thicker tapered legs, a smooth bow with no kink, the rear legs meeting it, a rolled seat edge.
      // Seat is trapezoidal (narrower at back), sitting neatly BETWEEN the 4 round tapered legs!
      const seatThick = 34;
      const seatBottom = seatZ - seatThick;
      const fx = w * 0.39;
      const fy = d * 0.37;
      const rx = w * 0.34;
      const ry = -d * 0.34;

      // The bow's centre line height at angle a (D): smooth and level at the rear centre and the two tips.
      const bowTopZ = h - 18;
      const armEndZ = h - 98;
      const bowZ = (a: number) => armEndZ + (bowTopZ - armEndZ) * (0.5 + 0.5 * Math.cos((Math.PI * (a - Math.PI / 2)) / (0.72 * Math.PI)));
      // E: each rear leg ends just inside the bow, 4 mm under its centre line where it passes over.
      const rearTopZ = bowZ(Math.acos(0.46 / 0.49)) - 4;
      const front: { bot: Vec3; top: Vec3 }[] = [];
      const rear: Vec3[][] = [];

      // Round tapered front legs whose rounded tops stand ~16mm PROUD above the seat corners!
      for (const sx of [-1, 1]) {
        const fBot = vec3(sx * (fx + 8), fy + 6, 0);
        const fTop = vec3(sx * fx, fy, seatZ + 14);
        add("legs", tube([fBot, fTop], 14, vec3(0, 0, 0), legsM, { radii: [13, 19], smooth: false, radialSegments: 14 }));
        add("legs", sphere(19, fTop, legsM));

        // S-curved round tapered rear leg rising continuously from floor behind seat up to bow rail!
        const armZ = h - 38;
        const rearS: Vec3[] = [
          vec3(sx * (rx + 12), ry - 44, 0),
          vec3(sx * (rx + 5), ry - 18, seatBottom * 0.5),
          vec3(sx * rx, ry, seatZ),
          vec3(sx * (rx + 28), ry + 14, lerp(seatZ, armZ, 0.45)),
          vec3(sx * (w * 0.46), ry + 56, rearTopZ),
        ];
        add("legs", tube(rearS, 14.5, vec3(0, 0, 0), legsM, { radii: [13, 16, 15.5, 14.5, 13.5], radialSegments: 14, tubularSegments: 28 }));
        front.push({ bot: fBot, top: fTop });
        rear.push(rearS);
      }

      // Stretchers high (the photo's 0.65–0.74 of the seat's underside), each meeting its legs at its
      // height: front 300, sides 265, rear 280 mm at the stored size.
      const frontAt = (k: number, z: number) => lerp3(front[k].bot, front[k].top, z / Math.max(1, front[k].top.z));
      const rearAt = (k: number, z: number): Vec3 => {
        const pts = rear[k];
        for (let i = 1; i < pts.length; i++) if (z <= pts[i].z) return lerp3(pts[i - 1], pts[i], (z - pts[i - 1].z) / Math.max(1e-6, pts[i].z - pts[i - 1].z));
        return pts[pts.length - 1];
      };
      const stretcher = (a: Vec3, b: Vec3) => tube([a, b], 12, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 10 });
      const zFront = seatBottom * 0.74;
      const zSide = seatBottom * 0.653;
      const zRear = seatBottom * 0.69;
      parts.push(
        stretcher(frontAt(0, zFront), frontAt(1, zFront)),
        stretcher(frontAt(0, zSide), rearAt(0, zSide)),
        stretcher(frontAt(1, zSide), rearAt(1, zSide)),
        stretcher(rearAt(0, zRear), rearAt(1, zRear)),
      );

      // Wooden seat frame rails between legs + trapezoidal woven paper-cord seat with rolled edges!
      const sFrontY = fy - 4;
      const sBackY = ry + 8;
      const sMidY = (sFrontY + sBackY) / 2;
      // Seat rails connecting the 4 legs
      parts.push(
        tube([vec3(-fx, fy, seatBottom + 12), vec3(fx, fy, seatBottom + 12)], 12, vec3(0, 0, 0), frame, { smooth: false }),
        tube([vec3(-rx, ry, seatBottom + 12), vec3(rx, ry, seatBottom + 12)], 12, vec3(0, 0, 0), frame, { smooth: false }),
        tube([vec3(-fx, fy, seatBottom + 12), vec3(-rx, ry, seatBottom + 12)], 12, vec3(0, 0, 0), frame, { smooth: false }),
        tube([vec3(fx, fy, seatBottom + 12), vec3(rx, ry, seatBottom + 12)], 12, vec3(0, 0, 0), frame, { smooth: false }),
      );
      // The woven cord seat: ONE block out to the rails' outer line (each rail's centre line + its 12 mm
      // radius), the full seat depth (34 mm, so it hides them), its edge rolled (F). The leg tops stand
      // through its corners.
      const sw = fx * 2 - 14;
      const seatHw = fx + 12;
      const seatTaper = 1 - (rx + 12) / seatHw;
      const seatFrontY = fy + 12;
      const seatBackY = ry - 12;
      add("seat", { shape: "extrude", outline: { outline: roundedRect(seatHw, (seatFrontY - seatBackY) / 2, 28, (seatFrontY + seatBackY) / 2, seatTaper) }, h: seatThick, at: vec3(0, 0, seatBottom), bevel: { mm: 12, segments: 4 }, material: body });
      // Rolled cord perimeter + 4 subtle diagonal envelope-weave ridge lines meeting at center
      const cordCorners = [
        vec3(-sw / 2 + 6, sFrontY - 6, seatZ),
        vec3(sw / 2 - 6, sFrontY - 6, seatZ),
        vec3((sw * 0.86) / 2 - 6, sBackY + 6, seatZ),
        vec3(-(sw * 0.86) / 2 + 6, sBackY + 6, seatZ),
      ];
      const cordCenter = vec3(0, sMidY, seatZ + 1);
      for (const corner of cordCorners) add("seat", tube([corner, cordCenter], 3.2, vec3(0, 0, 0), body, { smooth: false, radialSegments: 6 }));

      // Continuous steam-bent bow top rail / armrests sweeping gracefully forward to rounded terminals!
      const bowPts: Vec3[] = [];
      const bowRadii: number[] = [];
      const nBow = 36;
      for (let i = 0; i <= nBow; i++) {
        const u = i / nBow;
        const a = lerp(-0.22 * Math.PI, 1.22 * Math.PI, u); // wraps past 180° to forward arm tips
        const x = w * 0.49 * Math.cos(a);
        const y = -d * 0.08 - d * 0.4 * Math.sin(a);
        // Highest at the rear centre (a = PI/2), sweeping smoothly down to level, rounded arm tips.
        const z = bowZ(a);
        bowPts.push(vec3(x, y, z));
        // Taper gracefully toward the rounded arm tips
        const endTaper = Math.min(1, Math.min(u, 1 - u) * 7);
        bowRadii.push(lerp(10, 15.5, endTaper));
      }
      parts.push(tube(bowPts, 15, vec3(0, 0, 0), frame, { radii: bowRadii, radialSegments: 12, tubularSegments: 52 }));
      parts.push(sphere(10, bowPts[0], frame), sphere(10, bowPts[bowPts.length - 1], frame));

      // The splat (A): ONE broad flat board leaning back 13° with the bow — a stem from inside the rear
      // rail broadening 96 → 108 mm, and two arms (48 → 30 mm) rising from the stem's top to the bow,
      // leaving a V slot 12 mm wide at its rounded bottom and ~64 at the bow. The arms START at the
      // stem's top, the same depth, their outer edges on the stem's: one face across the joint (arms
      // overlapping the stem showed its top edge as a step across them).
      const bowBackY = -d * 0.48;
      const splatZ0 = seatZ - 22;
      const splatZ1 = bowTopZ - 6;
      const splatY = (z: number) => lerp(ry, bowBackY, (z - splatZ0) / Math.max(1, splatZ1 - splatZ0));
      const splatAt = (f: number) => lerp(splatZ0, splatZ1, f);
      const stemTop = splatAt(142 / 318);
      const xN = vec3(1, 0, 0);
      const stemPts: Vec3[] = [];
      const stemW: number[] = [];
      for (let i = 0; i <= 8; i++) {
        const z = lerp(splatZ0, stemTop, i / 8);
        stemPts.push(vec3(0, splatY(z), z));
        stemW.push(lerp(96, 108, i / 8));
      }
      parts.push(taperedBand(stemPts, stemPts.map(() => xN), stemW, 16, frame));
      for (const sx of [-1, 1]) {
        const armPts: Vec3[] = [];
        const armW: number[] = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const z = lerp(stemTop, splatZ1, t);
          armPts.push(vec3(sx * lerp(30, 47, t), splatY(z), z));
          armW.push(lerp(48, 30, t));
        }
        parts.push(taperedBand(armPts, armPts.map(() => xN), armW, 16, frame));
      }
      // The slot's rounded bottom: a 12 mm rod through the board, its lower half in the stem.
      parts.push(tube([vec3(0, splatY(stemTop) - 7.5, stemTop), vec3(0, splatY(stemTop) + 7.5, stemTop)], 6, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 12 }));
      break;
    }

    // ── 18: Vegas (Brushed Silver/Gold Round Tapered Tube Frame + Smooth X + Rosette + Pads) ──
    case "vegas": {
      const glideMat = matte("#1e1e1e");
      const seatThick = 58;
      const frameZ = seatZ - seatThick;
      const fx = w * 0.42;
      const fy = d * 0.39;
      const rx = w * 0.38;
      const ry = -d * 0.38;
      const padH = 152;
      const padBotZ = h - padH;
      const backRake = 34;
      const backYAt = (z: number) => lerp(ry, ry - backRake, Math.max(0, (z - frameZ) / Math.max(1, h - frameZ)));

      // Four round tapered metallic legs + under-seat perimeter rails + black foot glides
      for (const sx of [-1, 1]) {
        const fBot = vec3(sx * (fx + 4), fy + 4, 4);
        const fTop = vec3(sx * fx, fy, frameZ + 14);
        add("legs", tube([fBot, fTop], 12, vec3(0, 0, 0), legsM, { radii: [9, 15], smooth: false, radialSegments: 14 }));
        parts.push(cyl(9.5, 5, vec3(sx * (fx + 4), fy + 4, 0), glideMat, 9.5, 14));

        // Rear leg continues with gentle rake up to end cleanly INSIDE bottom of velvet back pad!
        const rBot = vec3(sx * (rx + 4), ry - 18, 4);
        const rSeat = vec3(sx * rx, ry, frameZ + 14);
        const pTop = vec3(sx * rx, backYAt(padBotZ + 28), padBotZ + 28);
        add("legs", tube([rBot, rSeat], 12, vec3(0, 0, 0), legsM, { radii: [9, 14.5], smooth: false, radialSegments: 14 }));
        parts.push(cyl(9.5, 5, vec3(sx * (rx + 4), ry - 18, 0), glideMat, 9.5, 14));
        parts.push(tube([rSeat, pTop], 12, vec3(0, 0, 0), frame, { radii: [13.5, 11.5], smooth: false, radialSegments: 14 }));

        // Slim metal side under-seat rail joining front & rear legs
        parts.push(tube([vec3(sx * fx, fy, frameZ + 6), vec3(sx * rx, ry, frameZ + 6)], 9, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 10 }));
      }
      // Front & rear metal under-seat rails
      parts.push(
        tube([vec3(-fx, fy, frameZ + 6), vec3(fx, fy, frameZ + 6)], 9, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 10 }),
        tube([vec3(-rx, ry, frameZ + 6), vec3(rx, ry, frameZ + 6)], 9, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 10 }),
      );

      // Smooth straight round metallic X-bars between rear posts (ZERO staircase cubes!)
      const xBotZ = seatZ + 12;
      const xTopZ = padBotZ + 4;
      const yBot = backYAt(xBotZ);
      const yTop = backYAt(xTopZ);
      parts.push(
        rod(vec3(-rx, yBot, xBotZ), vec3(rx, yTop, xTopZ), 7, frame, 12),
        rod(vec3(rx, yBot, xBotZ), vec3(-rx, yTop, xTopZ), 7, frame, 12),
      );

      // Sculpted round flower rosette medallion (~60mm dia) right at the X intersection!
      const rosZ = (xBotZ + xTopZ) / 2;
      const rosY = backYAt(rosZ);
      parts.push(
        { shape: "cylinder", rTop: 28, rBottom: 28, h: 14, at: vec3(0, rosY - 7, rosZ), tiltDeg: 90, segments: 24, material: frame },
        { shape: "torus", r: 23, tube: 5, at: vec3(0, rosY - 1, rosZ), tiltDeg: 90, segments: 24, material: frame },
        sphere(11, vec3(0, rosY + 6, rosZ), frame),
      );
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        parts.push(sphere(6.5, vec3(19 * Math.cos(a), rosY + 5, rosZ + 19 * Math.sin(a)), frame));
      }

      // Slim seat deck under the velvet cushion (tagged "seat" so Plan 4 seat cuts reshape both deck + cushion)
      const seatMat = L.cushion?.material ?? body;
      const seatFront = d * 0.48;
      const seatMid = (seatFront + ry - 12) / 2;
      add("seat", box(w * 0.86, seatFront - ry - 6, 8, vec3(0, seatMid, frameZ - 2), frame));
      const { cushionParts } = domedRectCushion(w * 0.96, seatFront - ry + 12, seatThick, seatMid, frameZ + 6, seatMat, 0.08);
      add(L.cushion ? "cushion" : "seat", ...cushionParts);

      // Plump curved rounded-rectangle velvet backrest pad sitting ON TOP OF & overhanging the posts!
      const padW = w * 0.94;
      const padThick = 62;
      const padAt = vec3(0, backYAt(padBotZ + padH * 0.5) + 8, padBotZ);
      // A gentle 12° wrap (K-A6 item 2): at 28° the pad's ends stood ~30 mm forward of its middle, and
      // from the side (in perspective) the near end read as a fat lower bulge under a thin top.
      add("back", ...curvedBackPad(padW, padH, padThick, 12, padAt, seatMat));
      break;
    }

    // ── 19 & 20: Belmond & Belmond Bouclé (Thick Drum Seat + Curved Rect Back Pad + Vertical Legs)
    case "belmond": {
      const glideMat = matte("#1a1a1a");
      const seatR = Math.min(w, d) * 0.45;
      // The velvet one (004) and the bouclé one (005) are read off the seat's resolved pattern, so a row
      // whose weave is a seat finish (finish-migrate) builds as one whose weave is the old `chair.pattern`.
      const boucle = body.pattern?.kind === "boucle";
      // QA cycle 4 (K-A3, Round 19 rework): the drum's side, bottom edge to the top of its rolled edge, is
      // 0.16 of the seat's width in the velvet photo and 0.174 in the bouclé one (pixel scans at the
      // front centre). The seat's TOP is the row's `seatMm` (450 in the photo; absent = half the height),
      // so a thicker drum shortens the legs.
      const seatThick = Math.round(2 * seatR * (boucle ? 0.174 : 0.16));
      const seatBottom = seatZ - seatThick;
      const seatY = d * 0.04;

      // ONE plump round drum, built here rather than by the shared `domedRoundDrum` (San Tropez's): a
      // straight side band, a small roll under it, and the photo's top edge ROLLING OVER (radius 0.4 of
      // the drum) into a softly domed top. The velvet one has a welt where the band meets the roll, 0.5 mm
      // proud of it; the bouclé one none.
      const rollR = Math.round(seatThick * 0.4);
      const footR = 10;
      const arc = (cr: number, cz: number, rad: number, a0: number, a1: number, n: number) =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = a0 + ((a1 - a0) * i) / n;
          return { r: cr + rad * Math.cos(a), z: cz + rad * Math.sin(a) };
        });
      const drumProfile = [
        { r: 0, z: 0 },
        ...arc(seatR - footR, footR, footR, -Math.PI / 2, 0, 4),
        ...arc(seatR - rollR, seatThick - rollR, rollR, 0, Math.PI / 2, 8),
        { r: seatR * 0.45, z: seatThick + 5 },
        { r: 0, z: seatThick + 6 },
      ];
      add("seat", { shape: "lathe", profile: drumProfile, at: vec3(0, seatY, seatBottom), segments: 48, material: body });
      if (!boucle) {
        const weltZ = seatBottom + seatThick - rollR;
        (D.model ? (p: Part) => parts.push(p) : (p: Part) => add("seat", p))({ shape: "torus", r: seatR - 3, tube: 3.5, at: vec3(0, seatY, weltZ - 3.5), segments: 44, material: body });
      }

      // Four straight VERTICAL round metal tube legs set neatly inside seat perimeter + glides!
      const legRingR = seatR * 0.9;
      const legR = 12;
      // The back posts ARE the rear legs (K-A6 item 4): one straight tube each side from the floor up past
      // the drum's back edge into the pad, ~0.53 of the seat apart as in the photos (they stood inboard,
      // ending in stubs on a cross rail under the seat). The front legs stand on the ring at ±34°, their
      // centres 0.75 of the seat's width apart (K-A6b: at ±42° on a 0.84 ring they were 0.62 — 0.67 in
      // the front shots against ~0.80 in the photos, which see the front legs nearer than the drum's widest).
      const padH = 170;
      const padW = w * 0.98;
      const padThick = 55;
      const padR = 0.38 * padH;
      const padBotZ = h - padH - 3;
      const postX = w * 0.24;
      const postY = seatY - seatR + 22;
      const legCoords = [
        ...[34, 146].map((deg) => ({ x: legRingR * Math.cos(rad(deg)), y: seatY + legRingR * Math.sin(rad(deg)) })),
        { x: -postX, y: postY },
        { x: postX, y: postY },
      ];
      for (const lc of legCoords) {
        add("legs", cyl(legR, seatBottom + 14, vec3(lc.x, lc.y, 4), legsM, legR, 16));
        parts.push(cyl(legR + 0.5, 5, vec3(lc.x, lc.y, 0), glideMat, legR + 0.5, 14));
      }
      // Two under-seat gussets (K-A6b), one each side: a flat plate stood on edge from the front leg's top
      // back to the rear leg's, flush under the drum, 28 mm deep at the front leg tapering to 6 mm at the
      // rear (the photos' 3/4 views: a triangle between the two legs of a side, open in the middle).
      const gussetH = 28;
      for (const sx of [-1, 1]) {
        const fl = legCoords[sx < 0 ? 1 : 0];
        const rl = legCoords[sx < 0 ? 2 : 3];
        const len = Math.hypot(fl.x - rl.x, fl.y - rl.y);
        const deg = (Math.atan2(fl.y - rl.y, fl.x - rl.x) * 180) / Math.PI;
        parts.push({
          shape: "panel",
          // The face's frame: x along the side (+x the front leg), y = −up about its middle.
          face: [{ outline: [{ x: -len / 2, y: gussetH / 2 - 22 }, { x: len / 2, y: gussetH / 2 }, { x: len / 2, y: -gussetH / 2 }, { x: -len / 2, y: -gussetH / 2 }] }],
          widthMm: len,
          faceHeightMm: gussetH,
          thicknessMm: 5,
          bendDeg: 0,
          at: vec3((fl.x + rl.x) / 2, (fl.y + rl.y) / 2, seatBottom - gussetH + 1),
          rotDeg: deg,
          material: frame,
        });
      }

      // Above the seat each rear leg runs on as the back post, same line, same section, into the pad.
      for (const sx of [-1, 1]) {
        parts.push(cyl(legR, padBotZ + 38 - (seatBottom + 14), vec3(sx * postX, postY, seatBottom + 14), frame, legR, 16));
      }

      // Wide, slim rounded-rectangle upholstered backrest pad, about the seat's width, its corners soft,
      // wrapping forward a gentle 12° (K-A6 item 2: at 32° its ends stood ~34 mm forward of its middle,
      // and from the side the near end read as a fat lower bulge under a thin top — the photo's pad is an
      // even cushion). Positioned right above the seat's rear edge.
      const padAt = vec3(0, postY + 20, padBotZ);
      add("back", ...curvedBackPad(padW, padH, padThick, 12, padAt, backM, padR));
      break;
    }

    // ── 21: Madonna (Two Central Wide Vertical Slab Boards + Fat Overhanging Bolster + Apron) ─
    case "madonna": {
      const apronH = 74;
      const cushionH = 66;
      const apronBotZ = seatZ - cushionH - apronH;
      const apronTopZ = seatZ - cushionH;
      const fx = w * 0.4;
      const fy = d * 0.39;
      const ry = -d * 0.36;

      // Two thick (~52mm dia) round turned wooden front legs with softly rounded feet at z = 0
      for (const sx of [-1, 1]) {
        const fProf = [
          { r: 0, z: 0 },
          { r: 17, z: 4 },
          { r: 20, z: 14 },
          { r: 26, z: apronTopZ },
        ];
        add("legs", { shape: "lathe", profile: fProf, at: vec3(sx * fx, fy, 0), segments: 20, material: legsM });
      }

      // Two wide flat vertical wooden boards set CLOSE TOGETHER in the center of the back,
      // running continuously from z = 0 (inboard slab rear legs!) all the way up under the bolster!
      const bolsterR = 72;
      const bolsterZ = h - bolsterR;
      const boardW = 72;
      const boardD = 30;
      const boardGap = 32;
      const boardX = boardW / 2 + boardGap / 2;
      for (const sx of [-1, 1]) {
        add("legs", box(boardW, boardD, apronTopZ, vec3(sx * boardX, ry, 0), legsM));
        parts.push(box(boardW, boardD, bolsterZ - apronTopZ + 12, vec3(sx * boardX, ry, apronTopZ), frame));
      }

      // Deep painted wooden seat apron connecting front legs & central rear boards around all 4 sides
      const seatFront = d * 0.45;
      const seatBack = ry - boardD / 2;
      const seatMid = (seatFront + seatBack) / 2;
      parts.push(extrude(roundedRect(w * 0.45, (seatFront - seatBack) / 2, 22, seatMid, 0.04), apronH, vec3(0, 0, apronBotZ), frame));

      // Plump domed velvet seat cushion overhanging the wooden apron cleanly
      const { cushionParts } = domedRectCushion(w * 0.96, seatFront - seatBack + 18, cushionH, seatMid + 4, apronTopZ - 4, body, 0.04);
      add("seat", ...cushionParts);

      // Fat rounded-end velvet bolster resting ON TOP OF the two central boards and overhanging both sides!
      const bolHalfLen = w * 0.44 - bolsterR * 0.55;
      add(
        "back",
        rod(vec3(-bolHalfLen, ry + 10, bolsterZ), vec3(bolHalfLen, ry + 10, bolsterZ), bolsterR, backM, 24),
        // Softly rounded hemispherical/pillowed ends
        { shape: "sphere", r: bolsterR * 0.98, at: vec3(-bolHalfLen, ry + 10, bolsterZ), segments: 20, material: backM },
        { shape: "sphere", r: bolsterR * 0.98, at: vec3(bolHalfLen, ry + 10, bolsterZ), segments: 20, material: backM },
      );
      break;
    }

    // ── 22: Romeo Black Wrought Iron (Inverted-U Arch + Heart S-Scrolls + Curved Legs + Ring) ─
    case "romeo": {
      // QA cycle 4, KB-2 (spec kiss-shape-B, 024 R1–R8): the heart's rods meet side by side at its tip and
      // at its centre, curl into open spirals and touch the hoop only near the top; S-legs with an inward
      // knee; the second ring tight under the first.
      const seatR = Math.min(w, d) * 0.45;
      const seatY = d * 0.04;
      const cushionH = 42;
      const ringZ = seatZ - cushionH;

      // Upper iron seat ring + a second ring just under it (read as one doubled band) + the seat pan
      parts.push(
        { shape: "torus", r: seatR, tube: 8.5, at: vec3(0, seatY, ringZ - 8), segments: 44, material: frame },
        { shape: "torus", r: seatR - 3, tube: 6, at: vec3(0, seatY, ringZ - 23), segments: 44, material: frame },
      );
      add("seat", cyl(seatR - 3, 8, vec3(0, seatY, ringZ - 8), panM, seatR - 3, 36));

      // Soft flat round black fabric cushion resting cleanly on top of the iron seat pan
      const cushMat = L.cushion?.material ?? body;
      const { seatParts } = domedRoundDrum(seatR - 2, cushionH, seatY, ringZ, cushMat);
      add(L.cushion ? "cushion" : "seat", ...seatParts);

      // Four S-legs in their radial planes: out a little under the ring, in to a knee, out to the foot;
      // round glide caps wider than the leg.
      const legProfile: [number, number][] = [
        [seatR, ringZ],
        [seatR + 6, ringZ - 22],
        [seatR - 10, ringZ - 60],
        [seatR - 24, ringZ - 100], // knee
        [seatR - 14, 0.55 * ringZ],
        [seatR - 2, 0.3 * ringZ],
        [seatR + 14, 12], // foot
      ];
      for (const deg of [45, 135, 225, 315]) {
        const a = rad(deg);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const lPts = legProfile.map(([r, z]) => vec3(r * ca, seatY + r * sa, z));
        add("legs", tube(lPts, 8, vec3(0, 0, 0), legsM, { radialSegments: 10, tubularSegments: 28 }));
        const foot = legProfile[legProfile.length - 1][0];
        parts.push(cyl(15, 12, vec3(foot * ca, seatY + foot * sa, 0), frame, 13, 18));
      }

      // Tall continuous rounded-arch (inverted-U) wrought-iron back hoop flowing from the rear legs, its
      // shoulders more pointed (R8). (u, v): u = x / archRx, v = 0 at the cushion top … 1 at the hoop top.
      const hoopTopZ = h - 10;
      const backBaseY = seatY - seatR + 6;
      const rakeY = (z: number) => backBaseY - Math.max(0, (z - ringZ) / Math.max(1, hoopTopZ - ringZ)) * 34;
      const rearX = seatR * Math.cos(rad(45));
      const archRx = w * 0.44;
      const vZ = (v: number) => seatZ + v * (hoopTopZ - seatZ);
      const uv = (u: number, v: number): Vec3 => vec3(u * archRx, rakeY(vZ(v)), vZ(v));
      const shoulder: [number, number][] = [[1.0, 0.7], [0.88, 0.8], [0.7, 0.88], [0.44, 0.955]];
      const archPts: Vec3[] = [
        vec3(-rearX, seatY - seatR * Math.sin(rad(45)), ringZ - 40),
        vec3(-rearX * 1.04, backBaseY, seatZ + 15),
        vec3(-archRx * 0.96, rakeY(vZ(0.44)), vZ(0.44)),
        ...shoulder.map(([u, v]) => uv(-u, v)),
        uv(0, 1),
        ...[...shoulder].reverse().map(([u, v]) => uv(u, v)),
        vec3(archRx * 0.96, rakeY(vZ(0.44)), vZ(0.44)),
        vec3(rearX * 1.04, backBaseY, seatZ + 15),
        vec3(rearX, seatY - seatR * Math.sin(rad(45)), ringZ - 40),
      ];
      parts.push(tube(archPts, 8.5, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 72 }));

      // The heart (R1, R3, R4): one rod a side from the seat ring, up side by side as one stem to the tip,
      // out along the lobe (clear of the hoop until near its top), over, down the inner side to meet the
      // other rod at the centre, then curling into an open spiral. Points for the left rod (u < 0).
      const heart: [number, number][] = [
        [-0.035, -0.1], // at the seat ring
        [-0.035, 0.05], // stem top: side by side, never crossing
        [-0.2, 0.13],
        [-0.42, 0.29],
        [-0.69, 0.5],
        [-0.79, 0.7], // widest
        [-0.75, 0.81],
        [-0.62, 0.875], // touches the hoop
        [-0.4, 0.915], // lobe top
        [-0.17, 0.875],
        [-0.035, 0.8],
        [-0.035, 0.75], // meets the other rod
        [-0.12, 0.655],
        [-0.3, 0.637], // spiral bottom
        [-0.446, 0.7],
        [-0.3, 0.763], // spiral top
        [-0.19, 0.71],
        [-0.26, 0.672],
        [-0.315, 0.7], // the spiral's eye
      ];
      // The spiral (from its first point after the meet, index 12, to the eye) is drawn through the same
      // points, with points between them on arcs about the spiral's centre: a smooth curve through four
      // points a turn bulges into a rounded square (Round 20, 024's spirals read square at v7).
      const spiralFrom = 12;
      const spiralC = heart.slice(13, 17).reduce(([su, sv], [u, v]) => [su + u / 4, sv + v / 4], [0, 0]);
      for (const sx of [-1, 1]) {
        const base = heart.map(([u, v], i) => (i === 0 ? vec3(-sx * u * archRx, backBaseY + 2, vZ(v)) : uv(-sx * u, v)));
        const c = uv(-sx * spiralC[0], spiralC[1]);
        const polar = (q: Vec3) => ({ r: Math.hypot(q.x - c.x, q.z - c.z), a: Math.atan2(q.z - c.z, q.x - c.x) });
        const pts: Vec3[] = base.slice(0, spiralFrom + 1);
        for (let i = spiralFrom + 1; i < base.length; i++) {
          const p0 = polar(base[i - 1]);
          const p1 = polar(base[i]);
          let da = p1.a - p0.a;
          if (da > Math.PI) da -= 2 * Math.PI;
          if (da < -Math.PI) da += 2 * Math.PI;
          for (let k = 1; k <= 4; k++) {
            const t = k / 5;
            const r = lerp(p0.r, p1.r, t);
            const ang = p0.a + da * t;
            const z = c.z + r * Math.sin(ang);
            pts.push(vec3(c.x + r * Math.cos(ang), rakeY(z), z));
          }
          pts.push(base[i]);
        }
        parts.push(tube(pts, 6.2, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 400 }));
      }
      // Collars (R5): round sleeves at the tip and the centre meet; a knob where each lobe touches the hoop.
      const collar = (r: number, hgt: number, z: number) => cyl(r, hgt, vec3(0, rakeY(z), z - hgt / 2), frame, r, 18);
      const tipZ = seatZ + (26 / 430) * (hoopTopZ - seatZ);
      const meetZ = seatZ + (333 / 430) * (hoopTopZ - seatZ);
      parts.push(collar(15, 16, tipZ), collar(15, 14, meetZ));
      for (const sx of [-1, 1]) {
        const p7 = uv(sx * 0.62, 0.875);
        const hoop = uv(sx * 0.7, 0.88);
        parts.push(sphere(11, lerp3(p7, hoop, 0.5), frame));
      }
      // Small tabs bridging each hoop foot to the upper ring (R7)
      for (const sx of [-1, 1]) parts.push(box(22, 4, 26, vec3(sx * rearX * 1.02, backBaseY, ringZ - 6), frame));
      break;
    }

    // ── 23 & 24: San Tropez Dining & Bar (Round Piped Disc Back + Curled Brackets + Scalloped Skirt)
    case "saint-tropez": {
      // QA cycle 4, KB-1 (spec kiss-shape-B S1–S12): the disc is sized from the clear height between
      // the cushion and the finials and the seat's diameter, and the posts are placed FROM the disc —
      // never the disc from the posts (that clamp held it to half the seat).
      const isBar = seatZ > 600;
      const seatR = Math.min(w, d) * (isBar ? 0.4 : 0.44); // S7: the bar's seat is a third of its height
      const seatD = seatR * 2;
      const seatY = d * 0.03;
      const cushionH = Math.round(0.2 * seatD); // S9: a side band of a fifth of the seat
      const seatBotZ = seatZ - cushionH;
      const legR = 7.5;
      const footBallR = 10;

      // Plump round seat cushion with welt piping (top & bottom rims): contrasting black, or the
      // cover's own (S10, `chair.piping: "self"`). Tagged "seat" for check:kiss-stripes & check:scene-pieces.
      const pipingMat = D.piping === "self" ? body : frame;
      const { seatParts, frameParts: pipingParts } = domedRoundDrum(seatR, cushionH, seatY, seatBotZ, body, pipingMat, true);
      add("seat", ...seatParts);
      parts.push(...pipingParts);

      // S1–S3: the back. The welted disc's top meets the finials' tops; the posts stand just clear of
      // its welt, 12 mm inside the cushion's rim.
      const avail = h - 6 - (seatZ + 6); // cushion top (the drum's dome) → finial-ball tops
      const discD = Math.max(80, Math.min(0.74 * seatD, 0.78 * avail)); // outer diameter, welt included
      const discOuterR = discD / 2;
      const discR = discOuterR - 3.5;
      const discCz = h - 6 - discOuterR;
      const postX = discOuterR + 15; // welt 3.5 + gap 4 + post radius 7.5
      const legTopR = seatR - 12;
      const postY = seatY - Math.sqrt(Math.max(0, legTopR * legTopR - postX * postX));
      const postTopZ = h - 18;
      // S12: the dining chair's posts lean out 10 mm toward their tops; the bar's stand straight.
      const postFlare = isBar ? 0 : 10;
      const postXAt = (z: number) => postX + postFlare * Math.max(0, Math.min(1, (z - seatBotZ) / Math.max(1, postTopZ - seatBotZ)));

      // Under-seat iron support ring, through all four leg tops (S6).
      parts.push({ shape: "torus", r: legTopR, tube: 7, at: vec3(0, seatY, seatBotZ - 7), segments: 40, material: frame });

      // S6: four straight legs to ball feet, the rear legs' tops the posts' feet, the front legs'
      // mirrored. Their feet splay out past the seat (front stance ≥ the seat's width): the spec's
      // worked feet, as offsets (x out, y) from each leg's top. The dining chair's are 014's; the
      // bar's go with its back's clear height (which places its leg tops) — 007 at a 750 seat
      // (avail 288) and at 710 (328), interpolated between. Never by the legs' run: a seat raised
      // with its chair's height (legHeightEdit) keeps its feet where they were.
      const legTopZ = seatBotZ + 4;
      type Splay = { rear: readonly [number, number]; front: readonly [number, number] };
      const DINING_SPLAY: Splay = { rear: [17, -60], front: [37, 75] };
      const BAR_SPLAY: readonly (Splay & { avail: number })[] = [
        { avail: 288, rear: [23, -70], front: [53, 75] },
        { avail: 328, rear: [17, -85], front: [42, 90] },
      ];
      const splayAt = (which: "rear" | "front"): [number, number] => {
        if (!isBar) return [...DINING_SPLAY[which]];
        const [a, b] = BAR_SPLAY;
        const t = Math.max(0, Math.min(1, (avail - a.avail) / (b.avail - a.avail)));
        return [lerp(a[which][0], b[which][0], t), lerp(a[which][1], b[which][1], t)];
      };
      const topDy = postY - seatY; // < 0: the rear legs' tops
      const legEnds = (sx: number, front: boolean): { top: Vec3; foot: Vec3 } => {
        const [dx, dy] = splayAt(front ? "front" : "rear");
        const ty = front ? -topDy : topDy;
        return {
          top: vec3(sx * postX, seatY + ty, legTopZ),
          foot: vec3(sx * (postX + dx), seatY + ty + dy, footBallR),
        };
      };
      const legAt = (leg: { top: Vec3; foot: Vec3 }, z: number): Vec3 => {
        const t = (z - leg.foot.z) / Math.max(1, leg.top.z - leg.foot.z);
        return vec3(lerp(leg.foot.x, leg.top.x, t), lerp(leg.foot.y, leg.top.y, t), z);
      };
      const legsList = [legEnds(1, true), legEnds(-1, true), legEnds(-1, false), legEnds(1, false)];
      for (const leg of legsList) {
        add("legs", tube([leg.foot, leg.top], legR, vec3(0, 0, 0), legsM, { smooth: false, radialSegments: 10 }));
        // Ball foot resting on the floor
        parts.push(sphere(footBallR, vec3(leg.foot.x, leg.foot.y, footBallR), frame));
      }

      // S7: the bar's foot ring, halfway up the legs, welded inside them; the front crossbar 75 mm under it.
      if (isBar) {
        const ringCz = seatBotZ * 0.48;
        const radial = (p: Vec3) => Math.hypot(p.x, p.y - seatY);
        const rRing = (radial(legAt(legsList[0], ringCz)) + radial(legAt(legsList[3], ringCz))) / 2 - legR;
        parts.push({ shape: "torus", r: rRing, tube: 7, at: vec3(0, seatY, ringCz - 7), segments: 44, material: frame });
        const barZ = ringCz - 75;
        parts.push(tube([legAt(legsList[0], barZ), legAt(legsList[1], barZ)], 7, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 10 }));
      }

      // Two iron back posts rising from the rear leg tops, ball finials on top.
      for (const sx of [-1, 1]) {
        if (postFlare) {
          parts.push(tube([vec3(sx * postX, postY, seatBotZ), vec3(sx * (postX + postFlare), postY, postTopZ)], legR, vec3(0, 0, 0), frame, { smooth: false, radialSegments: 12 }));
        } else {
          parts.push(cyl(legR, postTopZ - seatBotZ, vec3(sx * postX, postY, seatBotZ), frame, legR, 12));
        }
        parts.push(sphere(11, vec3(sx * (postX + postFlare), postY, postTopZ + 4), frame));
      }

      // S11: a plump pillowed round back disc (tagged "back"; two tilted cylinders, for the stripes
      // and cutViewsOf).
      const discThick = 44;
      add(
        "back",
        { shape: "cylinder", rTop: discR, rBottom: discR, h: discThick * 0.68, at: vec3(0, postY - discThick * 0.34, discCz), tiltDeg: 90, segments: 40, material: backM },
        { shape: "cylinder", rTop: discR - 10, rBottom: discR - 10, h: discThick, at: vec3(0, postY - discThick / 2, discCz), tiltDeg: 90, segments: 40, material: backM },
      );
      // S4: one thin black welt round the disc (front & back edges), no separate hoop.
      // Note: a `torus` with tiltDeg: 90 has its center at at.y + tube!
      parts.push(
        { shape: "torus", r: discR, tube: 3.5, at: vec3(0, postY + discThick * 0.34 - 3.5, discCz), tiltDeg: 90, segments: 44, material: frame },
        { shape: "torus", r: discR, tube: 3.5, at: vec3(0, postY - discThick * 0.34 - 3.5, discCz), tiltDeg: 90, segments: 44, material: frame },
      );
      // S5: a C-scroll each side in the open triangle under the disc's equator, from the post to the
      // welt and curling back toward the post; plus the short tie at the equator.
      for (const sx of [-1, 1]) {
        const R = discOuterR;
        const zAt = (f: number) => discCz + f * R;
        const scroll: [number, number][] = [
          [postXAt(zAt(-0.31)) - 7, -0.31],
          [postX - 19, -0.48],
          [postX - 39, -0.66],
          [0.66 * R + 4, -0.76], // touches the welt
          [0.66 * R + 12, -0.88],
          [postX - 22, -0.93],
          [postX - 14, -0.84],
          [postX - 22, -0.77], // the curl's eye
        ];
        parts.push(tube(scroll.map(([x, f]) => vec3(sx * x, postY, zAt(f))), 5, vec3(0, 0, 0), frame, { radialSegments: 8, tubularSegments: 32 }));
        // Small mid-side weld tie between the welt and the post
        parts.push(tube([vec3(sx * postXAt(zAt(0.25)), postY, zAt(0.25)), vec3(sx * (discR + 2), postY, discCz + discR * 0.2)], 5.5, vec3(0, 0, 0), frame, { smooth: false }));
      }

      // S8: the scalloped valance under the cushion — the dining chair's ten shallow lobes, the bar's
      // eight deep ones.
      if (D.skirt) {
        const skirtMat = L.skirt ?? L.cushion?.material ?? body;
        add("skirt", isBar ? scallopedSkirt(seatR * 0.99, seatY, seatBotZ + 2, 88, 40, 8, skirtMat) : scallopedSkirt(seatR * 0.99, seatY, seatBotZ + 2, 70, 24, 10, skirtMat));
      }
      break;
    }

    // ── 25: Bamboo Folding Chair (X-Scissor Bamboo Frame + 14 Vertical Reed Spindles + Bindings)
    case "bamboo-folding": {
      const bindMat = matte("#5a3418");
      const hingeMat = metalMaterial("#7d6b52");
      const halfW = w * 0.44;
      const frontY = d * 0.42;
      const rearY = -d * 0.44;
      const topZ = h - 18;
      const backTopY = -d * 0.42;

      // Authentic X-scissor bamboo frames on both sides:
      // Long front cane runs from front foot (z=0) diagonally up-backward to become the back post!
      // Rear cane crosses diagonally from rear foot (z=0) up-forward to pivot under the seat!
      for (const sx of [-1, 1]) {
        const xOuter = sx * halfW;
        const xInner = sx * (halfW - 22);
        const fFoot = vec3(xOuter, frontY, 0);
        const bTop = vec3(xOuter, backTopY, topZ);
        add("legs", bambooRod(fFoot, lerp3(fFoot, bTop, seatZ / topZ), 14, 14.5, [0.3, 0.65], legsM, 1.22, 10));
        parts.push(bambooRod(lerp3(fFoot, bTop, seatZ / topZ), bTop, 14, 13.5, [0.35, 0.72], frame, 1.22, 10));

        const rFoot = vec3(xInner, rearY, 0);
        const rPivot = vec3(xInner, frontY * 0.35, seatZ - 14);
        add("legs", bambooRod(rFoot, rPivot, 13, 13.5, [0.3, 0.65], legsM, 1.22, 10));

        // Folding metal hinge bracket at the seat side pivot
        parts.push(box(8, 36, 20, vec3(sx * (halfW - 11), lerp(frontY, backTopY, seatZ / topZ) + 20, seatZ - 26), hingeMat));
      }

      // Three horizontal bamboo ladder stretchers across the front legs + two across the rear legs!
      for (const t of [0.16, 0.3, 0.44]) {
        const pL = lerp3(vec3(-halfW, frontY, 0), vec3(-halfW, backTopY, topZ), t);
        parts.push(bambooRod(pL, vec3(-pL.x, pL.y, pL.z), 9.5, 9.5, [0.25, 0.5, 0.75], frame, 1.22, 8));
      }
      for (const t of [0.2, 0.42]) {
        const pL = lerp3(vec3(-(halfW - 22), rearY, 0), vec3(-(halfW - 22), frontY * 0.35, seatZ - 14), t);
        parts.push(bambooRod(pL, vec3(-pL.x, pL.y, pL.z), 9, 9, [0.3, 0.7], frame, 1.22, 8));
      }

      // Framed bamboo reed seat: thick bamboo perimeter + 15 closely spaced front-to-back reeds!
      const sFront = frontY + 26;
      const sBack = lerp(frontY, backTopY, seatZ / topZ) + 14;
      const sHalfW = halfW - 10;
      const sZ = seatZ - 12;
      parts.push(
        bambooRod(vec3(-sHalfW, sFront, sZ), vec3(sHalfW, sFront, sZ), 13, 13, [0.25, 0.5, 0.75], frame),
        bambooRod(vec3(-sHalfW, sBack, sZ), vec3(sHalfW, sBack, sZ), 13, 13, [0.25, 0.5, 0.75], frame),
        bambooRod(vec3(-sHalfW, sBack, sZ), vec3(-sHalfW, sFront, sZ), 13, 13, [0.3, 0.7], frame),
        bambooRod(vec3(sHalfW, sBack, sZ), vec3(sHalfW, sFront, sZ), 13, 13, [0.3, 0.7], frame),
      );
      const nReeds = 15;
      for (let i = 0; i < nReeds; i++) {
        const x = lerp(-(sHalfW - 16), sHalfW - 16, i / (nReeds - 1));
        add("seat", tube([vec3(x, sBack + 8, sZ + 2), vec3(x, sFront - 8, sZ + 2)], 6.2, vec3(0, 0, 0), body, { smooth: false, radialSegments: 6 }));
      }
      // Dark rattan corner bindings on the seat
      for (const sx of [-1, 1]) {
        parts.push(sphere(16, vec3(sx * sHalfW, sFront, sZ), bindMat), sphere(16, vec3(sx * sHalfW, sBack, sZ), bindMat));
      }

      // Open back panel: gently arched top bamboo rail + curved lower bamboo rail + 14 vertical reed spindles!
      const backBotZ = seatZ + 96;
      const yTopB = backTopY;
      const yBotB = lerp(frontY, backTopY, backBotZ / topZ);
      const topArch = [vec3(-(halfW + 12), yTopB + 12, topZ - 12), vec3(-halfW * 0.5, yTopB, topZ + 4), vec3(0, yTopB - 4, topZ + 10), vec3(halfW * 0.5, yTopB, topZ + 4), vec3(halfW + 12, yTopB + 12, topZ - 12)];
      const botArch = [vec3(-halfW, yBotB + 10, backBotZ + 4), vec3(0, yBotB - 4, backBotZ - 8), vec3(halfW, yBotB + 10, backBotZ + 4)];
      parts.push(
        tube(topArch, 13.5, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 24 }),
        tube(botArch, 12.5, vec3(0, 0, 0), frame, { radialSegments: 10, tubularSegments: 20 }),
      );
      // Two short inner bamboo stiles + 14 thin vertical reed spindles!
      const stileX = halfW - 34;
      for (const sx of [-1, 1]) {
        parts.push(bambooRod(vec3(sx * stileX, yBotB + 4, backBotZ), vec3(sx * stileX, yTopB + 4, topZ), 11, 11, [0.5], frame));
        // Dark rattan bindings at all 4 corners of the back frame
        parts.push(
          tube([vec3(sx * halfW, yTopB + 6, topZ - 26), vec3(sx * halfW, yTopB + 6, topZ + 4)], 16.5, vec3(0, 0, 0), bindMat, { smooth: false }),
          tube([vec3(sx * halfW, yBotB + 6, backBotZ - 10), vec3(sx * halfW, yBotB + 6, backBotZ + 18)], 16.5, vec3(0, 0, 0), bindMat, { smooth: false }),
        );
      }
      const nSpindles = 14;
      for (let i = 0; i < nSpindles; i++) {
        const u = (i + 0.5) / nSpindles;
        const x = lerp(-(stileX - 14), stileX - 14, u);
        const archLift = 10 * Math.cos((u - 0.5) * Math.PI);
        const yOff = -4 * Math.cos((u - 0.5) * Math.PI);
        add("back", tube([vec3(x, yBotB + yOff, backBotZ - archLift * 0.6), vec3(x, yTopB + yOff, topZ + archLift)], 4.2, vec3(0, 0, 0), backM, { smooth: false, radialSegments: 6 }));
      }
      break;
    }

    // ── 26: Versailles Folding Chair (Jeanneret Chunky Square Timber X-Frame + Framed Cane) ───
    case "versailles": {
      const boltMat = metalMaterial("#7d6b52");
      const halfW = w * 0.44;
      const frontY = d * 0.44;
      const rearY = -d * 0.44;
      const topZ = h - 14;
      const backTopY = -d * 0.4;

      // Helper for chunky square-section timber beam between two 3D points
      const timberBeam = (a: Vec3, b: Vec3, bw: number, bd: number, m: MaterialRef): Part => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const len = Math.max(1, Math.hypot(dx, dy, dz));
        const across = Math.hypot(dx, dy);
        const p: Part = { shape: "box", w: bw, d: bd, h: len, at: a, material: m };
        if (across > 1e-6) {
          p.rotDeg = (Math.atan2(dy, dx) * 180) / Math.PI - 90;
          p.tiltDeg = (Math.atan2(across, dz) * 180) / Math.PI;
        }
        return p;
      };

      // Chunky square-section scissor X side frames (front beam rises to carry back, rear beam crosses!)
      for (const sx of [-1, 1]) {
        const xOut = sx * halfW;
        const xIn = sx * (halfW - 26);
        const fFoot = vec3(xOut, frontY, 0);
        const bTop = vec3(xOut, backTopY, topZ);
        const fMid = lerp3(fFoot, bTop, seatZ / topZ);
        add("legs", timberBeam(fFoot, fMid, 24, 38, legsM));
        parts.push(timberBeam(fMid, bTop, 24, 38, frame));

        const rFoot = vec3(xIn, rearY, 0);
        const rPivot = vec3(xIn, frontY * 0.36, seatZ - 14);
        add("legs", timberBeam(rFoot, rPivot, 22, 34, legsM));

        // Pivot hinge bolt at X intersection
        const xMid = lerp3(rFoot, rPivot, 0.56);
        parts.push(sphere(7, vec3(sx * (halfW + 13), xMid.y, xMid.z), boltMat));
      }

      // Low front cross stretcher + rear cross stretcher (chunky square timber)
      const fStr = lerp3(vec3(-halfW, frontY, 0), vec3(-halfW, backTopY, topZ), 0.26);
      parts.push(box(halfW * 2 - 20, 26, 26, vec3(0, fStr.y, fStr.z - 13), frame));
      const rStr = lerp3(vec3(-(halfW - 26), rearY, 0), vec3(-(halfW - 26), frontY * 0.36, seatZ - 14), 0.24);
      parts.push(box((halfW - 26) * 2 - 16, 22, 22, vec3(0, rStr.y, rStr.z - 11), frame));

      // Single framed wooden seat with recessed golden cane insert!
      const sFront = frontY + 18;
      const sBack = lerp(frontY, backTopY, seatZ / topZ) + 10;
      const sW = (halfW - 14) * 2;
      const sD = sFront - sBack;
      const sMidY = (sFront + sBack) / 2;
      const { rimParts, insetParts } = rimmedWoodSeat(sW, sD, 28, sMidY, seatZ - 28, frame, body, 0.04, 32, true);
      parts.push(...rimParts);
      add("seat", ...insetParts);

      // Thin framed rectangular cane back panel mounted flush along the slanted scissor posts!
      const bBotZ = seatZ + 108;
      const bTopZ = topZ - 10;
      const bW = (halfW - 14) * 2;
      const yB = lerp(frontY, backTopY, bBotZ / topZ);
      const yT = lerp(frontY, backTopY, bTopZ / topZ);
      const frameBar = 28;
      const tiltDegBack = -(Math.atan2(yB - yT, bTopZ - bBotZ) * 180) / Math.PI;
      const slantLen = Math.hypot(bTopZ - bBotZ, yB - yT);
      // Top, bottom, left, right wooden border rails of back frame (aligned to post slant!)
      parts.push(
        { shape: "box", w: bW, d: 24, h: frameBar, at: vec3(0, lerp(yB, yT, (slantLen - frameBar) / slantLen), lerp(bBotZ, bTopZ, (slantLen - frameBar) / slantLen)), tiltDeg: tiltDegBack, material: frame },
        { shape: "box", w: bW, d: 24, h: frameBar, at: vec3(0, yB, bBotZ), tiltDeg: tiltDegBack, material: frame },
        timberBeam(vec3(-(bW / 2 - frameBar / 2), yB, bBotZ), vec3(-(bW / 2 - frameBar / 2), yT, bTopZ), frameBar, 24, frame),
        timberBeam(vec3(bW / 2 - frameBar / 2, yB, bBotZ), vec3(bW / 2 - frameBar / 2, yT, bTopZ), frameBar, 24, frame),
      );
      // Thin recessed cane insert panel tilted flush inside the wooden frame!
      const inFrac0 = (frameBar - 2) / slantLen;
      add("backPanel", {
        shape: "box",
        w: bW - frameBar * 2 + 4,
        d: 8,
        h: slantLen - frameBar * 2 + 4,
        at: vec3(0, lerp(yB, yT, inFrac0), lerp(bBotZ, bTopZ, inFrac0)),
        tiltDeg: tiltDegBack,
        material: panelM,
      });
      break;
    }
  }

  return { parts: namedLegs(tagRest(parts, "frame")), material: body };
}

