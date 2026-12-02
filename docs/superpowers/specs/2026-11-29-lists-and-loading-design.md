# Lists and loading — design

Status: v0.2, written from Ravid's answers of 2026-11-29, then read by a reviewer as a builder would; its two questions are settled in DECIDE 1 and 15. Where Ravid said "your call", or I made a call he never heard, it is marked **DECIDE n** (list in §9). Correct any of them by number.

## 0. Why

Ravid named two things that bother him in the catalog:

- **the wait before it appears**;
- **the scroll once it is there**.

The wider goal is "the app will be cleaner". While a page loads, the page itself should be on screen — its bar, its tabs, its buttons — and a skeleton should stand only where the data will go. That skeleton should look like the cards that replace it.

### What exists (measured 2026-11-29 on `develop`)

**The catalog waits for everything, then draws everything.**

- `app/(app)/catalog/page.tsx` awaits the whole catalog and the marketplace stems before it sends a byte.
- `fetchProducts` is four database trips, one after another: the session, the legacy table-designs adoption, the products, the variants.
- `CatalogScreen` then renders every row at once:

  | Org | Rows | Photos | Drawn live (SVG `AppearancePreview`) |
  |---|---|---|---|
  | סמי | 457 | 457 | 0 |
  | אירית | 311 | 97 | 214 |

- No `<img>` is lazy, so all 457 of סמי's photos are requested together.
- The query has no `ORDER BY`, so the catalog's order is whatever Postgres returns.
- **The data is not the problem.** The largest catalog is about 670 KB of rows; reading it in one go is fine. The rendering is the cost.

**Other long lists.** Only lists shaped like the catalog are long today. Events peak at 24 per studio, gallery images at 4, billing documents at 0. The long ones are:

- `/catalog` (grid and list views);
- `/marketplace/<supplier>` (457 `MarketCard`s);
- the studio's `CatalogRail` (311 rows, each an SVG glyph) — also the composite editor's rail;
- `/halls`' "מהקטלוג" tab.

Ravid does not expect any event list to grow soon (answer 4), so the event lists are not virtualized.

**Skeletons.**

- Every `loading.tsx` draws one of `PageSkeleton`'s five generic shapes (`components/skeleton.tsx`).
- The shell's top bar is already real during a transition.
- The page's **own** bar is replaced by three grey pills.
- Most shapes do not match their screens:

| Screen | Skeleton draws | The screen draws |
|---|---|---|
| catalog | a borderless 4:3 box and one line | a bordered card: image, title, size, category row, price footer — about twice as tall |
| gallery | 4:3 cards, `gap-4` | 16:9 covers, `gap-5`, `rounded-xl` frames |
| dashboard | 2 tiles, `gap-6` | 3 tiles, `gap-5`, `xl:grid-cols-3` |
| suppliers | a stack of rows | the procurement tab: a filter card over group cards |
| studio, outputs | bars inset `p-4` | the EventSurface card, edge to edge |
| halls | one bar | a card with a 232px rail, the canvas and a 296px end panel |
| billing, billing/[id], orders, marketplace, marketplace/[supplier], scene | **nothing** (no `loading.tsx`) | — |

Some screens show their own full-screen text loader before their bar instead: suppliers "טוען את הספקים…", procurement "מחשב את הרכש…". On /studio, /outputs and /scene the header slot reads "אין אירוע פעיל" until the client has read the event — a false statement for that second.

## 1. Goals, non-goals, anti-goals

**Goals**

1. The catalog's page — its bar, its sort, its + מוצר — is on screen at the click. The cards arrive into card-shaped skeletons.
2. Scrolling a catalog of any size draws only what is on screen, plus a little either side. Photos load as their card comes into view.
3. The catalog is newest-first by default, with a sort the designer can change.
4. Every screen under `app/(app)/`, while loading, shows its real bar and a skeleton that matches its own cards. This includes the six that have no loading state today.

**Non-goals**

- Server-side pages, cursors, or search moved to the server. The whole catalog is still read in one go (answer 2).
- Virtualizing the event lists: production, bookings, billing, orders, notifications.
- Changing how /studio, /outputs and /scene read their catalog. All three draw placements from the primed catalog, synchronously, and must have it before they draw. They keep awaiting `fetchProducts()` on the server.
- Changing WHERE a screen reads its data when it reads in the browser today: suppliers (`useSuppliers`, `useCatalog`, `useEvents`), halls (venues, plan, catalog, grants) and the event workspace (`EventWorkspaceProvider`). These screens only get the loading view below. Moving them to server-started reads is a later round, if their wait bothers anyone.

**Anti-goals** — failure even if it "works":

- **A skeleton that pretends to be content.** No fake counts, no fake event chips, no placeholder for a control the screen may not draw.
- **A layout jump when the data lands.** That is exactly what the current skeletons cause.
- **A second request for data the server already started reading.**
- **The skeleton coming back for a list already on screen,** because a save revalidated the page.
- **A "load more" button, or a scrollbar that lies about the list's length** (answer 3).

## 2. Approaches (chosen: A1 + B1)

**A. How a page shows before its data**

- **A1 — stream it (chosen).**
  - `page.tsx` awaits only the guard and the search params.
  - It starts the reads without awaiting them and hands the *pending* result to the client screen as a prop. Next 16.3.8 supports this: `node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md`, "Streaming data with the `use` API".
  - The screen draws its bar at once and fills the data region when the result arrives.
- A2 — fetch in the browser after mount. One round trip more, and no prefetch. Rejected.
- A3 — keep awaiting and draw a better skeleton. Looks better, is not faster. Rejected.

**B. How only the visible part is drawn**

- **B1 — `@tanstack/react-virtual` (chosen).**
  - Headless, about 4 KB, React 19 compatible.
  - Measures rows of different heights (cards with and without tags) and takes any scroll element.
- B2 — CSS `content-visibility: auto`. React would still build all 457 cards and their drawings. Rejected.
- B3 — our own windowing code. Same result as B1 with more code to keep. Rejected.

## 3. The loading rule (every screen)

**3.1 A screen's loading view is built from the screen's own parts.**

- Every screen gets a small `…Pending` component in its own folder, for example `app/(app)/catalog/catalog-pending.tsx`. It is made of exactly two things:
  - the screen's **real bar component** (`Filters`, `LaneFilter`, `PageTabs`, the tab pills, the settings nav, `CatalogRail`'s head…), fed no data and no-op handlers;
  - the data region's **card skeletons** (§3.2).
  
  It mounts no hook that reads or writes. It never mounts the screen itself, so no effect starts a read.
- `loading.tsx` renders `<…Pending />`. The instant a link is clicked, the real bar is there.
- While its data is pending, the screen renders the **same bar component, live**, over the **same skeleton region**. The pending view and the screen therefore cannot differ, and the swap is invisible.
- Pending, by the kind of screen:
  - a screen whose page streams its data (§3.6) is pending until the result settles;
  - a screen that reads in the browser (suppliers, halls, the event screens) is pending until its existing `ready` says so. Its full-screen text loaders give way to this view.
- The `loading.tsx` copy is `inert` (DECIDE 1). It lives for one guard round trip, and anything typed into it would be lost in the swap. The screen's copy is live.
- **Canvas screens** follow the same rule. `StudioPending`, `HallsPending`, `OutputsPending` and `ScenePending` draw the card's columns from the shell's own parts: the rail head, the `EndPanel` column through `useStoredOpen`, and `PanelSkeleton`. `studio-screen.tsx` and `halls-screen.tsx` gain no pending mode of their own.
- `PageSkeleton`'s five shapes are retired. `components/skeleton.tsx` keeps only the `Skeleton` bar primitive, and its header comment is rewritten to this rule.

**3.2 Each card owns its skeleton.**

- Every card or row component exports a `…Skeleton` next to itself (`ProductCard` → `ProductCardSkeleton`).
- The skeleton is built from the same frame-class constants as the card, so the two cannot drift. This reverses the "no per-route skeletons" rule (answer 9). The old fear was nine hand-drawn page copies; this is one skeleton per card, in the card's own file.
- The skeleton draws the card's **common** shape: for a product card, image, title, size line, category row and price footer, with no tag row and no flower line (DECIDE 2).
- Text lines are `Skeleton` bars at the text's line height, so the card's height matches.

**3.3 What in a bar may wait for the data** (DECIDE 3):

- A **count** — "457 מוצרים", a tab badge, a tile figure — is a small `Skeleton` bar in the number's place.
- A **control whose presence depends on data** is not drawn until the data says so. That covers "ספק חדש" (only with suppliers), "הצג ארכיון (n)", "רק מה שאין לי", and the gallery's new-presentation button. Drawing a placeholder for a control that may not come is the lie in §1.
- A **list of options from data** draws the options it knows without data, and the rest join when the data lands:
  - the catalog's style-tag row: the built-in vocabulary first, the studio's own tags after;
  - the marketplace's category chips: "כל הספקים" first, the rest after.
- A **default derived from data** — production's first non-empty lane — is applied once, when the data lands. While pending, no lane is pressed.

**3.4 After the first load** (DECIDE 4):

- Once a list is on screen, a new pending result from a revalidation never brings the skeleton back. The list swaps when the result settles.
- A failed read shows the screen's existing error line, with "נסו שוב", under the live bar. The route's `error.tsx` is for the bar failing too.

**3.5 Empty screens.**

- Catalog, bookings and marketplace hide their bar behind a first-run `EmptyState`. While pending the bar is drawn.
- If the data says empty, the bar goes and the empty state shows. That happens only on a first run (DECIDE 5).

**3.6 How a pending result is opened** (server-read screens only). One rule, two forms; never a second request:

- **A list edited in place** — the catalog, gallery, menus, bookings — is held in its hook (`useCatalog` and its siblings). The hook takes `T | Promise<T>` and adopts the result when it settles, using the `ready` flag that `useCatalog` already has for exactly this.
  - `useCatalog(undefined)` keeps its meaning: "read it yourself". That is the gallery's image form, and halls. A promise is the new, third form.
- **A region that is only read** — the ledger table, the orders list, the shop — may `use()` the result under a `<Suspense>` whose fallback is that region's skeleton.

## 4. The catalog

**4.1 The read.**

- `fetchProducts` goes from four trips to two: the session, then **one parallel batch** of three reads (DECIDE 6):
  - the studio-settings row, for table-designs adoption;
  - the products;
  - the variants, by organisation.
- Only when legacy table designs are present does it adopt them and read the products again. That is a one-time path per studio.
- `page.tsx` starts `fetchProducts()` and `fetchMarketFlowers()` without awaiting either and hands both down. The stems only feed the drawer's flower rows, and they never hold the cards.

**4.2 Order and sort** (answer 5).

- `Product` gains `createdAt` and `updatedAt` (ISO strings), set by `toProducts` from the existing columns.
- They are read-only: `toProductRow` never writes them, and `clientProduct`'s allow-list does not carry them.
- Sorts (DECIDE 7), in a `Select w-40` in the bar beside the view toggle:

  | Sort | Order |
  |---|---|
  | **חדש ביותר** (default) | `createdAt` descending |
  | **עודכן לאחרונה** | `updatedAt` descending |
  | **א–ת** | Hebrew collation |
  | **מחיר ↑** | the price the card shows (a composite's is its parts' sum); rows with no price go last |
  | **מחיר ↓** | same, reversed; rows with no price go last |

- Ties go by name. The standard library was installed in one instant.
- The price sorts mix price units (per unit, per metre, per m²) by the number alone, as the card shows it (DECIDE 8).
- The comparator is pure: `lib/catalog/order.ts`, `check:catalog-order`.
- **The studio rail** keeps its department order. Inside each department it follows the same remembered sort, so the two lists never disagree (DECIDE 9).

**4.3 Remembered per device** (answer 10).

- View (grid | list) and sort are stored per device, with a small `usePref(key, default, allowed)`. It generalizes `useStoredOpen` (components/end-panel.tsx): `useSyncExternalStore`, `localStorage` through `storageKey`, safe when storage throws.
- Keys: `eve.catalog.view`, `eve.catalog.sort`.
- On a client navigation the skeleton draws the remembered view.
- On a hard reload, hydration starts from the default for one frame (DECIDE 10 — a cookie would remove that frame; not worth it).

**4.4 The virtual grid and list.** One component, `components/virtual-grid.tsx`, over TanStack Virtual:

- **Scroll element:** the shell's `<main>` (`components/app-shell.tsx:316`), exposed by a small `MainScrollContext`. `scrollMargin` is the list's offset under the bar.
- **Columns:** worked out from the measured width with the screen's own template:
  - catalog grid `minmax(190px,1fr)`, `gap-4`;
  - shop `minmax(220px,1fr)`, `gap-4`.
  - The formula is pure, `lib/ui/grid-columns.ts` (`check:grid-columns`): `cols = max(1, floor((w + gap) / (min + gap)))`.
- **Rows:** items are chunked into rows of `cols`. Each row is measured (`measureElement`), with an estimate per view mode. Overscan is 3 rows.
- **The list view** is the same component with one column.
- **Rows are placed with `top`, not `transform`** (DECIDE 11). A transform makes each row a stacking context, and makes it the containing block for `position: fixed`. Either would break the card's "…" menu: it lifts its card `z-30` to hang over the next one, and `Menu fixed` measures against the window. With `top`, both work as today.
- **Filter or sort changes:** the scroll returns to the list's top if it was below it (DECIDE 12).
- **Skeletons use the same component.** The skeleton items fill the viewport through the same grid, and only the visible ones render.

**4.5 Photos.**

- `ProductImage` (and `MarketCard`, `DishCard`, `ShopAvatar`) get `loading="lazy" decoding="async"`.
- The image box keeps its `bg-inset` until the photo loads, then fades it in over 150 ms (`motion-safe:`) (answer 6).
- The SVG previews are drawn only for mounted cards. That is virtualization's whole gain on אירית's 214 drawn rows.

**4.6 The bar while pending.**

- The bar is one card in two rows (2026-11-30, Ravid re-laid it out after round 2):
  - the search and the four dropdowns, then "…" (פריט מורכב, CSV import, CSV export) and "מוצר חדש";
  - the style tags, then the count ("N מתוך M" and "ניקוי הסינון" while filtered), the sort and the view.
- Drawn real while pending: everything except the count, which is a skeleton bar. Export is not offered in the "…" until rows exist; it is left out rather than shown disabled.

## 5. The other catalog-shaped lists

- **`/marketplace/<supplier>`**
  - A1 read; `loading.tsx` renders the shop pending.
  - Pending draws: the back link; the shop header card as a skeleton (cover `h-36`, avatar circle, three lines); the bar's sort live, with the chips from data; a `VirtualGrid` of `MarketCardSkeleton`.
  - The shop's own sort is kept as it is.
- **`CatalogRail`** (studio, composite editor)
  - Virtualized as one flat list of section headings and 40px rows, inside the rail's own scroller.
  - The tools, "נוסף עכשיו", "מובנים", "בתיק האירוע" and the departments keep their order and headings.
  - The imperative drag image is unchanged.
- **`/halls` "מהקטלוג"**
  - The same flat virtual list (headings and rows), in the tab's own scroller.
  - While the client catalog read is out, its rows are skeletons and the tab label's count is a skeleton bar.

## 6. Every other screen's loading state

Each uses §3. "Real" means drawn live at once; "skel" means a skeleton built from that card's own frame.

| Screen | Real at once | Skeleton |
|---|---|---|
| **production** | lane rail (labels; no lane pressed), search | lane counts, "N אירועים"; a month heading bar over `RunwayRowSkeleton`s (the `article` frame, its column widths) |
| **bookings** | `PageTabs` labels, search | tab counts, "N אירועים"; month heading and row skeletons, as production |
| **suppliers** | the tab pills (static) | procurement: the filter card real (preset and dates are UI state), the cost figure skel, `GroupCardSkeleton`s; suppliers: `SupplierCardSkeleton` grid; orders: row skels; expenses: the filter card with its selects disabled, table rows skel. Replaces "טוען את הספקים…" and "מחשב את הרכש…" |
| **gallery** | the "מצגות" title | `PresentationCardSkeleton` (16:9 cover, `p-3` body), `gap-5`; the new-presentation button waits for data (§3.3) |
| **menus** | tabs (labels), the new-dish button | tab counts; course heading bars over `DishCardSkeleton` grids |
| **dashboard** | the calendar card's frame, its header (arrows, month label, שבוע/חודש), the weekday row and every date number — dates are not data | the 3 tiles at their real frames and spans (`gap-5`, `xl:grid-cols-3`; the events tile is a plain inset block, never the gradient); the calendar's summary line. No placeholder event chips: an empty-looking month next to a pulsing summary line reads as "arriving", fake chips would read as events (DECIDE 13) |
| **settings** | the section nav | the active section's `Panel` frame with header bars and field rows |
| **billing** (new loading state) | month navigation (the month from the search params), the kind chips, the tile labels | the tile figures, the warning line; the table's header row real, its body rows skel |
| **billing/[id]** (new) | the back link "חשבונות" | the control card's lines; an A4 page skeleton at trim size (the same one as outputs' `SheetLoading`) |
| **orders** (new) | — | `li` row skeletons in their frame |
| **marketplace** (new) | "כל הספקים" | the other chips, "N ספקים"; `ShopCardSkeleton` (16:9 cover, avatar, lines) |

**Canvas screens** — the card is drawn at its real geometry; the canvas area is a plain quiet plane with no bars on it.

| Screen | Pending view |
|---|---|
| **studio** | the EventSurface card edge to edge; the rail column 272px with its head (title, search) and 40px row skeletons; the canvas plane with its strip as a skeleton pill; the end panel 296px with `PanelSkeleton`, or 48px when this device stored it put away (read through `useStoredOpen` in the client screen) |
| **halls** | the `p-4` card; the rail 232px with the בנייה/מהקטלוג tabs and skeleton tiles (whether this person may edit is not known yet — DECIDE 14); the canvas plane; the end panel as studio |
| **outputs** | already has `SheetLoading` and `PanelSkeleton`; `loading.tsx` renders the same pending screen. `DocRail` names are real, their status lines skel |
| **scene** (new loading state) | the viewer as one inset plane (replacing the "טוען את הסקיצה…" text), `FloatStrip` real, the end panel with `PanelSkeleton` |
| **header slot** on studio / outputs / scene | a skeleton line where the client's name goes, until the event read answers. "אין אירוע פעיל" only when the read says so |

## 7. Data and code map

| What | Where | Note |
|---|---|---|
| `Product.createdAt`, `updatedAt` | lib/catalog/types.ts, `toProducts` | read-only, ISO; never written by `toProductRow`; no migration |
| catalog order | lib/catalog/order.ts | pure comparator; its self-check in `lib/catalog/order.check.ts` (`check:catalog-order`) — master's EVE-54 rule: check code never ships in a client chunk |
| grid columns | lib/ui/grid-columns.ts | pure; `lib/ui/grid-columns.check.ts` (`check:grid-columns`) |
| pending views | `…-pending.tsx` beside each screen | the screen's real bar + its card skeletons; no reads (§3.1) |
| `usePref` | components/use-pref.ts (from `useStoredOpen`) | per-device UI only, per CLAUDE.md's storage rule |
| `VirtualGrid` | components/virtual-grid.tsx | grid and list; `top` placement; `scrollMargin`; skeleton mode |
| `VirtualSectionList` | components/virtual-section-list.tsx | headings and fixed rows, own scroller (rails) |
| `MainScrollContext` | components/app-shell.tsx | the `<main>` element |
| card skeletons | next to each card | share frame-class constants with the card |
| `fetchProducts` | lib/catalog/actions.ts | 2 trips (§4.1) |
| new dependency | `@tanstack/react-virtual` | exact version pinned in package.json |

## 8. Checks and acceptance

- `npm run typecheck`, `npm run lint` (CI runs it on every push, with the React Compiler rules — `useVirtualizer` returns functions the compiler cannot memoise, so the wrapper may need the documented opt-out), `check:catalog-order`, `check:grid-columns`, plus the existing checks the touched modules own (`check:csv`, `check:built-in`).
- **No double read:** with the network panel open, a click into any screen issues each of its reads once. The pending view issues none.
- **Headless, at 1440×900 and 1280×800** (memory `headless-browser-check`; the throwaway studio and the סמי supplier login):
  - **Skeleton fit:** for each screen, the network is held so the pending view stays up. The first six skeleton cards' boxes are measured, then the real cards'.
    - Same column count and x positions (±1 px).
    - Heights within 12% for the catalog, the shop and the gallery (cards vary by tags).
    - Frame and bar boxes ±2 px elsewhere.
  - **Scroll:** with סמי's catalog at the bottom, fewer than 60 product cards are in the DOM, and a scroll frame commits only rows entering or leaving (React profiler).
  - **Photos:** on opening, fewer than 30 image requests on סמי's catalog.
  - **Menu:** the "…" on a card in the last visible row opens over the row below it.
  - **No skeleton flash** after a save: edit a product, save, and the grid never shows skeletons.
- `check:costs` still passes (outputs, /present and the client pages are untouched by the data changes).

## 9. Build order

Each round ends green on the checks above and is shown to Ravid before the next.

1. **Foundation:**
   - `@tanstack/react-virtual`, `grid-columns`, `VirtualGrid`, `VirtualSectionList`, `MainScrollContext`, `usePref`;
   - the §3 rule in `components/skeleton.tsx` (the primitive stays; the five shapes go only once round 5 is done).
2. **The catalog:** the 2-trip read, `createdAt`/`updatedAt`, the order and the sort select, the remembered view and sort, the streamed page and pending screen, the card skeletons, the virtual grid and list, lazy photos.
3. **The other catalog-shaped lists:** the supplier shop, `CatalogRail`, /halls' "מהקטלוג".
4. **The list screens of §6:**
   - production, bookings, menus, gallery, orders, marketplace, billing, billing/[id];
   - then suppliers, settings, dashboard.
5. **The canvas screens and the header slot;** retire `PageSkeleton`.

**Branch** (DECIDE 15): a new `feat/2026-11-29-lists-and-loading`, cut from **`master`**. The reasons:
- `master` is 54 commits ahead of the supplier-gaps branch. It has the `*.check.ts` split, lint in CI, and its own edits to `app-shell.tsx`, `menu.tsx`, `end-panel.tsx`, `lib/catalog/actions.ts` and the settings screen — all files this round touches.
- Supplier-gaps does not touch the cards, `product-image`, `skeleton.tsx` or the shell.

Starting from `master` keeps supplier-gaps' six unreviewed commits and its seed data out of this round's PR. The settings skeleton matches master's settings, including the new account sections.

## 10. DECIDE list

1. A screen's loading view is a small `…Pending` component, made of the screen's real bar component and its card skeletons. It reads nothing and is `inert`. The screen draws the same two parts, live, while its data is pending. Browser-read screens keep their reads; /outputs and /scene keep awaiting the catalog, like /studio.
2. A card skeleton draws the card's common shape (no tag row, no flower line).
3. In a bar: counts become small skeleton bars; controls that depend on data wait for it; option lists show what they know; derived defaults apply when the data lands.
4. After the first load, a revalidation never brings skeletons back; a failed read shows the error line with "נסו שוב" under the live bar.
5. A first-run empty screen draws its bar while pending, then the empty state.
6. `fetchProducts` becomes two trips: the session, then settings + products + variants in parallel; legacy adoption re-reads only when it ran.
7. The sorts: חדש ביותר (default) · עודכן לאחרונה · א–ת · מחיר ↑ · מחיר ↓; ties by name; unpriced rows last.
8. The price sort mixes price units by the number the card shows.
9. The studio rail keeps its department order and sorts inside each department by the catalog's remembered sort.
10. View and sort are stored in `localStorage`, not a cookie; a hard reload may draw the default for one frame.
11. Virtual rows are placed with `top`, not `transform`, so the card menu's lift and `Menu fixed` keep working.
12. A filter or sort change scrolls back to the top of the list if the list was scrolled past.
13. The dashboard's calendar is real (frame, header, weekdays, dates); only the summary line and tiles pulse; no placeholder event chips.
14. /halls' pending rail is drawn as skeleton tiles, since a viewer will not get a rail at all.
15. Build on `feat/2026-11-29-lists-and-loading`, cut from `master`, not from the supplier-gaps branch.

## 11. Left to the builder

- Estimated row heights per view mode, the overscan beyond 3, and the virtual list's ARIA: `role="list"`, `aria-setsize`/`aria-posinset` on the visible items.
- The fade-in's easing (the project's `ease-fluid`).
- Exactly how each screen's hook adopts a pending result, within §3.6.
- Browser find (Ctrl+F) will not see cards off screen. The bar's search covers it, and nothing more is needed.
