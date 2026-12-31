---
paths:
  - "app/*/outputs/**"
  - "lib/outputs/**"
  - "lib/documents/**"
  - "lib/quotes/**"
  - "components/doc-shell.tsx"
  - "app/doc-fonts.ts"
---

# Outputs — placement map, quote, documents

`/outputs` is a PRINTING surface: no cost, margin or supplier data ever reaches it (`check:costs`). This is the short form: each rule's reasoning, history and "how it breaks" list is in `docs/decisions/outputs-documents.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **DOCUMENTS (2026-11-10, the user's claude.ai/design project "Documents": turn 4's three directions + turn 3's twelve settings — the user chose BOTH, "turn 4 + all 12 settings"; branch feat/2026-11-10-documents).**
  - The quote and crew sheets are drawn in ONE of three DIRECTIONS plus the studio's `overrides` (`lib/documents/style.ts`, `check:doc-style`; `studio_settings.doc_style`).
  - Saved ONLY by `saveDocStyle` — `saveSettings` never writes it.
  - Crew sheets take `docTheme(…, { ink: true })` — the direction's TYPE and structure, never its colour (`lib/documents/theme.ts`, `check:doc-theme`).
  - app/doc-fonts.ts ↔ `FONT_VARS` — keep in step.
  - A photo cover without a photo falls back to plain for the client. Every quote page carries "הופק ב-Eve." and "כל התמונות להמחשה בלבד".
  - `branding-section.tsx` is hidden from venues and suppliers.

- **OUTPUTS AND 3D WEAR THE SHELL (2026-11-11, the user's claude.ai/design board "Outputs and 3D Drawers", turn 2 — "one drawer system for Outputs & 3D"; same branch as DOCUMENTS).**
  - Columns: `doc-rail.tsx`, `sheet-stage.tsx`, `EndPanel screen="outputs"`; `Quote` is a render-prop and hands its own `DocParts`.
  - The pages are ZOOMED BY A TRANSFORM on the column — never CSS `zoom`, never a re-render; quote-document's measurer divides its rects back by the column's scale.
  - The quote's edit card and its "עריכת ההצעה" toggle are GONE: the client view is the strip's "תצוגת לקוח" (`forcedClosed`, not stored); the meeting opens on it.
  - The foot never scrolls (`EndPanel foot`, `PanelFoot`): ONE gradient action.
  - /scene: the drawer only configures; `useSceneLink` (share-panel.tsx) is ONE state for the group and the foot.

- **The drawers' put-away pucks stand at the TOP on /outputs, solid (EVE-122, 2026-12-16).** Both go through `PanelPuck` (components/end-panel.tsx) with `at="top"` (`top-[18px]`, level with `FloatStrip`); canvases keep `at="middle"` — PlanCanvas's strip holds their top-end corner. The rail put away has the end panel's top expand button, not a puck. `EndPanel` derives `at` from `screen` (no prop), so skeleton and screen cannot differ; /scene keeps "middle" only because it was not reported.

- **The placement map prints as a production SET, not one drawing**
  - One sheet per zone (`lib/outputs/zone-sheets.ts`, `check:zone-sheets`): each item on exactly one sheet; the doc is filtered, never renumbered.
  - Kit letters (`lib/outputs/table-kits.ts`, `check:table-kits`) are figured over the WHOLE event.
  - Text inside a drawing is sized in PRINTED mm through `SheetFrame`'s `(denominator) => …` children — never author a label in room mm.
  - Number ranges in Hebrew lines are wrapped LRI…PDI (`formatTables`).
  - Measurements are data (`lib/outputs/measurements.ts`, `check:measurements`); every figure goes through `placeLabels` (`lib/outputs/labels.ts`, `check:labels`) — never draw a dimension label by hand.
  - What stands on a stage is measured off the stage, not the room.
  - Chairs are drawn BEFORE tables in ONE floor stack, `autoStack` applied to the whole floor at print time.
  - A table's chair is packed by `packingList(…, chairOf)` — deliberately NOT in `measureTotals`, so the quote is unchanged.
  - Chairs-sheet labels are ONE stack centred on the label point, never separate layers.
  - Place settings: packed by SEATS + spares, one quote line per distinct setting, a crew card per kind — `.claude/rules/place-settings.md`.
  - שחור-לבן is its own drawing (`MONO` in placement-map.tsx), not the colour one greyed.
  - A mirrored thing's SHAPE is mirrored, its picture and print never (EVE-184): every `ItemSurface` and `RugPrintImage` inside `placed(…, mirrored)` gets `mirrored`.
  - Setting-out chains (`lib/outputs/setting-out.ts`, `check:setting-out`) refuse a scatter.

- **The quote is read by AREA, written for a client, and sent as a PDF built in the browser**
  - Sections are DERIVED (`lib/outputs/quote-sections.ts`, `check:quote-sections`), by area by default; never list table rows or print a deck size — sizes never reach a client.
  - **By category, and what each item includes (2026-12-31).** `QuoteLayout.arrange` "categories" regroups the SAME lines (`lib/quotes/by-category.ts`), never counts again; hide and gift stay stored by AREA line keys (`ResolvedLine.keys`). The words are `products.quote_includes`, else what the drawing knows, and `layout.includes` for one quote — never `spec`. Issuing freezes them in `sentIncludes`; the portal reads those.
  - The tables themselves are NOT quoted (venue furniture); a stage is ONE line; chairs are ONE line per chair kind.
  - A placed COMPOSITE is ONE line of its row (`compositeLines`, `splitComposites` first): package price ± what changed on that copy (diffed `roomless`; its line keyed by the copy), else its parts' sum (`roomless`); in the zone holding most of it. The packing list: one row + `parts`.
  - The designer's choices are a `QuoteLayout` (`lib/quotes/layout.ts`, `check:quote-layout`), compared with `layoutSignature`, never JSON.stringify. The typed final price's gap from the list sum is the discount, always printed when prices that must add up are shown.
  - It autosaves to `quote_drafts` and is copied into `issued_quotes.layout` on issue; a draft row must never be read as a sent quote.
  - The draft has a REVISION (its `updated_at` in ms, moved on ≥ 1 ms per write — `lib/quotes/draft-write.ts`, EVE-154): the screen's autosave and an AI's `update_quote_draft` both write AT the revision they read; a clash is refused (`conflict`) — the screen reloads with a notice and drops the edit queued behind it, the AI answers `DRAFT_MOVED`. Saves AND the screen's read go through ONE queue per tab (`lib/quotes/draft-queue.ts`, `check:draft-queue`), which reads what to send when a save's turn comes, never when it was asked for; ISSUING is written at the revision too: `issueQuote(…, draftRevision)` writes the issued layout as the draft AT it, in one transaction with the issued row, and a refusal issues and seals nothing. Until the event's draft is read the panel is locked and share / download / print wait. `since` and `draftRevision` are required. `db:verify:ai-connections` holds both orders, the "" race and the stale-tab issue.
  - Crew gets NO quote (EVE-172; long form in docs/decisions/billing.md, "Crew sees no money for an event"): the four quote actions throw for a role without `money`, the rail drops the quote and the screen opens on the map set even for `?view=quote` (`shownViews`/`openingView`, outputs-pending.tsx). `saveDocStyle` is the owner's and designers'.
  - The event's TYPE is the event's (`events.event_type`) — never a quote setting.
  - The CLIENT VIEW (default) shows the pages and the share button only — no list sum, no warnings, no tools.
  - Pages are A4 `<section data-quote-page>` boxes packed by `paginate` (`check:paginate`). The sketch is drawn only on the page — the hidden measuring column gets a box of its height, or a second copy's SVG ids capture the url(#…) references.
  - The PDF (`quote-pdf.ts`) captures photos through `/api/files/<key>` (`sameOriginUrl`) — the bucket has no CORS header. Only `title` goes to `navigator.share`; on Windows the shared file gets an ASCII name.
  - The studio's signature is a PRIVATE file: `signatureUrl` is a link that expires (`fetchSettings`), never to be stored (.claude/rules/platform.md, EVE-55).
  - "שיתוף PDF" issues first when needed (sealing the drawing). The PDF embeds fonts read off ALL pages.

- **The quote is mailed from the app (2026-12-31, EVE-64).** "שליחה במייל" issues first, as sharing does, then POSTs the browser's PDF to `app/api/quotes/email` → `emailQuote` (`lib/quotes/email-write.ts`, plain). The file is never stored and never over 4 MB (Vercel's body limit): the screen photographs a heavier one again, lighter. Sent only for the very issue the PDF shows (`issuedAt`). Who got it is `emailed` beside the issued layout (raw jsonb; `normalizeLayout` drops it, `mailingsOf` reads it), gone on the next issue. `check:quote-email`, `db:verify:quote-email`.

- **On an iPhone every document leaves as a FILE, never through iOS printing (2026-12-30, EVE-222).**
  - iOS adds its own margins, address and time, and prints backgrounds; no page can stop it. `crewFoot` puts "שיתוף PDF" first on an iPhone/iPad; elsewhere the printer stays first.
  - The page can change while the file is made: `makeSheetFile` drops it. Whatever changes a page goes in `fileKey`; no export recorded, no file.
  - A sheet as tall as its content carries `FLOW_SHEET` and is cut between rows (`lib/outputs/cut-pages.ts`, `check:cut-pages`); the quote passes no `flow`.
  - Nothing round a sheet has a ground on paper (`print:bg-transparent`); `.sheet` prints white. A bare "תאריך" on a sheet is the event's, never the day of printing.

- **A dash on a plan or a sheet is in PX (2026-12-30, EVE-226, `check:plan-dash`).** `non-scaling-stroke` measures the dash after the zoom, as it does the width: never world mm (`OVERHEAD_DASH`), and printed mm only times `MM` (`LED_DASH`, sheet-frame.tsx). In ink, a strip stands `LED_OFF_WALL_MM` off its wall.
