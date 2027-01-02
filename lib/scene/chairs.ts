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
import type { InstanceRequest, ItemBuild } from "./collect";
import { type ItemContext, type PartFinishes, ctxFinishes, dressedIn, fallbackBody, partFinishesOf, saidBelowRoot, saysSurface } from "./item-context";
import { materialRefOf } from "./materials";
import { rod } from "./cage";
import { namedLegs } from "./chair-legs";
import { chairModelParts } from "./chair-models";
import { modelBody } from "./model-body";
import { hashOf } from "./part-forms";
import { type MaterialRef, type NodeTag, type Part, type Transform, type Vec3, tagRest, tagged, transform, vec3 } from "./types";
import { CHIAVARI_LEG_R_MM, LEG_MM, SEAT_THICK_MM, box, cyl, darkened, isRound, lathe, matte, refKey, seatHeight, sphere, tagOf, tube } from "./item-primitives";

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
   *  an X on each side. `rear`: how far the seat's back edge stands in from the chair's (a seat that
   *  tapers and starts in front of its back): the rear legs rise to it, their feet kicked back. */
  const legs = (inset: number, mat = legsM, size = LEG_MM, to = seatBottom, rear = 0) => {
    if (D.legs === "cross") {
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - inset);
        add("legs", rod(vec3(x, -d / 2 + inset, 0), vec3(x, d / 2 - inset, to), size / 2, mat), rod(vec3(x, d / 2 - inset, 0), vec3(x, -d / 2 + inset, to), size / 2, mat));
      }
      return;
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const back = sy < 0 ? rear : 0;
      add("legs", taperedLeg(vec3(sx * (w / 2 - inset + 4 - back * 0.5), sy * (d / 2 - inset + 8), 0), vec3(sx * (w / 2 - inset - back * 0.5), sy * (d / 2 - inset - back), to), size * 0.52, mat));
    }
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
      legs(38, legsM === frame ? clear : legsM, 34, seatBottom, band * 0.6);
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
      legs(34, legsM, 36, seatBottom, band * 0.55);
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
