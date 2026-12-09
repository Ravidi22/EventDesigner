<!-- The drawing sheet (2026-12-06, feat/2026-12-06-redesign). Replaces "The Lit Studio", the mesh-and-violet
     system imported from the claude.ai/design project "אתר תכנון אירועים". Reconciled with app/globals.css
     (Next.js + Tailwind v4 @theme). The token NAMES are the old system's (accent, indigo-*, tint, wash) so
     every screen took the new values without an edit. -->
---
name: Eve
description: An event designer's drawing sheet: ink on paper, one blueprint blue, hairlines instead of glow
colors:
  canvas: "#ffffff"
  bg: "#f4f4f1"
  surface: "#ffffff"
  inset: "#f8f8f5"
  tray: "#efefeb"
  border: "#e2e2dd"
  border-soft: "#ecece8"
  inset-border: "#e5e5e0"
  control-line: "#cfcfc9"
  control-line-hover: "#a9aaa6"
  ink: "#16181c"
  ink-hover: "#2c2f35"
  ink-soft: "#4a4d54"
  muted: "#6b6e76"
  quiet: "#74777e"
  faint: "#a5a7ac"
  indigo-900: "#143a82"
  indigo-700: "#1f4fc4"
  indigo-500: "#4a72d4"
  indigo-300: "#9cb3ea"
  indigo-100: "#dbe4f8"
  indigo-50: "#f1f4fc"
  accent: "#1f4fc4"
  accent-hover: "#1a43a8"
  accent-deep: "#143a82"
  accent-tint: "#eef2fb"
  accent-wash: "#dde6f8"
  accent-line: "#b7c7ee"
  gold: "#ffd27a"
  success: "#3a8a64"
  success-ink: "#1e6b46"
  success-tint: "#e4efe8"
  warn: "#c0952f"
  warn-ink: "#7a5a12"
  warn-tint: "#f3ecd9"
  alert: "#c25a3a"
  alert-ink: "#a3442a"
  alert-tint: "#f6e5df"
typography:
  wordmark:
    fontFamily: "Urbanist, system-ui, sans-serif"
    fontWeight: 900
    letterSpacing: "-1.5px"
    lineHeight: 1
  display:
    fontFamily: "IBM Plex Sans Hebrew, system-ui, sans-serif"
    fontSize: "2.875rem"
    fontWeight: 600
    lineHeight: 1.1
  h1:
    fontFamily: "IBM Plex Sans Hebrew, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
  h2:
    fontFamily: "IBM Plex Sans Hebrew, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 500
    lineHeight: 1.3
  body:
    fontFamily: "IBM Plex Sans Hebrew, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  caption:
    fontFamily: "IBM Plex Sans Hebrew, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
  figures:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
rounded:
  sheet: "2px"
  sm: "8px"
  md: "12px"
  lg: "14px"
  pill: "8px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.canvas}"
    rounded: "{rounded.sm}"
    height: "44px"
  button-soft:
    backgroundColor: "{colors.accent-tint}"
    textColor: "{colors.accent-deep}"
    borderColor: "{colors.soft-line}"
    rounded: "{rounded.sm}"
  button-outline:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.control-line}"
    rounded: "{rounded.sm}"
  input:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.ink}"
    borderColor: "{colors.control-line}"
    rounded: "{rounded.sm}"
    height: "40px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.border}"
    rounded: "{rounded.md}"
    padding: "24px"
---

# Design System: Eve

## 1. Overview

**Creative North Star: "The drawing sheet"**

Eve turns one drawing into everything an event needs: the client's sketch, the crew's map, the packing list, the quote and the 3D room. The interface is the paper that drawing is made on. Paper (`#F4F4F1`), white sheets laid on it, ink for the type, hairlines for structure, and one blueprint blue that marks what is chosen. The designer's own work, the plan and the product photography, is the colour on the screen.

The old system, "The Lit Studio", spent its richness on the chrome: a violet mesh, grain, glass, pill buttons with white pucks and violet shadows. It read as generated. This one spends its richness in one place, a drawing. On the account screens a round table set for ten goes from the blueprint to the side elevation to the standing product to its details (§5). Everywhere else the tool is quiet.

**Key characteristics:**
- Ink on paper. One accent, blueprint blue, used for selection, links, focus and the active place.
- The one filled control on a screen is ink, not colour.
- One engineered family, IBM Plex Sans Hebrew, for headlines (600) and everything else, a mono for figures (IBM Plex Mono). Urbanist stays for the `Eve.` wordmark. (A headline serif, Frank Ruhl Libre, was tried and taken out on 2026-12-09: its calligraphic strokes read as imperfect beside the drawing.)
- A control's corner is 8, a card's 12, a dialog's 14. A drawing sheet's corner is square (2px). No pills: `rounded-pill` IS the 8px control corner now; a true round (a switch track, a dot, an avatar) is `rounded-full`.
- Neutral shadows, small, and only for what is above something else.
- Every operational output survives black-and-white printing.

## 2. Colors

### Neutral

- **Canvas** (`#FFFFFF`): the plan surface and input fields, the whitest thing on screen.
- **Background / paper** (`#F4F4F1`): the plane behind cards. Warm-neutral grey, never cream.
- **Surface** (`#FFFFFF`): cards and panels, a sheet on the paper.
- **Inset** (`#F8F8F5`) and **Tray** (`#EFEFEB`): a well inside a card, and a grouping lane one step darker than the plane.
- **Border** (`#E2E2DD`), **Border Soft** (`#ECECE8`), **Inset Border** (`#E5E5E0`): hairlines.
- **Control line** (`#CFCFC9`, hover `#A9AAA6`): the edge of a field or an outline button, firmer than a card's hairline so a field reads as a field.
- **Ink** (`#16181C`, 17.6:1 on white): text, icons and the primary button. **Ink Soft** (`#4A4D54`): body copy and strong labels. **Muted** (`#6B6E76`, 4.6:1 on paper): meta, on any ground. **Quiet** (`#74777E`): captions and placeholders, on white only. **Faint** (`#A5A7AC`): rules and disabled glyphs, never text.

### Blueprint blue, the one accent

The ramp keeps the old name `indigo-*` so nothing had to move: `900 #143A82` · `700 #1F4FC4` · `500 #4A72D4` · `300 #9CB3EA` · `100 #DBE4F8` · `50 #F1F4FC`.

- **Accent** (`#1F4FC4`, 6.6:1 on white): selection on the canvas, links, the focus ring, the active nav item. Hover `#1A43A8`.
- **Accent Deep** (`#143A82`): dark text on a tint, and the ground of the blueprint on the account sheet.
- **Accent Tint** (`#EEF2FB`) / **Wash** (`#DDE6F8`) / **Line** (`#B7C7EE`): a hover wash, a chosen option, a soft stroke.
- `300`/`500` never carry small text.

### Warm touches

**Gold** (`#FFD27A`) is the one warm mark on deep blue: the wordmark's dot on a dark ground, and the highlighted line of the blueprint. Amber, magenta, blush and peach stay as content colours (the diary's kinds of entry). None of them is chrome.

### Semantic

Each has a fill, a tint and an ink that clears AA on its tint: **Success** `#3A8A64` / `#E4EFE8` / `#1E6B46`; **Warn** `#C0952F` / `#F3ECD9` / `#7A5A12`; **Alert** `#C25A3A` / `#F6E5DF` / `#A3442A`. Text in a semantic colour is always its `-ink`.

### Named Rules

**The One-Accent Rule.** Blue marks what is chosen, linked or focused. It does not decorate. A screen whose chrome reads as blue has gone too far.

**The Ink-Button Rule.** The one filled control on a screen is ink. A colour fill on a button competes with the drawing.

**The Print Rule.** Every operational output (placement map, packing list) survives black-and-white printing. Meaning travels in weight, shape and words, never colour alone.

## 3. Typography

**Headlines:** IBM Plex Sans Hebrew 600 (`font-display`): one family, the headline held by its size and a firmer stroke.
**Interface and body:** IBM Plex Sans Hebrew 400/500 (`font-sans`).
**Figures:** IBM Plex Mono (`font-mono`): dimensions, scales and codes on a drawing.
**Wordmark:** Urbanist 900, Latin, the `Eve.` lockup only.
**Documents** keep their own fonts (`app/doc-fonts.ts`); Assistant stays available there, since saved documents name it.

Scale: **46 / 30 / 22 / 17 / 16 / 13**, as `text-display` / `text-h1` / `text-h2` / `text-lede` / `text-body` / `text-caption`. Hierarchy comes from size and colour first: display and h1 headlines are 600 (the one place weight helps, since the headline shares the UI family), labels 500, body 400, and nothing is 700 except where a rule file pins it (the active nav item).

### Named Rules

**The No-Eyebrow Rule.** No tracked capitals, no small caps, no Latin overline above Hebrew. `.overline` and `.kicker` survive as class names and now render a quiet, untracked label in the UI face.

**The Untracked-Hebrew Rule.** Hebrew is never letter-spaced.

**The Tabular Count Rule.** Every count, dimension and price uses `.nums`.

**The Closed-Scale Rule.** Tailwind's `text-lg`/`text-xl`/`text-2xl` are off-system.

## 4. Elevation

Neutral and small. A card on the paper is held by its hairline; a shadow only says "this is above something".

- **Floating** (`--shadow-floating`): a hovered card, a segmented thumb.
- **Lifted** (`--shadow-lifted`): menus, popovers, a dragged item.
- **Dialog** (`--shadow-dialog`): modals.
- `--shadow-cta` is `none`. The CTA shadow and the puck are gone.
- **Backdrop:** the `<dialog>` scrim is `rgb(22 24 28 / 0.32)`.

**The Flat-By-Default Rule.** Surfaces are flat at rest.

## 5. The brand moment: the account sheet

`components/account-sheet/` holds the account screens' second column (/login, /login/code, /signup, /forgot, /reset, /welcome, /closed through `AuthShell`, from `lg` up). It is a drawing sheet with a title strip, as on the product's printed sheet (`app/(app)/outputs/sheet-frame.tsx`).

- **The figure** (`figure.ts`, pure, `check:account-sheet`): one round table set for ten (chairs, a floor-length cloth, plates, candles, a low flower arrangement), drawn through ONE camera whose tilt `k` goes from 1 (the plan) through 0 (the side elevation) to 0.5 (the isometric product). The solids are convex hulls painted back to front, in the Hairline style: a silhouette, one crease, plates filled with the ground colour, and one bright line at a time.
- **The tour** plays once per tab (about 11 seconds, a pure function of time): plan on blueprint blue → side elevation with its height dimension → the table stands up as the sheet turns from blue to white paper → details with four callouts → rest on the standing table. The title strip names each sheet as it comes, and its four numbered buttons are also the control.
- **At rest** the pointer turns the table a little on a spring. A second account screen in the same tab only lets the table stand up. Nothing loops.
- **Reduced motion:** no tour and no spring. The sheet rests on the standing table and the buttons switch views at once. The server draws the plan, so the sheet is whole before any script runs.
- **Performance:** React draws the SVG once; every frame is written to the DOM (path data, paint order, colours as CSS variables). That is the canvas's own rule (`.claude/rules/plan-canvas.md`).

The old brand surfaces (`.mesh`, `.mesh-soft`, `.glass`, `.grad-cta`, `.grain`) are retired. No screen wears them any more (2026-12-09: the landing opens on this same sheet, the dashboard's today card is flat deep blue, the presentation builder's header is an inset strip); the class names stay only as calm fallbacks — `.mesh` is flat deep blue, `.grad-cta` is ink. Never build on them. The landing page's hero is the account sheet itself (`app/page.tsx`), so a visitor sees the tour there and, at sign-in in the same tab, the table only stands up.

## 6. Components

### Buttons (`Button`)

`rounded-sm` (8px), weight 500, `transition-colors`, a slight give on press (`.press`). Heights: `sm` 36, `md` 44, `lg` 48.

- **Primary:** ink fill, white label, hover `ink-hover`. One per screen.
- **Soft:** accent tint with a deep-blue label and a soft hairline.
- **Outline:** white with a `control-line` edge and an ink label.
- **Ghost:** no fill; hover lifts to `inset`.
- **Danger:** muted at rest; on hover `alert-tint` with an `alert-ink` label.
- `icon` renders beside the label. There is no puck.
- **`buttonClass(variant, size, extra)`** gives a `<Link>`, an `<a>` or someone else's `<button>` the same look. Never hand-roll a CTA class string again (the old gradient pills were hand-rolled copies, one per screen).
- **A chosen chip or tag** (`ControlBar`'s filters, `TagToggle`) is `accent-wash` with `accent-deep` text and an `accent-line` edge, never a filled blue block: the one filled control on a screen is the ink button. Small selection marks (a check badge, today's date) stay solid accent.

### Inputs (`controlClassName`, `SearchInput`)

White fill, `control-line` edge (hover `control-line-hover`, focus `accent` plus the global 2px ring), `rounded-sm`, 40px (44px on the account screens). Placeholder `quiet`. An error states itself in words in `alert-ink`.

### Close button (`CloseButton`)

A neutral round puck: `bg-inset`, `ring-1 ring-border`, an `ink-soft` ✕, hover `bg-tray` and `ink`. Visible at rest.

### Cards

`rounded-md` (12px), white on the paper, hairline `border`, flat at rest, 24px padding on a content card. Never a card inside a card; use an inset well.

### Navigation

The sidebar, the top bar, the canvas shell, the quick bar, the end panel's groups and the catalog rail keep their geometry (`.claude/rules/ui-design-system.md`, `.claude/rules/studio-sketch.md`). They take the new values through the tokens. The expanded sidebar's wordmark is ink with a blue dot, and the caption under it is Hebrew (אולפן עיצוב אירועים, `text-xs text-muted`), not the old tracked "EVENT STUDIO".

### Signature: the canvas

The studio canvas is the one place the accent does real work: selection is outlined in `accent`, and the rest of the plan stays in ink and the product imagery. The canvas is pure white so a printed plan reads as paper.

## 7. Do's and Don'ts

### Do:
- **Do** keep the chrome in ink, paper and hairlines, and let the drawing or the product carry the colour.
- **Do** use one filled ink button per screen.
- **Do** set figures in Plex Mono and counts with `.nums`.
- **Do** design RTL-first with logical properties; Hebrew copy stays Hebrew.
- **Do** give every animation a reduced-motion state that is complete, not blank.

### Don't:
- **Don't** bring back a gradient, grain, glass, a glow or a coloured shadow.
- **Don't** make a button a pill, or put its icon in a puck.
- **Don't** use tracked capitals, eyebrows, middle-dot meta strings or decorative status dots.
- **Don't** set a heading at 700, or emphasise with italics.
- **Don't** use cream, sand or beige for the plane, or gold as a fill. Luxury here is the precision of the drawing.
- **Don't** build a generic SaaS dashboard, a dark developer terminal, a consumer-flashy page or a cluttered CRM.
- **Don't** use a coloured side-stripe border on cards, rows or alerts.
