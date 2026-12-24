# Supplier 3D fidelity — Round 2 audit and Round 1 re-review (summary)

The evidence behind `docs/superpowers/specs/2026-12-18-supplier-3d-fidelity-design.md` and PR #89, brought
into the repo (PR #89 review, 2026-12-24). The full material — the brief (`NEXT-FIX-PROMPT.md`), the
workbook `Eve-3D-supplier-QA-2026-12-08.xlsx` (sheets "Round 2", "Round 3", "Round 3 issues"), every
before/after sheet and each reviewer's findings — lives on Ravid's machine under
`Documents\Eve-3D-QA-round2\`; it is local, not in the repo or a shared drive. This file is what can
be read without it.

## How it was judged

Every seeded supplier product (583: Kiss, Decor, Sami) was shot in the catalog's product 3D dialog by
a headless harness (`shoot2.js`, outside the repo) and rated 1–10 against the supplier's photo by fresh
reviewer subagents (never the author), at most 35–38 products each. "Approved" = a 10 with zero issues.

## Round 2 audit (2026-12-08) — the before

583 products, all Rejected, average 4.9 / 10. Joined to how each row is built:

| Root cause | Products that complain | Of them built with |
| --- | --- | --- |
| Lit look: flat clipped white, or no light | 389 | 339 with `emissive` parts |
| Glass / crystal read milky, grey or pearl | 284 | 126 `glass`, 126 `crystal` |
| Faceting / zig-zag silhouettes | 224 | 144 with recipe segments < 20 |
| Relief that does not read | 163 rows carry relief | depth 2–4 mm on 100–300 mm pieces |

Regressions of the previous fix cycle, fixed by Round 1 (PR #89): the feather drum vanished (Sami 224 —
a merge of pieces with and without vertex colours came back empty); mirror balls lost their colour
(107–109, 111); bespoke Sami forms ignored the row's frame metal (091, 127, 151, …); `cageStyle:
"vertical"` removed the rings of 11 woven cages; cake plates were domed (Decor 51, 52, 54); a zoned
relief was built 0 mm deep (Decor 002) or too shallow (030, 033); clear glass cast an opaque shadow
seen through the vessel as a dark disc (Decor 16–19, 22, 23).

## Round 1 re-review (2026-12-18) — the after

Every product a changed rule or recipe draws was re-shot: 97 Decor, 172 Sami.

| | Decor (97) | Sami (172) |
| --- | --- | --- |
| Approved | 0 | 0 |
| Improved | 3 | 15 |
| Unchanged | 94 | 157 |
| Worse | 0 | 0 |
| Average rating | 5.13 → 5.14 | 5.03 → 5.14 |

Improved: Decor 51, 52, 54 (flat plates); Sami 107–109 (4→8), 111, 127, 128, 151, 224 (2→4), the woven
cages 16, 18, 22, 24, 30, 76, 80. Eight products re-rated lower on identical pixels (Decor 83, 89;
Sami 15, 21, 92, 94, 149, 150) were checked by pixel diff and counted Unchanged.

Still open, carried forward: Sami 075 (restored rings hide the bulb), Sami 453 (fewer wires than
Round 2's fan), Decor 20 and 21 (the inner rim shows through the glass — Round 2a removes the stacked
inner wall); the relief of Decor 002/030/033 is built but does not read from the side (Round 2a).

All 97 Decor shots were of one item alone in the dialog; a table with place settings in a venue was
not shot (PR #89 review). Glass grounding there is held by `check:scene-viewer`'s shadow assertions.
