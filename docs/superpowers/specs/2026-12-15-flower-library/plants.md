# The flower library — the plant list (2026-12-15)

The list of plants the library knows, read off the בוקי פרחים price list (`scripts/data/buki-flowers.json`,
293 rows) plus the plants today's vocabulary draws that בוקי does not sell. Companion to
[../2026-12-15-flower-library-design.md](../2026-12-15-flower-library-design.md).

**One row here = one PLANT = one model.** Varieties are settings of that model (head size, petal count,
ruffle, two tone, the number of heads or bells). A stem length is NOT a variety: it is a field on the
arrangement's flower line (DECIDE 11). "לזיהוי" = a name to be identified from its בוקי photo in its
batch; until then it is drawn as the nearest structure, marked "קירוב".

## Structures (מבנה)

| Id | מבנה | What one stem is | Examples |
|---|---|---|---|
| `head` | ראש בודד | one head on a straight stem, a leaf or two | ורד, צבעוני, גרברה, קאלה |
| `spray` | ענף מסתעף | a stem branching into 3–10 small heads | ורד ספריי, ליזיאנטוס, אלסטרומריה |
| `bells` | פעמונים | trumpets along the top of a stem | שושן |
| `spike` | שיבולת | florets up an upright spike, buds at the tip | לוע ארי, סייפן, ורוניקה |
| `drape` | אשכול נשפך | a heavy tassel hanging from the top | אמרנטוס |
| `ball` | כדור / סוכך | a dense ball or a flat umbel of florets | הורטנזיה, אסקלפיאס, קרספידיה |
| `cloud` | ענן | an airy branching panicle of tiny florets | גיפסנית, לימוניום |
| `orchid` | סחלב | an arching or upright spray of orchid flowers | פלנופסיס, דנדרוביום |
| `leafy` | ענף עלים | a branch with leaves along it | אקליפטוס, רוסקוס, פיטוספורום |
| `frond` | עלה מנוצה | a feathery or pinnate frond | שרך, אספרגוס, דקל חמדוראה |
| `leaf` | עלה גדול | one big leaf on its stalk | מונסטרה, אספדיסטרה, עלי גן עדן |
| `blade` | עלי חרב / קני / נוצה | blades, reeds, a plume or a spike of grass | פורמיום, פמפס, חיטה |
| `twig` | זמורה / פרי | a bare twig, a berried branch, a fruit or a pod on a stem | סליקס, קליקרפה, כותנה |
| `bulk` | חומר | not a stem: moss, hay, cones — laid, not inserted | מוס, חציר, אצטרובל |

**Head forms** (the bloom on `head`, `spray`, `bells`): `rosette` (a rose) · `ruffle` (a peony, a
carnation, a ranunculus) · `cup` (a tulip, a lisianthus) · `ray` (a gerbera, a daisy, a sunflower) ·
`pompon` (a ball chrysanthemum, a dahlia) · `spathe` (a calla, an anthurium) · `trumpet` (a lily) ·
`star` (a tweedia) · `bract` (a curcuma, a leucadendron) · `orchid`.

## Batch 1 — the plants most events use (the first board)

| # | צמח | מבנה · ראש | זנים (בוקי) | Today drawn as |
|---|---|---|---|---|
| 1 | ורד | head · rosette | אוולנש · אושן סונג · טיטניק · לוולי רד · מילווה · מיס פיגי · מיקמאק · סוויט אוולנש · סירקוס · פיץ׳ אוולנש · פקולטה · קול ווטר · קרונוס · ריבייבל · שרי ברנדי · שטח · כותרות (ראש בלי גבעול) | one 76 mm rose for all |
| 2 | ורד ספריי | spray · rosette | — | the same rose, larger |
| 3 | ורד אנגלי | head · rosette (cupped, many petals) | פוקסיה | the same rose |
| 4 | פיאוני | head · ruffle | (not at בוקי) | peony |
| 5 | הורטנזיה | ball · mophead | יבוא | a lumpy ball |
| 6 | ליזיאנטוס | spray · cup | 80 ס״מ · באלה · קיטומים (by colour) | a cup |
| 7 | גיפסנית | cloud | צבועה · פרח גדול · כיסופית | a lumpy ball |
| 8 | סחלב פלנופסיס | orchid · arching | ענף · פעמון | three floating blooms |
| 9 | קאלה | head · spathe | לבן · צבעוניות | a tulip cup |
| 10 | אקליפטוס | leafy | מטבעות · פרובלנטה · פרובלנטה גיינט · מקור | the one leaf blade |
| 11 | רוסקוס | leafy | רגיל · מסולסל · צבוע | the one leaf blade |
| 12 | אספרגוס פלומוזיס | frond | פלומוזיס · צבוע | the one leaf blade |

## Batch 2 — flowers

| # | צמח | מבנה · ראש | זנים (בוקי) |
|---|---|---|---|
| 13 | שושן | bells · trumpet | אוריינטלי רב פעמונים · כפול · צהוב · יפני פעמון בודד · יפני שני פעמונים · יפני רב פעמונים · פתוח |
| 14 | ליליות | bells · trumpet (small) | sweet sugar |
| 15 | אלסטרומריה | spray · trumpet (small, flecked) | יבוא · שטח |
| 16 | חרצית | head · pompon / spray · ray | רגולסקי · אקסטרה · יבוא · סנטיני (ספריי כפתורים) · ראש |
| 17 | גרברה | head · ray | רגילה · מיני · מיקרו · ספיידר · כדור · פונפון · פסטה |
| 18 | חמנייה | head · ray (large) | גדולה · ראש קטן |
| 19 | דליה | head · pompon | — |
| 20 | בבונג (קמומיל) | spray · ray (small) | שדה |
| 21 | אסטר | spray · ray (small) | שורש |
| 22 | ציפורן | head · ruffle | אמריקאית |
| 23 | ציפורן ברבטוס | ball · flat cluster | — |
| 24 | צבעוני | head · cup | יבוא |
| 25 | נורית | head · ruffle | (not at בוקי) |
| 26 | אנמונה | head · ray (dark eye) | (not at בוקי) |
| 27 | טווידה | spray · star | ורוד · לבן · תכלת |
| 28 | בוורדיה | ball · small clusters | גבוהה |
| 29 | פלוקס | ball · panicle | רגיל · פתוח |
| 30 | אסקלפיאס | ball · umbel | טובורוזה |
| 31 | לוע ארי | spike | — |
| 32 | סייפן | spike (large) | — |
| 33 | ורוניקה | spike (slim) | — |
| 34 | דלפיניום | spike | (not at בוקי) |
| 35 | אסטילבה | spike · plume | יבוא |
| 36 | גרין בל (מולוצלה) | spike · bells | עופרים |
| 37 | אמרנטוס נשפך | drape | ירוק · בורדו |
| 38 | אמרנטוס זקוף | spike | — |
| 39 | לימוניום | cloud | אמילי |
| 40 | קורקומה | head · bract | רגילה · דו צבע · לבנה |
| 41 | אנטוריום | head · spathe (flat heart) | רגיל · פרח קטן · בורדו · מיני בורדו |
| 42 | סחלב דנדרוביום | orchid · upright | ענף בודד |
| 43 | סחלב וונדה | orchid · single large | ענף |
| 44 | סחלב צימבידיום | orchid · upright, large | רגיל · מיני |
| 45 | הביסקוס | head · open bell | אדום |
| 46 | ספארי סן סט (לויקדנדרון) | head · bract on a leafy stem | מפוצל |
| 47 | פמפס טרי | blade · plume | מקומי |
| 48 | קליקרפה | twig · berries | — |
| 49 | רימון | twig · fruit | שחור |
| 50 | בודהה פינגרס | לזיהוי (twig · fruit?) | — |
| 50a | מתיולה | spike | (not at בוקי; the old vocabulary's) |
| 50b | פרזיה | spray · trumpet | (not at בוקי) |
| 50c | סולידגו | cloud | (not at בוקי) |
| 50d | לבנדר (טרי) | spike | (not at בוקי; the dried one is 116) |

## Batch 3 — greenery

| # | צמח | מבנה | זנים (בוקי) |
|---|---|---|---|
| 51 | אספרגוס ורגטוס | frond (upright, fine) | — |
| 52 | אספרגוס מאירי | frond (foxtail) | — |
| 53 | אספרגוס מרוקלאדיוס | frond (fluffy) | — |
| 54 | אספרגוס נשפך | frond (trailing) | — |
| 55 | שרך | frond | אפור · ברזל · עלה האור · שרון |
| 56 | דקל חמדוראה | frond | ענפים |
| 57 | דקל אריקה | frond | ענפים |
| 58 | ציקאס | frond (stiff) | — |
| 59 | גרבילאה | frond / leafy | איבנהו · חוטית · מוזהבת · עלים · רובוסטה |
| 60 | מונסטרה | leaf (split) | קטן · בינוני · גדול · ענק |
| 61 | אספדיסטרה (מגינית) | leaf (blade) | רגילה · מגוונת · מנוקדת |
| 62 | אלוקסיה | leaf (arrow) | עלים |
| 63 | עלי גן עדן | leaf (paddle) | — |
| 64 | ארליה | leaf (palmate) | 20 · 40 · 60 ס״מ (leaf size) · אצבעות קצר |
| 65 | דקל וושינגטוניה | leaf (fan) | צבוע · גזור · לא גזור |
| 66 | שמרופס | leaf (fan, small) | — |
| 67 | ביפי ענק | לזיהוי (leaf?) | — |
| 68 | פורמיום | blade (flax) | — |
| 69 | סנסיווריה | blade (sword) | חרבות |
| 70 | דיאנלה | blade (grass) | רגילה · ירוקה |
| 71 | דרצנה | blade (on a cane) | ענף גבוה |
| 72 | אוקורוס | blade (grass) | — |
| 73 | גומא | blade · umbrella top | דבורה · פפירוס |
| 74 | שבטבט | blade (jointed reed) | — |
| 75 | סורגום (דורה) | blade · grain head | — |
| 76 | זיפן | blade · bristle head | — |
| 77 | (פמפס — the same plant as 47) | — | — |
| 78 | סהרון | לזיהוי (leafy?) | קצר |
| 79 | פיטוספורום | leafy | איטלקי מגוון · גבוה · קצר |
| 80 | הדס | leafy (small leaves) | ענפים |
| 81 | זית | leafy (narrow, silver) | ענפים |
| 82 | רוזמרין | leafy (needles) | ענפים |
| 83 | ריחן | leafy | ענפים |
| 84 | מוראה | leafy | — |
| 85 | אקציה | leafy (fine) | — |
| 86 | ברוש טויה | leafy (scale, conifer) | — |
| 87 | כוחיה | leafy (feathery bush) | — |
| 88 | לוגיסטרום | leafy | — |
| 89 | מריסיניה | leafy (small round) | — |
| 90 | ננדיה | leafy (compound, red tips) | — |
| 91 | פילפלון | leafy (drooping) | — |
| 92 | סביון מאפיר | leafy (silver, lobed) | ענף · עלים |
| 93 | ענפי גויאבה | leafy | — |
| 94 | קיסוס | leafy (trailing) | ענפים · גיינט · קיסוסית · קיסוסית קוצנית |
| 95 | סליקס | twig | בינוני · ענק |
| 96 | גזע ארליה | twig (a trunk, 2 m) | — |
| 97 | מורן | twig · berries | פרי שחור |
| 98 | מוס | bulk | טרי בול · טרי פלאט · אפור טבעי |
| 99–104 | בלה מקנדה · חונדרו · יעלי · ירקה ירוקה · קסנדו · ענן | לזיהוי, one row each | — |

## Batch 4 — dried

| # | צמח | מבנה | זנים (בוקי) |
|---|---|---|---|
| 109 | פמפס יבש | blade · plume | חנוט יבוא · טבעי · חנוט גבוה |
| 110 | לגורוס (זנב ארנב) | blade · tuft | 50 · 100 יח׳ |
| 111 | זנב חתול | blade · cattail | יבוא |
| 112 | חיטה | blade · ear | טבעי מקומי |
| 113 | אוונה | blade · oat panicle | — |
| 114 | גראס | blade | טבעי יבוא · לינו · סילבר 70 ס״מ · פוניקס · פילאריס · עשב בר |
| 115 | זיפן יבש | blade · bristle head | — |
| 116 | לבנדר | spike | יבש מקומי |
| 117 | גרין בל מיובש | spike · bells | טבעי |
| 118 | לימוניום יבש | cloud | יבוא · סנסי |
| 119 | אכילאה | ball · flat umbel | יבוא |
| 120 | גזר קיפח | ball · umbel (lace) | — |
| 121 | גונפרנה | ball · small | טבעית · צבעונית |
| 122 | קרספידיה | ball · drumstick | צהוב |
| 123 | פרח כדור | ball | יבוא |
| 124 | גומא מיני כדורי | ball | — |
| 125 | חרדלית | spray · tiny | — |
| 126 | ארטישוק | head · thistle | — |
| 127 | לוטוס | twig · pod on a stick | — |
| 128 | כותנה | twig · bolls | ענף בודד |
| 129 | זמורת גפן | twig · vine | ענף בודד |
| 130 | סליקס צבוע | twig | — |
| 131 | אקליפטוס יבש | leafy | גוני · גיינט גוונים · מטבעות חנוט · פרי · פרי יבש |
| 132 | אספרגוס יבש | frond | ורגטוס חנוט · פלומוזיס מולבן |
| 133 | דקל יבש | leaf (spear) | מעוגל · ראש 25–30 ס״מ |
| 134 | תירס הודי | twig · cob | — |
| 135 | חציר | bulk | באלה גדולה · חבילה בינונית · חבילה קטנה |
| 136 | מוס חנוט | bulk | 0.5 ק״ג |
| 137 | אצטרובל | bulk | תפזורת |
| 138–139 | מוזהבת · משיין | לזיהוי, one row each | — |

Read off בוקי's photographs in step 7 (2026-12-19): זנב חתול = pussy willow (silver catkins on dark
twigs); תירס הודי = broomcorn (a sorghum panicle); משיין = a soft fountain-grass plume; גרין בל מיובש = the
same seed-pod wire as batch 2's גרין בל; מוזהבת has no photograph — drawn as the golden grevillea
(בוקי's "גרבילאה מוזהבת") dried, until Ravid says otherwise.

138 plants as built in step 1, from 293 בוקי rows; 11 of them "לזיהוי". The numbers above are this
page's, not ids: the exact list is the code's (`lib/catalog/flower-library/plants.ts`), and
`check:flower-library` fails if any בוקי row reads as no plant.
