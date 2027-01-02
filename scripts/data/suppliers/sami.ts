// סמי שנדליר (samilamp.co.il), Rishon LeZion — event lighting: crystal chandeliers, pendants and
// hanging shades, Moroccan lanterns, table, cordless, floor and wall lamps. Their catalogue (12
// departments, read 2026-11-21/22) is sami-source.json; every product's photograph was looked at and
// mapped onto the app's vocabulary (style, counts, the chandelier spec, the silhouette, the material,
// the shades) in sami-classified.json — with what the app cannot show of it as gaps.
import { TRACED_LAMP_IDS } from "@/lib/scene/traced-lamps";
import { LAMP_TRACES } from "./lamp-traces";
import type { RevolvePoint } from "@/lib/catalog/types";
import { CHANDELIER_PROFILES, PENDANT_GLASS } from "@/lib/catalog/chandelier";
import type { LampForm } from "@/lib/catalog/lamp";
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

type AuditEntry = Partial<Classified> & { /** A fabric shade's top over its bottom as the PHOTOGRAPH shows it, over the supplier's figures (shadeTaper). */ taper?: number; fields?: Record<string, number | string>; pieces?: PieceLooksDef; lamp?: Record<string, unknown>; candles?: Record<string, unknown>; glass?: Record<string, unknown>; arrangement?: Record<string, unknown> };
const AUDIT: Record<number, AuditEntry> = {
  // A cube pergola (four posts and beams, dressed on site) — a pergola, open on top; as "אחר" it
  // was a solid block 3 × 3 × 2.6 m the camera stood inside. Its posts meet the beams in WHITE
  // connectors (Ravid's SRV1 note, 2026-12-27 — lib/scene/floor-kinds.ts PERGOLA_CONNECTOR_FIELD).
  41807: { category: "pergolas", style: "none", layer: "floor", fields: { postMm: 100, connectors: "#F4F2EE" } },
  // A tree of warm-white LEDs — a blossom tree in its warm white; as "אחר" a brown block 3.5 m high.
  15703: { category: "trees", style: "blossom", layer: "floor", lamp: { form: "led-tree" } },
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
  46246: { category: "lamps", style: "empire", layer: "floor", arms: null, material: "crystal", lamp: { heads: 13 }, pieces: { shade: { colour: "#3D4C7D" }, base: { material: "crystal" } } },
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
  46344: { style: "prisms", chandelier: { tiers: 1, strands: 48, fitting: "brass" }, pieces: { crystal: { material: "wood", colour: "#5A3216" } } },
  // Fields of THIN gold / chrome tubes at different lengths — the glass is the tube, many of them,
  // a cloud of drops; one came out as fat drums, the other as a single chrome bit.
  34904: { arms: 36, profile: "tube", chandelier: { fitting: "brass", equal: true, drops: "cloud" }, pieces: { shade: { material: "metal", colour: "#C9A24A" } } },
  34905: { arms: 24, profile: "tube", chandelier: { fitting: "chrome", equal: true, drops: "cloud" }, size: { diameterCm: 120, heightCm: 150 } },
  // Three tiers of long rope fringe round thin rings — bare drums before the drums style read a fringe.
  42699: { lamp: { fringe: { lengthMm: 400, colour: "#EDE3CF" } } },
  // A wide bell-shaped cage of white bamboo canes — it was a bare hoop on cables.
  46184: { style: "pendants", arms: 1, profile: "bell", pieces: { shade: { material: "wood", colour: "#F4F2EE", open: true } } },
  // A RECTANGULAR canopy of champagne chains (like the chrome one, 46186) — it was a round basket.
  46187: { style: "linear", chandelier: { crystals: "strands", fitting: "brass" } },
  // Vertical totems of opal balls / drums on ONE cord — they hung as separate tiny bulbs.
  46363: { arms: 1, profile: "globe", lamp: { stack: 3 }, chandelier: { fitting: "brass" } },
  46364: { arms: 1, profile: "cylinder", lamp: { stack: 5 }, chandelier: { fitting: "brass" } },
  // Swags of big opal beads between ceiling points: a hoop with garlands of frosted beads is the
  // nearest build — it was an arms chandelier with candles, from no style at all.
  46366: { style: "hoop", chandelier: { tiers: 1, crystals: "garlands", fitting: "brass" } },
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
  34952: { chandelier: { armShades: "tube" }, pieces: { shade: { material: "velvet", colour: "#EBDDC2" } } },
  15629: { chandelier: { armShades: true }, pieces: { shade: { material: "velvet", colour: "#EDE3CF" } } },
  15605: { chandelier: { armShades: true }, pieces: { shade: { material: "glass-tinted", colour: "#A3182A" } } },
  15607: { chandelier: { armShades: true }, pieces: { shade: { material: "glass-tinted", colour: "#A3182A" } } },
  46220: { chandelier: { armShades: true }, pieces: { shade: { material: "velvet", colour: "#F4F2EE" } } },
  15626: { chandelier: { tiers: 3, armShades: true }, pieces: { shade: { material: "metal", colour: "#F4F2EE" } } },
  17683: { chandelier: { tiers: 2, armShades: true }, pieces: { shade: { material: "metal", colour: "#1F1F1F" } } },
  34920: { chandelier: { armShades: true }, pieces: { shade: { material: "metal", colour: "#1F1F1F" } } },
};

// Reusable turned-lamp profiles (tall slender base ~58% H, wide shallow shade ~36% H)
const TALL_BALUSTER_EMPIRE: [number, number][] = [[0.44, 0], [0.44, 0.04], [0.22, 0.09], [0.28, 0.2], [0.14, 0.34], [0.22, 0.46], [0.12, 0.56], [0.1, 0.62], [1, 0.63], [0.64, 1]];
/** The ברברה table lamp (16917), traced from its photo (wave 2 2026-12-28): r of the shade's bottom radius,
 *  z of the height — a domed foot, a slender stem to a low bulb, two rings, an egg, a collar, a cup, the
 *  brass neck; the empire shade from 0.57 up (its top 0.69 of its bottom). */
const BARBARA_TABLE: [number, number][] = [[0.35, 0], [0.35, 0.02], [0.322, 0.031], [0.26, 0.048], [0.184, 0.07], [0.129, 0.092], [0.098, 0.114], [0.083, 0.142], [0.083, 0.186], [0.092, 0.23], [0.101, 0.269], [0.092, 0.291], [0.08, 0.3], [0.101, 0.31], [0.08, 0.32], [0.095, 0.33], [0.077, 0.34], [0.092, 0.363], [0.107, 0.396], [0.107, 0.424], [0.092, 0.452], [0.071, 0.474], [0.067, 0.487], [0.095, 0.498], [0.074, 0.509], [0.117, 0.523], [0.123, 0.534], [0.04, 0.538], [0.035, 0.57], [1, 0.57], [0.69, 1]];
const TALL_BALUSTER_DRUM: [number, number][] = [[0.44, 0], [0.44, 0.04], [0.22, 0.09], [0.28, 0.2], [0.14, 0.34], [0.22, 0.46], [0.12, 0.56], [0.1, 0.62], [1, 0.63], [1, 1]];
const TALL_BALUSTER_BELL: [number, number][] = [[0.44, 0], [0.44, 0.04], [0.2, 0.1], [0.24, 0.26], [0.14, 0.42], [0.2, 0.52], [0.1, 0.58], [1, 0.59], [0.76, 0.72], [0.54, 0.88], [0.4, 1]];
const WIDE_JAR_COOLIE: [number, number][] = [[0.42, 0], [0.68, 0.12], [0.78, 0.32], [0.66, 0.5], [0.34, 0.58], [0.32, 0.64], [1, 0.66], [0.58, 1]];
const SLIM_COLUMN_DRUM: [number, number][] = [[0.42, 0], [0.42, 0.04], [0.14, 0.1], [0.12, 0.62], [1, 0.64], [1, 1]];
const SLIM_COLUMN_EMPIRE: [number, number][] = [[0.44, 0], [0.44, 0.04], [0.14, 0.1], [0.12, 0.62], [1, 0.64], [0.62, 1]];

/** Full 2026-12 QA visual parity overrides across all 457 Sami products (lamps, wall sconces, chandeliers, pendants, candlesticks & specialty). */
const QA_OVERRIDES: Record<number, AuditEntry> = {
  // ── LAMPS & WALL SCONCES: BESPOKE FORMS (49 forms + antique-mirror + mirror-sphere-floor) ─────
  34989: { lamp: { form: "double-empire" } },
  16703: { lamp: { form: "gooseneck-globes" } },
  15642: { lamp: { form: "fortuny-tripod" }, pieces: { shade: { material: "velvet", colour: "#1F1F1F" } } },
  34987: { lamp: { form: "palm-tree" } },
  15769: { lamp: { form: "antler-sconce", mount: "wall" } },
  15744: { lamp: { form: "antler-floor" } },
  40247: { lamp: { form: "mannequin-leg" } },
  16698: { category: "lamps", layer: "floor", style: null, lamp: { form: "bulb-wall", heads: 11 } },
  15693: { category: "lamps", layer: "floor", style: null, lamp: { form: "antique-mirror" } },
  38082: { category: "lamps", layer: "floor", style: "globe", lamp: { form: "mirror-sphere-floor" } },
  16695: { lamp: { form: "wire-pyramid" } },
  16696: { lamp: { form: "wire-pyramid", variant: "diamond" } },
  16697: { lamp: { form: "industrial-tower" } },
  16711: { lamp: { form: "industrial-tower" } },
  15563: { lamp: { form: "laser-scrolls", variant: "zebra" } },
  15638: { lamp: { form: "laser-scrolls" } },
  15725: { lamp: { form: "laser-scrolls", variant: "gold" } },
  46245: { lamp: { form: "double-rod-bridge" } },
  45495: { lamp: { form: "stacked-discs" } },
  46380: { lamp: { form: "oval-cylinder" } },
  46376: { lamp: { form: "double-drum" } },
  46377: { lamp: { form: "hanging-arm" } },
  45470: { lamp: { form: "ebony-block" } },
  16716: { lamp: { form: "side-diamond" } },
  46248: { lamp: { form: "shepherd-twin" } },
  15652: { lamp: { form: "shepherd-twin", variant: "tiffany" } },
  46246: { lamp: { form: "standing-chandelier", heads: 13 } },
  16701: { lamp: { form: "street-post", variant: "five" } },
  15742: { lamp: { form: "street-post" } },
  15641: { lamp: { form: "street-post", variant: "parisian" } },
  46247: { lamp: { form: "street-post", variant: "single" } },
  16700: { lamp: { form: "street-post", variant: "cobra" } },
  46388: { lamp: { form: "vianna-totem" } },
  45497: { lamp: { form: "glass-rods-base" } },
  15732: { lamp: { form: "open-cone-rings" } },
  46244: { lamp: { form: "open-cone-rings", variant: "eiffel" } },
  15640: { lamp: { form: "crystal-column" } },
  16715: { lamp: { form: "table-birdcage" } },
  34988: { lamp: { form: "moroccan-stand" } },
  34986: { lamp: { form: "branching-tripod" } },
  15766: { lamp: { form: "feather-drum" } },
  15649: { lamp: { form: "crystal-drum-lamp" } },
  16704: { lamp: { form: "garden-bollard" } },
  34985: { lamp: { form: "rope-arc" } },
  35432: { lamp: { form: "rope-arc", variant: "gold-candy" } },
  15644: { lamp: { form: "rope-arc", variant: "arco" } },
  16921: { size: { diameterCm: 75, heightCm: 130 }, lamp: { form: "tiered-rings-lamp" } },
  34991: { lamp: { form: "tiered-rings-lamp", variant: "dark" } },
  16699: { lamp: { form: "square-wood-lamp" } },
  16864: { lamp: { form: "wire-cage-lamp", variant: "samantha" } },
  16865: { lamp: { form: "wire-cage-lamp", variant: "fox" } },
  16868: { lamp: { form: "wire-cage-lamp", variant: "rafael" } },
  16869: { lamp: { form: "wire-cage-lamp", variant: "lopez" } },
  16881: { lamp: { form: "wire-cage-lamp", variant: "spiral" } },
  16906: { lamp: { form: "pillar-column" } },
  16913: { size: { widthCm: 35, depthCm: 35, heightCm: 125 }, lamp: { form: "pillar-column", variant: "square" } },
  46235: { lamp: { form: "turkish-mosaic" } },
  16870: { lamp: { form: "brasserie-table" } },
  // Wall sconces
  46164: { lamp: { form: "wall-frame", mount: "wall" } },
  46160: { lamp: { form: "wall-waterfall", mount: "wall" } },
  15689: { lamp: { form: "wall-swarovski-lattice", mount: "wall" } },
  15690: { lamp: { form: "wall-swarovski-lattice", variant: "silver", mount: "wall" } },
  15767: { lamp: { form: "wall-jewelled", mount: "wall" } },
  15695: { lamp: { form: "wall-jewelled", variant: "swarovski-ball", mount: "wall" } },
  16930: { lamp: { form: "wall-coach", mount: "wall" } },
  16931: { lamp: { form: "wall-coach", variant: "black", mount: "wall" } },
  16932: { lamp: { form: "wall-candelabra", variant: "white-c", mount: "wall" } },
  15692: { lamp: { form: "wall-candelabra", variant: "black-c", mount: "wall" } },
  15691: { lamp: { form: "wall-candelabra", mount: "wall" } },
  46158: { lamp: { form: "wall-half-rods", mount: "wall" } },
  46165: { lamp: { form: "wall-half-rods", variant: "riva-wall", mount: "wall" } },
  46162: { lamp: { form: "wall-moroccan", mount: "wall" } },
  46163: { lamp: { form: "wall-globe-stem", variant: "opal", mount: "wall" } },
  43208: { lamp: { form: "wall-globe-stem", mount: "wall" } },
  16933: { lamp: { form: "wall-linestra", mount: "wall" } },
  16935: { lamp: { form: "wall-coolie", mount: "wall" } },
  16934: { lamp: { form: "wall-coolie", variant: "sample", mount: "wall" } },
  16928: { lamp: { form: "wall-coolie", variant: "shelter", mount: "wall" } },
  16929: { lamp: { form: "wall-coolie", variant: "binchi", mount: "wall" } },
  35400: { lamp: { form: "wall-coolie", variant: "brasserie", mount: "wall" } },
  16927: { size: { diameterCm: 30, heightCm: 60 }, lamp: { form: "wall-coolie", variant: "conch", mount: "wall" } },

  // ── STANDARD FLOOR, TABLE & CORDLESS LAMPS (PROFILES, PLINTHS, HANDLES, RELIEFS, STRIPES) ────
  15750: { lamp: { pleats: true, plinth: { shape: "square", colour: "#F4F2EE", wFrac: 3 }, glow: true }, pieces: { base: { material: "ceramic", colour: "#F4F2EE" } } },
  15747: { profile: [[0.14, 0], [0.14, 0.58], [1, 0.6], [1, 1]], lamp: { base: "tripod", glow: true }, pieces: { shade: { material: "velvet", colour: "#F4F2EE" }, base: { material: "metal", colour: "#1F1F1F" } } },
  46239: { profile: [[0.14, 0], [0.14, 0.72], [1, 0.74], [1, 1]], lamp: { base: "tripod", glow: true }, pieces: { shade: { material: "velvet", colour: "#38302C" }, base: { material: "metal", colour: "#C9A24A" } } },
  15740: { profile: [[0.14, 0], [0.14, 0.72], [1, 0.74], [1, 1]], lamp: { base: "tripod", glow: true }, pieces: { shade: { material: "velvet", colour: "#F4F2EE" }, base: { material: "metal", colour: "#F4F2EE" } } },
  15733: { profile: [[0.14, 0], [0.14, 0.72], [1, 0.74], [1, 1]], lamp: { base: "tripod", glow: true }, pieces: { shade: { material: "velvet", colour: "#1F1F1F" }, base: { material: "metal", colour: "#303236" } } },
  // Wave 2 2026-12-28 (Ravid: "the bottom and the body connection need to be sharper, not continuous"):
  // the cone stands on its wooden disc with a STEP — the disc's flat top, then the column 0.6 of the
  // disc's width straight up (the tiny segments keep the shading's corner sharp too); and no metal
  // plinth under it, which the photo does not have — one wooden disc. Wave 2b ("the wood mark on the leg
  // is missing"): the pine's grain drawn on the leg (LampSpec.baseGrain, solid timber, its bold figure).
  45499: { profile: [[0.48, 0], [0.48, 0.04], [0.475, 0.04], [0.295, 0.04], [0.29, 0.041], [0.2, 0.58], [0.16, 0.62], [1, 0.64], [0.68, 1]], lamp: { glow: true, baseGrain: "figured" }, pieces: { base: { material: "wood", colour: "#C8A474" } } },
  15646: { lamp: { pleats: true, baseRelief: "fluted", plinth: { shape: "round", colour: "#1F1F1F", wFrac: 1.18 }, glow: true }, pieces: { base: { material: "metal", colour: "#C9A24A" } } },
  15724: { profile: SLIM_COLUMN_EMPIRE, lamp: { glow: true } },
  15634: { profile: SLIM_COLUMN_EMPIRE, lamp: { pleats: true, plinth: { shape: "claw", colour: "#1F1F1F" }, glow: true } },
  46390: { pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" }, base: { material: "metal", colour: "#1F1F1F" } } },
  46389: { pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" }, base: { material: "ceramic", colour: "#F4F2EE" } } },
  16916: { size: { diameterCm: 40, heightCm: 100 }, profile: TALL_BALUSTER_EMPIRE, lamp: { shadeKind: "smocked", glow: true }, pieces: { base: { material: "ceramic", colour: "#F4F2EE" } } },
  // ברברה table lamp — wave 2 2026-12-28 (Ravid: "the base and the lamp dosnt match the pattern - and the
  // body is rude"): its own turned body traced from the photo (a domed foot, a slender stem swelling to a
  // low bulb, two turned rings, an egg, a collar and a cup, the brass fitting) and its shade in SMOCKED
  // pleats — vertical pleats pinched into V's — not the quilted diamonds.
  16917: { profile: BARBARA_TABLE, lamp: { shadeKind: "smocked-pleats", neck: { colour: "#C9A24A" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#EFE2D4" }, base: { material: "ceramic", colour: "#F4F2EE" } } },
  16914: { lamp: { trim: "#F4F2EE", glow: true }, pieces: { shade: { material: "velvet", colour: "#B8B6B2" }, base: { material: "ceramic", colour: "#F4F2EE" } } },
  16918: { lamp: { ribs: { count: 26, colour: "#1F1F1F", widthMm: 8 }, trim: "#D0D5DC", glow: true }, pieces: { shade: { material: "velvet", colour: "#F4EFE6" }, base: { material: "ceramic", colour: "#F4F2EE" } } },
  16924: { size: { diameterCm: 40, heightCm: 78 }, lamp: { sides: 4, pleats: true, plinth: { shape: "claw", colour: "#F4F2EE" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#F4F2EE" } } },
  16926: { size: { diameterCm: 45, heightCm: 70 }, lamp: { ribs: { count: 8, colour: "#A67C46" }, plinth: { shape: "claw", colour: "#E8E2D6" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#D8B682" }, base: { material: "ceramic", colour: "#EAE4D8" } } },
  16925: { size: { diameterCm: 45, heightCm: 70 }, lamp: { ribs: { count: 8, colour: "#DDD6C8" }, plinth: { shape: "claw", colour: "#E8E2D6" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#F4F0E8" }, base: { material: "ceramic", colour: "#EAE4D8" } } },
  15741: { profile: [[0.46, 0], [0.46, 0.04], [0.34, 0.08], [0.3, 0.62], [1, 0.64], [0.72, 1]], lamp: { baseRelief: "ribbed", glow: true }, pieces: { base: { material: "rattan", colour: "#F0ECE4" } } },
  15643: { profile: SLIM_COLUMN_DRUM, lamp: { pleats: true, pleatDepth: 7, glow: true } },
  15749: { lamp: { pleats: true, pleatDepth: 6, glow: true }, pieces: { shade: { material: "velvet", colour: "#F6F3EC" }, base: { material: "metal", colour: "#C9A24A" } } },
  15737: { profile: TALL_BALUSTER_EMPIRE, lamp: { shadeKind: "vertical-slats", baseRelief: "fluted", glow: true }, pieces: { shade: { material: "rattan", colour: "#567F38" }, base: { material: "ceramic", colour: "#F4F2EE" } } },
  15727: { lamp: { ribs: { count: 8, colour: "#DDD8CE" }, baseRelief: "fluted", glow: true }, pieces: { base: { material: "ceramic", colour: "#F4F2EE" } } },
  15633: { lamp: { plinth: { shape: "square", colour: "#F4F2EE", wFrac: 1.8 }, glow: true }, pieces: { base: { material: "ceramic", colour: "#F4F2EE" } } },
  38257: { profile: [[0.56, 0], [0.44, 0.08], [1, 0.24], [0.92, 0.4], [0.68, 0.44], [0.7, 0.92], [0.22, 1]], lamp: { glow: true }, pieces: { shade: { material: "rattan", colour: "#C9A66B", open: true }, base: { material: "rattan", colour: "#B89054" } } },
  45490: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { base: { material: "ceramic", colour: "#2A7278" } } },
  45477: { lamp: { plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#6A6848" } } },
  45478: { lamp: { plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#5C4B38" } } },
  46744: { profile: [[0.42, 0], [0.42, 0.04], [0.16, 0.1], [0.22, 0.26], [0.14, 0.42], [0.2, 0.52], [1, 0.54], [0.94, 0.72], [0.68, 0.9], [0.18, 1]], lamp: { ribs: { count: 8, colour: "#C9A24A", widthMm: 5 }, scallop: { count: 8, depthMm: 16, colour: "#C9A24A" }, glow: true }, pieces: { shade: { material: "glass-frosted", colour: "#F4EFE4" }, base: { material: "metal", colour: "#C9A24A" } } },
  46382: { profile: [[0.44, 0], [0.44, 0.05], [0.1, 0.12], [0.1, 0.54], [1, 0.56], [0.92, 0.74], [0.64, 0.92], [0.18, 1]], lamp: { ribs: { count: 12, colour: "#DDD2C0" }, fringe: { lengthMm: 34, colour: "#F4EEE2" }, glow: true }, pieces: { base: { material: "metal", colour: "#CFC4B0" } } },
  45475: { lamp: { handles: "loop", neck: { colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "stone", colour: "#C5C1BA" } } },
  45472: { lamp: { baseRelief: "hammered", trim: "#C9A24A", glow: true }, pieces: { base: { material: "metal", colour: "#2A2624" } } },
  46369: { lamp: { baseRelief: "fluted", plinth: { shape: "claw", colour: "#DDD6C8" }, neck: { colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "wood", colour: "#BAB4A8" } } },
  46383: { profile: [[0.46, 0], [0.46, 0.05], [0.1, 0.1], [0.1, 0.54], [1, 0.56], [0.92, 0.76], [0.62, 0.92], [0.18, 1]], lamp: { ribs: { count: 8, colour: "#E2DCD0" }, scallop: { count: 8, depthMm: 18, colour: "#F4F0E8" }, glow: true }, pieces: { base: { material: "metal", colour: "#C9A24A" } } },
  46254: { lamp: { baseRelief: "hammered", neck: { colour: "#1F1F1F" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#E2D6C2" }, base: { material: "ceramic", colour: "#CBC9C3" } } },
  46202: { profile: [[0.46, 0], [0.72, 0.08], [0.76, 0.48], [0.5, 0.52], [0.14, 0.64], [1, 0.66], [1, 1]], lamp: { baseRelief: "faceted", plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#38383C" } } },
  45498: { lamp: { baseRelief: "faceted", plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { base: { material: "crystal" } } },
  46367: { lamp: { baseRelief: "hammered", neck: { colour: "#4A3A2C" }, glow: true }, pieces: { base: { material: "stone", colour: "#8A4628" }, shade: { material: "velvet", colour: "#E6DAC6" } } },
  45513: { lamp: { trim: "#C9A24A", glow: true }, pieces: { shade: { material: "velvet", colour: "#9E9488" }, base: { material: "metal", colour: "#C9A24A" } } },
  46413: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "rattan", colour: "#D8BE88" } } },
  45479: { lamp: { baseRelief: "hammered", plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#DCD0BC" }, base: { material: "stone", colour: "#624E3C" } } },
  46387: { lamp: { plinth: { shape: "round", colour: "#1F1F1F", wFrac: 0.98 }, glow: true }, pieces: { shade: { material: "glass-frosted", colour: "#F0EEEA" }, base: { material: "marble", colour: "#1F1F1F" } } },
  46385: { lamp: { plinth: { shape: "round", colour: "#1F1F1F", wFrac: 0.98 }, glow: true }, pieces: { shade: { material: "glass-frosted", colour: "#F0EEEA" }, base: { material: "marble", colour: "#1F1F1F" } } },
  45485: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { base: { material: "ceramic", colour: "#68707A" } } },
  45483: { lamp: { plinth: { shape: "square", colour: "#C9A24A", wFrac: 4.3 }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { shade: { material: "velvet", colour: "#F4EFE4" }, base: { material: "ceramic", colour: "#E8681A" } } },
  45482: { lamp: { plinth: { shape: "square", colour: "#C9A24A", wFrac: 5 }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { base: { material: "ceramic", colour: "#1A1A1C" } } },
  45484: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { base: { material: "ceramic", colour: "#C7BFAE" } } },
  46368: { lamp: { neck: { colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "marble", colour: "#C3BBB0" } } },
  45515: { profile: SLIM_COLUMN_DRUM, lamp: { shadeKind: "origami", neck: { colour: "#C9A24A" }, plinth: { shape: "round", colour: "#1F1F1F" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#1F1F1F" }, base: { material: "metal", colour: "#1F1F1F" } } },
  45506: { lamp: { baseRelief: "fluted", neck: { colour: "#383430" }, glow: true }, pieces: { base: { material: "stone", colour: "#B0ABA3" }, shade: { material: "velvet", colour: "#DCD4C4" } } },
  45469: { lamp: { neck: { colour: "#5C442C" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#2A2420" }, shade: { material: "velvet", colour: "#DCD0BC" } } },
  45476: { lamp: { neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "stone", colour: "#BAB6AF" } } },
  46370: { profile: [[0.36, 0], [0.36, 0.52], [0.1, 0.64], [1, 0.66], [1, 1]], lamp: { neck: { colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "wood", colour: "#9E8B76" } } },
  45474: { lamp: { neck: { colour: "#4A3A2C" }, glow: true }, pieces: { base: { material: "stone", colour: "#B9B5AD" } } },
  45501: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, bands: [{ z: 0.18, h: 0.24, colour: "#22468A" }, { z: 0.62, h: 0.18, colour: "#22468A" }], glow: true }, pieces: { shade: { material: "velvet", colour: "#F4F2EE" }, base: { material: "ceramic", colour: "#C3C8D0" } } },
  45502: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, bands: [{ z: 0.22, h: 0.24, colour: "#22468A" }, { z: 0.64, h: 0.16, colour: "#22468A" }], glow: true }, pieces: { shade: { material: "velvet", colour: "#F4F2EE" }, base: { material: "ceramic", colour: "#C3C8D0" } } },
  45471: { lamp: { baseRelief: "fluted", pleats: true, pleatDepth: 5, glow: true }, pieces: { base: { material: "stone", colour: "#2E2E30" }, shade: { material: "velvet", colour: "#1E1E20" } } },
  46375: { profile: [[0.45, 0], [0.45, 0.44], [0.22, 0.6], [1, 0.62], [0.94, 0.78], [0.68, 0.94], [0.16, 1]], lamp: { glow: true }, pieces: { shade: { material: "velvet", colour: "#C8C6C2" }, base: { material: "marble", colour: "#F0EEEA" } } },
  46019: { lamp: { shadeKind: "origami", baseRelief: "hammered", plinth: { shape: "round", colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "metal", colour: "#C9A24A" } } },
  45507: { lamp: { baseRelief: "hammered", neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true } },
  46373: { lamp: { plinth: { shape: "square", colour: "#EAE4D8" }, bands: [{ z: 0.34, h: 0.24, colour: "#7C5A3E" }], glow: true }, pieces: { base: { material: "wood", colour: "#C5C0B5" } } },
  46372: { lamp: { neck: { colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "stone", colour: "#8C7B66" } } },
  45489: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { base: { material: "ceramic", colour: "#1D5646" } } },
  45486: { lamp: { plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true }, pieces: { base: { material: "ceramic", colour: "#245C68" } } },
  45514: { profile: [[0.44, 0], [0.68, 0.1], [0.76, 0.16], [0.26, 0.26], [0.16, 0.56], [0.12, 0.62], [1, 0.64], [0.64, 1]], lamp: { neck: { colour: "#C9A24A" }, trim: "#C9A24A", glow: true } },
  45491: { lamp: { baseRelief: "hammered", plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#D8C6A8" }, base: { material: "glass-clear" } } },
  45500: { lamp: { plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#C3BBAE" } } },
  46374: { lamp: { plinth: { shape: "square", colour: "#DCD4C4", wFrac: 1.9 }, neck: { colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "wood", colour: "#B9B2A5" } } },
  46371: { lamp: { plinth: { shape: "square", colour: "#D8C6A8", wFrac: 1.3 }, glow: true }, pieces: { base: { material: "wood", colour: "#B5A68D" } } },
  45480: { lamp: { handles: "loop", neck: { colour: "#383430" }, glow: true }, pieces: { base: { material: "stone", colour: "#C0BCB5" } } },
  45504: { lamp: { plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "stone", colour: "#A88D71" } } },
  46378: { profile: [[0.44, 0], [0.36, 0.54], [1, 0.56], [1, 1]], lamp: { ribs: { count: 24, colour: "#1F1F1F", widthMm: 7 }, plinth: { shape: "round", colour: "#1F1F1F" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#F4EFE6" }, base: { material: "ceramic", colour: "#1F1F1F" } } },
  45503: { lamp: { plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "stone", colour: "#AB8D72" } } },
  45505: { lamp: { handles: "lug", plinth: { shape: "round", colour: "#1F1F1F" }, neck: { colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "stone", colour: "#AB8D72" } } },
  15570: { profile: TALL_BALUSTER_BELL, lamp: { form: "beaded-bell", plinth: { shape: "square", colour: "#1F1F1F" }, neck: { colour: "#C9A24A" }, fringe: { lengthMm: 55, colour: "#EEF3F6" }, glow: true }, pieces: { base: { material: "metal", colour: "#1F1F1F" } } },
  16714: { lamp: { pleats: true, neck: { colour: "#C0C4C8" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#1F1F1F" }, base: { material: "ceramic", colour: "#1A1A1C" } } },
  34992: { lamp: { trim: "#2A2420", plinth: { shape: "round", colour: "#5C442C" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#F4ECE4" }, base: { material: "metal", colour: "#C6835C" } } },
  15571: { lamp: { baseRelief: "hammered", pleats: true, glow: true } },
  15575: { lamp: { neck: { colour: "#C9A24A" }, ribs: { count: 8, colour: "#E2DAC8" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#242426" }, shade: { material: "velvet", colour: "#F4EFE4" } } },
  15568: { lamp: { baseRelief: "spiral", pleats: true, plinth: { shape: "hex", colour: "#C9A24A", wFrac: 1.2 }, glow: true }, pieces: { shade: { colour: "#3A223E" }, base: { material: "metal", colour: "#C9A24A" } } },
  34993: { profile: TALL_BALUSTER_DRUM, lamp: { sides: 4, glow: true }, pieces: { shade: { material: "velvet", colour: "#F4EEE0" }, base: { material: "wood", colour: "#382C24" } } },
  15729: { lamp: { scallop: { count: 8, depthMm: 24, colour: "#C9A24A" }, fringe: { lengthMm: 52, colour: "#EEF3F6" }, glow: true }, pieces: { base: { material: "metal", colour: "#C9A24A" } } },
  15648: { lamp: { plinth: { shape: "claw", colour: "#C9A24A" }, trim: "#F4F2EE", glow: true }, pieces: { shade: { material: "metal", colour: "#C9A24A" }, base: { material: "metal", colour: "#C9A24A" } } },
  16872: { lamp: { neck: { colour: "#C9A24A" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#F4EFE2" }, base: { material: "ceramic", colour: "#EDE4D4" } } },
  15569: { lamp: { pleats: true, plinth: { shape: "square", colour: "#C9A24A", wFrac: 1.6 }, neck: { colour: "#C9A24A" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#F6F4EE" } } },
  15572: { lamp: { handles: "scroll", plinth: { shape: "square", colour: "#A8B838", wFrac: 1.6 }, ribs: { count: 6, colour: "#1F1F1F" }, glow: true }, pieces: { base: { material: "ceramic", colour: "#A8B838" }, shade: { material: "velvet", colour: "#1F1F1F" } } },
  34994: { profile: WIDE_JAR_COOLIE, lamp: { baseRelief: "fluted", plinth: { shape: "round", colour: "#C9A24A" }, neck: { colour: "#C9A24A" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#C8B08A" }, base: { material: "glass-clear" } } },
  15567: { profile: SLIM_COLUMN_DRUM, lamp: { sides: 4, pleats: true, baseRelief: "spiral", plinth: { shape: "hex", colour: "#C9A24A" }, glow: true }, pieces: { shade: { material: "velvet", colour: "#F4F0E8" }, base: { material: "metal", colour: "#C9A24A" } } },
  34976: { profile: [[0.3, 0], [0.1, 0.06], [0.08, 0.78], [1, 0.8], [0.92, 0.9], [0.62, 0.98], [0.22, 1]], lamp: { glow: true }, pieces: { shade: { material: "rattan", colour: "#C9A86A", open: true }, base: { material: "metal", colour: "#1F1F1F" } } },
  // ── CHANDELIERS & PENDANTS: ALL 60 BESPOKE FORMS ──────────────────────────────────────────────
  45785: { lamp: { form: "barrel-vault", fringe: { lengthMm: 270, colour: "#5A2A1C" } } },
  34968: { lamp: { form: "bamboo-canoe" } },
  15763: { lamp: { form: "rect-fabric-box" } },
  15678: { lamp: { form: "rect-fabric-box" } },
  16905: { lamp: { form: "rect-fabric-box", variant: "duet" } },
  34979: { lamp: { form: "rect-fabric-box", variant: "cube-2tier" } },
  46341: { lamp: { form: "rect-fabric-box", variant: "becelino" } },
  34969: { lamp: { form: "wood-birdcage" } },
  46347: { lamp: { form: "lotus-petals" } },
  38251: { lamp: { form: "cricket-whisk" } },
  34930: { lamp: { form: "jungle-cages" } },
  34905: { lamp: { form: "tube-forest" } },
  34904: { lamp: { form: "tube-forest", variant: "gold-2tier" } },
  34903: { lamp: { form: "tube-forest", variant: "single-bulb" } },
  34928: { lamp: { form: "tube-forest", variant: "ola-ring" } },
  35161: { lamp: { form: "tube-forest", variant: "mega-3tier" } },
  16682: { lamp: { form: "fan-guard" } },
  34931: { lamp: { form: "carpentry-frame" } },
  16683: { lamp: { form: "sea-lamp" } },
  46516: { lamp: { form: "chateau-lantern" } },
  46232: { lamp: { form: "armillary-ball" } },
  16684: { size: { diameterCm: 58, heightCm: 130 }, lamp: { form: "scroll-leaf-cage" } },
  16686: { lamp: { form: "viking-tray" } },
  46366: { style: "pendants", lamp: { form: "opal-swags" } },
  15630: { lamp: { form: "moroccan-cluster" } },
  34957: { lamp: { form: "moroccan-cluster", variant: "mounir" } },
  46184: { lamp: { form: "bamboo-crown" } },
  35091: { lamp: { form: "bakara-cage" } },
  15774: { lamp: { form: "antler-chandelier" } },
  16895: { lamp: { form: "floating-candle" } },
  16691: { lamp: { form: "victorian-lantern" } },
  // A STAR of three arms, not a straight bar (Ravid's W1 note, 2026-12-28): 90 wide and ~80 deep on the plan.
  16693: { size: { widthCm: 90, depthCm: 80, heightCm: 70 }, lamp: { form: "victorian-lantern", variant: "trio" } },
  34906: { lamp: { form: "fairy-curtain" } },
  34953: { lamp: { form: "crystal-mini-pendant" } },
  34926: { lamp: { form: "flower-ceiling-chand" } },
  16674: { lamp: { form: "festoon-string" } },
  15805: { lamp: { form: "festoon-string", variant: "bar-drops" } },
  34921: { lamp: { form: "molecule-branch" } },
  34920: { lamp: { form: "architect-spider" } },
  42313: { lamp: { form: "architect-spider", variant: "aquarium" } },
  34923: { lamp: { form: "lens-hoop" } },
  46356: { lamp: { form: "orbit-bulbs" } },
  15632: { lamp: { form: "tiffany-ring" } },
  15635: { lamp: { form: "tiffany-ring", variant: "7light" } },
  15631: { lamp: { form: "tiffany-ring", variant: "single" } },
  34974: { lamp: { form: "bamboo-crescent" } },
  34972: { lamp: { form: "bamboo-field" } },
  34973: { lamp: { form: "bamboo-field", variant: "round-2ring" } },
  15806: { lamp: { form: "sleeper-beam" } },
  15802: { lamp: { form: "edison-wheel" } },
  34925: { lamp: { form: "edison-wheel", variant: "boat-cloud" } },
  16675: { lamp: { form: "clam-shell" } },
  15783: { lamp: { form: "clam-shell", variant: "copper" } },
  42693: { lamp: { form: "starburst-discs" } },
  34924: { lamp: { form: "snail-veneer" } },
  // Faceted gem & vertical-bar metal cages
  34922: { lamp: { form: "gem-cage", variant: "terrarium" } },
  34929: { lamp: { form: "gem-cage", variant: "flower-gem" } },
  16677: { lamp: { form: "gem-cage", variant: "black-diamond" } },
  34916: { size: { diameterCm: 50, heightCm: 62 }, lamp: { form: "gem-cage", variant: "queen" } },
  34917: { lamp: { form: "gem-cage", variant: "king-hex" } },
  34912: { lamp: { form: "gem-cage", variant: "star-rings" } },
  34914: { lamp: { form: "gem-cage", variant: "spike-skirt" } },
  38385: { lamp: { form: "gem-cage", variant: "mesh-sphere" } },
  34911: { lamp: { form: "gem-cage", variant: "pear-tier" } },
  34909: { lamp: { form: "gem-cage", variant: "pagoda-badi" } },
  16681: { lamp: { form: "gem-cage", variant: "lopez" } },
  16678: { lamp: { form: "gem-cage", variant: "samantha" } },
  16679: { lamp: { form: "gem-cage", variant: "fox" } },
  16680: { lamp: { form: "gem-cage", variant: "raphael" } },
  16676: { lamp: { form: "gem-cage", variant: "birdcage-gold" } },
  16694: { lamp: { form: "gem-cage", variant: "shelter-work" } },
  34901: { lamp: { cageStyle: "vertical" }, pieces: { shade: { material: "metal", colour: "#7C5230", open: true } } },
  // Moroccan pierced lanterns
  34956: { lamp: { form: "moroccan-pierced", variant: "elias" } },
  34959: { lamp: { form: "moroccan-pierced", variant: "sana" } },
  15628: { lamp: { form: "moroccan-pierced", variant: "egg-gold-crystals" } },
  34955: { lamp: { form: "moroccan-pierced", variant: "bilal-totem" } },
  34961: { lamp: { form: "moroccan-pierced", variant: "sofia-jug" } },
  34960: { lamp: { form: "moroccan-pierced", variant: "maryan" } },
  45784: { lamp: { form: "moroccan-pierced", variant: "sahara-oct" } },
  34954: { lamp: { form: "moroccan-pierced", variant: "arabesque-bowl" } },
  34958: { lamp: { form: "moroccan-pierced", variant: "lafita-bell" } },
  // Opal cascada, Holophane brasserie globes, Disco & Giant Mirror spheres, Crystal-studded ball
  46365: { lamp: { form: "opal-cascada" } },
  // Holophane glass reads frosted, as photographed (Ravid, 2026-12-26; glass-kinds-data R-8).
  15787: { material: "glass-frosted", lamp: { form: "brasserie-globe" } },
  15790: { material: "glass-frosted", lamp: { form: "brasserie-globe", variant: "silver" } },
  15788: { material: "glass-frosted", lamp: { form: "brasserie-globe", variant: "antique" } },
  16901: { lamp: { form: "disco-ball" } },
  39679: { lamp: { form: "disco-ball", variant: "mirror-sphere", accentColour: "#C61C24" } },
  38083: { lamp: { form: "disco-ball", variant: "mirror-sphere", accentColour: "#D49E42" } },
  39678: { lamp: { form: "disco-ball", variant: "mirror-sphere", accentColour: "#1E469C" } },
  39680: { lamp: { form: "disco-ball", variant: "mirror-sphere", accentColour: "#B4A4E2" } },
  15618: { lamp: { form: "crystal-studded-ball" } },
  15789: { lamp: { form: "crystal-studded-ball" }, pieces: { frame: { material: "metal", colour: "#C9A24A" } } },
  15786: { lamp: { form: "crystal-studded-ball" }, pieces: { frame: { material: "metal", colour: "#C6CBD1" } } },
  // Dior strap drum, Boho / Cabaret / Striped / Fringed fabric shades
  41804: { lamp: { form: "dior-strap-drum" } },
  46196: { lamp: { form: "boho-shade", variant: "cabaret-open", accentColour: "#EDE3CF", ribs: { count: 8, colour: "#D8CEB8" }, fringe: { lengthMm: 170, colour: "#EDE3CF" } } },
  // 068 and 056, wave 2 2026-12-28 (Ravid: "the texture and the waves cut at the bottom"): the hem cut in one
  // wave a panel (068 velvet, 45 mm deep; 056 ten panels on the photo, 30 mm deep), real fringe hung from it.
  46193: { lamp: { form: "boho-shade", variant: "cabaret", accentColour: "#9E1B24", ribs: { count: 8, colour: "#7A121A" }, scallop: { count: 8, depthMm: 45 }, cloth: "velvet", fringe: { lengthMm: 170, colour: "#9E1B24" } } },
  46195: { lamp: { form: "boho-shade", variant: "cabaret", accentColour: "#56683C", ribs: { count: 8, colour: "#D8C89C" }, fringe: { lengthMm: 170, colour: "#56683C" } } },
  46194: { lamp: { form: "boho-shade", variant: "cabaret", accentColour: "#24428A", ribs: { count: 8, colour: "#C8BCE0" }, fringe: { lengthMm: 170, colour: "#24428A" } } },
  46010: { size: { diameterCm: 110, heightCm: 100 }, lamp: { form: "boho-shade", variant: "bella-vista" } },
  46339: { lamp: { form: "boho-shade", variant: "marina", accentColour: "#1C2F70", ribs: { count: 10, colour: "#C2B48E" }, scallop: { count: 10, depthMm: 30 }, fringe: { lengthMm: 180, colour: "#EBD9AE" } } },
  46338: { lamp: { form: "boho-shade", variant: "soul", accentColour: "#D85E24", ribs: { count: 10, colour: "#C9A24A" }, fringe: { lengthMm: 210, colour: "#F4EFE2" } } },
  46327: { lamp: { form: "boho-shade", variant: "solis", accentColour: "#B43624", ribs: { count: 8, colour: "#8C2618" }, fringe: { lengthMm: 270, colour: "#D8A642" } } },
  46177: { size: { diameterCm: 50, heightCm: 80 }, lamp: { form: "boho-shade", variant: "safira" } },
  46328: { lamp: { form: "boho-shade", variant: "noma", accentColour: "#E4DAC8", ribs: { count: 8, colour: "#1F1F1F" }, fringe: { lengthMm: 160, colour: "#1F1F1F" }, fringe2: { lengthMm: 220, colour: "#F4EFE2" } } },
  46329: { lamp: { form: "boho-shade", variant: "norma", accentColour: "#E4DAC8", ribs: { count: 10, colour: "#1F1F1F" }, fringe: { lengthMm: 240, colour: "#1F1F1F" }, fringe2: { lengthMm: 280, colour: "#F4EFE2" } } },
  46336: { lamp: { form: "boho-shade", variant: "riva", accentColour: "#5C6C44", ribs: { count: 8, colour: "#F4F2EE" }, scallop: { count: 8, tassels: "#3B4A28" }, fringe: { lengthMm: 180, colour: "#F4EFE2" } } },
  46337: { size: { diameterCm: 70, heightCm: 100 }, lamp: { form: "boho-shade", variant: "rival", accentColour: "#5C6C44", ribs: { count: 8, colour: "#F4F2EE" }, scallop: { count: 8, tassels: "#3B4A28" }, fringe: { lengthMm: 520, colour: "#F4EFE2" } } },
  46330: { lamp: { form: "boho-shade", variant: "terra", accentColour: "#EDE6D8", ribs: { count: 8, colour: "#1F1F1F" }, bands: [{ z: 0.48, h: 0.06, colour: "#1F1F1F" }, { z: 0.58, h: 0.06, colour: "#1F1F1F" }], fringe: { lengthMm: 260, colour: "#1F1F1F" } } },
  45786: { lamp: { form: "boho-shade", variant: "ombrella", accentColour: "#E6DAC6", ribs: { count: 10, colour: "#B8A890" }, fringe: { lengthMm: 180, colour: "#3B7A44" }, fringe2: { lengthMm: 320, colour: "#D86A28" } } },
  41803: { lamp: { form: "boho-shade", variant: "pink-fringe" } },
  34981: { lamp: { form: "boho-shade", variant: "japanika" } },
  16685: { lamp: { form: "boho-shade", variant: "sunny-coolie" } },
  // Velora petals, Pearl empire bells, Prism cascades, Bamboo specialty, Tassels, Macrame, Wood beads, Melted glass, Totems, Glass chimneys, Trio clusters, Wisteria hoop
  46526: { lamp: { form: "velora-petals" } },
  46355: { lamp: { form: "velora-petals", variant: "tiffany-leaf" } },
  46205: { lamp: { form: "pearl-empire-bell", variant: "chrome-chain" } },
  46183: { lamp: { form: "pearl-empire-bell", variant: "coffee-chain" } },
  46206: { lamp: { form: "pearl-empire-bell", variant: "black-chain" } },
  46190: { lamp: { form: "pearl-empire-bell", variant: "gala-lattice" } },
  46187: { lamp: { form: "pearl-empire-bell", variant: "oblong-champagne" } },
  42962: { lamp: { form: "pearl-empire-bell", variant: "flat-crystal-bell" } },
  41805: { lamp: { form: "pearl-empire-bell", variant: "wood-bead" } },
  42689: { lamp: { form: "pearl-empire-bell", variant: "wood-bead" } },
  46168: { lamp: { form: "prism-cascade", variant: "dubai-diamond" } },
  46173: { lamp: { form: "prism-cascade", variant: "prestige" } },
  46189: { lamp: { form: "prism-cascade", variant: "organic-serpentine" } },
  45978: { lamp: { form: "prism-cascade", variant: "k9-icicle" } },
  45977: { lamp: { form: "prism-cascade", variant: "k9-tall" } },
  34948: { lamp: { form: "prism-cascade", variant: "gold-crystal-bands" }, pieces: { crystal: { material: "crystal", colour: "#FFEBCB" } } },
  46192: { lamp: { form: "prism-cascade", variant: "gold-crystal-bands" }, pieces: { crystal: { material: "crystal", colour: "#FFEBCB" } } },
  34950: { lamp: { form: "prism-cascade", variant: "rect-gold-crystal" }, pieces: { crystal: { material: "crystal", colour: "#FFEBCB" } } },
  46186: { lamp: { form: "prism-cascade", variant: "rect-chrome-chains" } },
  46354: { lamp: { form: "prism-cascade", variant: "halo-graduated" } },
  46325: { lamp: { form: "prism-cascade", variant: "varcheli" } },
  // Bamboo & rattan specialty shades
  38247: { lamp: { form: "bamboo-specialty", variant: "bee-trap" } },
  38146: { lamp: { form: "bamboo-specialty", variant: "ring-strip" } },
  38261: { lamp: { form: "bamboo-specialty", variant: "strip-bell" } },
  38262: { lamp: { form: "bamboo-specialty", variant: "strip-level" } },
  38266: { lamp: { form: "bamboo-specialty", variant: "tippy" } },
  38246: { lamp: { form: "bamboo-specialty", variant: "tippy-leather" } },
  38256: { lamp: { form: "bamboo-specialty", variant: "pinki" } },
  38259: { lamp: { form: "bamboo-specialty", variant: "sombrero" } },
  38264: { lamp: { form: "bamboo-specialty", variant: "target" } },
  38258: { lamp: { form: "bamboo-specialty", variant: "ratten-ball" } },
  38254: { lamp: { form: "bamboo-specialty", variant: "indian-cage" } },
  38248: { lamp: { form: "bamboo-specialty", variant: "birdcage" } },
  38265: { lamp: { form: "bamboo-specialty", variant: "birdcage" } },
  34962: { lamp: { form: "bamboo-specialty", variant: "birdcage" } },
  38255: { lamp: { form: "bamboo-specialty", variant: "liroy" } },
  38390: { lamp: { form: "bamboo-specialty", variant: "witch" } },
  46348: { size: { diameterCm: 100, heightCm: 100 }, lamp: { form: "bamboo-specialty", variant: "tulum-raffia" } },
  34970: { lamp: { form: "bamboo-specialty", variant: "wood-slat-onion" } },
  34971: { lamp: { form: "bamboo-specialty", variant: "brick-egg" } },
  38263: { lamp: { form: "bamboo-specialty", variant: "strip-cone" } },
  38260: { pieces: { shade: { material: "rattan", colour: "#C9A060", open: true } } },
  38152: { pieces: { shade: { material: "rattan", colour: "#C9A060", open: true } } },
  34965: { lamp: { form: "woven-shade", variant: "kagome" } },
  38250: { lamp: { form: "woven-shade", variant: "wicker-dome" } },
  38252: { lamp: { form: "woven-shade", variant: "herringbone" } },
  44764: { lamp: { form: "woven-shade", variant: "rope-drums" } },
  34967: { lamp: { form: "woven-shade", variant: "bell" }, pieces: { shade: { material: "rattan", colour: "#CFA868", open: false } } },
  34975: { lamp: { form: "woven-shade", variant: "long-neck" }, pieces: { shade: { material: "rattan", colour: "#B88A4C", open: true } } },
  // Tassel hoop, Macrame & Fringe tiers, Wood bead Isla/3-tier, Melted glass, Totem rods, Glass chimneys, Trio clusters, Wisteria hoop
  15773: { lamp: { form: "tassel-hoop" } },
  39892: { lamp: { form: "macrame-tiers", variant: "macrame" } },
  42699: { lamp: { form: "macrame-tiers", fringe: { lengthMm: 450, colour: "#EDE3CF" } } },
  46342: { lamp: { form: "macrame-tiers", variant: "calma", fringe: { lengthMm: 450, colour: "#D8C6A2" } } },
  46345: { lamp: { form: "macrame-tiers", variant: "calma", fringe: { lengthMm: 450, colour: "#F2ECE0" } } },
  46344: { lamp: { form: "wood-bead-isla" } },
  42690: { lamp: { form: "wood-bead-isla", variant: "3tier-dome" }, pieces: { crystal: { material: "wood", colour: "#6A4430" } } },
  46191: { lamp: { form: "melted-glass" } },
  42701: { lamp: { form: "melted-glass", variant: "gold" } },
  46364: { lamp: { form: "totem-rod", variant: "algero" } },
  46363: { lamp: { form: "totem-rod" } },
  15791: { lamp: { form: "glass-chimney" } },
  15794: { lamp: { form: "glass-chimney", variant: "neo-2bulb" } },
  34946: { lamp: { form: "glass-chimney", variant: "hilton-rings" } },
  // Three bottles, one a shade (Ravid's W1 answer, 2026-12-28: option b — "those are 3 different shapes"),
  // named as the row's look names them; the photograph's A (the טיפה, in its middle) first, so the row's
  // old שקוף shade (s0) is the טיפה and keeps its id. The same clear crystal on all three. Their shapes:
  // lib/scene/sami-pendants.ts WHISKY_BOTTLES.
  17236: {
    lamp: { form: "glass-chimney", variant: "whisky-decanter" },
    shades: [
      { name: "טיפה", swatch: "#EEF3F6" },
      { name: "מרובע", swatch: "#EEF3F6" },
      { name: "קנקן עגול", swatch: "#EEF3F6" },
    ],
  },
  // COAL — wave 2 2026-12-28 (Ravid: "the shape is off"): its own smooth pear traced from the photo; MEGA
  // (34918, approved) keeps the giant bulb it was approved in.
  34919: { lamp: { form: "glass-chimney", variant: "coal-pear" } },
  34918: { lamp: { form: "glass-chimney", variant: "giant-bulb" } },
  15796: { size: { diameterCm: 21, heightCm: 62 }, lamp: { form: "glass-bell-tassel" } },
  15795: { lamp: { form: "glass-bell-tassel", variant: "plain-bell" } },
  16909: { lamp: { form: "trio-cluster" } },
  16910: { lamp: { form: "trio-cluster", variant: "quattro" } },
  34899: { lamp: { form: "trio-cluster", variant: "sequin-egg" } },
  34902: { lamp: { form: "trio-cluster", variant: "beat-fat" } },
  46340: { lamp: { form: "trio-cluster", variant: "leather-clips" } },
  46009: { lamp: { form: "trio-cluster", variant: "urban-plaster" } },
  16687: { category: "chandeliers", style: "floral", layer: "ceiling", lamp: { form: "wisteria-hoop" } },

  // ── STANDARD FABRIC SHADES: BANDS, STRIPES, RIBS, PLEATS, DIFFUSERS & WARM GLOW ──────────────
  15726: { profile: [[1, 0], [1, 1]], lamp: { pleats: true, pleatDepth: 11, diffuser: true, glow: true, accentColour: "#FAF6EE" } },
  15683: { lamp: { pleats: true, pleatDepth: 5, bands: [{ z: 0, h: 0.13, colour: "#1F1F1F" }], glow: true, accentColour: "#F4E4CE", cloth: "crinkle" } },
  // Ravid's W1 notes (2026-12-28): the grey shade has TWO white lines, not three, and its shape is a
  // little off — the photograph's top is ~0.75 of its bottom (the supplier's 30/45 drew 0.67), the two
  // thin lines close together a fifth of the way up; the LARGE one has THREE lines, not two.
  16907: { taper: 0.75, lamp: { bands: [{ z: 0.18, h: 0.014, colour: "#FFFFFF" }, { z: 0.21, h: 0.014, colour: "#FFFFFF" }], glow: true, accentColour: "#F2E2C8" } },
  16908: { lamp: { bands: [{ z: 0.15, h: 0.01, colour: "#FFFFFF" }, { z: 0.175, h: 0.01, colour: "#FFFFFF" }, { z: 0.2, h: 0.01, colour: "#FFFFFF" }], glow: true, accentColour: "#E8A662" } },
  15765: { lamp: { ribs: { count: 10, colour: "#DFD4C0" }, glow: true, accentColour: "#FAF0DC" } },
  15596: { lamp: { ribs: { count: 8, colour: "#DCD4C4" }, bands: [{ z: 0.08, h: 0.03, colour: "#E8DEC8" }], glow: true, accentColour: "#FAF2E2" } },
  15593: { lamp: { glow: true, accentColour: "#F4CFC2" } },
  34983: { lamp: { bands: [{ z: 0.12, h: 0.045, colour: "#1F1F1F" }, { z: 0.97, h: 0.03, colour: "#1F1F1F" }], ribs: { count: 4, colour: "#DCD4C4" }, glow: true, accentColour: "#FAF2E2" } },
  15595: { profile: [[1, 0], [0.76, 0.28], [0.56, 0.62], [0.46, 1]], lamp: { ribs: { count: 8, colour: "#303034" }, glow: true } },
  34982: { lamp: { bands: [{ z: 0, h: 0.03, colour: "#2A2420" }], ribs: { count: 8, colour: "#DCD4C4" }, glow: true, accentColour: "#FAF3E4" } },
  15764: { lamp: { bands: [{ z: 0.07, h: 0.025, colour: "#B62028" }, { z: 0.12, h: 0.025, colour: "#B62028" }, { z: 0.88, h: 0.025, colour: "#B62028" }, { z: 0.93, h: 0.025, colour: "#B62028" }], glow: true, accentColour: "#FAF2E2" } },
  34980: { lamp: { bands: [{ z: 0, h: 0.04, colour: "#1F1F1F" }], glow: true, accentColour: "#F6E8D0" } },
  15762: { size: { diameterCm: 60, heightCm: 160 }, lamp: { bands: [{ z: 0, h: 0.2, colour: "#25283A", pattern: "floral" }, { z: 0.2, h: 0.2, colour: "#F8F6F0" }, { z: 0.4, h: 0.25, colour: "#A8835C", pattern: "linen" }, { z: 0.65, h: 0.35, colour: "#B89270", pattern: "linen" }], glow: true } },
  16903: { lamp: { bands: [{ z: 0, h: 0.025, colour: "#1F1F1F" }, { z: 0.08, h: 0.025, colour: "#1F1F1F" }], glow: true, accentColour: "#FAF3E4" } },
  // קובייה קאנטרי: the cube in its woven linen (wave 1 2026-12-28, Ravid: "the texture should be בד").
  16904: { lamp: { form: "rect-fabric-box", variant: "cube" } },
  15761: { lamp: { bands: [{ z: 0.02, h: 0.045, colour: "#1C2434" }], glow: true, accentColour: "#E8C49A" } },
  16915: { lamp: { form: "cloth-shade", variant: "barbara", pleats: true, pleatDepth: 7, glow: true, accentColour: "#D6A848" } },
  15685: { lamp: { form: "cloth-shade", variant: "gathered-bell" } },
  17636: { lamp: { bands: [{ z: 0.08, h: 0.07, colour: "#8C7A46" }, { z: 0.18, h: 0.03, colour: "#8C7A46" }, { z: 0.78, h: 0.03, colour: "#8C7A46" }, { z: 0.84, h: 0.07, colour: "#8C7A46" }], diffuser: true, glow: true, accentColour: "#FAF3E4" } },
  16923: { lamp: { bands: [{ z: 0.02, h: 0.08, colour: "#6A4E32" }], glow: true, accentColour: "#F6EBD8" } },
  16911: { lamp: { bands: [{ z: 0, h: 0.12, colour: "#8C6238" }], glow: true } },
  // 046, wave 2 2026-12-28 (Ravid: "you missed the lines pattern, and it is 3 rings and closed"): eight
  // seams a drum, and the drums closed — stacked flush, a lit floor each, one dark rim at each foot.
  16912: { lamp: { trim: "#2A2420", ribs: { count: 8, colour: "#2A2420" }, diffuser: true, noTail: true, glow: true } },
  15785: { lamp: { trim: "#2A2420", glow: true } },

  // ── CRYSTAL, EMPIRE, PRISM & ROCOCO CHANDELIERS ───────────────────────────────────────────────
  15798: { chandelier: { tiers: 2, crystals: "strands" }, lamp: { armStyle: "rococo", dense: true } },
  34908: { chandelier: { tiers: 2, crystals: "drops" }, lamp: { armStyle: "rococo", dense: true } },
  42695: { chandelier: { tiers: 2, crystals: "drops" }, lamp: { armStyle: "rococo", dense: true } },
  46357: { chandelier: { tiers: 2, crystals: "strands" }, lamp: { armStyle: "rococo", dense: true }, pieces: { frame: { material: "metal", colour: "#1F1F1F" }, arms: { material: "metal", colour: "#1F1F1F" }, candles: { colour: "#1F1F1F" }, crystal: { colour: "#1F1F1F" } } },
  15629: { chandelier: { tiers: 2, armShades: true, crystals: "strands" }, lamp: { armStyle: "rococo" }, pieces: { shade: { material: "velvet", colour: "#F4E8D0" }, crystal: { colour: "#C84828" } } },
  16688: { chandelier: { tiers: 1, crystals: "none" }, lamp: { armStyle: "rococo" }, pieces: { frame: { material: "ceramic", colour: "#A8C28C" }, arms: { material: "metal", colour: "#D4B052" } } },
  42722: { style: "arms", chandelier: { tiers: 2, crystals: "strands", fitting: "brass" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "metal", colour: "#C9A24A" } } },
  34944: { style: "arms", chandelier: { tiers: 2, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true } },
  46220: { chandelier: { tiers: 2, armShades: true, crystals: "garlands" }, lamp: { armStyle: "scroll", dense: true } },
  15605: { chandelier: { tiers: 1, armShades: true, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "glass-tinted", colour: "#8C121C" }, arms: { material: "glass-tinted", colour: "#8C121C" }, crystal: { colour: "#9E1622" }, shade: { material: "velvet", colour: "#9E1622" } } },
  15607: { chandelier: { tiers: 2, armShades: false, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "glass-tinted", colour: "#8C121C" }, arms: { material: "glass-tinted", colour: "#8C121C" }, crystal: { colour: "#9E1622" } } },
  15614: { chandelier: { tiers: 3, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "glass-tinted", colour: "#e01224" }, arms: { material: "glass-tinted", colour: "#e01224" }, crystal: { colour: "#d5142a" } } },
  15602: { chandelier: { tiers: 2, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "glass-tinted", colour: "#18181A" }, arms: { material: "glass-tinted", colour: "#18181A" }, crystal: { colour: "#1C1C20" } } },
  15722: { chandelier: { tiers: 2, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "glass-tinted", colour: "#18181A" }, arms: { material: "glass-tinted", colour: "#18181A" }, crystal: { colour: "#1C1C20" } } },
  15612: { chandelier: { tiers: 2, crystals: "garlands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "glass-tinted", colour: "#18181A" }, arms: { material: "glass-tinted", colour: "#3C3E47" }, crystal: { colour: "#4A4C56" } } },
  38287: { chandelier: { tiers: 2, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { frame: { material: "glass-tinted", colour: "#18181A" }, arms: { material: "glass-tinted", colour: "#18181A" }, candles: { colour: "#1A1A1C" }, crystal: { colour: "#1C1C20" } } },
  15606: { chandelier: { tiers: 2, armShades: true, crystals: "strands" }, lamp: { armStyle: "scroll", dense: true }, pieces: { shade: { material: "velvet", colour: "#F4EFE4" } } },
  15598: { chandelier: { tiers: 2, armShades: true, crystals: "drops" }, lamp: { armStyle: "scroll", dense: true }, pieces: { shade: { material: "velvet", colour: "#E85498" } } },
  34952: { chandelier: { tiers: 3, armShades: "tube", crystals: "strands" }, lamp: { armStyle: "scroll", dense: true } },
  15616: { lamp: { dense: true, variant: "pear-gold" } },
  15730: { lamp: { dense: true, armStyle: "empire-arms", variant: "pear-silver" }, pieces: { frame: { material: "metal", colour: "#C8CDD4" } } },
  15731: { lamp: { dense: true, armStyle: "empire-arms", variant: "pear-curtain" }, pieces: { frame: { material: "metal", colour: "#C8CDD4" } } },
  15735: { lamp: { dense: true, armStyle: "empire-arms", variant: "pear-grand" }, pieces: { frame: { material: "metal", colour: "#C8CDD4" } } },
  46016: { chandelier: { tiers: 2, fitting: "brass" }, lamp: { form: "renaissance-basket" }, pieces: { frame: { material: "metal", colour: "#C9A24A" } } },
  15617: { chandelier: { tiers: 3, fitting: "brass" }, lamp: { dense: true } },
  17681: { chandelier: { tiers: 2, fitting: "brass" }, lamp: { dense: true } },
  15620: { chandelier: { tiers: 3, fitting: "brass" }, lamp: { dense: true } },
  45824: { lamp: { dense: true, noTail: true } },
  46219: { chandelier: { tiers: 6, fitting: "brass" }, lamp: { dense: true, noTail: true, trim: "#C9A24A" }, pieces: { frame: { material: "metal", colour: "#C9A24A" } } },
  46166: { lamp: { dense: true, noTail: true }, pieces: { crystal: { material: "crystal", colour: "#FFD79A" } } },
  46185: { lamp: { dense: true, noTail: true, trim: "#1F1F1F" }, pieces: { frame: { material: "metal", colour: "#1F1F1F" } } },
  46323: { lamp: { dense: true, noTail: true } },
  46322: { lamp: { dense: true, noTail: true } },
  42694: { lamp: { dense: true, noTail: true } },
  34945: { lamp: { dense: true }, chandelier: { tiers: 2, crystals: "strands", fitting: "black" }, pieces: { frame: { material: "metal", colour: "#1F1F1F" } } },

  // ── CANDLESTICKS, COLUMNS, TREES & PERGOLAS (25 ITEMS) ───────────────────────────────────────
  // Egg LED candle, chimney with belly & waist, gold/silver crystal table balls, Spanish baluster, Foxy Art-Deco, East white/violet/black, Crystal candelabras with yellow/cream shades, Roman column, Pergola wood
  16898: { profile: [[0.5, 0], [0.5, 0.08], [0.88, 0.25], [1, 0.45], [0.85, 0.72], [0.42, 0.92], [0.06, 1]], candles: { kind: "pillar", bare: false } },
  15712: { profile: [[0.58, 0], [0.95, 0.16], [1, 0.3], [0.68, 0.48], [0.46, 0.62], [0.56, 0.85], [0.74, 1]], candles: { guard: "tulip", kind: "taper" } },
  15715: { lamp: { form: "crystal-candle-ball" }, pieces: { frame: { material: "crystal", colour: "#E8C872" } }, candles: { kind: "votive" } },
  15713: { lamp: { form: "crystal-candle-ball" }, pieces: { frame: { material: "crystal", colour: "#E2E6EC" } }, candles: { kind: "votive" } },
  15756: { profile: [[0.92, 0], [0.92, 0.012], [0.86, 0.022], [0.88, 0.032], [0.7, 0.045], [0.62, 0.065], [0.34, 0.085], [0.24, 0.11], [0.3, 0.13], [0.42, 0.165], [0.44, 0.19], [0.32, 0.225], [0.2, 0.25], [0.3, 0.262], [0.2, 0.275], [0.32, 0.31], [0.45, 0.35], [0.42, 0.385], [0.26, 0.42], [0.2, 0.45], [0.3, 0.462], [0.2, 0.476], [0.27, 0.53], [0.3, 0.57], [0.22, 0.62], [0.2, 0.645], [0.4, 0.665], [0.58, 0.7], [0.62, 0.735], [0.58, 0.77], [0.4, 0.8], [0.25, 0.825], [0.27, 0.85], [0.5, 0.885], [0.8, 0.915], [0.96, 0.935], [0.98, 0.96], [0.9, 0.965], [0.88, 1]], candles: { bare: true } },
  16878: { candles: { kind: "taper", armShape: "s", heights: "stepped" }, pieces: { frame: { material: "metal", colour: "#1A1A1C" }, arms: { material: "metal", colour: "#1A1A1C" } } },
  16884: { pieces: { frame: { material: "ceramic", colour: "#F2EFE8" }, arms: { material: "ceramic", colour: "#F2EFE8" } } },
  16886: { pieces: { frame: { material: "glass-tinted", colour: "#A84278" }, arms: { material: "glass-tinted", colour: "#A84278" }, crystal: { colour: "#D878A8" } } },
  16885: { pieces: { frame: { material: "metal", colour: "#1A1A1C" }, arms: { material: "metal", colour: "#1A1A1C" }, crystal: { colour: "#2A2A2E" } } },
  16712: { candles: { kind: "taper", armShape: "s", shades: true, drops: "full", heights: "stepped" }, pieces: { shade: { material: "velvet", colour: "#E8C446" } } },
  16713: { candles: { kind: "taper", armShape: "s", shades: true, drops: "full", heights: "stepped" }, pieces: { shade: { material: "velvet", colour: "#F4EAD4" } } },
  15757: { lamp: { form: "rico-candelabrum" }, candles: { kind: "taper", armShape: "s", drops: "full", heights: "stepped" } },
  16883: { candles: { kind: "taper", armShape: "s", drops: "full", heights: "stepped" } },
  35079: { profile: [[0.96, 0], [0.96, 0.02], [0.88, 0.032], [0.9, 0.045], [0.74, 0.06], [0.58, 0.09], [0.38, 0.115], [0.3, 0.13], [0.42, 0.145], [0.3, 0.16], [0.36, 0.2], [0.5, 0.25], [0.56, 0.3], [0.48, 0.35], [0.34, 0.395], [0.28, 0.43], [0.44, 0.445], [0.44, 0.46], [0.28, 0.475], [0.3, 0.53], [0.42, 0.6], [0.54, 0.67], [0.5, 0.72], [0.34, 0.76], [0.28, 0.79], [0.42, 0.805], [0.3, 0.82], [0.36, 0.85], [0.56, 0.885], [0.86, 0.92], [0.98, 0.935], [1, 0.96], [0.92, 0.968], [0.92, 1]] },
  41807: { shades: [{ name: "עץ טבעי", swatch: "#A0764A", material: "wood" }, { name: "זהב", swatch: "#C9A24A" }, { name: "שחור", swatch: "#222222" }, { name: "לבן", swatch: "#F2F0EA" }] },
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

/** Rows measured off their own photographs as one piece (lib/scene/crystal-arms.ts). What the rest of a row
 *  says - its arms, tiers, shades and colours - still builds it, and is what the general picture reads the
 *  moment a designer lays its levels or strings its crystal. */
const MEASURED = new Map<number, LampForm>(
  (
    [
      ["maria-theresa", [15801, 38287, 15598, 15601, 15602, 15605, 15606, 15607, 15609, 15612, 15614, 15722, 34947, 34952, 46179, 46180, 46216]],
      ["iron-gold", [15798]],
      ["crystal-candelabrum", [16712, 16713]],
      ["east-candlestick", [16884, 16885, 16886, 16889, 16890]],
    ] as const
  ).flatMap(([form, ids]) => ids.map((id) => [id, form] as const)),
);

/** Crystal chandeliers with their own traced arms, stem and drops (lib/scene/crystal-traced.ts), by variant. */
const CRYSTAL_TRACED: Record<number, string> = {
  15612: "black-open",
  15722: "black-pyramid",
  15614: "scarlet",
  34952: "tall-tubes",
  46179: "small-scrolls",
};

/** Armed chandeliers drawn each from its own photograph (lib/scene/arm-chandeliers.ts), by variant. */
const ARMED: Record<number, string> = {
  15626: "rings-white",
  17683: "rings-black",
  15629: "pleated",
  15723: "white-scroll",
  46220: "flame-shades",
  34908: "rococo-gold",
  42695: "rococo-gold",
  34944: "baccarat",
  42722: "baccarat-gold",
  46357: "black-scroll",
  16688: "green-ceramic",
};

/** Lanterns, candlesticks, stands and table lamps drawn each from its own photograph (lib/scene/standing-pieces.ts). */
/** Lamps whose outline stands under their own number (lib/scene/traced-lamps.ts). */
const TRACED: Record<number, string> = {
  ...Object.fromEntries(TRACED_LAMP_IDS.map((id) => [Number(id), id])),
  15725: "scroll-gold",
  15707: "wood-lantern",
  16883: "chased-silver",
  16878: "obelisk",
  16898: "wax-egg",
  15712: "chimney",
  35079: "gilt-stand",
  15567: "pleated-box",
  15568: "pleated-cone",
  15575: "painted-jar",
  15638: "scroll-floor",
};

/** Rows whose recipe says what hangs from them (milk glass with its lamps on, champagne chain): no finish over it. */
const OWN_STONES = new Set([46526, 46355, 46187, 46366]);

function productOf(c0: Classified): ProductDef {
  const ov0 = AUDIT[c0.id];
  const trace = LAMP_TRACES[c0.id];
  const ov1 = trace ? { ...QA_OVERRIDES[c0.id], profile: trace } : QA_OVERRIDES[c0.id];
  const ov: AuditEntry | undefined = ov0 || ov1
    ? {
        ...ov0,
        ...ov1,
        ...(ov0?.chandelier || ov1?.chandelier ? { chandelier: { ...(ov0?.chandelier ?? {}), ...(ov1?.chandelier ?? {}) } } : {}),
        ...(ov0?.lamp || ov1?.lamp ? { lamp: { ...(ov0?.lamp ?? {}), ...(ov1?.lamp ?? {}) } } : {}),
        ...(ov0?.pieces || ov1?.pieces ? { pieces: { ...(ov0?.pieces ?? {}), ...(ov1?.pieces ?? {}) } } : {}),
        ...(ov0?.candles || ov1?.candles ? { candles: { ...(ov0?.candles ?? {}), ...(ov1?.candles ?? {}) } } : {}),
        ...(ov0?.glass || ov1?.glass ? { glass: { ...(ov0?.glass ?? {}), ...(ov1?.glass ?? {}) } } : {}),
      }
    : undefined;
  const c: Classified = { ...c0, ...ov, chandelier: ov?.chandelier ?? c0.chandelier };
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
  const taper = fabricShade ? (c.profile === "cylinder" ? 1 : (ov?.taper ?? shadeTaper(src, c.look) ?? 0.72)) : undefined;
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
  const candles1 = ov?.candles ? Object.fromEntries(Object.entries({ ...(candles0 ?? {}), ...ov.candles }).filter(([, v]) => v !== null)) : candles0;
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
  // Global visual-parity defaults for Sami's standard chandeliers & lamps when not overridden by a bespoke form
  const autoLamp: Record<string, unknown> = {};
  if (!ov?.lamp?.form) {
    if (c.category === "chandeliers" && c.style === "arms") {
      autoLamp.armStyle = "scroll";
      if (c.material === "crystal" || c.material === "glass-tinted" || c.material === "glass-frosted") autoLamp.dense = true;
    } else if (c.category === "chandeliers" && c.style === "prisms") {
      autoLamp.dense = true;
    } else if (c.category === "chandeliers" && c.style === "empire") {
      autoLamp.dense = true;
    } else if (c.category === "chandeliers" && c.style === "pendants" && c.material === "velvet") {
      autoLamp.glow = true;
    } else if (c.category === "lamps" && c.material === "velvet") {
      autoLamp.glow = true;
    }
  }
  const form = MEASURED.get(c.id);
  const measured = form ? { form, ...(CRYSTAL_TRACED[c.id] ? { variant: CRYSTAL_TRACED[c.id] } : {}) } : ARMED[c.id] ? { form: "arm-chandelier" as const, variant: ARMED[c.id] } : TRACED[c.id] ? { form: "traced" as const, variant: TRACED[c.id] } : undefined;
  const lampSpec = Object.keys(autoLamp).length || ov?.lamp || measured ? { ...autoLamp, ...(lampSpec2 ?? {}), ...(ov?.lamp ?? {}), ...measured } : lampSpec2;
  // Special glass the relief can say (lib/catalog/glass.ts): prismatic / holophane ribs, cut crystal,
  // an iridescent lustre. Tiffany, mosaic and blown glass are not built.
  const glassSpec =
    ov?.glass ??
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
    ...(OWN_STONES.has(c.id) ? {} : crystalPiece ? { crystal: crystalPiece } : tintedCrystal ? { crystal: tintedCrystal } : {}),
    ...(base ? { base } : {}),
    ...(glassArms ? { arms: { material: c.material === "glass-tinted" ? "glass-tinted" : "glass-clear" } } : {}),
    // What the eye said about a row's pieces wins over every rule above (the hard pass of 2026-11-26).
    ...(ov?.pieces ?? {}),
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
    // A traced piece is built in the photograph's own surfaces: what `pieces` says is a designer's, never the row's.
    ...(Object.keys(pieces).length && !TRACED[c.id] ? { pieces } : {}),
    ...(lampSpec ? { lamp: lampSpec } : {}),
    ...(glassSpec ? { glass: glassSpec as AppearanceDef["glass"] } : {}),
    ...(ov?.arrangement ? { arrangement: ov.arrangement as AppearanceDef["arrangement"] } : {}),
  };
  const text = [src.short, src.full].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return {
    key: String(c.id),
    name: c.name,
    category: c.category,
    layer: c.layer,
    dimensions: round ? { diameterMm: mm(c.size.diameterCm), heightMm: mm(c.size.heightCm) } : { widthMm: mm(c.size.widthCm), depthMm: mm(c.size.depthCm), heightMm: mm(c.size.heightCm) },
    ...(c.arms && (c.category === "chandeliers" || c.category === "candlesticks") ? { categoryFields: { arms: c.arms } } : ov?.fields ? { categoryFields: ov.fields } : {}),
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
  // Agreed, as Ravid said on 2026-12-30. Kiss and Decor have not been confirmed.
  photosOnForms: true,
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
