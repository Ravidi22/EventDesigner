// npm run check:colour-writes — the self-check of ./colour-writes.ts (EVE-167): on /halls, a drag in
// the colour picker is ONE undo step, in every colour field.
//
// Two halves.
//   1. A drag, replayed. The picker's own sequence (components/colour-picker.tsx: `onLive` on every
//      move of the square or the hue bar, one `onCommit` at the end) goes through each field's writer
//      and `colourWrites` / `styleWrites` into the real history rules (`stackAfter` and
//      `gestureOpenAfter`, lib/studio/use-history.ts, which the hook itself runs). One Ctrl+Z must
//      give back the colour from before the drag.
//   2. The wiring, read off the syntax tree. Every colour control in a /halls file
//      (app/(app)/halls/**, components/venue-*.tsx) carries its live path, and no other file /halls
//      renders hosts one without it. On master before this round, this half named all five controls
//      (halls-selection.tsx's look group, door colour and rim tint, led-panel.tsx, zone-dialog.tsx).
import ts from "typescript";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { gestureOpenAfter, stackAfter, type HistoryOp, type Stack } from "@/lib/studio/use-history";
import type { ElementStyle } from "@/lib/element-style";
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
  styleWrites,
  zoneStyleWrite,
  type PlanWrites,
} from "./colour-writes";

const assert = (c: boolean, m: string) => {
  if (!c) throw new Error("FAIL: " + m);
};

// ── 1. A drag, replayed ──────────────────────────────────────────────────────────────────────────

/** The venue's history as the hook keeps it: the stack and whether a gesture is open, moved by the
 *  hook's own two rules. `writes` is what halls-screen hands the bar: set, amend, commit. */
function history<T>(present: T) {
  let stack: Stack<T> = { past: [], present, future: [] };
  let open = false;
  const run = (op: HistoryOp<T>) => {
    stack = stackAfter(stack, op, open);
    open = gestureOpenAfter(op.type);
  };
  const writes: PlanWrites<(p: T) => T> = {
    apply: (fn) => run({ type: "set", next: fn }),
    live: (fn) => run({ type: "amend", next: fn }),
    settle: () => run({ type: "commit" }),
  };
  return {
    writes,
    undo: () => run({ type: "undo" }),
    redo: () => run({ type: "redo" }),
    get present() {
      return stack.present;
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

// The door's "צבע" (a ColorField): one drag, one step; one Ctrl+Z, the colour from before it.
{
  const h = history(plan);
  drag(colourWrites(h.writes, doorColourWrite("d")));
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
  const look = (key: "fill" | "stroke") => ({ onLive: (hex: string) => field.onLiveChange({ ...feature(h.present, "st").style, [key]: hex }), onCommit: field.onCommit });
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
  drag({ onLive: (hex) => field.onLiveChange({ ...stage.style, fill: hex }), onCommit: field.onCommit });
  assert(feature(h.present, "bar").style?.fill === LAST && feature(h.present, "st").style?.fill === LAST && h.steps === 1, "a drag over a multi-selection is one step for all");
  h.undo();
  assert(feature(h.present, "st").style?.fill === "#00aa00" && feature(h.present, "bar").style?.fill === "#0000aa", "one Ctrl+Z gives each its own colour back");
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

// A zone's tint in its dialog: the dialog's patches, through halls-screen's patchZone (set) and
// patchZoneLive (amend), over the zone list.
{
  const zone = { id: "z", name: "אולם", kind: "hall", style: { fill: "#eeeeee" } } as unknown as Zone;
  const h = history<Zone[]>([zone]);
  const patch = (fn: (p: (zs: Zone[]) => Zone[]) => void) => (pz: Partial<Zone>) => fn((zs) => zs.map((z) => (z.id === "z" ? { ...z, ...pz } : z)));
  const field = styleWrites<ElementStyle | undefined, Partial<Zone>>({ apply: patch(h.writes.apply), live: patch(h.writes.live), settle: h.writes.settle }, zoneStyleWrite);
  drag({ onLive: (hex) => field.onLiveChange({ fill: hex }), onCommit: field.onCommit });
  assert(h.present[0].style?.fill === LAST && h.steps === 1, "a zone tint drag is one step");
  h.undo();
  assert(h.present[0].style?.fill === "#eeeeee", "one Ctrl+Z gives the zone its tint back");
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

/** Each colour control, and the prop that is its live path (with `onCommit`), or null where it has
 *  none: a /halls colour is a ColorField, a ColourPopover or a StyleFields, never one of those. */
const CONTROLS: Record<string, { live: string; via: string } | null> = {
  ColorField: { live: "onLive", via: "colourWrites" },
  ColourPopover: { live: "onLive", via: "colourWrites" },
  ColourPicker: { live: "onLive", via: "colourWrites" },
  StyleFields: { live: "onLiveChange", via: "styleWrites" },
  SwatchField: null,
  BorderFields: null,
};

/** A colour control in `text` that is not wired to the live path, as "file:line <Tag>". */
function unwired(rel: string, text: string): string[] {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sf);
      if (tag in CONTROLS) {
        const spec = CONTROLS[tag];
        const names = new Set<string>();
        const spreads: string[] = [];
        for (const a of node.attributes.properties) {
          if (ts.isJsxAttribute(a)) names.add(a.name.getText(sf));
          else if (ts.isCallExpression(a.expression)) spreads.push(a.expression.expression.getText(sf));
        }
        const ok = !!spec && ((names.has(spec.live) && names.has("onCommit")) || spreads.includes(spec.via));
        if (!ok) out.push(`${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1} <${tag}>`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

// The canary: the scan finds exactly what it is written to find.
assert(unwired("x.tsx", `<ColorField label="צבע" value={v} onChange={(c) => setLook({ colour: c })} onClear={clear} />`).length === 1, "canary: a ColorField with onChange alone is unwired");
assert(unwired("x.tsx", `<ColorField label="צבע" value={v} onChange={f} onLive={g} />`).length === 1, "canary: a live path with no commit is unwired");
assert(unwired("x.tsx", `<ColorField label="צבע" {...colourWrites(writes, w)} onClear={clear} />`).length === 0, "canary: colourWrites wires a ColorField");
assert(unwired("x.tsx", `<StyleFields style={s} {...colourWrites(writes, w)} />`).length === 1, "canary: a StyleFields takes styleWrites, not colourWrites");
assert(unwired("x.tsx", `<StyleFields style={s} onChange={f} onLiveChange={g} onCommit={h} />`).length === 0, "canary: StyleFields with its own live pair is wired");
assert(unwired("x.tsx", `<ColourPopover label="x" value={v} onChange={f} onLive={g} onCommit={h}><Swatch /></ColourPopover>`).length === 0, "canary: a ColourPopover with its pair is wired");
assert(unwired("x.tsx", `<div>{a && <SwatchField value={v} onChange={f} label="x" />}</div>`).length === 1, "canary: a SwatchField has no live path at all");

const ROOT = process.cwd();
const filesUnder = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = posix.join(dir, name);
    return statSync(join(ROOT, rel)).isDirectory() ? filesUnder(rel) : [rel];
  });
const HALLS_DIR = "app/(app)/halls";
const HOSTS = [...filesUnder(HALLS_DIR).filter((f) => f.endsWith(".tsx")), ...readdirSync(join(ROOT, "components")).filter((n) => /^venue-.*\.tsx$/.test(n)).map((n) => `components/${n}`)];
assert(HOSTS.includes(`${HALLS_DIR}/halls-selection.tsx`) && HOSTS.includes(`${HALLS_DIR}/zone-dialog.tsx`) && HOSTS.includes(`${HALLS_DIR}/led-panel.tsx`), "the scan reads the /halls files");

const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const hostFindings = HOSTS.flatMap((rel) => unwired(rel, read(rel)));
assert(hostFindings.length === 0, `every /halls colour control goes through colourWrites / styleWrites (or its own live pair), so a drag is one undo step; unwired:\n  ${hostFindings.join("\n  ")}`);

// The rest of what /halls renders: every module the page reaches (imports, re-exports, `import()`),
// read for a colour control that is not wired. One that hosts one is a /halls colour field too.
// swatch-field.tsx is read past: /halls takes its `Swatch` and never its SwatchField, which the
// host scan above refuses on /halls.
const PASSED = new Set(["components/swatch-field.tsx"]);
function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? spec.slice(2) : spec.startsWith(".") ? posix.normalize(posix.join(posix.dirname(from), spec)) : null;
  if (base === null) return null;
  for (const c of [base, `${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`]) {
    if (/\.tsx?$/.test(c) && existsSync(join(ROOT, c)) && statSync(join(ROOT, c)).isFile()) return c;
  }
  return null;
}
const SPEC = /(?:^|[\s;])(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
const seen = new Set<string>();
const queue = [`${HALLS_DIR}/page.tsx`];
while (queue.length) {
  const rel = queue.pop()!;
  if (seen.has(rel)) continue;
  seen.add(rel);
  for (const m of read(rel).matchAll(SPEC)) {
    const next = resolve(rel, m[1] ?? m[2]);
    if (next && !seen.has(next)) queue.push(next);
  }
}
assert(seen.has(`${HALLS_DIR}/halls-selection.tsx`) && seen.has("components/style-fields.tsx") && seen.has("components/colour-picker.tsx"), "the walk reaches the bar and the colour components from the page");
const rendered = [...seen].filter((rel) => rel.endsWith(".tsx") && !HOSTS.includes(rel) && !PASSED.has(rel) && !/\.check\.tsx$/.test(rel));
const renderedFindings = rendered.flatMap((rel) => unwired(rel, read(rel)));
assert(renderedFindings.length === 0, `a module /halls renders hosts a colour control with no live path (add it to the hosts and wire it):\n  ${renderedFindings.join("\n  ")}`);

console.log(`colour-writes: ok (a drag is one step in every field; ${HOSTS.length} /halls files and ${rendered.length} modules it renders read)`);
