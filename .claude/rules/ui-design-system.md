---
paths:
  - "components/**/*.tsx"
  - "app/**/*.tsx"
  - "app/globals.css"
  - "lib/theme/**"
  - ".claude/DESIGN.md"
---

# UI design system — components and look

How the shared components look and behave, against the `@theme` tokens in `app/globals.css`; `.claude/DESIGN.md` is the visual system behind them. This is the short form: each rule's reasoning and history is in `docs/decisions/ui-design-system.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **Paper & Ink (2026-12-09, DESIGN.md) — light AND dark.**
  - The tokens changed value, not name (`accent`/`indigo-*`/`tint`/`wash` are PLUM). Dark is the same names under `[data-theme="dark"]` (app/globals.css), set from the `eve-theme` cookie by lib/theme's head script.
  - Theme changes go through `setThemeChoice(choice, fromElement)`; the full choice is `ThemePicker`. A new colour needs its light, light-island and dark values (`check:theme`). Never a bare `:root { color-scheme }`: it beats the dark theme's.
  - Never `bg-white`/`text-white`/a hex class on chrome. Light islands: PlanCanvas's svg and underlay (`data-theme="light"`), `.sheet`, `.quote-page`, `.paper`.
  - The plum never fills: a filled control is `bg-ink text-canvas`, a chosen chip/option/row `bg-accent-wash text-accent-deep`. Buttons are PILLS, weight 700; `rounded-pill` for actions and chips ONLY. Fields are underlines (`controlClassName`). No shadows: the `shadow-*` tokens are 1px rule rings.
  - Where a bullet below names a hex, a blue, a violet or a 12/14px radius, it predates this round: the TOKEN it names is still right.

- **Border radius — uniform `rounded-md` (6px since 2026-12-09; 12px before, 14px before that):** the sidebar `<aside>`, nav items, the profile card and the venue switcher's trigger/panel all share it — no tiered scheme. Never `rounded-full`/`rounded-pill` on a nav item, card or dropdown panel.

- **Sidebar typography:** nav labels `text-sm`, `font-semibold` in `text-muted` inactive, `font-bold` + `text-accent` active — don't soften active back to `font-semibold`.

- **Icon sizing:** standard nav icons are `h-[18px] w-[18px]`, `strokeWidth={1.4}`.

- **Active navigation highlight:** `bg-accent-tint` background, `text-accent` text and icon; never a second purple. `bg-accent-wash` is reserved for the venue switcher's selected-option row.

- **Density:** nav items `px-3.5 py-[11px]`, `gap-3` icon-to-label, `gap-[3px]` between rows; profile card `p-[11px]`, `gap-[11px]`, `border-border` hairline, `bg-inset` (`bg-accent-tint` is its hover only).

- **Sidebar width:** `w-[258px]` expanded (exact, not `w-64`), `w-[96px]` collapsed.

- **Sidebar wordmark (2026-12-06):** every `Wordmark` tone is flat ink with a blue dot (white with a gold dot on a dark ground). Expanded, the caption under it is Hebrew, `אולפן עיצוב אירועים` (`mt-1.5 text-xs text-muted`) — the tracked "EVENT STUDIO" overline broke the no-eyebrow rule. The size has flip-flopped; say so if asked to resize.

- **A page's frame is `components/page-gutter.ts` (2026-12-03, canvas polish A):** list pages wear `PAGE_GUTTER`, canvas pages `CANVAS_PAGE`; /studio, /outputs and /scene get the same flush box from `EventSurface`'s `SURFACE_FRAME`. A screen and its skeleton import the same constant; `check:page-gutter` holds the pairs — add one with every new page.

- **Tabs are `UnderlineTabs` (`components/underline-tabs.tsx`):** `tabPanelProps` gives the panel its ids, arrows go through `tabKeyTarget` (components/tab-keys.ts). `PageTabs` stays the page toolbar's pill rail and `Segmented` a form control that picks a value — never a `Segmented` for switching what a panel shows.

- **Card actions go behind a “…”, never a hover reveal.** `components/menu.tsx` is the shared trigger + panel; the dot is always visible in the card's title row. Destructive rows are `danger: true` and go through `components/confirm-dialog.tsx` (ביטול first, so focus never lands on the destructive button); a surface's deletes share one dialog, owned by the screen. A card whose menu is open is lifted (`z-30`).

- **Every popup has a ✕, and it is `components/close-button.tsx`.** A neutral puck (`bg-inset`, `ring-1 ring-border`, an `ink-soft` ✕), visible at rest; never a hand-rolled `IconButton` + `X` in a popup header. In `ConfirmDialog` the ✕ is `tabIndex={-1}`. Destructive confirmations: ביטול is the filled `primary` button, the destructive action borderless alert-ink text.

- **`components/side-panel.tsx` is the app nav's collapsible card** (and /scene's panel) — it brings its own card; /halls no longer uses it. Callers pass size, padding and grid placement only — never a background or shadow, never a second card inside it. Sections inside are hairline `bg-inset` wells.

- **Top bar:** `rounded-md`, `shadow-floating`, the sidebar's `gap-3` gutter. Title only — no subtitle on any page (don't re-add `sub()` to `TITLES` in `app-shell.tsx`). The header search is the shared `SearchInput` (`components/search-input.tsx`) as-is. /studio and /outputs have ONE top bar, the shell's, lent to `EventSurface` through `components/header-slot.tsx` — never a bar between the shell's header and the card. Rails inside the card take their hairline on `border-e`.

- **Every small panel is `components/popover.tsx`, and it brings its own frame:** don't add a title, ✕ or padding in the children, and never `overflow-y-auto` (it clips a Select's list). Toolbar icon buttons use `trigger="icon"`; rows are `PanelRow` (`stack` for a Select). The one committing action is a `primary` `size="sm"` `w-full` Button, others `outline` (never `ghost`), removals `danger` with a bin (never an ✕) and through `ConfirmDialog`. Every `NumberField` gets a `className="w-NN"`. The panel's Escape calls `preventDefault()` so the enclosing dialog stays open.

- **Dialog footers — an open question (2026-12-04).** Ravid moved two dialogs' actions (the item editor's save, the 3D export dialog) to the LEFT edge (the end side in RTL): primary leftmost, ביטול beside it, status on the right — against `ModalFrame`'s "primary first, then ביטול, then the status at the far end". Use the left layout on dialogs he asked about; ask him before flipping every `ModalFrame`.
