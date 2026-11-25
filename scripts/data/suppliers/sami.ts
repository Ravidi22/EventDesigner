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
  [/לבנ|לבן/, "#F4F2EE"],
  [/רוז/, "#C99A86"],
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
  [/חום|ענבר/, "#6B4A2E"],
  [/בז/, "#DCCFBD"],
  [/עץ טבעי|טבעי/, "#B98C5E"],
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
  if (!lamp && !(c.category === "chandeliers" && c.style === "pendants")) return undefined;
  const t = `${c.name} ${c.look}`;
  const out: Record<string, unknown> = {};
  if (gaps.includes("light-square") || gaps.includes("light-wall")) {
    if (/משושה/.test(t)) out.sides = 6;
    else if (/מתומן/.test(t)) out.sides = 8;
    else if (/מרובע|קופסה|קובי|תיבת|מלבנ/.test(t)) out.sides = 4;
  }
  if (/פליסה|קפלים|קפלי |בקפלי/.test(t)) out.pleats = true;
  const fringe = /פרנז[^ ]*\s*([^,;:]{0,30})/.exec(t);
  if (fringe) out.fringe = { lengthMm: 60, ...(colourIn(fringe[1]) ? { colour: colourIn(fringe[1]) } : {}) };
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
    [/קרמיק|חרס|פורצלן/, "ceramic"],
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
  const material = first(MATERIAL) ?? (/מחורט|צבוע/.test(seg) ? "ceramic" : undefined);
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

function productOf(c: Classified): ProductDef {
  const src = SOURCE.get(c.id);
  if (!src) throw new Error(`sami: classified ${c.id} has no source row`);
  const round = c.size.diameterCm !== undefined;
  const mm = (cm: number | undefined) => Math.round((cm ?? 0) * 10);
  // Round 3 (the supplier gaps): open frames, bare bulbs, clouds — for the two pictures that build them,
  // a hanging pendant and a lamp's shade.
  const all = [...c.gaps, ...(c.newGaps ?? [])];
  const pendant = c.category === "chandeliers" && c.style === "pendants";
  const shaded = pendant || c.category === "lamps";
  const caged = shaded && (all.includes("light-wire-frame") || all.includes("light-open-natural") || (all.includes("light-bare-bulb") && /כלוב/.test(c.look)));
  const cageMaterial: MaterialName = all.includes("light-open-natural") ? (/עץ/.test(c.look) && !/במבוק|קש|ראטן|חבל|יוטה/.test(c.look) ? "wood" : "rattan") : c.material === "rattan" || c.material === "wood" || c.material === "metal" ? c.material : "metal";
  // A pendant whose bulb IS the design: bare (the glass is the bulb) unless it is caged or a globe of
  // glass round an Edison (which the pendant always built).
  const bare = pendant && all.includes("light-bare-bulb") && !caged && /חשופ|ליבון|פחם/.test(c.look) && !/זכוכית/.test(c.look) && !(c.material && !/glass|crystal|mirror|acrylic/.test(c.material));
  const cloud = pendant && all.includes("light-cords") && /מובייל|ענן|בגבהים שונים|באורכים שונים/.test(c.look);
  const revolve = bare ? (/צינור/.test(c.look) ? PENDANT_GLASS.tube : /גלובוס/.test(c.look) ? PENDANT_GLASS.globe : PENDANT_GLASS.edison) : profileOf(c);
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
  // Maria Theresa's arms are glass — clear, or in the shade's tint.
  const glassArms = c.category === "chandeliers" && /מריה תרזה|זרועות זכוכית|זרועות קריסטל/.test(`${c.name} ${c.look}`);
  const lampSpec = lampSpecOfLook(c, all);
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
          : /שחור/.test(c.look) && /טיפות|קריסטל/.test(c.look)
            ? { colour: "#1F1F1F" }
            : /ענבר/.test(c.look)
              ? { colour: "#D9A650" }
              : undefined
    : undefined;
  const pieces: PieceLooksDef = {
    ...(shadeNotGlass ? { shade: { material: c.material! } } : {}),
    ...(caged ? { shade: { material: cageMaterial, open: true } } : {}),
    ...(crystalPiece ? { crystal: crystalPiece } : {}),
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
    (g === "light-stacked" && !!L.stack) ||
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
    ...(c.arms && (c.category === "chandeliers" || c.category === "candlesticks") ? { categoryFields: { arms: c.arms } } : {}),
    appearance,
    spec: [c.look, text, c.estimated ? "מידות משוערות (הספק לא פרסם מידות)" : "", src.code ? `קוד ${src.code}` : "", `${src.cats.join(" / ")}`, pageUrl(c.id)].filter(Boolean).join(" · "),
    tags: tagsOf(c),
    shades: c.shades.map((s, i) => ({ key: `s${i}`, name: s.name, swatch: s.swatch, ...(i === 0 && src.main ? { photo: src.main } : {}), ...(s.material ? { material: s.material } : {}) })),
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
