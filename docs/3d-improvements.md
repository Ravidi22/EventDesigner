# Improvements to Eve's 3D

Every improvement to the 3D, newest first: what was wrong, what changed, and the pull request. Alik asked for it on 2027-01-02: "Note every improvement we do on the 3D".

**How it is kept.** A pull request that changes how something looks or how fast it draws in 3D adds its own line here, at the top of "Live", in the same pull request. Say what a person would have seen, not which file changed. Why it was done that way goes to `docs/decisions/`. If two pull requests meet here, keep both lines. This repository is public: no client, couple, event, venue or family member is named, and no event photograph is linked.

What is in "Live" is on evestudio.co.il once its pull request is deployed. A change to a supplier item's saved size, colour or look also needs its own update of the live rows, and the line says so.

## On the way (open pull requests on 2027-01-02)

Move the line up to "Live" in the pull request itself, or in the next one after it.

| What | What changes | PR |
|---|---|---|
| Parts of a product Claude built | Each part is sized, moved, added and removed by hand in Eve | 300 |
| A real event rebuilt from its photographs | Stages and carpets through Claude, a carved print for a rug, an urn with a carved face, woven chair backs, chandeliers that stay under the ceiling, floor lamps that stand on the floor | 298 |

## Live

| Date | What | What was wrong | What changed | PR |
|---|---|---|---|---|
| 2027-01-02 | Chairs | Thick legs, swollen rings, coarse cane, and some curves and widths off | The 26 supplier chairs measured by laying the 3D over their photographs, then checked close up: thinner legs, finer backrests, crisp rings, new wood, cane, rattan and gold. Their sizes and colours also need an update of the live rows | 299 |
| 2027-01-02 | Light in a hall | One even warm light on everything, and no shadow on a carpet | Light aimed at the tables with dark ways between, amber candles beside a nearly white light, lit curtains, trusses and lamps on a high ceiling, shadows on every floor. The same on a phone | 305 |
| 2027-01-02 | Flowers, round 3 | Arrangements were even balls of one tone, grey from across the hall; the fall to the floor was a tube; plain orchids; stiff grass | Loose pieces: flowers at three depths, each in its own shade, leaves and dark gaps between; one drape that widens to the floor; spotted orchids; grass that arches | 304 |
| 2027-01-02 | Flowers, round 2 | Roses like hollow cups, hydrangeas too strong, amaranthus like beads | New rose, hydrangea and orchid, hanging amaranthus, grasses, a wreath, and a runner that falls over the table's edge | 303 |
| 2027-01-02 | Tablecloths | Only flat cloths | A top gathered from the middle in two tones, and a corded fringe | 302 |
| 2027-01-02 | Walls, bars, rugs, trees, columns, fountains | Bare boards, and one shape for every style | Framed, carved and reeded fronts, bar counters of wood, marble, stone or brass, rugs with pile and fringe, and a shape of its own for every style of tree, column and fountain | 301 |
| 2027-01-02 | Flowers, round 1 | Rings of one bloom with bare green between; lumps for garden beds | Arrangements packed as a florist packs them, real planting in gardens, 11 ready arrangements | 297 |
| 2027-01-02 | Curtains, cloth and sofas | Flat and stiff; sofas were boxes | Real folds in curtains, ceiling drapes, chuppah cloth and skirts; six upholstered sofas | 296 |
| 2027-01-02 | Fire trough (תעלת אש) | Did not look like the real one | Candles among river stones in a box | 292 |
| 2027-01-02 | Products Claude built | Ignored the item's shades, and had no picture of their own on the plan | They follow the shades and are drawn on the plan from their own parts; contour, fringe and pleats in the editor | 291 |
| 2027-01-02 | A product's window | Brown behind the product, and the room / dark studio switch above the picture | Midnight blue, the switch on the picture, and one shade picker instead of a chip per shade | 290 |
| 2027-01-02 | More from Claude in 3D | Centrepieces and game tables could not take a design | They can, also hung from the ceiling | 289 |
| 2027-01-02 | Upholstered chairs from Claude | Could not be built | Cushions, padding and stitching, and a chair made of parts | 287 |
| 2027-01-02 | Camera | So low that chair backs hid the plates | Tables from above at 30 degrees, the room from 2.4 m | 286 |
| 2027-01-02 | Supplier lamps, rounds 4 to 6 | Proportions drawn by eye, off by up to a third | Outlines read in pixels from each lamp's photographs, then 11 drawn again and 2 more corrected. The new looks also need an update of the live rows | 277, 285, 288 |
| 2027-01-01 | Supplier lights, round 3 | Flat light in the shades, feathers like leaves | Lamps glow in their glass and in the air; marbled glass, down feathers; 58 lamps closer to their photographs | 273 |
| 2027-01-01 | Supplier items, round 2 | Weaves, cut metal, stained glass and pleats were one flat colour | Patterns, textures and shapes from the photographs for 168 items, and pictures lit and framed as the photographs are | 272 |
| 2026-12-31 | Supplier items, round 1 | Crystal read as a grey film, and lamps shared seven outlines | Crystal is made of stones, and lamps are traced from their photographs | 271 |
| 2026-12-31 | Products from Claude | No way to give a product its own 3D from a chat | Claude builds it from simple parts, and their colours and surfaces are changed in the editor | 258, 269 |
| 2026-12-31 | A hall just opened | Heavy for its first seconds, more so while turned | The simpler far shapes are made in the background from the start | 257 |
| 2026-12-30 | Chairs, tablecloths, glass, table settings | Chairs of boxes, cloths with a knife edge, glass like a grey sheet | Measured chair models, rounded and uneven folds, blown glass, and a lighter picture while the camera moves | 254 |
| 2026-12-30 | Crystal and gold | Crystal like milk, gold like yellow plastic | Cut stones that bend the light, and metal that reflects a dark hall with lamps | 252 |
| 2026-12-30 | 3D on a phone | The camera could stand outside the walls | It stays inside them | 249 |
| 2026-12-30 | Speed | A hall of 24 tables drew 4.7 million triangles | 60 to 80 % fewer in a laid hall, and a lighter picture on computers with no graphics card of their own | 236, 239 |
| 2026-12-30 | Flower areas | No way to fill a drawn area with flowers | Flower areas on the floor, a wall or the ceiling, full from the side too | 231, 245, 247 |
| 2026-12-28 | Flowers | Roses without depth | Nested petals, hanging schinus, dark berries, matched to a photographed arrangement | 172 |
| 2026-12-26 | Supplier chairs, lights and glass | Plank seams on chair legs, solid cane, mirrored pictures, glass that hid what is behind it | Solid timber, cane seen through, pictures that read the right way, truer chair frames and glass (25 to 29 December) | 124, 136, 139, 142, 143, 144, 150, 169, 173, 176, 180, 184 to 187, 189 |
| 2026-12-24 | Client's view | The client could only look from fixed places | The client walks the room freely | 102 |
| 2026-12-24 | Shades and glass | Shades like painted solids | Lit shades, real glass in a product's window; lights open in the dark studio | 89, 96 |
| 2026-12-24 | Doors | Plain openings | Doors that look like doors | 98 |
| 2026-12-19 | Table settings | No pieces on the table | Realistic plates, glasses and cutlery at every seat | 84, 85 |
| 2026-12-17 | Plants | One general flower | Plant models of their own, in four batches to 25 December | 58, 71, 87, 95 |
| 2026-12-11 | The 3D realism plan | Things floated, halls were lit flat, stills had hard edges, upright pictures were stretched | Contact shadows, rounded edges, a 45 degree lens, a hall's own light, photo-quality stills, sharper shadows, faster rebuilding of a large hall | 34, 35, 37, 40, 41 |

## What we learned

The working rules drawn from these are in `.claude/rules/scene-fidelity.md`.

- **Lay the 3D over the photograph, from the same camera.** Three rounds of chairs compared by eye passed seats and legs that were visibly off.
- **Then look close up.** A whole chair with the right outline still had swollen rings and coarse cane.
- **The maker is too generous.** Reviewers who saw only the photograph and the picture found faults that had been passed.
- **Light counts as much as shape.** A good item looks fake in flat light.
- **The arrangement gives flowers away before the flower does.** Loose, uneven, at different depths.
- **Thick, soft edges look fake.** Thin parts and crisp rings fix it.
- **A change for everything can spoil what was approved.** A glow that helped 58 lamps made approved crystal milky.
- **Count and measure before drawing.** One lamp was drawn four times from an impression of "many layers"; counting gave nine.
