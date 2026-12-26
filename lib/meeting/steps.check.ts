// npm run check:meeting — the self-check of ./steps.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { readFileSync } from "node:fs";
import { DEFAULT_FLOW, normalizeFlow, resumeIndex, toggleStep } from "./steps";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};
const flow = DEFAULT_FLOW; // details, start, hall, gallery, design, quote
assert(resumeIndex(flow, 3, null) === 3, "no ?stage: the furthest reached");
assert(resumeIndex(flow, 3, "hall") === 2, "?stage wins when it was reached");
assert(resumeIndex(flow, 3, "gallery") === 3, "?stage at the furthest");
assert(resumeIndex(flow, 1, "quote") === 1, "a stage not reached yet is not opened");
assert(resumeIndex(flow, 3, "nonsense") === 3, "an unknown id falls back");
assert(resumeIndex(["details", "design"], 4, "gallery") === 1, "a stage the flow dropped falls back, clamped");
assert(resumeIndex(flow, -2, "hall") === 0, "a negative step clamps to the first stage");
// סקיצת פתיחה: right after the details, in the default flow and wherever it is turned back on.
assert(flow[1] === "start", "the sketch pick follows the details");
assert(toggleStep(["details", "hall", "quote"], "start").join(",") === "details,start,hall,quote", "turned on, it lands right after the details");
// The optional 3D stage: off by default, and turned on it lands between the design and the quote.
assert(!flow.includes("scene"), "the 3D stage is not in the default flow");
const withScene = toggleStep(flow, "scene");
assert(withScene.join(",") === "details,start,hall,gallery,design,scene,quote", `turned on, it sits after the design (${withScene.join(",")})`);
assert(toggleStep(["details", "quote"], "scene").join(",") === "details,scene,quote", "…and before the quote in a short flow");
assert(toggleStep(withScene, "scene").join(",") === flow.join(","), "turned off, the flow is as it was");
assert(normalizeFlow(["details", "scene", "quote"]).join(",") === "details,scene,quote", "a saved flow holding it survives normalisation");
assert(resumeIndex(withScene, 6, "scene") === 5, "a meeting reopens on it by ?stage=scene");
assert(toggleStep(flow, "gallery").join(",") === "details,start,hall,design,quote" && toggleStep(["details", "start", "hall", "design", "quote"], "gallery").join(",") === flow.join(","), "the other stages still go back where they were");

// EVE-176: the quote stage carries the room one tab away (app/meeting/meeting-screen.tsx `QuoteStage`;
// docs/decisions/events-dashboard-settings.md, "The quote stage carries the room, one tab away"). Read
// from the source, because what breaks it is a rewrite that still renders: a tab rendered conditionally
// (the quote loses its page, scroll and zoom), a layer `display: none` (SheetStage's sizer collapses),
// the room mounted with the stage, or the viewer left running under the quote.
{
  const screen = readFileSync("app/meeting/meeting-screen.tsx", "utf8");
  const start = screen.indexOf("function QuoteStage(");
  assert(start >= 0, "meeting-screen.tsx has a QuoteStage");
  const stage = screen.slice(start, screen.indexOf("\n}\n", start));
  assert(/step\.id === "quote" && event && <QuoteStage /.test(screen), "the quote stage renders QuoteStage");
  assert(/<UnderlineTabs\b/.test(stage) && !/<Segmented\b/.test(stage), "its switch is UnderlineTabs (tabs switch what a panel shows), never a Segmented");
  assert(/\{\s*id: "room", label: "תלת־ממד"\s*\}/.test(screen) && /\{\s*id: "pages", label: "הצעת מחיר"\s*\}/.test(screen), "its two tabs are הצעת מחיר and תלת־ממד");
  assert(/^\s*<OutputsScreen frame="meeting" owner=\{owner\} \/>$/m.test(stage), "the quote is always rendered, never behind the tab");
  assert(/\{roomMounted && \(/.test(stage) && /if \(next === "room"\) setRoomMounted\(true\)/.test(stage), "the room mounts on its tab's first open, then stays (a latch)");
  assert(/<SceneScreen frame="meeting" hidden=\{tab !== "room"\} \/>/.test(stage), "the room is SceneScreen in the meeting frame, held (`hidden`) while the quote shows");
  assert(/inert=\{tab !== "pages"\}/.test(stage) && /inert=\{tab !== "room"\}/.test(stage) && /"invisible "/.test(stage), "the tab not chosen is invisible and inert");
  assert(!/(?<![-:\w])(hidden|display-none)(?![-\w=])/.test(stage.replace(/print:hidden|hidden=\{/g, "")), "no layer is taken out of the layout (`hidden` / display: none)");
  assert(/print:hidden/.test(stage) && /print:visible print:static/.test(stage), "a print is the quote's, whichever tab shows");
  const scene = readFileSync("app/(app)/scene/scene-screen.tsx", "utf8");
  assert(/hidden=\{exportOpen \|\| hidden\}/.test(scene), "SceneScreen's `hidden` reaches the viewer, beside the export dialog's");
  assert(/if \(hidden\) setPlaying\(false\)/.test(scene), "a tour playing when SceneScreen is hidden stops");
}
console.log("meeting steps: ok");
