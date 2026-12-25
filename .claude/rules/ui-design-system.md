---
paths:
  - "components/**/*.tsx"
  - "app/**/*.tsx"
  - "app/globals.css"
  - ".claude/DESIGN.md"
---

# UI design system — components and look

How the shared components look and behave, against the `@theme` tokens in `app/globals.css`; `.claude/DESIGN.md` is the visual system behind them. This is the short form: each rule's reasoning and history is in `docs/decisions/ui-design-system.md` under the same bold title — Grep for the title there and read that entry before changing the code it covers.

- **Baby Blue & Chocolate (2026-12-25, DESIGN.md) — light AND dark.** Replaces The Garden.
  - Cream page, baby-blue light, chocolate ink and action. Token names are unchanged (`accent`/`indigo-*`/`tint`/`wash` are CHOCOLATE by day, pale blue at night). Dark is the same names under `html[data-theme="dark"]`, set from the `eve-theme` cookie by lib/theme's head script.
  - A filled control is `bg-cta text-on-cta` (chocolate by day, baby blue by night), never `bg-ink`; "where you are" is the same; a chosen chip/option/row `bg-accent-wash text-accent-deep`; one `.hero-card` a screen, and no word on its window (`.hero-window` is a slot of its own).
  - A full page is `.page-ground` (a gradient): a strip pinned over it is `.page-ground .page-strip`, never `bg-bg` — that shows as a band. No brown or grey ground at night.
  - A card is `rounded-lg card` — no outline, its tone and a soft shade. Popovers and menus keep `rounded-md border border-border shadow-lifted`. Fields are soft wells (`controlClassName`). `rounded-pill` for actions and chips ONLY.
  - Never `bg-white`/`text-white`/a hex class on chrome. The drawing surface is `.plan-ground` (its `accent` is BLUE by day and apricot at night, so a selection shows among chocolate lines; a LIT hall at night: draw its lines from tokens, never a fixed near-black; but on an ITEM's own colour a line is `--color-item-ink` and words wear `.on-item`, or they come out light on light); documents are `.sheet`, `.quote-page`, `.paper`.
  - An alert is ink, a glyph and one tinted button — never a tinted band.
  - Shadows go through `--elev-*` (per theme): Tailwind inlines a `shadow-*` value into its utility.
  - After changing a colour: `npm run check:theme` (4.5:1 in all seven token sets and on the gradients).
  - Where a bullet below names a hex, a blue, a violet or a plum, it predates this round: the TOKEN it names is still right.

- **Border radius (2026-12-25) — 8 / 12 / 14 / 22:** `rounded-sm` a swatch or menu row, `rounded-field` a field, `rounded-md` a control, nav row, menu or popover, `rounded-lg` a card, panel or dialog. Never `rounded-full`/`rounded-pill` on a nav item, card or dropdown panel.

- **Sidebar typography:** nav labels `text-sm`, `font-semibold` in `text-muted` inactive, `font-bold` active — don't soften active back to `font-semibold`.

- **Icon sizing:** standard nav icons are `h-[18px] w-[18px]`, `strokeWidth={1.4}`.

- **Active navigation highlight:** the current screen is `bg-cta text-on-cta`, text and icon; hover is `bg-tray`. The nav card wears `.rail`, which re-declares the tokens for baby blue — so what is put in it uses the ordinary tokens.

- **Density:** nav items `px-3.5 py-[11px]`, `gap-3` icon-to-label, `gap-[3px]` between rows; profile card `p-[11px]`, `gap-[11px]`, `border-border` hairline, `bg-inset` (`bg-accent-tint` is its hover only).

- **Sidebar width:** `w-[258px]` expanded (exact, not `w-64`), `w-[96px]` collapsed.

- **Sidebar wordmark (2026-12-06):** every `Wordmark` tone is flat ink with the accent dot. Expanded, the caption under it is Hebrew, `אולפן עיצוב אירועים` (`mt-1.5 text-xs text-muted`) — the tracked "EVENT STUDIO" overline broke the no-eyebrow rule. The size has flip-flopped; say so if asked to resize.

- **A page's frame is `components/page-gutter.ts` (2026-12-03, canvas polish A):** list pages wear `PAGE_GUTTER`, canvas pages `CANVAS_PAGE`; /studio, /outputs and /scene get the same flush box from `EventSurface`'s `SURFACE_FRAME`. A screen and its skeleton import the same constant; `check:page-gutter` holds the pairs — add one with every new page.

- **Tabs are `UnderlineTabs` (`components/underline-tabs.tsx`):** `tabPanelProps` gives the panel its ids, arrows go through `tabKeyTarget` (components/tab-keys.ts). `PageTabs` stays the page toolbar's pill rail and `Segmented` a form control that picks a value — never a `Segmented` for switching what a panel shows.

- **Card actions go behind a “…”, never a hover reveal.** `components/menu.tsx` is the shared trigger + panel; the dot is always visible in the card's title row. Destructive rows are `danger: true` and go through `components/confirm-dialog.tsx` (ביטול first, so focus never lands on the destructive button); a surface's deletes share one dialog, owned by the screen. A card whose menu is open is lifted (`z-30`).

- **Every popup has a ✕, and it is `components/close-button.tsx`.** A neutral puck (`bg-inset`, `ring-1 ring-border`, an `ink-soft` ✕), visible at rest; never a hand-rolled `IconButton` + `X` in a popup header. In `ConfirmDialog` the ✕ is `tabIndex={-1}`. Destructive confirmations: ביטול is the filled `primary` button, the destructive action borderless alert-ink text.

- **`components/side-panel.tsx` is the app nav's collapsible card** (and /scene's panel) — it brings its own card; /halls no longer uses it. Callers pass size, padding and grid placement only — never a background or shadow, never a second card inside it. Sections inside are hairline `bg-inset` wells.

- **Top bar (2026-12-25):** no card — the screen's name (`text-title`) sits on the page. Title only — no subtitle on any page (don't re-add `sub()` to `TITLES` in `app-shell.tsx`). The header search is the shared `SearchInput` (`components/search-input.tsx`) as-is. /studio and /outputs have ONE top bar, the shell's, lent to `EventSurface` through `components/header-slot.tsx` — never a bar between the shell's header and the card. Rails inside the card take their hairline on `border-e`.

- **Every small panel is `components/popover.tsx`, and it brings its own frame:** don't add a title, ✕ or padding in the children, and never `overflow-y-auto` (it clips a Select's list). Toolbar icon buttons use `trigger="icon"`; rows are `PanelRow` (`stack` for a Select). The one committing action is a `primary` `size="sm"` `w-full` Button, others `outline` (never `ghost`), removals `danger` with a bin (never an ✕) and through `ConfirmDialog`. Every `NumberField` gets a `className="w-NN"`. The panel's Escape calls `preventDefault()` so the enclosing dialog stays open.

- **Dialog footers — an open question (2026-12-04).** Ravid moved two dialogs' actions (the item editor's save, the 3D export dialog) to the LEFT edge (the end side in RTL): primary leftmost, ביטול beside it, status on the right — against `ModalFrame`'s "primary first, then ביטול, then the status at the far end". Use the left layout on dialogs he asked about; ask him before flipping every `ModalFrame`.
