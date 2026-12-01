# Three suppliers on the marketplace: כיס-אות, דקור ליין, סמי שנדליר (2026-11-22)

Ravid asked to add three suppliers (with their permission) as supplier organisations, with their
products: photographs, sizes and a 3D look that matches the photographs. He also asked for a list of
what the app cannot show of them yet, paying attention to shapes, materials and shades.

**Status.** Seeded into the **develop** database only. Production was not touched. Committed on
`feat/2026-11-25-supplier-gaps`.

**Update, 2026-11-25.** Ravid asked to close the gaps in the app itself. Eight rounds were built
(plan: [docs/superpowers/specs/2026-11-25-supplier-gaps-design.md](../superpowers/specs/2026-11-25-supplier-gaps-design.md)).
The rows were re-seeded with the new fields, and the list went from 60 gaps to 31. "What the app
gained" below says what each round built; the short version and the full list are what is still
missing. (On 2026-11-30 the item editor round gave San Tropez's striped shades their stripes; the
gap "דוגמת בד לגוון אחד" stays on the list as בקירוב — see item 2 below.)

---

## What was added

| Supplier | Login (dev) | Rows | Shades | What |
|---|---|---|---|---|
| **כיס-אות** — kiss-ot.com, Rehovot | `kiss@kiss-ot.dev` / `kiss-chairs-2026` | 26 | 83 | Chairs. The shop's 83 items are 26 models in several colours; one row per model, each colour a shade with its own photo. |
| **דקור ליין** — decor-ltd.co.il, Beit Shemesh | `decor@decor-line.dev` / `decor-line-2026` | 100 | 109 | The פמוטים (19) and כלי זכוכית (91) departments: crystal candelabra, glass candle holders, vases, cylinders, hurricanes, bowls, cake stands, drinking glasses. |
| **סמי שנדליר** — samilamp.co.il, Rishon LeZion | `sami@samilamp.dev` / `sami-lamp-2026` | 457 | 547 | The whole product catalogue (12 departments, 460 products, 3 left out). 266 hanging pieces (crystal, pendants, shades, straw, Moroccan), 121 table lamps, 45 floor lamps, 19 candle pieces, 6 others. |

Each supplier is an organisation of kind `supplier`, with a public profile (name, phone, address,
Instagram, logo) and one login. Every row is `public` and not archived, so all three appear in
/marketplace. `scripts/supplier-verify.ts` reads this back from the database: every row has a photo
and an appearance, and every shade that the supplier photographs has its own photo.

### How each product was made

- **Photographs.** Each product has the supplier's own photo, re-encoded to 1600 px and stored under
  the supplier's key prefix (R2).
  - Kiss: one photo per colour.
  - Decor: one photo per product.
  - Sami: the page's main gallery picture. The listing thumbnails on their site are blank for many
    products.
- **Sizes.**
  - Decor glassware and Sami give their sizes in the product text, and those are used.
  - Kiss publishes no sizes, and neither do Decor's candlesticks or many Sami pieces (183 of them).
    Those got the standard size for the kind of piece, marked `מידות משוערות` in the row's spec.
    Ask the suppliers for the real numbers.
- **3D.** Every row carries what the app can say about its photograph:
  - the category's style (chiavari, crossback, ghost…; crystal, prisms, empire, pendants, drums…);
  - the counts (arms, globes, tiers, strands);
  - the chandelier spec (crystals, fitting, glass mix);
  - the material (`MapAppearance.material`, per shade where it differs; see "Material" below);
  - and, for every turned piece, its **side profile traced off the photograph** (the base's
    `revolve`). That covers 91 Decor vessels and holders and 162 Sami lamps and pendants, so the
    room turns each piece to its own silhouette rather than a generic vase.
  - A Decor set of 2–3 holders at different heights is one row: the tallest piece is the base, and
    the others are shapes of their own height beside it.
- **Sami was classified photo by photo** against the app's vocabulary (5 parallel passes, every
  product's photo opened, gallery pictures fetched where the main one was an event shot). 11 rows
  are low-confidence (unclear or event-only photos). Their spec says what was seen, and they are
  worth a look with the supplier: נברשת גדילים · הידורית לד · שנדליר כריסמס · תקרת פרחים
  מלאכותיים · נברשת קני במבוק לבן · נברשת מלבן שרשראות כרום · נברשת מובייל שרשראות כרום ·
  BOLONYA · אהיל מסה שחור · אהיל קש סירת במבוק · אהיל ג׳וניור מסה נייבי.

### Material and candle spec (bug rounds D and E)

Both rounds were built while this was done (40404dc, 63aecf7), and the rows use them: every row
writes `material`, and `shadeMaterials` per shade where it differs; Decor's candelabra carry their
guards, drops, stepped heights and S-arms.

### What the app gained for them (2026-11-25)

| Round | Built | Written on |
|---|---|---|
| 1 — parts | A picture's **pieces** in their own colour and material (`MapAppearance.pieces` / `shadePieces`): a chair's frame · seat · cushion, a lamp's base · shade, a chandelier's frame · arms · shade · crystal, a candlestick's frame · arms · candles. Chairs read their material; a cushion; a straw / linen / metal pendant shade is opaque and open underneath. Editor: "חלקים". | Kiss's two-tone chairs and cushions; Sami's lamp bases (read off 114 descriptions) and 131 pendant shades; Maria Theresa's glass arms. |
| 2 — glass | The catalog's 3D pane opens on a dark studio backdrop for glass. `MapAppearance.glass`: ribs, lobes, cut diamonds, hobnail, a swirl, a scalloped or wavy lip, a gold rim, lustre — pressed into the geometry. Editor: "זכוכית". | Decor's crystal-look line; Sami's prismatic and cut glass. |
| 3 — light | An open frame (wire, bamboo, rope cage) for a pendant's or a lamp's shade; a bare-bulb pendant (Edison, tube); a cloud of drops. | Sami's cages, bare-bulb mobiles. |
| 4 — lamps | `MapAppearance.lamp`: box / hexagon / octagon shades, pleats, trim, fringe, several heads, a side arm or an arc, a wall lamp, a totem, a bare bulb on a stand. A pendant's shade reads sides, pleats, trim, fringe and the totem. Editor: "מנורה" / "האהיל". | All 24 Sami wall lamps; box shades, fringes, plissé shades, arc lamps. |
| 5 — chairs | Eight backs (ring, loops, Napoleon, lattice, bentwood, wishbone, iron scroll, bolster) and `MapAppearance.chair`: seat height (bar / counter), round seat, skirt, folding legs, fabric pattern (stripes, cane, chevron, bouclé). Straw and rattan are woven everywhere. Editor: "כיסא". | Every Kiss model. |
| 6 — candlesticks | The "fan" style; `CandleSpec.holderOnly` (the row's height is the holder's, the candle above it); a candle on every holder of a set. | Decor's MIAMI fan, every holder and set. |
| 7 — catalogue | A category for drinking glasses and plates, "כלי שולחן וכוסות". | Decor's 19 glasses. |
| 8 — crystal | The crystal piece in metal chains, wooden beads, frosted leaves, black jet, amber. | 18 Sami chandeliers. |

---

## What still does not work, or is missing — the short version

After the eight rounds, the gaps left are ordered by how many rows they touch:

1. **Construction the vocabulary has no word for** (Sami): sculpted bases (deer antlers, rococo legs,
   a mannequin leg), Moroccan and carriage lanterns (a frame, panes and a roof), tassels, bead strings
   and crystal-drop edges on a shade, printed and textured shade fabrics, blown and Tiffany glass,
   open structures that are no turned body (bundles of rods, spirals of slats), little shades on a
   chandelier's candles, irregular K9 crystal and rectangular bead curtains.
2. **One shade differs from the others in more than colour**: a chair whose striped shades are
   striped, a hurricane whose "ribbed" shade is ribbed, a honey shade with lustre. A shade can carry
   its own colour, material and pieces — and, since the item editor round's finishes, its own
   pattern, relief and lustre. San Tropez's striped shades were re-seeded with theirs (2026-11-30),
   and what is proven is the data the room is handed, asserted in Node (`check:kiss-stripes`): in
   the striped shades the seat and the back are striped (the shade's band and a cream one, 41 / 16
   mm, read off the photographs), and the bar chair's scalloped skirt is plain in the shade's colour
   (the finish model's explicit "plain", as its photographs show). The stripes' DIRECTION was then
   checked beside the eight photographs in the editor's 3D, shade by shade (2026-12-01): the seat
   runs front to back with its side as gores, as photographed, and the back pad runs top to bottom —
   which took two words, the seat "along" (a horizontal face) and the back its own "around" (a rod
   lying across; it would otherwise inherit the seat's). That much is proven. Still different from
   the photographs: the back is a rolled pad, not a round disc; the bar chair's skirt builds as
   straight pleats where the photographs scallop it; the dining chair builds a skirt its striped
   photographs lack (as before this round); and the editor's light washes the beige and brightens
   the green. So the gap stays, as בקירוב. The hurricanes have not been re-seeded yet.
3. **Not a turned body**: a rectangular tray on a foot (its relief and scalloped lip), a half-cylinder
   wall lamp, a rectangular box shade (a square one is built).
4. **Light beyond a pendant**: bare bulbs on a bar, a ring or a beam; a festoon strung between two
   points.
5. **Catalogue structure**: the sizes of one model as one card on the marketplace (each size is its
   own row today).
6. **Supplier data**: 225 rows have estimated sizes; 8 Sami lamps' descriptions do not say what the
   base is.

### Found along the way (not product gaps)

- **`scripts/supplier-buki.ts` writes a login that cannot sign in on a fresh database.** It writes
  the legacy `users.password_hash`, but Better Auth reads `auth_accounts`. Buki works on develop only
  because a migration backfilled it. The new seed writes the credential account the way
  `create-studio-account.ts` does.
- **A supplier's own catalog card shows "ללא ספק"** when a row is `rented`. A supplier is its own
  source. The seed writes `owned` for that reason. When a studio copies a row, it gets the
  category's default stock kind (`addToCatalog`).
- **The catalog's 3D pane is at most 60% of the editor**, and a small piece sits small in it.
  Wheel-zooming toward the pane's middle overshoots past a piece on the floor.
- **Sami's logo is white on transparent**, so it was not set as the profile logo: it would vanish on
  the marketplace's white card. Ask them for a dark version.
- **Decor's vase sizes.** For the tall trumpet vases, Decor's "בסיס" figure does not match the
  photograph: the foot is about half the opening. The silhouettes follow the photographs, and the
  supplier's figures stay in the spec text.

## The Sami audit (2026-11-25, evening)

Ravid checked a few Sami rows and found they did not match their types: at Sami an "אהיל" is a kind of
chandelier, not a table lamp. He asked me to go over every Sami product again, make sure the 3D matches
the product, and list the rows I am not sure about.

**What was checked.** Every row's type against Sami's own department and name, and every row's photograph
beside the app's 3D pane: all 457, captured headless, then again after the fixes.

### Types

- **The 11 rows in Sami's "אהילים" department that are lamps really are lamps.** Their photographs show a
  shade on a base (the extra gallery pictures too), and three of Sami's own names say שולחני / רצפתי.
  Sami's hanging shades (58 in "אהילים", 38 in "אהילי קש") were already chandeliers.
- **What made a hanging shade look misfiled was the app's wording**, so it changed: the `lamps`
  category is now "מנורות" (the old "מנורות ואהילים" kept as an alias, so an old CSV still imports), and
  the chandelier style every hanging shade uses, "מקבץ גלובוסים", is now "תליונים ואהילים".
- **Moved:** 46246 "שנדליר עומד" from פמוטים to a floor lamp with 13 shaded heads; 41807 פרגולות from
  "אחר" to פרגולות (an open frame; as "אחר" it was a solid block the camera stood inside); 15703 עץ לדים
  from "אחר" to a blossom tree in warm white; the two crystal-ball candle holders from a house-shaped
  lantern to a ball with its candle.

### Fixed in the data (`scripts/data/suppliers/sami.ts`: the `AUDIT` table and the rules)

- **Fabric shades hung on a cord are lampshades**, open top and bottom, from Sami's bottom diameter to
  its top one. They were the glass pendant's closed cone (a pointed hat) or closed cylinder.
- **Square and hexagonal shades only when the SHADE is.** "פלטה מרובעת", "בסיס משושה", "בלוק מלבני",
  "מסגרת מרובעת" made two dozen round shades square; "מתומנת" was missed.
- **Cages:** a tripod or lattice base is not a caged shade (15 rows); a bulb seen through its cage keeps
  the cage (it lost it to "נורה חשופה"); an open hexagonal iron lantern is an open cage.
- **Tinted Maria Theresas are tinted all over**: their crystal was cut clear, so the red ones were
  white. A shade in tinted glass tints its own crystal (GOLD ELIS's amber rods).
- **Bases and shades in their colours**: glazed and vessel-shaped bases are ceramic (as tinted metal they
  read silver); new colour words (yellow, orange, purple, mustard, mocha, light blue, burgundy, olive,
  taupe); colour words no longer match inside other words ("מלבנית", "בזיגזג", "בשוליים"); a lamp whose
  row colour names its metal reads its shade's colour from the description (a burgundy drum came out
  gold).
- **Fringes** as long as the description says (10 / 15 / 30 cm), in their own colour — at 6 cm in the
  shade's colour they vanished.
- **A traced outline already draws a totem**, so no stack on top of it (three balls were nine discs).
- **Strands**: rectangles hung with beads, chains, prisms or bamboo tubes (15793, 46186, 34945, 34950,
  34972) and rings hung with tubes, tassels or wooden beads (34973, 34974, 34928, 15773, 46344).
- **One-offs:** a cream shade over an orange glass ball base (45483); a white drum on a black tripod (15747); a leather shade is opaque (46340); opal globes on lacquered stands (46389, 46390); a
  bamboo dome on a mast (34976); a floor mirror ball is a ball (38082).

### Fixed in the app

- **A rectangle hung with strands**: a `linear` chandelier with `crystals: "strands"` is a rectangular
  frame with a curtain of strands round its edge — the plan draws a dot per strand, the room a strand
  (`rectStrands` in lib/catalog/chandelier.ts is both).
- **Stacked round shades stay round** — a totem of globes was a column of flat discs (pendants and lamps).
- **One opaque shade fills its row's height** — a 2.6 m fabric cylinder hung 1.2 m tall.
- **Stacked drum tiers can be square, hexagonal or octagonal** (`MapAppearance.lamp.sides`, editable in
  the drums style's "האהיל" group).
- **A crystal chandelier in a metal frame opens on the dark studio backdrop**, where its crystal shows;
  the cascade, basket and spiral styles count as crystal.
- **A column in metal is metal** (a gilded flower stand came out matte yellow).

### Rows to check

These build, but the 3D only approximates the photograph — mostly because the app has no way to build
what makes them what they are. They are grouped by why.

#### Small shades on the candles or arms (the app builds the candles bare)

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 15626 | נברשת אהילים מובייל פיליפ סטארק 3 קומות | 50 small cone shades on three rings | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15626&did=1152&G=9457) |
| 15629 | נברשת אתניקה זהב עם אהילי בד | 15 pleated cream shades on gold scroll arms | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15629&did=1152&G=9457) |
| 17683 | נברשת אהילים מובייל פיליפ סטארק 2 קומות | 40 black cone shades on two rings | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=17683&did=1152&G=9457) |
| 34920 | נברשת ספיידר משרדי (זרועות ארכיטקט) | 16 architect-lamp arms, a black dome shade on each | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34920&did=1152&G=9457) |
| 46220 | נברשת קריסטל 250 לבן עם אהילונים | a white shade on every arm | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46220&did=1152&G=9457) |
| 16712 | פמוט קריסטל שולחני עם אהילונים 90 ס"מ | table candelabra with small shades | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16712&did=1152&G=9457) |
| 16713 | פמוט קריסטל שולחני עם אהילונים 1.20 מ' | table candelabra with small shades | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16713&did=1152&G=9457) |
| 46246 | שנדליר עומד 13 קנים | standing chandelier, 13 small shades — now a floor lamp with 13 shaded heads | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46246&did=1152&G=9457) |

#### Empire with a ring of candle arms (the app builds the crystal basket only)

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 46016 | נברשת אימפריה רנסנס זהב | 18 candle arms round the gold basket | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46016&did=1152&G=9457) |
| 15731 | נברשת אימפריה אגס כסף 140 | 10 candle arms round the silver basket | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15731&did=1152&G=9457) |
| 15735 | נברשת אימפריה אגס כסף 210 | candle arms round the silver basket | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15735&did=1152&G=9457) |

#### Tiffany, mosaic and blown glass (built as plain tinted glass)

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 15631 | מנורת טיפאני ויטראז' תלויה | Tiffany pendant | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15631&did=1152&G=9457) |
| 15632 | נברשת טיפאני 6 ויטראז'ים | Tiffany chandelier, 6 shades | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15632&did=1152&G=9457) |
| 15635 | נברשת טיפאני 7 ויטראז'ים | Tiffany chandelier: 4 bells and a big bowl | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15635&did=1152&G=9457) |
| 34957 | נברשת פסיפס טורקית MOUNIR | Turkish mosaic cluster | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34957&did=1152&G=9457) |
| 34961 | עששית מרוקאית כד SOFIA | mosaic glass jar lantern | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34961&did=1152&G=9457) |
| 46191 | מנורה תלויה זכוכית מנופחת CHROME GLASS | cluster of mirrored blown-glass globes (one globe in the room) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46191&did=1152&G=9457) |

#### Moroccan perforated lanterns and stacked bells

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 15630 | נברשת פאנג שוואי פעמונים מרוקאים | three tiers of brass bells | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15630&did=1152&G=9457) |
| 34955 | עששית מרוקאית טוטם BILAL | a big perforated globe with smaller ones under it (now three round balls) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34955&did=1152&G=9457) |
| 34956 | עששית מרוקאית ELIAS | cluster of perforated lanterns | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34956&did=1152&G=9457) |
| 34959 | עששית מרוקאית ביצה SANA | perforated silver egg | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34959&did=1152&G=9457) |
| 34960 | עששית מרוקאית קפסולה MARYAN | perforated brass capsule | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34960&did=1152&G=9457) |
| 34954 | מנורה מרוקאית ערבסקה | perforated dome | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34954&did=1152&G=9457) |

#### Lanterns with a frame, panes and a roof

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 16691 | פנס רחוב תלוי סינגל | white Victorian glass lantern | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16691&did=1152&G=9457) |
| 46516 | נברשת פנס CHATEAU | black iron crown lantern with candles | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46516&did=1152&G=9457) |
| 16693 | פנס רחוב תלוי טריו (3 פנסים) | three lanterns on a scrolled bar | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16693&did=1152&G=9457) |
| 34988 | מנורת רצפה מרוקאית – מעמד עם פנס תלוי | a stand with a hanging Moroccan lantern (the lantern comes out too big) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34988&did=1152&G=9457) |

#### Bulbs on a bar, a beam or strings (the bulbs barely show)

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 15805 | פס נורות ליבון 3.2 מ׳ | bar of 15 bare bulbs on 1.6 m cables | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15805&did=1152&G=9457) |
| 15806 | קורת עץ אדן רכבת עם נורות ליבון | railway beam with 15 hanging bulbs | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15806&did=1152&G=9457) |
| 16686 | נברשת מגש נרות ויקינג | iron tray of pillar candles (built as a bar of bulbs) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16686&did=1152&G=9457) |
| 16674 | גרלנדת תאורה (שרשרת נורות) למטר | string lights between two points | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16674&did=1152&G=9457) |
| 34906 | שנדליר כריסמס — וילון נורות פיות | fairy-light curtain / tunnel | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34906&did=1152&G=9457) |
| 46366 | נברשת מחרוזת אופל BOLONYA | opal bead strands draped between ceiling points | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46366&did=1152&G=9457) |

#### Open wire stands, tripods and cages on their side

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 16695 | מנורת רצפה בינצ'י | open black wire hexagonal stand | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16695&did=1152&G=9457) |
| 16696 | מנורת רצפה דיימונד | open black wire diamond stand | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16696&did=1152&G=9457) |
| 15740 | מנורת רצפה טרייפוד לבן | white tripod | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15740&did=1152&G=9457) |
| 15733 | מנורת רצפה טרייפוד שחור | black tripod | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15733&did=1152&G=9457) |
| 16716 | מנורת שולחן דיימונד כלוב גיאומטרי | wire diamond cage lying on its side | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16716&did=1152&G=9457) |

#### Shapes the app has no word for

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 16675 | מנורת קונכייה תלויה - אלומיניום | a cluster of acrylic shells | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16675&did=1152&G=9457) |
| 34968 | אהיל קש סירת במבוק | a bamboo canoe | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34968&did=1152&G=9457) |
| 46232 | נברשת כדור טבעות BALL | an armillary ball of rings round 6 candles | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46232&did=1152&G=9457) |
| 34987 | מנורת רצפה עלה זהב (עלי דקל) | gold palm leaves on a bundle of rods | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34987&did=1152&G=9457) |
| 46347 | אהיל לוטוס FLORIST | lotus petals | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46347&did=1152&G=9457) |
| 15642 | מנורת צלמניה (פורטוני) | photographer's reflector dish on a tripod | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15642&did=1152&G=9457) |
| 46165 | מנורת קיר RIVA (קש וינאי) | half-cylinder cane wall lamp | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46165&did=1152&G=9457) |
| 45785 | אהיל פרנזים BARELLA | half-cylinder vault shade with fringes | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=45785&did=1152&G=9457) |
| 15763 | אהיל בד מלבני 1.80 | long fabric boxes (built as a bar of bulbs) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15763&did=1152&G=9457) |
| 16698 | קיר מנורות פחם – 11 קנים | 11 brass rods with bare bulbs — a light partition (left as 'אחר') | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16698&did=1152&G=9457) |
| 34989 | אגס אביניון – מעמד עם נברשות אמפייר | a floor stand holding a crystal chandelier (built as a floor lamp) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34989&did=1152&G=9457) |
| 35091 | נברשת קריסטל בכלוב BAKARA CAGE | crystal chandelier inside a black birdcage (no cage) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=35091&did=1152&G=9457) |
| 46160 | מנורת קיר STELLA – מפל קריסטל | crystal cascade wall lamp | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46160&did=1152&G=9457) |
| 16687 | חישוק פרחים תלוי (ויסטריה) | a cascade of wisteria (a ring of greenery) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16687&did=1152&G=9457) |
| 39892 | אהיל מקרמה | macramé with long fringe tiers | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=39892&did=1152&G=9457) |
| 34973 | שנדליר במבוק עגול 4.5 | a bamboo ring hung with long tubes — the tubes come out as short strands (also 34974, 34928, 46344) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34973&did=1152&G=9457) |

#### Groups and totems that come out small or as one

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 15772 | כדור זכוכית מונלייט שקוף תלוי | a carousel ring of clear globes | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15772&did=1152&G=9457) |
| 16690 | כדור מונלייט חלבי תלוי | a cluster of milk globes | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16690&did=1152&G=9457) |
| 46364 | מנורת טוטם ALGERO (גלילים וכדורים) | ALGERO totem of alabaster drums and balls | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46364&did=1152&G=9457) |
| 46388 | מנורת רצפה אלחוטית VIANNA כדורים | VIANNA stack of opal and gold balls | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46388&did=1152&G=9457) |
| 46363 | מנורת טוטם ALGO (3 כדורים) | ALGO three balls (small) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=46363&did=1152&G=9457) |
| 16895 | נר לד מרחף (נר שבת) תלוי | floating LED taper candles | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16895&did=1152&G=9457) |
| 34931 | מנורת נגרות — מסגרת מרובעת עם גלילים | 20 fabric cylinders in a 4.8 m frame — the cylinders come out too fat, the frame is not built | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=34931&did=1152&G=9457) |
| 16905 | אהיל דואט קאנטרי פשתן | two linen cubes side by side — one small box | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16905&did=1152&G=9457) |

#### Colour or detail to confirm

| # | המוצר | מה בצילום | |
|---|---|---|---|
| 15640 | מנורת רצפה עמוד קריסטל | the shade in the photo is metallic purple; the row says clear | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15640&did=1152&G=9457) |
| 45484 | מנורת שולחן אלחוטית LEONARDO שמנת | cream ball base comes out metal (the description names a brass disc) | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=45484&did=1152&G=9457) |
| 15693 | מראה זהב ענתיקה מגולפת | the carved gilded mirror frame is a plain mirror slab | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=15693&did=1152&G=9457) |
| 16878 | פמוט פוקסי 5 קנים שחור | black 5-cup candelabra — small in the pane, looks right | [סמי](http://www.samilamp.co.il/html5/ProLookup.taf?_ID=16878&did=1152&G=9457) |

---

## The hard pass (2026-11-26, night)

Ravid asked for all three suppliers, product by product, photograph beside 3D — "be hard: the shapes,
the material, the colour, the sizes" — and to fix what the first audit had left.

**What was checked.** Every row of the three catalogs (583), shot headless at twice the pixels of the
first audit (device scale 2, eight wheel steps in, the pane cropped to the piece), then judged on
sheets of twelve photo | 3D pairs; the rows that changed were shot again after the fixes, on photo |
before | after sheets. The sheets and the per-row notes live in the session's scratchpad
(`audit/sheets`, `audit/findings.md`) — they are working material, not part of the repo.

### Fixed in the data (143 rows)

- **כיס-אות (13).** Four chairs are the new floating-pad back (בלמונד ×2, סן טרופז ×2); six get a cane
  or chevron panel filling the back frame (צ׳יברי רשת ×2, וינה, ניירובי, ספארי, ביסטרו פריז); וגאס
  has an upholstered back pad and a SILVER frame under its white velvet (the photograph); ווש is a
  grey-brown rubbed oak, דיימונד a light oak.
- **דקור ליין (4).** The four turned-stem candelabra (NEW YORK ×2, cla300, CLT149L) stand on a traced
  crystal baluster instead of a thin white rod.
- **סמי שנדליר (126).** Sixteen woven bamboo and rattan shades are OPEN weaves (ribs and rings), not
  solid bodies; three birdcages are straight-sided; the ברברה / ראנץ׳ / טרפז / זברה family of lamps
  stands on its tall white turned baluster (eight rows); the baroque candelabra (ריקו ×2, איסט ×6)
  have S arms, drops and a slim baluster stem; eight pieces wear little shades on their candles
  (אתניקה, two red Maria Theresas, the Starck mobiles, the architect spider, the tube-shaded one,
  AQUARIUM); six fringe chandeliers carry their fringe (CALMA ×2, מובייל חבלים, מקרמה, the pink one,
  TULUM); the Tiffany drops hang level from a ring; the Moroccan bells are one totem; GOLD BAKARA is an
  empire basket; the crystal icicle is a pendant; the wisteria is a hung flower arrangement with
  trailing strands; the bamboo rings are cascades of rods; the tube fields are clouds of tubes; ALGO /
  ALGERO are totems; BOLONYA is a hoop with garlands of frosted beads; the champagne-chain canopy is a
  rectangle; and some forty sizes, colours and materials (a crystal-studded ball is crystal, not a
  wire cage; LEONARDO's balls are ceramic; a honey wood base; a cream shade that came out yellow; a
  moss-green cone; a chrome baluster that is white; a sombrero, a coolie, a decanter traced).
  Reading the after-sheets caught nine more: the two STRIP bamboo totems had become five small
  pendants (as chandeliers they took the picture's default count — `arms: 1`); the duet of linen
  boxes hangs level; the square light column is a round base with four sides, so its traced profile
  is read (a rectangular base reads none); the perspex accordion is a lit white shade, not grey
  frosted glass; the crystal-studded balls wear a hobnail relief; RIVAL is a small dome under a long
  fringe; JAPANIKA's silk is mocha; LEONARDO's orange ball is ceramic too.

### Fixed in the app

- **Chandeliers.** `ChandelierSpec.drops: "level"` hangs every pendant at one drop (Tiffany drops from
  a ring); `ChandelierSpec.armShades` (true | "tube") puts a little cone — or a frosted glass tube —
  over every candle of an arms / crystal piece, in the `shade` piece's colour and material, and the
  plan draws a ring round each light; the arms style's bead necklace obeys `crystals: "none"` (an
  all-gold piece hung garlands); the drums style reads `lamp.fringe` — a fringe under every tier; ONE
  pendant whose shade is open (a cage) or whose glass is not a closed ball (a tube, a cylinder, a
  cone, a bell, a traced bottle — judged by the profile's girth, weighed over its height) fills the
  row's height, as an opaque shade already did (a metre of glass chimney and the tall bamboo cages hung
  as 15 cm pieces on a long cord) — and is as tall as the row says and no taller, its cap inside that
  height (a ⌀90 × 20 perspex accordion was built 45 cm tall, a ⌀70 dome taller than its row); a cage's
  sticks are the shade's colour alone, never its basket weave (a dark bamboo trap's rods came out in
  the texture's pale strand); a cascade's rod is never wider than 14 mm (a 4.5 m bamboo ring hung
  balusters).
- **Chairs.** A new style `pad` "גב כרית מרחפת" (an upholstered bolster on two thin posts, a round
  padded seat); `ChairDesign.backPanel` fills a ring, a bentwood loop, a chiavari or lattice frame with a
  panel in the seat's material and weave; the two loops fill the back; a seat-back cushion sits on the
  upper part of the back (it covered a crossback's X).
- **Glass.** A crystal VESSEL (a vase, a goblet, a holder — `VESSEL_CRYSTAL`, opacity 0.42, and pressed
  clear glass at 0.5) is seen through: the viewer eases a crystal's metal and glow under 0.6 opacity,
  so Decor's crystal-look line no longer reads as opaque white plastic; the relief fades out over the
  foot and under the lip (a goblet's flat foot was scalloped); a scalloped lip is a gentle sawtooth,
  not a crown of spikes.
- **Lamps and candlesticks.** `LampSpec.base: "tripod"` — three legs leaning in from the floor;
  `CandleSpec.shades` — a little shade over every candle of a candlestick. Both in the editor.

### Still approximate

Lanterns (a frame, panes and a roof) stand in as frosted boxes or bells; Moroccan perforation,
Tiffany and mosaic glass, stripes and patterns on a shade or a base are flat colour; open wire stands
and lattice stems (בינצ׳י, דיימונד, אייפל), antlers, palm leaves, a reflector dish, a cone of rings and
a chandelier on a stand are solid guesses; bulbs on cords under a bar or a beam, a festoon between two
points, a fairy-light tunnel and a light partition are not built; a half-cylinder wall shade, a canoe
and an armillary sphere have no word; a crescent of bamboo rods (סהרון) is drawn as the full oval its
half-ring fills, and a duet of two 55 cm boxes as two 24 cm cubes (a group's globes are sized by the
footprint's short side). A pendant shade's scalloped edge and a lantern's crown are the next two
things worth building — they would close some thirty rows at once.

## Re-running, refreshing, production

```
npx tsx scripts/supplier-seed.ts <kiss|decor|sami|all> [--dry-run] [--refresh] [--no-photos]
npx tsx scripts/supplier-seed.ts gaps [--md]     # the list below, from the data
npx tsx scripts/supplier-check.ts [kiss|decor|sami]   # every row built in the 3D room
npx tsx scripts/supplier-verify.ts               # read back from the database
npx tsx scripts/supplier-profiles.ts <key> <out.json>  # the traced silhouettes, for checking
```

- **Ids.** The organisation id is UUIDv5 of the supplier's domain, and product and shade ids are
  UUIDv5 of their keys (the site's product id or SKU). Re-running adds what is new.
- **`--refresh`.** Re-applies name, size, category, appearance, spec and shades to rows that exist.
  A photo is fetched once; a shade the data drops is archived, never deleted.
- **The data.** `scripts/data/suppliers/`:
  - `kiss.ts` and `decor.ts` are hand-written, from their photographs;
  - `sami-classified.json` is the photo-by-photo classification;
  - `*-source.json` is what each site served;
  - `gaps.ts` and `sami-gaps.json` are the gaps.
- **Production.** The seed reads `DATABASE_URL`, which is develop. Seeding production needs a
  `--db` switch like `catalog:standard`'s, and a decision on whether these demo logins belong there.

---

## The full list

Each heading reads `<gap> — <kind> (<how many products>)`. The kinds:
- **חסר** — no field or picture says it.
- **בקירוב** — drawn by the nearest thing the app has.

## כיסאות

### דוגמת בד לגוון אחד — בקירוב (2)

דוגמת בד למושב ולגב בנויה (״כיסא″ → דוגמת הבד: פסים, רשת קש, שברון, בוקלה — סבב 5 של 2026-11-25), ומסבב עורך הפריטים (2026-11-30) גם גוון יכול לשאת דוגמה משלו. בגווני הפסים של סן טרופז המושב והגב בפסים, ובכיסא הבר החצאית חלקה — נבדק בנתונים שהחדר מקבל (check:kiss-stripes), ומול שמונה התמונות בעורך עצמו (2026-12-01): כיוון הפסים תואם — במושב מקדימה לאחור והצד כגזרות, בגב מלמעלה למטה (המושב ״לאורך״, והגב ״סביב״ משלו). ידוע: הגב כרית גלילית ולא דיסק עגול, חצאית כיסא הבר נבנית כקפלים ישרים ולא כגלים, כיסא האוכל בונה חצאית שאין בתמונות הפסים שלו, והאור בעורך מבהיר את הבז׳ ואת הירוק.

**מוצרים:** כיסא סן טרופז · כיסא בר סן טרופז


## זכוכית וכלים

### תבליט בזכוכית — מגש מלבני והוריקן שהתבליט שלו גוון — חסר (5)

תבליט (פסים, חריטת יהלום, נקודות, אונות, ספירלה) בנוי עכשיו בגוף המסובב עצמו — ״זכוכית״ בעורך הצורה (סבב 2 של 2026-11-25), ונכתב על כל כלי הזכוכית של דקור ליין. נשאר: מגש מלבני (אין לו גוף מסובב), והוריקן שה״פסים״ שלו הם גוון אחד מתוך כמה — תבליט לגוון בלבד אין.

**מוצרים:** מגש מלבן דמוי קריסטל על רגל · מגש מלבן דמוי קריסטל על רגל · הוריקן פתוח 2 כיוונים 5×30 · הוריקן פתוח 2 כיוונים 8×15 · הוריקן פתוח 2 כיוונים 8×30

### שפה משוננת במגש מלבני — חסר (2)

שפה משוננת / גלית בנויה עכשיו בגוף המסובב (״זכוכית״ → שפה). נשאר המגש המלבני, שאין לו גוף מסובב.

**מוצרים:** מגש מלבן דמוי קריסטל על רגל · מגש מלבן דמוי קריסטל על רגל

### הוריקן פתוח משני הצדדים — בקירוב (11)

שרוול זכוכית בלי תחתית. נבנה כצילינדר עם תחתית.

**מוצרים:** הוריקן פתוח 2 כיוונים 5×30 · הוריקן פתוח 2 כיוונים 6×30 · הוריקן פתוח 2 כיוונים 8×15 · הוריקן פתוח 2 כיוונים 8×20 · הוריקן פתוח 2 כיוונים 8×30 · הוריקן פתוח 2 כיוונים 8×40 · הוריקן פתוח 2 כיוונים 10×15 · הוריקן פתוח 2 כיוונים 10×20 · הוריקן פתוח 2 כיוונים 10×30 · הוריקן צבעוני לפמוט NEW YORK · צילינדר זכוכית לפמוט MIAMI

### מגש מלבני על רגל — חסר (2)

גוף מסובב קיים רק לצורה עגולה; מגש מלבני על רגל נבנה מתוך שתי צורות (משטח + רגל) בקטגוריית ״אחר״.

**מוצרים:** מגש מלבן דמוי קריסטל על רגל · מגש מלבן דמוי קריסטל על רגל

### ברק מתכתי לגוון אחד — בקירוב (2)

ברק מתכתי בנוי עכשיו (״זכוכית״ → ברק מתכתי) ונכתב בגביעים. בהוריקנים הברק שייך לגוון הדבש והאפור בלבד — זכוכית לגוון אין.

**מוצרים:** הוריקן פתוח 2 כיוונים 5×30 · הוריקן פתוח 2 כיוונים 8×15


## פמוטים

### זרועות מיוחדות: חריטות, צרור מוטות, אהילונים — חסר (10)

מניפה (״מניפה״), זרועות S, קומות וזרועות זכוכית / אקריליק (״חלקים″ → זרועות) בנויים עכשיו (סבב 6 של 2026-11-25). נשאר: פמוט מצרור מוטות דמוי במבוק (איסט), גוף מרובע עם זרועות שטוחות (פוקסי), חריטות על הזרועות (ריקו), אהילונים על הנרות.

**מוצרים:** פמוט ריקו חריטות זהב 12 קנים · פמוט פוקסי 5 קנים שחור · פמוט ריקו חריטות כסף · פמוט איסט 6 קנים לבן · פמוט איסט 6 קנים שחור · פמוט איסט 6 קנים סגול · פמוט איסט 6 קנים זהב · פמוט איסט 6 קנים כסף · פמוט קריסטל שולחני עם אהילונים 90 ס"מ · פמוט קריסטל שולחני עם אהילונים 1.20 מ'

### נרות צבעוניים — חסר (1)

MIAMI מוצג עם נרות דקים בצבעים שונים. הנר תמיד בצבע שעווה.

**מוצרים:** פמוט קריסטל 13 קנים דגם MIAMI


## תאורה

### מנורה עומדת (רצפה) — בקירוב (46)

המנורות הן קטגוריית שולחן; מנורה רצפתית נשמרה בשכבת רצפה עם הגובה שלה.

**מוצרים:** עמוד אור גליל קאוונטר · עמוד אור מרובע חופה · מנורת רצפה ברברה · תורן לאהיל קש · מנורת רצפה ראטן ORION · מנורת שולחן פיליפ סטארק חיתוך לייזר 1.8 מ' · מנורת עץ אלחוטית BIANCA · מנורת רצפה אלחוטית VIANNA כדורים · מנורת רצפה אלחוטית WHITE PILLAR · מנורת רצפה אלחוטית BLACK PILLAR · מנורת רצפה קונוס פיליפ סטארק – לבן · מנורת רצפה איטלקית 2 מטר · מנורת רצפה פיליפ סטארק חיתוך לייזר · מנורת רצפה עמוד קריסטל · פנס רחוב פריזאי – 3 פנסים · ועוד 31

### פנס מרוקאי (מתכת מחוררת וזכוכית צבעונית) — חסר (16)

חירור בתבנית, זכוכיות צבעוניות, כיפה בצל. נבנה כאהיל/פנס חלק.

**מוצרים:** עששית מרוקאית ביצה זהב · נברשת פאנג שוואי פעמונים מרוקאים · מנורה מרוקאית ערבסקה · עששית מרוקאית טוטם BILAL · עששית מרוקאית ELIAS · נברשת פסיפס טורקית MOUNIR · מנורה מרוקאית פעמון LAFITA · עששית מרוקאית ביצה SANA · עששית מרוקאית קפסולה MARYAN · עששית מרוקאית כד SOFIA · מנורה מרוקאית מתומנת SAHARA · מנורת שולחן טיפאני שני פנסים · מנורת שולחן MOUNIR פסיפס טורקי · מנורת קיר טפאו (פנס תכשיטים) · מנורת רצפה מרוקאית – מעמד עם פנס תלוי · ועוד 1

### צורת גוף שאין לה סגנון — בקירוב (133)

הגוף נבנה מהסגנון הקרוב ביותר; ראה הערת השורה.

**מוצרים:** מנורת טיפאני ויטראז' תלויה · נברשת טיפאני 6 ויטראז'ים · נברשת טיפאני 7 ויטראז'ים · נברשת אימפריה אגס כסף 100 · נברשת אימפריה אגס כסף 140 · נברשת אימפריה אגס כסף 210 · נברשת גדילים · אהיל קריסטל ענבר מלבני · נברשת מלבן גבישי קריסטל · מנורה תלויה זכוכית הילטון · נברשת פריזמה זהב מלבנית · נברשת קריסטל עם טיובות · עששית מרוקאית כד SOFIA · נברשת קריסטל בכלוב BAKARA CAGE · מנורה תלויה זכוכית מנופחת GOLD GLASS · ועוד 118

### בסיס המנורה — התיאור לא אומר ממה — בקירוב (6)

לבסיס יש עכשיו חומר וצבע משלו (״חלקים״ → בסיס, סבב 1 של 2026-11-25), והוא נקרא מתיאור הספק ("רגל שמנת מחורטת", "בסיס קרמיקה"). בשורות האלה התיאור לא אומר ממה הבסיס או באיזה צבע — הבסיס נשאר מתכת בגוון כהה. להשלים מהספק.

**מוצרים:** נברשת מפל פריזמה PRESTIGE · מנורת פנס ימי Sea Lamp · נברשת קרמיקה 12 קנים ירוק-זהב · מנורת שולחן אלחוטית ZIGA פסים · מנורת שולחן אלחוטית LOREN אהיל אובלי · מנורת קשת סלון (ארקו)

### גדילים, חרוזים וטיפות על האהיל — חסר (30)

פרנזים וקנט בשולי האהיל בנויים עכשיו (״מנורה״ / ״האהיל״ → פרנזים, קנט — סבב 4 של 2026-11-25), לאהיל של מנורה ושל גוף תלוי. נשאר: גדילים ומחרוזות חרוזים, שוליים של טיפות קריסטל, פנים האהיל בצבע אחר, מסמרות ומקרמה.

**מוצרים:** עששית מרוקאית ביצה זהב · נברשת פאנג שוואי פעמונים מרוקאים · פעמון זכוכית תלוי עם גדיל · מנורה מרוקאית ערבסקה · מנורת קונכייה תלויה - נחושת · מנורת קונכייה תלויה - אלומיניום · מנורת אהיל מתכת שחור-זהב (ביט) · נברשת מובייל חבלים 3 קומות · אהיל שיפון שמנת · אהיל פשתן שק · אהיל גליל בוקה · אהיל גליל צר 2 מטר · אהיל בד גריי גדול · אשכול אהילי בד טריו גריי · אשכול אהילי בד קוואטרו גריי · ועוד 15

### הדפס ומרקם על בד האהיל — חסר (27)

אהיל קפלים (פליסה) בנוי עכשיו (״מנורה״ → אהיל קפלים). נשאר: הדפס (דמשק, זברה, פסים), סמוקינג, פשתן גס, נוצות, עור, תחרה ובלוקי צבע — הבד בצבע אחיד.

**מוצרים:** מנורת אהיל מתכת מסולסל סאני · אהיל בד קונוס 80 · אהיל שיפון שמנת · אהיל אקורדיון פרספקס · אהיל גליל כריסטופר · מנורת שולחן אהיל נוצות · מנורת שולחן זברה · מנורת שולחן ראנץ׳ בראון · אהיל במבוק TIPPY LEATHER · אהיל פרנזים SAFIRA · אהיל פרנזים SOUL · אהיל פרנזים MARINA · אהיל עור LEATHER SHADE · מנורת שולחן עמוד פיליפ סטארק חיתוך לייזר · מנורת שולחן אפריקאי אהיל פעמון עם פרנזים · ועוד 12

### חצי־גליל צמוד לקיר, אוריגמי ואהיל מלבני — חסר (33)

אהיל מרובע, משושה ומתומן בנוי עכשיו (״מנורה״ / ״האהיל״ → צורת האהיל). נשאר: חצי־אליפסה (D) וחצי־גליל צמוד לקיר, אוריגמי בפאות, אהיל מלבני (לא ריבועי) ובסיס מרובע לגוף תלוי.

**מוצרים:** פמוט פוקסי 5 קנים שחור · מנורת נגרות — מסגרת מרובעת עם גלילים · אהיל בד מלבני 1.80 · סהרון במבוק · אהיל פרנזים BARELLA · מנורת שולחן עמוד פיליפ סטארק חיתוך לייזר · מנורת שולחן מתכת מסולסל · מנורת שולחן פנינה פורצלן לבן · מנורת שולחן אפריקאי אהיל פעמון עם פרנזים · מנורת שולחן צ'מפיון כד עם ידיות · מנורת שולחן פיליפ סטארק חיתוך לייזר 1.8 מ' · מנורת ג'אז שולחנית קטנה · מנורת שולחן אלחוטית STEFANO · מנורת שולחן אלחוטית LEONARDO שחור · מנורת שולחן אלחוטית LEONARDO כתום · ועוד 18

### כלוב ומסגרת פתוחה — בנברשות שאינן גוף תלוי או מנורה — חסר (20)

מסגרת פתוחה בנויה עכשיו (״חלקים״ → אהיל → מסגרת פתוחה, סבב 3 של 2026-11-25): צלעות וטבעות לפי צורת האהיל, והנורה נראית דרכן — לגוף תלוי ולמנורה. נשאר: שלד פתוח בנברשות אחרות (כלוב סביב נברשת קריסטל, סל מסריג, מסגרת גיאומטרית שאינה מסובבת).

**מוצרים:** נברשת קריסטל בכלוב BAKARA CAGE · נברשת קריסטל GOLD BAKARA · נברשת סל קריסטל GALA · נברשת ברזל הכס עלים · חופת טבעת זהב אולה 4 מ׳ · ג׳ונגל לייט — תקרת ירק עם כלובים · נברשת מלבן שרשראות שמפניה · נברשת מובייל שרשראות כרום (מפל) · נברשת כדור טבעות BALL · אהיל דיור · מנורת טריפוד שחורה אהיל תוף · מנורת שולחן סינגל ספירלה זהב · מנורת שולחן אלחוטית LIO אהיל אוריגמי · מנורת צלמניה (פורטוני) · מנורת רצפה קונוס טבעות · ועוד 5

### נורה חשופה — במנורה, בפס ובטבעת — חסר (16)

נורה חשופה בנויה עכשיו לגוף תלוי (״נורה חשופה״ + צורת ״נורת אדיסון״ / ״נורת צינור״): הזכוכית היא הנורה, חוט הלהט מואר. נשאר: מנורה בלי אהיל, ונורות חשופות בפס, בטבעת ובקורה.

**מוצרים:** פס נורות ליבון 3.2 מ׳ · קורת עץ אדן רכבת עם נורות ליבון · מנורת אהיל מתכת מסולסל סאני · טיובת זהב תלויה עם נורה · טיובות כרום/זהב מבריק תלויות · נברשת מולקולות 9 קנים · נברשת AQUARIUM · שנדליר במבוק מלבן · שנדליר במבוק עגול 4.5 · סהרון במבוק · אהיל במבוק RING STRIP · אהיל במבוק STRIP BELL · אהיל במבוק STRIP LEVEL · אהיל במבוק STRIP CONE · קיר מנורות פחם – 11 קנים · ועוד 1

### כבלים באורכים שונים — בפס, בטבעת, ופסטון בין נקודות — חסר (7)

ענן גלובוסים (״ענן — כל כבל באורך משלו״) בנוי עכשיו לגוף תלוי. נשאר: נורות על כבלים מפס או מטבעת, צבע הכבל, ופסטון נורות שנמתח בין שתי נקודות.

**מוצרים:** נברשת גדילים · כדור זכוכית מונלייט שקוף תלוי · פס נורות ליבון 3.2 מ׳ · קורת עץ אדן רכבת עם נורות ליבון · גרלנדת תאורה (שרשרת נורות) למטר · שנדליר כריסמס — וילון נורות פיות · נברשת מחרוזת אופל BOLONYA

### זרוע ארכיטקט, פנס כביש, מעמד לתליית גופים — חסר (14)

כמה ראשים על זרועות, זרוע לצד ומנורת קשת בנויים עכשיו (״מנורה״ → ראשים, זרועות). נשאר: זרוע ארכיטקט מתקפלת, פנס רחוב עם כמה פנסים, ומעמד רצפה שגופי תאורה תלויים ממנו.

**מוצרים:** נברשת טיפאני 6 ויטראז'ים · נברשת טיפאני 7 ויטראז'ים · נברשת קרני צבי ארמאני · מנורת פנס ימי Sea Lamp · פנס רחוב תלוי טריו (3 פנסים) · נברשת ספיידר משרדי (זרועות ארכיטקט) · תורן לאהיל קש · אהיל מטריה OMBRELLA · אהיל קטיפה CABARET אדום · אהיל קטיפה CABARET כחול · מנורת צלמניה (פורטוני) · בראסרי אביניון – מעמד עם כדורים תלויים · אגס אביניון – מעמד עם נברשות אמפייר · מנורת רצפה פיור

### גופים מוערמים בצורות שונות — חסר (9)

טוטם של אהילים / כדורים זהים זה מעל זה בנוי עכשיו (״אהילים בטור״). נשאר: צורות שונות או גדלים יורדים באשכול אחד, פעמונים בקומות תחת כתר.

**מוצרים:** מנורה מרוקאית מתומנת SAHARA · מנורת טוטם ALGERO (גלילים וכדורים) · נברשת אשכול כדורי אופל CASCADA · מנורת שולחן Air Light · אהיל כוורת במבוק · אהיל במבוק RING STRIP · אהיל במבוק STRIP BELL · אהיל במבוק STRIP LEVEL · אהיל פרנזים BELLA VISTA

### אהילונים על הקנים — חסר (18)

זרועות הזכוכית של מריה תרזה נבנות עכשיו מזכוכית (״חלקים״ → זרועות). חסר עדיין: אהיל קטן מבד על כל נר.

**מוצרים:** נברשת אתניקה זהב עם אהילי בד · נברשת אימפריה אגס כסף 100 · נברשת אימפריה אגס כסף 140 · נברשת אימפריה אגס כסף 210 · פמוט ריקו חריטות זהב 12 קנים · פמוט ריקו חריטות כסף · נברשת אימפריה רנסנס זהב · נברשת אהילים מובייל פיליפ סטארק 3 קומות · נברשת אהילים מובייל פיליפ סטארק 2 קומות · נברשת איירון גולד 18 קנים · נברשת איירון גולד 18 קנים · פמוט קריסטל שולחני עם אהילונים 90 ס"מ · פמוט קריסטל שולחני עם אהילונים 1.20 מ' · מנורת קיר קנים קריסטל שקוף – 2 קנים · מנורת קיר קנים קריסטל שחור – 2 קנים · ועוד 3

### סוגי קריסטל: גבישים לא סדירים, מנסרות במלבן, צנצנות — חסר (11)

הקריסטל בחומר ובצבע משלו בנוי עכשיו (״חלקים″ → קריסטל: שרשראות מתכת, חרוזי עץ, עלים ומוטות חלביים, טיפות שחורות, ענבר — סבב 8 של 2026-11-25). נשאר: גבישי K9 לא סדירים, וילון חרוזים ישר בקופסה מלבנית, מנסרות סביב מלבן, צנצנות תלויות — צורת החרוז עצמה.

**מוצרים:** נברשת מלבן גבישי קריסטל · נברשת מפל קריסטל MEGA K9 · נברשת מפל קריסטל K9 · נברשת מפל שרשראות קריסטל VARCHELI · נברשת AQUARIUM · מנורת שולחן אהיל סברובסקי על עמוד ברזל · מנורת קיר קנים קריסטל שקוף – 2 קנים · מנורת קיר קנים קריסטל שחור – 2 קנים · מנורת קיר טפאו (פנס תכשיטים) · מנורת קיר BLAZE · מנורת קיר STELLA – מפל קריסטל

### זכוכית מיוחדת: טיפאני, פסיפס, מנופחת — חסר (18)

זכוכית פריזמטית / הולופן (פסים), קריסטל חתוך וברק אירידסנט בנויים עכשיו (״זכוכית״, סבבים 2 ו־8 של 2026-11-25). נשאר: ויטראז׳ טיפאני, פסיפס טורקי, זכוכית מנופחת לא סימטרית, פאייטים ואבנים משובצות.

**מוצרים:** מנורת טיפאני ויטראז' תלויה · נברשת טיפאני 6 ויטראז'ים · נברשת טיפאני 7 ויטראז'ים · מנורה תלויה זכוכית ארובה מרטין · מנורה תלויה זכוכית ארובה ניאו · מנורה תלויה זכוכית הילטון · נברשת פסיפס טורקית MOUNIR · עששית מרוקאית כד SOFIA · מנורה תלויה זכוכית מנופחת GOLD GLASS · מנורה תלויה זכוכית מנופחת CHROME GLASS · כדור קריסטל לשולחן - כסף · כדור קריסטל לשולחן - זהב · מנורת עלי זהב/כסף תלויה (פאייטים) · נברשת חישוק DECORATION LAMP · כדור מראה צבעוני (אירידסנט) · ועוד 3

### פנס: מסגרת, דפנות זכוכית, גג ופיניאל — חסר (18)

פנסי כרכרה ורחוב, עששית מרובעת עם גג פירמידה, פנס מלכותי, פנסים מרוקאיים עם מכסה, צוואר משפך ופיניאל, סריג משרבייה, פנס משי אסייתי, בולארד. אין סגנון פנס — נבנה כאהיל עגול.

**מוצרים:** עששית מרוקאית טוטם BILAL · עששית מרוקאית ELIAS · נברשת פסיפס טורקית MOUNIR · עששית מרוקאית קפסולה MARYAN · עששית מרוקאית כד SOFIA · עששית עץ אותנטית 45 ס״מ · פנס רחוב תלוי סינגל · פנס רחוב תלוי טריו (3 פנסים) · מנורת כלוב קינג (פנס משושה) · נברשת פנס CHATEAU · פנס משי JAPANIKA · פנס רחוב פריזאי – 3 פנסים · פנס רחוב טוסקני – 3 פנסים · מגה פנס רחוב ויקטוריאני – 5 פנסים · עמוד תאורה לגינה גארדן · ועוד 3

### בסיס פיסולי: רגליים מסולסלות, קרניים, ידיות, חיתוכי לייזר — חסר (21)

רגל רוקוקו/ביסטרו, קרני צבי, רגל מניקין, ידיות לולאה, עיטורי לירה ועלי דקל חתוכי לייזר, בלוסטר עם תבליט, צוואר צר ארוך, קישוט מעל האהיל. הבסיס הוא גוף מסובב חלק.

**מוצרים:** מעמד רומי לפרחים מוזהב 1.20 · אהיל במבוק מגה פחם · אהיל במבוק BEE TRAP · אהיל ראטן CRICKET BAMBOO · אהיל ראטן WITCH · מנורת שולחן עמוד פיליפ סטארק חיתוך לייזר · מנורת שולחן צ'מפיון כד עם ידיות · מנורת שולחן עמוד ברזל אהיל זהב · מנורת שולחן פיליפ סטארק חיתוך לייזר 1.8 מ' · מנורת שולחן פוקס כלוב כדור · מנורת שולחן גבוהה SEXY LADY רגל מניקין · מנורת שולחן אלחוטית CARINA כד עם ידיות · מנורת שולחן אלחוטית ZARA אמפורה · מנורת שולחן אלחוטית ZORO · מנורת שולחן אלחוטית DELI פמוט מגולף · ועוד 6

### מבנים פתוחים מבמבוק, עץ וחבל — שאינם אהיל מסובב — חסר (15)

אהיל פתוח מבמבוק / ראטן / עץ בנוי עכשיו (״מסגרת פתוחה״ בחומר האהיל). נשאר: צרורות מוטות, וילון צינורות, רצועות בספירלה, פמוט מצרור מוטות, קורת עץ — מבנים שאינם גוף מסובב.

**מוצרים:** פמוט איסט 6 קנים לבן · פמוט איסט 6 קנים שחור · פמוט איסט 6 קנים סגול · פמוט איסט 6 קנים זהב · פמוט איסט 6 קנים כסף · קורת עץ אדן רכבת עם נורות ליבון · נברשת קני במבוק לבן · אהיל פשתן שק · אהיל קש סירת במבוק · שנדליר במבוק מלבן · שנדליר במבוק עגול 4.5 · סהרון במבוק · אהיל נצרים TARGET · אהיל חבל 7 קומות · קיר מנורות פחם – 11 קנים

### תאורה עם פרחים וירק — חסר (6)

נברשת עטופה פרחים נשפכים, גדילי פרחים מחישוק, זר סביב שולי אהיל, קנופי ירק עם כלובים. נברשת ופרחים הם שני פריטים — אין שילוב בפריט אחד (אפשר כפריט מורכב, שאינו מתפרסם).

**מוצרים:** חישוק פרחים תלוי (ויסטריה) · מנורת יהלום זהב (טרריום) · תקרת פרחים מלאכותיים עם נברשות · מנורת יהלום רוז גולד עם פרחים · ג׳ונגל לייט — תקרת ירק עם כלובים · אהיל בד קלף בייבי מסה

### צורות גוף מיוחדות — חסר (7)

צדפה פתוחה, עלי כותרת, שוליים רחבים שטוחים (כובע), פלך, דיסק אנכי, צינורות בטבעות קונצנטריות, כוכב, מסגרת תקרה צפה, מסגרת גיאומטרית על פני האהיל.

**מוצרים:** מנורת קונכייה תלויה - נחושת · מנורת קונכייה תלויה - אלומיניום · נברשת טיובות זהב 2 קומות · נברשת מולקולות 9 קנים · אהיל במבוק SOMBRERO · אהיל לוטוס FLORIST · מנורת שולחן אלחוטית LOREN אהיל אובלי

### כמה מידות של אותו דגם — כרטיס אחד — חסר (25)

כל מידה יכולה להיות שורה משלה (שם + מידה) — כך הצעת המחיר, המלאי והתוכנית יודעים את גודלה. מה שאין: קיבוץ המידות / הצבעים של דגם אחד לכרטיס אחד בשוק הספקים, עם בחירת מידה. בשורות האלה נרשמה מידה אחת והשאר בהערה.

**מוצרים:** מנורת אהיל מתכת שחור-זהב (ביט) · אהיל תוף ענק · אהיל קש כיפה · אהיל כוורת במבוק · תורן לאהיל קש · פנס משי JAPANIKA · אהיל במבוק TUBE NET · אהיל במבוק SKIN NET · אהיל במבוק CASK · אהיל במבוק SQUEEZED NET · אהיל דיור · אהיל חבל 7 קומות · אהיל קטיפה CABARET אדום · אהיל קטיפה CABARET כחול · אהיל קטיפה CABARET ירוק · ועוד 10

### פריטי דקור שאינם תאורה — חסר (15)

מראות קיר, כדורי מראה ודיסקו, עץ לדים, מגן רוח, פרגולה להשכרה כמסגרת, נר בודד/נרות על מגש תלוי. נשמרו בקטגוריה הקרובה (אחר / פמוטים).

**מוצרים:** פרגולה להשכרה · מראה זהב ענתיקה מגולפת · עץ לדים 3.5 מ׳ · מגן רוח זכוכית לנר (צ׳ימני) · מנורת כלוב ציפורים עם נורת פחם · נברשת מגש נרות ויקינג · נר לד טי-לייט · נר לד עמוד 7×10 · הידורית לד (נר ביצה) · כדור דיסקו מראות 40 ס״מ · כדור מראה כסף ענק · כדור מראה זהב ענק תלוי · כדור מראה כחול ענק תלוי · כדור מראה אדום ענק תלוי · כדור מראה צבעוני (אירידסנט)


## כללי

### מידות לא פורסמו — חסר (225)

הספק לא מפרסם מידות למוצר הזה; המידות בשורה הן הערכה סטנדרטית לסוג, ומסומנות ״מידות משוערות״ במפרט.

**מוצרים:** כיסא צ׳יברי · כיסא עץ צ׳יברי רשת · כיסא צ׳יברי עץ לבן גב רשת · כיסא עץ ווש משופשף · כיסא נפוליאון · כיסא ונציה · כיסא שאנל · כיסא איקסים · כיסא וינה · כיסא עץ דיימונד · כיסא עץ ניירובי · כיסא עץ ספארי · כיסא עץ קרוס בהיר · כיסא אוסטרלי · כיסא וגאס · ועוד 210


## לא נכנסו לקטלוג

- נורת פחם (אדיסון) — נורת פחם (אדיסון) עם פילמנט גלוי — נורה בודדת שמלבישים בכלובים ובבתי מנורה, לא פריט עצמאי
- אהילי כוס לנברשת — לא פריט עומד בפני עצמו: אהילי "כוס" קטנים מבד קפלים שמלבישים על נורות הנר של נברשת קריסטל (בצילום בזהב-זית על נברשת 15 זרועות)
- אהילי כוס פרנזים לנברשת — לא פריט עומד בפני עצמו: אהילי כוס קטנים עם שוליים של פרנזים/גדילים ותחרה (שמנת, לבן, אדום, אפור) על זרועות נברשת קריסטל
