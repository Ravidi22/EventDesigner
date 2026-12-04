# Page frame and underline tabs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One page-frame rule (list pages padded, canvas pages flush), a /halls that loads without a jump, and a shared `UnderlineTabs` that /halls' rail wears instead of the `Segmented` toggle.

**Architecture:** Two constants in `components/page-gutter.ts` are the only source of a page's outer frame; a screen and its skeleton import the same one, and a registry self-check holds that. `UnderlineTabs` is a presentational component over a pure key-navigation helper (self-checked under Node); the /halls rail's real and pending views render the same component, the pending count as an inline `SkeletonText`.

**Tech Stack:** Next.js (app router, see AGENTS.md — read `node_modules/next/dist/docs/` before touching routing), React, Tailwind with the project's `@theme` tokens (`app/globals.css`), self-checks run by `tsx` (`npm run check:<name>`).

**Spec:** `docs/superpowers/specs/2026-12-02-canvas-polish-and-3d-export-design.md` — §3 (Part A) and §4 (Part B). Parts C–E get their own plans after spike 11.0 and the design artifacts (§8, §11 of the spec).

## Global Constraints

- RTL-first: logical properties only (`ms-*`/`me-*`, `start`/`end`, `inset-x-*`); in a tab row → is the PREVIOUS tab, ← the NEXT (CLAUDE.md "Arrow-key handlers must account for RTL").
- Tokens only, never raw hex: `text-accent` (#6D55BD), `bg-accent`, `text-muted`, `text-accent-hover`, `border-border-soft`, `bg-inset`.
- Focus ring is the project's: `focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent`.
- A self-check is a sibling `*.check.ts` run by its own `check:*` script; never imported by app code (`check:check-files` enforces it).
- No migration in this plan.
- Master takes changes only through a PR with green CI (typecheck, lint, checks, build, isolation).

## Review Focus

1. **Keyboard in RTL** — ArrowRight on the second tab must land on the first (not wrap the wrong way); pinned in Task 2's check.
2. **The catalog tab before the catalog answers** — the pending count must not change the row's height; pinned by Task 4's headless measurement (tab row height pending = loaded, 0 px tolerance).
3. **A catalog with nothing offered** — `מהקטלוג` with no number (never "· 0"); pinned in Task 3 step 3 (`count` passed only when > 0) and seen in Task 4.
4. **A read-only viewer at /halls** — the rail is not rendered for a viewer (`!readOnly`), so nothing about the tabs may assume the rail exists; the card must still be flush. Seen in Task 4 (the throwaway studio's own venue is editable; check the class on the wrapper, which does not depend on access).
5. **The halls card versus the studio card** — after Task 1 both cards' left/right/bottom edges sit at the same viewport offsets (12 px, the shell's `p-3`); pinned by Task 4's headless measurement.

---

### Task 1: The page frame is two constants, held by a registry check

**Files:**
- Modify: `components/page-gutter.ts` (add `CANVAS_PAGE`; rewrite the header comment's last paragraph)
- Create: `components/page-gutter.check.ts`
- Modify: `package.json` (script `"check:page-gutter": "tsx components/page-gutter.check.ts"`, beside the other `check:*` lines)
- Modify: `app/(app)/halls/halls-screen.tsx:1978` (`<div className="flex h-full flex-col p-4">`)
- Modify: `app/(app)/halls/halls-pending.tsx:27` (same literal)
- Modify: `app/(app)/billing/[id]/document-view.tsx:157` (`"flex w-full flex-col items-center gap-5 px-8 pb-10 pt-6"`)
- Modify: `app/(app)/billing/[id]/document-pending.tsx:12` (same literal, plus `aria-busy`)
- Modify: `app/(app)/bookings/[id]/sketch/page.tsx:20` (`"flex h-full min-h-0 flex-col gap-3 px-3 pb-3"`)
- Modify: `app/(app)/bookings/[id]/sketch/loading.tsx:7` (same literal, plus `aria-busy`)

**Interfaces:**
- Produces: `export const CANVAS_PAGE = "flex h-full min-h-0 flex-col";` in `components/page-gutter.ts` — the outer wrapper of a canvas page: flush in `<main>`, because the shell's root `p-3 gap-3` already holds every card 12 px from the viewport, aligned with the sidebar and header (how /studio, /outputs, /scene already sit). `PAGE_GUTTER` is unchanged (`"px-8 pt-6 pb-8"`).

- [ ] **Step 1: Write the failing check** — `components/page-gutter.check.ts` reads files with `node:fs` (paths from the repo root) and asserts, for each registry entry `{ files: [screen, pending], constant: "PAGE_GUTTER" | "CANVAS_PAGE" }`:
  - both files contain `import { … <constant> … } from "@/components/page-gutter"` (regex on the import line);
  - neither file contains any of the retired literals: `"flex h-full flex-col p-4"`, `"px-8 pb-10 pt-6"`, `"gap-3 px-3 pb-3"`.

  Registry:
  ```ts
  const PAIRS = [
    { files: ["app/(app)/halls/halls-screen.tsx", "app/(app)/halls/halls-pending.tsx"], constant: "CANVAS_PAGE" },
    { files: ["app/(app)/billing/[id]/document-view.tsx", "app/(app)/billing/[id]/document-pending.tsx"], constant: "PAGE_GUTTER" },
    { files: ["app/(app)/bookings/[id]/sketch/page.tsx", "app/(app)/bookings/[id]/sketch/loading.tsx"], constant: "CANVAS_PAGE" },
  ] as const;
  ```
  Print `  ok   <file> wears <constant>` per file, `FAIL: …` and exit 1 otherwise (the `check-files.check.ts` style). Add the `check:page-gutter` script to `package.json`.

- [ ] **Step 2: Run it to see it fail**

  Run: `npm run check:page-gutter`
  Expected: `FAIL: app/(app)/halls/halls-screen.tsx does not import CANVAS_PAGE` (exit 1).

- [ ] **Step 3: Add `CANVAS_PAGE` to `components/page-gutter.ts`** with the value above. Replace the comment paragraph "Full-bleed screens (studio, halls, outputs) do NOT use this…" with: canvas screens wear `CANVAS_PAGE` — no padding of their own, because the shell's `p-3 gap-3` already places the card where the sidebar's edge is; /halls used `p-4` on top of it and its card stood 16 px inside the studio's.

- [ ] **Step 4: Move the six wrappers onto the constants**
  - halls screen + pending: `className={CANVAS_PAGE}`.
  - billing view + pending: `` className={`flex w-full flex-col items-center gap-5 ${PAGE_GUTTER}`} `` (keep `aria-busy="true"` on the pending one). The only visible change is `pb-10` → `pb-8`.
  - sketch page + loading: `` className={`${CANVAS_PAGE} gap-3`} `` (keep `aria-busy="true"` on loading). Spec DECIDE 1: flush, as a canvas.

- [ ] **Step 5: Run the check and the type check**

  Run: `npm run check:page-gutter && npm run typecheck && npm run check:check-files`
  Expected: six `ok` lines, then tsc and check-files clean.

- [ ] **Step 6: Commit**

  ```bash
  git add components/page-gutter.ts components/page-gutter.check.ts package.json "app/(app)/halls/halls-screen.tsx" "app/(app)/halls/halls-pending.tsx" "app/(app)/billing/[id]/document-view.tsx" "app/(app)/billing/[id]/document-pending.tsx" "app/(app)/bookings/[id]/sketch/page.tsx" "app/(app)/bookings/[id]/sketch/loading.tsx"
  git commit -m "feat(layout): one page frame — canvas pages flush, the halls card where the studio's is"
  ```

---

### Task 2: Tab-row keys, pure and RTL-correct

**Files:**
- Create: `components/tab-keys.ts`
- Create: `components/tab-keys.check.ts`
- Modify: `package.json` (`"check:tab-keys": "tsx components/tab-keys.check.ts"`)

**Interfaces:**
- Produces: `export function tabKeyTarget(key: string, index: number, count: number): number | null` — the index the key moves to in a tab row laid out right-to-left, wrapping at both ends; `null` for any other key or `count < 2`.
  - `"ArrowRight"` → `(index - 1 + count) % count` (previous: in RTL the first tab is at the right)
  - `"ArrowLeft"` → `(index + 1) % count`
  - `"Home"` → `0`, `"End"` → `count - 1`

- [ ] **Step 1: Write the failing check** — `components/tab-keys.check.ts`, the `spine.check.ts` assert style:
  ```ts
  assert(tabKeyTarget("ArrowLeft", 0, 2) === 1, "← goes to the next tab (RTL)");
  assert(tabKeyTarget("ArrowRight", 1, 2) === 0, "→ goes to the previous tab (RTL)");
  assert(tabKeyTarget("ArrowRight", 0, 3) === 2, "→ on the first wraps to the last");
  assert(tabKeyTarget("ArrowLeft", 2, 3) === 0, "← on the last wraps to the first");
  assert(tabKeyTarget("Home", 2, 3) === 0 && tabKeyTarget("End", 0, 3) === 2, "Home and End");
  assert(tabKeyTarget("Enter", 0, 3) === null && tabKeyTarget("ArrowUp", 0, 3) === null, "other keys are not the row's");
  assert(tabKeyTarget("ArrowLeft", 0, 1) === null, "one tab moves nowhere");
  ```
- [ ] **Step 2: Run it to see it fail**

  Run: `npm run check:tab-keys`
  Expected: fails to resolve `./tab-keys` (module not found).

- [ ] **Step 3: Implement `tabKeyTarget` in `components/tab-keys.ts`** (plain module, no React import).

- [ ] **Step 4: Run it to see it pass**

  Run: `npm run check:tab-keys && npm run check:check-files`
  Expected: all asserts pass, check-files clean.

- [ ] **Step 5: Commit**

  ```bash
  git add components/tab-keys.ts components/tab-keys.check.ts package.json
  git commit -m "feat(tabs): the tab row's keys, right-to-left"
  ```

---

### Task 3: `UnderlineTabs`, and /halls' rail wears it

**Files:**
- Create: `components/underline-tabs.tsx`
- Modify: `app/(app)/halls/halls-rail.tsx` (imports; `RAIL_HEAD` at line 54; `HallsRailPending` lines 63–103; `HallsRail` lines 130–156 and the body wrappers)

**Interfaces:**
- Consumes: `tabKeyTarget` (Task 2); `SkeletonText` from `@/components/skeleton`.
- Produces:
  ```ts
  export interface UnderlineTab<T extends string> { id: T; label: string; count?: number | "pending" }
  export function UnderlineTabs<T extends string>(props: {
    label: string;            // aria-label of the tablist
    idBase: string;           // tab ids `${idBase}-tab-${id}`, panel ids `${idBase}-panel-${id}`
    value: T;
    options: readonly UnderlineTab<T>[];
    onChange: (value: T) => void;
    className?: string;       // the row's outer spacing only
  }): JSX.Element
  export function tabPanelProps(idBase: string, id: string): { role: "tabpanel"; id: string; "aria-labelledby": string }
  ```

- [ ] **Step 1: Write `components/underline-tabs.tsx`** (`"use client"`). Header comment: a page or rail's TABS — text on a hairline, the chosen one in bold accent with a 2 px accent underline; not `PageTabs` (a page toolbar's pill rail) and not `Segmented` (a form control). Exact look:
  - row: `role="tablist"` `aria-label={label}`, `flex border-b border-border-soft`;
  - each tab: `<button type="button" role="tab" id aria-selected aria-controls={panel id} tabIndex={active ? 0 : -1}>`, classes `relative inline-flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm transition-colors rounded-t-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent` + active `font-bold text-accent` / inactive `font-semibold text-muted hover:text-accent-hover`;
  - the underline: a child `<span aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-pill bg-accent" />` on the active tab only (sits on the row's hairline);
  - count: `count === "pending"` → `<span className="nums text-xs font-semibold"><SkeletonText width="1ch" /></span>`; a number → `<span className={"nums text-xs font-semibold " + (active ? "text-accent" : "text-muted")}>{count}</span>`; absent → nothing;
  - keys: `onKeyDown` on the row calls `tabKeyTarget(e.key, activeIndex, options.length)`; on a number: `preventDefault()`, `onChange(options[i].id)`, focus that tab's button (refs array). Activation follows focus (two tabs, cheap panels).

- [ ] **Step 2: Rail head on the new tabs** — in `halls-rail.tsx`:
  - `RAIL_HEAD` → `"shrink-0 px-2.5 pt-1"` (the tablist draws its own hairline);
  - `HallsRailPending`: `<UnderlineTabs label="מה מוסיפים" idBase="halls-rail" value="build" onChange={noop} options={[{ id: "build", label: "בנייה" }, { id: "catalog", label: "מהקטלוג", count: "pending" }]} />`;
  - `HallsRail`: the same with `value={tab}` `onChange={setTab}` and the catalog option's `count: catalogReady ? (fromCatalog.length || undefined) : "pending"`;
  - drop the `Segmented` import and `Skeleton` if no longer used (keep `SkeletonText`); update the comment above `HallsRailPending` (it still describes the two tabs as real and the count as a bar — now an inline text bar).
- [ ] **Step 3: Panels** — the build body `<div>` and `CatalogTab`'s root take `{...tabPanelProps("halls-rail", "build")}` / `("catalog")` (spread onto the existing element, classes unchanged); the pending build body takes the build panel's props too.

- [ ] **Step 4: Type check, lint, checks**

  Run: `npm run typecheck && npm run lint && npm run checks`
  Expected: clean; every check passes (including `check:tab-keys`, `check:page-gutter`).

- [ ] **Step 5: Commit**

  ```bash
  git add components/underline-tabs.tsx "app/(app)/halls/halls-rail.tsx"
  git commit -m "feat(halls): the rail's בנייה / מהקטלוג are tabs, not a toggle"
  ```

---

### Task 4: See it, write the rule down, open the PR

**Files:**
- Create (scratchpad only, never the repo): `<scratchpad>/frame-check/halls-frame.js`
- Modify: `CLAUDE.md` (Design System Guidelines — two bullets)

- [ ] **Step 1: Headless measurement** — per memory `headless-browser-check`: Playwright 1.49.1 in the scratchpad, system Chrome headless, a throwaway studio (`scripts/create-studio-account.ts`, deleted after with `scripts/delete-organization.ts`), dev server on :3000, viewport 1440×900. The script:
  1. logs in; navigates to `/dashboard`, then clicks the nav link to `/halls` and immediately records `[role=tablist]`'s `boundingBox()` while `[aria-busy="true"]` is present (the pending view); waits for `[role=tabpanel]` inside a non-busy rail and records it again;
  2. records `section` (the halls card) `boundingBox()`; opens `/studio` and records the studio card (the `EventSurface` frame, `.rounded-md.bg-surface.shadow-floating` under `main`);
  3. presses the catalog tab, then `ArrowRight` with focus on it, and reads which tab has `aria-selected="true"`;
  4. screenshots the rail head pending and loaded to the scratchpad.

  Expected: tablist height pending = loaded (±0 px), y equal; halls card left/right/bottom = studio card's (±1 px); after ArrowRight from מהקטלוג, בנייה is selected; the screenshots show text tabs with the accent underline, no pill. No console errors. Read the screenshots with the Read tool.

  If the pending capture is too quick to catch, delay the route's data with `page.route("**/halls**", …)` holding the RSC response 2 s, rather than skipping the measurement.

- [ ] **Step 2: Write the rule into `CLAUDE.md`'s Design System Guidelines** — two bullets: (a) **A page's frame is `components/page-gutter.ts`:** list pages `PAGE_GUTTER`, canvas pages `CANVAS_PAGE` (flush — the shell's `p-3` is the gap); a screen and its skeleton import the same one and `check:page-gutter` holds the pairs — add a new pair there with a new page. (b) **Tabs are `UnderlineTabs`** (text on a hairline, bold accent + 2 px underline, RTL arrows via `tabKeyTarget`); `PageTabs` stays the page toolbar's pill rail, `Segmented` a form control — never a `Segmented` for switching what a panel shows.

- [ ] **Step 3: Delete the throwaway studio** — `npx tsx scripts/delete-organization.ts --org <id> --dry-run`, then `--yes`; expect "0 rows still carry the id".

- [ ] **Step 4: Commit and open the PR**

  ```bash
  git add CLAUDE.md
  git commit -m "docs(claude): the page frame and the underline tabs"
  git push -u origin feat/2026-12-02-canvas-polish-3d-export
  gh pr create --base master --title "Page frame and underline tabs (canvas polish, part A–B)" --body "<summary of Tasks 1–3, the headless numbers from Step 1, spec link; ends with the attribution line>"
  ```
  Expected: the PR's five CI jobs go green.

---

## After this plan

Per the spec's build order (§11): spike 11.0a (an offline still at 1080×1920 on a second renderer) and 11.0b (`buildScene` for a venue with no event), then the design artifacts for Parts C–E (§8), then one plan each for E1 pictures → E2 tour video → E3 shots → C /halls 3D → D product 3D.
