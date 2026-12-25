// npm run check:colour-writes — the self-check of ./colour-writes.ts (EVE-167): on /halls, a drag in
// the colour picker is ONE undo step, in every colour field.
//
// Two halves.
//   1. A drag, replayed. The picker's own sequence (components/colour-picker.tsx: `onLive` on every
//      move of the square or the hue bar, one `onCommit` at the end) goes through each field's writer
//      and `colourWrites` / `styleWrites` into the writes /halls hands its fields (`structureWrites`,
//      `zoneWrites`, built over the plan's history) and the real history rules under them
//      (`stackAfter` and `gestureOpenAfter`, lib/studio/use-history.ts, which the hook itself runs).
//      One Ctrl+Z must give back the colour from before the drag, and two drags are two steps. A
//      multi-selection's look writes only the field that changed, onto each feature's own style
//      (EVE-187).
//   2. The wiring, read off the syntax tree. Every colour control in a /halls file
//      (app/(app)/halls/**, components/venue-*.tsx) carries its live path, and no other file /halls
//      renders hosts one without it (nor a native colour input). On master before this round, this
//      half named all five controls (halls-selection.tsx's look group, door colour and rim tint,
//      led-panel.tsx, zone-dialog.tsx). And the hosts only PASS the factories' writes through: what
//      halls-screen builds is `structureWrites(hist, settleWalls)` / `zoneWrites(hist, …)`, every
//      field spreads `colourWrites` / `styleWrites` over `writes` itself, and nothing in a host
//      builds three ways of its own (PR #129's review: six mutations of the screen's mapping passed
//      the first version of this check). The scan and the pins are shared with the studio's check
//      (lib/colour/control-wiring.ts, EVE-186).
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { buildShape, declaredShapes, filesUnder, handedOnAsWrites, hostPins, reachedFrom, readSource as read, unwired, type PinRules } from "@/lib/colour/control-wiring";
import { gestureOpenAfter, stackAfter, type HistoryOp, type Stack } from "@/lib/studio/use-history";
import { sharedStyle, withStyleChange, type ElementStyle, type StyleChange } from "@/lib/element-style";
import { doorLookOf } from "./door-look";
import { ledColour, LED_COLOUR } from "./led";
import { emptyStructure, type StructureEntrance, type StructureFeature, type VenueStructure } from "./structure";
import type { Zone } from "./zone";
import {
  colourWrites,
  doorColourWrite,
  featuresStyleWrite,
  ledColourWrite,
  rimStyleWrite,
  structureWrites,
  styleWrites,
  zoneStyleWrite,
  zoneWrites,
  type PlanHistory,
} from "./colour-writes";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── 1. A drag, replayed ──────────────────────────────────────────────────────────────────────────

/** /halls' plan state, as far as the writes reach (halls-screen's PlanState). */
type Plan = { venueId: string; structure: VenueStructure; zones: Zone[] };

/** halls-screen's `settleWalls`, as a counter: every frame of a structure edit must pass through it,
 *  so what follows the walls is re-laid inside the drag's own entry. */
let settled = 0;
const SETTLE_WALLS = (_before: VenueStructure, after: VenueStructure) => {
  settled++;
  return after;
};

/** The venue's history as the hook keeps it: the stack and whether a gesture is open, moved by the
 *  hook's own two rules, and its three writers as halls-screen hands them to the factories. `writes`
 *  is what the selection bar gets (`structureWrites`), `zone(id)` what the zone dialog gets. */
function history(structure: VenueStructure, zones: Zone[] = []) {
  let stack: Stack<Plan> = { past: [], present: { venueId: "v", structure, zones }, future: [] };
  let open = false;
  const run = (op: HistoryOp<Plan>) => {
    stack = stackAfter(stack, op, open);
    open = gestureOpenAfter(op.type);
  };
  const hist: PlanHistory<Plan> = {
    set: (next) => run({ type: "set", next }),
    amend: (next) => run({ type: "amend", next }),
    commit: () => run({ type: "commit" }),
  };
  return {
    writes: structureWrites(hist, SETTLE_WALLS),
    zone: (id: string) => zoneWrites(hist, id),
    undo: () => run({ type: "undo" }),
    redo: () => run({ type: "redo" }),
    get present() {
      return stack.present.structure;
    },
    get zones() {
      return stack.present.zones;
    },
    get steps() {
      return stack.past.length;
    },
  };
}

/** What the picker sends for one drag across its square: every move live, then ONE commit. */
const hexes = (n: number) => Array.from({ length: n }, (_, i) => "#" + (0x102030 + i * 0x010203).toString(16).padStart(6, "0"));
const DRAG = hexes(30);
const LAST = DRAG[DRAG.length - 1];
function drag(field: { onLive: (hex: string) => void; onCommit: () => void }, moves: readonly string[] = DRAG) {
  for (const h of moves) field.onLive(h);
  field.onCommit();
}

const door: StructureEntrance = { id: "d", wallId: "w", distanceMm: 1500, widthMm: 900, swingInward: true, doubleDoor: false, colour: "#aa0000" };
const stage: StructureFeature = { id: "st", kind: "stage", label: "במה", x: 3000, y: 3000, widthMm: 4000, depthMm: 2000, heightMm: 600, shape: "rect", rotationDeg: 0, style: { fill: "#00aa00", stroke: "#003300" } };
const bar: StructureFeature = { id: "bar", kind: "bar", label: "בר", x: 8000, y: 3000, widthMm: 3000, depthMm: 800, heightMm: 1100, shape: "rect", rotationDeg: 0, style: { fill: "#0000aa" } };
const pool: StructureFeature = { id: "pool", kind: "pool", label: "בריכה", x: 5000, y: 8000, widthMm: 6000, depthMm: 3000, heightMm: 0, shape: "rect", rotationDeg: 0, rim: { widthMm: 450, material: "deck", raisedMm: 150, style: { fill: "#cccccc" } } };
const led: StructureFeature = { id: "led", kind: "led", label: "לד", x: 5000, y: 500, widthMm: 4000, depthMm: 40, heightMm: 0, shape: "rect", rotationDeg: 0, led: { rail: { type: "run", a: { x: 3000, y: 500 }, b: { x: 7000, y: 500 }, heightMm: 2400 }, colour: LED_COLOUR } };
const plan: VenueStructure = { ...emptyStructure(), entrances: [door], features: [stage, bar, pool, led] };

const doorColour = (s: VenueStructure) => doorLookOf(s.entrances.find((e) => e.id === "d")!).colour;
const feature = (s: VenueStructure, id: string) => s.features.find((f) => f.id === id)!;
assert(doorColour(plan) === "#aa0000" && ledColour(led) === LED_COLOUR, "the plan the drags start from");

// The door's "צבע" (a ColorField): one drag, one step; one Ctrl+Z, the colour from before it. Every
// frame went through the walls' settler.
{
  const h = history(plan);
  const before = settled;
  drag(colourWrites(h.writes, doorColourWrite("d")));
  assert(settled - before === DRAG.length, `every frame of the drag is settled with the walls (${settled - before} of ${DRAG.length})`);
  assert(doorColour(h.present) === LAST, "the door wears the drag's last colour");
  assert(h.steps === 1, `a door colour drag is ONE undo step (got ${h.steps})`);
  h.undo();
  assert(doorColour(h.present) === "#aa0000", "one Ctrl+Z gives the door back the colour from before the drag");
  h.redo();
  assert(doorColour(h.present) === LAST, "and Ctrl+Y puts the drag's colour back");
}

// A feature's "מראה" (StyleFields: its moves are `onLiveChange` of the whole style, as StyleFields
// builds it from the style it was rendered with), the fill and then the line.
{
  const h = history(plan);
  const field = styleWrites(h.writes, featuresStyleWrite(["st"]));
  const look = (key: "fill" | "stroke") => ({ onLive: (hex: string) => field.onLiveChange({ ...feature(h.present, "st").style, [key]: hex }, { [key]: hex }), onCommit: field.onCommit });
  drag(look("fill"));
  assert(feature(h.present, "st").style?.fill === LAST && h.steps === 1, "a fill drag is one step");
  drag(look("stroke"), hexes(12));
  assert(h.steps === 2, "a second drag, after the first settled, is a step of its own, not folded into it");
  h.undo();
  assert(feature(h.present, "st").style?.stroke === "#003300" && feature(h.present, "st").style?.fill === LAST, "one Ctrl+Z takes back the line drag alone");
  h.undo();
  assert(feature(h.present, "st").style?.fill === "#00aa00", "the next takes back the fill drag");
}

// Several features at once (the multi-selection's "מראה"): one drag, one step, all of them back.
{
  const h = history(plan);
  const field = styleWrites(h.writes, featuresStyleWrite(["st", "bar"]));
  drag({ onLive: (hex) => field.onLiveChange({ ...stage.style, fill: hex }, { fill: hex }), onCommit: field.onCommit });
  assert(feature(h.present, "bar").style?.fill === LAST && feature(h.present, "st").style?.fill === LAST && h.steps === 1, "a drag over a multi-selection is one step for all");
  h.undo();
  assert(feature(h.present, "st").style?.fill === "#00aa00" && feature(h.present, "bar").style?.fill === "#0000aa", "one Ctrl+Z gives each its own colour back");
}

// EVE-187: a MIXED selection, one field changed. A tent (green fill, dark line 2 px wide) and a
// counter (blue fill at half, a dashed line in the same dark) selected together. The bar shows what
// they share (`sharedStyle`) and each change is StyleFields' own (`withStyleChange` over what it
// shows, the change beside it). Only the field that changed is written, onto each feature's OWN
// style: before this the bar wrote the first feature's whole style to every one, so a fill changed
// on a stage and a bar gave the bar the stage's outline and opacity too.
{
  const tent: StructureFeature = { ...stage, id: "tent", style: { fill: "#00aa00", stroke: "#003300", strokeWidthPx: 2 } };
  const counter: StructureFeature = { ...bar, id: "counter", style: { fill: "#0000aa", fillOpacity: 0.5, stroke: "#003300", dash: "dashed" } };
  const ids = ["tent", "counter"];
  const h = history({ ...plan, features: [...plan.features, tent, counter] });
  const look = () => sharedStyle(ids.map((id) => feature(h.present, id).style));
  const field = styleWrites(h.writes, featuresStyleWrite(ids));
  // What StyleFields sends for one edit of the field: the style it shows with the change laid over
  // it, and the change.
  const edit = (to: (style: ElementStyle | undefined, change: StyleChange) => void, change: StyleChange) => to(withStyleChange(look().style, change), change);
  const styleOf = (id: string) => JSON.stringify(feature(h.present, id).style);
  const was = { tent: styleOf("tent"), counter: styleOf("counter"), others: JSON.stringify(plan.features.map((f) => feature(h.present, f.id))) };
  assert(look().mixed.has("fill") && look().mixed.has("fillOpacity") && look().mixed.has("dash") && look().mixed.has("strokeWidthPx") && look().style?.stroke === "#003300", "the look of the mixed selection: the line colour shared, the rest mixed");

  // A fill dragged: ONE step, the fill on both, every other field each one's own.
  drag({ onLive: (hex) => edit(field.onLiveChange, { fill: hex }), onCommit: field.onCommit });
  assert(h.steps === 1, `a fill drag over a mixed selection is one step (got ${h.steps})`);
  assert(styleOf("tent") === JSON.stringify({ fill: LAST, stroke: "#003300", strokeWidthPx: 2 }), `the tent takes the fill and keeps its own line (got ${styleOf("tent")})`);
  assert(styleOf("counter") === JSON.stringify({ fill: LAST, fillOpacity: 0.5, stroke: "#003300", dash: "dashed" }), `the counter takes the fill and keeps its own opacity and dash, never the tent's width (got ${styleOf("counter")})`);
  assert(look().style?.fill === LAST && !look().mixed.has("fill") && look().mixed.has("fillOpacity"), "after it the fill shows shared and the opacity still mixed");
  h.undo();
  assert(styleOf("tent") === was.tent && styleOf("counter") === was.counter, "one Ctrl+Z gives each its own whole style back");
  h.redo();

  // A line colour picked (one `onChange`): the line alone, on both.
  edit(field.onChange, { stroke: "#123456" });
  assert(h.steps === 2 && feature(h.present, "tent").style?.stroke === "#123456" && feature(h.present, "counter").style?.stroke === "#123456", "a line pick reaches both, as a step");
  assert(feature(h.present, "tent").style?.strokeWidthPx === 2 && feature(h.present, "counter").style?.dash === "dashed" && feature(h.present, "counter").style?.fillOpacity === 0.5, "and nothing else moves");

  // The mixed opacity typed once squares both to it; the mixed dash set to solid takes the dash
  // away from the one that had it; a width typed reaches both.
  edit(field.onChange, { fillOpacity: 0.8 });
  edit(field.onChange, { dash: undefined });
  edit(field.onChange, { strokeWidthPx: 3 });
  assert(styleOf("tent") === JSON.stringify({ fill: LAST, stroke: "#123456", strokeWidthPx: 3, fillOpacity: 0.8 }), `the tent after three fields (got ${styleOf("tent")})`);
  assert(styleOf("counter") === JSON.stringify({ fill: LAST, fillOpacity: 0.8, stroke: "#123456", strokeWidthPx: 3 }), `the counter after three fields (got ${styleOf("counter")})`);
  assert(look().mixed.size === 0, "now the two look the same in every field");

  // The fill's ✕ takes the colour and its opacity, and leaves the line.
  edit(field.onChange, { fill: undefined, fillOpacity: undefined });
  assert(styleOf("tent") === JSON.stringify({ stroke: "#123456", strokeWidthPx: 3 }) && styleOf("counter") === JSON.stringify({ stroke: "#123456", strokeWidthPx: 3 }), "the ✕ clears the fill on both and keeps their line");
  assert(h.steps === 6, `a drag, a pick, three fields and a clear: six steps (got ${h.steps})`);
  assert(JSON.stringify(plan.features.map((f) => feature(h.present, f.id))) === was.others, "the features outside the selection are untouched");
}

// A pool's rim tint (StyleFields fillOnly over rimPatch): the rim keeps its width and material.
{
  const h = history(plan);
  const field = styleWrites(h.writes, rimStyleWrite("pool"));
  drag({ onLive: (hex) => field.onLiveChange({ fill: hex }), onCommit: field.onCommit });
  const rim = feature(h.present, "pool").rim;
  assert(rim?.style?.fill === LAST && rim.widthMm === 450 && rim.material === "deck" && rim.raisedMm === 150 && h.steps === 1, "a rim tint drag is one step and leaves the rim as it was");
  h.undo();
  assert(feature(h.present, "pool").rim?.style?.fill === "#cccccc", "one Ctrl+Z gives the rim its tint back");
}

// The LED strip's "צבע אחר" (a ColourPopover).
{
  const h = history(plan);
  drag(colourWrites(h.writes, ledColourWrite("led")));
  assert(ledColour(feature(h.present, "led")) === LAST && h.steps === 1, "an LED colour drag is one step");
  h.undo();
  assert(ledColour(feature(h.present, "led")) === LED_COLOUR, "one Ctrl+Z gives the strip its colour back");
}

// A zone's tint and frame in its dialog: the dialog's patches through `zoneWrites`, over the zone
// list. Two drags are two steps; the other zone is never touched.
{
  const zone = { id: "z", name: "אולם", kind: "hall", style: { fill: "#eeeeee" } } as unknown as Zone;
  const other = { id: "o", name: "גן", kind: "garden", style: { fill: "#00ff00" } } as unknown as Zone;
  const h = history(plan, [zone, other]);
  const z = () => h.zones.find((x) => x.id === "z")!;
  const field = styleWrites<ElementStyle | undefined, Partial<Zone>>(h.zone("z"), zoneStyleWrite);
  drag({ onLive: (hex) => field.onLiveChange({ ...z().style, fill: hex }), onCommit: field.onCommit });
  assert(z().style?.fill === LAST && h.steps === 1, "a zone tint drag is one step");
  drag({ onLive: (hex) => field.onLiveChange({ ...z().style, stroke: hex }), onCommit: field.onCommit }, hexes(9));
  assert(h.steps === 2, "a frame drag after the tint drag settled is a step of its own");
  assert(h.zones.find((x) => x.id === "o")!.style?.fill === "#00ff00", "the other zone is untouched");
  h.undo();
  assert(z().style?.fill === LAST && z().style?.stroke === undefined, "one Ctrl+Z takes back the frame drag alone");
  h.undo();
  assert(z().style?.fill === "#eeeeee", "the next gives the zone its tint back");
}

// The plan's own edits through the same factory (halls-screen's `editStructure` is `writes.apply`):
// a discrete edit is a step, settled with the walls too.
{
  const h = history(plan);
  const before = settled;
  h.writes.apply((s) => ({ ...s, features: s.features.filter((f) => f.id !== "bar") }));
  assert(h.steps === 1 && settled - before === 1 && !h.present.features.some((f) => f.id === "bar"), "a discrete edit is one step, settled with the walls");
}

// One-shot picks (a name, a swatch, a typed hex) stay a step each, and never fold into a drag.
{
  const h = history(plan);
  const field = colourWrites(h.writes, doorColourWrite("d"));
  field.onChange("#111111");
  drag(field);
  field.onChange("#222222");
  assert(h.steps === 3 && doorColour(h.present) === "#222222", "pick, drag, pick: three steps");
  h.undo();
  assert(doorColour(h.present) === LAST, "Ctrl+Z takes back the last pick alone");
  h.undo();
  assert(doorColour(h.present) === "#111111", "the next takes back the whole drag, back to the pick before it");
}

// A press on the square without moving (one live frame, then the commit) and an arrow-key run (a live
// frame per key, the commit on keyup) are one step each too.
{
  const h = history(plan);
  const field = colourWrites(h.writes, doorColourWrite("d"));
  drag(field, ["#445566"]);
  drag(field, hexes(5));
  assert(h.steps === 2, "a press and a key run are a step each");
}

// The control: the wiring this round replaced. With `onChange` alone, the picker sends every move to
// it (`(onLive ?? onChange)` in ColourBody), and the same drag is thirty steps that one Ctrl+Z does
// not take back. If this ever stops failing, the replay above proves nothing.
{
  const h = history(plan);
  const old = colourWrites(h.writes, doorColourWrite("d"));
  drag({ onLive: old.onChange, onCommit: () => {} });
  assert(h.steps === DRAG.length, "the old wiring: every move a step");
  h.undo();
  assert(doorColour(h.present) !== "#aa0000", "the old wiring: one Ctrl+Z is still mid-drag (the bug EVE-167 fixes)");
}

// ── 2. The wiring ─────────────────────────────────────────────────────────────────────────────────

// The canary: the scan finds exactly what it is written to find.
assert(unwired("x.tsx", `<ColorField label="צבע" value={v} onChange={(c) => setLook({ colour: c })} onClear={clear} />`).length === 1, "canary: a ColorField with onChange alone is unwired");
assert(unwired("x.tsx", `<ColorField label="צבע" value={v} onChange={f} onLive={g} />`).length === 1, "canary: a live path with no commit is unwired");
assert(unwired("x.tsx", `<ColorField label="צבע" {...colourWrites(writes, w)} onClear={clear} />`).length === 0, "canary: colourWrites wires a ColorField");
assert(unwired("x.tsx", `<StyleFields style={s} {...colourWrites(writes, w)} />`).length === 1, "canary: a StyleFields takes styleWrites, not colourWrites");
assert(unwired("x.tsx", `<StyleFields style={s} onChange={f} onLiveChange={g} onCommit={h} />`).length === 0, "canary: StyleFields with its own live pair is wired");
assert(unwired("x.tsx", `<ColourPopover label="x" value={v} onChange={f} onLive={g} onCommit={h}><Swatch /></ColourPopover>`).length === 0, "canary: a ColourPopover with its pair is wired");
assert(unwired("x.tsx", `<div>{a && <SwatchField value={v} onChange={f} label="x" />}</div>`).length === 1, "canary: a SwatchField with onChange alone is unwired");
assert(unwired("x.tsx", `<ColorField label="x" value={v} onChange={f} onLive={f} onCommit={h} />`).length === 1, "canary: onChange passed again as the live prop is no live path");
assert(unwired("x.tsx", `<ColorField label="x" value={v} onChange={f} onLive={g} onCommit={() => {}} />`).length === 1, "canary: an empty commit is no live path");
assert(unwired("x.tsx", `<StyleFields style={s} onChange={f} onLiveChange={undefined} onCommit={h} />`).length === 1, "canary: an undefined live prop is no live path");
assert(unwired("x.tsx", `<input type="color" value={v} onChange={f} />`).length === 1 && unwired("x.tsx", `<Swatchy type={"color"} />`).length === 1, "canary: a native colour input is refused, whatever the tag");

const HALLS_DIR = "app/(app)/halls";
const HOSTS = [...filesUnder(HALLS_DIR).filter((f) => f.endsWith(".tsx")), ...readdirSync(join(process.cwd(), "components")).filter((n) => /^venue-.*\.tsx$/.test(n)).map((n) => `components/${n}`)];
assert(HOSTS.includes(`${HALLS_DIR}/halls-selection.tsx`) && HOSTS.includes(`${HALLS_DIR}/zone-dialog.tsx`) && HOSTS.includes(`${HALLS_DIR}/led-panel.tsx`), "the scan reads the /halls files");

const hostFindings = HOSTS.flatMap((rel) => unwired(rel, read(rel)));
assert(hostFindings.length === 0, `every /halls colour control goes through colourWrites / styleWrites (or its own live pair), so a drag is one undo step; unwired:\n  ${hostFindings.join("\n  ")}`);

// The hosts only PASS the factories' writes through (PR #129's review). Which history call a frame
// makes is decided in `structureWrites` / `zoneWrites`, which the replay above drives; a host may
// only build them from the plan's history and hand them on (`hostPins`, lib/colour/control-wiring.ts).
// On /halls a `writes` handed on is `writes`, halls-screen's `planWrites`, or `zoneWrites(hist, …)`,
// and `planWrites` is `structureWrites(hist, settleWalls)`.
const PLAN_WRITES = "useMemo(() => structureWrites(hist, settleWalls), [hist])";
const HALLS_PINS: PinRules = {
  passes: (t) => t === "writes" || t === "planWrites" || /^zoneWrites\(hist, [^{}]*\)$/.test(t),
  built: { name: "planWrites", init: PLAN_WRITES },
};
const pins = (rel: string, text: string) => hostPins(rel, text, HALLS_PINS);

// The canaries: each way the six mutations of the review come back is refused.
assert(pins("x.tsx", `const a = { ...planWrites, live: planWrites.apply };`).length === 1, "pin canary: a hand-made live");
assert(pins("x.tsx", `<ZoneDialog writes={{ ...zoneWrites(hist, id), settle: () => {} }} />`).length === 2, "pin canary: a zone dialog handed a hand-made settle");
assert(pins("x.tsx", `<StyleFields {...styleWrites({ ...writes, live: onChange }, w)} />`).length === 2, "pin canary: styleWrites over a hand-made object");
assert(pins("x.tsx", `const planWrites = useMemo(() => structureWrites({ ...hist, amend: hist.set }, settleWalls), [hist]);`).length === 1, "pin canary: planWrites over another history");
assert(pins("x.tsx", `const props = { writes: { apply, live: apply, settle: () => {} } };`).length === 3, "pin canary: selection props with writes of their own");
assert(pins("x.tsx", `<ZoneDialog writes={zoneWrites(hist, z?.id ?? "")} /><Bar writes={writes} />`).length === 0, "pin canary: the factories' writes handed on");
assert(pins("x.tsx", `<ColorField label="x" value={v} onChange={(c) => apply(w(c))} onLive={(c) => apply(w(c)) } onCommit={settle} />`).length === 1, "pin canary: a control in a host wired by a pair of its own, not the spread (EVE-186)");
assert(pins("x.tsx", `const writes = { ...planWrites, live: planWrites.apply }; <StyleFields {...styleWrites(writes, w)} />`).length === 2, "pin canary: a local writes that bends the factory's");
assert(pins("x.tsx", `const writes = mine(); <StyleFields {...styleWrites(writes, w)} />`).length === 1, "pin canary: a local writes of its own, spread");

// The pins pin what the writes DO, not how a line is spelled (EVE-189): somebody else's object with a
// `live` or a `settle`, a `writes` that is not colour writes, and the factory's build laid out
// differently all pass.
assert(pins("x.tsx", `const cam = { live: true }; const t = { settle: 300 };`).length === 0, "pin canary: an object with a live or a settle that is not writes passes");
assert(pins("x.tsx", `function f() { const writes = rows.filter(Boolean); return writes.length; }`).length === 0, "pin canary: a variable named writes that is not colour writes passes");
assert(pins("x.tsx", `const writes = planWrites; <StyleFields {...styleWrites(writes, w)} />`).length === 0, "pin canary: a local writes that IS the factory's passes");
assert(pins("x.tsx", `const planWrites = useMemo(\n  () =>\n    structureWrites(hist, settleWalls),\n  [hist],\n);`).length === 0 && pins("x.tsx", `const planWrites = structureWrites(hist, settleWalls);`).length === 0, "pin canary: planWrites laid out on several lines, or without the memo, is the same build");
assert(buildShape("useMemo(() => designWrites({ update: setHistory, gesture: gestureOpen, tidy: prunePerches }), [])") === buildShape("designWrites({\n  tidy: prunePerches,\n  gesture: gestureOpen,\n  update: setHistory,\n})"), "pin canary: an object's keys in another order are the same build");

const pinFindings = HOSTS.flatMap((rel) => pins(rel, read(rel)));
assert(pinFindings.length === 0, `a /halls host builds or bends the colour writes instead of passing the factories' through:\n  ${pinFindings.join("\n  ")}`);
const SCREEN = `${HALLS_DIR}/halls-screen.tsx`;
const screen = read(SCREEN);
const handed = handedOnAsWrites(SCREEN, screen);
assert(
  (declaredShapes(SCREEN, screen).get("planWrites") ?? []).includes(buildShape(PLAN_WRITES)) && handed.includes("planWrites") && handed.some((t) => /^zoneWrites\(hist, /.test(t)),
  "halls-screen builds the bar's writes and the zone dialog's from the factories, and hands them on",
);

// The rest of what /halls renders: every module the page reaches (imports, re-exports, `import()`),
// read for a colour control that is not wired. One that hosts one is a /halls colour field too.
const seen = reachedFrom(`${HALLS_DIR}/page.tsx`);
assert(seen.has(`${HALLS_DIR}/halls-selection.tsx`) && seen.has("components/style-fields.tsx") && seen.has("components/colour-picker.tsx"), "the walk reaches the bar and the colour components from the page");
const rendered = [...seen].filter((rel) => rel.endsWith(".tsx") && !HOSTS.includes(rel) && !/\.check\.tsx$/.test(rel));
const renderedFindings = rendered.flatMap((rel) => unwired(rel, read(rel)));
assert(renderedFindings.length === 0, `a module /halls renders hosts a colour control with no live path (add it to the hosts and wire it):\n  ${renderedFindings.join("\n  ")}`);

console.log(`colour-writes: ok (a drag is one step in every field; ${HOSTS.length} /halls files and ${rendered.length} modules it renders read)`);
