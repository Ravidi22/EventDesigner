# Closing the supplier gaps: what the app needs so כיס-אות, דקור ליין and סמי שנדליר look like their photos (2026-11-25)

**Ravid's ask (2026-11-25):** "fix / add the gaps to the app to be able to create those missing
products; some of them might be already in the code — check first."

**The input** is the gaps list in [docs/suppliers/2026-11-22-kiss-decor-sami.md](../../suppliers/2026-11-22-kiss-decor-sami.md):
60 gaps over 583 supplier rows, each with the products it affects. The judge is the same as there:
each supplier photo set beside what the app builds.

**Branch:** `feat/2026-11-25-supplier-gaps`, off master at 86b103d. Each round is one commit. The
other session's uncommitted `app/(app)/outputs/*` and `app/globals.css` stay out.

---

## 1. Checked first: what the code already does

| Gap (report heading) | What is already there | Verdict |
|---|---|---|
| סט של כמה פריטים בגבהים שונים (11) | A row of several shapes, each with its own `zMm`/`heightMm`/`revolve`/`material`/`style`. Decor's holder sets are seeded this way. | **Covered.** Mark it built, not a gap. |
| כבלים באורכים שונים (pendant groups) | `globeRise` gives every globe of a `pendants` group its own drop. | **Covered for groups.** Bulb clouds and festoons are still missing (round 3). |
| חומר לכל צורה | `ShapePart.material`, `baseMaterial`, `shadeMaterials` (round D). | Exists, but chairs, lamps and pendant shades **never read it** (round 1). |
| זרועות זכוכית, נרות צבעוניים | `CandleSpec` (kinds, guards, drops, heights, S-arms). The product material is read for the frame and the arms together. | Partly. Arms and candles in their **own** material and colour are round 1. |
| גובה הפמוט מול הנר | `CandleSpec.heightMm` exists, but `turnedCandlestick` still builds the holder at 0.78·h. | Round 6. |
| מנסרות (prisms) | `prisms` chandelier style. | Covered for that kind. Chains, wooden beads and leaves are round 8. |
| צורת גוף שאין לה סגנון (133) | The body profile (`revolve`) plus the category's profile tiles. | **Covered** (approx). |
| מנורה עומדת (46) | A lamp row of any height. Its body is read from the profile. | **Covered** (approx). Several heads and the arc are round 4. |
| מידות לא פורסמו (225), תמונה אחת | — | Not an app gap: the suppliers have to send them. |

Everything else is missing and is built below.

---

## 2. The rounds

The order follows the report's priority: how many rows a round fixes, and how much it shows.

| Round | What | Rows it fixes (about) |
|---|---|---|
| 1 | Parts of one product in their own colour and material: chairs, lamps, pendants, candlesticks, chandelier arms | 330 |
| 2 | Glass you can see, and glass with relief: the pane backdrop; ribs, cut, hobnail; scalloped rims; a gold rim; lustre; pleated shades | 170 |
| 3 | Light without a shade: bare bulbs, bulb clouds, open wire frames | 115 |
| 4 | Lamp construction: square and hexagonal shades, fringe and trim, several heads, wall lamps, lanterns, stacked globes | 200 |
| 5 | Chair designs: new backs, a round seat, a skirt, bar height, folding legs, fabric patterns | 45 |
| 6 | Candlesticks: a fan of arms, the holder at its real height | 25 |
| 7 | Catalogue structure: a tableware category, and sizes as one family | 45 |
| 8 | Crystal kinds: metal chains, wooden beads, leaves | 28 |

After every round:
- Write the new fields onto the supplier rows (`kiss.ts`, `decor.ts`, the Sami mapping) and re-run
  `supplier-seed.ts all --refresh` on develop.
- Re-shoot the comparisons.
- Remove the fixed gaps from `gaps.ts` / `sami-gaps.json`, and regenerate the report's list.

---

## 3. Round 1 — every part in its own colour and material

### What is wrong

The chair, lamp, pendant and candlestick recipes are built in one tone:
- A chair's frame is `darkened(tone)` and its seat is the tone.
- A lamp's base is `metal(darkened(tone))` and its shade is `cloth(tone)`.
- A pendant's shade is always glass, its finish read off the shade's name.

None of them reads the row's material, except candlesticks, which read one material for the frame
and the arms together.

### Decision: one model, the picture's PIECES (DECIDE 1)

Bug round DECIDE 7 said a recipe with distinct parts gets per-part fields. This round makes those
fields one shared thing rather than a field per spec:

```ts
// lib/catalog/pieces.ts
type PieceKey = "frame" | "seat" | "cushion" | "base" | "shade" | "arms" | "candles" | "crystal";
interface PieceLook { colour?: string; material?: Material }

MapAppearance.pieces?: Partial<Record<PieceKey, PieceLook>>          // the row's
MapAppearance.shadePieces?: Record<variantId, Partial<Record<PieceKey, PieceLook>>>  // per shade
```

- **Each kind names its pieces** (`PICTURE_PIECES`):
  - chair: frame · seat · cushion
  - lamp: base · shade
  - chandelier: frame · arms · shade · crystal
  - candlestick: frame · arms · candles
- **What a piece is when nothing is set** is exactly today's recipe (`PIECE_DEFAULT`). It either
  follows the shade (`tone`), or follows it a step darker (`darker`, today's frame), or has its own
  colour (the candles' wax).
- **Resolution, most specific first:**
  1. the shade's piece look;
  2. the row's piece look;
  3. the default.
- **The material:**
  1. the piece's own;
  2. else the product's or the shade's material (`materialOf`), where the kind lets the product's
     material reach that piece;
  3. else today's guess.

  The product's material reaches:
  - every chair piece;
  - a lamp's base;
  - a chandelier's frame and arms;
  - a candlestick's frame and arms.

  It never reaches a lamp's shade (cloth by nature), the candles (wax) or crystal.

**Absent means the old picture, to the digit.** `check:pieces` asserts that a row with no `pieces`
resolves to today's tones and kinds.

### Chairs

- `chairParts` takes a `ChairLook` (seat · frame · cushion as `MaterialRef`s) in place of a tone.
  A plain tone still builds today's chair, and `chairRequest` keys the instance on the look.
- **New `MapAppearance.chair` (`ChairSpec`)**, starting with `cushion`:
  - none · seat · seat-back;
  - a cushion is a soft pad on the seat (and on the back), in the cushion piece's look.
  - Round 5 adds the rest of the spec.
- Read everywhere a chair is built:
  - a chair on its own;
  - the ring round every table (`chairSpecOf` resolves the look from the chair row and its shade);
  - chair rows (`build.ts`).

  The venue's seating and banquettes keep their plain tone.

### Lamps

`lampBody`:
- The base is built in the base piece's material and colour: ceramic, marble, wood, crystal. The
  default stays metal, a step darker than the shade.
- The shade is built in the shade piece's material. The default is cloth.
  - **Rattan** is woven: a fabric surface with the weave texture.
  - **Metal** is an opaque, lit metal shade.
  - **Glass** is see-through, with the bulb visible.
  - It is still lit from inside.

### Pendants (the chandelier `pendants` style)

The shade piece's material wins over `glassFinishOf`:
- **Fabric, rattan or metal:** an opaque shade, lit from inside, open underneath (a lathe without a
  bottom cap). The bulb hangs inside it.
- **Glass materials:** today's glass, in that finish.

This fixes 117 Sami rows.

### Candlesticks and chandelier arms

- **Candlesticks:** `arms` and `candles` pieces.
  - Glass or acrylic arms (Maria Theresa, Decor's crystal arms).
  - Coloured tapers: the candles' colour.
- **Chandeliers:** `frame` (today's `frameMaterial`), `arms` (37 Maria Theresa rows: glass arms
  with cups), and `crystal` (its colour: amber or smoke crystal).

### Plan

- The plan's chair already draws the seat and the back apart; they take the seat and frame
  colours.
- A lamp's plan shows the shade from above, so the shade colour.
- Nothing else on the plan changes.

### Editor

- **"חלקים" group** in the shape editor's item groups (nothing selected), shown for kinds with
  pieces. One row per piece:
  - its colour: "כמו הגוון" or a pinned swatch;
  - its material: `Select`.
- **Shades:** when the row has shades, a switch "לגוון <name> בלבד" writes the shade's own
  `shadePieces` (the shade being previewed, round E's switcher).
- **ChairSpec:** the "ציור" panel gains "כרית" (none · seat · seat-back).

---

## 4. Round 2 — glass that shows, glass with relief

1. **The catalog's 3D pane has a backdrop** (DECIDE 2):
   - "רקע: חדר | סטודיו כהה" on the pane's bar.
   - **Dark by default** when the row's material (or a piece's) is clear glass, crystal or acrylic,
     because the suppliers photograph glass on black.
   - The choice is remembered per device.
   - The room is never affected; only the one-item pane (and the חזית underlay stays as is).
2. **`MapAppearance.glass` = `GlassSpec`** for vases, candlesticks, pendants and lamp shades:
   - `relief`: smooth · ribbed (vertical ribs) · fluted (deep flutes) · cut (diamond facets) ·
     hobnail (bumps) · swirl.
   - `reliefCount`: ribs around.
   - `rim`: plain · scalloped · wavy.
   - `rimBand`: a colour, the gold rim.
   - `lustre`: iridescent.
3. **Built in GEOMETRY, not a texture** (DECIDE 3):
   - The lathe part gains `relief`: its radius is modulated by the angle (and, for cut and hobnail,
     by the height) in `scene-geometry.ts`, flat-shaded for cut.
   - `rim` moves the top ring's z by a wave.
   - A texture would vanish in clear glass; geometry catches the light.
4. **A pleated lamp shade is the same relief** (`fluted` on the shade piece).
5. **Plan:** a ribbed or fluted piece draws its ribs as short radial ticks inside its rim. A
   scalloped rim draws a scalloped circle.

---

## 5. Round 3 — light without a shade, and open frames

1. **Bare bulbs:**
   - New `PENDANT_GLASS` shapes: נורת אדיסון · נורת גלובוס · נורת צינור.
   - The glass IS the bulb: amber or clear by the shade, with its lit filament inside, on the cap.
     There is no socket glass inside a glass.
   - A lamp can use them too: a lamp profile tile "נורה חשופה".
2. **Clouds:** `ChandelierSpec.drops`: even (today) · cloud.
   - A cloud is many pendants packed under a plate, each at a random drop over a deep range.
   - `cordMm` is the longest drop.
3. **Open frames** (DECIDE 4):
   - A piece's look gains `open: true` ("מסגרת פתוחה"). The lathe is then built as ribs along the
     profile and rings across it, in the piece's material: wire, bamboo or rope.
   - The bulb and light inside are seen.
   - Read for a lamp's shade, a pendant's shade and a chandelier's silhouette body.
   - `ribs` count (default 8).
4. **Not built:** festoons between two points (a rail category of its own, worth its own round).

---

## 6. Round 4 — lamp construction

`MapAppearance.lamp` = `LampSpec`:

| Field | What | Default |
|---|---|---|
| `sides` | 0 (round) · 4 · 6 · 8. The shade and base are lathed with that many sides. | 0 |
| `fringe` | `{ lengthMm, colour? }`: strands round the shade's lower rim | none |
| `trim` | a colour: a band at the shade's top and bottom rims | none |
| `heads` | 1–12 heads on arms from the stem, each a smaller copy of the shade | 1 |
| `arms` | tree (around the stem) · side (one arm out) · arc (a floor lamp's arc) | tree |
| `mount` | table · wall. A wall lamp is a backplate and an arm at `mountMm` (default 1700). Its back is −y and it is placed against a wall like any item. The plan draws half a lamp. | table |
| `stack` | 1–6 globes or shades stacked up the stem (totems) | 1 |
| `lantern` | `{ sides, panes: glass · tinted · perforated, roof: flat · pyramid · dome · onion, finial }`. A lantern's frame, panes and roof (Moroccan lanterns: perforated metal panes). | none |

- **Absent means today's lamp.**
- **Plan:**
  - `sides` draws the polygon.
  - `heads` draws the heads.
  - `mount: wall` draws the half disc with a backplate line.

---

## 7. Round 5 — chair designs

- **New chair styles** in `SYMBOL_STYLES.chair`, each drawn on the plan and built in the room:
  - ring (גב טבעת)
  - loops (לולאות)
  - napoleon
  - lattice (סריג)
  - bentwood (תונט)
  - wishbone (Y)
  - scroll (ברזל מסולסל)
  - bolster (גב גליל)
- **`ChairSpec` fields:**
  - `seatMm`: seat height. The cap at 45 cm goes when this is set: counter 650, bar 750.
  - `seat`: square · round.
  - `skirt`: none · straight · scalloped.
  - `legs`: straight · cross (folding).
  - `pattern`: plain · stripes · cane · chevron · bouclé, on the seat (and on the back for
    upholstered styles).

---

## 8. Round 6 — candlesticks

- **New candle style "fan"** (מניפה): arms rising in a fan in one plane, the centre highest.
- **The holder at its real height:** with a `CandleSpec` that sets the candle's height, the holder
  is the row's height less the candle. Without one, it stays 0.78·h.

## 9. Round 7 — catalogue structure

- **New category `tableware` "כלי שולחן"** (in עיצוב שולחן, table layer, the vessel's picture and
  body): drinking glasses, plates, cutlery holders. Decor's 19 glasses move there.
- **Sizes as one family:** `categoryFields.family`, a key shared by the rows of one model.
  - The marketplace shows a family as one card with size chips.
  - The studio copies the size it picks.
  - Each size stays its own row, because the quote, stock and the plan need one size per row.

## 10. Round 8 — crystal kinds

`ChandelierSpec.bead`: crystal (today) · chain (metal links) · wood (wooden beads) · leaf (metal or
glass leaves) · shell. Built in the room as that piece; the plan keeps its dots.

---

## 11. Non-goals

- Seeding production (still waits on a `--db` switch and Ravid's word).
- Festoons, sculpted bases, Tiffany mosaics: approximated by what is above, not built.
- Supplier data the app cannot know (real sizes).

## 12. My calls (Ravid can overturn any)

1. **Pieces** are one model (`pieces`/`shadePieces`), not one field per spec.
2. **The pane goes dark for glass** by default.
3. **Relief is geometry, not texture.**
4. **An open frame is a piece's look** (`open`), not a material.
5. **A wall lamp is placed like any item** against the wall; nothing new snaps it to a wall.
6. **Each size stays a row;** a family only groups them.
