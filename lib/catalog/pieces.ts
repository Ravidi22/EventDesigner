// The PIECES of one picture, each in its own colour and material (2026-11-25, the supplier gaps
// round 1 — docs/superpowers/specs/2026-11-25-supplier-gaps-design.md §3; bug round DECIDE 7:
// "a recipe with distinct parts gets per-part fields").
//
// A gold chiavari with a white cushion, a velvet chair on a gold frame, a ceramic lamp base under a
// linen shade, a straw pendant, a candelabrum with glass arms and black tapers: one product, one
// shade, several pieces. A picture's pieces are NAMED by its kind (PICTURE_PIECES); each may carry
// a colour and a material. Three levels, the most specific wins:
//   - the SHADE's (`MapAppearance.shadePieces[variantId][piece]`) — the black chair's black cushion;
//   - the ROW's (`MapAppearance.pieces[piece]`);
//   - nothing: the piece is what the recipe always built (a frame a step darker than the shade, a
//     cloth shade, white wax) — so no row changes until a piece is set.
// The colour and the material of a piece are resolved apart: a shade may pin a cushion's colour
// while the row says it is velvet.
import type { MapAppearance } from "./types";
import { isMaterial, type Material } from "./material";
import type { SymbolKind } from "./symbols";
import { isMain } from "../self-check";

export type PieceKey = "frame" | "seat" | "cushion" | "base" | "shade" | "arms" | "candles" | "crystal";

export interface PieceLook {
  /** #rrggbb; absent = the piece's default (the shade's colour, or a step darker). */
  colour?: string;
  material?: Material;
  /** Built as an OPEN frame of ribs and rings, not a closed body (round 3: a wire cage, a bamboo
   *  pendant). Read for a lamp's or a pendant's shade. */
  open?: boolean;
}

export type PieceLooks = Partial<Record<PieceKey, PieceLook>>;

/** Which pieces each picture has, in the order the editor lists them. */
export const PICTURE_PIECES: Partial<Record<SymbolKind, PieceKey[]>> = {
  chair: ["frame", "seat", "cushion"],
  lamp: ["base", "shade"],
  chandelier: ["frame", "arms", "shade", "crystal"],
  candlestick: ["frame", "arms", "candles"],
};

export const PIECE_LABEL: Record<PieceKey, string> = {
  frame: "מסגרת",
  seat: "מושב וגב",
  cushion: "כרית",
  base: "בסיס",
  shade: "אהיל",
  arms: "זרועות",
  candles: "נרות",
  crystal: "קריסטל",
};

/** What a piece is when nothing is set, in words — the editor's placeholder. */
export const PIECE_DEFAULT_WORD: Record<PieceKey, string> = {
  frame: "כמו הגוון",
  seat: "כמו הגוון",
  cushion: "כמו הגוון",
  base: "כמו הגוון, כהה יותר",
  shade: "כמו הגוון",
  arms: "כמו המסגרת",
  candles: "שעווה לבנה",
  crystal: "קריסטל שקוף",
};

export const PIECE_KEYS: PieceKey[] = ["frame", "seat", "cushion", "base", "shade", "arms", "candles", "crystal"];
const isPieceKey = (v: string): v is PieceKey => (PIECE_KEYS as string[]).includes(v);
const HEX = /^#[0-9a-fA-F]{6}$/;

/** One stored look, cleaned: an unknown material or a colour that is no colour is dropped. */
function cleanLook(raw: unknown): PieceLook | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const look: PieceLook = {};
  if (typeof r.colour === "string" && HEX.test(r.colour)) look.colour = r.colour.toLowerCase();
  if (isMaterial(r.material)) look.material = r.material;
  if (r.open === true) look.open = true;
  return Object.keys(look).length ? look : undefined;
}

function cleanLooks(raw: unknown): PieceLooks {
  const out: PieceLooks = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isPieceKey(k)) continue;
    const look = cleanLook(v);
    if (look) out[k] = look;
  }
  return out;
}

/** The pieces of `variantId` (a shade, or the product's own id): per piece, the shade's fields
 *  over the row's. Undefined when nothing is set anywhere — every recipe keeps its picture. */
export function piecesOf(appearance: Pick<MapAppearance, "pieces" | "shadePieces"> | undefined, variantId?: string): PieceLooks | undefined {
  if (!appearance) return undefined;
  const row = cleanLooks(appearance.pieces);
  const shade = variantId ? cleanLooks(appearance.shadePieces?.[variantId]) : {};
  const out: PieceLooks = {};
  for (const k of PIECE_KEYS) {
    const look = { ...row[k], ...shade[k] };
    if (Object.keys(look).length) out[k] = look;
  }
  return Object.keys(out).length ? out : undefined;
}

/** `pieces` (or one shade's) with one piece's look set — `null` clears it; fields set to undefined
 *  are dropped. Empty = undefined. */
export function withPiece(map: Record<string, unknown> | undefined, piece: PieceKey, look: PieceLook | null): Record<string, unknown> | undefined {
  const next: Record<string, unknown> = { ...(map ?? {}) };
  const clean = look ? cleanLook(look) : undefined;
  if (clean) next[piece] = clean;
  else delete next[piece];
  return Object.keys(next).length ? next : undefined;
}

/** `shadePieces` with one shade's piece set or cleared. */
export function withShadePiece(map: MapAppearance["shadePieces"], variantId: string, piece: PieceKey, look: PieceLook | null): MapAppearance["shadePieces"] {
  const next = { ...(map ?? {}) };
  const one = withPiece(next[variantId], piece, look);
  if (one) next[variantId] = one;
  else delete next[variantId];
  return Object.keys(next).length ? next : undefined;
}

/** A key for instancing and caching: two chairs with the same pieces share one geometry. */
export const piecesKey = (p: PieceLooks | undefined): string =>
  p
    ? PIECE_KEYS.filter((k) => p[k])
        .map((k) => `${k}=${p[k]!.colour ?? ""}/${p[k]!.material ?? ""}${p[k]!.open ? "/o" : ""}`)
        .join(",")
    : "";

// Self-check. Run: npm run check:pieces
if (isMain(import.meta.url)) {
  const assert = (c: boolean, m: string) => {
    if (!c) throw new Error("FAIL: " + m);
  };
  assert(piecesOf(undefined, "v") === undefined && piecesOf({}, "v") === undefined, "nothing set = undefined: every recipe keeps its picture");
  const a = {
    pieces: { frame: { colour: "#C9A24A", material: "metal" }, seat: { material: "velvet" }, bogus: { colour: "#000000" } },
    shadePieces: { black: { cushion: { colour: "#111111" }, frame: { colour: "#222222" } } },
  };
  const gold = piecesOf(a, "gold")!;
  assert(gold.frame?.colour === "#c9a24a" && gold.frame.material === "metal" && gold.seat?.material === "velvet" && !gold.cushion, "the row's pieces, colours lower-cased; an unknown piece is dropped");
  const black = piecesOf(a, "black")!;
  assert(black.frame?.colour === "#222222" && black.frame.material === "metal", "a shade's colour over the row's, the row's material kept");
  assert(black.cushion?.colour === "#111111", "a shade's own piece");
  assert(!piecesOf({ pieces: { seat: { colour: "red", material: "unobtainium" } } }, "v"), "a colour that is no #rrggbb and an unknown material are nothing");
  assert(withPiece({ frame: { colour: "#000000" } }, "frame", null) === undefined, "a cleared piece leaves nothing");
  assert((withPiece(undefined, "shade", { material: "rattan", open: true }) as PieceLooks).shade?.open === true, "an open shade is kept");
  assert(withShadePiece(undefined, "v", "seat", { colour: "#ABCDEF" })?.v?.seat !== undefined && withShadePiece({ v: { seat: { colour: "#abcdef" } } }, "v", "seat", null) === undefined, "a shade's piece set and cleared");
  assert(piecesKey(gold) === "frame=#c9a24a/metal,seat=/velvet" && piecesKey(undefined) === "", "the instancing key");
  for (const [kind, keys] of Object.entries(PICTURE_PIECES)) assert(keys!.every((k) => PIECE_LABEL[k] && PIECE_DEFAULT_WORD[k]), `${kind}: every piece has a name and a default word`);
  console.log("pieces self-check passed");
}
