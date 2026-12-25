<!-- Paper & Ink (2026-12-09, feat/2026-12-06-redesign). Imported from the claude.ai/design project
     "עיצוב מחדש של כניסה לחשבון" — "Design Language.dc.html" (the language) and "Login Redesign.dc.html"
     (boards 1b and 2b, the sign-in). Replaces "The drawing sheet" (blueprint blue, Plex; 2026-12-06),
     which replaced "The Lit Studio" (violet mesh). Reconciled with app/globals.css (Next.js + Tailwind v4
     @theme). The token NAMES are the old systems' (accent, indigo-*, tint, wash) so every screen took the
     new values without an edit. -->
---
name: Eve
description: A drafting table — ivory paper, black ink, and one plum for the event's moment. Light and dark.
colors:
  light:
    paper (bg): "#f4f1eb"
    paper-2 (tray): "#ebe6dc"
    sheet (surface, canvas): "#fbf9f5"
    rule (border, control-line): "#cfc7ba"
    pencil (faint, control-line-hover): "#8a8378"
    ink-3 (muted): "#6b655b"
    ink-2 (ink-soft): "#5c564d"
    ink: "#1d1a16"
    plum (accent): "oklch(0.5 0.16 330)"
    plum-tint (accent-wash): "oklch(0.92 0.045 330)"
    gold: "oklch(0.78 0.11 80)"
    alert: "oklch(0.52 0.15 30)"
  dark:
    paper (bg, canvas): "#14120f"
    paper-2 (surface): "#1c1915"
    sheet (tray): "#24201b"
    rule (border, control-line): "#3a342d"
    pencil (faint): "#6f685e"
    ink-3 (muted): "#a39b8e"
    ink-2 (ink-soft): "#c9c1b4"
    ink: "#f2ede4"
    plum (accent): "oklch(0.74 0.11 330)"
    plum-tint (accent-wash): "oklch(0.30 0.05 330)"
    gold: "oklch(0.86 0.10 85)"
    alert: "oklch(0.72 0.14 30)"
typography:
  ui: "Assistant — every Hebrew word; headlines 800, UI and body 400–700"
  figures: "Space Grotesk — numbers, measurements, Latin FIG captions; never running text"
  wordmark: "Urbanist 900 — the Eve. wordmark only"
rounded:
  sheet: "0 (rounded-none) — a page, a sheet"
  card: "6px (rounded-md, rounded-lg) — a card, an illustration"
  small: "4px (rounded-sm) — a menu row, a swatch"
  action: "999px (rounded-full, rounded-pill) — actions and chips only"
---

# Design System: Eve — Paper & Ink

## 1. Overview

**A drafting table: ivory paper and black ink.** The interface is as quiet as a blank sheet, and the
one colour allowed to stand out is the **plum** — the event's moment. Three principles, from the
design project:

1. **Paper, not a screen.** Warm grounds, lines instead of boxes. A field is an underline, not a frame.
2. **Ink for the action, plum for the moment.** The primary action is always ink. The plum marks one
   word, a link or a dot — never a surface, save the one plum sheet (below).
3. **Motion tells the product.** No animation for decoration. Every movement shows a sketch becoming
   a plan, and a plan becoming an event.

Anti-references (PRODUCT.md): the generic SaaS dashboard, the dark-mode terminal, consumer flash, the
cluttered CRM. The dark theme is NOT a terminal: it is the same paper turned over, warm, with the same
roles.

## 2. Colour

**Dark is the light one turned over, not another world.** The same token names and roles; only the
values change (`[data-theme="dark"]` in app/globals.css). The plum lightens in the dark to keep its
contrast.

| Role | Token | Light | Dark |
| --- | --- | --- | --- |
| The page | `bg` | paper `#F4F1EB` | `#14120F` |
| Card / panel | `surface` | sheet `#FBF9F5` | paper-2 `#1C1915` |
| Plan surface, text on ink | `canvas` | sheet `#FBF9F5` | `#14120F` |
| A well inside a card | `inset` | paper | `#181612` |
| Frames, illustrations, hover | `tray` | paper-2 `#EBE6DC` | sheet `#24201B` |
| Field lines, dividers | `border`, `control-line` | rule `#CFC7BA` | `#3A342D` |
| Drawing only, never text | `faint` | pencil `#8A8378` | `#6F685E` |
| Captions, meta | `muted`, `quiet` | ink-3 `#6B655B` (5.3:1) | `#A39B8E` (7.4:1) |
| Body text, labels | `ink-soft` | ink-2 `#5C564D` (6.6:1) | `#C9C1B4` (11:1) |
| Headlines, the primary action | `ink` | `#1D1A16` (15:1) | `#F2EDE4` (17:1) |
| The accent: a word, a link, a dot | `accent` | plum `oklch(.50 .16 330)` | `oklch(.74 .11 330)` |
| A selection, a chosen chip | `accent-wash` | plum-tint `oklch(.92 .045 330)` | `oklch(.30 .05 330)` |
| Light, in illustrations only | `gold` | `oklch(.78 .11 80)` | `oklch(.86 .10 85)` |
| Error | `alert`, `alert-ink` | `oklch(.52 .15 30)` | `oklch(.72 .14 30)` |

`on-ink`, `on-ink-soft`, `on-ink-accent` are text on the always-dark ink sheet (`.mesh`, a dark photo)
and do not turn with the theme.

### Named rules

- **The plum is a surface once a screen, and only as `plum-sheet`.** No `bg-accent` fill behind words:
  a filled control is ink; a chosen chip, option or row is `bg-accent-wash text-accent-deep`. A dot,
  a 2px underline, a scan line, a progress tick may be plum. The one exception is the plum SHEET
  (`bg-plum-sheet text-on-plum`): the dashboard's today card (2026-12-10, Ravid), deeper in the dark
  (`oklch(.37 .085 330)`) so its paper type holds in both themes. A second one on a screen is a no.
- **The light plum is as loud as the dark one.** 2026-12-10, Ravid: the first light plum
  (`oklch(.45 .11)`) read as a muddy near-ink and its wash vanished, so the light theme looked as if it
  had less plum than the dark. The light accent is `.50 .16` (5.8:1 on paper) and the wash `.92 .045`
  — change one theme's plum and look at both.
- **One plum word per headline.** A big headline carries at most one plum word, on its own line when
  it is the sign-in's.
- **Text always uses the inks** (`ink`, `ink-soft`, `muted`, the semantic `*-ink`), never a fill.
- **Hex goes through a token**, never `bg-[#…]`.

### Light islands

Some things are paper whatever the room's lights are: **the plan canvas** (every catalog picture is
coloured for a sheet — PlanCanvas sets `data-theme="light"` on its svg and underlay) and **documents**
(`.sheet`, `.quote-page`, and `.paper` on any other preview of a printed thing — the settings
letterhead and branding previews). In the dark they are light sheets on the dark desk. Printing turns
the whole page light (the theme script's `beforeprint`).

### The theme

`lib/theme/` — a cookie `eve-theme` = `light | dark | system` (default system), per DEVICE, read by an
inline script in `<head>` (lib/theme/script.ts) before the first paint. `ThemeToggle` (the sidebar's
profile card, the account screens) flips paper ↔ ink; `ThemeField` (/settings › פרופיל וכניסה) offers
the third choice, "לפי המכשיר". A component that draws differently in the dark reads `useTheme()`.

- **The lights turn from the control that was pressed.** `setThemeChoice(choice, from)` opens the new
  theme as a circle from `from` (a view transition). No element, no API or reduced motion: at once.
- **`ThemePicker`** (components/theme-picker.tsx) is the full choice, one hall by day and by evening,
  each drawn in its own `data-theme` island. /welcome's last step and `ThemeField` both use it.
- The browser's bar (`theme-color`), native controls (`color-scheme`) and the other open tabs follow.
- `npm run check:theme` holds it: the light island equals `@theme`, the dark answers every colour,
  and every text colour passes AA on its grounds in both. A new colour gets both values there.

## 3. Typography

| Step | Size / line / weight | Use |
| --- | --- | --- |
| `text-display-xl` | 68 / 0.98 / 800 | the sign-in's one headline, the landing's |
| `text-display` | 46 / 1.05 / 800 | an account screen's headline, a big brand moment |
| `text-h1` | 32 / 1.15 / 700 | a page header |
| `text-h2` | 22 / 1.3 / 700 | a section or panel header |
| `text-lede` | 17 / 1.55 / 400 | a page's intro line |
| `text-body` | 16 / 1.6 / 400 | running text |
| label | 13 / 1.4 / 600 (`fieldLabelClassName`) | a field's label |
| `.fig` | Space Grotesk 11 / 500 / +3px | `FIG. 02 — THE EVENT`, `1:100` — Latin only, `dir="ltr"` |

`.font-display` is Assistant 700; the display steps add `font-extrabold`. **Hebrew never takes
letter-spacing**; the 3px track is for Latin in Space Grotesk only. Counts, dimensions and prices are
`.nums` (tabular).

## 4. Space, lines, corners

Spacing steps 4 · 8 · 12 · 16 · 24 · 36 · 52 · 80: icon↔text 4, label↔field 8, buttons in a row 12,
title↔paragraph 16, field↔field 24, between groups 36, a page's vertical margin 52, horizontal 80.

Lines: **1.5px ink** — the focus line, a chapter's opening rule; **1.5px rule** — a field at rest;
**1px rule** — a row divider.

Corners: **0** sheets and pages · **6** cards and illustrations · **999** actions only (buttons,
chips, segmented rails, round icon buttons). Never a pill on a card, a nav row or a panel.

**No shadows in the interface.** Depth comes from lines and layers of paper; the shadow is kept for
the 3D illustration. The `shadow-*` tokens are 1px rule rings, so every floating card, popover and
document sheet is held by a line.

## 5. Components

- **`Button`** (components/button.tsx) — a pill, weight 700. `primary` is ink with the paper colour
  for its label (in the dark: light ink, dark label). `outline` a 1.5px ink line; `soft` a step of
  paper (`bg-tray`); `ghost`; `danger` (alert ink on hover). `buttonClass()` for a Link.
- **`ArrowButton`** — the screen's one way forward, 56px: the ink pill with a paper puck at its start
  holding the arrow that points onward (left). `running` sends the arrow out and back while it works.
  The account screens' submit.
- **`RoundButton`** — a 56px round action with a 1.5px rule (Google beside "כניסה").
- **Fields** (`controlClassName`) — an underline: 1.5px rule, pencil on hover, ink when focused
  (`.field-line` draws the focus instead of a ring). A textarea is `boxedControlClassName`, a 6px box.
  The account screens' `Field` is 44px, 17px text, the label 13/600 in ink-2, an error in alert ink
  under an alert line.
- **Chips and tags** — pills; chosen = `bg-accent-wash text-accent-deep`; at rest a 1px rule.
- **`Segmented`** — a pill rail; the chosen option the plum wash.
- **Toggle** — ink when on, rule when off.
- **Close button, popover, menu, drawer, dialog** — unchanged geometry; held by a rule (no shadow).

## 6. The brand moment: the sign-in

`AuthShell` (components/auth-shell.tsx) is every account screen: the form column on the paper (the
wordmark and the theme toggle; the headline with its plum word; the form; the other door at the
foot) beside the drawing — `components/auth-art/`:

- **Light — board 1b, "מסקיצה לאירוע"** (`sketch-to-event.tsx`): a hall drawn in pencil, then the same
  hall dressed wiped in over it from the reading edge with a plum scan line. FIG. 01 / FIG. 02 under
  the frame. CSS only (`ev-*` keyframes), a 10 s loop.
- **Dark — board 2b, the live hall** (`hall-scene.tsx`): a garden hall with an apse draws itself in
  pencil, fills in, and the camera tilts into 3D — walls and columns rise, flowers bloom, strings of
  light come on — while counters read seats, arrangements and bulbs. The pointer moves the camera.
  Imperative SVG + CSS 3D, one `requestAnimationFrame` loop, 16 s.

Both stop on the finished picture under reduced motion. The landing's first screen shows the same
drawing.

**/welcome is the same moment, answering back** (`welcome-sheet.tsx`): one hall read as a venue's empty
plan, a studio's dressed one or a supplier's pieces. The title block fills with the name as it is typed,
the last step lights it by day or evening, and opening the business opens its doors. On a phone the
sheet is a band over the form (`AuthShell`'s `band`).

Motion: one curve, `cubic-bezier(.22,1,.36,1)` (`ease-fluid`); 160 ms a press · 320 ms a state · 720 ms
a page.

## 7. Do's and don'ts

**Do:** ink for the action; plum for one word, a link, a dot; underline fields; a rule where a shadow
used to be; keep the plan and documents paper; check every new surface in both themes.

**Don't:** fill anything with plum but the one plum sheet; add a shadow, gradient, glow, grain or glass (`.mesh`, `.glass`,
`.grad-cta`, `.grain` are retired fallbacks); letter-space Hebrew; use Space Grotesk for words; put a
pill on a card or a nav row; hard-code a hex in a className; draw something white with `bg-white` —
use `bg-canvas` / `bg-surface` so it turns with the theme.
