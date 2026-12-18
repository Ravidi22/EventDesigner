// npm run check:tooltip — the self-check of ./tooltip-place.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { placeTooltip } from "./tooltip-place";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

const viewport = { w: 1000, h: 800 };
const size = { w: 100, h: 30 };
const button = { x: 480, y: 400, w: 40, h: 40 }; // centre (500, 420), mid-window

// On top, centred, `gap` above the anchor.
const top = placeTooltip({ anchor: button, size, viewport, side: "top", rtl: true });
assert(top.side === "top" && top.x === 450 && top.y === 400 - 8 - 30, "top: centred over the anchor, 8px above it");

const bottom = placeTooltip({ anchor: button, size, viewport, side: "bottom", rtl: true });
assert(bottom.side === "bottom" && bottom.y === 400 + 40 + 8, "bottom: 8px under the anchor");

// start / end are LOGICAL: in RTL, start is the right edge; in LTR the left one.
const rtlStart = placeTooltip({ anchor: button, size, viewport, side: "start", rtl: true });
assert(rtlStart.side === "right" && rtlStart.x === 480 + 40 + 8, "RTL: start is to the right of the anchor");
const rtlEnd = placeTooltip({ anchor: button, size, viewport, side: "end", rtl: true });
assert(rtlEnd.side === "left" && rtlEnd.x === 480 - 8 - 100, "RTL: end is to the left of the anchor");
const ltrStart = placeTooltip({ anchor: button, size, viewport, side: "start", rtl: false });
assert(ltrStart.side === "left", "LTR: start is to the left");
assert(rtlStart.y === 420 - 15, "a side tooltip is centred on the anchor's height");

// Flips when the wanted side has no room and the opposite has.
const nearTop = placeTooltip({ anchor: { x: 480, y: 10, w: 40, h: 40 }, size, viewport, side: "top", rtl: true });
assert(nearTop.side === "bottom" && nearTop.y === 10 + 40 + 8, "an icon at the top edge opens downward");
const nearBottom = placeTooltip({ anchor: { x: 480, y: 760, w: 40, h: 30 }, size, viewport, side: "bottom", rtl: true });
assert(nearBottom.side === "top", "an icon at the bottom edge opens upward");
const nearRight = placeTooltip({ anchor: { x: 940, y: 400, w: 40, h: 40 }, size, viewport, side: "start", rtl: true });
assert(nearRight.side === "left", "start (right, in RTL) flips to the left at the right edge");

// Never leaves the window: clamped along the other axis, margin 8.
const cornerLeft = placeTooltip({ anchor: { x: 0, y: 400, w: 20, h: 20 }, size, viewport, side: "top", rtl: true });
assert(cornerLeft.x === 8, "clamped to the left margin");
const cornerRight = placeTooltip({ anchor: { x: 980, y: 400, w: 20, h: 20 }, size, viewport, side: "top", rtl: true });
assert(cornerRight.x === 1000 - 100 - 8, "clamped to the right margin");

// No room either way: the preferred side is kept and the bubble is clamped, never NaN or off-screen.
const cramped = placeTooltip({ anchor: { x: 100, y: 20, w: 40, h: 40 }, size, viewport: { w: 1000, h: 70 }, side: "top", rtl: true });
assert(cramped.side === "top" && cramped.y >= 8 && Number.isFinite(cramped.x), "no room on either side keeps the side and stays on screen");

// A bubble wider than the window pins to the margin instead of going negative.
const wide = placeTooltip({ anchor: { x: 10, y: 400, w: 20, h: 20 }, size: { w: 500, h: 30 }, viewport: { w: 300, h: 800 }, side: "top", rtl: true });
assert(wide.x === 8, "a bubble wider than the window pins to the start margin");

console.log("tooltip-place: all checks pass");
