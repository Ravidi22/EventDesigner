// THE PLANTS — every plant the flower library knows, once (spec 2026-12-15-flower-library; the list
// with its batches is docs/superpowers/specs/2026-12-15-flower-library/plants.md).
//
// Read off the בוקי פרחים price list (scripts/data/buki-flowers.json, 293 rows), plus the plants the
// app drew before that בוקי does not sell. ONE ENTRY PER PLANT: a stem length is never a plant or a
// variety (it is FlowerLine.lengthCm); a variety is the same plant with its own numbers — in this step
// its name, the words a price list calls it and, where the variety IS a colour, that colour.
//
// `words` are what a name is matched by (lib/catalog/flower-library/index.ts plantOfName): the LONGEST
// word found in a name wins, so a word that would catch a cousin is written as a phrase ("אספרגוס
// מאירי", not "מאירי" beside a bare "אספרגוס"). A DRIED plant (`dried`) is told from its fresh twin by
// the name ("יבש", "חנוט") or by where the row is filed. `identify` = a name to be read off its photo
// in its batch; until then it is drawn as its structure's default ("קירוב").
//
// The library is by PLANT, never by supplier (DECIDE 11): nothing here names a product code or a price.
// Pure data. `npm run check:flower-library`.
import type { HeadForm, StructureId } from "./structures";

export interface VarietyDef {
  id: string;
  label: string;
  /** Words that name it in a price list or a designer's spec, beside its label (always one). */
  words?: string[];
  /** The variety's own colour, where the variety IS one (an "אושן סונג" is lavender): picking it pins
   *  the line's colour (DECIDE 15). */
  colour?: string;
  /** The room draws this variety by a model of its OWN (an id in lib/scene/plant-mesh.ts STEMS), not its
   *  plant's: a ligustrum in ripe berry is not the pale summer branch in another colour. */
  model?: string;
}

export interface PlantDef {
  id: string;
  /** The name a spec lists it by, singular. */
  label: string;
  structure: StructureId;
  /** The bloom, for a `head`, `spray`, `bells` or `orchid` stem. */
  head?: HeadForm;
  words: string[];
  varieties?: VarietyDef[];
  /** Sold dried or preserved — told from its fresh twin by the name or the row's category. */
  dried?: true;
  /** A colour the plant HAS rather than takes from the arrangement's shade (greens, gypsophila). */
  natural?: string;
  /** Its typical stem, whole ס״מ, when the structure's default is wrong for it. */
  lengthCm?: number;
  /** The modelling batch (plants.md): 1 the plants most events use … 4 the dried. */
  batch: 1 | 2 | 3 | 4;
  /** Not identified yet — read off its photo in its batch. */
  identify?: true;
}

const v = (id: string, label: string, words?: string[], colour?: string): VarietyDef => ({ id, label, ...(words ? { words } : {}), ...(colour ? { colour } : {}) });

export const PLANTS: readonly PlantDef[] = [
  // ── batch 1 ────────────────────────────────────────────────────────────────────────────────────
  {
    id: "rose",
    label: "ורד",
    structure: "head",
    head: "rosette",
    words: ["ורד", "ורדים"],
    batch: 1,
    varieties: [
      v("avalanche", "אוולנש", ["אוולנש"], "#f6f3ea"),
      v("sweet-avalanche", "סוויט אוולנש", ["סוויט אוולנש", "סוויט"], "#f4c6cf"),
      v("peach-avalanche", "פיץ׳ אוולנש", ["פיץ אוולנש", "פיץ"], "#f6c7a6"),
      v("ocean-song", "אושן סונג", ["אושן סונג"], "#b9a3c9"),
      v("cool-water", "קול ווטר", ["קול ווטר", "קולווטר"], "#c7a6cf"),
      v("titanic", "טיטניק", ["טיטניק"], "#f3dcd0"),
      v("lovely-red", "לוולי רד", ["לוולי"], "#b0172c"),
      v("miss-piggy", "מיס פיגי", ["מיס-פיגי", "מיס פיגי"], "#f2a28c"),
      v("circus", "סירקוס", ["סירקוס"], "#f2c14e"),
      v("revival", "ריבייבל", ["ריבייבל"], "#e89bb0"),
      v("cherry-brandy", "שרי ברנדי", ["שרי ברנדי"], "#e07a45"),
      v("milva", "מילווה", ["מילווה"]),
      v("mikmak", "מיקמאק", ["מיקמאק"]),
      v("faculty", "פקולטה", ["פקולטה"]),
      v("kronos", "קרונוס", ["קרונוס", "קורונוס"]),
      v("field", "שטח", ["שטח"]),
      v("heads", "כותרות", ["כותרות"]),
    ],
  },
  { id: "spray-rose", label: "ורד ספריי", structure: "spray", head: "rosette", words: ["ספריי", "ספרי"], lengthCm: 50, batch: 1 },
  { id: "english-rose", label: "ורד אנגלי", structure: "head", head: "rosette", words: ["ורד אנגלי", "ורד גן"], batch: 1, varieties: [v("fuchsia", "פוקסיה", ["פוקסיה"], "#d63384")] },
  { id: "peony", label: "פיאוני", structure: "head", head: "ruffle", words: ["פיאוני", "פאוני", "אדמונית"], batch: 1 },
  { id: "hydrangea", label: "הורטנזיה", structure: "ball", words: ["הורטנז", "הידראנג", "הידרנג"], batch: 1 },
  {
    id: "lisianthus",
    label: "ליזיאנטוס",
    structure: "spray",
    head: "cup",
    words: ["ליזיאנטוס", "ליסיאנטוס"],
    lengthCm: 80,
    batch: 1,
    varieties: [v("bella", "באלה", ["באלה"]), v("cuts", "קיטומים", ["קיטומים"])],
  },
  {
    id: "gypsophila",
    label: "גיפסנית",
    structure: "cloud",
    words: ["גיבסנית", "גיפסנית", "גיפסו", "כיסופית"],
    natural: "#ffffff",
    batch: 1,
    varieties: [v("dyed", "צבועה", ["צבועה"]), v("large", "פרח גדול", ["פרח גדול"]), v("kisufit", "כיסופית", ["כיסופית"])],
  },
  {
    id: "phalaenopsis",
    label: "סחלב פלנופסיס",
    structure: "orchid",
    head: "orchid",
    words: ["פלנופסיס", "פילנופסיס", "פינלופסיס", "סחלב", "אורכיד"],
    batch: 1,
    varieties: [v("bell", "פעמון", ["פעמון"])],
  },
  { id: "calla", label: "קאלה", structure: "head", head: "spathe", words: ["קאלה", "קאלות", "קלות", "קאלות צבעוניות"], batch: 1 },
  {
    id: "eucalyptus",
    label: "אקליפטוס",
    structure: "leafy",
    words: ["אקליפטוס", "אקליפוטוס"],
    natural: "#a9bdb0",
    batch: 1,
    varieties: [v("coins", "מטבעות", ["מטבעות"]), v("parvifolia", "פרובלנטה", ["פרובלנטה"]), v("parvifolia-giant", "פרובלנטה גיינט", ["פרובלנטה גיינט"]), v("beak", "מקור", ["מקור"])],
  },
  { id: "ruscus", label: "רוסקוס", structure: "leafy", words: ["רוסקוס"], natural: "#729460", batch: 1, varieties: [v("curly", "מסולסל", ["מסולסל"]), v("dyed", "צבוע", ["צבוע"])] },
  { id: "plumosus", label: "אספרגוס פלומוזיס", structure: "frond", words: ["פלומוזיס", "פלימוזיס", "אספרגוס"], natural: "#88a971", batch: 1, varieties: [v("dyed", "צבוע", ["צבוע"])] },

  // ── batch 2 — flowers ──────────────────────────────────────────────────────────────────────────
  {
    id: "lily",
    label: "שושן",
    structure: "bells",
    head: "trumpet",
    words: ["שושן", "ליליום"],
    batch: 2,
    varieties: [
      v("oriental", "אוריינטלי", ["אוריינטלי", "אורנטלי"]),
      v("oriental-double", "אוריינטלי כפול", ["אוריינטלי כפול", "רב פעמונים כפול", "כפול"]),
      v("japanese-one", "יפני פעמון בודד", ["פעמון בודד"]),
      v("japanese-two", "יפני שני פעמונים", ["שני פעמונים", "שני פעומונים"]),
      v("japanese-many", "יפני רב פעמונים", ["יפני רב"]),
      v("open", "פתוח", ["פתוח"]),
    ],
  },
  { id: "asiatic-lily", label: "ליליות", structure: "bells", head: "trumpet", words: ["ליליות"], batch: 2, varieties: [v("sweet-sugar", "Sweet Sugar", ["sweet sugar"])] },
  { id: "alstroemeria", label: "אלסטרומריה", structure: "spray", head: "trumpet", words: ["אלסטרומריה"], batch: 2, varieties: [v("imported", "יבוא", ["יבוא"]), v("field", "שטח", ["שטח"])] },
  {
    id: "chrysanthemum",
    label: "חרצית",
    structure: "head",
    head: "pompon",
    words: ["חרצית", "חרציות", "חרצי"],
    batch: 2,
    varieties: [v("regulsky", "רגולסקי", ["רגולסקי"]), v("extra", "אקסטרה", ["אקסטרה"]), v("santini", "סנטיני", ["סנטיני"]), v("disbud", "ראש", ["חרצית ראש"])],
  },
  {
    id: "gerbera",
    label: "גרברה",
    structure: "head",
    head: "ray",
    words: ["גרברה"],
    lengthCm: 50,
    batch: 2,
    varieties: [v("mini", "מיני", ["מיני"]), v("micro", "מיקרו", ["מיקרו"]), v("spider", "ספיידר", ["ספיידר"]), v("ball", "כדור", ["כדור"]), v("pompon", "פונפון", ["פונפון"]), v("pasta", "פסטה", ["פסטה"])],
  },
  { id: "sunflower", label: "חמנייה", structure: "head", head: "ray", words: ["חמני"], batch: 2, varieties: [v("small", "ראש קטן", ["ראש קטן"])] },
  { id: "dahlia", label: "דליה", structure: "head", head: "pompon", words: ["דליה"], batch: 2 },
  { id: "chamomile", label: "בבונג", structure: "spray", head: "ray", words: ["בבונג", "קמומיל", "מרגנית", "מרגריט"], batch: 2, varieties: [v("field", "שדה", ["שדה"])] },
  { id: "aster", label: "אסטר", structure: "spray", head: "ray", words: ["אסטר"], batch: 2 },
  { id: "carnation", label: "ציפורן", structure: "head", head: "ruffle", words: ["ציפורן"], batch: 2, varieties: [v("american", "אמריקאית", ["אמריקאית"])] },
  { id: "sweet-william", label: "ציפורן ברבטוס", structure: "ball", words: ["ציפורן ברבטוס", "ברבטוס"], batch: 2 },
  { id: "tulip", label: "צבעוני", structure: "head", head: "cup", words: ["צבעוני", "טוליפ"], lengthCm: 40, batch: 2 },
  { id: "ranunculus", label: "נורית", structure: "head", head: "ruffle", words: ["נורית", "רננקולוס"], lengthCm: 40, batch: 2 },
  { id: "anemone", label: "אנמונה", structure: "head", head: "ray", words: ["אנמונה", "כלנית"], lengthCm: 40, batch: 2 },
  { id: "tweedia", label: "טווידה", structure: "spray", head: "star", words: ["טווידה"], batch: 2 },
  { id: "freesia", label: "פרזיה", structure: "spray", head: "trumpet", words: ["פרזיה"], batch: 2 },
  { id: "bouvardia", label: "בוורדיה", structure: "ball", words: ["בוורדיה"], batch: 2, varieties: [v("tall", "גבוהה", ["גבוהה"])] },
  { id: "phlox", label: "פלוקס", structure: "ball", words: ["פלוקס"], batch: 2, varieties: [v("open", "פתוח", ["פתוח"])] },
  { id: "asclepias", label: "אסקלפיאס", structure: "ball", words: ["אסקלפיאס"], batch: 2, varieties: [v("tuberosa", "טובורוזה", ["טובורוזה"])] },
  { id: "snapdragon", label: "לוע ארי", structure: "spike", words: ["לוע ארי"], batch: 2 },
  { id: "gladiolus", label: "סייפן", structure: "spike", words: ["סייפן"], lengthCm: 90, batch: 2 },
  { id: "veronica", label: "ורוניקה", structure: "spike", words: ["ורוניקה"], batch: 2 },
  { id: "delphinium", label: "דלפיניום", structure: "spike", words: ["דלפיניום", "דולפיניום"], lengthCm: 80, batch: 2, varieties: [{ ...v("belladonna", "בלדונה", ["בלדונה", "ענפי פריחה"]), model: "delphinium-belladonna" }] },
  { id: "stock", label: "מתיולה", structure: "spike", words: ["מתיולה"], batch: 2 },
  { id: "astilbe", label: "אסטילבה", structure: "spike", words: ["אסטילבה"], batch: 2 },
  { id: "bells-of-ireland", label: "גרין בל", structure: "spike", words: ["גרין בל", "גרינבל", "מולוצלה"], natural: "#9ec27e", batch: 2 },
  { id: "amaranthus", label: "אמרנטוס נשפך", structure: "drape", words: ["אמרנטוס"], batch: 2 },
  { id: "amaranthus-upright", label: "אמרנטוס זקוף", structure: "spike", words: ["אמרנטוס זקוף"], batch: 2 },
  { id: "limonium", label: "לימוניום", structure: "cloud", words: ["לימוניום", "עדעד"], batch: 2, varieties: [v("emily", "אמילי", ["אמילי"])] },
  { id: "solidago", label: "סולידגו", structure: "cloud", words: ["סולידגו"], natural: "#e6c84a", batch: 2 },
  { id: "curcuma", label: "קורקומה", structure: "head", head: "bract", words: ["קורקומה"], batch: 2, varieties: [v("two-tone", "דו צבע", ["דו צבע"]), v("white", "לבנה", ["לבנה"], "#f4f1ea")] },
  {
    id: "anthurium",
    label: "אנטוריום",
    structure: "head",
    head: "spathe",
    words: ["אנטוריום", "אנטורים", "אנטורי"],
    batch: 2,
    varieties: [v("small", "פרח קטן", ["פרח קטן"]), v("bordeaux", "בורדו", ["בורדו"], "#6e1b2c"), v("mini-bordeaux", "מיני בורדו", ["מיני בורדו"], "#6e1b2c")],
  },
  { id: "dendrobium", label: "סחלב דנדרוביום", structure: "orchid", head: "orchid", words: ["דנדרוביום"], batch: 2 },
  { id: "vanda", label: "סחלב וונדה", structure: "orchid", head: "orchid", words: ["וונדה"], batch: 2 },
  { id: "cymbidium", label: "סחלב צימבידיום", structure: "orchid", head: "orchid", words: ["צימבידיום"], batch: 2, varieties: [v("mini", "מיני", ["מיני"])] },
  { id: "hibiscus", label: "הביסקוס", structure: "head", head: "trumpet", words: ["הביסקוס"], batch: 2 },
  { id: "leucadendron", label: "ספארי סן סט", structure: "head", head: "bract", words: ["ספארי", "לויקדנדרון"], batch: 2 },
  { id: "pampas", label: "פמפס", structure: "blade", words: ["פמפס"], natural: "#e6dcc4", batch: 2 },
  { id: "callicarpa", label: "קליקרפה", structure: "twig", words: ["קליקרפה"], batch: 2 },
  { id: "pomegranate", label: "רימון", structure: "twig", words: ["רימון"], batch: 2, varieties: [v("black", "שחור", ["שחור"])] },
  { id: "buddha-fingers", label: "בודהה פינגרס", structure: "twig", words: ["בודהה"], batch: 2, identify: true },

  // ── batch 3 — greenery ─────────────────────────────────────────────────────────────────────────
  { id: "asparagus-virgatus", label: "אספרגוס ורגטוס", structure: "frond", words: ["אספרגוס ורגטוס", "ורגטוס"], batch: 3 },
  { id: "asparagus-meyeri", label: "אספרגוס מאירי", structure: "frond", words: ["אספרגוס מאירי"], batch: 3 },
  { id: "asparagus-myriocladus", label: "אספרגוס מרוקלאדיוס", structure: "frond", words: ["אספרגוס מרוקלאדיוס", "מרוקלאדיוס"], batch: 3 },
  { id: "asparagus-trailing", label: "אספרגוס נשפך", structure: "frond", words: ["אספרגוס נשפך"], batch: 3 },
  {
    id: "fern",
    label: "שרך",
    structure: "frond",
    words: ["שרך"],
    natural: "#88a971",
    batch: 3,
    varieties: [v("grey", "אפור", ["אפור"]), v("iron", "ברזל", ["ברזל"]), v("leatherleaf", "עלה האור", ["עלה האור"]), v("sharon", "שרון", ["שרון"])],
  },
  { id: "chamaedorea", label: "דקל חמדוראה", structure: "frond", words: ["חמדוראה"], batch: 3 },
  { id: "areca", label: "דקל אריקה", structure: "frond", words: ["אריקה"], batch: 3 },
  { id: "cycas", label: "ציקאס", structure: "frond", words: ["ציקאס"], batch: 3 },
  {
    id: "grevillea",
    label: "גרבילאה",
    structure: "frond",
    words: ["גרבילאה"],
    batch: 3,
    varieties: [v("ivanhoe", "איבנהו", ["איבנהו"]), v("thread", "חוטית", ["חוטית"]), v("golden", "מוזהבת", ["מוזהבת"]), v("leaves", "עלים", ["עלים"]), v("robusta", "רובוסטה", ["רובוסטה"])],
  },
  { id: "monstera", label: "מונסטרה", structure: "leaf", words: ["מונסטרה"], natural: "#52805a", batch: 3, varieties: [v("small", "קטן", ["קטן"]), v("medium", "בינוני", ["בינוני"]), v("large", "גדול", ["גדול"]), v("giant", "ענק", ["ענק"])] },
  { id: "aspidistra", label: "אספדיסטרה", structure: "leaf", words: ["אספדיסטרה", "מגינית"], batch: 3, varieties: [v("variegated", "מגוונת", ["מגוונת"]), v("spotted", "מנוקדת", ["מנוקדת"])] },
  { id: "alocasia", label: "אלוקסיה", structure: "leaf", words: ["אלוקסיה"], batch: 3 },
  { id: "strelitzia-leaf", label: "עלי גן עדן", structure: "leaf", words: ["גן עדן"], batch: 3 },
  { id: "aralia", label: "ארליה", structure: "leaf", words: ["ארליה"], batch: 3, varieties: [v("20", "20 ס״מ", ["20"]), v("40", "40 ס״מ", ["40"]), v("60", "60 ס״מ", ["60"]), v("fingers", "אצבעות", ["אצבעות"])] },
  { id: "washingtonia", label: "דקל וושינגטוניה", structure: "leaf", words: ["וושינגטונ"], batch: 3, varieties: [v("dyed", "צבוע", ["צבוע"]), v("cut", "גזור", ["גזור"])] },
  { id: "chamaerops", label: "שמרופס", structure: "leaf", words: ["שמרופס"], batch: 3 },
  { id: "bifi", label: "ביפי ענק", structure: "leaf", words: ["ביפי"], batch: 3, identify: true },
  { id: "phormium", label: "פורמיום", structure: "blade", words: ["פורמיום"], batch: 3 },
  { id: "sansevieria", label: "סנסיווריה", structure: "blade", words: ["סנסיווריה"], batch: 3 },
  { id: "dianella", label: "דיאנלה", structure: "blade", words: ["דיאנלה"], batch: 3, varieties: [v("green", "ירוקה", ["ירוקה"])] },
  { id: "dracaena", label: "דרצנה", structure: "blade", words: ["דרצנה"], batch: 3 },
  { id: "acorus", label: "אוקורוס", structure: "blade", words: ["אוקורוס"], batch: 3 },
  { id: "cyperus", label: "גומא", structure: "blade", words: ["גומא"], batch: 3, varieties: [v("dvora", "דבורה", ["דבורה"]), v("papyrus", "פפירוס", ["פפירוס"])] },
  { id: "equisetum", label: "שבטבט", structure: "blade", words: ["שבטבט"], batch: 3 },
  { id: "sorghum", label: "סורגום", structure: "blade", words: ["סורגום", "דורה"], batch: 3 },
  { id: "setaria", label: "זיפן", structure: "blade", words: ["זיפן"], batch: 3 },
  { id: "pennisetum", label: "זיף נוצה", structure: "blade", words: ["זיף נוצה", "פניסטום"], natural: "#7a5563", batch: 3 },
  { id: "pittosporum", label: "פיטוספורום", structure: "leafy", words: ["פיטוספורום"], batch: 3, varieties: [v("italian", "איטלקי מגוון", ["איטלקי"]), v("tall", "גבוה", ["גבוה"]), v("short", "קצר", ["קצר"])] },
  { id: "myrtle", label: "הדס", structure: "leafy", words: ["הדס"], batch: 3 },
  { id: "olive", label: "זית", structure: "leafy", words: ["זית"], natural: "#8a9a7e", batch: 3 },
  { id: "rosemary", label: "רוזמרין", structure: "leafy", words: ["רוזמרין"], batch: 3 },
  { id: "basil", label: "ריחן", structure: "leafy", words: ["ריחן"], batch: 3 },
  { id: "murraya", label: "מוראה", structure: "leafy", words: ["מוראה"], batch: 3 },
  { id: "acacia", label: "אקציה", structure: "leafy", words: ["אקציה"], batch: 3 },
  { id: "thuja", label: "ברוש טויה", structure: "leafy", words: ["טויה", "ברוש"], batch: 3 },
  { id: "kochia", label: "כוחיה", structure: "leafy", words: ["כוחיה"], batch: 3 },
  { id: "ligustrum", label: "ליגוסטרום", structure: "leafy", words: ["לוגיסטרום", "ליגוסטרום"], batch: 3, varieties: [{ ...v("dark-berry", "פרי כהה", ["פרי כהה", "פירות כהים", "פרי שחור"]), model: "ligustrum-ripe" }] },
  { id: "myrsine", label: "מריסיניה", structure: "leafy", words: ["מריסיניה"], batch: 3 },
  { id: "nandina", label: "ננדיה", structure: "leafy", words: ["ננדיה"], batch: 3 },
  { id: "schinus", label: "פילפלון", structure: "leafy", words: ["פילפלון"], batch: 3 },
  { id: "dusty-miller", label: "סביון מאפיר", structure: "leafy", words: ["סביון"], natural: "#c9ccc4", batch: 3, varieties: [v("branch", "ענף", ["ענף"]), v("leaves", "עלים", ["עלים"])] },
  { id: "guava", label: "ענפי גויאבה", structure: "leafy", words: ["גוייאבה", "גויאבה"], batch: 3 },
  { id: "ivy", label: "קיסוס", structure: "leafy", words: ["קיסוס"], batch: 3, varieties: [v("giant", "גיינט", ["גיינט"]), v("hedera", "קיסוסית", ["קיסוסית"]), v("thorny", "קיסוסית קוצנית", ["קיסוסית קוצנית"])] },
  { id: "saharon", label: "סהרון", structure: "leafy", words: ["סהרון"], batch: 3, identify: true },
  { id: "salix", label: "סליקס", structure: "twig", words: ["סליקס"], batch: 3, varieties: [v("medium", "בינוני", ["בינוני"]), v("giant", "ענק", ["ענק"])] },
  { id: "aralia-trunk", label: "גזע ארליה", structure: "twig", words: ["גזע ארליה"], lengthCm: 200, batch: 3 },
  { id: "viburnum", label: "מורן", structure: "twig", words: ["מורן"], batch: 3, varieties: [v("black", "פרי שחור", ["פרי שחור"])] },
  { id: "moss", label: "מוס", structure: "bulk", words: ["מוס"], natural: "#6f8f4e", batch: 3, varieties: [v("ball", "טרי בול", ["ball"]), v("flat", "טרי פלאט", ["פלאט"]), v("grey", "אפור טבעי", ["אפור"], "#b5b8b1")] },
  { id: "bella-macanda", label: "בלה מקנדה", structure: "leafy", words: ["בלה מקנדה"], batch: 3, identify: true },
  { id: "chondro", label: "חונדרו", structure: "leafy", words: ["חונדרו"], batch: 3, identify: true },
  { id: "yaeli", label: "יעלי", structure: "leafy", words: ["יעלי"], batch: 3, identify: true },
  { id: "yarka", label: "ירקה ירוקה", structure: "leafy", words: ["ירקה"], batch: 3, identify: true },
  { id: "ksando", label: "קסנדו", structure: "leafy", words: ["קסנדו"], batch: 3, identify: true },
  { id: "hypericum", label: "היפריקום", structure: "ball", words: ["היפריקום", "היפריקוס"], batch: 3 },
  { id: "anan", label: "ענן", structure: "cloud", words: ["ענן"], batch: 3, identify: true },

  // ── batch 4 — dried ────────────────────────────────────────────────────────────────────────────
  { id: "pampas-dried", label: "פמפס יבש", structure: "blade", words: ["פמפס"], dried: true, natural: "#d9c9a3", batch: 4, varieties: [v("preserved", "חנוט", ["חנוט"]), v("natural", "טבעי", ["טבעי"]), v("tall", "גבוה", ["גבוה"])] },
  { id: "lagurus", label: "לגורוס", structure: "blade", words: ["לגורוס", "זנב ארנב"], dried: true, natural: "#efe6cf", batch: 4 },
  { id: "typha", label: "זנב חתול", structure: "blade", words: ["זנב חתול"], dried: true, natural: "#6b4a2e", batch: 4 },
  { id: "wheat", label: "חיטה", structure: "blade", words: ["חיטה", "שיבול"], dried: true, natural: "#d7b878", batch: 4 },
  { id: "oats", label: "אוונה", structure: "blade", words: ["אוונה"], dried: true, natural: "#d9c9a3", batch: 4 },
  {
    id: "grass-dried",
    label: "גראס יבש",
    structure: "blade",
    words: ["גראס", "עשב", "פילאריס"],
    dried: true,
    natural: "#d9c9a3",
    batch: 4,
    varieties: [v("lino", "לינו", ["לינו"]), v("silver", "סילבר", ["סילבר"]), v("phoenix", "פוניקס", ["פוניקס"]), v("phalaris", "פילאריס", ["פילאריס"]), v("wild", "עשב בר", ["עשב בר"])],
  },
  { id: "setaria-dried", label: "זיפן יבש", structure: "blade", words: ["זיפן"], dried: true, batch: 4 },
  { id: "lavender", label: "לבנדר", structure: "spike", words: ["לבנדר"], natural: "#9a8bc9", batch: 4 },
  { id: "lavender-dried", label: "לבנדר יבש", structure: "spike", words: ["לבנדר"], dried: true, natural: "#8f82b5", batch: 4 },
  { id: "bells-of-ireland-dried", label: "גרין בל יבש", structure: "spike", words: ["גרין בל", "גרינבל"], dried: true, natural: "#c9c08a", batch: 4 },
  { id: "limonium-dried", label: "לימוניום יבש", structure: "cloud", words: ["לימוניום", "עדעד"], dried: true, batch: 4, varieties: [v("sensi", "סנסי", ["סנסי"])] },
  { id: "achillea", label: "אכילאה", structure: "ball", words: ["אכילאה"], dried: true, batch: 4 },
  { id: "wild-carrot", label: "גזר קיפח", structure: "ball", words: ["גזר"], dried: true, natural: "#efe9da", batch: 4 },
  { id: "gomphrena", label: "גונפרנה", structure: "ball", words: ["גונפרנה"], dried: true, batch: 4, varieties: [v("natural", "טבעית", ["טבעית"])] },
  { id: "craspedia", label: "קרספידיה", structure: "ball", words: ["קרספידיה"], dried: true, natural: "#e9b730", batch: 4 },
  { id: "ball-flower", label: "פרח כדור", structure: "ball", words: ["פרח כדור"], dried: true, batch: 4 },
  { id: "cyperus-ball", label: "גומא מיני כדורי", structure: "ball", words: ["גומא"], dried: true, batch: 4 },
  { id: "mustard", label: "חרדלית", structure: "spray", head: "star", words: ["חרדלית"], dried: true, natural: "#e2c25a", batch: 4 },
  { id: "artichoke", label: "ארטישוק", structure: "head", head: "bract", words: ["ארטישוק"], dried: true, batch: 4 },
  { id: "lotus", label: "לוטוס", structure: "twig", words: ["לוטוס"], dried: true, natural: "#8b6e4e", batch: 4 },
  { id: "cotton", label: "כותנה", structure: "twig", words: ["כותנה"], dried: true, natural: "#f2efe8", batch: 4 },
  { id: "vine", label: "זמורת גפן", structure: "twig", words: ["זמורת", "גפן"], dried: true, natural: "#6f5b45", batch: 4 },
  { id: "salix-dried", label: "סליקס צבוע", structure: "twig", words: ["סליקס"], dried: true, batch: 4 },
  { id: "corn", label: "תירס הודי", structure: "twig", words: ["תירס"], dried: true, batch: 4 },
  {
    id: "eucalyptus-dried",
    label: "אקליפטוס יבש",
    structure: "leafy",
    words: ["אקליפטוס", "אקליפוטוס"],
    dried: true,
    batch: 4,
    varieties: [v("tinted", "גוני", ["גוני"]), v("giant", "גיינט", ["גיינט"]), v("coins", "מטבעות", ["מטבעות"]), v("fruit", "פרי", ["פרי"])],
  },
  { id: "asparagus-dried", label: "אספרגוס יבש", structure: "frond", words: ["אספרגוס"], dried: true, batch: 4, varieties: [v("virgatus", "ורגטוס", ["ורגטוס"]), v("bleached", "מולבן", ["מולבן"], "#f1ede2")] },
  { id: "palm-dried", label: "דקל יבש", structure: "leaf", words: ["דקל"], dried: true, natural: "#d8c7a4", batch: 4, varieties: [v("round", "מעוגל", ["מעוגל"]), v("head", "ראש 25–30 ס״מ", ["ראש 25"])] },
  { id: "hay", label: "חציר", structure: "bulk", words: ["חציר"], dried: true, natural: "#d7c189", batch: 4 },
  { id: "moss-dried", label: "מוס חנוט", structure: "bulk", words: ["מוס"], dried: true, batch: 4 },
  { id: "pinecones", label: "אצטרובל", structure: "bulk", words: ["אצטרובל"], dried: true, natural: "#7a5a3a", batch: 4 },
  { id: "muzehevet", label: "מוזהבת", structure: "leafy", words: ["מוזהבת"], dried: true, batch: 4, identify: true },
  { id: "mashein", label: "משיין", structure: "blade", words: ["משיין"], dried: true, batch: 4, identify: true },
];
