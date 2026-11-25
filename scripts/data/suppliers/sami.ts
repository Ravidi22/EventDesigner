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
  const COLOUR: [RegExp, string][] = [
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
  const revolve = profileOf(c);
  const spec = c.category === "chandeliers" && c.chandelier && Object.keys(c.chandelier).length ? c.chandelier : undefined;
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
  const pieces: PieceLooksDef = {
    ...(shadeNotGlass ? { shade: { material: c.material! } } : {}),
    ...(base ? { base } : {}),
    ...(glassArms ? { arms: { material: c.material === "glass-tinted" ? "glass-tinted" : "glass-clear" } } : {}),
  };
  /** Gaps the supplier gaps round 1 closed (2026-11-25): a pendant's shade in its own material, a
   *  lamp's glass shade, a Maria Theresa's glass arms (still missing: the little shades on them). */
  const closed = (g: string) =>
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
