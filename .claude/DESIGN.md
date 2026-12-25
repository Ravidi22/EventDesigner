<!-- The Garden (2026-12-25, feat/2026-12-06-redesign). Replaces "Paper & Ink" (ivory, black ink, one plum;
     2026-12-09), which replaced "The drawing sheet" and "The Lit Studio". The source of truth for values is
     app/globals.css (Tailwind v4 @theme); the token NAMES are the old systems' (accent, indigo-*, tint, wash)
     so every screen took the new values without an edit. `npm run check:theme` holds the contrast. -->
---
name: Eve
description: A garden by day and the same garden at night — foliage is the structure, blooms are what happens.
colors:
  light: { bg: "#e6eee3", surface: "#fcfef9", inset: "#f0f5ec", tray: "#dce7d8", border: "#cfdcca", ink: "#0d2b20", ink-soft: "#35503f", muted: "#4d6456", accent: "#b3125b", accent-wash: "#ffd0e3", cta: "#0d2b20", peony: "#ffb3d2", hero: "#0f5b41", rail: "#0d3b2b" }
  dark: { bg: "#06140e", surface: "#0f281c", inset: "#0b2016", tray: "#1a3c2c", border: "#24493a", ink: "#f3faef", ink-soft: "#c6d9cc", muted: "#9ab5a6", accent: "#ff9fc8", accent-wash: "#5a2440", cta: "#ffa9cd", peony: "#ffb3d2", hero: "#0f5b41" }
typography:
  ui: "Assistant — every Hebrew word; headlines 800, UI and body 400–700"
  figures: "Space Grotesk — numbers, measurements, Latin FIG captions; never running text"
  wordmark: "Urbanist 900 — the Eve. wordmark only"
rounded: { small: "8px (rounded-sm)", field: "12px (rounded-field)", control: "14px (rounded-md)", card: "22px (rounded-lg)", action: "999px (rounded-pill)" }
---

# Design System: Eve — The Garden

## 1. Overview

**Foliage is the structure; blooms are what happens.** Everything that holds the work — the page, the
rail, the ink, the primary action — is a green. Everything that happens on it — the screen you are on,
the chosen chip, today, an event — is a flower. Colour therefore always means something, and the app
looks like the thing it makes.

1. **Green holds, peony points.** One peony row in the rail, one hero on the dashboard, one headline
   word: the eye finds where it is before it reads.
2. **Cards lie on the garden; they are not drawn on it.** No outlines on a card: its own tone, a soft
   green shade, 22px corners. A line is for a division INSIDE a card.
3. **The designer's work is the picture.** Where a surface has room, it shows the event's own drawing
   (the dashboard's hero draws tonight's hall) — never an illustration standing in for it.
4. **Motion tells the product.** A sketch becomes a plan, a plan an event, day turns to night.

Anti-references (PRODUCT.md): the generic SaaS dashboard, the dark-mode terminal, consumer flash, the
cluttered CRM. Night is not a terminal: it is green, and lit.

## 2. Colour

Night is the same names under `html[data-theme="dark"]` (app/globals.css).

| Role | Token | Day | Night |
| --- | --- | --- | --- |
| The page | `bg` | pale leaf `#E6EEE3` | `#06140E` |
| Card / panel | `surface` | `#FCFEF9` | `#0F281C` |
| A well, a field at rest | `inset` | `#F0F5EC` | `#0B2016` |
| Hover, a segmented rail | `tray` | `#DCE7D8` | `#1A3C2C` |
| A division inside a card | `border`, `border-soft` | `#CFDCCA` | `#24493A` |
| Headlines, body | `ink`, `ink-soft` | `#0D2B20`, `#35503F` | `#F3FAEF`, `#C6D9CC` |
| Captions, meta | `muted`, `quiet` | `#4D6456` | `#9AB5A6` |
| Drawing only, never text | `faint` | `#7D9584` | `#668775` |
| **The primary action** | `cta` / `on-cta` | deep leaf | **peony** |
| **Where you are** (rail row, today) | `peony` / `on-peony` | `#FFB3D2` | `#FFB3D2` |
| **The one lit surface** | `.hero-card` / `on-hero` | leaf gradient | the same |
| A link, an icon that acts | `accent` | `#B3125B` | `#FF9FC8` |
| A chosen chip, option or row | `accent-wash` + `accent-deep` | `#FFD0E3` | `#5A2440` |

**The blooms** — each names a kind of thing, never decoration: peony an event and what is chosen;
lilac (`magenta-*`) a delivery; cornflower (`blush-*`) personal; marigold (`warn-*`) time away, a
warning; leaf (`success-*`) done, a site visit; poppy (`alert-*`) a clash, an error, lateness.

### Named rules

- **Text uses the inks** (`ink`, `ink-soft`, `muted`, the semantic `*-ink`), never a fill.
- **A filled control is `bg-cta text-on-cta`**, never `bg-ink`: ink does not turn into a flower at
  night. `bg-ink text-canvas` is left for a hint bubble over a drawing.
- **One hero a screen** (`.hero-card`): a second is a no.
- **One peony word per headline.**
- **An alert is ink and a glyph, with one tinted button** — never a full-width tinted band. A list of
  late events in red bands is a list nobody reads.
- **Hex goes through a token**, never `bg-[#…]`; never `bg-white` / `text-white`.
- **Change a value, run `npm run check:theme`**: every ink on every ground it is used on, 4.5:1, in all
  six token sets.

### The six sets

Day and night; the **rail** (`.rail`, bottle green in both, so components inside it need no variant);
the **plan at night** (`.plan-ground`: the hall is LIT — a mid-green floor in a darker garden, walls in
cream, so a black chair still shows. PlanCanvas's svg and underlay, and a catalog tile, wear it; a line
drawn there takes its colour from a token, never a fixed near-black. The ITEMS keep their colours, so
what is drawn ON one — a crease, a petal's edge, a chair's shade — is `--color-item-ink`, and what is
WRITTEN on one wears `.on-item`, the day's inks); and **documents** (`.sheet`,
`.quote-page`, `.paper`, and `[data-theme="light"]` on a part of a page — ivory paper and black ink in
both themes, B&W-legible). Printing turns the page light.

### The theme

`lib/theme/` — a cookie `eve-theme` = `light | dark | system` (default system), per DEVICE, read by an
inline script in `<head>` before the first paint. `ThemeToggle` (the rail's profile card, the account
screens) flips it, `ThemeField` (/settings › פרופיל וכניסה) offers "לפי המכשיר". The change is one
320 ms crossfade of the page (a view transition; none under reduced motion).

## 3. Typography

| Step | Size / line / weight | Use |
| --- | --- | --- |
| `text-display-xl` | 68 / 0.98 / 800 | the sign-in's one headline, the landing's |
| `text-display` | 46 / 1.05 / 800 | an account screen's headline |
| `text-title` | 38 / 1.1 / 800 | the screen's name, on the page itself |
| `text-h1` | 32 / 1.15 / 700 | a header inside a page |
| `text-h2` | 22 / 1.3 / 700 | a section or card header |
| `text-lede` · `text-body` | 17 / 1.55 · 16 / 1.6 | an intro line · running text |
| label | 13 / 1.4 / 600 (`fieldLabelClassName`) | a field's label |
| `.fig` | Space Grotesk 11 / 500 / +3px | Latin only, `dir="ltr"` |

**Hebrew never takes letter-spacing.** Counts, dimensions and prices are `.nums` (tabular).

## 4. Space, corners, depth

Spacing 4 · 8 · 12 · 16 · 24 · 36 · 52 · 80.

Corners: **8** a swatch, a menu row · **12** a field · **14** a menu, popover, nav row, tile inside a
card · **22** a card, panel, dialog · **999** actions and chips only.

Depth: `card` (the utility: surface, 22px's companion, `--elev-card`), `shadow-floating` a puck,
`shadow-lifted` a menu or popover (with its own border), `shadow-dialog`. The shade is GREEN, soft and
low by day; at night a card is told by its tone. The values are per theme in `--elev-*`, because
Tailwind inlines a `shadow-*` token into its utility.

## 5. Components

- **The rail** — bottle green in both themes; the current screen is a peony row with leaf-dark type.
- **The header** — no card: the screen's name sits on the page, its one action at the far end.
- **`Button`** — a pill, 700. `primary` = `cta`; `outline` a 1.5px ink line; `soft` a `tray` pill;
  `ghost`; `danger`. `ArrowButton` is a screen's one way forward, 56px; `RoundButton` beside it.
- **Fields** (`controlClassName`) — a soft well, 12px corners; focused it opens to the card's ground
  and its line turns to ink (`.field-line` draws that instead of a ring).
- **Chips, `Segmented`** — chosen = `bg-accent-wash text-accent-deep`; at rest a 1px line.
- **Toggle** — `cta` when on. Close button, popover, menu, drawer, dialog: unchanged geometry.

## 6. The brand moments

- **Sign-in and landing**: `components/auth-art/` — by day the pencil hall dressed behind a peony scan
  line (CSS, 10 s); by night the garden hall that draws itself, tilts, blooms and lights (16 s). Both
  stop on the finished picture under reduced motion.
- **The dashboard's hero** (`dashboard/today-plan.tsx`): tonight's hall from the event's own document,
  every table in its cloth with its flowers, coming up one after another.
- **The mark**: a cream E and a peony dot on the rail's green (`npm run brand:icons`, `brand:og`).

Motion: one curve, `cubic-bezier(.22,1,.36,1)` (`ease-fluid`); 160 ms a press · under 300 ms a state.

## 7. Do's and don'ts

**Do:** let one thing on a screen be a flower; show the event's drawing where there is room; check
every new surface in both themes.

**Don't:** outline a card; tint a whole band red; fill with `accent`; add glow, grain or glass;
letter-space Hebrew; use Space Grotesk for words; put a pill on a card or a nav row.
