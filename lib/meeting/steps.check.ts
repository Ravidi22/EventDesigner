// npm run check:meeting — the self-check of ./steps.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { readFileSync } from "node:fs";
import ts from "typescript";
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
// docs/decisions/events-dashboard-settings.md, "The quote stage carries the room, one tab away"). What
// breaks it is a rewrite that still renders, so the guard reads the SOURCE — as a syntax tree, not as
// lines, so a break spread over three lines or put in an attribute is still seen: a tab rendered
// conditionally (the quote loses its page, scroll and zoom), a layer `display: none` or keyed (SheetStage's
// sizer collapses; a key remounts it), the room mounted with the stage, the viewer left running under
// the quote — and, in the meeting, any of the designer's curating in front of the client.
{
  const parse = (file: string) => ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const every = (root: ts.Node, pick: (n: ts.Node) => boolean): ts.Node[] => {
    const out: ts.Node[] = [];
    const visit = (n: ts.Node) => {
      if (pick(n)) out.push(n);
      ts.forEachChild(n, visit);
    };
    visit(root);
    return out;
  };
  const fn = (sf: ts.SourceFile, name: string) => {
    const found = every(sf, (n) => ts.isFunctionDeclaration(n) && n.name?.text === name)[0] as ts.FunctionDeclaration | undefined;
    assert(!!found, `${sf.fileName} has a function ${name}`);
    return found!;
  };
  type El = ts.JsxElement | ts.JsxSelfClosingElement;
  const opening = (e: El) => (ts.isJsxElement(e) ? e.openingElement : e);
  const tag = (e: El) => opening(e).tagName.getText();
  const elements = (root: ts.Node, name?: string) => every(root, (n) => (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) && (!name || tag(n) === name)) as El[];
  const only = (root: ts.Node, name: string) => {
    const found = elements(root, name);
    assert(found.length === 1, `${name} is rendered once (found ${found.length})`);
    return found[0];
  };
  const attr = (e: El, name: string) => opening(e).attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText() === name) as ts.JsxAttribute | undefined;
  const attrText = (e: El, name: string) => {
    const init = attr(e, name)?.initializer;
    return !init ? undefined : ts.isJsxExpression(init) ? (init.expression?.getText() ?? "") : init.getText().slice(1, -1);
  };
  /** Every `{…}` between an element and `root`: what has to be true for it to be rendered. */
  const conditions = (e: ts.Node, root: ts.Node) => {
    const out: ts.Expression[] = [];
    for (let n = e.parent; n && n !== root; n = n.parent) if (ts.isJsxExpression(n) && n.expression) out.push(n.expression);
    return out;
  };
  /** `{name && (…)}`: the one condition an element may stand behind. */
  const isAnd = (x: ts.Expression, left: string) => ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && x.left.getText() === left;
  /** The nearest plain element (a div) holding `e`. */
  const layerOf = (e: El) => {
    for (let n: ts.Node | undefined = e.parent; n; n = n.parent) if ((ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) && /^[a-z]/.test(tag(n))) return n;
    throw new Error(`FAIL: ${tag(e)} stands in a layer`);
  };

  const sf = parse("app/meeting/meeting-screen.tsx");
  const stage = fn(sf, "QuoteStage");
  assert(/step\.id === "quote" && event && <QuoteStage /.test(sf.text), "the quote stage renders QuoteStage");
  assert(elements(stage, "UnderlineTabs").length === 1 && elements(stage, "Segmented").length === 0, "its switch is UnderlineTabs (tabs switch what a panel shows), never a Segmented");
  assert(/\{\s*id: "room", label: "תלת־ממד"\s*\}/.test(sf.text) && /\{\s*id: "pages", label: "הצעת מחיר"\s*\}/.test(sf.text), "its two tabs are הצעת מחיר and תלת־ממד");

  const quote = only(stage, "OutputsScreen");
  assert(attrText(quote, "frame") === "meeting", "the quote is OutputsScreen in the meeting frame");
  assert(conditions(quote, stage).length === 0, "the quote is always rendered, never behind a condition (the tab or anything else)");
  const room = only(stage, "SceneScreen");
  const roomIf = conditions(room, stage);
  assert(roomIf.length === 1 && isAnd(roomIf[0], "roomMounted"), `the room stands behind \`roomMounted &&\` and nothing else (found ${roomIf.map((c) => c.getText().split("\n")[0]).join(" | ") || "nothing"})`);
  assert(attrText(room, "frame") === "meeting" && attrText(room, "hidden") === 'tab !== "room"', "the room is SceneScreen in the meeting frame, held (`hidden`) while the quote shows");

  // The latch: false at first, only ever set true.
  const latch = every(stage, (n) => ts.isVariableDeclaration(n) && ts.isArrayBindingPattern(n.name) && n.name.elements[0]?.getText() === "roomMounted")[0] as ts.VariableDeclaration | undefined;
  assert(!!latch && !!latch.initializer && ts.isCallExpression(latch.initializer) && latch.initializer.expression.getText() === "useState" && latch.initializer.arguments.length === 1 && latch.initializer.arguments[0].kind === ts.SyntaxKind.FalseKeyword, "the room's latch starts false: nothing of the 3D is built until its tab is opened");
  const sets = every(stage, (n) => ts.isCallExpression(n) && n.expression.getText() === "setRoomMounted") as ts.CallExpression[];
  assert(sets.length > 0 && sets.every((c) => c.arguments.length === 1 && c.arguments[0].kind === ts.SyntaxKind.TrueKeyword), "the latch is only ever set true: once mounted, the room stays");

  // The layers: each tab's panel is a plain element, never keyed, styled or hidden; the one not chosen inert.
  for (const [screen, id] of [[quote, "pages"], [room, "room"]] as const) {
    const layer = layerOf(screen);
    assert(attrText(layer, "inert") === `tab !== "${id}"`, `the ${id} layer is inert when its tab is not chosen`);
    assert(opening(layer).attributes.properties.some((p) => ts.isJsxSpreadAttribute(p) && p.expression.getText() === `tabPanelProps(QUOTE_TABS_ID, "${id}")`), `the ${id} layer is its tab's panel`);
    assert(attrText(layer, "className")?.startsWith(`layer(tab === "${id}")`) === true, `the ${id} layer's class comes from layer() (invisible when not chosen)`);
  }
  for (const e of elements(stage)) {
    assert(!attr(e, "key"), `nothing in the stage is keyed (<${tag(e)} key=…> remounts it)`);
    if (/^[a-z]/.test(tag(e))) assert(!attr(e, "style") && !attr(e, "hidden"), `no plain element in the stage is styled or \`hidden\` (<${tag(e)}>: display: none takes a layer out of the layout)`);
  }
  const classes = every(stage, (n) => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)).flatMap((n) => (n as ts.LiteralLikeNode).text.split(/\s+/));
  assert(classes.includes("invisible"), "the tab not chosen is `invisible` (out of sight, still laid out)");
  const out = classes.filter((c) => /^(?:[\w-]+:)*!?(?:hidden|contents)$/.test(c) && c !== "print:hidden");
  assert(out.length === 0, `no class takes a layer out of the layout (found ${out.join(", ")})`);
  assert(attrText(layerOf(room), "className")?.includes("print:hidden") === true && attrText(layerOf(quote), "className")?.includes("print:visible") === true, "a print is the quote's, whichever tab shows");

  // SceneScreen: held by its host as by the export dialog, and in the meeting, the client view only.
  const scene = fn(parse("app/(app)/scene/scene-screen.tsx"), "SceneScreen");
  assert(attrText(only(scene, "LazySceneViewer"), "hidden") === "exportOpen || hidden", "SceneScreen's `hidden` reaches the viewer, beside the export dialog's");
  assert(/if \(hidden\) setPlaying\(false\)/.test(scene.getText()), "a tour playing when SceneScreen is hidden stops");
  const curated = every(scene, (n) => ts.isVariableDeclaration(n) && n.name.getText() === "curated")[0] as ts.VariableDeclaration | undefined;
  assert(curated?.initializer?.getText() === "client || meeting", "in the meeting the room is the client view whatever `client` holds (no designer marks, the client's bar, no saving a viewpoint)");
  for (const name of ["EndPanel", "ClientChip"]) {
    const where = conditions(only(scene, name), scene);
    assert(where.length === 1 && ts.isBinaryExpression(where[0]) && where[0].operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken && where[0].left.getText() === "!meeting", `${name} is never rendered in the meeting (behind \`!meeting &&\` alone)`);
  }
}
console.log("meeting steps: ok");
