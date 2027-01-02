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

- **Bottom tabs on a phone (2026-12-28, EVE-215):** below 768px the rail is gone: `PhoneTabs` is the column's last row (never `fixed`), four screens by business + עוד, whose `BottomSheet` holds the rest by the rail's own role rules (Back closes it: links inside use `replace`). Inside an event the bar is the event's three screens (`PhoneTabsSlot`). The dashboard has its own `PhoneHome`. What is SEEN is `max-md:`/`md:hidden` classes, never JS, or the first paint jumps; `usePhone` only unmounts the other version. `PAGE_GUTTER` is 4px a side there; /settings' list is one `Select`.
- **The drawing screens on a phone (2026-12-29, EVE-217):** the SAME `<aside>` is a sheet (`components/panel-sheet.tsx`); its layout: `app/phone-canvas.css`.

- **Sidebar wordmark (2026-12-06):** every `Wordmark` tone is flat ink with the accent dot. Expanded, the caption under it is Hebrew, `אולפן עיצוב אירועים` (`mt-1.5 text-xs text-muted`) — the tracked "EVENT STUDIO" overline broke the no-eyebrow rule. The size has flip-flopped; say so if asked to resize.

- **A page's frame is `components/page-gutter.ts` (2026-12-03, canvas polish A):** list pages wear `PAGE_GUTTER`, canvas pages `CANVAS_PAGE`; /studio, /outputs and /scene get the same flush box from `EventSurface`'s `SURFACE_FRAME`. A screen and its skeleton import the same constant; `check:page-gutter` holds the pairs — add one with every new page.

- **Tabs are `UnderlineTabs` (`components/underline-tabs.tsx`):** `tabPanelProps` gives the panel its ids, arrows go through `tabKeyTarget` (components/tab-keys.ts). `PageTabs` stays the page toolbar's pill rail and `Segmented` a form control that picks a value — never a `Segmented` for switching what a panel shows. Floating over a drawing or the 3D it is ONE ground (`floating`, `segmentFloatClass`), never a framed row inside a card.

- **Card actions go behind a “…”, never a hover reveal.** `components/menu.tsx` is the shared trigger + panel; the dot is always visible in the card's title row. Destructive rows are `danger: true` and go through `components/confirm-dialog.tsx` (ביטול first, so focus never lands on the destructive button); a surface's deletes share one dialog, owned by the screen. A card whose menu is open is lifted (`z-30`).

- **Every popup has a ✕, and it is `components/close-button.tsx`.** A neutral puck (`bg-inset`, `ring-1 ring-border`, an `ink-soft` ✕), visible at rest; never a hand-rolled `IconButton` + `X` in a popup header. In `ConfirmDialog` the ✕ is `tabIndex={-1}`. Confirmations (2027-01-01): the ACTION is the filled button (`primary`; a delete is `Button variant="destroy"`, filled alert ink), ביטול is `ghost` and stays FIRST in the DOM, so the first focus is its. `secondaryLabel` adds a second answer.

- **`components/side-panel.tsx` is the app nav's collapsible card** (and /scene's panel) — it brings its own card; /halls no longer uses it. Callers pass size, padding and grid placement only — never a background or shadow, never a second card inside it. Sections inside are hairline `bg-inset` wells.

- **Top bar (2026-12-25):** no card — the screen's name (`text-title`) sits on the page. Title only — no subtitle on any page (don't re-add `sub()` to `TITLES` in `app-shell.tsx`). The header search is the shared `SearchInput` (`components/search-input.tsx`) as-is. /studio and /outputs have ONE top bar, the shell's, lent to `EventSurface` through `components/header-slot.tsx` — never a bar between the shell's header and the card. Rails inside the card take their hairline on `border-e`.

- **Every small panel is `components/popover.tsx`, and it brings its own frame:** don't add a title, ✕ or padding in the children, and never `overflow-y-auto` (it clips a Select's list). Toolbar icon buttons use `trigger="icon"`; rows are `PanelRow` (`stack` for a Select). The one committing action is a `primary` `size="sm"` `w-full` Button, others `outline` (never `ghost`), removals `danger` with a bin (never an ✕) and through `ConfirmDialog`. Every `NumberField` gets a `className="w-NN"`. The panel's Escape calls `preventDefault()` so the enclosing dialog stays open.

- **Dialog footers: the actions at the LEFT, in every window (2027-01-01).** In the DOM: `ModalStatus` (right), ביטול, then the primary LAST, so it is leftmost. A delete of the thing itself comes first with `me-auto` (right, away from the save) and always asks through `ConfirmDialog`. Drawers and small forms too. Never an `ms-auto` on a footer's button.

- **ONE colour picker — by name, saved, recent, full RGB/hex (2026-12-18, EVE-142).** `components/colour-picker.tsx` behind every colour control (ColorField, SwatchField, strand card, LED, borders, branding) — never a native `<input type="color">`. Opened by `Popover` `trigger="custom"` `side="auto"` (fixed, never clipped by a dialog). A drag = `onLive`… then ONE `onCommit`. Saved = per business (`studio_settings.saved_colours`, lib/colour/actions.ts); recent = per device (lib/colour/storage.ts). `extraTab` puts a second way in beside the colour (EVE-133's picture/texture). A saved swatch's bin is the one removal WITHOUT `ConfirmDialog`: one click, saved again as easily. Saved shades change one entry at a time, under a row lock. A catalog shade's NAME field is the same name search (`ShadeNameField`, `ComboField matched`): a pick writes the name AND the swatch; typing alone never touches the swatch.

- **A colour drag is ONE undo step on every host (EVE-167, 2026-12-25).** A host with history wires `onLive`/`onLiveChange` (frames that amend ONE open step) and `onCommit` (closes it) beside `onChange`, never `onChange` alone (the picker then sends each move there: a step per move). /halls builds the three ways from its history in lib (`structureWrites`, `zoneWrites`, lib/venues/colour-writes.ts) and its hosts only pass them through to `colourWrites`/`styleWrites`; `check:colour-writes` replays the factories and fails a control without a live path or a host that bends the writes. The studio does the same (EVE-186): `designWrites` (lib/studio/colour-writes.ts) over its history and gesture flag, handed to the inspector as `writes`; `check:studio-colour-writes`. A first frame that changes nothing still opens the step (`gestureFrame`).

- **A multi-selection's look writes only the field that changed (EVE-187, 2026-12-25).** StyleFields sends `onChange(style, change)` (and `onLiveChange`): the style it shows and the edit's `StyleChange`. /halls' multi-selection shows `sharedStyle` (a field the members differ on reads as mixed: a colour or the dash "שונים", a number blank) and `featuresStyleWrite` lays the change alone over each feature's OWN style (`withStyleChange`, lib/element-style.ts: only a style's own keys, EVE-197), never the shown one. A mixed colour keeps its ✕ and its opacity box ("—"), and a mixed box's arrows do nothing until a number is typed. What each control sends is built in `styleControls` (lib/style-controls.ts, pure, driven by the check): a new control's change goes there, not in StyleFields. The studio's table look is the same (EVE-193, docs/decisions/studio-sketch.md): `tableLookGroup` (app/(app)/studio/table-look.tsx) over `patchTableStyles`. `check:colour-writes`, `check:studio-colour-writes`, `check:style`.

- **A control names itself with `components/tooltip.tsx`, never a native `title=` (2026-12-18, EVE-141).** `<Tooltip label>` wraps ONE element (no wrapper node; handlers + `aria-describedby` by cloneElement) and strips its `title`. Opens on hover after 450 ms (0 right after another closed), on `:focus-visible`, and on a touch long press (that press's click is swallowed — dropped when the finger lifts or the next lands; `pointercancel` stops the hold; the OS context menu is refused while it is open). The bubble is `popover="manual"` — in the TOP LAYER, so it clears a modal `<dialog>` — placed by `placeTooltip` (`check:tooltip`; `start`/`end` are logical, flips when there is no room). `IconButton`, `CloseButton` and `Popover`'s triggers wear it already: add the Tooltip to a NEW icon-only control, don't pass `title`. It is ONE tree shape with or without a label (no remount when the sidebar collapses). A disabled button gets no dependable pointer events — `IconButton` wraps it in a `<span>` itself and has no `title` prop; elsewhere wrap it yourself.

- **UI copy uses no em-dash (2026-12-25, PR #45).** UI copy uses no em-dash (—): ` - ` or ` (aside) `; `local/no-ui-em-dash` enforces it, and a data string keeps it with a line-level disable and a reason.
