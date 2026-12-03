# /halls 3D and product 3D — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "תלת־ממד" card on /halls that shows the venue as it is being drawn and follows the selection (Part C), and a "3D" chip on catalog, drawer and marketplace items that opens one product-in-3D dialog (Part D).

**Architecture:** Part C moves the studio's 3D card (`app/(app)/studio/scene-preview.tsx`) to `components/scene-preview.tsx` unchanged in behaviour, generalised by props (settings, empty text, a "following" label, a per-screen storage key), and feeds it from /halls with an empty document plus `eventPlan({ venueId, zoneIds: [] }, …)` over the LIVE structure and zones; `lib/scene/focus.ts` learns to frame a zone and a wall. Part D adds a cheap predicate (`hasItemScene`, in a module that imports no builder), a `ProductViewer3D` dialog built on the catalog pane's hooks (`useSettledScene`, `useSceneBackdrop`, `useFollowedFocus`) over `itemScene(clientProduct(product), shade)`, mounted once per screen and hidden between opens, and a shared `View3DChip`.

**Tech Stack:** Next.js (read `node_modules/next/dist/docs/` before touching routing/dynamic imports), React 19, TypeScript, Tailwind `@theme` tokens, three / @react-three/fiber only under `components/scene/`, self-checks as `*.check.ts` run by `tsx` through a `check:*` script.

**Spec:** `docs/superpowers/specs/2026-12-02-canvas-polish-and-3d-export-design.md` — §5 (Part C), §6 (Part D), DECIDE 2, 3, 4, 10, calls 16 and 18, Spike 11.0b. Approved design drafts: the canvas artifact https://claude.ai/artifact/XzM1hTdg7SYHH1Q6Dgcwtb (boards "Halls3D", "ProductCards", "ProductViewer").

**Branch / worktree:** `feat/2026-12-03-halls-products-3d` in `.claude/worktrees/halls-products-3d` (its own `node_modules`; never `npm install` through a junction), stacked on `feat/2026-12-03-3d-export` (PR #17). Run commands from that folder.

## Global Constraints

- No price, cost, supplier, stock or margin reaches a 3D viewer: the product dialog builds from `clientProduct(product)` (lib/client-portal/safe-product.ts) whatever it is handed. `npm run check:costs` and `npm run check:marketplace` stay green.
- three / @react-three are imported only under `components/scene/` (`check:scene-boundary`).
- No first-load cost on /catalog, /marketplace or /halls: the builder (`lib/scene/build.ts` and what it imports) and the viewer load only when a dialog or card first opens. Anything a CARD imports must not reach `lib/scene/build.ts`.
- The studio card's three rules hold for every 3D surface here: the build waits 500 ms after the last change and never runs while a pointer button is held; closing HIDES (never unmounts) a mounted viewer; the viewer sits behind a `memo`.
- DECIDE 2: /halls' 3D never shows the venue's default tables (`eventPlan` already drops `kind: "table"` features — keep it that way).
- DECIDE 3: product 3D is a dialog opened from an ALWAYS-VISIBLE chip; never a hover reveal, never an inline viewer per card.
- Call 16: the chip is decided by `hasItemScene(product, where)` — a category/appearance check, never a build. In the marketplace a row that depends on other rows (a vessel, an aisle piece, a composite) shows no chip.
- The chip's look (design board "ProductCards"): `absolute bottom-2 end-2`, `h-[26px] px-[9px] rounded-pill bg-surface border border-border text-ink-soft text-xs font-bold shadow-floating`, a 14px `Box` (lucide, the package cube) + "3D"; hover `text-accent border-accent-line`; `aria-label="תלת־ממד של <name>"`, `title="הפריט בתלת־ממד"`.
- The dialog's look (board "ProductViewer"): `MODAL_CLASS` + `ModalHeader` (tile = the `Box` icon, title = name, facts = `<category label> · <formatDimensions>`), width 800px, a toolbar row (shade chips at start when the row has 2+ live shades; `BackdropSwitch` חדר | סטודיו כהה at end), the viewer 440px tall, `rounded-md`, a hint pill "גרירה מסובבת · גלגלת מקרבת" at the viewer's top-start, `ModalFooter` with the caller's primary first then "סגירה".
- The /halls card header (board "Halls3D"): "תלת־ממד" then, when something is selected, a muted "עוקב אחרי: <name>".
- Hebrew, RTL: logical properties only (`ms-/me-/start/end`), never `left/right`. Heights in ס״מ.
- New self-checks are sibling `*.check.ts` files with their own `check:*` script in package.json (`check:check-files` enforces it); never an inline check block.
- Every commit message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Twenty products opened one after another** in the catalog: still ONE WebGL context from the dialog (it is mounted on the first open and hidden after, its subject swapped). Pinned in Task 5 (the dialog is a latch-mounted child of the screen) and checked headless in Task 7.
2. **A venue with no walls yet, only features** (a garden of trees and a pool): the /halls card builds and shows them, not "אין עדיין מה להציג". Pinned in Task 2's `isEmptyRoom` test.
3. **A row with no size, or a new unsaved draft** in the drawer: no chip and no button (nothing to stand in a room). Pinned in Task 4.
4. **A marketplace row whose arrangement names a vessel** (`categoryFields.vessel`), an aisle, a composite: no chip in the shop. Pinned in Task 4.
5. **Switching venue with the card open**: the card rebuilds for the new venue and its focus resets — and the venue's default tables are not in it. Pinned in Task 3's check (tables absent) and the wiring's memo keys (venueId in the plan).

---

### Task 1: focus frames a zone and a wall

**Files:**
- Modify: `lib/scene/focus.ts`
- Test: `lib/scene/focus.check.ts` (existing, `npm run check:scene-focus`)

**Interfaces:**
- Produces: `FocusRef.kind` widened to `"table" | "placement" | "feature" | "zone" | "wall"`. `FocusInput` gains `allZones?: ResolvedZone[]` (every zone on the property; absent = `zones`). `focusViewpoint` looks a zone up in `allZones ?? zones` by `rz.zone.id` (on /halls the event's `zones` is empty — the plan has no event), and a wall in `input.structure.walls` by id (its two nodes from `structure.nodes`).

- [ ] **Step 1: Write the failing tests** in focus.check.ts (reuse its `room`, `zones`, `bounds`):
  - a zone ref `{ kind: "zone", id: "z" }` with `zones: []` and `allZones: zones` → a viewpoint whose `look` x/y is the zone's boundary centroid (5000, 5000) within 1 mm, `id === FOCUS_ID + "z"`, and whose eye is at least the zone's reach (max distance from the centroid to a boundary point, here ≈7071) away on the plan;
  - a wall ref on a structure with nodes `n1 (0,0)`, `n2 (10000,0)` and wall `w1 {a:"n1", b:"n2"}` → `look` at (5000, 0, z) with `z === WALL_LOOK_MM`;
  - an unknown zone or wall id → `null`.
- [ ] **Step 2: Run** `npm run check:scene-focus` — expect FAIL (kind not handled).
- [ ] **Step 3: Implement** in focus.ts: `export const WALL_LOOK_MM = 1500;` a `zoneSubject(zones, id): Subject | null` (centre = `polygonCentroid(boundary)`, reach = max point distance from it, `zMm = TABLE_TOP_MM`) and a `wallSubject(structure, id): Subject | null` (centre = the two nodes' midpoint, reach = half their distance, `zMm = WALL_LOOK_MM`), dispatched in `focusViewpoint`'s loop beside `featureSubject`. Ids push as features do.
- [ ] **Step 4: Run** `npm run check:scene-focus` — expect PASS; `npm run typecheck` clean.
- [ ] **Step 5: Commit** `feat(scene): the focus frames a zone and a wall`.

### Task 2: the 3D card moves to `components/`

**Files:**
- Create: `components/scene-preview.tsx` (the body of today's `app/(app)/studio/scene-preview.tsx`, generalised)
- Modify: `app/(app)/studio/scene-preview.tsx` → a thin wrapper keeping its exported name and props
- Modify: `app/(app)/studio/studio-screen.tsx` (the strip's inline 3D button → `SceneToggleButton`; storage calls take `"studio"`)
- Modify: `lib/studio/storage.ts`
- Create: `lib/studio/scene-room.ts` (pure), Test: `lib/studio/scene-room.check.ts` + script `check:scene-room`
- Test: `lib/studio/scene-card.check.ts` (existing) for the key

**Interfaces:**
- Produces (`components/scene-preview.tsx`):
  - `export function ScenePreview(props: ScenePreviewCardProps)` where `ScenePreviewCardProps` = today's `ScenePreviewProps` minus `eventId`, minus `selection: SelectionRef[]`, plus: `selection: readonly FocusRef[]`; `settings: SceneSettings` (mood for the viewer; `tableware` for the build); `emptyText: string`; `following?: string | null` (the header's "עוקב אחרי: …", omitted when null/absent).
  - `export function SceneToggleButton({ open, onToggle, title }: { open: boolean; onToggle: () => void; title: string })` — today's strip button exactly (Box icon + "תלת־ממד", `aria-pressed`, the segment look).
  - `export const SETTLE_MS = 500; export const FOLLOW_MM = 300;` (moved; the studio wrapper re-exports them).
- The card's `focusViewpoint` call passes `allZones: settled.plan.all` beside `zones: settled.plan.zones` (the studio's framing is unchanged; /halls can find its zones).
- Produces (`lib/studio/scene-room.ts`): `export function isEmptyRoom(doc: DesignDocumentContent, structure: VenueStructure): boolean` — true only when the document has no tables and no placements AND the structure has no walls and no features. The card uses it instead of today's inline `empty` (which ignored features).
- Produces (`lib/studio/storage.ts`): `export type SceneCardScreen = "studio" | "halls"`; `scenePreviewKey(screen)` = `storageKey("studio.scene-preview")` for `"studio"` (the stored preference survives) and `storageKey("halls.scene-preview")` for `"halls"`; `loadScenePreview(screen: SceneCardScreen = "studio")`, `saveScenePreview(prefs, screen: SceneCardScreen = "studio")`.
- Consumes: `FocusRef` from Task 1. `components/` may import `lib/` and `components/scene/lazy`, never `app/`.

- [ ] **Step 1: Write the failing tests.** `scene-room.check.ts`: empty doc + empty structure → true; a structure with one feature and no walls → false; one wall → false; a doc with one placement → false. In `scene-card.check.ts`: `scenePreviewKey("studio") !== scenePreviewKey("halls")` and `scenePreviewKey("studio") === storageKey("studio.scene-preview")`.
- [ ] **Step 2: Run** `npm run check:scene-room` (add the script) and `npm run check:scene-card` — expect FAIL.
- [ ] **Step 3: Implement.** `scene-room.ts` and the storage changes; move the card body into `components/scene-preview.tsx` with the new props (the header: "תלת־ממד", then `following` as `text-xs text-muted truncate` "עוקב אחרי: {following}"); the studio wrapper calls `useSceneSettings(eventId)` (still `app/(app)/scene/use-scene-settings`) and passes `settings`, `emptyText="אין עדיין מה להציג — הניחו שולחן או פריט על התוכנית"`, and the selection as is (SelectionRef is a FocusRef by shape). studio-screen's strip button becomes `<SceneToggleButton open={scenePane.open} onToggle={toggleScene} title={…the two titles it has today…} />`.
- [ ] **Step 4: Run** `npm run check:scene-room`, `npm run check:scene-card`, `npm run check:scene-boundary`, `npm run typecheck`, `npm run lint` — expect PASS / clean.
- [ ] **Step 5: Commit** `refactor(studio): the 3D card is a shared component`.

### Task 3: /halls gets the card

**Files:**
- Create: `lib/venues/venue-scene.ts` (pure), Test: `lib/venues/venue-scene.check.ts` + script `check:venue-scene`
- Modify: `app/(app)/halls/halls-screen.tsx`

**Interfaces:**
- Consumes: Tasks 1–2.
- Produces (`lib/venues/venue-scene.ts`):
  - `export function venueScenePlan(venueId: string, structure: VenueStructure, zones: Zone[]): EventPlan` — `eventPlan({ venueId, zoneIds: [] }, { structure, zones, mmPerUnit: 1, access: "granted" })` (spike 11.0b's recipe).
  - `export function venueFocusRefs(selection: readonly PlanSelection[], structure: Pick<VenueStructure, "entrances">): FocusRef[]` — feature → feature, zone → zone, wall → wall; a door → its wall (the entrance's `wallId`); a node → nothing; duplicates dropped.
  - `export function followingName(selection: readonly PlanSelection[], structure: VenueStructure, zones: readonly ResolvedZone[]): string | null` — null for none; for one thing its name (a feature's `name`, else its kind's word as the /halls bar words it; a zone's `zone.name`; "קיר"; "פתח"); for several, `"N פריטים"`.
  - `export const VENUE_EMPTY_DOC: DesignDocumentContent` (one `emptyDocument()` for every render) and `export const NO_PRODUCTS: readonly Product[] = []`.

- [ ] **Step 1: Write the failing tests** in `venue-scene.check.ts` with a 10×10 m four-wall room, one zone, one bar feature and one `kind: "table"` feature: `buildScene({ doc: VENUE_EMPTY_DOC, plan, structure: plan.structure, settings: DEFAULT_SETTINGS, author: true, railingAboveMm: null })` has more nodes than the same build over `emptyStructure()`; `plan.structure.features` holds the bar and NOT the table (DECIDE 2); `venueFocusRefs` maps `[door d1 on wall w1, node n1, zone z]` → `[{wall w1}, {zone z}]`; `followingName` of one zone is its name, of two features "2 פריטים", of none null.
- [ ] **Step 2: Run** `npm run check:venue-scene` — expect FAIL.
- [ ] **Step 3: Implement `venue-scene.ts`.**
- [ ] **Step 4: Wire `halls-screen.tsx`**, the studio's way (studio-screen.tsx around `scenePrefs`/`sceneMounted`/`toggleScene` and its `<ScenePreview>` mount):
  - prefs through `loadScenePreview("halls")` / `saveScenePreview(p, "halls")`, the same one-way `sceneMounted` latch;
  - `PlanCanvas toolbarExtras={<><div className="mx-0.5 h-5 w-px bg-border" /><SceneToggleButton … title "התלת־ממד של המתחם — עוקב אחרי מה שנבחר" / "סגירת התלת־ממד" /></>}` — for viewers too (read-only may look);
  - a `ref` on the canvas column (the `relative min-h-0 min-w-0 flex-1` div) as `column`;
  - `SceneToggleButton` imported from `@/components/scene-toggle-button` (no builder in it); the card itself loaded through `next/dynamic(() => import("@/components/scene-preview").then((m) => m.ScenePreview), { ssr: false })` so /halls' first load never reaches `lib/scene/build.ts`;
  - `<ScenePreview>` as a child of the `HALLS_CARD` section (it is `relative`), after the end panel, with `doc={VENUE_EMPTY_DOC}`, `plan` = `useMemo(() => venueScenePlan(venueId, structure, zones), [venueId, structure, zones])` over the LIVE history state, `products={NO_PRODUCTS}`, `selection` = memo of `venueFocusRefs(selection, structure)`, `settings={DEFAULT_SETTINGS}`, `author`, `railingAboveMm={null}`, `emptyText="אין עדיין מה להציג — שרטטו קירות או הוסיפו אלמנט"`, `following` = memo of `followingName(...)`.
- [ ] **Step 5: Run** `npm run check:venue-scene`, `npm run typecheck`, `npm run lint` — PASS / clean.
- [ ] **Step 6: Commit** `feat(halls): the venue in 3D, following the selection`.

### Task 4: which products have a 3D

**Files:**
- Create: `lib/scene/has-item-scene.ts` (imports only `lib/catalog/*` types and category tables — NEVER `lib/scene/build.ts`, `item-scene.ts` or anything that reaches them)
- Test: `lib/scene/has-item-scene.check.ts` + script `check:has-item-scene`

**Interfaces:**
- Produces: `export type ItemSceneWhere = "catalog" | "market"`; `export function hasItemScene(product: Product, where: ItemSceneWhere = "catalog"): boolean`; `export function dependsOnRows(product: Product): boolean` (true for a `composition`, a `categoryFields.vessel`, category `aisles`).
- Rule for `hasItemScene` (the check, not this list, is the authority — adjust the rule until the check passes): false when `product.composition`; when the category's `anchor === "wall"` (rails: curtains, rods, sails, ceiling drapes, LED strips); for `tablecloths`; when the row has no size (no `diameterMm` and not both `widthMm` and `depthMm`); and, for `"market"`, when `dependsOnRows`. True otherwise.

- [ ] **Step 1: Write the failing check.** For every `CATEGORIES` entry, a synthetic product (id `chk-<category>`, `dimensions { widthMm: 600, depthMm: 600, heightMm: category.defaultHeightMm ?? 750 }`, the category's `defaultLayer`, no variants) — assert `hasItemScene(p)` equals "draws something": `itemScene(p).scene.nodes.length > emptyRoom.nodes.length`, where `emptyRoom` is `buildScene` of `emptyDocument()` on `itemPlan(p)`. Plus: a sized row with no dimensions → false; a vases-holder arrangement with `categoryFields.vessel` → catalog true, market false; a composite → false both.
- [ ] **Step 2: Run** `npm run check:has-item-scene` — FAIL.
- [ ] **Step 3: Implement `has-item-scene.ts`.**
- [ ] **Step 4: Run** the check — PASS; `npm run check:check-files`, `npm run typecheck` clean.
- [ ] **Step 5: Commit** `feat(scene): say which products have a 3D, without building one`.

### Task 5: the product 3D dialog and its chip

**Files:**
- Create: `app/(app)/catalog/product-viewer.tsx` (the dialog), `app/(app)/catalog/product-viewer-lazy.tsx` (`next/dynamic`, `ssr: false`), `app/(app)/catalog/view-3d-chip.tsx`, `app/(app)/catalog/use-product-viewer.tsx`, `app/(app)/catalog/product-viewer-key.ts` (pure, no React)
- Test: `app/(app)/catalog/product-viewer-key.check.ts` + script `check:product-viewer` for the pure key helper below

**Interfaces:**
- Consumes: Task 4; from `./scene-pane`: `useSettledScene`, `useSceneBackdrop`, `useFollowedFocus`, `BackdropSwitch`, `PaneViewer`, `NO_ZONES`, `SceneSubject`; `itemScene`, `itemSceneKey`, `isGlassy` from `lib/scene/item-scene`; `clientProduct`; `ModalHeader`, `ModalFooter`, `MODAL_CLASS` from `components/modal-frame`. Model the `<dialog>` lifecycle on `app/(app)/scene/export-dialog.tsx` (showModal on open, `close` → `onClose`, a child dialog's close ignored with `e.target === e.currentTarget`).
- Produces:
  - `export interface ViewerAction { label: string; onClick: () => void; disabled?: boolean }`
  - `export function ProductViewer3D({ product, open, onClose, action }: { product: Product | null; open: boolean; onClose: () => void; action?: ViewerAction })` — builds `itemScene(clientProduct(product), shade)` through a `SceneSubject` whose key is `productViewerKey(product, shade)`; shade state resets to the row's first live shade when the product's id changes; the viewer gets `hidden={!open}`.
  - (in `product-viewer-key.ts`) `export function productViewerKey(p: Product, shade: string | undefined): string` = `itemSceneKey(clientProduct(p)) + "|" + p.id + "|" + (shade ?? "")` — the check asserts two rows that differ only by `unitPrice`/`costPrice`/`supplierId` give the same key, and different shades different keys.
  - `export function useProductViewer(): { open3d: (p: Product, action?: ViewerAction) => void; viewer: ReactNode }` — owns `{ product, action, open }` and a one-way `mounted` latch; `viewer` is `null` until the first `open3d`, then always the lazy `<ProductViewer3D>` (hidden when closed — ONE GL context per screen).
  - `export function View3DChip({ product, onOpen, className }: { product: Product; onOpen: () => void; className?: string })` — the chip of the Global Constraints; `pointer-events-auto`, `z-10`, `onClick` stops propagation.

- [ ] **Step 1: Write the failing check** for `productViewerKey` (price/cost/supplier ignored; shade matters).
- [ ] **Step 2: Run** `npm run check:product-viewer` — FAIL.
- [ ] **Step 3: Implement** the four files. The shade chips (board: 30px pills, an 18px swatch dot, the chosen one `accent-wash` / `accent-line` / `accent-deep` bold) show only with 2+ live shades. The footer: `action` as the primary `Button size="sm"` first, then "סגירה" ghost.
- [ ] **Step 4: Run** `npm run check:product-viewer`, `npm run check:costs`, `npm run check:scene-boundary`, `npm run typecheck`, `npm run lint` — PASS / clean.
- [ ] **Step 5: Commit** `feat(catalog): a product in 3D, in a dialog`.

### Task 6: the chips on every surface

**Files:**
- Modify: `app/(app)/catalog/product-card.tsx` (+ `onView3D?: (p: Product) => void` prop), `app/(app)/catalog/catalog-screen.tsx`, `app/(app)/catalog/product-drawer.tsx`, `app/(app)/marketplace/market-card.tsx` (+ `onView3D?: (item: MarketItem) => void`), `app/(app)/marketplace/[supplierId]/supplier-shop.tsx`

**Interfaces:**
- Consumes: Tasks 4–5.

- [ ] **Step 1: Catalog card.** Grid: the chip inside the image box, `absolute bottom-2 end-2` (the top corners are the גוונים and ציבורי badges). List: the chip before the "…". Shown when `onView3D && hasItemScene(product)`. Stable callback from the screen (the card is `memo`).
- [ ] **Step 2: Catalog screen** (studio and supplier alike): `const { open3d, viewer } = useProductViewer()`; cards get `onView3D={(p) => open3d(p, { label: "עריכת הפריט", onClick: () => setEditing(p) })}` through a `useCallback`; render `{viewer}` once.
- [ ] **Step 3: Drawer.** A "תלת־ממד" pill at the preview's `bottom-2.5 start-2.5` (the "עריכת המראה" pill holds the end), the same pill look, shown when `hasItemScene(draft)`; it opens the drawer's own `useProductViewer()` with no action (the drawer is already the edit). The viewer renders INSIDE the drawer (a child dialog; `Drawer` ignores a child's close).
- [ ] **Step 4: Marketplace card + shop.** `hasItemScene(item.product, "market")`; the shop's `useProductViewer()`, action "הוספה לקטלוג" → its existing `add(item)` (disabled while busy), none when `inCatalog` or a supplier-only category. `shop-face` stays 2D.
- [ ] **Step 5: Run** `npm run checks`, `npm run typecheck`, `npm run lint` — all green.
- [ ] **Step 6: Commit** `feat(catalog): the 3D chip on catalog, drawer and marketplace items`.

### Task 7: docs, and seeing it

**Files:**
- Modify: `CLAUDE.md` (one bullet for both parts, in the 3D section's voice: where the card and the dialog live, the one-context rule, `hasItemScene` without a build, the marketplace's no-dependents rule, DECIDE 2).

- [ ] **Step 1:** Write the bullet. Commit `docs(claude): 3D on /halls and on products`.
- [ ] **Step 2 (controller, headless — memory `headless-browser-check`):** a throwaway studio; at 1440×900: /halls on its own venue — the toggle, the card, a feature selected (the camera flies, "עוקב אחרי: …"), a zone, a wall; switch venue with the card open; /catalog — a chip opens the dialog, shades switch, the backdrop switches, open twenty products in a row and count WebGL contexts (one from the dialog); the drawer's button; a supplier's shop — chips, none on a vessel-holding arrangement; no console errors. Delete the throwaway studio (`--dry-run`, then `--yes`).
