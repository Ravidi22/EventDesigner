// Shared base for text inputs / selects. Consumers append padding/width as needed.
// Paper & Ink (DESIGN.md): a field is a LINE, not a frame — a 1.5px rule under the value, on the
// paper itself, that turns to pencil under the pointer and to ink when focused (`.field-line` in
// app/globals.css draws the focus instead of the ring). A multi-line field is the exception: a box
// you write in, `boxedControlClassName`.
export const controlClassName =
  "field-line h-10 rounded-none border-0 border-b-[1.5px] border-control-line bg-transparent text-sm text-ink transition-colors hover:border-control-line-hover";

// A textarea: several lines need a page edge on both sides, so it is a 6px box of the same rule.
export const boxedControlClassName =
  "field-line rounded-md border-[1.5px] border-control-line bg-transparent text-sm text-ink transition-colors hover:border-control-line-hover";

// Shared label style for a field with its input stacked below it (TextField, NumberField, and the
// ad hoc labeled inputs across the app before them).
export const fieldLabelClassName = "mb-1 block text-[13px] font-semibold text-ink-soft";

// The same label, beside its input instead of above it (a toolbar or inspector row). Identical
// size, weight and ink — only the margin differs, since the gap comes from the flex row. Every
// label in the component library goes through one of these two: they used to disagree about the
// weight (`font-medium` or not) and the colour (`text-ink-soft` or `text-muted`), so two controls
// standing side by side looked like two different systems.
export const inlineLabelClassName = "text-xs font-semibold text-ink-soft";
