# Lists and Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The catalog appears at the click and scrolls smoothly at any size. Every screen, while loading, shows its real bar over skeletons shaped like its own cards.

**Architecture:**
- Server pages stop awaiting their data. They hand the pending result to the client screen, which draws its live bar at once and adopts the data when it settles (`useResolved` / `useCatalog(promise)`).
- Long catalog-shaped lists render through one TanStack Virtual wrapper: `VirtualGrid` for grids and lists, `VirtualSectionList` for rails with headings.
- Every screen gets a `…Pending` view made of its real bar component and its card skeletons. `loading.tsx` renders it; the screen renders the same two parts while pending.

**Tech Stack:** Next 16.3.8 (App Router), React 19.2, TypeScript, Tailwind, `@tanstack/react-virtual` (new), Drizzle/Postgres (Neon `develop`).

**Spec:** [docs/superpowers/specs/2026-11-29-lists-and-loading-design.md](../specs/2026-11-29-lists-and-loading-design.md) (v0.2, DECIDEs 1–15). Read it before any task. Its §6 table is the per-screen requirement that round 4 implements.

## Global Constraints

- **Branch:** `feat/2026-11-29-lists-and-loading`, cut from `master` (the spec is commit b86c560). Commit after every task; push only when Ravid says.
- **Self-checks live in a sibling `*.check.ts`** (EVE-54), are registered as `check:<name>` in package.json (`npm run checks` runs every `check:*`), and use the local `const assert = (c: boolean, m: string) => { if (!c) throw new Error("FAIL: " + m); }` pattern of `lib/catalog/csv.check.ts`.
- **Every task ends green on** `npm run typecheck` and `npm run lint` (CI fails on lint errors; the React Compiler rules apply to every file except `plan-canvas.tsx` and `studio-screen.tsx`).
- **RTL:** logical properties only (`ms-/me-/start/end/inset-inline`). Never `left:`/`right:` for flow-relative placement, the virtual rows included.
- **`localStorage` only through a `lib/*/storage.ts`** module, keyed with `storageKey(suffix)` from `lib/storage-keys.ts`.
- **Skeleton bars are `Skeleton` from `components/skeleton.tsx`** (`motion-safe:animate-pulse rounded-sm bg-inset`). Never a new colour, and never a skeleton for a control the screen may not draw (spec §3.3).
- **Never a second request** for data the server started reading. The `…Pending` components mount no hook that reads or writes.
- **The `loading.tsx` copy is `inert`**; the screen's copy is live (DECIDE 1).
- **Sort ids and labels, verbatim:** `newest` חדש ביותר (default) · `updated` עודכן לאחרונה · `name` א–ת · `price-asc` מחיר ↑ · `price-desc` מחיר ↓.
- **Stored keys, verbatim:** `eve.catalog.view` (`grid` | `list`, default `grid`), `eve.catalog.sort` (default `newest`).
- **Grid templates, verbatim:**
  - catalog `minmax(190px,1fr)`, gap 16 (grid view) / one column, gap 8 (list view);
  - supplier shop `minmax(220px,1fr)`, gap 16.
- **Overscan is 3 rows.** Virtual rows are placed with `top`, not `transform` (DECIDE 11).
- **Headless verification** follows memory `headless-browser-check`: Playwright in the session scratchpad, system Chrome headless, the dev server, at 1440×900 and 1280×800.
  - Throwaway studio "בדיקת מעטפת" for studio screens.
  - The סמי supplier login for the 457-row catalog.
  - The verification scripts stay in the scratchpad and are never committed.
- **Hold a pending view** by routing the page's RSC request through `page.route` and delaying it 3 s. That keeps the loading state up long enough to measure.

## Review Focus

1. **A photo already in the browser cache** can fire `load` before React attaches `onLoad`, and would then stay at opacity 0 forever. `FadeImg` must check `img.complete` on mount. *Test: Task 8 step 3.*
2. **The list's width changing under it** — window resize, a drawer or the scene card opening — must re-chunk the rows, with no overlap and no gap. *Test: Task 9 step 5.*
3. **RTL placement:** in a Hebrew page the first card stands at the inline START (right), exactly where the non-virtual grid put it. *Test: Task 9 step 4.*
4. **A save that revalidates the page** brings no skeleton back and keeps the scroll position. *Test: Task 10 step 6.*
5. **Arriving at /catalog with the shell's `<main>` already scrolled** (it persists across routes), or changing a filter deep in the list, starts at the list's top with cards drawn — never an empty band. *Test: Task 9 step 6.*

---

## File structure

| File | Responsibility |
|---|---|
| `lib/ui/grid-columns.ts` (+ `.check.ts`) | `gridColumns`, `chunkRows` — pure |
| `lib/ui/section-items.ts` (+ `.check.ts`) | `flattenSections` — pure, for the rails |
| `lib/ui/storage.ts` | `loadPref`, `savePref`, `readPref` (pure) — per-device UI strings |
| `components/use-pref.ts` | `usePref` — `useSyncExternalStore` over `lib/ui/storage.ts` |
| `components/use-resolved.ts` | `useResolved` — adopt `T \| Promise<T>`, keep the last value across revalidations |
| `components/main-scroll.tsx` | `MainScrollProvider`, `useMainScroll` — the shell's `<main>` element |
| `components/virtual-grid.tsx` | `VirtualGrid` over the shell's scroller |
| `components/virtual-section-list.tsx` | `VirtualSectionList` in its own scroller |
| `components/fade-img.tsx` | `FadeImg` — lazy `<img>` that fades in, safe for cached photos |
| `lib/catalog/order.ts` (+ `.check.ts`) | `CATALOG_SORTS`, `sortProducts` |
| `app/(app)/<route>/<route>-pending.tsx` | each screen's pending view (bar + skeleton region) |
| `components/canvas-pending.tsx` | `CanvasPendingCard` — the event-surface card's frame and end-panel column, pending |
| `components/sheet-loading.tsx` | the A4 page skeleton, moved out of outputs-screen.tsx for /billing/[id] too |
| card files | each card's `…Skeleton` beside it, built from exported frame constants |

---

# Round 1 — Foundation

### Task 1: Grid and section layout maths

**Files:**
- Create: `lib/ui/grid-columns.ts`, `lib/ui/grid-columns.check.ts`, `lib/ui/section-items.ts`, `lib/ui/section-items.check.ts`
- Modify: `package.json` (scripts `check:grid-columns`, `check:section-items`; dependency `@tanstack/react-virtual` at the exact current version, no caret)

**Interfaces:**
- Produces:
  - `gridColumns(widthPx: number, minCellPx: number, gapPx: number): number` = `max(1, floor((w + gap) / (min + gap)))`.
  - `chunkRows<T>(items: readonly T[], cols: number): T[][]`.
  - `flattenSections<T>(sections: readonly { id: string; label: ReactNode; count?: number; items: readonly T[] }[]): SectionItem<T>[]`, where `SectionItem<T> = { kind: "heading"; id: string; label: ReactNode; count?: number } | { kind: "row"; key: string; item: T; sectionId: string }` and the key is `${sectionId}:${index}`.

- [ ] **Step 1: Write `grid-columns.check.ts`.** Assertions:
  - `gridColumns(1100, 190, 16) === 5`, `gridColumns(189, 190, 16) === 1`, `gridColumns(0, 190, 16) === 1`, `gridColumns(412, 190, 16) === 2`;
  - `chunkRows([1,2,3,4,5], 2)` deep-equals `[[1,2],[3,4],[5]]`;
  - `chunkRows([], 3)` has length 0;
  - `chunkRows([1,2], 0)` throws (cols < 1 is a bug, not a layout).
- [ ] **Step 2: Write `section-items.check.ts`.** Assertions:
  - two sections (`a`: 2 items, `b`: 0 items) flatten to heading a, row a:0, row a:1 — an empty section emits nothing;
  - row keys are unique across sections that hold the same item.
- [ ] **Step 3: Run** `npx tsx lib/ui/grid-columns.check.ts` and `npx tsx lib/ui/section-items.check.ts`. Expected: they fail on the missing modules.
- [ ] **Step 4: Implement both modules; add the dependency.**
- [ ] **Step 5: Run** `npm run checks grid-columns` and `npm run checks section-items`. Expected: PASS. Then `npm run typecheck`.
- [ ] **Step 6: Commit** `feat(ui): grid and section layout maths for the virtual lists`.

### Task 2: Per-device prefs, `useResolved`, and the main scroller

**Files:**
- Create: `lib/ui/storage.ts`, `lib/ui/storage.check.ts`, `components/use-pref.ts`, `components/use-resolved.ts`, `components/main-scroll.tsx`
- Modify: `components/app-shell.tsx:345` (wrap the `<main>` content in `MainScrollProvider`, set from a ref callback on `<main>`), `package.json` (`check:ui-storage`)

**Interfaces:**
- Produces:
  - `readPref<T extends string>(raw: string | null, fallback: T, allowed: readonly T[]): T` — pure.
  - `loadPref(key: string): string | null` and `savePref(key: string, value: string): void` — through `storageKey(key)`, try/catch, SSR-safe, as `loadEndPanelOpen` does.
  - `usePref<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void]`:
    - `useSyncExternalStore`, server snapshot = `fallback`;
    - a write dispatches `"eve:pref-change"` and subscribers also listen to `storage`.
  - `useResolved<T>(source: T | Promise<T>): { value: T | undefined; error: boolean; retry: () => void }`:
    - a plain value is adopted during render;
    - a promise is adopted in its `.then`, guarded by a live flag;
    - a NEW promise after a value exists keeps showing the old value until it settles (DECIDE 4);
    - rejection sets `error` and keeps any old value;
    - `retry` = `router.refresh()`.
  - `useMainScroll(): HTMLElement | null`.

- [ ] **Step 1: Write `storage.check.ts`** for `readPref`:
  - `readPref("list", "grid", ["grid","list"]) === "list"`;
  - `readPref("tiles", "grid", …) === "grid"`;
  - `readPref(null, "grid", …) === "grid"`.
- [ ] **Step 2: Run it; expect FAIL** (no module).
- [ ] **Step 3: Implement** the five files and wire `MainScrollProvider` into the shell.
- [ ] **Step 4: Run** `npm run checks ui-storage`, `npm run typecheck`, `npm run lint`. Expected: PASS, no new lint errors.
- [ ] **Step 5: Commit** `feat(ui): per-device prefs, useResolved, the shell's scroller in context`.

### Task 3: `VirtualGrid`, `VirtualSectionList`, `FadeImg`

**Files:**
- Create: `components/virtual-grid.tsx`, `components/virtual-section-list.tsx`, `components/fade-img.tsx`

**Interfaces:**
- Consumes: `gridColumns`, `chunkRows`, `flattenSections`, `useMainScroll` (Tasks 1–2).
- Produces:
  - `VirtualGrid<T>({ items, getKey, renderItem, minCellPx, gapPx, layout, estimateRowPx, resetKey, className })`, where `layout: "grid" | "list"`. It:
    - measures its own width with a `ResizeObserver`;
    - uses `useVirtualizer` with `getScrollElement = useMainScroll()` and `scrollMargin` = the list's offset inside `<main>`;
    - places each row `absolute inset-inline-0` at `top: start - scrollMargin`, laid out inside as a CSS grid of `cols` equal columns with `gapPx`;
    - measures rows (`measureElement`), overscan 3;
    - when `resetKey` changes and `<main>` is scrolled below the list's top, scrolls `<main>` back to it (DECIDE 12).
  - `VirtualSectionList<T>({ sections, renderHeading, renderRow, estimateRowPx, className })`: owns its `overflow-y-auto` scroller, flattens with `flattenSections`, measures rows.
  - `FadeImg(props: ImgHTMLAttributes & { src: string })`:
    - `loading="lazy" decoding="async"`, `opacity-0` until loaded, then `opacity-100` with a `motion-safe:transition-opacity duration-150 ease-fluid`;
    - a ref callback marks it loaded at once when `img.complete && img.naturalWidth > 0`.
- The wrappers start with the `"use no memo"` directive if lint reports `react-hooks/incompatible-library` on `useVirtualizer`. That is the documented opt-out; never an eslint-disable on the whole file.

- [ ] **Step 1: Implement the three components.**
- [ ] **Step 2: Run** `npm run typecheck` and `npm run lint`. Expected: clean.
- [ ] **Step 3: Commit** `feat(ui): VirtualGrid, VirtualSectionList and FadeImg`.

(They are exercised in Tasks 10, 12–14; their headless assertions live there.)

---

# Round 2 — The catalog

### Task 4: Product dates and the catalog order

**Files:**
- Modify: `lib/catalog/types.ts` (`Product.createdAt?: string; updatedAt?: string;` — ISO, read-only), `lib/catalog/db-mapping.ts` (`toProduct` sets both from the row; `toProductRow` never reads them)
- Create: `lib/catalog/order.ts`, `lib/catalog/order.check.ts`
- Modify: `package.json` (`check:catalog-order`)

**Interfaces:**
- Produces:
  - `type CatalogSort = "newest" | "updated" | "name" | "price-asc" | "price-desc"`;
  - `CATALOG_SORTS: readonly { id: CatalogSort; label: string }[]` (the labels in Global Constraints, in that order);
  - `CATALOG_SORT_IDS: readonly CatalogSort[]`;
  - `sortProducts(list: readonly Product[], sort: CatalogSort, priceOf: (p: Product) => number | undefined): Product[]` — a new array, the input untouched.

- [ ] **Step 1: Write `order.check.ts`.** Assertions:
  - `newest` orders by `createdAt` descending;
  - a product with NO `createdAt` (an optimistic row) comes first under `newest`;
  - equal `createdAt` falls back to the name in Hebrew collation (`localeCompare(…, "he")`): `"אגרטל"` before `"בר"`;
  - `updated` orders by `updatedAt` descending;
  - `name`: `["תוף","אגרטל","מפה"]` → `אגרטל, מפה, תוף`;
  - `price-asc` puts 10 before 20, and an unpriced row LAST;
  - `price-desc` puts 20 before 10, and the unpriced row still LAST;
  - `priceOf` is used, so a composite priced by its parts sorts by that;
  - the input array is not mutated.
- [ ] **Step 2: Run** `npx tsx lib/catalog/order.check.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `order.ts` and the two type/mapping changes.
- [ ] **Step 4: Run** `npm run checks catalog-order`, `npm run checks csv`, `npm run checks built-in`, `npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(catalog): product dates and the catalog order`.

### Task 5: `fetchProducts` in two trips

**Files:**
- Modify: `lib/catalog/actions.ts:83-142` (`fetchProducts`, `adoptTableDesigns`)

**Interfaces:**
- Produces: `fetchProducts(): Promise<Product[]>` — unchanged signature and result.
  - The trips: `currentActor()`, then ONE `Promise.all` of the settings row's `tableDesigns`, the products of the org, and the variants of the org (`where organizationId = …`, no `inArray`).
  - When `tableDesigns` is non-null: `adoptTableDesigns(organizationId, designs)` (now takes the row it was handed), then read products and variants once more.

- [ ] **Step 1: Snapshot today's output.** A scratchpad script with `actAsOrgForScript` runs `fetchProducts()` for אירית's studio and for סמי's supplier org (look the ids up by name). It writes `before-<org>.json`, sorted by id, each product's variants sorted by id.
- [ ] **Step 2: Implement the two-trip read.**
- [ ] **Step 3: Run the same script** to `after-<org>.json` and diff it, ignoring `createdAt`/`updatedAt`. Expected: identical. `npm run typecheck`.
- [ ] **Step 4: Commit** `perf(catalog): fetchProducts in two trips — the settings, products and variants together`.

### Task 6: `useCatalog` takes a pending read

**Files:**
- Modify: `lib/catalog/use-catalog.ts`

**Interfaces:**
- Produces: `useCatalog(initial?: Product[] | Promise<Product[]>): CatalogHandle`. Its three forms:

  | `initial` | Behaviour |
  |---|---|
  | an array | as today: primed in the initialiser |
  | `undefined` | as today: fetches itself |
  | a promise | `ready` false; on settle → `adopt(list)` and `ready` true; on reject → `error` "לא ניתן לטעון את הקטלוג" and `ready` true |

  A later, different promise while `ready` keeps the current list and adopts on settle, never setting `ready` false. `reload` is unchanged.

- [ ] **Step 1: Implement**, reusing the existing `live` flag pattern of the `undefined` path.
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Commit** `feat(catalog): useCatalog adopts a read the server started`.

### Task 7: Card skeletons, the sort control, remembered view and sort

**Files:**
- Modify:
  - `app/(app)/catalog/product-card.tsx` — export `PRODUCT_CARD_FRAME` (grid) and `PRODUCT_CARD_ROW_FRAME` (list), the classes the card uses today; add `ProductCardSkeleton({ layout })`.
  - `app/(app)/catalog/filters.tsx` — new props `sort: CatalogSort`, `onSortChange`, `pending?: boolean`.
- Modify: `components/skeleton.tsx` — rewrite the header comment to spec §3.1/§3.2. Keep `PageSkeleton` until Task 21.

**Interfaces:**
- Produces:
  - `ProductCardSkeleton({ layout }: { layout: "grid" | "list" })`:
    - grid = the frame, then a 4:3 inset box with `mb-2`, a title bar at `text-base leading-tight` height, a size line, a category row and the price footer (`-mx-2 mt-3 border-t px-4 pb-1 pt-2.5`) — the common shape, no tags (DECIDE 2);
    - list = the row frame, a 56px square, two lines, a price bar.
  - `Filters` gains a sort `Select w-40` (options `CATALOG_SORTS`) placed before the view toggle.
  - With `pending`, the `N מוצרים` text is a `Skeleton h-3.5 w-16` and export is disabled.

- [ ] **Step 1: Implement**; `ProductImage` and the cards are otherwise unchanged in this task.
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Commit** `feat(catalog): card skeletons and the sort control`.

### Task 8: Lazy, fading photos

**Files:**
- Modify:
  - `app/(app)/catalog/product-image.tsx` (the `<img>` → `FadeImg`, keeping `h-full w-full object-cover`; the box behind it is `bg-inset`);
  - `app/(app)/marketplace/shop-face.tsx:37` (`ShopAvatar` → `FadeImg`);
  - `app/(app)/menus/menus-screen.tsx:247` (`DishCard`'s `<img>` → `FadeImg`).

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Headless check:** open /catalog as סמי with the cache warm (load it twice). Every visible `<img>` in the first screen of cards reaches computed `opacity: 1` within 1 s of the second load. This is Review Focus 1.
- [ ] **Step 4: Commit** `feat(catalog): photos load lazily and fade in`.

### Task 9: The catalog renders virtually, in order

**Files:**
- Modify: `app/(app)/catalog/catalog-screen.tsx:229-266`

**Interfaces:**
- Consumes: `VirtualGrid`, `sortProducts`, `usePref`, `ProductCardSkeleton`, `Filters` (sort props).
- The view comes from `usePref("catalog.view", "grid", ["grid","list"])` and the sort from `usePref("catalog.sort", "newest", CATALOG_SORT_IDS)`.
- `priceOf` is the card's price rule: `compositeTotal(p.composition).total || undefined` for a composite, else `p.unitPrice`. Export it from `product-card.tsx` as `shownPrice(p)`, so card and sort share one rule.
- The `VirtualGrid` takes `resetKey` = `JSON.stringify({ ...filters, search, sort })`.
- The grid view uses `minCellPx 190`, `gapPx 16`; the list view uses `layout "list"`, `gapPx 8`. `NoResults` stays non-virtual.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Headless — scroll:** /catalog as סמי at 1440×900, scrolled to the bottom. `document.querySelectorAll('[data-product-card]').length < 60` (add `data-product-card` to both card layouts). Under the React profiler, one scroll step commits only rows entering or leaving.
- [ ] **Step 4: Headless — RTL** (Review Focus 3): the first card's `getBoundingClientRect().right` equals the grid's right edge ±1 px, and the 5 cards of row 1 match the pre-change x positions recorded from `master`.
- [ ] **Step 5: Headless — width change** (Review Focus 2):
  - resize 1440 → 1100 → 1440;
  - after each, no two cards' rects intersect, and the row count equals `ceil(n / gridColumns(width,190,16))`;
  - opening the product drawer and closing it leaves the same layout.
- [ ] **Step 6: Headless — arriving scrolled** (Review Focus 5):
  - from /production scrolled 2000 px, click to /catalog; cards are visible in the viewport's first 900 px;
  - in /catalog scrolled to the bottom, choose a category; the list's top is in view and holds cards.
- [ ] **Step 7: Headless — the menu:** open "…" on a card in the last fully visible row. The panel's rect is above (`elementFromPoint` at its centre is inside the panel) every card of the next row.
- [ ] **Step 8: Commit** `feat(catalog): a virtual grid and list, newest first, sorted and remembered`.

### Task 10: The catalog streams, and its pending view

**Files:**
- Create: `app/(app)/catalog/catalog-pending.tsx`
- Modify: `app/(app)/catalog/page.tsx`, `app/(app)/catalog/loading.tsx`, `app/(app)/catalog/catalog-screen.tsx` (the `!ready` branch, props, the error line)

**Interfaces:**
- Produces:
  - `CatalogSkeletonRegion({ layout }: { layout: "grid" | "list" })` — a `VirtualGrid` of 24 `ProductCardSkeleton`s with the screen's template;
  - `CatalogPending()` — `<div inert>` with the page gutter, then `Filters` (`pending`, empty `products`, no-op handlers, the stored view and sort through `usePref`), then `CatalogSkeletonRegion`;
  - `CatalogScreen({ products: Promise<Product[]>, marketFlowers: Promise<KnownFlower[]>, initialSourcing })`.
- `page.tsx` awaits only `requireOrgKind` and `searchParams`. It calls `fetchProducts()` and `fetchMarketFlowers().catch(() => [])` without awaiting.
- `CatalogScreen` while `!ready` renders the LIVE `Filters` (`pending`) over `CatalogSkeletonRegion`. It holds `marketFlowers` through `useResolved` (default `[]`).
- On `error`: the live bar, then the existing alert line with a `Button variant="outline" size="sm"` "נסו שוב" → `reload`.
- An empty catalog (`ready` and no visible rows) shows `EmptyState` as today (DECIDE 5).
- `loading.tsx` returns `<CatalogPending />`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Headless — the click:** with the RSC request delayed 3 s, click "קטלוג" from /dashboard. Within 200 ms the bar is visible: the sort select and + מוצר are in the DOM, inside an `[inert]` ancestor.
- [ ] **Step 4: Headless — skeleton fit, grid:**
  - after load, the first six `ProductCardSkeleton` rects (captured during the delay) and the first six real cards have equal `x`/`width` ±1 px and heights within 12%;
  - the bar's rect is identical ±2 px pending vs live;
  - the same check in list view.
- [ ] **Step 5: Headless — no double read:** the click issues exactly one RSC request for /catalog and no `fetchProducts` server-action POST.
- [ ] **Step 6: Headless — revalidation** (Review Focus 4): scroll 3000 px, open a product, change its price, save. No `ProductCardSkeleton` appears at any point (poll the DOM every 50 ms during the save), and `<main>.scrollTop` is unchanged ±1 px.
- [ ] **Step 7: Commit** `feat(catalog): the page streams its catalog; its loading view is its real bar over card skeletons`.

**Round 2 ends: show Ravid the catalog.**

---

# Round 3 — The other catalog-shaped lists

### Task 11: The supplier shop

**Files:**
- Create: `app/(app)/marketplace/[supplierId]/shop-pending.tsx`, `app/(app)/marketplace/[supplierId]/loading.tsx`
- Modify:
  - `app/(app)/marketplace/[supplierId]/page.tsx` (stream `fetchMarketplace(supplierId)`; the id format check stays before it; "no items" becomes an in-place note "לספק אין פריטים מפורסמים" instead of `notFound()`, since a streamed page has already sent its status);
  - `supplier-shop.tsx` (the `:211` grid → `VirtualGrid` `minCellPx 220`, `gapPx 16`; pending branch);
  - `market-card.tsx` (`MARKET_CARD_FRAME`, `MarketCardSkeleton`).

**Interfaces:**
- Produces:
  - `MarketCardSkeleton()` — frame `flex flex-col rounded-lg border border-border bg-surface p-2`, a 4:3 box, two lines, the foot (`-mx-2 mt-auto border-t px-3 pt-2.5`) with a button-height bar;
  - `ShopHeaderSkeleton()` — the header card with a `h-36` cover, `-mt-10 h-24 w-24` avatar circle and three lines;
  - `ShopPending()` — the back link, `ShopHeaderSkeleton`, a bar with the live sort `Select w-40` (inert) and the "הכל" chip, then the skeleton grid.
- The shop's existing `Sort` is unchanged.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Headless:** סמי's shop opened from /marketplace (as a studio):
  - skeleton fit as Task 10 step 4 (220px template);
  - fewer than 60 `MarketCard`s in the DOM at the bottom;
  - fewer than 30 image requests in the first 2 s.
- [ ] **Step 4: Commit** `feat(marketplace): the supplier shop streams and renders virtually`.

### Task 12: The studio's catalog rail

**Files:**
- Modify: `app/(app)/studio/catalog-rail.tsx:280-349` (the list) and `:574` (`ProductRow`: export `RAIL_ROW_FRAME`; add `RailRowSkeleton`)

**Interfaces:**
- Consumes: `VirtualSectionList`, `sortProducts`, `usePref("catalog.sort", …)`, `shownPrice` (Task 9).
- The tools section, "נוסף עכשיו", "מובנים", "בתיק האירוע" and the departments become the `sections` of one `VirtualSectionList`, each heading rendered by the existing `SectionLabel` with its icon. Inside each department the rows are sorted by the remembered sort (DECIDE 9).
- `RailRowSkeleton()`: the row frame, a 40×40 `rounded-sm` box, two lines.
- The `li` that lifts `z-30` for an open menu keeps doing so. Its row is placed with `top`, so the lift works.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Headless:**
  - /studio on the throwaway studio: the rail holds fewer than 40 product rows in the DOM;
  - dragging a row onto the plan still shows the plan-glyph drag image and places the item;
  - clicking a row arms it;
  - the composite editor (/catalog → פריט מורכב → בחירה וסידור על הקנבס) lists, arms and places the same way.
- [ ] **Step 4: Commit** `feat(studio): the catalog rail renders virtually, sorted as the catalog is`.

### Task 13: /halls' "מהקטלוג" tab

**Files:**
- Modify: `app/(app)/halls/halls-rail.tsx:153-221` (`CatalogTab`, `CatalogRow` frame + `CatalogRowSkeleton`, the tab label's count) and `halls-screen.tsx` (pass `catalogReady={catalog.ready}` to `HallsRail`)

**Interfaces:**
- `HallsRail` gains `catalogReady: boolean`.
- While false:
  - the "מהקטלוג" label's count is a `Skeleton h-3 w-5`;
  - the tab shows 8 `CatalogRowSkeleton`s (`flex items-center gap-2 rounded-md border p-1`, a 36px box, two lines);
  - the empty / no-match notes are not shown.
- When true, the groups render through `VirtualSectionList`.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 3: Headless:** /halls on the throwaway studio's own venue "מתחם חדש" — never "Amare". The tab shows skeleton rows before the catalog read answers, then rows; picking one arms it.
- [ ] **Step 4: Commit** `feat(halls): the catalog tab renders virtually with row skeletons`.

**Round 3 ends: show Ravid the shop, the rail and the halls tab.**

---

# Round 4 — The list screens

**The same pattern in every task here:**
- **page.tsx** awaits only its guard and params, and passes ONE promise (a `Promise.all` of today's reads, typed as a named data object).
- **The screen** splits in two:
  - an outer component holds the bar's UI state and `useResolved(data)`, and renders the live bar;
  - an inner `…Body` takes the resolved data and holds everything that needs it.
  - When `value` is undefined, the outer component renders the bar (`pending`) over the `…SkeletonRegion`.
- **`…-pending.tsx`** exports the `…SkeletonRegion` and the `…Pending` view. `loading.tsx` renders `…Pending`.
- **Error and retry** follow `useResolved.error` / `retry`.
- **What is real and what is skeleton** is the spec's §6 row for that screen — implement it exactly, including §3.3's rules for counts and data-dependent controls.
- **Verification** per screen:
  - the headless skeleton-fit check, as in Task 10 step 4: frame rects ±2 px; card heights within 12% for grids;
  - the no-double-read check, as in Task 10 step 5.

### Task 14: Production and bookings

**Files:**
- Create: `app/(app)/production/production-pending.tsx`, `app/(app)/bookings/bookings-pending.tsx`
- Modify:
  - `production/page.tsx`, `production/production-screen.tsx`, `production/runway-row.tsx` (`RUNWAY_ROW_FRAME`, `RunwayRowSkeleton`), `production/lane-filter.tsx` (`counts?:` optional → a `Skeleton h-3 w-4` per badge; no lane pressed while counts are absent);
  - `bookings/page.tsx`, `bookings/bookings-screen.tsx` (`BookingRowSkeleton`; `PageTabs` with no counts while pending);
  - both `loading.tsx`.
- The derived default lane is applied once, on the first resolution (spec §3.3). The `?venue=` banner waits for data.
- Pending month headings: one `Skeleton h-4 w-24` in the sticky heading's place, over 4 row skeletons.

- [ ] **Step 1: Implement production; verify; commit** `feat(production): real bar over row skeletons while loading`.
- [ ] **Step 2: Implement bookings; verify; commit** `feat(bookings): real bar over row skeletons while loading`.

### Task 15: Menus and gallery

**Files:**
- Create: `app/(app)/menus/menus-pending.tsx`, `app/(app)/gallery/gallery-pending.tsx`
- Modify: the two pages, screens and `loading.tsx`.
  - Menus: `DishCardSkeleton`; package card skeleton; course heading bars.
  - Gallery: `PresentationCardSkeleton` — the `rounded-xl` frame, `aspect-video` cover, `p-3` body with two lines; grid `minmax(240px,1fr)` gap 20.
- Gallery's new-presentation button waits for data (§3.3).

- [ ] **Step 1: Menus — implement; verify; commit.**
- [ ] **Step 2: Gallery — implement; verify; commit.**

### Task 16: Orders and the marketplace front page

**Files:**
- Create: `app/(app)/orders/loading.tsx`, `orders/orders-pending.tsx`, `app/(app)/marketplace/loading.tsx`, `marketplace/marketplace-pending.tsx`
- Modify: the two pages and screens.
  - Orders: `OrderRowSkeleton` in the `li rounded-md border px-4 py-3.5` frame.
  - Marketplace: `ShopCardSkeleton` — the `Link` frame, `aspect-[16/9]` cover, `-mt-8 h-16 w-16` avatar, lines; "כל הספקים" real, the other chips and "N ספקים" from data.
- The marketplace is a short list of shops: not virtual.

- [ ] **Step 1: Orders — implement; verify; commit.**
- [ ] **Step 2: Marketplace — implement; verify; commit.**

### Task 17: Billing and the billing document

**Files:**
- Create: `app/(app)/billing/loading.tsx`, `billing/billing-pending.tsx`, `app/(app)/billing/[id]/loading.tsx`, `billing/[id]/document-pending.tsx`
- Modify: the two pages; `billing-screen.tsx`; `[id]/document-view.tsx`.
- **Ledger:**
  - Pending draws the month nav, with the month computed in page.tsx from the search params before the read, and handed down as a plain prop.
  - The kind chips and the tile LABELS are real; the tile figures are `Skeleton h-6 w-20`.
  - The table header row is real, with 8 body rows of bars.
- **Document:**
  - Pending draws the back link "חשבונות", two lines in the control card, and an A4 page skeleton.
  - The A4 page skeleton: extract outputs' `SheetLoading` (`outputs-screen.tsx:858-874`) into `components/sheet-loading.tsx` and use it in both places.
- The crew redirect and the id validation stay before the stream.

- [ ] **Step 1: Ledger — implement; verify; commit.**
- [ ] **Step 2: Document — implement; verify; commit.**

### Task 18: Suppliers

**Files:**
- Create: `app/(app)/suppliers/suppliers-pending.tsx`
- Modify: `suppliers-screen.tsx:81-87` (the "טוען את הספקים…" branch goes), `procurement-tab.tsx:407-410`, `orders-tab.tsx:55`, `expenses-tab.tsx`, `supplier-card.tsx` (`SupplierCardSkeleton`), `loading.tsx`
- **The reads stay in the browser** (spec non-goal).
- The tab pills are always drawn. "הצג ארכיון (n)" and "ספק חדש" wait for `ready`.
- Each tab's text loader becomes its skeleton region, per spec §6:
  - **procurement:** the filter card real, the cost figure a bar, 3 `GroupCardSkeleton`s (`overflow-hidden rounded-lg border` frame, a header line, 3 line rows);
  - **suppliers:** `SupplierCardSkeleton` grid `minmax(260px,1fr)` gap 16;
  - **orders:** row bars;
  - **expenses:** the filter card with its selects `disabled`, 6 table rows.
- `SuppliersPending` draws the pills and the procurement region (the default tab).

- [ ] **Step 1: Implement; verify** (no double read: `loading.tsx` issues no server action); **commit** `feat(suppliers): real tabs over each tab's skeleton while loading`.

### Task 19: Settings and dashboard

**Files:**
- Create: `app/(app)/settings/settings-pending.tsx`, `app/(app)/dashboard/dashboard-pending.tsx`
- Modify:
  - `settings/page.tsx`, `settings-screen.tsx` (the nav is drawn from `SECTIONS` and the org kind — real; the panel shows a `Panel` frame with a header bar and 5 field rows while pending);
  - `dashboard/page.tsx`, `dashboard-screen.tsx`, `venue-dashboard.tsx`, `today-focus.tsx` / `week-ahead.tsx` (tile skeletons at their real frames and spans), `calendar-card.tsx` (a `pending` prop);
  - both `loading.tsx`.
- **Settings:** the active section is read from the hash after mount as today; pending shows the `business` panel's frame.
- **Dashboard:**
  - Pending is the 3 tiles: `mb-6 grid gap-5 lg:grid-cols-2 xl:grid-cols-3`. The events tile is a plain `bg-inset` block of its height — never the gradient.
  - The calendar card is real: frame, header (arrows, month label, שבוע/חודש), weekday row, every date number.
  - Its summary line is a `Skeleton h-3.5 w-48`. No event chips are drawn (DECIDE 13).
  - The Google layer toggle waits for data (§3.3).
- Both businesses (studio and venue) are covered by the same `DashboardPending`.

- [ ] **Step 1: Settings — implement; verify against master's six sections; commit.**
- [ ] **Step 2: Dashboard — implement; verify on a studio and on a venue org; commit.**

**Round 4 ends: show Ravid every list screen.**

---

# Round 5 — Canvas screens

### Task 20: Studio, outputs, scene and the header slot

**Files:**
- Create: `app/(app)/studio/studio-pending.tsx`, `app/(app)/outputs/outputs-pending.tsx`, `app/(app)/scene/scene-pending.tsx`, `app/(app)/scene/loading.tsx`
- Modify: `studio/loading.tsx`, `outputs/loading.tsx`, `components/event-surface.tsx:56`, `scene/scene-screen.tsx:267`
- **The pages keep awaiting `fetchProducts()`** (spec non-goal). The pending views are static parts and never mount the screen.
- `components/canvas-pending.tsx` exports `CanvasPendingCard({ rail, endPanel, children })`:
  - the EventSurface frame `h-full overflow-hidden rounded-md bg-surface shadow-floating`, edge to edge;
  - the end panel column at 296px, or 48px when `useStoredOpen(screen)` says put away, with `PanelSkeleton` (`components/doc-shell.tsx:171`).
- **Studio:** a 272px rail (`border-e`), with the head (the title "קטלוג", a `SearchInput` disabled) and 12 `RailRowSkeleton`s; a quiet canvas plane; the strip as one `Skeleton h-9 w-72 rounded-pill` at the strip's place.
- **Outputs:** `DocRail` names real, status lines as bars, `SheetLoading`, and the panel. The width comes from `useStoredOpen("outputs-docs")`.
- **Scene:** an inset viewer plane (replacing "טוען את הסקיצה…"), `FloatStrip` real, the panel.
- **Header slot:** `event-surface.tsx` shows a `Skeleton h-6 w-48` in the h1's place while `!ready && !failed`. "אין אירוע פעיל" shows only when ready with no event.

- [ ] **Step 1: Implement; run** `npm run typecheck`, `npm run lint`.
- [ ] **Step 2: Headless:** each of the three opened with the RSC request delayed:
  - the pending card's columns match the loaded card's (rail, canvas, end panel rects ±2 px) with the end panel both open and put away;
  - the h1 never reads "אין אירוע פעיל" for an event that exists.
- [ ] **Step 3: Commit** `feat(event surfaces): pending cards in their real columns; the header waits for the event`.

### Task 21: Halls, and `PageSkeleton` retired

**Files:**
- Create: `app/(app)/halls/halls-pending.tsx`
- Modify: `halls/loading.tsx`, `halls-screen.tsx` (while `!ready`, render the pending card inside the real `p-4` card instead of nothing), `components/skeleton.tsx` (delete `PageSkeleton`, `SkeletonShape`, `PageSkeletonProps`)
- **Halls pending:** the `p-4` card; a 232px rail of skeleton tiles (DECIDE 14); the canvas plane; the end panel through `CanvasPendingCard`'s column.
- `grep -r "PageSkeleton" app components` must return nothing before the deletion.

- [ ] **Step 1: Implement; verify** headless as Task 20 step 2 on "מתחם חדש"; `npm run typecheck`, `npm run lint`, `npm run checks`.
- [ ] **Step 2: Commit** `feat(halls): a pending card in its real columns; PageSkeleton retired`.

**Round 5 ends: show Ravid the canvas screens; then the whole-branch review.**
