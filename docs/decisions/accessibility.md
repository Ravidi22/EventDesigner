# Accessibility - the long form

The record behind `.claude/rules/accessibility.md`: each rule under the same bold title, with its reasoning and how it broke.

- **The audit of the main flows (EVE-10, 2026-12-31).** About forty screens (public, studio, supplier, venue owner) and about 150 pop-ups were gone through with axe (WCAG 2.2 AA) and by keyboard alone, in light, dark and at a phone's width. What a machine can see is now held by `e2e/flows/6-accessibility.spec.ts`. What it cannot see, and nobody has tried yet: a real screen reader (NVDA, VoiceOver) and a real phone. Known limits: drawing walls, dragging on a plan and turning the 3D room need a pointer; a table's button on the plan is named in words while the figures drawn on it are "1" and "0/12", so axe's `label-content-name-mismatch` is off in the flow.

- **A menu holds the focus.** The focus used to stay on the trigger, with `aria-activedescendant` on it: a button may not carry that for a menu, so a screen reader announced that the menu opened and then nothing as the arrows moved. Now the panel takes the focus and choosing, Escape and Tab give it back. The studio listens for Escape on `window` to put down an armed item, and it used to take the key before the menu did; it now ignores one from inside a `[role="menu"]`.

- **Errors speak.** Text and number fields kept the error inside the `<label>`, so the field's NAME became "label + error" and nothing announced the error itself. It is a sibling with `role="alert"` now, and the field points at it.

- **No button inside a button.** The catalog rail's row was a button round its own "…" button, and the venue switcher was a listbox whose venues could not be reached by keyboard at all. A nested control is skipped or read as one by a screen reader.

- **Every window and landmark has a name.** Ten dialogs opened as "dialog" and nothing more, and the client's dead link and the empty presentation had no `<main>` or `<h1>`. A visible word that is missing from the accessible name breaks voice control ("click 3D"), hence "3D - תלת־ממד של X". The skip link (דילוג לתוכן) is the first tab stop of the shell.

- **On a plan.** The plan was `role="img"`, which hides everything inside it, although its tables are buttons. The focus outline is drawn in the plan's millimetres, so 2px was a hair of 0.03px: `PlanCanvas` sets `--mm-px` (the settled zoom) on its world group and `app/globals.css` multiplies the ring by it. Enter on a piece is a click on it. Space is left to the plan's hand (`lib/keyboard.ts`).

- **A hidden file input is `hidden`, not `sr-only`.** An `sr-only` input is still a tab stop, with no name and no visible ring. The button that opens it is the control.

- **Contrast.** The night's `--color-muted` and `--color-quiet` were 4.47:1 on an accent tint, and the caption ink of the documents' three directions was under 4.5:1; all pass now. `check:theme` holds the app's pairs.
