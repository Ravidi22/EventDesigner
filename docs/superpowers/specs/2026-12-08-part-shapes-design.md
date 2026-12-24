# Part shapes: every part of a product can be clicked and reshaped (2026-12-08)

**Ravid's ask:** "I'm really not satisfied with the appearance modal — you cannot do everything on
products. I wanted, as we did for the קריסטל on the chandelier, that you can pick and create odd
shapes you want. This should apply to every detail on the products — chandelier: the crystal, the
arm, the candle…; פמוטים: the crystal, the arm, the body, everything… not like now — really click
and edit it." Then: "all your recommendations, 8 yes — design it using Claude Design."

**Boards:** the canvas "עורך הפריט", https://claude.ai/artifact/WT95T8ZEWVdqea11qqBc5c, page
**צורת החלקים** (S1–S6). The first page holds the item-editor boards of 2026-11-29 (B1–B9).

| Board | Shows |
|---|---|
| S1 | The workspace on a chandelier: the tree gives every part its kind; the arms are selected; the panel's groups are צורה · מידות · סידור · גימור, and צורה is open with the arm gallery. |
| S2 | Part mode, turned: the candlestick's body alone in חזית, its half silhouette under the hand, the neighbours faint, the whole piece inset. |
| S3 | Part mode, bent rod: one arm, its line with curve handles, its section and taper, what it starts from and what sits at its end, the eight copies from above. |
| S4 | Part mode, cut (a medallion chair back with a cane opening) and shell (a hexagonal pleated lampshade). |
| S5 | Arrangement in levels; "+ חלק"; switching the starting style after parts were reshaped. |
| S6 | The parts map: the four kinds + arrangement, and every part of the five products. |

---

## 0. What exists

| Area | Today | Where |
|---|---|---|
| Parts | A registry of the parts each picture builds — chair, lamp, chandelier, candlestick, vase. A part can be picked in 3D and selected in the tree. | lib/catalog/part-registry.ts, lib/catalog/editor-tree.ts, lib/scene/pieces.ts |
| What a part's panel offers | The **finish only** (colour, material, shine, pattern, relief). | app/(app)/catalog/editor/finish-card.tsx, lib/catalog/part-fields.ts |
| A part's shape | Decided by the recipe: the style tiles ("סוג") plus a few numbers (arm count, candle kind, guard none/cylinder/tulip, lamp sides/pleats, chair cushion/seat height). 17 chair styles hard-code proportions. | lib/scene/overhead.ts, items.ts, lib/catalog/candles.ts, chair.ts, lamp.ts |
| Free shapes | The "צורות" branch: shapes drawn on the plan or the front, extruded or turned (`revolve`), each a block beside the picture. Fully free, but not the picture's parts. | lib/element/, lib/catalog/shape-list.ts |
| Silhouettes | ONE turned profile per row (the base's `revolve`), read per kind: a chandelier's outline (`PROFILED_STYLES`), a lamp split at its neck, a candlestick's turned body, a vase's vessel. | lib/element/revolve.ts, lib/catalog/body-profiles.ts |
| Custom crystal stones | **Designed, never built**: board B4 and spec 2026-11-29 §2.6 (stone gallery, draw your own stone, strands as sequences) — stage 6 of that round. This is "the crystal" Ravid remembers. | docs/superpowers/specs/2026-11-29-item-editor-parts-and-finishes-design.md |
| Part sizes, tier list, library | Designed in the same spec (§2.4, §2.5, §2.9), not built. | same |

**The root cause:** the item has two worlds that do not meet — the picture's parts (look real, only
their finish can change) and the drawn shapes (fully free, but plain solids next to the picture).

---

## 1. The definition

**Every part of a product is edited the same way: צורה · מידות · גימור, and — if it repeats — סידור.**

A part's SHAPE is one of four kinds. The kind decides the editing tool; the product does not:

| Kind | What it is | How its shape is edited | Parts |
|---|---|---|---|
| **מסובב** (turned) | a body of revolution | drag its side outline about an axis | a candlestick's body, neck, base and cup; a chandelier's column, crown and bobeches; candles; a lamp's base and stem; a vase's body, rim and foot; finials |
| **מסלול** (bent rod) | a rod or bar along a path | draw its line in חזית; choose a section (round · square · flat · rope · ornate), the thickness at start and end, ornament along it | arms (chandelier, candlestick, lamp); chair frame and legs; handles |
| **חיתוך** (cut) | a flat piece | draw its outline; give it a thickness, an edge (straight · rounded · carved) and openings, each with a fill (empty · cane · lattice · fabric) | crystal stones; a chair's seat, back, back fill and cushion |
| **מעטפת** (shell) | a thin wall | its side outline + sides (round · 4 · 6 · 8) + pleats + open or closed top and bottom + wall thickness | lampshades, arm shades, drums, wind guards, a chair's skirt |

**סידור** (arrangement) is not a shape: it is how many copies of a part there are and where — ring ·
row · fan, in LEVELS (each level its count, height and turn). Chandelier tiers, candlestick arm
levels, crystal strands, the chain.

Every kind has a **gallery** (ready shapes for that part — "S", "C", "מגילה", "ברבור" for an arm;
"בלוסטר", "אגס", "טבעות" for a body) **and "משלכם"**: open the part alone and draw it. A drawn shape
can be **saved to the studio's library** and picked on any item.

**The style ("סוג") becomes the starting point ("נקודת התחלה")**: it fills every part with its
shapes; after that every part is editable. Switching it later asks whether to keep the parts you
reshaped (S5).

---

## 2. Data model

| Field | On | Absent = | Notes |
|---|---|---|---|
| `PartDef.form?: "turned" \| "rod" \| "cut" \| "shell"` and `PartDef.repeats?: true` | the part registry (code) | the part has no editable shape (bulb, flowers) | **DERIVED**, never stored on a row. The tree's icon, the panel's group and the part-mode tool all read it. |
| `MapAppearance.forms?: Record<PartKey, PartForm>` | the row's appearance JSON | the recipe's own shape, **to the digit** (parity) | one entry per reshaped part |
| `PartForm` | — | — | `{ preset?: string; libraryId?: string;` turned/shell: `profile?: RevolvePoint[]` (fractions, like `revolve`); rod: `path?: Point[]` + `edgeCurves`, `section?`, `thickMm?: [start, end]`, `ornament?`; cut: `outline?: Point[]`, `thicknessMm?`, `edge?`, `openings?: { outline, fill }[]`; shell: `sides?`, `pleats?`, `topOpen?`, `bottomOpen?`, `wallMm?` `}` — a preset alone is a gallery pick; a drawn form carries its geometry. |
| `MapAppearance.arrange?: Record<PartKey, Arrangement>` | appearance | the recipe's count and layout | `{ layout?: "ring" \| "row" \| "fan"; levels?: { id, count?, heightMm?, turn?: "same" \| "half", form?: PartForm }[] }` — stores ids and only what was typed (the tier list's rule, spec 2026-11-29 §2.5, generalised). A level's own `form` is the "צורה משלה לקומה הזו" switch. |
| `MapAppearance.addedParts?: PartKey[]` | appearance | only what the style builds | a part the kind offers but the style does not build (a finial, drops on a candlestick) |
| `library_items` (spec 2026-11-29 §2.9) | new table, per organisation | — | gains `kind = 'form'` with its part kind; **copied into the row** when used, never linked |

Sizes stay as spec 2026-11-29 §2.4 (`MapAppearance.sizes`). Finishes are unchanged. Forms are per ROW,
not per shade (a shade changes the finish only — as sizes).

**The registry grows** (new parts, today folded into a bigger one):

| Product | New parts (today inside) |
|---|---|
| נברשת | עמוד מרכזי · כתר · שרשרת · צלחות טפטוף (today all `frame`) |
| פמוט | בסיס · צוואר · גוף · כוס נר (today `frame` "גוף ורגל") · קישוט עליון (new) |
| מנורה | גבעול (today in `base`) |
| כד | רגל (today in `body`) |
| כיסא | — (already split) |

The old `frame` keys stay readable: a finish stored on `frame` is inherited by its new children
(`parentOf`), so no row changes its look.

---

## 3. Behaviour per surface

| Surface | What it does |
|---|---|
| **The editor** | Tree rows carry the kind's icon and a summary ("S ×8", "בלוסטר", "ללא"). The panel's groups for a part: צורה (gallery + "עריכת הצורה") · מידות · סידור (repeating parts) · גימור. Double-click a part in 3D, or "עריכת הצורה", opens **part mode**: the view shows that part alone in its natural view (turned/shell: side; rod/cut: front), neighbours faint, the whole item inset; "חזרה לפריט" returns. A repeated part is edited once; every copy follows. |
| **3D** (lib/scene) | Each recipe takes a part's form where it has one: turned → lathe from the profile; rod → a swept tube along the path with the section and taper; cut → an extruded outline with its edge and openings; shell → a lathe wall with sides, pleats and open ends. What sits at a rod's end (bobeche, candle, drops) moves with it. |
| **The plan** | Stays the category's symbol; only what changes the footprint (an arm's reach, a shade's diameter) updates it. |
| **Build sheet** | Each part lists its form ("זרוע · S משלכם · עגול 14→8 מ״מ · ×8") and its sizes. |
| **Quote, packing list, procurement** | Nothing changes — a form is drawing, not stock. |
| **Client 3D link / meeting** | Shows the shapes; never anything else new. |
| **Marketplace copy** | Forms travel with the row; library items are copied in when used. |

---

## 4. Checks

- `check:part-registry` — every part of the five products has its `form` (or none); the new parts' parents.
- `check:part-forms` (new) — for every part with a form, every gallery preset and one drawn form builds geometry in the room, and changes it; a row with no `forms` hashes exactly as before (`check:item-parity`'s hashes unchanged).
- `check:part-fields` — the panel offers a shape field only where the build reads it ("do not offer what does nothing").
- `check:arrange` (new) — levels lay the copies; absent = the recipe's count and layout to the digit.
- `db:verify:isolation` cases for the library actions; `check:account-tables` for `library_items`.
- Headless: each board's state in the real editor, beside the photographs of the rows that motivated it.

---

## 5. Build order

Each step ships on its own, parity green.

| Step | What | Products |
|---|---|---|
| 1 | Registry: kinds on every part, the new parts split out and tagged by the recipes; tree icons. No look changes. **Built in Plan 1 (PR #29)** — the candlestick's and chandelier's splits; the lamp's and vase's are Plan 6 (P1). | all five |
| 2 | The צורה group + galleries for **turned** parts; part mode (S2). **Built in Plan 1 (PR #29)** — no whole-item inset yet (P4). | candlestick body/neck/base/cup, chandelier column/crown/bobeches, candles |
| 3 | **Rod** parts: swept geometry, the path editor (S3), ends that follow. **Built in Plan 2 (PR #38)** — ornament leaves/beads; no redraw tool (P4); part sizes move to their own plan (P1). | chandelier and candlestick arms |
| 4 | **Cut** parts: stones (board B4 + spec 2026-11-29 §2.6 strands), openings. **Built in Plan 4 (PR #43)** — stones laid by the recipe, one strand per part for every tier (C1, C2); a stone's size in the strand, not `PartSize` (C9); a tier's own strand and the empire / spiral / prisms levels are Plan 6. | crystal (both), then chair seat/back |
| 5 | **Shell** parts. **Built in Plan 5 (PR #55)** — sides and pleats are alternatives (S4's pleated hexagon cannot be built); a copy with no wall takes its outline alone; a candlestick's guards are sized by the candle panel. | arm shades, wind guard, drum, lampshade, skirt |
| 6 | **סידור** in levels (S5a), with a level's own form. **Built in Plan 6a (PR #60)** — levels laid by the recipe (L1); a candlestick's levels store their counts (L8); the card reads heights in the frame they are typed in; no per-level 3D outline yet (the sketch marks the open level). | chandelier tiers, candlestick arm levels, strands |
| 7 | "+ חלק" and the starting point (S5b, S5c). **Built in Plan 6b (PR #62)** — a part is added by writing its panel switch, offered only where a probe build of the row shows it; `addedParts` holds what no switch builds (a candlestick's finial); a style switch over shaped parts asks keep / replace all, finishes kept either way. | all |
| 8 | The library of forms (save / pick). **Built in Plan 8 (branch feat/2026-12-18-part-shapes-8-library)** — geometry not gallery keys (L1); offered on every part of its kind where it cleans to something (Q2); a strand brings its stones (L4); finishes replace the level (Q3); free shapes in + חלק (S5b). | all |
| 9 | Lamp, then chair, then vase — their remaining parts through steps 2–6's tools. **Built in Plan 7 (PRs #70, #73, #74)** — the lamp's stem split on demand, an arm's end listing the head tied to it; the chair's legs read from the top, a splay a shear, every placed chair through every pass (G10); the vase's body, foot and rim laid by the recipe, the rim a section, the foot's ⌀ growing nothing (against G13); handles only on the parametric urn. | lamp → chair → vase |

Part sizes (spec 2026-11-29 §2.4) — **built in Plan 3 (PR #42)**: turned and rod parts, as a pass (S1); layouts not built.

---

## 6. DECIDEs

1. Each part: a gallery **and** "draw your own" (Q1 a).
2. A part is reshaped **alone**, in its natural view, from "עריכת הצורה" or a double-click (Q2 a).
3. Copies of a repeated part are the same; a LEVEL (a chandelier tier, a candlestick's arm level) may take its own form (Q3 a).
4. The style is a **starting point**; switching asks "keep mine / replace all" and lists the reshaped parts (Q4 a).
5. "+ חלק" offers the parts the kind can have that the style does not build, plus the library and "צורה חופשית" (Q5 a).
6. The plan stays the symbol; only the footprint follows (Q6 a).
7. Order: chandelier → candlestick → lamp → chair → vase; chuppah, arch, column, table and bar later, same method (Q7).
8. The parts are S6's lists; the candlestick gets its own צוואר (Q8 "yes").
9. A part's kind is DERIVED from the registry, never stored.
10. No `forms` = the recipe's shape to the digit — every existing row looks the same until someone reshapes a part.
11. Heights and lengths in ס״מ (the project rule); a rod's thickness and a stone's size in מ״מ, as B4 approved.
12. A library form is COPIED into the row when used: editing the library never changes items already made.
13. Selecting a repeated part outlines every copy; a 3D click on any copy selects the part.
14. Whatever sits at a rod's end is attached by the part tree (derived), so it moves with the rod — never stored as a position.
15. Forms are per row, not per shade (as part sizes); a shade still changes every finish.
16. The drawn "צורות" stay, offered in "+ חלק" as "צורה חופשית" — what cannot be a part of the picture is still drawable.
17. Board B4's stone editor is the **cut** editor for stones, built as designed.

## 7. Not in this round

- Forms per shade; a form as a 3D file upload; a part moved off its place on the tree (a candle on the column rather than an arm).
- New construction kinds beyond the four (lanterns' panes and roofs — next, as a fifth kind if the four cannot make them).
