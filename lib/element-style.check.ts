// npm run check:style — the self-check of ./element-style.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { resolveStyle, sharedStyle, withStyleChange, type ElementStyle, type StyleDefaults } from "./element-style";

// ponytail: self-check. Run: npm run check:style
const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const defaults: StyleDefaults = { fill: "#ffffff", stroke: "#1b1725", strokeWidth: 1.5 };

// No style at all: byte-identical to the caller's own defaults, in both modes — this is what
// guarantees old saved data (no `style` field) renders unchanged.
const bare = resolveStyle(undefined, "screen", defaults);
assert(bare.fill === "#ffffff" && bare.stroke === "#1b1725" && bare.strokeWidth === 1.5 && bare.dashArray.length === 0, "no style resolves to exactly the caller's defaults on screen");
const bareMono = resolveStyle(undefined, "monochrome", defaults);
assert(JSON.stringify(bareMono) === JSON.stringify(bare), "no style resolves identically in monochrome — there is nothing to collapse");

// Screen mode passes a custom colour straight through.
const colored = resolveStyle({ fill: "#c9a227", stroke: "#7a4b12", dash: "dashed" }, "screen", defaults);
assert(colored.fill === "#c9a227" && colored.stroke === "#7a4b12", "screen mode keeps the chosen colours");
assert(colored.dashArray[0] === 8 && colored.dashArray[1] === 4, "dashed resolves to its named pattern");

// Monochrome collapses colour but keeps width/dash — that's what has to carry the meaning once
// colour is gone.
const mono = resolveStyle({ fill: "#c9a227", stroke: "#7a4b12", strokeWidthPx: 3, dash: "dotted" }, "monochrome", defaults);
assert(mono.fill === "#ffffff" && mono.stroke === "#1b1725", "monochrome collapses any custom colour to ink-on-paper");
assert(mono.strokeWidth === 3 && mono.dashArray[0] === 1.5, "monochrome still carries the custom width and dash through");

// An element with no fill of its own (outline-only) stays unfilled even in monochrome.
const outlineOnly = resolveStyle({ stroke: "#7a4b12" }, "monochrome", { ...defaults, fill: "none" });
assert(outlineOnly.fill === "none", "an element with no fill of its own stays unfilled in monochrome");

// Partial style: unset sub-fields fall back to the caller's own defaults, not some global one.
const partial = resolveStyle({ stroke: "#7a4b12" }, "screen", defaults);
assert(
  partial.fill === "#ffffff" && partial.fillOpacity === 1 && partial.strokeOpacity === 1 && partial.strokeWidth === 1.5,
  "unset style fields fall back to the caller's own defaults",
);

// strokeOpacity passes through on screen, and collapses to fully opaque in monochrome — a print
// is opaque ink, so a translucent stroke wouldn't mean anything there.
const translucentStroke = resolveStyle({ stroke: "#7a4b12", strokeOpacity: 0.4 }, "screen", defaults);
assert(translucentStroke.strokeOpacity === 0.4, "screen mode keeps a custom stroke opacity");
const translucentMono = resolveStyle({ stroke: "#7a4b12", strokeOpacity: 0.4 }, "monochrome", defaults);
assert(translucentMono.strokeOpacity === 1, "monochrome always prints a fully opaque stroke");

// ── EVE-187: one field of a look changed, over one style or several ─────────────────────────────

const same = (a: ElementStyle | undefined, b: ElementStyle | undefined) => JSON.stringify(a) === JSON.stringify(b);

// A change lays its keys over the style and leaves every other key as it was; a key it takes away
// (undefined) is dropped, and a style left with nothing collapses to undefined (never a stored `{}`).
assert(same(withStyleChange({ fill: "#00aa00", stroke: "#003300" }, { fill: "#ff0000" }), { fill: "#ff0000", stroke: "#003300" }), "a fill change keeps the line");
assert(same(withStyleChange({ fill: "#0000aa", fillOpacity: 0.5, dash: "dashed" }, { dash: undefined }), { fill: "#0000aa", fillOpacity: 0.5 }), "a change to solid takes the dash away and keeps the rest");
assert(same(withStyleChange({ fill: "#0000aa", fillOpacity: 0.5, stroke: "#111111" }, { fill: undefined, fillOpacity: undefined }), { stroke: "#111111" }), "clearing the fill takes its opacity with it and keeps the line");
assert(withStyleChange({ fill: "#0000aa" }, { fill: undefined }) === undefined && withStyleChange(undefined, { dash: undefined }) === undefined, "a style left empty is undefined");
assert(same(withStyleChange(undefined, { stroke: "#222222" }), { stroke: "#222222" }), "a change onto no style is the change alone");
assert(same(withStyleChange({ fill: "#00aa00" }, { evil: "x", stroke: "#222222" } as unknown as ElementStyle), { fill: "#00aa00", stroke: "#222222" }), "a key no style has is left out of the change (EVE-197)");
{
  const own = { fill: "#00aa00" };
  withStyleChange(own, { fill: "#ff0000" });
  assert(own.fill === "#00aa00", "the style handed in is never written");
}

// What several styles show together: each key they all hold the same (absent on all counts), and
// the keys they differ on, absent on some included.
{
  const tent: ElementStyle = { fill: "#00aa00", stroke: "#003300", strokeWidthPx: 2 };
  const counter: ElementStyle = { fill: "#0000aa", fillOpacity: 0.5, stroke: "#003300", dash: "dashed" };
  const look = sharedStyle([tent, counter]);
  assert(same(look.style, { stroke: "#003300" }), `the shared keys show (got ${JSON.stringify(look.style)})`);
  assert([...look.mixed].sort().join() === ["dash", "fill", "fillOpacity", "strokeWidthPx"].sort().join(), `the rest are mixed (got ${[...look.mixed].join()})`);
  const one = sharedStyle([tent]);
  assert(same(one.style, tent) && one.mixed.size === 0, "one style is itself, nothing mixed");
  const none = sharedStyle([undefined, { fill: "#ffffff" }]);
  assert(none.style === undefined && none.mixed.has("fill") && none.mixed.size === 1, "an unstyled feature beside a filled one: the fill is mixed, nothing shared");
  const bare = sharedStyle([undefined, undefined]);
  assert(bare.style === undefined && bare.mixed.size === 0, "two unstyled features share the default look");
  assert(sharedStyle([]).style === undefined && sharedStyle([]).mixed.size === 0, "no styles: nothing");
}

console.log("element-style self-check passed");
