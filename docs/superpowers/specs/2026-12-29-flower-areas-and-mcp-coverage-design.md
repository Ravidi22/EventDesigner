# Drawn flower areas, and an MCP coverage check (EVE-211)

Version 1.1 | 2026-12-29 | **Spec only. No code yet.** Ravid answered the three open questions on 2026-12-29 (§13). Everything else is settled in §14, each with its reason.

Ravid's note (2026-12-28): "סידורי פרחים מהתקרה / גינת פרחים לפי צורה, לבדוק שהפעולות החדשות מיוחצנות ל־mcp".

**Already decided, not reopened here:**

- **11a:** one drawing tool for both. An outline on the ceiling or the floor, then the flower mix and the density. Priced per m².
- **12a:** everything new gets an MCP route. A check fails CI when a drawing action or a server action has neither a route nor a written reason.
- **2026-12-29:** no hand-drawn scatter area on tables.

---

## 0. What exists (read in the code, master at 7016d7ab)

### Drawing an outline

| Piece | Where | Today |
| --- | --- | --- |
| The area pen | `drawArea`, `finishArea`, `areaRefusal`, `AREA_WORDS` in `app/(app)/studio/canvas-stage.tsx` | Used by the stage fill, a stage level and a rug. Holds 45°, takes typed lengths, closes along walls, refuses a crossed outline or one that goes through a wall. |
| A rug's free shape | `setRugForm`, `finishRugDraw`, `rugDraw` in `studio-screen.tsx` | The rug is on the plan first; the pen then replaces its shape through `setPlacementOutline`. |
| The stored shape | `Placement.outline` / `edgeCurves` / `holes` + `sizeMm` (`lib/design-document/types.ts`), laid by `layRugOutline` (`lib/studio/rug-shape.ts`) | Centred on its box. |
| Reading it | `carpetShape`, `carpetPolygon`, `carpetAreaMm2` (`lib/studio/cover.ts`); `placementFootprint` (`components/footprint-shape.tsx`) | None of them asks for a rug. Any placement with an `outline` is read as that shape. |
| Arming a tool from the catalog | `clothDraw`, `rodTool` in `studio-screen.tsx` | A sail or a rod is pressed in the rail, then drawn. |

### Flowers

| Piece | Where | Today |
| --- | --- | --- |
| The mix | `Product.flowers: FlowerLine[]` (`lib/catalog/types.ts`, `flowers.ts`) | Stems in ONE unit of the row. |
| Flowers that follow a shape | `coverSpots` (`lib/catalog/flower-cover.ts`), `composeShape` (`flower-draw.ts`), `coverBuild` (`lib/scene/flower-cover.ts`) | Any outline is covered, on the plan and in 3D. |
| Hung flowers | `hungFlowersBody` (`lib/scene/overhead.ts`) | The same body turned over, on one cable. |
| A garden bed on a table | `ArrangementSpec.bed`, `lib/catalog/table-bed.ts` | Its outline comes from the table. When billed per metre, its flower lines are read per metre of bed. |
| Hang height, ceiling height | `Placement.hangHeightMm`, `hangHeightOf` (`lib/studio/hang.ts`); `roofAt` (`lib/venues/roofs.ts`) | The hang height is the item's underside. |

### Money and counts

- `measure()` (`lib/design-document/measure.ts`) already bills an outlined placement by its **true area** when its row is priced per m². It reads the outline, not the category.
- The packing list multiplies the row's stems by the measured amount (`lib/outputs/aggregate.ts`). Procurement does the same per flower (`lib/suppliers/demand.ts`). So on an m² row, **"stems" already means stems per m²**.
- Quote lines are keyed by section and catalog row (`linesOf`, `lib/outputs/quote-sections.ts`).

### What gets in the way

1. **Two shapes, one drawing (a bug today).** `flowerDrawSpecOf` (`lib/catalog/flower-spec.ts`) caches by row, box size and shade, not by outline. Two different outlines in the same box get the first one's flowers. I ran it: an L and a triangle, both 3 × 2 m, returned the same object.
2. **Flowers grow in a large shape.** Past a budget of 700 heads, `composeShape` enlarges the heads so they still cover. Measured with a mix of roses, hydrangeas, gypsophila and eucalyptus on an L shape:

   | Area | Heads | Per m² | Average head radius | 3D instances |
   | --- | --- | --- | --- | --- |
   | 1.5 m² | 223 | 149 | 51 mm | 773 |
   | 4.5 m² | 622 | 138 | 51 mm | 2,039 |
   | 15 m² | 636 | 42 | 94 mm | 1,834 |
   | 45 m² | 618 | 14 | 162 mm | 1,778 |

   At 45 m² the average flower is 32 cm across. The catalog rule says more room shows more flowers, never bigger ones.
3. **A large shape becomes one hill.** `sectionOf` (`lib/scene/flower-cover.ts`) rises from the rim to the middle. A garden should be level with a soft edge.
4. **Full-detail flowers are too heavy at this scale.** A modelled rose is 1,224 triangles, a hydrangea 2,296. At 138 heads per m², 15 m² of roses alone is about 2.5 million. The phone budget noted for a whole hall is about 2.8 million (`docs/Eve 3D — improvement plan.md`).

### Open PR #200 (star tent, ceiling cloth)

- It adds a star tent, rods that follow the ceiling ("עד התקרה") and tied curtains. It has no flower area and no outline on the ceiling, so nothing overlaps in meaning.
- It touches files this round also touches: `studio-screen.tsx`, `canvas-stage.tsx`, `inspector.tsx`, `placement-map.tsx`, `packing-list.tsx`, `measure.ts`, `actions.ts`, `aggregate.ts`, `zone-sheets.ts`, `lib/scene/build.ts`, `overhead.ts`, `focus.ts`, `lib/mcp/event-view.ts`.
- It sets one precedent used here: a height read from the ceiling on every read.
- It adds a reducer action, `setPlacementTie`. Whichever merges second must give it a row in the coverage list (§9).

---

## 1. The definition

A **flower area** (אזור פרחים) is one drawn outline filled with flowers. It lies on the floor (a garden) or hangs under the ceiling (an installation). It has:

- **a mix:** a catalog row that says which flowers, how many stems of each **per m²**, and the price per m²;
- **a density:** דליל, רגיל or צפוף;
- **a height:** how tall the garden stands, or how thick the ceiling layer is.

It is one item on the plan: one selection, one undo step, one place on the quote.

---

## 2. Data model

**No migration.** The drawing and `products.appearance` are both jsonb. `products.flowers`, `products.price_unit` and the price already exist.

### On the plan (`Placement`)

| Field | Type | Stored or derived |
| --- | --- | --- |
| `flowerArea` | `{ density?: "light" \| "dense" }` | **New, stored.** Its presence makes the placement an area. No `density` = רגיל. |
| `outline`, `edgeCurves`, `sizeMm`, `position`, `rotation` | as a rug's | Stored, existing fields. |
| `layer` | `"floor"` \| `"ceiling"` | Stored. The surface it was drawn on. The row's own layer is not asked. |
| `variantId` | the mix and its shade | Stored. |
| `heightMm` | mm | Stored, existing. Absent = the mix's height. |
| `hangHeightMm` | mm, underside | Stored, existing. Absent on a ceiling area = up against the ceiling. |
| `quantity` | always 1 | Stored. |
| Area in m² | | **Derived:** `carpetAreaMm2`. |
| Stems | | **Derived:** m² × stems per m² × density factor. |
| Where each flower lies | | **Derived**, seeded by the placement's id. The plan, print and 3D agree, and nothing moves on reload. |
| Ceiling height over it | | **Derived:** the lowest `roofAt` over the outline's corners and its label point. |

### On the catalog row

| Field | Type | Note |
| --- | --- | --- |
| `appearance.arrangement.area` | `true` | **New.** Marks a flowers row as an area mix. Exclusive with `bed` and `structure`. |
| `priceUnit` | `"m2"` | Forced on save for an area mix, in the drawer and in `writeProduct`. |
| `flowers[].qty` | whole stems | Labelled "גבעולים למ״ר" in the drawer for such a row. |

One mix can be used on the floor and on the ceiling.

**Density factors, for stems only:** דליל 0.6, רגיל 1, צפוף 1.5. They change the stem counts and how full the area looks, never a price. They live in one constant beside `areaStems(p, product)` in a new pure module, `lib/design-document/flower-area.ts`. `cleanFlowerArea` drops an unknown density and ignores the field on a row that is not an area mix.

---

## 3. Drawing it

1. **Start.** A tool card "אזור פרחים" at the head of the rail, beside the other tools. Pressing an area mix in the catalog arms the same tool with that mix chosen, as a sail does. An area mix is never dropped as an ordinary item.
2. **Surface.** A two-way switch on the tool's strip: **רצפה · תקרה**. It opens on the plane the designer is working in.
3. **Outline.** The existing area pen, with its keys, typed lengths, join points and wall rules. Round shapes come from the same switch the stage has. `AREA_WORDS` gets "אזור הפרחים".
4. **After the outline.** The area appears at once with the last mix used on this drawing, else the first live area mix, at רגיל. It is selected and its panel is open: **מיקס · צפיפות · גובה**, and for a ceiling **תלייה**.
5. **No mix yet.** The shape stays as a preview and the panel offers "מיקס חדש". It opens the catalog drawer over the sketch with a starter mix and the price per m² empty. Leaving without a mix leaves nothing on the plan.

**Editing.** Move, turn, stretch by the box, bend a side, and "ציור מחדש". These are the free rug's own tools, with their gates widened from "a rug" to "a rug or a flower area". Changing the mix is the ordinary swap, limited to area mixes. Heights are typed in whole ס״מ.

**A side that is bent, or a shape redrawn, keeps the mix, density, height and hang height.**

**On the plan:**

- A floor area lies under everything, like a rug. Tables, a chuppah or an aisle can stand in it, and it never pushes them. Walls still hold it. It uses `FLOOR_COVER` in `lib/studio/collide.ts`.
- A ceiling area is drawn on the ceiling plane as a light fill with a dashed edge. The tables under it stay readable, and it takes the pointer only when it is selected or its plane is active.
- Its label sits at `labelAnchor`: the mix's name and the area, "גינת ורדים · 12.4 מ״ר".
- It is dressing, so the hall pass does not show it.

**Performance on the plan.** One memoised node per area. Flowers are laid once per outline, mix, shade and density, and never during a drag: a move or a turn is a transform, and a stretch or bend shows the outline until release. At most 700 flowers are drawn per area. Past that they spread apart over a tinted base and **keep their real size**.

---

## 4. Price and quote

- Quantity on the quote is the **true m²** of the outline, curves included, to two decimals, as a rug's.
- **Line total = m² × the price per m² the designer typed on the mix.** Density never changes it (§13, 1). The quote's final price can still be typed by hand, as today.
- A floor area goes under the zone it stands in, or the room's floor. A ceiling area goes under the ceiling section. Both exist today.
- Areas of one mix in one section are one line, whatever their densities. The line key stays `<section>|<variant>`, and the quote does not name the density.
- A mix with no price is unpriced, with today's warning.
- Overlapping areas are billed in full. Nothing standing in a garden is subtracted. The panel says when two areas on one surface overlap.
- The studio's cost per m² is also as typed, and density does not change it. It stays in the forecast and margin only and never reaches a client surface (`check:costs`).

So `lib/outputs/quote.ts`, `quote-sections.ts` and `composites.ts` need no change: they already multiply the m² by the row's price.

**Density beside the price.** A denser area uses more stems at the same price, so the two are shown together:

- In the area's panel, צפיפות and the mix's price per m² sit side by side, with the area's stems per m²: "צפוף · 42 גבעולים למ״ר · 1,000 ₪ למ״ר". Only roles that see money see the price.
- Pressing the price opens the mix's drawer at its price field. Beside that field is the density of the area it was opened from, and its stems per m².
- The price belongs to the mix, so a new price applies to every area of it. To charge differently for a dense area, the designer makes another mix or types the final price.
- Nothing changes by itself, and there is no warning or dialog.

---

## 5. Packing list and ordering

- **Packing list:** one row per mix, in m². Under it, the stems of each flower, summed over every area with its density: "ורד ×149 · הידראנגאה ×50".
- **Stems are rounded up** to whole stems per flower, after summing. Today a measured row could print 148.8. The rounding applies to area mixes only, so existing lists do not change.
- **Different heights** are listed under the row as "מתוכם", as other items are.
- **Ordering:** procurement already makes one line per flower. It must take the density-weighted amount and not the plain m². `measureTotals` keeps returning m²; a second reduction, `stemAmounts(doc, ctx)`, returns the weighted amount and equals `measureTotals` for everything that is not an area. The 10% spare stays as it is.

---

## 6. Placement map (the crew's print)

- **Floor sheet:** the outline with a light flower pattern, the name, the m², the height and the density. It is measured to walls like a rug, and the setting-out chains stay off it.
- **Ceiling sheet:** the outline dashed, with its underside height ("↓ 2.80") and its thickness. Corners are tied to the nearest walls, as hung items are.
- **Black and white:** its own hatch in `MONO`, distinct from a rug's and a stage's.
- **Zones:** an area belongs to the zone its label point is in, so it is on exactly one sheet. If it crosses into another zone, its sheet draws all of it.
- **Legend:** one entry per mix and density.

---

## 7. 3D

**Shape.** A level bed with a soft edge: the flowers rise over the first `min(height, depth)` from the rim and then stay level, with a small seeded unevenness. Dark foliage under them fills the gaps. A ceiling area is the same body turned over, tight against the ceiling. When it hangs lower, cables run to the ceiling about every 1.5 m along its edge. Under open sky it hangs at its typed height with no cables.

**Detail falls with distance.** Flowers are grouped in 2 m cells, as place settings are, and use the existing near/far `lod`:

| Tier | What | Limit |
| --- | --- | --- |
| Modelled | The plant's own model, spread evenly among the rest. Not for roses, peonies and hydrangeas, whose simple heads read better | 400 in the whole scene |
| Near, up to 5.5 m | The simple petal heads that exist today (up to 170 triangles) in the mix's colours | |
| Far, past 5.5 m | A small bump in the flower's colour, about 24 triangles | |
| All flowers together | | 12,000 instances in the scene; past it, areas thin out evenly and the foliage carries the colour |

On a phone `lodScale` 0.5 already halves the distances, and the modelled limit there is 150.

**Targets, measured in the PR before it merges:**

- a 100 m² area adds under 100 ms to a scene rebuild, and nothing when another item changed (cached by outline, mix, shade, density and height);
- a hall with a 40 m² garden and a 20 m² ceiling adds at most 5 ms to a frame on the RTX 3060 at 2160×1350. (Restated 2026-12-30; it was "within 25% of its frame time". The bare hall takes under 2 ms, so a percentage of it says nothing. A smooth screen has 16.7 ms for a frame, and 5 leaves two thirds of it to the rest of a full event.);
- the same hall draws at most 700,000 triangles on the phone profile from the client's opening view;
- flowers cast no shadow. The foliage body casts one, and the floor area gets a contact shadow.

**Open: a laptop with integrated graphics.** `components/scene/device.ts` calls any machine without touch and with six cores or more capable, so such a laptop gets the full picture of about a million triangles. It has not been measured. Proposed as its own task, since it touches every scene: read the graphics card's name and give an integrated one a lighter profile (no shadow map, fewer pixels, nearer far forms).

These limits are design targets, not measurements. If one is missed, the PR lowers the counts, never the size of a flower.

**The rest of the room.** A table or a chuppah in a garden stands on the floor among the flowers. An area on a stage stands on the stage when at least half of it does (`floorUnder`). The camera's focus on a ceiling area keeps the eye below it. Export and the client's link use the same scene.

---

## 8. The client's side

- The client sees the area in the sketch, in `/present`, in the 3D room and on the quote. No new screen.
- In the sketch and 3D there is no price, stem count, density label or stock.
- A client's proposal can change tables only (`lib/design-document/delta.ts`), so a client cannot move, edit or delete an area, and an approved proposal leaves it alone.
- m² appears on the quote as it does for a rug today.

---

## 9. MCP

### New routes

| Tool | Scope | What it does |
| --- | --- | --- |
| `create_flower_mix` | `catalog:write`, studios | Name, price per m², height, shade, and flowers by name with stems per m², colour and length. Private, like every AI-made row. |
| `draw_flower_area` | `events:write` | A mix, `floor` or `ceiling`, a zone, one shape, density, height, hang height. |
| `set_flower_area` | `events:write` | By item id: mix, density, height, hang height, or a new shape. Only what is named changes. |

- **Shapes:** the whole zone with a margin; a rectangle or an ellipse (point, width, depth); or 3–60 points. All in cm from the zone's top-left corner, the frame `atCm` already uses.
- A shape that leaves the zone, crosses itself or goes through a wall is refused in Hebrew, with nothing drawn. The refusal is the same function the pen uses; the crossing is `areaCrosses`, which also guards what is written.
- `move_items`, `remove_items` and `undo_last_change` already work on any item.
- `get_event_design` reports each area's surface, m², density, height and shape. `get_packing_list` and `get_quote` follow from §4 and §5.
- **To fix with it:** `floorBoxes` (`lib/mcp/tools-design.ts`) treats every floor item as an obstacle by its box. A garden must be skipped there, or the AI could place nothing near it.
- The server's instructions get one line about areas. `STUDIO_ONLY` (`lib/mcp/tools.ts`) is built from the `events:` scopes alone, so `create_flower_mix` has to be added to it by name. `PRODUCT_FIELDS` does not change, so `create_products` still refuses a flower spec.

### The coverage check: `check:mcp-coverage`

A new file, `lib/mcp/coverage.ts`, holds two lists:

- `REDUCER_COVERAGE: Record<Action["type"], Coverage>`: a drawing action with no row does not compile;
- `SERVER_COVERAGE: Record<string, Coverage>`: keyed as the isolation test keys them (`lib/quotes/actions.ts#issueQuote`), against `serverActions()` in `lib/db/isolation/inventory.ts`.

Each row is one of:

| Row | Meaning |
| --- | --- |
| `{ tools: [...] }` | These tools do it. Optional `via` names the plain function or equal action they use. |
| `{ why: <reason>, note }` | Not for an AI, from a closed list: a person's decision · sign-in and accounts · another business or the client · venue is read-only · screen plumbing · drawn by hand · superseded. |
| `{ gap: "EVE-…" }` | It should have a route and does not yet. Needs a Jira key. |

**It fails when:**

1. an action has no row, or a row has no action;
2. a named tool is not in `TOOL_SCOPES`;
3. a `tools` row is not true: neither the action nor its `via` appears in `lib/mcp/`;
4. a note is empty or shorter than 15 characters;
5. there are more gaps than `GAP_MAX`. The number is lowered as gaps close and raised only in a PR that says why.

The failure names the action and the three ways to fix it. It runs in the existing `checks` CI job with no database. `check:mcp-tools` stays as it is.

### Today's baseline (counted on 7016d7ab)

**Drawing actions: 72. An MCP tool sends 12. 60 have no route.**

| Group | Count | Actions | Row it starts with |
| --- | --- | --- | --- |
| Same result by another action | 4 | `moveTable`, `movePlacement`, `setPlacementQuantity`, `setPlacementSpread` | `tools` with `via` (for the last two, items on a table) |
| Dressing | 7 | `arrangeDressing`, `arrangeOnTables`, `setPlacementVessel`, `setPlacementHang`, `copyDressing`, `wearItems`, `resetDressing` | gap |
| Tables | 15 | `renumberTable`, `setTablesNumbered`, `setTablesReserve`, `retypeTable`, `resizeTable`, `rotateTable`, `setTableBlockedSides`, `setTableHeight`, `setTableSeated`, `setTableSeats`, `styleTable`, `patchTableStyles`, `group`, `ungroup`, `renumberGroup` | gap |
| Items | 11 | `mirrorMany`, `rotateMany`, `rotatePlacement`, `setLocked`, `restack`, `setChairRows`, `setPlacementVariant`, `setPlacementOver`, `setPlacementSeating`, `composite`, `uncomposite` | gap, except `setLocked` (a person's decision) |
| Stages, rugs, drapes, edges | 17 | `setKantBlockSides`, `setPlacementAisle`, `…Bench`, `…Border`, `…Bows`, `…Climb`, `…Cloth`, `…Corners`, `…Cover`, `…EdgeSides`, `…Outline`, `…Perch`, `…Print`, `…PrintImage`, `…Rail`, `…Span`, `…Stage` | drawn by hand (round 2, D4); `…Outline` becomes `tools` here |
| The venue's fixtures in a sketch | 5 | `arrangeFeature`, `arrangeFeatures`, `removeFeatures`, `resetFeature`, `restoreFeatures` | gap |
| Loading | 1 | `loadDocument` | screen plumbing |

The 12 sent today: `addPlacement`, `addTable`, `applyToTables`, `hangOverTables`, `moveMany`, `removePlacement`, `removeTable`, `setTableChair`, `setTableSetting`, and through `ownMeasureActions` `resizePlacement`, `setPlacementHeight`, `setPlacementScale`.

**Server actions: 251 in 40 files. 19 have a route. 232 do not.**

- 11 are called by the tools directly: `fetchEvent`, `fetchEvents`, `fetchDocument`, `saveDocument`, `sealDocument`, `fetchVenues`, `fetchVenueGeometry`, `fetchIssuedQuote`, `fetchQuoteDraft`, `fetchSettings`, `fetchSuppliers`.
- 8 are reached through the plain function under them: `fetchProducts`, `saveProduct`, `importProducts`, `saveSupplier`, `saveEvent`, `saveSetupDay`, `saveQuoteDraft`, and `requestUpload` (product photos only).

| Group without a route | Count | Expected row |
| --- | --- | --- |
| Sign-in, accounts, team, admin, audit, AI connections | 56 | sign-in and accounts |
| Billing documents and issuing a quote | 21 | a person's decision |
| Client portal, sharing, linked venues, bookings, menus | 34 | another business or the client |
| Settings, notifications, Google, help, saved colours and shapes | 36 | screen plumbing or a person's decision |
| Venue plans and grants | 13 | venue is read-only (round 2, D3) |
| Marketplace, orders, procurement, expenses | 21 | mixed; gaps likely |
| Daily work: meetings, production, outputs, gallery, 3D, saved sketches, event states, stock | 51 | mixed; gaps likely |

The counts are exact. The row each of the 232 gets is written in step 3 of §12 and reviewed there; the group column is where I expect them to land. The check reads these lists itself, so this table is history once it exists.

---

## 10. Edge cases

| Case | What happens |
| --- | --- |
| Under 0.1 m², or narrower than one flower | Refused under 0.1 m². A narrow strip gets one row of flowers. |
| A very large area | Allowed. The §7 limits hold and flowers keep their size. |
| Crossed outline, or through a wall | Refused by the pen, with its existing message. |
| Ceiling area under open sky | Allowed. The panel asks for a hang height and uses 3 m until one is typed (`HANG_OPEN_SKY_MM`, today's default). |
| Over two ceiling heights | It hangs from the lower one. The panel says so. |
| Hang height plus thickness above the ceiling | The body is held to the ceiling and the panel warns. |
| The ceiling is changed later at /halls | An area up against it follows. A typed hang height stays. |
| Mix archived or deleted | Archived rows still draw and price. A mix in use is archived, not deleted (`isPlacedAnywhere`). |
| Mix edited later | Every unsealed drawing follows, as with any row. Sent quotes do not change. |
| A row stops being an area mix | Not offered while it is placed anywhere. If data says otherwise, the area is read as a plain outlined arrangement at רגיל. |
| Copy, paste, duplicate | The copy is a new placement, so it gets its own arrangement of the same flowers. |
| In a composite | Allowed as a part, floor or ceiling. |
| Two areas on one surface overlap | Both are drawn, the later on top. Both are billed. The panel says so. |
| Undo | Drawing, redrawing and each panel change are one step each. |
| An older open tab saves the drawing | The revision guard (`since`) refuses it, as today. |

---

## 11. Checks and tests

| Check | Holds |
| --- | --- |
| `check:flower-area` (new) | Area and stems at each density; rounding up; cleaning; two outlines in one box get different flowers; heads keep their size from 1 to 100 m²; every flower inside its outline; same seed, same places. |
| `check:mcp-coverage` (new) | §9. Its own test feeds it a missing row, a dead row, a false tool, a short note and one gap too many. |
| `check:scene-flower-area` (new) | Level middle and soft edge; the ceiling body is under the ceiling; the instance, modelled and triangle limits at 5, 40 and 100 m². |
| `check:flower-cover`, `check:scene-flower-cover`, `check:flower-draw` | Existing arrangements draw exactly as before, by fingerprint. |
| `check:quote-sections`, `check:aggregate`, `check:measure` | The same shape costs the same at all three densities; one mix at two densities is one quote line; floor and ceiling; packing stems follow the density and equal ordered stems. |
| `check:zone-sheets`, `check:delta`, `check:costs`, `check:scene` | One sheet each; a client's proposal cannot touch an area; no cost or price where a client looks. |
| `check:mcp-tools` | The three tools' inputs, refusals and view. |
| `db:verify:ai-connections` | Create a mix, draw both areas, change one, read packing and quote, undo. |
| Browser (`e2e` or headless) | Draw both with the mouse; add a mix from the empty state; print both sheets in black and white; open the client's 3D link at phone size. |

No new server action is planned. If one is added, it needs an isolation case and a coverage row.

---

## 12. Build order

Small PRs, each shippable. Steps 1 and 3 can start now. Start the rest after #200 merges, or rebase over it once, because thirteen files are touched by both.

1. **Fix the flower cache bug. Ships alone, now.** `flowerDrawSpecOf` puts the outline in its cache key, so two different shapes in one box each get their own flowers. A check in `check:flower-draw` fails on today's code. It needs nothing else from this spec, does not wait for #200, and changes no arrangement except the wrong ones.
2. **Flowers that keep their size, and a level bed.** Options in the shape-following code that only areas turn on. Nothing changes on screen.
3. **`check:mcp-coverage` with today's baseline.** Independent of steps 1 and 2. From here on, every new action needs a row.
4. **The model and the counts.** `flowerArea`, the area mix in the drawer, m² on the quote, density-weighted stems in packing and ordering. Nothing can draw an area yet.
5. **How it looks.** Plan node, placement map, 3D with the measured limits.
6. **The actions and their MCP tools together,** so no action lands without a route.
   As built (2026-12-30): with them the selected area's own panel (mix, density, height, hang height, notes), its stretch handles and its outline drawn again.
7. **The studio tool,** which starts an area (the rail's card, floor or ceiling, a mix), bending a side, density beside the price, the AI tools' database case, opening `FLOWER_AREAS_OPEN`, and the browser check.

**Rules files.** `studio-sketch.md` and `ai-connections.md` are 12 bytes under their 12,000-byte limit. The area's rules go in a new `.claude/rules/flower-areas.md` with its own `paths:`, the long form in `docs/decisions/flower-areas.md`, and one row in CLAUDE.md. The one coverage line in `ai-connections.md` needs a trim first.

---

## 13. Decided by Ravid, 2026-12-29

1. **The price is set by hand; density never changes it.** His words: "the price should be by the hand". The designer types the price per m², the quote is area × that price, and the final price can still be typed. Example: 10 m² at 1,000 ₪ per m² is 10,000 ₪ at every density. Density changes the stems in the packing list and the flower order. It is shown beside the price (§4) so the designer can take it into account. *Rejected:* a price that follows the density by itself, and three typed prices per mix.
2. **The net or frame that holds ceiling flowers is not mentioned anywhere:** not on the packing list, the map or the quote. *Rejected:* a packing-list note, and a priced catalog item.
3. **Actions an AI cannot do yet are listed now and built in the next round.** This round adds the flower areas and the check. The list includes the ticket's five: arranging items on a table, changing the vase, changing a hang height, table patterns, and flowers on a new arrangement. Each gets a `gap` row with the next round's Jira key, and `GAP_MAX` keeps the list from growing.

---

## 14. Settled here, with the reason

1. **The mix is a catalog row, not a list typed on the area.** The price, the florist's order and reuse at the next event all need a row. The drawer opens over the sketch, so a one-time mix is still quick.
2. **Density is three steps, not a number.** Three words can be compared at a glance. Exact stems are set in the mix.
3. **An area lies under things and never pushes them.** A chuppah or a table in a garden is a normal design.
4. **Things standing in a garden are not subtracted from the m².** The designer draws around what should stay bare.
5. **No holes in this version.** `coverSpots` could follow one, but the pen cannot draw one. Two areas, or an outline that goes round, do the job.
6. **A ceiling area with no typed height touches the ceiling,** and follows it if the venue changes.
7. **Flowers in the drawing show the look, not a count.** The stem count is on the packing list. Drawing every stem would break the 3D limits.
8. **No ready-made mixes are added to existing studios.** The empty state opens a starter mix. This avoids a change to live catalogs.
9. **Flower walls stay as they are.** They are rows drawn on the front plane. This tool is for floor and ceiling.
10. **An AI may draw an outline,** although it still does not draw stages, rugs or drapes. 12a asks for a route for everything new.
11. **No migration, and no order between database and code.** An absent field means the drawing of today.
12. **An area cannot be placed on a table.** Ravid's answer of 2026-12-29. The table garden stays.
