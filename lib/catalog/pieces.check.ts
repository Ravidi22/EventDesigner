// npm run check:pieces — the self-check of ./pieces.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { PICTURE_PIECES, PIECE_DEFAULT_WORD, PIECE_LABEL, piecesKey, piecesOf, withPiece, withShadePiece, type PieceLooks } from "./pieces";

// Self-check. Run: npm run check:pieces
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
