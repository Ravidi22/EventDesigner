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
  chandelier?: { tiers?: number; crystals?: string; strands?: number; fitting?: string; glassMix?: boolean; equal?: boolean };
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
const AUDIT: Record<number, Partial<Classified> & { fields?: Record<string, number>; pieces?: PieceLooksDef; lamp?: Record<string, unknown> }> = {
  // A cube pergola (four posts and beams, dressed on site) — a pergola, open on top; as "אחר" it
  // was a solid block 3 × 3 × 2.6 m the camera stood inside.
  41807: { category: "pergolas", style: "none", layer: "floor", fields: { postMm: 100 } },
  // A tree of warm-white LEDs — a blossom tree in its warm white; as "אחר" a brown block 3.5 m high.
  15703: { category: "trees", style: "blossom", layer: "floor" },
  // A silver ball studded with crystal, a candle in it — a turned ball with its candle, never the
  // house-shaped lantern.
  15713: { style: "ring", material: "metal", profile: [[0.4, 0], [0.82, 0.1], [1, 0.42], [0.88, 0.76], [0.52, 1]] },
  15715: { style: "ring", material: "metal", profile: [[0.4, 0], [0.82, 0.1], [1, 0.42], [0.88, 0.76], [0.52, 1]] },
  // An OPEN hexagonal lantern of iron strips, its globe bulb seen inside: an open hexagonal cage.
  34917: { newGaps: ["light-lantern", "light-wire-frame", "light-square"] },
  // Rings hung all round with tubes or tassels — a hoop with strands, the strands in what they are.
  34973: { chandelier: { crystals: "strands" }, pieces: { crystal: { material: "wood", colour: "#C9A86A" } } },
  34974: { chandelier: { crystals: "strands" }, pieces: { crystal: { material: "wood", colour: "#C9A86A" } } },
  34928: { chandelier: { crystals: "strands", fitting: "brass" }, pieces: { crystal: { material: "metal", colour: "#C9A24A" } } },
  15773: { chandelier: { tiers: 3, crystals: "strands", fitting: "chrome" }, pieces: { crystal: { material: "velvet", colour: "#B87333" } } },
  // A black mast with an open-woven BAMBOO dome on top — the dome is straw, not the mast's black.
  34976: { pieces: { shade: { material: "rattan", colour: "#C9A86A", open: true } } },
  // A cognac LEATHER shade — opaque, never glass (it had no material, so its shade's name read as glass).
  46340: { material: "velvet" },
  // A brass hoop with strings of big wooden beads, a tassel at each end — a hoop with wooden strands.
  46344: { style: "hoop", chandelier: { crystals: "strands", fitting: "brass" }, pieces: { crystal: { material: "wood", colour: "#B98C5E" } } },
  // A lacquered baluster (black / white) under an OPAL glass globe — the row's colour is the stand's.
  46390: { pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" } } },
  46389: { pieces: { shade: { material: "glass-frosted", colour: "#F4F2EE" } } },
  // "שנדליר עומד" — a crystal chandelier on a tall glass baluster, 13 arms each under a small dark-grey
  // cloth shade, in Sami's floor-lighting department: a floor lamp of 13 shaded heads on a crystal
  // stand, never a candlestick (the audit of 2026-11-25 — the user: "check the types").
  46246: { category: "lamps", style: "empire", layer: "floor", arms: null, material: "crystal", lamp: { heads: 13 }, pieces: { shade: { material: "velvet", colour: "#4A4A4E" }, base: { material: "crystal" } } },
  // A wall lamp whose glass dome is a mesh of crystal studs, and an open black box frame round a
  // frosted cylinder: both open cages (the open frame IS what the eye sees); the box is square.
  15695: { pieces: { shade: { material: "metal", colour: "#C0C4C8", open: true } } },
  46164: { pieces: { shade: { material: "metal", colour: "#1F1F1F", open: true } }, lamp: { sides: 4 } },
  // A cream cloth shade over a ball of ORANGE glass: the tinted glass is the base's, never the shade's.
  45483: { pieces: { shade: { material: "velvet", colour: "#F4F2EE" }, base: { material: "glass-tinted", colour: "#E8661E" } } },
  // A white woven drum on a black tripod — the row's black is the tripod's.
  15747: { pieces: { shade: { colour: "#F4F2EE" } } },
  // A giant mirror ball standing on the floor: a ball turned from its own outline, never the round
  // footprint extruded into a drum.
  38082: { profile: [[0.04, 0], [0.5, 0.07], [0.87, 0.25], [1, 0.5], [0.87, 0.75], [0.5, 0.93], [0.04, 1]] },
  // Rectangles hung all round with strands — chains, beads, prisms (overhead.ts "linear" + strands).
  46186: { chandelier: { crystals: "strands" } },
  34945: { chandelier: { tiers: 3, crystals: "strands", fitting: "black" } },
  34950: { chandelier: { crystals: "strands", fitting: "brass" } },
  // A 6 × 3 m ceiling frame hung with hundreds of bamboo tubes: the strands are bamboo.
  34972: { chandelier: { crystals: "strands" }, pieces: { crystal: { material: "wood", colour: "#C9A86A" } } },
};

/** Rows whose "wire frame" is the BASE (a tripod, a lattice stem) or whose shade is solid cloth or
 *  wicker under straps — a shade, never an open cage (the audit of 2026-11-25). */
const NOT_CAGED = new Set([15761, 41804, 38264, 15747, 15733, 15740, 46239, 46244, 15732, 16881, 34986, 45515, 15642]);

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
  const candles =
    c.category === "candlesticks" && c.gaps.some((g) => candleGaps.includes(g))
      ? {
          ...(c.gaps.includes("candle-guards") ? { guard: /טוליפ|צבעוני|tulip/i.test(c.look) ? "tulip" : "cylinder" } : {}),
          ...(c.gaps.includes("candle-drops") ? { drops: "full" } : {}),
          ...(c.gaps.includes("candle-tiers") ? { heights: "stepped" } : {}),
        }
      : undefined;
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
  const glassSpec = all.includes("light-glass-kinds")
    ? /מחורצ|פריזמטית|הולופן/.test(c.look)
      ? { relief: "ribbed", count: 40 }
      : /חתוך/.test(c.look)
        ? { relief: "cut" }
        : /אירידסנט/.test(c.look)
          ? { lustre: true }
          : undefined
    : undefined;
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
    ...(AUDIT[c.id]?.pieces ?? {}),
    ...(shadeNotGlass ? { shade: { material: c.material! } } : {}),
    ...(lampShadeColour && lampShadeColour !== c.shades[0]?.swatch ? { shade: { colour: lampShadeColour } } : {}),
    ...(caged ? { shade: { material: cageMaterial, open: true } } : {}),
    ...(crystalPiece ? { crystal: crystalPiece } : tintedCrystal ? { crystal: tintedCrystal } : {}),
    ...(base ? { base } : {}),
    ...(glassArms ? { arms: { material: c.material === "glass-tinted" ? "glass-tinted" : "glass-clear" } } : {}),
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
