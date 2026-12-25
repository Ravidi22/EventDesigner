// Shared base for text inputs / selects. Consumers append padding/width as needed.
// A field is a soft WELL (DESIGN.md "The Garden"): the inset ground, a hairline, 12px corners. The line
// darkens under the pointer; focused, the well opens to the card's ground and the line turns to ink
// (`.field-line` in app/globals.css draws the focus instead of the ring).
export const controlClassName =
  "field-line h-10 rounded-field border border-border bg-inset text-sm text-ink transition-colors hover:border-control-line-hover";

// A textarea: the same well, as tall as it needs.
export const boxedControlClassName =
  "field-line rounded-field border border-border bg-inset text-sm text-ink transition-colors hover:border-control-line-hover";

// Shared label style for a field with its input stacked below it (TextField, NumberField, and the
// ad hoc labeled inputs across the app before them).
export const fieldLabelClassName = "mb-1 block text-[13px] font-semibold text-ink-soft";

// The same label, beside its input instead of above it (a toolbar or inspector row). Identical
// size, weight and ink — only the margin differs, since the gap comes from the flex row. Every
// label in the component library goes through one of these two: they used to disagree about the
// weight (`font-medium` or not) and the colour (`text-ink-soft` or `text-muted`), so two controls
// standing side by side looked like two different systems.
export const inlineLabelClassName = "text-xs font-semibold text-ink-soft";
