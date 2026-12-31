---
paths:
  - "app/**/*.tsx"
  - "components/**/*.tsx"
  - "e2e/flows/6-accessibility.spec.ts"
---

# Accessibility (WCAG 2.2 AA)

The long form: `docs/decisions/accessibility.md`, by the same titles.

- **The audit of the main flows (EVE-10, 2026-12-31).** `e2e/flows/6-accessibility.spec.ts` runs axe on the main screens; a new main screen joins its list.
- **A menu holds the focus.** The panel (`role="menu"`) is focused and names its row by `aria-activedescendant`; closing gives the focus back to the trigger. An Escape listener on `window` lets a `[role="menu"]` close first.
- **Errors speak.** A field's error is `<p id role="alert">` beside its `<label>`, never inside it, tied by `aria-describedby`; any line that appears after an action is `role="alert"`.
- **No button inside a button.** A row that opens and also has a "…" is two siblings. A list with actions on its rows is a `group` of buttons, not a `listbox`.
- **Every window and landmark has a name.** Every screen one `<h1>` and one `<main id="main">`; headings do not skip a level. A name holds the words that are seen on the control.
- **On a plan.** The `<svg>` is a `group`, its pieces are buttons (Enter picks, arrows step), and a focus ring takes the zoom from `--mm-px`.
- **A hidden file input is `hidden`, not `sr-only`.** Its button is the tab stop.
