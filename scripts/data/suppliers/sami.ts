// סמי שנדליר (samilamp.co.il), Rishon LeZion — event lighting: crystal chandeliers, pendants and
// hanging shades, Moroccan lanterns, table, cordless, floor and wall lamps. Their catalogue (12
// departments, read 2026-11-21/22) is sami-source.json; every product's photograph was looked at and
// mapped onto the app's vocabulary (style, counts, the chandelier spec, the silhouette, the material,
// the shades) in sami-classified.json — with what the app cannot show of it as gaps.
import type { RevolvePoint } from "@/lib/catalog/types";
import { CHANDELIER_PROFILES, PENDANT_GLASS } from "@/lib/catalog/chandelier";
import { LAMP_PROFILES } from "@/lib/catalog/body-profiles";
import type { AppearanceDef, MaterialName, PieceLooksDef, ProductDef, SupplierDef } from "./types";
import type { Gap } from "./gaps";
import sourceJson from "./sami-source.json";
import classifiedJson from "./sami-classified.json";
import newGapsJson from "./sami-gaps.json";

interface Source {
  id: number;
  cats: string[];
  name: string;
  code: string;
  short: string;
  full: string;
  /** The product's own gallery (the page's slider), first = its main picture. */
  images: string[];
  /** The main picture: the gallery's first, else the page's big picture. */
  main?: string;
}

interface Classified {
  id: number;
  name: string;
  category: string;
  layer: "ceiling" | "table" | "floor";
  style: string | null;
  arms: number | null;
  chandelier?: { tiers?: number; crystals?: string; strands?: number; fitting?: string; glassMix?: boolean; equal?: boolean; drops?: string; armShades?: boolean | "tube" };
  profile: string | [number, number][] | null;
  material: MaterialName | null;
  size: { diameterCm?: number; widthCm?: number; depthCm?: number; heightCm: number };
  estimated: boolean;
  shades: { name: string; swatch: string; material?: MaterialName }[];
  look: string;
  gaps: string[];
  /** Ids into sami-gaps.json (the classification's own findings, merged). */
  newGaps?: string[];
}

const SOURCE = new Map((sourceJson as Source[]).map((s) => [s.id, s]));
const CLASSIFIED = classifiedJson as Classified[];
/** What the classification found that the shared list (./gaps.ts) did not name. */
export const SAMI_GAPS = newGapsJson as Gap[];

const pageUrl = (id: number): string => `http://www.samilamp.co.il/html5/ProLookup.taf?_ID=${id}&did=1152&G=9457`;

/** A named tile or a traced profile, as the stored RevolvePoint[]. */
function profileOf(c: Classified): RevolvePoint[] | undefined {
  const p = c.profile;
  if (!p) return undefined;
  if (Array.isArray(p)) return p.map(([r, z]) => ({ r, z }));
  if (c.category === "chandeliers") {
    if (c.style === "pendants") return PENDANT_GLASS[p as keyof typeof PENDANT_GLASS];
    return CHANDELIER_PROFILES[p as keyof typeof CHANDELIER_PROFILES];
  }
  if (c.category === "lamps") return LAMP_PROFILES[p as keyof typeof LAMP_PROFILES];
  return undefined;
}

/** Colour words in a description, and the swatch each names. */
const COLOURS: [RegExp, string][] = [
  [/שמנת|קרם/, "#EDE3CF"],
  [/שחור/, "#1F1F1F"],
  // never inside "מלבנית" (a rectangle) — the audit of 2026-11-25
  [/(?<!מ)לבנ|(?<!מ)לבן/, "#F4F2EE"],
  [/(?<!ח)רוז/, "#C99A86"],
  [/זהב|פליז/, "#C9A24A"],
  [/כסוף|כסף|ניקל|כרום|פלדה/, "#C0C4C8"],
  [/ברונז/, "#8C6A3F"],
  [/נחושת/, "#B87333"],
  [/אפור/, "#8A8A8A"],
  [/טורקיז/, "#3FA7A0"],
  [/כחול/, "#24407A"],
  [/ירוק/, "#5E7F4E"],
  [/אדום/, "#A3182A"],
  [/ורוד/, "#E8A0B0"],
  [/ענבר/, "#D9A650"],
  [/חום/, "#6B4A2E"],
  [/בז(?![א-ת])|בז׳|בז'/, "#DCCFBD"],
  [/עץ טבעי|טבעי/, "#B98C5E"],
  // Added by the audit of 2026-11-25 (a lime-yellow amphora base came out in the shade's black).
  [/צהוב|(?<![א-ת])ליים/, "#D9C640"],
  [/כתום|טרקוטה/, "#C8642E"],
  [/סגול/, "#6B4A8A"],
  [/חרדל/, "#C9A23A"],
  [/מוקה|קפה/, "#7A5A44"],
  [/תכלת/, "#9CC3DD"],
  [/בורדו/, "#6E1A2A"],
  [/זית/, "#7A7A3A"],
  [/טאופ|אפור-חום/, "#8B7D6B"],
];

/** The colour a description names first in `text` (the words after "פרנזים", after "קנט"). */
function colourIn(text: string): string | undefined {
  return COLOURS.map(([re, v]) => ({ v, at: text.search(re) }))
    .filter((x) => x.at >= 0)
    .sort((a, b) => a.at - b.at)[0]?.v;
}

const NUMBER_WORD: Record<string, number> = { שני: 2, שתי: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5, שש: 6, שישה: 6 };

/** A shade's and a lamp's construction as the description says it (lib/catalog/lamp.ts — the supplier
 *  gaps round 4): a box or a hexagon, pleats, a fringe and a trim in their colours, a wall lamp, heads
 *  or an arc, a totem, a bare bulb. Only for what builds it: a lamp, and a pendant's shade. */
export function lampSpecOfLook(c: { name: string; look: string; category: string; style: string | null }, gaps: string[]): Record<string, unknown> | undefined {
  const lamp = c.category === "lamps";
  const drums = c.category === "chandeliers" && c.style === "drums";
  if (!lamp && !drums && !(c.category === "chandeliers" && c.style === "pendants")) return undefined;
  const t = `${c.name} ${c.look}`;
  const out: Record<string, unknown> = {};
  if (gaps.includes("light-square") || gaps.includes("light-wall") || drums) {
    // The SHADE's shape — never the base's (the audit of 2026-11-25: "פלטה מרובעת", "בסיס משושה",
    // "בלוק מלבני", "עמוד אורן מרובע" made two dozen round shades square). The first word wins.
    // When the description names the shade ("אהיל …"), its shape is in that phrase alone.
    const shadeText = /אהיל[^,;:]*/.exec(t)?.[0] ?? t.replace(/(?:פלט[הת]|בסיס|בלוק|לוח|עמוד|רגל|אבנים|מסגרת)(?:\s+[^\s,;:]+){0,3}/g, " ");
    const word = /משושה|משושת|מתומ[נן]|מרובע|קופסה|קובי|תיבת|תיבה|מלבנ/.exec(shadeText)?.[0];
    if (word === "משושה" || word === "משושת") out.sides = 6;
    else if (word === "מתומן" || word === "מתומנ") out.sides = 8;
    else if (word) out.sides = 4;
  }
  if (drums) return Object.keys(out).length ? out : undefined;
  if (/פליסה|קפלים|קפלי |בקפלי/.test(t)) out.pleats = true;
  // A fringe in the colour its description gives (the look first: the name says only "פרנזים"), as
  // long as it says — a short fringe in the shade's own colour vanished in the room.
  const fringe = /פרנז[^ ]*\s*([^,;:]{0,30})/.exec(c.look) ?? /פרנז[^ ]*\s*([^,;:]{0,30})/.exec(t);
  if (fringe) {
    const lengthMm = /ארוך מאוד|ארוכים מאוד|וילון פרנזים|ארוך מהכיפה/.test(c.look) ? 300 : /ארוכ/.test(c.look) ? 150 : 100;
    // "פרנזים של חרוזים" is not a colour ("רוז" lives in "חרוזים"); a bead fringe hangs clear.
    const fringeWords = fringe[1].replace(/חרוז[^ ]*/g, " ");
    out.fringe = { lengthMm, ...(colourIn(fringeWords) ? { colour: colourIn(fringeWords) } : /חרוז/.test(fringe[1]) ? { colour: "#EEF3F6" } : {}) };
  }
  const trim = /(?:קנט|פייפינג|פס)\s*([^,;:]{0,20})/.exec(t);
  if (trim && gaps.includes("light-shade-trim") && colourIn(trim[1])) out.trim = colourIn(trim[1]);
  if (lamp && /^מנורת קיר/.test(c.name)) out.mount = "wall";
  if (lamp && gaps.includes("light-off-axis")) {
    const heads = /(\d+|שני|שתי|שלוש|שלושה|ארבע|ארבעה|חמש|חמישה)\s*(?:ראשים|אהילים|פנסים|זרועות|גופים)/.exec(t);
    const n = heads ? (NUMBER_WORD[heads[1]] ?? Number(heads[1])) : 0;
    if (/קשת/.test(t)) out.arms = "arc";
    else if (n > 1 && n <= 12) out.heads = n;
    else if (/זרוע/.test(t)) out.arms = "side";
  }
  if (gaps.includes("light-stacked")) {
    const st = /(\d+|שני|שתי|שלוש|שלושה|ארבע|ארבעה|חמש|חמישה)\s*(?:כדורים|אהילים|קומות|גלובוסים|פעמונים)/.exec(t);
    const n = st ? (NUMBER_WORD[st[1]] ?? Number(st[1])) : /בשתי קומות|דו.קומתי/.test(t) ? 2 : 0;
    if (n > 1 && n <= 6) out.stack = n;
  }
  if (lamp && gaps.includes("light-bare-bulb") && /חשופ|ללא אהיל|בלי אהיל/.test(t)) out.bare = true;
  return Object.keys(out).length ? out : undefined;
}

/** A lamp's BASE as its description says it — the words after "רגל" / "בסיס" / "עמוד" / "גוף": its
 *  material and its colour (lib/catalog/pieces.ts). Undefined when the description names neither; a
 *  painted turned leg ("רגל שמנת מחורטת") with no material word is read as glazed ceramic. */
export function lampBaseOf(look: string): { material?: MaterialName; colour?: string } | undefined {
  const m = /(?:רגל|בסיס|עמוד|גוף)([^,;:]*)/.exec(look);
  if (!m) return undefined;
  const seg = m[0];
  const MATERIAL: [RegExp, MaterialName][] = [
    // a glazed or a vessel-shaped base is ceramic (the audit of 2026-11-25: brown, blue and cream
    // glazed jars came out as tinted metal — silver in the room)
    [/קרמיק|קרמית|קרמי|חרס|פורצלן|זיגוג|מזוגג/, "ceramic"],
    [/שיש/, "marble"],
    [/קריסטל/, "crystal"],
    [/בטון/, "concrete"],
    [/אבן|טרוורטין/, "stone"],
    [/ראטן|קש|במבוק|נצרים|קליע/, "rattan"],
    [/זכוכית/, "glass-clear"],
    [/עץ/, "wood"],
    [/מתכת|ברזל|פליז|ניקל|כרום|זהב|כסוף|כסף|ברונז|נחושת|פלדה|אלומיניום/, "metal"],
  ];
  const COLOUR = COLOURS;
  // The word that comes FIRST names the leg ("רגל זהב דקה עם כדור קריסטל" is a gold leg).
  const first = <T,>(list: [RegExp, T][]): T | undefined =>
    list
      .map(([re, v]) => ({ v, at: seg.search(re) }))
      .filter((x) => x.at >= 0)
      .sort((a, b) => a.at - b.at)[0]?.v;
  // No material named: a VESSEL-shaped base (a jar, an amphora, a bottle, a gourd) is glazed ceramic.
  const material = first(MATERIAL) ?? (/מחורט|צבוע|כד |כד$|אגרטל|אמפורה|בקבוק|דלעת|ג'ינג'ר/.test(seg) ? "ceramic" : undefined);
  const colour = first(COLOUR);
  if (!material && !colour) return undefined;
  return { ...(material ? { material } : {}), ...(colour ? { colour } : {}) };
}

function tagsOf(c: Classified): string[] {
  const t = new Set<string>();
  if (c.material === "crystal" || c.chandelier?.crystals) t.add("זוהר").add("קלאסי");
  if (c.material === "rattan" || c.gaps.includes("light-straw")) t.add("כפרי").add("טרופי");
  if (c.gaps.includes("light-moroccan")) t.add("רומנטי");
  if (!t.size) t.add("מודרני");
  return [...t];
}

/** THE AUDIT OF 2026-11-25 (the user: "make sure the 3D matches the product"): every row's photograph
 *  beside the room it builds. What the classification got wrong, by product. */
/** A turned baluster stem — the ornate candelabra (fractions of the radius and the height, floor to top). */
const BALUSTER: [number, number][] = [[0.4, 0], [0.4, 0.03], [0.16, 0.08], [0.09, 0.14], [0.16, 0.3], [0.09, 0.45], [0.08, 0.7], [0.12, 0.8], [0.07, 0.9], [0.09, 1]];
/** A cut-crystal decanter: a wide body to the shoulder, a narrow neck, a stopper lip. */
const DECANTER: [number, number][] = [[0.1, 0], [0.9, 0.02], [1, 0.3], [0.95, 0.5], [0.6, 0.62], [0.3, 0.68], [0.28, 0.9], [0.4, 0.94], [0.36, 1]];
/** An open weave the light comes through — ribs and rings in pale or dark rattan, never a solid. */
const OPEN_RATTAN = { pieces: { shade: { material: "rattan" as MaterialName, colour: "#C9A86A", open: true } } };
const OPEN_DARK = { pieces: { shade: { material: "rattan" as MaterialName, colour: "#8B5A2B", open: true } } };
/** The ברברה / ראנץ׳ / טרפז family of table and floor lamps: a tall WHITE turned baluster under the
 *  shade (an empire taper, or a straight drum) — the lamp from the side, split at its neck. */
const BALUSTER_LAMP = { profile: [[0.45, 0], [0.45, 0.03], [0.2, 0.08], [0.28, 0.2], [0.14, 0.35], [0.22, 0.45], [0.12, 0.56], [0.1, 0.6], [1, 0.62], [0.62, 1]] as [number, number][], pieces: { base: { material: "ceramic" as MaterialName, colour: "#F4F2EE" } } };
const BALUSTER_DRUM = { profile: [[0.45, 0], [0.45, 0.03], [0.2, 0.08], [0.28, 0.2], [0.14, 0.35], [0.22, 0.45], [0.12, 0.56], [0.1, 0.6], [1, 0.62], [1, 1]] as [number, number][], pieces: { base: { material: "ceramic" as MaterialName, colour: "#F4F2EE" } } };
/** The baroque candelabra (איסט, ריקו): S arms, a turned stem, drops where the photographs hang them —
 *  and the 25 cm tapers they were photo-audited with, stated (PR #8 review: arms and drops alone no
 *  longer ask for a candle of their own; the recipe's height-filling candles are the default now). */
const BAROQUE = { candles: { kind: "taper", armShape: "s", drops: "full" }, profile: BALUSTER };

const AUDIT: Record<number, Partial<Classified> & { fields?: Record<string, number>; pieces?: PieceLooksDef; lamp?: Record<string, unknown>; candles?: Record<string, unknown>; glass?: Record<string, unknown>; arrangement?: Record<string, unknown> }> = {
  // A cube pergola (four posts and beams, dressed on site) — a pergola, open on top; as "אחר" it
  // was a solid block 3 × 3 × 2.6 m the camera stood inside.
  41807: { category: "pergolas", style: "none", layer: "floor", fields: { postMm: 100 } },
  // A tree of warm-white LEDs — a blossom tree in its warm white; as "אחר" a brown block 3.5 m high.
  15703: { category: "trees", style: "blossom", layer: "floor" },
  // (the crystal-studded balls 15713 / 15715 are in the hard pass below — turned in crystal)
  // An OPEN hexagonal lantern of iron strips, its globe bulb seen inside: an open hexagonal cage.
  34917: { newGaps: ["light-lantern", "light-wire-frame", "light-square"] },
  // A ring hung all round with tassels — a hoop with strands (the rings hung with TUBES are below, in
  // the hard pass: a cascade of rods).
  15773: { chandelier: { tiers: 3, crystals: "strands", fitting: "chrome" }, pieces: { crystal: { material: "velvet", colour: "#B87333" } } },
  // A black mast with an open-woven BAMBOO dome on top — the dome is straw, not the mast's black.
  34976: { pieces: { shade: { material: "rattan", colour: "#C9A86A", open: true } } },
  // A cognac LEATHER shade — opaque, never glass (it had no material, so its shade's name read as glass).
  46340: { material: "velvet" },
  // A lacquered baluster (black / white) under an OPAL glass globe — the row's colour is the stand's.
  46390: { pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" } } },
  46389: { pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" } } },
  // "שנדליר עומד" — a crystal chandelier on a tall glass baluster, 13 arms each under a small dark-grey
  // cloth shade, in Sami's floor-lighting department: a floor lamp of 13 shaded heads on a crystal
  // stand, never a candlestick (the audit of 2026-11-25 — the user: "check the types").
  46246: { category: "lamps", style: "empire", layer: "floor", arms: null, material: "crystal", lamp: { heads: 13 }, pieces: { shade: { material: "velvet", colour: "#4A4A4E" }, base: { material: "crystal" } } },
  // An open black box frame round a frosted cylinder: an open cage (the open frame IS what the eye
  // sees); the box is square. (The crystal-stud dome 15695 is in the hard pass below — closed crystal.)
  46164: { pieces: { shade: { material: "metal", colour: "#1F1F1F", open: true } }, lamp: { sides: 4 } },
  // A cream cloth shade over a ball of ORANGE glass: the tinted glass is the base's, never the shade's.
  45483: { pieces: { shade: { material: "velvet", colour: "#F4F2EE" }, base: { material: "ceramic", colour: "#E8661E" } } },
  // (the white drum on the black tripod, 15747, is in the hard pass below — on its tripod now)
  // A giant mirror ball standing on the floor: a ball turned from its own outline, never the round
  // footprint extruded into a drum.
  38082: { profile: [[0.04, 0], [0.5, 0.07], [0.87, 0.25], [1, 0.5], [0.87, 0.75], [0.5, 0.93], [0.04, 1]] },
  // Rectangles hung all round with strands — chains, beads, prisms (overhead.ts "linear" + strands).
  46186: { chandelier: { crystals: "strands" } },
  34945: { chandelier: { tiers: 3, crystals: "strands", fitting: "black" } },
  34950: { chandelier: { crystals: "strands", fitting: "brass" } },
  // A 6 × 3 m ceiling frame hung with hundreds of bamboo tubes: the strands are bamboo.
  34972: { chandelier: { crystals: "strands" }, pieces: { crystal: { material: "wood", colour: "#C9A86A" } } },

  // ── THE HARD PASS OF 2026-11-26 (the user: "be hard — the shapes, the material, the colour, the
  // sizes"): every row's photograph beside its room again, at twice the pixels. ───────────────────
  // A crystal-STUDDED ball is a solid globe in crystal — the first audit caged it in wire.
  15618: { pieces: { shade: { material: "crystal" } } },
  // A perforated Moroccan EGG is an egg, not a ball (its perforation the app cannot cut yet).
  15628: { profile: "egg" },
  // ONE totem of three bell tiers down one axis, a bead fringe on each — not seven cones on cords.
  15630: { arms: 1, lamp: { stack: 3, fringe: { lengthMm: 80, colour: "#C9A24A" } } },
  // Tiffany drops hang from a ring at ONE height; even steps scattered them.
  15632: { chandelier: { fitting: "black", equal: true, drops: "level" } },
  15635: { chandelier: { fitting: "black", drops: "level" } },
  // A turned baluster candlestick with no hurricane on it ("ללא מגן רוח" is how Sami measures it).
  15756: { candles: { guard: null } },
  // The ornate candelabra: ריקו (12 arms, 1.7 m) and the six איסטים.
  15757: BAROQUE,
  16883: BAROQUE,
  16884: BAROQUE,
  16885: BAROQUE,
  16886: BAROQUE,
  16889: BAROQUE,
  16890: BAROQUE,
  // An all-gold arms piece with no crystal at all — it hung garlands.
  15798: { chandelier: { crystals: "none" } },
  // Globes COVERED in strings of crystal beads over a wire frame: the cage's ribs in crystal.
  15786: { pieces: { shade: { material: "crystal", open: true } } },
  15789: { pieces: { shade: { material: "crystal", open: true } } },
  // Cut-crystal decanters: the bottle's outline, cut all over.
  17236: { profile: DECANTER, glass: { relief: "cut" } },
  // Open weaves the light comes through — ribs and rings, never a solid woven body.
  34965: OPEN_RATTAN,
  34967: OPEN_RATTAN,
  34971: OPEN_DARK,
  38146: { ...OPEN_RATTAN, profile: [[0.55, 0], [0.95, 0.12], [1, 0.4], [0.8, 0.72], [0.9, 0.9], [0.95, 1]] },
  38147: OPEN_RATTAN,
  38151: OPEN_RATTAN,
  38247: OPEN_DARK,
  38249: OPEN_RATTAN,
  38253: OPEN_RATTAN,
  38255: OPEN_DARK,
  38258: { ...OPEN_RATTAN, profile: "globe" },
  // Birdcages are straight-sided: a cylinder under a dome, not a bell.
  34969: { profile: "cylinder", pieces: { shade: { material: "wood", colour: "#B98C5E", open: true } } },
  38248: { profile: "cylinder" },
  38254: { profile: "cylinder" },
  // A sombrero: a crown on a wide flat brim.
  38259: { profile: [[1, 0], [1, 0.08], [0.55, 0.12], [0.5, 0.75], [0.3, 1]] },
  // A silk lantern: pleated, in cream.
  34981: { lamp: { pleats: true }, shades: [{ name: "מוקה", swatch: "#B48A5C" }] },
  // Rings hung all round with long bamboo TUBES (or gold tubes): a cascade of rods, one tier — the
  // short bead strands of the first audit read as a few beads.
  34973: { style: "prisms", chandelier: { tiers: 1, strands: 160, fitting: "brass" }, pieces: { crystal: { material: "wood", colour: "#C9A86A" } } },
  34974: { style: "prisms", chandelier: { tiers: 1, strands: 90, fitting: "brass" }, pieces: { crystal: { material: "wood", colour: "#C9A86A" } } },
  34928: { style: "prisms", chandelier: { tiers: 1, strands: 150, fitting: "brass" }, pieces: { crystal: { material: "metal", colour: "#C9A24A" } } },
  // Tripod floor lamps stand on three legs (LampSpec.base); the crystal candelabra wear their little
  // shades (CandleSpec.shades) — both built in this pass.
  15747: { lamp: { base: "tripod" }, pieces: { shade: { colour: "#F4F2EE" }, base: { colour: "#1F1F1F" } } },
  15733: { lamp: { base: "tripod" } },
  15740: { lamp: { base: "tripod" } },
  46239: { lamp: { base: "tripod" } },
  // Their tapers are stated: the shades alone no longer ask for a candle of their own (PR #8 review),
  // and these were photo-audited with 25 cm tapers under the shades.
  16712: { candles: { kind: "taper", shades: true }, pieces: { shade: { material: "velvet", colour: "#EDE3CF" } } },
  16713: { candles: { kind: "taper", shades: true }, pieces: { shade: { material: "velvet", colour: "#EDE3CF" } } },
  // A crystal icicle pendant was typed as a "crystal" chandelier (a stick with a candle ring): it is
  // one glass drop in crystal, on its cord.
  34953: { style: "pendants", profile: "drop", material: "crystal", arms: 1, chandelier: { fitting: "chrome" } },
  // A perforated BRASS dome (its perforation the app cannot cut yet) — it was a black bell.
  34954: { profile: "dome", pieces: { shade: { material: "metal", colour: "#C9A24A" } } },
  // Open bamboo strip lanterns — a pagoda of two or three open tiers, an open cone, a straight cage:
  // ribs and rings in rattan, never the solid cream drums the first audit drew.
  // ONE stacked piece each (as chandeliers they took the picture's default of five pendants).
  38261: { category: "chandeliers", style: "pendants", arms: 1, profile: "bell", lamp: { stack: 2 }, ...OPEN_RATTAN },
  38262: { category: "chandeliers", style: "pendants", arms: 1, profile: "cylinder", lamp: { stack: 3 }, pieces: { shade: { material: "rattan", colour: "#A8784A", open: true } } },
  38263: OPEN_RATTAN,
  38265: { profile: "cylinder" },
  // Long fringes on stacked drums (the drums style reads lamp.fringe since this pass).
  39892: { lamp: { fringe: { lengthMm: 300, colour: "#EDE3CF" } } },
  41803: { lamp: { fringe: { lengthMm: 200, colour: "#E8A0B0" } } },
  // A full gold-and-crystal piece, a wide crystal body under a gold crown: the "crystal" style built
  // a stick with a candle ring at its foot — an empire basket is what the photograph shows.
  42722: { style: "empire", chandelier: { tiers: 2, fitting: "brass" } },
  // A three-tier FRINGE chandelier: every tier a curtain of long cream fringe round a thin ring.
  46342: { lamp: { fringe: { lengthMm: 350, colour: "#DCCFBD" } } },
  // A hoop hung all round with long strings of big wooden beads, down the whole height.
  46344: { style: "prisms", chandelier: { tiers: 1, strands: 48, fitting: "brass" }, pieces: { crystal: { material: "wood", colour: "#B98C5E" } } },
  // Fields of THIN gold / chrome tubes at different lengths — the glass is the tube, many of them,
  // a cloud of drops; one came out as fat drums, the other as a single chrome bit.
  34904: { arms: 36, profile: "tube", chandelier: { fitting: "brass", equal: true, drops: "cloud" }, pieces: { shade: { material: "metal", colour: "#C9A24A" } } },
  34905: { arms: 24, profile: "tube", chandelier: { fitting: "chrome", equal: true, drops: "cloud" }, size: { diameterCm: 120, heightCm: 150 } },
  // Three tiers of long rope fringe round thin rings — bare drums before the drums style read a fringe.
  42699: { lamp: { fringe: { lengthMm: 400, colour: "#EDE3CF" } } },
  // A wide bell-shaped cage of white bamboo canes — it was a bare hoop on cables.
  46184: { style: "pendants", arms: 1, profile: "bell", pieces: { shade: { material: "wood", colour: "#F4F2EE", open: true } } },
  // A RECTANGULAR canopy of champagne chains (like the chrome one, 46186) — it was a round basket.
  46187: { style: "linear", chandelier: { crystals: "strands", fitting: "brass" }, pieces: { crystal: { material: "metal", colour: "#D8C39A" } } },
  // Vertical totems of opal balls / drums on ONE cord — they hung as separate tiny bulbs.
  46363: { arms: 1, profile: "globe", lamp: { stack: 3 }, chandelier: { fitting: "brass" } },
  46364: { arms: 1, profile: "cylinder", lamp: { stack: 5 }, chandelier: { fitting: "brass" } },
  // Swags of big opal beads between ceiling points: a hoop with garlands of frosted beads is the
  // nearest build — it was an arms chandelier with candles, from no style at all.
  46366: { style: "hoop", chandelier: { tiers: 1, crystals: "garlands", fitting: "brass" }, pieces: { crystal: { material: "glass-frosted", colour: "#F4F2EE" } } },
  // A pleated white acrylic drum, not a plain grey one.
  // White perspex lit from inside reads as a glowing white shade, not grey frosted glass.
  15726: { material: "acrylic", lamp: { pleats: true }, pieces: { shade: { material: "velvet", colour: "#F6F4EE" } } },
  // Two linen cubes side by side on one bar.
  16905: { arms: 2, chandelier: { equal: true, fitting: "brass", drops: "level" } },
  // A glowing fabric COLUMN standing on the floor: the shade is the whole height (no neck, no base).
  // A round base with four sides is the square column the profile describes (a rect base reads no profile).
  16913: { size: { diameterCm: 35, heightCm: 125 }, profile: [[0.9, 0], [1, 0.02], [1, 1]] },
  // Cream-beige pleats, not saturated yellow.
  16915: { shades: [{ name: "שמנת", swatch: "#E3CFA0" }] },
  // The ברברה family: a tall white turned baluster under the shade — it was a thin stem with a knob.
  16914: BALUSTER_DRUM,
  16916: BALUSTER_LAMP,
  16917: BALUSTER_LAMP,
  16918: BALUSTER_DRUM,
  16921: BALUSTER_LAMP,
  16924: BALUSTER_LAMP,
  16925: BALUSTER_LAMP,
  16926: BALUSTER_LAMP,
  // A whitewashed carved baluster, a honey wooden ball, a raffia-wrapped column: the bases as seen.
  46369: { pieces: { base: { material: "wood", colour: "#E6DFD3" } } },
  46371: { pieces: { base: { material: "wood", colour: "#C9A06A" } } },
  46413: { pieces: { base: { material: "rattan", colour: "#D9C08A" } } },
  // VIANNA: a column of opal balls on a gold stem — the traced profile drew gold diamonds.
  46388: { profile: "globe", lamp: { stack: 4 }, pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" }, base: { material: "metal", colour: "#C9A24A" } } },
  // A blue-violet metallic shade on the crystal column.
  15640: { pieces: { shade: { material: "metal", colour: "#6A5A8A" } } },
  // A reflector dish on a tripod: the traced profile made a huge black polyhedron — a plain globe
  // until the app can turn a dish sideways.
  15642: { profile: "globe", style: "globe" },
  // Bead-lattice crystal wall shades are closed crystal, not a wire cage; the two-arm wall lamps have
  // two shades.
  15689: { pieces: { shade: { material: "crystal" } } },
  15690: { pieces: { shade: { material: "crystal" } } },
  15695: { pieces: { shade: { material: "crystal" } } },
  15767: { pieces: { shade: { material: "crystal" }, base: { material: "metal", colour: "#C9A24A" } } },
  // Tall floor lamps on WHITE turned balusters (chrome before): the giant Starck, the moss-shaded one
  // (its shade a closed green cone, never an open cage), the woven white column.
  15727: { pieces: { base: { material: "ceramic", colour: "#F4F2EE" } } },
  15737: { pieces: { shade: { material: "velvet", colour: "#5E8A3C" }, base: { material: "ceramic", colour: "#F4F2EE" } } },
  15741: { pieces: { base: { material: "rattan", colour: "#F4F2EE" } } },
  15691: { lamp: { heads: 2, mount: "wall" } },
  15692: { lamp: { heads: 2, mount: "wall" } },
  // Wall lamps: a gold shell at its real size; two candle arms with bare bulbs; a flat black coolie
  // over an Edison (it was a bare bulb on a block); ribbed and opal globes drawn SMOOTH (a traced
  // outline of seven points lathed as a polyhedron); a ribbed tube; a crystal cascade.
  16927: { size: { diameterCm: 30, heightCm: 35 } },
  16932: { lamp: { heads: 2, bare: true, mount: "wall" } },
  16935: { lamp: { mount: "wall", bare: false }, profile: [[0.12, 0], [0.12, 0.55], [0.08, 0.6], [1, 0.63], [0.9, 0.7], [0.35, 0.88], [0.2, 1]] },
  35400: { profile: "globe", glass: { relief: "ribbed", count: 40 } },
  43208: { profile: "globe" },
  46163: { profile: "globe" },
  46158: { glass: { relief: "ribbed", count: 36 } },
  46160: { pieces: { shade: { material: "crystal" } } },
  // The Moroccan stand's hanging lantern at its real size (its depth is the lantern's width).
  34988: { size: { widthCm: 110, depthCm: 30, heightCm: 180 } },
  // LEONARDO's cream and grey balls are glazed ceramic, not chrome.
  45484: { pieces: { base: { material: "ceramic", colour: "#EDE3CF" } } },
  45485: { pieces: { base: { material: "ceramic", colour: "#9A9A9A" } } },
  // A dark aubergine pleated shade (it came out lilac), a metallic gold drum, a drum of crystal strands.
  15568: { pieces: { shade: { colour: "#3A2A3F" }, base: { material: "metal", colour: "#C9A24A" } } },
  15648: { pieces: { shade: { material: "metal", colour: "#C9A24A" }, base: { material: "metal", colour: "#C9A24A" } } },
  15649: { pieces: { shade: { material: "crystal" }, base: { material: "metal" } } },
  // An open lattice dome; a fringe chandelier in cream; a bell of long raffia strands.
  34964: OPEN_RATTAN,
  46345: { lamp: { fringe: { lengthMm: 350, colour: "#EDE3CF" } } },
  46348: { profile: "dome", size: { diameterCm: 100, heightCm: 40 }, lamp: { fringe: { lengthMm: 600, colour: "#D9C08A" } } },
  // Mirrored "melt" globes hang in clusters of three and five, not one.
  42701: { arms: 3 },
  46191: { arms: 5 },
  // A dense crystal DIAMOND — a bead lattice widest in the middle: a cascade in the spindle silhouette.
  46168: { style: "prisms", profile: "spindle", chandelier: { tiers: 5, fitting: "chrome" } },
  // A small Maria Theresa with two rings of arms — one ring sat at the foot of a long bare column.
  46179: { chandelier: { tiers: 2 } },
  // Balls COVERED in crystal beads on a wire frame, a candle on top: the turned body in crystal.
  // A ball studded with crystal stones: hobnail relief on the turned body.
  15713: { style: "ring", material: "crystal", profile: [[0.4, 0], [0.82, 0.1], [1, 0.42], [0.88, 0.76], [0.52, 1]], pieces: { frame: { material: "crystal" } }, glass: { relief: "hobnail", count: 18 } },
  15715: { style: "ring", material: "crystal", profile: [[0.4, 0], [0.82, 0.1], [1, 0.42], [0.88, 0.76], [0.52, 1]], pieces: { frame: { material: "crystal" } }, glass: { relief: "hobnail", count: 18 } },
  // A FLAT scalloped metal shade (a coolie) — it was a deep dome.
  16685: { profile: [[0.06, 0], [1, 0.14], [0.96, 0.22], [0.32, 0.4], [0.26, 0.8], [0.3, 1]] },
  // A dense cascade of red wisteria is a HUNG FLOWER ARRANGEMENT with trailing strands, not a hoop
  // with greenery clumps (lib/scene/overhead.ts hangStrands).
  16687: { category: "flower-arrangements", style: "dome", fields: { stems: 400 }, arrangement: { trailMm: 700 }, shades: [{ name: "ויסטריה אדומה", swatch: "#B8304A" }] },
  // Scalloped domes with a long cream fringe — RIVAL came out a tall narrow cone, SOUL lost its fringe.
  // A small dome under which the fringe is the piece (the fringe hangs under the row's height).
  46337: { profile: "dome", size: { diameterCm: 70, heightCm: 28 }, lamp: { fringe: { lengthMm: 320, colour: "#EDE3CF" } } },
  46338: { lamp: { fringe: { lengthMm: 150, colour: "#EDE3CF" } } },
  // A wide shallow striped umbrella shade, not a metre-tall drum (its stripes are the gap).
  46010: { profile: "dome", size: { diameterCm: 110, heightCm: 50 } },
  // A WIDE pleated drum with a burgundy band, tassels and a bead fringe — it was a tall narrow cone.
  46177: { profile: "cylinder", size: { diameterCm: 70, heightCm: 50 }, lamp: { pleats: true, trim: "#6E1A2A", fringe: { lengthMm: 120, colour: "#EEF3F6" } } },
  // Little shades on every candle (ChandelierSpec.armShades, built in this pass).
  // AQUARIUM: Edison bulbs standing in clear glass tubes on two iron rings, no crystal.
  42313: { chandelier: { tiers: 2, crystals: "none", armShades: "tube" }, pieces: { shade: { material: "glass-clear" } } },
  34952: { chandelier: { armShades: "tube" }, pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" } } },
  15629: { chandelier: { armShades: true }, pieces: { shade: { material: "velvet", colour: "#EDE3CF" } } },
  15605: { chandelier: { armShades: true }, pieces: { shade: { material: "glass-tinted", colour: "#A3182A" } } },
  15607: { chandelier: { armShades: true }, pieces: { shade: { material: "glass-tinted", colour: "#A3182A" } } },
  46220: { chandelier: { armShades: true }, pieces: { shade: { material: "velvet", colour: "#F4F2EE" } } },
  15626: { chandelier: { tiers: 3, armShades: true }, pieces: { shade: { material: "metal", colour: "#F4F2EE" } } },
  17683: { chandelier: { tiers: 2, armShades: true }, pieces: { shade: { material: "metal", colour: "#1F1F1F" } } },
  34920: { chandelier: { armShades: true }, pieces: { shade: { material: "metal", colour: "#1F1F1F" } } },
};

/** Rows whose "wire frame" is the BASE (a tripod, a lattice stem) or whose shade is solid cloth or
 *  wicker under straps — a shade, never an open cage (the audit of 2026-11-25). */
const NOT_CAGED = new Set([15761, 41804, 38264, 15747, 15733, 15740, 46239, 46244, 15732, 16881, 34986, 45515, 15642, 15618]);

/** A fabric shade's top as a share of its bottom, from the supplier's figures ("קוטר תחתון: 80 /
 *  קוטר עליון: 60") or the classification's ("80 למטה, 60 למעלה"). */
function shadeTaper(src: Source | undefined, look: string): number | undefined {
  const bottom = Number(/קוטר תחתון:?\s*(\d+)/.exec(src?.short ?? "")?.[1] ?? /\((\d+) למטה/.exec(look)?.[1]);
  const top = Number(/קוטר עליון:?\s*(\d+)/.exec(src?.short ?? "")?.[1] ?? /(\d+) למעלה/.exec(look)?.[1]);
  return bottom > 0 && top > 0 ? Math.min(1, top / bottom) : undefined;
}

function productOf(c0: Classified): ProductDef {
  const c: Classified = { ...c0, ...AUDIT[c0.id], chandelier: AUDIT[c0.id]?.chandelier ?? c0.chandelier };
  const src = SOURCE.get(c.id);
  if (!src) throw new Error(`sami: classified ${c.id} has no source row`);
  const round = c.size.diameterCm !== undefined;
  const mm = (cm: number | undefined) => Math.round((cm ?? 0) * 10);
  // Round 3 (the supplier gaps): open frames, bare bulbs, clouds — for the two pictures that build them,
  // a hanging pendant and a lamp's shade.
  const all = [...c.gaps, ...(c.newGaps ?? [])];
  const pendant = c.category === "chandeliers" && c.style === "pendants";
  const shaded = pendant || c.category === "lamps";
  const caged = shaded && !NOT_CAGED.has(c.id) && (all.includes("light-wire-frame") || all.includes("light-open-natural") || (all.includes("light-bare-bulb") && /כלוב/.test(c.look)));
  const cageMaterial: MaterialName = all.includes("light-open-natural") ? (/עץ/.test(c.look) && !/במבוק|קש|ראטן|חבל|יוטה/.test(c.look) ? "wood" : "rattan") : c.material === "rattan" || c.material === "wood" || c.material === "metal" ? c.material : "metal";
  // A pendant whose bulb IS the design: bare (the glass is the bulb) unless it is caged or a globe of
  // glass round an Edison (which the pendant always built).
  const bare = pendant && all.includes("light-bare-bulb") && !caged && /חשופ|ליבון|פחם/.test(c.look) && !/זכוכית/.test(c.look) && !(c.material && !/glass|crystal|mirror|acrylic/.test(c.material));
  const cloud = pendant && all.includes("light-cords") && /מובייל|ענן|בגבהים שונים|באורכים שונים/.test(c.look);
  // A FABRIC shade hung on its cord is a lampshade — open below and on top, its sides straight from
  // the supplier's bottom diameter to its top one — never the glass pendant's closed cone (a pointed
  // hat) or its closed cylinder (the audit of 2026-11-25).
  const fabricShade = pendant && c.material === "velvet" && (c.profile === "cone" || c.profile === "cylinder");
  const taper = fabricShade ? (c.profile === "cylinder" ? 1 : (shadeTaper(src, c.look) ?? 0.72)) : undefined;
  const revolve = bare
    ? /צינור/.test(c.look)
      ? PENDANT_GLASS.tube
      : /גלובוס/.test(c.look)
        ? PENDANT_GLASS.globe
        : PENDANT_GLASS.edison
    : taper !== undefined
      ? [
          { r: 1, z: 0 },
          { r: taper, z: 1 },
        ]
      : profileOf(c);
  const spec0 = c.category === "chandeliers" && c.chandelier && Object.keys(c.chandelier).length ? c.chandelier : undefined;
  const spec = bare || cloud ? { ...(spec0 ?? {}), ...(bare ? { bare: true } : {}), ...(cloud ? { drops: "cloud" } : {}) } : spec0;
  // A candle piece's guards, drops and stepped arms are the candle spec now (lib/catalog/candles.ts,
  // bug round E) — read off what the classification saw, and no longer gaps.
  const candleGaps = ["candle-guards", "candle-drops", "candle-tiers"];
  const candles0 =
    c.category === "candlesticks" && c.gaps.some((g) => candleGaps.includes(g))
      ? {
          ...(c.gaps.includes("candle-guards") ? { guard: /טוליפ|צבעוני|tulip/i.test(c.look) ? "tulip" : "cylinder" } : {}),
          ...(c.gaps.includes("candle-drops") ? { drops: "full" } : {}),
          ...(c.gaps.includes("candle-tiers") ? { heights: "stepped" } : {}),
        }
      : undefined;
  // The audit's candle fields over the rules' (a `null` takes a field away — the hurricane a photo
  // does not show).
  const candles1 = AUDIT[c.id]?.candles ? Object.fromEntries(Object.entries({ ...(candles0 ?? {}), ...AUDIT[c.id].candles }).filter(([, v]) => v !== null)) : candles0;
  const candles = candles1 && Object.keys(candles1).length ? candles1 : undefined;
  // A chandelier's material is its FRAME (lib/scene/overhead.ts frameMaterial, bug round D): a gold
  // empire hung with crystal is a metal frame — its crystal is the spec's. A Maria Theresa's arms
  // really are glass, so it keeps its crystal, in its shade.
  const metalShade = /זהב|כסף|ניקל|פליז|ברונז|כרום|נחושת|שחור|ענתיק|רוז|גולד|gold|silver|brass|chrome|black|bronze/i;
  const frame =
    c.category === "chandeliers" && c.style !== "pendants" && /crystal|glass/.test(c.material ?? "") && metalShade.test(c.shades[0]?.name ?? "") && !/מריה תרזה/.test(c.name)
      ? "metal"
      : c.material;
  // A pendant's shade in what the photograph shows it made of (lib/catalog/pieces.ts — the supplier
  // gaps round 1): straw, linen, metal, wood, concrete. Glass is read off the shade's name, as before.
  const shadeNotGlass = c.category === "chandeliers" && (c.style === "pendants" || c.style === "drums") && !!c.material && !/glass|crystal|mirror|acrylic/.test(c.material);
  // A lamp's base as its description says it ("רגל שמנת מחורטת", "בסיס קרמיקה כחול").
  const base = c.category === "lamps" ? lampBaseOf(c.look) : undefined;
  // A lamp whose colour names its METAL (זהב, כסף) has a shade of another colour, as the description
  // says it ("אהיל תוף מקטיפה בורדו", "אהיל מתרחב לבן") — the audit of 2026-11-25: a burgundy drum
  // came out gold.
  const shadeWords = /אהיל([^,;:]*)/.exec(c.look)?.[1] ?? "";
  const METAL_SWATCH = new Set(["#C9A24A", "#C0C4C8", "#8C6A3F", "#B87333"]);
  const lampShadeColour = c.category === "lamps" && METAL_SWATCH.has(colourIn(c.shades[0]?.name ?? "") ?? "") ? colourIn(shadeWords) : undefined;
  // Maria Theresa's arms are glass — clear, or in the shade's tint.
  const glassArms = c.category === "chandeliers" && /מריה תרזה|זרועות זכוכית|זרועות קריסטל/.test(`${c.name} ${c.look}`);
  // A caged bulb is seen THROUGH its cage — the cage is the shade; never a bare bulb with no shade
  // (the audit of 2026-11-25: "נורת אדיסון חשופה" inside a wire cage lost the cage).
  const lampSpec0 = lampSpecOfLook(c, all);
  const lampSpec1 = caged && lampSpec0?.bare ? (({ bare: _bare, ...rest }) => (Object.keys(rest).length ? rest : undefined))(lampSpec0) : lampSpec0;
  // A TRACED outline already draws the totem's balls one above the other — a stack on top of it
  // repeated the whole outline (the audit of 2026-11-25: three balls became nine thin discs).
  const lampSpec2 = Array.isArray(c.profile) && lampSpec1?.stack ? (({ stack: _stack, ...rest }) => (Object.keys(rest).length ? rest : undefined))(lampSpec1) : lampSpec1;
  const lampSpec = AUDIT[c.id]?.lamp ? { ...(lampSpec2 ?? {}), ...AUDIT[c.id].lamp } : lampSpec2;
  // Special glass the relief can say (lib/catalog/glass.ts): prismatic / holophane ribs, cut crystal,
  // an iridescent lustre. Tiffany, mosaic and blown glass are not built.
  const glassSpec =
    AUDIT[c.id]?.glass ??
    (all.includes("light-glass-kinds")
      ? /מחורצ|פריזמטית|הולופן/.test(c.look)
        ? { relief: "ribbed", count: 40 }
        : /חתוך/.test(c.look)
          ? { relief: "cut" }
          : /אירידסנט/.test(c.look)
            ? { lustre: true }
            : undefined
      : undefined);
  // Its "crystal" in what it really is (the supplier gaps round 8, read through the crystal PIECE):
  // metal chains, wooden beads, frosted glass leaves and rods, black jet drops, amber crystal.
  const kinded = c.category === "chandeliers" && all.includes("light-crystal-kinds");
  const crystalPiece = kinded
    ? /חרוזי עץ/.test(c.look)
      ? { material: "wood" as MaterialName, colour: /חום/.test(c.look) ? "#6B4A2E" : "#B98C5E" }
      : /שרשראות מתכת|שרשראות כרום|משרשראות|שרשראות\/מוטות כרום|צינורות מתכת|מוטות זהב/.test(c.look)
        ? { material: "metal" as MaterialName, ...(colourIn(c.look) ? { colour: colourIn(c.look) } : {}) }
        : /חלבית/.test(c.look)
          ? { material: "glass-frosted" as MaterialName }
          : /שחור/.test(c.look) && /טיפות|קריסטל/.test(c.look) && !/שקופ/.test(c.look)
            ? { colour: "#1F1F1F" }
            : /ענבר/.test(c.look)
              ? { colour: "#D9A650" }
              : undefined
    : undefined;
  // A Maria Theresa in tinted glass (black, red, blue) is tinted all over — its drops and strands too,
  // which the room cuts in clear crystal unless told (the audit of 2026-11-25: the red one was white).
  const tintedCrystal = c.category === "chandeliers" && c.material === "glass-tinted" && c.style === "arms" && c.shades[0] ? { colour: c.shades[0].swatch } : undefined;
  const pieces: PieceLooksDef = {
    ...(shadeNotGlass ? { shade: { material: c.material! } } : {}),
    ...(lampShadeColour && lampShadeColour !== c.shades[0]?.swatch ? { shade: { colour: lampShadeColour } } : {}),
    ...(caged ? { shade: { material: cageMaterial, open: true } } : {}),
    ...(crystalPiece ? { crystal: crystalPiece } : tintedCrystal ? { crystal: tintedCrystal } : {}),
    ...(base ? { base } : {}),
    ...(glassArms ? { arms: { material: c.material === "glass-tinted" ? "glass-tinted" : "glass-clear" } } : {}),
    // What the eye said about a row's pieces wins over every rule above (the hard pass of 2026-11-26).
    ...(AUDIT[c.id]?.pieces ?? {}),
  };
  /** Gaps the supplier gaps round 1 closed (2026-11-25): a pendant's shade in its own material, a
   *  lamp's glass shade, a Maria Theresa's glass arms (still missing: the little shades on them). */
  const L = lampSpec ?? {};
  const closed = (g: string) =>
    (g === "light-square" && !!L.sides) ||
    (g === "light-shade-trim" && (!!L.fringe || !!L.trim)) ||
    (g === "light-shade-fabric" && !!L.pleats) ||
    (g === "light-wall" && L.mount === "wall") ||
    (g === "light-off-axis" && (!!L.heads || !!L.arms)) ||
    (g === "light-stacked" && (!!L.stack || Array.isArray(c.profile))) ||
    (g === "light-bare-bulb" && !!L.bare) ||
    (g === "light-crystal-kinds" && !!crystalPiece) ||
    (g === "light-glass-kinds" && !!glassSpec) ||
    // Straw and rattan are WOVEN now (a basket weave — lib/scene/materials.ts, round 5).
    g === "light-straw" ||
    (caged && (g === "light-wire-frame" || g === "light-open-natural" || g === "light-bare-bulb")) ||
    (bare && g === "light-bare-bulb") ||
    (pendant && g === "light-bare-bulb" && /זכוכית/.test(c.look) && !/חשופ/.test(c.look)) ||
    (cloud && g === "light-cords") ||
    g === "light-cordless" || g === "light-pendant-shade" || g === "light-lamp-glass" || (candles && candleGaps.includes(g)) || (base && g === "light-base-material") || (glassArms && g === "light-candle-arms" && !/אהילונ|אהילים קטנים|אהיל קטן/.test(c.look));
  const appearance: AppearanceDef = {
    ...(candles ? { candles } : {}),
    shape: round ? "circle" : "rect",
    content: "none",
    ...(c.style ? { symbolStyle: c.style } : {}),
    ...(revolve ? { revolve } : {}),
    ...(frame ? { material: shadeNotGlass && c.style === "drums" ? "metal" : frame } : {}),
    ...(spec ? { chandelier: spec as AppearanceDef["chandelier"] } : {}),
    ...(Object.keys(pieces).length ? { pieces } : {}),
    ...(lampSpec ? { lamp: lampSpec } : {}),
    ...(glassSpec ? { glass: glassSpec as AppearanceDef["glass"] } : {}),
    ...(AUDIT[c.id]?.arrangement ? { arrangement: AUDIT[c.id].arrangement as AppearanceDef["arrangement"] } : {}),
  };
  const text = [src.short, src.full].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return {
    key: String(c.id),
    name: c.name,
    category: c.category,
    layer: c.layer,
    dimensions: round ? { diameterMm: mm(c.size.diameterCm), heightMm: mm(c.size.heightCm) } : { widthMm: mm(c.size.widthCm), depthMm: mm(c.size.depthCm), heightMm: mm(c.size.heightCm) },
    ...(c.arms && (c.category === "chandeliers" || c.category === "candlesticks") ? { categoryFields: { arms: c.arms } } : AUDIT[c.id]?.fields ? { categoryFields: AUDIT[c.id].fields } : {}),
    appearance,
    spec: [c.look, text, c.estimated ? "מידות משוערות (הספק לא פרסם מידות)" : "", src.code ? `קוד ${src.code}` : "", `${src.cats.join(" / ")}`, pageUrl(c.id)].filter(Boolean).join(" · "),
    tags: tagsOf(c),
    shades: c.shades.map((s, i) => ({
      key: `s${i}`,
      name: s.name,
      swatch: s.swatch,
      ...(i === 0 && src.main ? { photo: src.main } : {}),
      ...(s.material ? { material: s.material } : {}),
      // A shade in TINTED glass tints the chandelier's crystal in that shade only (the audit of
      // 2026-11-25: GOLD ELIS's amber rods came out clear; its silver shade stays clear).
      ...(c.category === "chandeliers" && c.style !== "pendants" && s.material === "glass-tinted" && !crystalPiece ? { pieces: { crystal: { colour: s.swatch } } } : {}),
    })),
    stockKind: "owned",
    estimated: c.estimated,
    // A cordless lamp looks like any table lamp — the classification noted it, but nothing is missing.
    gaps: [...new Set([...c.gaps.filter((g) => !closed(g)), ...(c.estimated ? ["sizes-estimated"] : []), ...(c.newGaps ?? []).filter((g) => !closed(g))])],
  };
}

const products: ProductDef[] = CLASSIFIED.filter((c) => c.category !== "skip").map(productOf);

export const SAMI: SupplierDef = {
  key: "sami",
  domain: "samilamp.co.il",
  name: "סמי שנדליר — פתרונות עיצוב בתאורה",
  profile: {
    phone: "052-5954457",
    email: "",
    address: "אליהו איתן 16, ראשון לציון",
    instagram: "sami_chandeliers",
  },
  login: { email: "sami@samilamp.dev", password: "sami-lamp-2026", name: "סמי שנדליר (dev)" },
  products,
};

/** The catalogue's products that are not in the data (neither a row nor deliberately skipped). */
export function samiCoverage(): string[] {
  const done = new Set(CLASSIFIED.map((c) => c.id));
  return [...SOURCE.keys()].filter((id) => !done.has(id)).map(String);
}

/** Products deliberately left out, with why. */
export const SAMI_SKIPPED = CLASSIFIED.filter((c) => c.category === "skip").map((c) => ({ id: c.id, name: c.name, why: c.look }));
