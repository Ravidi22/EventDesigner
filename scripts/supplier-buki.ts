// A flower supplier on the marketplace, for development: "בוקי פרחים" (bukiflowers.com), with its
// cut flowers, greenery and dried flowers as published rows a studio can copy and an arrangement's
// spec rows can be picked from (lib/catalog/flowers.ts — knownFlowersOf).
//
//   npx tsx scripts/supplier-buki.ts              → create the organisation, its login and its catalog
//   npx tsx scripts/supplier-buki.ts --no-photos  → the rows only; no pictures fetched or stored
//   npx tsx scripts/supplier-buki.ts --refresh    → also re-apply name, spec, size and shades to rows
//                                                   that already exist (never their photo)
//
// WHERE THE DATA COMES FROM. scripts/data/buki-flowers.json is the supplier's public price list as
// their site served it on 2026-10-16 — product name, code, picture, the remark under it ("נא לציין
// את הצבע המבוקש", "לבן\ורוד\לילך"), and the pack size — read off their listing endpoint. Prices
// are behind their login and are not here; a studio that copies a row types the cost it was quoted.
//
// IDEMPOTENT, the way the base library is (lib/catalog/standard/): the organisation, the user and
// every product and shade have ids derived from the supplier's product code, so a second run adds
// what is new and leaves what the supplier (or a developer editing their catalog) has since changed
// — unless --refresh asks. Photos are fetched once: a row that already has one keeps it.
//
// It writes the tables directly rather than through the server actions, for the same reason the
// base-library backfill does: those carry an authorization check for a request that, out here,
// does not exist.
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import { readFileSync } from "node:fs";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { organizations, productVariants, products, studioSettings, users } from "@/lib/db/schema";
import { toProductRow, toVariantRows } from "@/lib/catalog/db-mapping";
import { uuidV5 } from "@/lib/catalog/standard/id";
import { hashPassword } from "@/lib/auth/password";
import { fileDriver } from "@/lib/files/driver";
import { buildKey } from "@/lib/files/keys";
import { FLOWER_KIND_BY_ID, colourOfName, coloursOfText, kindOfName, normalizeFlowerName, type NamedColour } from "@/lib/catalog/flower-kinds";
import { STEM_CATEGORY_FALLBACK } from "@/lib/catalog/flower-spec";
import type { Dimensions, Product, Variant } from "@/lib/catalog/types";

/** RFC 4122's DNS namespace: the organisation's id is the supplier's domain, stable forever. */
const DNS_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";
export const BUKI_ORG_ID = uuidV5("bukiflowers.com", DNS_NAMESPACE);
const ORG_NAME = "בוקי פרחים";
const LOGIN = { email: "buki@bukiflowers.dev", password: "buki-flowers-2026", name: "בוקי (dev)" };

interface Row {
  code: string;
  section: "flowers" | "roses" | "imported" | "greenery" | "dried";
  name: string;
  image?: string;
  remark?: string;
  pack?: number;
}

const CATEGORY_OF: Record<Row["section"], string> = {
  flowers: "flowers",
  roses: "flowers",
  imported: "flowers",
  greenery: "greenery",
  dried: "dried-flowers",
};

/** The stem's length, from the name/remark ("80 ס״מ", "גובה מטר", "1.8 גובה", "2-2.5 מטר"), else a usual one. */
function heightOf(row: Row): number {
  const n = normalizeFlowerName(row.name);
  const text = `${row.name} ${row.remark ?? ""}`;
  // Special compact / non-stem specimens
  if (n.includes("באלה חציר")) return 350;
  if (n.includes("חבילת חציר בינונית")) return 120;
  if (n.includes("חבילת חציר קטנה")) return 60;
  if (n.includes("אצטרובל")) return 100;
  if (n.includes("רימון")) return 95;
  if (n.includes("בודהה")) return 190;
  if (n.includes("כותרות ורדים")) return 70;
  if (n.includes("מוס טרי-פלאט")) return 45;
  if (n.includes("מוס טרי-ball")) return 120;
  if (n.includes("מוס אפור") || n.includes("מוס חנוט")) return 140;
  if (n.includes("קיטומים")) return 280;
  if (n.includes("ארליה 20")) return 280;
  if (n.includes("ארליה 40")) return 450;
  if (n.includes("ארליה 60")) return 600;
  if (n.includes("מונסטרה קטן")) return 450;
  if (n.includes("מונסטרה בינוני")) return 600;
  if (n.includes("מונסטרה גדול")) return 750;
  if (n.includes("מונסטרה ענק")) return 900;
  if (n.includes("דקל יבש טבעי מעוגל ראש")) return 550;
  if (n.includes("חמניות גדולות")) return 600;
  if (n.includes("אנטוריום פרח קטן") || n.includes("אנטורים מיני")) return 450;
  if (n.includes("אנטורי")) return 550;
  if (n.includes("זמורת גפן")) return 700;

  // Fractional metres ("1.8 גובה", "1.5 מטר", "2-2.5 מטר", "3-3.5 מטר")
  const rangeM = text.match(/(\d(?:\.\d)?)\s*[-–]\s*(\d(?:\.\d)?)\s*מטר/);
  if (rangeM) return Math.round(((Number(rangeM[1]) + Number(rangeM[2])) / 2) * 1000);
  const fracM = text.match(/(\d\.\d)\s*(?:מטר|גובה)/);
  if (fracM) return Math.round(Number(fracM[1]) * 1000);
  const cm = text.match(/(\d{2,3})\s*ס["״]?מ/);
  if (cm) return Number(cm[1]) * 10;
  const m = text.match(/(\d)\s*מטר/);
  if (m) return Number(m[1]) * 1000;
  if (/גובה מטר|מטר גובה/.test(text)) return 1000;
  return row.section === "greenery" || row.section === "dried" ? 600 : 500;
}

/** Real-world footprint & height dimensions matching each botanical specimen's reference photo. */
function dimensionsOf(row: Row, defaultHeadMm: number): Dimensions {
  const n = normalizeFlowerName(row.name);
  const heightMm = heightOf(row);
  if (n.includes("באלה חציר")) return { widthMm: 850, depthMm: 470, heightMm };
  if (n.includes("חבילת חציר בינונית")) return { widthMm: 270, depthMm: 140, heightMm };
  if (n.includes("חבילת חציר קטנה")) return { widthMm: 110, depthMm: 70, heightMm };
  if (n.includes("מוס טרי-פלאט")) return { widthMm: 450, depthMm: 320, heightMm };
  if (n.includes("מוס טרי-ball")) return { diameterMm: 220, heightMm };
  if (n.includes("מוס אפור") || n.includes("מוס חנוט")) return { diameterMm: 300, heightMm };
  if (n.includes("אצטרובל")) return { diameterMm: 85, heightMm };
  if (n.includes("רימון")) return { diameterMm: 90, heightMm };
  if (n.includes("בודהה")) return { diameterMm: 140, heightMm };
  if (n.includes("כותרות ורדים")) return { diameterMm: 95, heightMm };
  if (n.includes("מונסטרה קטן")) return { diameterMm: 220, heightMm };
  if (n.includes("מונסטרה בינוני")) return { diameterMm: 300, heightMm };
  if (n.includes("מונסטרה גדול")) return { diameterMm: 400, heightMm };
  if (n.includes("מונסטרה ענק")) return { diameterMm: 520, heightMm };
  if (n.includes("ארליה 20")) return { diameterMm: 200, heightMm };
  if (n.includes("ארליה 40")) return { diameterMm: 340, heightMm };
  if (n.includes("ארליה 60")) return { diameterMm: 440, heightMm };
  if (n.includes("דקל יבש טבעי מעוגל ראש")) return { diameterMm: 280, heightMm };
  if (n.includes("דקל יבש טבעי מעוגל")) return { diameterMm: 240, heightMm };
  if (n.includes("חמניות גדולות")) return { diameterMm: 170, heightMm };
  if (n.includes("חמניות ראש קטן")) return { diameterMm: 110, heightMm };
  if (n.includes("אנטוריום פרח קטן") || n.includes("אנטורים מיני")) return { diameterMm: 90, heightMm };
  if (n.includes("אנטורי")) return { diameterMm: 140, heightMm };
  if (n.includes("גרברה כדור")) return { diameterMm: 42, heightMm };
  if (n.includes("גרברה מיקרו")) return { diameterMm: 52, heightMm };
  if (n.includes("גרברה מיני")) return { diameterMm: 76, heightMm };
  if (n.includes("גרברה")) return { diameterMm: 110, heightMm };
  if (n.includes("ליזיאנטוס")) return { diameterMm: 110, heightMm };
  if (n.includes("זמורת גפן")) return { diameterMm: 260, heightMm };
  return { diameterMm: defaultHeadMm, heightMm };
}

/** Species-specific authentic default shades where the supplier's cultivar name or photo defines the
 *  exact colour (e.g. Avalanche, Lovely Red, Peach Avalanche, Phalaenopsis white, dyed dried items)
 *  or where generic Hebrew colour parsing produced an inaccurate swatch. */
function cultivarShadesOf(row: Row): NamedColour[] | null {
  const n = normalizeFlowerName(row.name);
  // Roses — exact cultivar hues from reference photos
  if (n.includes("פיץ אוולנש")) return [{ name: "שמנת-אפרסק", hex: "#F8E8D8" }];
  if (n.includes("סוויט אוולנש")) return [{ name: "ורוד בהיר", hex: "#F6DCE0" }];
  if (n.includes("אוולנש")) return [{ name: "לבן-שמנת", hex: "#FAF6EC" }];
  if (n.includes("לוולי")) return [{ name: "אדום", hex: "#9E1324" }];
  if (n.includes("מילווה")) return [{ name: "כתום", hex: "#EE7332" }];
  if (n.includes("מיס-פיגי") || n.includes("מיס פיגי")) return [{ name: "כתום-ורוד", hex: "#F29A86" }];
  if (n.includes("מיקמאק")) return [{ name: "חום-אפור-ורוד", hex: "#B89695" }];
  if (n.includes("אושן סונג")) return [{ name: "לילך", hex: "#B892B8" }];
  if (n.includes("קול ווטר") || n.includes("קולווטר")) return [{ name: "סגול-ורוד", hex: "#B684A8" }];
  if (n.includes("טיטניק")) return [{ name: "ורוד בהיר", hex: "#F4C7CE" }];
  if (n.includes("ריבייבל")) return [{ name: "ורוד", hex: "#E66E9A" }];
  if (n.includes("פקולטה")) return [{ name: "פוקסיה", hex: "#C9246A" }];
  if (n.includes("אנגלי פוקסיה")) return [{ name: "פוקסיה", hex: "#D92B7A" }];
  if (n.includes("סירקוס")) return [{ name: "צהוב-אדום", hex: "#E8632B" }];
  if (n.includes("שרי ברנדי")) return [{ name: "אדום-כתום", hex: "#E35B2C" }];
  if (n.includes("קורונוס") || n.includes("קרונוס")) return [{ name: "צהוב", hex: "#F5CA2E" }];
  if (n.includes("ורד פיץ")) return [{ name: "אפרסק", hex: "#F5B28B" }];
  if (n.includes("ורד סוויט")) return [{ name: "ורוד בהיר", hex: "#F5C6CC" }];
  if (n.includes("כותרות ורדים")) return [{ name: "אדום", hex: "#B81D32" }, { name: "לבן", hex: "#FAF5E8" }];

  // Flowers whose photo colours were missing or misparsed
  if (n.includes("חמני")) return [{ name: "צהוב", hex: "#F5C41C" }];
  if (n.includes("בבונג") || n.includes("קמומיל")) return [{ name: "לבן", hex: "#FFFFFF" }];
  if (n.includes("בודהה")) return [{ name: "צהוב-ירוק", hex: "#C9C848" }];
  if (n.includes("רימון")) return [{ name: "בורדו", hex: "#6E1624" }];
  if (n.includes("אנטורים")) return [{ name: "בורדו", hex: "#78162A" }];
  if (n.includes("אנטוריום")) return [{ name: "בורדו", hex: "#6E1629" }, { name: "אדום", hex: "#C41C2E" }, { name: "ורוד", hex: "#EC6E8C" }, { name: "שמנת", hex: "#F2E698" }];
  if (n.includes("קאלות צבעוניות") || n.includes("קלות צבע")) return [{ name: "פוקסיה", hex: "#9E1F58" }, { name: "צהוב", hex: "#F2C930" }, { name: "כתום", hex: "#E05228" }, { name: "בורדו", hex: "#4E1438" }];
  if (n.includes("קלות לבן")) return [{ name: "לבן", hex: "#FAF9F5" }];
  if (n.includes("סחלב פילנופסיס") || n.includes("סחלב פינלופסיס")) return [{ name: "לבן", hex: "#FFFFFF" }, { name: "ורוד", hex: "#E8A0B4" }, { name: "פוקסיה", hex: "#D63384" }];
  if (n.includes("סחלב דנדרוביום")) return [{ name: "סגול", hex: "#A62C8A" }, { name: "לבן", hex: "#FFFFFF" }, { name: "ורוד", hex: "#E8A0B4" }];
  if (n.includes("סחלב וונדה")) return [{ name: "סגול", hex: "#4C47B8" }];
  if (n.includes("סחלב צימבידיום מיני")) return [{ name: "לבן", hex: "#FAF6EE" }, { name: "ירוק", hex: "#A8C94A" }, { name: "צהוב", hex: "#F2CF3B" }, { name: "בורדו", hex: "#7C1E30" }];
  if (n.includes("סחלב צימבידיום")) return [{ name: "ורוד", hex: "#E88CA8" }, { name: "ירוק", hex: "#B8CC48" }, { name: "שמנת", hex: "#F6F2E4" }];
  if (n.includes("הורטנז")) return [{ name: "ורוד", hex: "#E67CA8" }, { name: "כחול", hex: "#5D9AD4" }, { name: "לבן", hex: "#FAF8F2" }, { name: "ירוק", hex: "#82A87C" }];
  if (n.includes("גיפסנית צבועה")) return [{ name: "מיקס", hex: "#7A6BE0" }];
  if (n.includes("אלסטרומריה")) return [{ name: "ורוד", hex: "#E86E98" }, { name: "לבן", hex: "#FFFFFF" }, { name: "כתום", hex: "#EF8A3C" }, { name: "צהוב", hex: "#F2C14E" }];
  if (n.includes("גרברה כדור")) return [{ name: "ירוק-שחור", hex: "#6E8C44" }];
  if (n.includes("גרברה")) return [{ name: "ורוד", hex: "#EE5B7E" }, { name: "כתום", hex: "#F28C2E" }, { name: "צהוב", hex: "#F2CA38" }, { name: "אדום", hex: "#C8102E" }, { name: "לבן", hex: "#FFFFFF" }];
  if (n.includes("דליה")) return [{ name: "אדום-ורוד", hex: "#D93D6B" }, { name: "לבן", hex: "#FAF6EE" }, { name: "לילך", hex: "#A87AC8" }, { name: "כתום", hex: "#EF7B42" }];
  if (n.includes("חרצית יבוא סנטיני")) return [{ name: "ירוק", hex: "#8BC24A" }, { name: "לבן", hex: "#FFFFFF" }, { name: "אפרסק", hex: "#F2A88C" }];
  if (n.includes("חרצית ראש")) return [{ name: "צהוב", hex: "#F2CA2E" }, { name: "לבן", hex: "#FAF8F0" }, { name: "ירוק", hex: "#94C244" }, { name: "פוקסיה", hex: "#C8347A" }];
  if (n.includes("חרציות")) return [{ name: "כתום", hex: "#EF8A3C" }, { name: "לבן", hex: "#FFFFFF" }, { name: "צהוב", hex: "#F2C42E" }, { name: "ורוד", hex: "#E46898" }];
  if (n.includes("לוע ארי")) return [{ name: "ורוד", hex: "#E8688C" }, { name: "לבן", hex: "#FAF6EE" }, { name: "צהוב", hex: "#F4CE3C" }, { name: "כתום", hex: "#EE7A44" }];
  if (n.includes("פלוקס פתוח")) return [{ name: "סגול", hex: "#9E46A4" }, { name: "לבן", hex: "#FFFFFF" }, { name: "ורוד", hex: "#E898B8" }];
  if (n.includes("צבעוני")) return [{ name: "פוקסיה", hex: "#D92B64" }, { name: "אדום", hex: "#C8102E" }, { name: "צהוב", hex: "#F4CA2E" }, { name: "ורוד", hex: "#F298B4" }, { name: "לבן", hex: "#FFFFFF" }];
  if (n.includes("ציפורן אמריקאית")) return [{ name: "אדום", hex: "#D62848" }, { name: "ורוד", hex: "#E88AA8" }, { name: "לבן", hex: "#FFFFFF" }, { name: "אפרסק", hex: "#F4C29E" }];
  if (n.includes("קורקומה דו צבע")) return [{ name: "ורוד-אדום", hex: "#F2D2DC" }];
  if (n.includes("קורקומה לבנה")) return [{ name: "לבן", hex: "#F7F7F2" }];
  if (n.includes("קורקומה")) return [{ name: "פוקסיה", hex: "#D6428A" }];
  if (n.includes("ליליות sweet sugar")) return [{ name: "ורוד", hex: "#F0A6C4" }];
  if (n.includes("ליליות")) return [{ name: "כתום", hex: "#F28A2E" }, { name: "ורוד", hex: "#EC7CA4" }, { name: "לבן", hex: "#FFFFFF" }, { name: "צהוב", hex: "#F4CC34" }];
  if (n.includes("שושן אורנטלי צהוב")) return [{ name: "צהוב", hex: "#F6D938" }];
  if (n.includes("שושן יפני")) return [{ name: "ירוק", hex: "#8DB856" }];
  if (n.includes("פרח פמפס טרי")) return [{ name: "שמנת", hex: "#E8E3CC" }];
  if (n.includes("ליזיאנטוס קיטומים שמפיין")) return [{ name: "שמפיין", hex: "#F2C9B4" }];

  // Dried flowers — exact preserved/dyed shades from reference photos
  if (n.includes("אוונה יבש")) return [{ name: "לבן", hex: "#F2ECE0" }];
  if (n.includes("אספרגוס ורגטוס חנוט")) return [{ name: "אדום", hex: "#C42B3E" }, { name: "ורוד", hex: "#E86878" }, { name: "צהוב", hex: "#E8B838" }, { name: "סגול", hex: "#7A4FA3" }];
  if (n.includes("אספרגוס פלומוזיס מולבן")) return [{ name: "מולבן", hex: "#F2EAD8" }];
  if (n.includes("אקליפוטוס גוני")) return [{ name: "אדום", hex: "#8E3A3E" }, { name: "כחול-ירוק", hex: "#2D636B" }];
  if (n.includes("אקליפטוס גיינט יבש")) return [{ name: "בורדו", hex: "#7E2C3E" }];
  if (n.includes("אקליפטוס מטבעות חנוט")) return [{ name: "כחול-ירוק", hex: "#255E6B" }];
  if (n.includes("אקליפטוס פרי יבוא")) return [{ name: "צהוב-ירוק", hex: "#B8BE44" }, { name: "אדום", hex: "#B8423A" }, { name: "טבעי", hex: "#969C76" }];
  if (n.includes("אקליפטוס פרי יבש")) return [{ name: "טבעי", hex: "#969C76" }];
  if (n.includes("ארטישוק יבש")) return [{ name: "טבעי", hex: "#9C7A52" }];
  if (n.includes("חציר")) return [{ name: "זהב", hex: "#D9B86A" }];
  if (n.includes("גומא מיני יבש")) return [{ name: "טבעי", hex: "#8E8A5E" }];
  if (n.includes("גונפרנה יבשה")) return [{ name: "כחול-ירוק", hex: "#2F6E7A" }, { name: "לבן", hex: "#F4EFE4" }, { name: "שחור", hex: "#2A2A2A" }];
  if (n.includes("גזר-קיפח")) return [{ name: "חום", hex: "#8C7456" }];
  if (n.includes("גרינבל מיובש")) return [{ name: "טבעי", hex: "#C9AE74" }];
  if (n.includes("דקל יבש טבעי")) return [{ name: "טבעי", hex: "#C8BD9B" }];
  if (n.includes("זיפן יבש")) return [{ name: "ורוד עתיק", hex: "#9E7F7C" }];
  if (n.includes("זמורת גפן")) return [{ name: "חום", hex: "#5A493C" }];
  if (n.includes("זנב חתול")) return [{ name: "חום", hex: "#5E382E" }];
  if (n.includes("חיטה טבעי")) return [{ name: "זהב", hex: "#D6B46A" }];
  if (n.includes("חרדלית")) return [{ name: "חום", hex: "#825042" }];
  if (n.includes("כותנה")) return [{ name: "לבן", hex: "#F7F5F0" }];
  if (n.includes("לבנדר יבש")) return [{ name: "לבנדר", hex: "#7A6FA0" }];
  if (n.includes("לוטוס יבש")) return [{ name: "חום", hex: "#6B4E44" }];
  if (n.includes("לימוניום יבוא יבש")) return [{ name: "כחול-ירוק", hex: "#2B7478" }];
  if (n.includes("מוזהבת יבשה")) return [{ name: "זהב", hex: "#D4AE52" }];
  if (n.includes("מוס חנוט")) return [{ name: "ירוק בהיר", hex: "#76B838" }];
  if (n.includes("משיין יבש")) return [{ name: "לבן", hex: "#F4EFE2" }];
  if (n.includes("פמפס חנוט יבוא")) return [{ name: "טבעי", hex: "#C8BEA8" }, { name: "כחול-ירוק", hex: "#2B6E7A" }];
  if (n.includes("פמפס יבש צבע טבעי")) return [{ name: "טבעי", hex: "#BEB49E" }];
  if (n.includes("פרח פמפס חנוט גבוה")) return [{ name: "טבעי", hex: "#C4B8AE" }, { name: "אדום", hex: "#A82434" }];
  if (n.includes("פרח כדור")) return [{ name: "ורוד", hex: "#D96B8E" }];
  if (n.includes("קרספידיה")) return [{ name: "צהוב", hex: "#F2C418" }];
  if (n.includes("תירס הודי")) return [{ name: "כחול-אפור", hex: "#4D6D7A" }, { name: "ורוד", hex: "#D6727A" }];
  if (n.includes("אצטרובל")) return [{ name: "חום", hex: "#6B4A34" }];

  // Greenery — dyed/painted/distinctive foliage hues
  if (n.includes("רוסקוס צבוע")) return [{ name: "טורקיז", hex: "#1E8C9E" }];
  if (n.includes("פלומוזיס צבוע")) return [{ name: "כסף-לבן", hex: "#E8EAE8" }, { name: "זהב", hex: "#D4AF5A" }];
  if (n.includes("דקל וושינגטונה צבוע")) return [{ name: "זהב", hex: "#C89B3C" }];
  if (n.includes("מוס אפור")) return [{ name: "אפור", hex: "#9CA498" }];
  if (n.includes("מוס טרי-ball")) return [{ name: "ירוק כהה", hex: "#4A7836" }];
  if (n.includes("מוס טרי-פלאט")) return [{ name: "ירוק בהיר", hex: "#6EA338" }];
  if (n.includes("סליקס בינוני")) return [{ name: "חום כהה", hex: "#3D3028" }];
  if (n.includes("סליקס ענק")) return [{ name: "חום-כתום", hex: "#B86C34" }];
  if (n.includes("אספדיסטרה מגוונת")) return [{ name: "ירוק כהה", hex: "#244F2E" }];
  if (n.includes("אספדיסטרה מנוקדת")) return [{ name: "ירוק כהה", hex: "#244D3C" }];
  if (n.includes("אקליפטוס מטבעות")) return [{ name: "ירוק", hex: "#688F4E" }];
  if (n.includes("שרך אפור")) return [{ name: "כחול-ירוק", hex: "#46736E" }];
  return null;
}

/** The shades a row comes in: species-exact overrides first, else the colour in its name, else
 *  every non-negated colour its remark names. */
function shadesOf(row: Row): NamedColour[] {
  const exact = cultivarShadesOf(row);
  if (exact) return exact;
  const own = colourOfName(row.name);
  if (own) return coloursOfText(row.name).slice(0, 1);
  return coloursOfText(row.remark ?? "").slice(0, 8);
}

function productOf(row: Row): Product {
  const category = CATEGORY_OF[row.section];
  const kind = FLOWER_KIND_BY_ID[kindOfName(row.name, STEM_CATEGORY_FALLBACK[category])];
  const id = uuidV5(`buki:${row.code}`, BUKI_ORG_ID);
  const variants: Variant[] = shadesOf(row).map((c) => ({ id: uuidV5(`buki:${row.code}:${c.name}`, BUKI_ORG_ID), name: c.name, swatch: c.hex }));
  const spec = [row.remark, row.pack && row.pack > 1 ? `אריזה: ${row.pack} יח׳` : null, `מק״ט ${row.code}`].filter(Boolean).join(" · ");
  return {
    id,
    name: row.name,
    category,
    layer: "table",
    dimensions: dimensionsOf(row, kind.headMm),
    categoryFields: {},
    spec,
    styleTags: [],
    variants,
    visibility: "public",
    stockKind: "consumable",
  };
}

/** Fetch the supplier's picture and store it under the supplier organisation's own prefix, through
 *  the same driver the app uploads with (R2 when configured, the local folder otherwise). */
async function storePhoto(url: string): Promise<string | null> {
  const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0" } });
  if (!res.ok) return null;
  const type = res.headers.get("content-type")?.split(";")[0].trim() ?? "";
  if (type !== "image/jpeg" && type !== "image/png" && type !== "image/webp") return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  const driver = fileDriver();
  const key = buildKey(BUKI_ORG_ID, "product", type);
  if (driver.name === "local") {
    const { writeLocalFile } = await import("@/lib/files/driver-local");
    await writeLocalFile(key, bytes);
    return driver.publicUrl(key);
  }
  const ticket = await driver.upload(key, type);
  const put = await fetch(ticket.url, { method: "PUT", headers: { ...ticket.headers, "content-type": type }, body: bytes });
  if (!put.ok) throw new Error(`could not write ${key} (${put.status})`);
  return ticket.publicUrl;
}

async function main() {
  const args = process.argv.slice(2);
  const photos = !args.includes("--no-photos");
  const refresh = args.includes("--refresh");
  const rows = JSON.parse(readFileSync(new URL("./data/buki-flowers.json", import.meta.url), "utf8")) as Row[];
  const database = db();

  // The organisation, its profile and its one login.
  await database.insert(organizations).values({ id: BUKI_ORG_ID, name: ORG_NAME, kind: "supplier" }).onConflictDoNothing();
  await database
    .insert(studioSettings)
    .values({ organizationId: BUKI_ORG_ID, businessName: ORG_NAME, phone: "03-5347731", email: "orders@bukiflowers.com", address: "" })
    .onConflictDoNothing();
  const [user] = await database.select({ id: users.id }).from(users).where(eq(users.email, LOGIN.email)).limit(1);
  if (!user) {
    await database.insert(users).values({
      id: uuidV5("buki:user", BUKI_ORG_ID),
      organizationId: BUKI_ORG_ID,
      kind: "studio",
      email: LOGIN.email,
      name: LOGIN.name,
      role: "owner",
      state: "active",
      passwordHash: await hashPassword(LOGIN.password),
      joinedAt: new Date().toISOString().slice(0, 10),
    });
  }

  // What is already there — so a photo is fetched once and a refresh touches only rows that exist.
  const existing = new Map(
    (await database.select({ id: products.id, imageUrl: products.imageUrl }).from(products).where(eq(products.organizationId, BUKI_ORG_ID))).map((r) => [r.id, r.imageUrl]),
  );

  let added = 0;
  let refreshed = 0;
  let pictured = 0;
  let failed = 0;
  for (const row of rows) {
    const product = productOf(row);
    const had = existing.has(product.id);
    const hasPhoto = !!existing.get(product.id);
    let imageUrl: string | undefined;
    if (photos && row.image && !hasPhoto) {
      try {
        imageUrl = (await storePhoto(row.image)) ?? undefined;
        if (imageUrl) pictured++;
      } catch (error) {
        failed++;
        console.error(`photo failed for ${row.code} ${row.name}:`, error instanceof Error ? error.message : error);
      }
    }
    const values = toProductRow({ ...product, imageUrl }, BUKI_ORG_ID);
    if (!had) {
      await database.insert(products).values(values).onConflictDoNothing({ target: products.id });
      added++;
    } else {
      const patch: Partial<typeof values> = {};
      if (imageUrl) patch.imageUrl = imageUrl;
      if (refresh) Object.assign(patch, { name: values.name, spec: values.spec, widthMm: values.widthMm, depthMm: values.depthMm, diameterMm: values.diameterMm, heightMm: values.heightMm, category: values.category, visibility: values.visibility, stockKind: values.stockKind, archived: false });
      if (Object.keys(patch).length) {
        await database.update(products).set({ ...patch, updatedAt: new Date() }).where(eq(products.id, product.id));
        if (refresh) refreshed++;
      }
    }
    const variantRows = toVariantRows(product, BUKI_ORG_ID);
    if (variantRows.length) {
      await database.insert(productVariants).values(variantRows).onConflictDoNothing({ target: productVariants.id });
      if (refresh) {
        // Shades the list no longer names are archived, never deleted — a studio's copy may name one.
        const keep = product.variants.map((v) => v.id);
        await database.update(productVariants).set({ archived: true }).where(eq(productVariants.productId, product.id));
        for (const vr of variantRows) {
          if (vr.id) await database.update(productVariants).set({ name: vr.name, swatch: vr.swatch, position: vr.position, archived: false }).where(eq(productVariants.id, vr.id));
        }
        await database.update(productVariants).set({ archived: false }).where(inArray(productVariants.id, keep));
      }
    }
  }

  console.log(`${ORG_NAME} (${BUKI_ORG_ID}) — ${rows.length} rows: added ${added}, refreshed ${refreshed}, photos stored ${pictured}${failed ? `, ${failed} photos failed` : ""}`);
  console.log(`sign in as ${LOGIN.email} / ${LOGIN.password}`);
  process.exit(0);
}

main().catch((err) => {
  console.error("supplier seed failed:", err);
  process.exit(1);
});
