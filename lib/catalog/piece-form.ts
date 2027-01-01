// THE "עיצוב החלק" FORM'S WORDS AND ITS ONE WRITE (EVE-147, spec §3 "The piece form", 4a): each kind's
// fields in Hebrew, which of them are asked as picture tiles, and `piecePatch` — the stored design
// after one choice, holding only what differs from what the row already says (./piece-look.ts
// pieceDesignOf), so a row keeps following its size and name where nothing was chosen. Pure.
import type { Product } from "./types";
import { cleanPieceDesign, pieceDesignOf, pieceFields, pieceKindOf, type PieceDesign, type PieceKind } from "./piece-look";

export interface PieceFormField {
  field: string;
  label: string;
  /** [value, Hebrew label], in the design's order. */
  options: [string, string][];
  /** Asked as picture tiles (each option drawn), not as a segmented row. */
  tiles: boolean;
}

const FIELD_LABEL: Record<PieceKind, Record<string, string>> = {
  plate: { role: "תפקיד", shape: "צורה", rim: "שפה", band: "פס", pattern: "דוגמה", finish: "גימור" },
  glass: { form: "צורה", band: "פס בשפה" },
  cutlery: { piece: "סוג", line: "קו עיצוב", finish: "גוון מתכת", shine: "ברק" },
  napkin: { hem: "שוליים", weave: "מרקם" },
  ring: { form: "צורה" },
  menu: { border: "מסגרת", stand: "הצבה" },
  placemat: { form: "צורה", weave: "חומר" },
};

const VALUE_LABEL: Record<PieceKind, Record<string, Record<string, string>>> = {
  plate: {
    role: { charger: "תחתית", dinner: "ראשית", side: "פתיחה", dessert: "קינוח", bowl: "קערה" },
    shape: { round: "עגולה", square: "מרובעת" },
    rim: { plain: "חלקה", scalloped: "משוננת", beaded: "חרוזים", wide: "רחבה" },
    band: { none: "ללא", gold: "זהב", silver: "כסף", black: "שחור" },
    pattern: { none: "ללא", marble: "שיש", lines: "פסים", floral: "פרחוני", image: "תמונה" },
    finish: { gloss: "מבריק", satin: "סאטן", matte: "מט" },
  },
  glass: {
    form: { water: "מים", wine: "יין", flute: "שמפניה", coupe: "קופה", tumbler: "ויסקי", highball: "היי־בול" },
    band: { none: "ללא", gold: "זהב", silver: "כסף" },
  },
  cutlery: {
    piece: { fork: "מזלג", knife: "סכין", spoon: "כף", "dessert-spoon": "כפית קינוח", "dessert-fork": "מזלג קינוח", "butter-knife": "סכין חמאה" },
    line: { classic: "קלאסי", modern: "מודרני", bistro: "ביסטרו" },
    finish: { silver: "כסף", gold: "זהב", black: "שחור", "rose-gold": "רוז גולד" },
    shine: { gloss: "מבריק", matte: "מט" },
  },
  napkin: {
    hem: { plain: "חלקים", stitched: "תפר", fringe: "פרנזים" },
    weave: { linen: "פשתן", cotton: "כותנה", satin: "סאטן", velvet: "קטיפה" },
  },
  ring: { form: { band: "טבעת", beaded: "חרוזים", knot: "קשר", leaf: "עלים" } },
  menu: {
    border: { none: "ללא", gold: "זהב", silver: "כסף" },
    stand: { flat: "שוכב", standing: "עומד" },
  },
  placemat: {
    form: { round: "עגול", oval: "אובלי", rect: "מלבני" },
    weave: { rattan: "קש", linen: "פשתן", leather: "עור" },
  },
};

/** The fields whose options are drawn as tiles: where the choice IS the picture. */
const TILES = new Set(["plate.rim", "plate.role", "glass.form", "cutlery.piece", "cutlery.line", "ring.form", "placemat.form"]);

/** Fields a row may still hold but the form no longer asks: a napkin is a colour and a texture (the
 *  user, 2027-01-01: "should be only color and texture"). */
const UNASKED = new Set(["napkin.hem"]);

/** A kind's form, in the design's order. */
export function pieceFormFields(kind: PieceKind): PieceFormField[] {
  return Object.entries(pieceFields(kind)).filter(([field]) => !UNASKED.has(`${kind}.${field}`)).map(([field, values]) => ({
    field,
    label: FIELD_LABEL[kind][field] ?? field,
    options: values.map((v): [string, string] => [v, VALUE_LABEL[kind][field]?.[v] ?? v]),
    tiles: TILES.has(`${kind}.${field}`),
  }));
}

/** The label of one value of one field. */
export function pieceValueLabel(kind: PieceKind, field: string, value: string): string {
  return VALUE_LABEL[kind][field]?.[value] ?? value;
}

/**
 * The row's stored design after choosing `value` for `field` (`patternImage`: a picture's url):
 * every field equal to what the row would read as without a design is dropped. Undefined = no design.
 */
export function piecePatch(product: Product, field: string, value: string): Record<string, unknown> | undefined {
  const kind = pieceKindOf(product.category);
  if (!kind) return undefined;
  const stored = cleanPieceDesign(product.category, product.appearance?.piece) ?? {};
  const next = cleanPieceDesign(product.category, { ...stored, [field]: value });
  if (!next) return undefined;
  if (next[field] !== value) return Object.keys(stored).length ? stored : undefined;
  const bare = { ...product, appearance: { ...(product.appearance ?? { shape: "circle" as const, content: "none" as const }), piece: undefined } } as Product;
  const derived = pieceDesignOf(bare) as unknown as Record<string, unknown> | null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) if (k === "patternImage" || derived?.[k] !== v) out[k] = v;
  return Object.keys(out).length ? out : undefined;
}

/** What the fold reads back when closed: the few words that say what the piece is. */
export function pieceSummary(design: PieceDesign): string {
  const L = (field: string, value: string) => pieceValueLabel(design.kind, field, value);
  switch (design.kind) {
    case "plate":
      return [L("role", design.role), design.shape === "square" ? "מרובעת" : "", design.rim !== "plain" ? `שפה ${L("rim", design.rim)}` : "", design.band !== "none" ? `פס ${L("band", design.band)}` : "", design.pattern !== "none" ? L("pattern", design.pattern) : ""]
        .filter(Boolean)
        .join(" · ");
    case "glass":
      return [L("form", design.form), design.band !== "none" ? `פס ${L("band", design.band)}` : ""].filter(Boolean).join(" · ");
    case "cutlery":
      return [L("piece", design.piece), L("line", design.line), L("finish", design.finish), design.shine === "matte" ? "מט" : ""].filter(Boolean).join(" · ");
    case "napkin":
      return L("weave", design.weave);
    case "ring":
      return L("form", design.form);
    case "menu":
      return [L("stand", design.stand), design.border !== "none" ? `מסגרת ${L("border", design.border)}` : ""].filter(Boolean).join(" · ");
    case "placemat":
      return [L("form", design.form), L("weave", design.weave)].join(" · ");
  }
}
