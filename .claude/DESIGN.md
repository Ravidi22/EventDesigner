<!-- Baby Blue & Chocolate (2026-12-25, feat/2026-12-06-redesign). Replaces "The Garden" (greens and a peony, the
     same day), "Paper & Ink" (ivory, black ink, one plum; 2026-12-09) and the systems before them. The source of
     truth for values is app/globals.css (Tailwind v4 @theme); the token NAMES are the old systems' (accent,
     indigo-*, tint, wash) so every screen took the new values without an edit. `npm run check:theme` holds the
     contrast. -->
---
name: Eve
description: Cream page, baby-blue light, chocolate ink — and at night a clean deep-blue room where baby blue is the button.
colors:
  light: { bg: "#f8f1e7", surface: "#fffdf9", inset: "#fcf7f0", tray: "#e5ded4", border: "#d1cac0", ink: "#3b2418", ink-soft: "#56433a", muted: "#725e55", accent: "#6b412b", accent-wash: "#ecd9c5", cta: "#3b2418", on-cta: "#fbf3e8", hero: "#a4d0ff", on-hero: "#2e1b11" }
  dark: { bg: "#1a2f4c", surface: "#26426a", inset: "#20395b", tray: "#3a5780", border: "#415e88", ink: "#f8f1e7", ink-soft: "#e5ded4", muted: "#c8c2ba", accent: "#d3e7ff", accent-wash: "#34609a", cta: "#8ec5ff", on-cta: "#3b2418", hero: "#24446d", on-hero: "#fbf3e8" }
typography:
  ui: "Assistant — every Hebrew word; headlines 800, UI and body 400–700"
  figures: "Space Grotesk — numbers, measurements, Latin FIG captions; never running text"
  wordmark: "Urbanist 900 — the Eve. wordmark only"
rounded: { small: "8px (rounded-sm)", field: "12px (rounded-field)", control: "14px (rounded-md)", card: "22px (rounded-lg)", action: "999px (rounded-pill)" }
---

# Design System: Eve — Baby Blue & Chocolate

## 1. Overview

**Cream is the page, baby blue is the light, chocolate is what is written and what is pressed.** Three
things and no more, so a screen is recognised from across a room and the designer's own work — cloths,
flowers, photographs — is still the only thing on it with every colour.

1. **Chocolate points.** The primary action, the screen you are on and today's date are the same solid
   chocolate; at night all three are baby blue. The eye finds where it is before it reads.
2. **Cards lie on the page; they are not drawn on it.** No outlines on a card: its own tone, a soft warm
   shade, 22px corners. A line is for a division INSIDE a card.
3. **One picture.** The dashboard's day has a round window wreathed in flowers — sunset by day, dusk at
   night. It belongs to that card; nothing else in the app is decorated.
4. **Motion tells the product.** A sketch becomes a plan, a plan an event, day turns to night.

Anti-references (PRODUCT.md): the generic SaaS dashboard, the dark-mode terminal, consumer flash, the
cluttered CRM. Night is not a terminal: it is blue, and lit.

## 2. Colour

Night is the same names under `html[data-theme="dark"]` (app/globals.css).

| Role | Token | Day | Night |
| --- | --- | --- | --- |
| The page (`.page-ground` turns it baby blue at the foot) | `bg` | `#F8F1E7` | `#1A2F4C` |
| Card / panel | `surface` | `#FFFDF9` | `#26426A` |
| A well, a field at rest | `inset` | `#FCF7F0` | `#20395B` |
| Hover, a segmented rail | `tray` | `#E5DED4` | `#3A5780` |
| A division inside a card | `border`, `border-soft` | `#D1CAC0` | `#415E88` |
| Headlines, body | `ink`, `ink-soft` | `#3B2418`, `#56433A` | `#F8F1E7`, `#E5DED4` |
| Captions, meta | `muted`, `quiet` | `#725E55` | `#C8C2BA` |
| Drawing only, never text | `faint` | `#908980` | `#82A3D1` |
| **The primary action, where you are, today** | `cta` / `on-cta` | `#3B2418`, `#FBF3E8` | `#8EC5FF`, `#3B2418` |
| **The one lit surface** | `.hero-card` / `on-hero` | `#A4D0FF`, `#2E1B11` | `#24446D`, `#FBF3E8` |
| A link, an icon that acts | `accent` | `#6B412B` | `#D3E7FF` |
| A chosen chip, option or row | `accent-wash` + `accent-deep` | `#ECD9C5` | `#34609A` |
| **What is picked on a plan** | `accent` inside `.plan-ground` | deep blue `#1A5CAB` | apricot `#FFC98D` |

**The other hues** each name a kind of thing, never decoration: lilac (`magenta-*`) a delivery;
cornflower (`blush-*`) personal; amber (`warn-*`) time away, a warning; leaf (`success-*`) done, a site
visit; poppy (`alert-*`) a clash, an error, lateness.

### Named rules

- **Text uses the inks** (`ink`, `ink-soft`, `muted`, the semantic `*-ink`), never a fill.
- **A filled control is `bg-cta text-on-cta`**, never `bg-ink`: ink does not turn into baby blue
  at night. `bg-ink text-canvas` is left for a hint bubble over a drawing.
- **One hero a screen** (`.hero-card`): a second is a no.
- **One accented word per headline.**
- **No brown and no grey ground at night.** On navy they read as dirt (Ravid: "somthing is a bit off"). A
  tinted ground there is the room's blue leaning to the hue; the only warm things are the inks, the
  wordmark's dot, the window's flowers and what is picked on a plan.
- **An alert is ink and a glyph, with one tinted button** — never a full-width tinted band. A list of
  late events in red bands is a list nobody reads.
- **Hex goes through a token**, never `bg-[#…]`; never `bg-white` / `text-white`.
- **Change a value, run `npm run check:theme`**: every ink on every ground it is used on, 4.5:1, in all
  seven token sets and on every stop of the page, rail and hero gradients.

### The sets

Day and night; the **rail** (`.rail`: a sheet of baby blue by day, a lit blue at night — it re-declares the
tokens, so components inside it need no variant); the **plan** (`.plan-ground`, worn by PlanCanvas's svg and
underlay and by a catalog tile). By day only its ACCENT changes, to a deep blue: every wall and chair is a
chocolate line, so a chocolate selection ring says nothing. At night the hall is LIT — a mid-blue floor in a
darker room, walls in cream, so a black chair still shows, the picked item apricot; a line drawn there takes
its colour from a token, never a fixed near-black. The ITEMS keep their colours, so what is drawn ON one — a
crease, a petal's edge, a chair's shade — is `--color-item-ink`, and what is WRITTEN on one wears `.on-item`,
the day's inks; and **documents** (`.sheet`,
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
`shadow-lifted` a menu or popover (with its own border), `shadow-dialog`. The shade is chocolate, soft and
low by day; at night a card is told by its tone. The filled action alone stands off the page on a shade of its
own colour (`shadow-cta`). The values are per theme in `--elev-*`, because
Tailwind inlines a `shadow-*` token into its utility.

## 5. Components

- **The rail** — baby blue; the current screen is a chocolate row with cream type (at night a baby-blue row with
  chocolate type). Its foot is the gradient's far end, so only an `inset` card sits there.
- **The day's card** (`.hero-card`, app/(app)/dashboard/today-focus.tsx) — the events on `.hero-row` veils, the
  flower window in a slot of its own (`.hero-window`, components/art/today-window-day|night.svg), the next event
  on `.hero-ledge`. No word is ever set on the picture: a full day squeezes the slot and under 120px it is gone.
- **The header** — no card: the screen's name sits on the page, its one action at the far end.
- **`Button`** — a pill, 700. `primary` = `cta`; `outline` a 1.5px ink line; `soft` a `tray` pill;
  `ghost`; `danger`. `ArrowButton` is a screen's one way forward, 56px; `RoundButton` beside it.
- **Fields** (`controlClassName`) — a soft well, 12px corners; focused it opens to the card's ground
  and its line turns to ink (`.field-line` draws that instead of a ring).
- **Chips, `Segmented`** — chosen = `bg-accent-wash text-accent-deep`; at rest a 1px line.
- **Toggle** — `cta` when on. Close button, popover, menu, drawer, dialog: unchanged geometry.

## 6. The brand moments

- **The event films** (`components/event-film/`, 2026-12-26) — an event being made behind the landing page, sign-in,
  sign-up and /welcome, and over the first steps on the home page: hair-thin gold thread on ivory (by night pale gold on deep
  blue), cloth arriving along its own folds, then the lights rising like a dimmer. **Luxury is slow, thin and
  quiet**: nothing bounces, drops or pops, one movement at a time, no fades between pictures. Whole on a device's
  first visit, the lights alone after it. The form stands on `.film-card`, the one translucent surface there is.
- **Landing**: the same hall film edge to edge under the header (`components/landing-film.tsx`), the promise on
  `.film-card` over it; on a phone, a band and a sheet. Seen here, sign-in then only raises its lights. Under it the page is as wide as the window
  (2026-12-28): one gutter, no centred column, no cards; the product's own screens and sheets run to the edges.
- **The mark**: a chocolate "E." over two baby-blue waves under a cream sky — the waves were asked for by name and
  stay whatever the colours (`npm run brand:icons`, `brand:og`).

Motion: one curve, `cubic-bezier(.22,1,.36,1)` (`ease-fluid`); 160 ms a press · under 300 ms a state.

## 7. Do's and don'ts

**Do:** let one thing on a screen be solid chocolate; check every new surface in both themes; put a full page on
`.page-ground`, and a heading pinned over its list on `.page-ground .page-strip`.

**Don't:** outline a card; tint a whole band red; fill with `accent`; add grain, or glass anywhere but `.film-card`; add a second picture;
letter-space Hebrew; use Space Grotesk for words; put a pill on a card or a nav row.
