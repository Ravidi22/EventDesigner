// Every colour control on a screen carries its live path, and the screen's files only PASS the
// writes through, read off the syntax tree (EVE-167 on /halls, EVE-186 in the studio).
//
// NODE ONLY: it reads source files and parses them with the TypeScript compiler. The checks that
// guard the live path import it (lib/venues/colour-writes.check.ts for /halls,
// lib/studio/colour-writes.check.ts for the studio); nothing the app builds from may, and
// check:check-files holds that (NODE_ONLY in scripts/check-files.ts, EVE-189).
//
// A colour control handed `onChange` alone gets every move of a picker drag there, and in a host with
// history one drag becomes dozens of undo steps (lib/colour/live-writes.ts). So each check lists the
// files where a screen's colour fields live (its HOSTS) and every module the screen's page reaches
// through its imports, and fails on any colour control in them without its live path (`unwired`).
// And since which history call a frame makes is decided by a factory in lib that the check replays,
// a host may only hand that factory's writes on, untouched (`hostPins`).
import ts from "typescript";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";

/** Each colour control, and the prop that is its live path (needed with `onCommit`) or the spread
 *  that wires it. The colour components themselves (ColorField, ColourPopover, ColourPicker,
 *  StyleFields, SwatchField) and the panels that host one and pass the live path down (BorderFields,
 *  BorderPanel, AisleFields, border-fields.tsx's own ColourSwatch): a host that renders one hands it
 *  the path, or the panel's own colours fall back to a step per move. */
export const CONTROLS: Record<string, { live: string; via: string }> = {
  ColorField: { live: "onLive", via: "colourWrites" },
  ColourPopover: { live: "onLive", via: "colourWrites" },
  ColourPicker: { live: "onLive", via: "colourWrites" },
  StyleFields: { live: "onLiveChange", via: "styleWrites" },
  SwatchField: { live: "onLive", via: "colourWrites" },
  BorderFields: { live: "onLive", via: "colourWrites" },
  BorderPanel: { live: "onLive", via: "colourWrites" },
  AisleFields: { live: "onLive", via: "colourWrites" },
  ColourSwatch: { live: "onLive", via: "colourWrites" },
};

/** An attribute's expression as written (`{x}` → "x", a string → its text), or null when absent. */
function attrText(sf: ts.SourceFile, a: ts.JsxAttribute | undefined): string | null {
  if (!a) return null;
  const init = a.initializer;
  if (!init) return "true";
  if (ts.isStringLiteral(init)) return init.text;
  const e = ts.isJsxExpression(init) ? init.expression : undefined;
  if (!e) return "";
  return ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e) ? e.text : e.getText(sf).trim();
}

/** A live pair that is no live path: an absent or empty value, or the field's own `onChange` passed
 *  again as its live prop (each move a step, as with `onChange` alone). */
const EMPTY = /^(undefined|null|\(\)\s*=>\s*\{\s*\}|\(\)\s*=>\s*undefined)$/;

/** A colour control in `text` that is not wired to the live path, as "file:line <Tag>"; and any
 *  native colour input (`type="color"`), which the app's picker replaced (EVE-142) and which has no
 *  live path to give. */
export function unwired(rel: string, text: string): string[] {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const at = (node: ts.Node) => `${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sf);
      const attrs = new Map<string, ts.JsxAttribute>();
      const spreads: string[] = [];
      for (const a of node.attributes.properties) {
        if (ts.isJsxAttribute(a)) attrs.set(a.name.getText(sf), a);
        else if (ts.isCallExpression(a.expression)) spreads.push(a.expression.expression.getText(sf));
      }
      if (attrText(sf, attrs.get("type")) === "color") out.push(`${at(node)} <${tag} type="color">`);
      const spec = CONTROLS[tag];
      if (spec) {
        const live = attrText(sf, attrs.get(spec.live));
        const commit = attrText(sf, attrs.get("onCommit"));
        const pair = live !== null && commit !== null && !EMPTY.test(live) && !EMPTY.test(commit) && live !== attrText(sf, attrs.get("onChange"));
        if (!pair && !spreads.includes(spec.via)) out.push(`${at(node)} <${tag}>`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** What a screen's hosts may hand on as `writes`, and how the screen builds its writes from its
 *  history. */
export interface PinRules {
  /** Whether `text` (an expression as written, its whitespace folded to single spaces) is a `writes`
   *  a host may hand on. */
  passes: (text: string) => boolean;
  /** The screen's writes: its variable and what builds it, compared as a SHAPE (`buildShape`):
   *  formatting, the order of an object's keys and a `useMemo(() => …, deps)` round it are not what
   *  the writes do, and are free (EVE-189: the pin used to match one exact line). */
  built: { name: string; init: string };
}

const fold = (text: string) => text.replace(/\s+/g, " ").trim();

/** What an expression DOES, as one string: whitespace gone, an object literal's properties sorted by
 *  name, and the call inside a `useMemo(() => …, deps)` taken for the memo (memoising is not the
 *  behaviour). Two builds with the same shape hand the factory the same history. */
export function buildShape(text: string): string {
  const sf = ts.createSourceFile("shape.ts", `(${text});`, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const stmt = sf.statements[0];
  if (!stmt || !ts.isExpressionStatement(stmt)) return fold(text);
  const bare = (e: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(e) ? bare(e.expression) : e);
  let e = bare(stmt.expression);
  if (ts.isCallExpression(e) && e.expression.getText(sf) === "useMemo" && e.arguments[0] && ts.isArrowFunction(e.arguments[0]) && !ts.isBlock(e.arguments[0].body)) e = bare(e.arguments[0].body);
  const shape = (n: ts.Node): string => {
    if (ts.isParenthesizedExpression(n)) return shape(n.expression);
    if (ts.isObjectLiteralExpression(n)) {
      const props = n.properties.map((pr) => {
        if (ts.isPropertyAssignment(pr)) return `${pr.name.getText(sf)}:${shape(pr.initializer)}`;
        if (ts.isShorthandPropertyAssignment(pr)) return `${pr.name.text}:${pr.name.text}`;
        if (ts.isSpreadAssignment(pr)) return `...${shape(pr.expression)}`;
        return pr.getText(sf).replace(/\s+/g, "");
      });
      return `{${props.sort().join(",")}}`;
    }
    if (ts.isCallExpression(n)) return `${shape(n.expression)}(${n.arguments.map(shape).join(",")})`;
    return n.getText(sf).replace(/\s+/g, "");
  };
  return shape(e);
}

/** The writes a host's own object builds: an object literal that holds a `live` or a `settle` AND
 *  looks like writes (it also spreads something, or has an `apply`, or has both). A lone `{ live: true }`
 *  or `{ settle: 300 }` is somebody else's object, and passes (EVE-189). */
function handMadeWrites(node: ts.ObjectLiteralExpression): ts.ObjectLiteralElementLike[] {
  const named = (pr: ts.ObjectLiteralElementLike) => (pr.name && (ts.isIdentifier(pr.name) || ts.isStringLiteral(pr.name)) ? pr.name.text : "");
  const own = node.properties.filter((pr) => named(pr) === "live" || named(pr) === "settle");
  if (own.length === 0) return [];
  const shaped = own.length === 2 || node.properties.some((pr) => ts.isSpreadAssignment(pr) || named(pr) === "apply");
  return shaped ? own : [];
}

/** Whether `writes` is used as colour writes inside `scope`: spread under `colourWrites` /
 *  `styleWrites`, or handed on as a `writes`. */
function usedAsWrites(scope: ts.Node): boolean {
  let used = false;
  const isWrites = (e: ts.Node | undefined) => !!e && ts.isIdentifier(e) && e.text === "writes";
  const visit = (n: ts.Node) => {
    if (used) return;
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === "colourWrites" || n.expression.text === "styleWrites") && isWrites(n.arguments[0])) used = true;
    else if (ts.isJsxAttribute(n) && n.name.getText() === "writes" && n.initializer && ts.isJsxExpression(n.initializer) && isWrites(n.initializer.expression)) used = true;
    else if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && n.name.text === "writes" && isWrites(n.initializer)) used = true;
    else ts.forEachChild(n, visit);
  };
  visit(scope);
  return used;
}

/** The scope a declaration lives in: its block, its function, or the file. */
function scopeOf(node: ts.Node): ts.Node {
  let p: ts.Node | undefined = node.parent;
  while (p && !ts.isBlock(p) && !ts.isSourceFile(p) && !ts.isFunctionLike(p)) p = p.parent;
  return p ?? node.getSourceFile();
}

/** Where a host builds or bends the colour writes instead of passing the factory's through, as
 *  "file:line why". In a host:
 *    - every colour control is wired by the spread of `colourWrites` / `styleWrites`, never by a
 *      live pair of its own (a hand-made pair could send its frames anywhere);
 *    - `colourWrites(…)` / `styleWrites(…)` spread over `writes` itself, never over a hand-made object;
 *    - no hand-made writes: an object with a `live` or a `settle` of its own that also spreads
 *      something, has an `apply`, or has both (`handMadeWrites`);
 *    - no local `writes` used as colour writes unless it is one `rules.passes` allows (a `writes`
 *      that is something else, never spread or handed on, is free);
 *    - a `writes` handed on (a prop, a property) is one `rules.passes` allows, never by shorthand;
 *    - the screen's writes (`rules.built.name`) have the shape of `rules.built.init` (`buildShape`). */
export function hostPins(rel: string, text: string, rules: PinRules): string[] {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const at = (node: ts.Node) => `${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
  const handedOn = (node: ts.Node, value: ts.Expression | undefined) => {
    const t = fold(value?.getText(sf) ?? "");
    if (!rules.passes(t)) out.push(`${at(node)} hands on writes that are not the factory's (${t.slice(0, 60)})`);
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(sf);
      const spec = CONTROLS[tag];
      const spreads = node.attributes.properties.flatMap((a) => (ts.isJsxSpreadAttribute(a) && ts.isCallExpression(a.expression) ? [a.expression.expression.getText(sf)] : []));
      if (spec && !spreads.includes(spec.via)) out.push(`${at(node)} wires <${tag}> by hand, not by ${spec.via} over the writes`);
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && (node.expression.text === "colourWrites" || node.expression.text === "styleWrites")) {
      const first = node.arguments[0];
      if (!first || !ts.isIdentifier(first) || first.text !== "writes") out.push(`${at(node)} ${node.expression.text} over ${first?.getText(sf).slice(0, 60) ?? "nothing"}, not the writes passed in`);
    }
    if (ts.isObjectLiteralExpression(node)) {
      for (const pr of handMadeWrites(node)) out.push(`${at(pr)} builds a "${(pr.name as ts.Identifier).text}" of its own`);
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
      if (node.name.text === "writes" && !rules.passes(fold(node.initializer?.getText(sf) ?? "")) && usedAsWrites(scopeOf(node))) out.push(`${at(node)} declares a writes of its own`);
      if (node.name.text === rules.built.name && buildShape(node.initializer?.getText(sf) ?? "") !== buildShape(rules.built.init)) out.push(`${at(node)} ${rules.built.name} is not ${rules.built.init}`);
    }
    if (ts.isJsxAttribute(node) && node.name.getText(sf) === "writes") handedOn(node, node.initializer && ts.isJsxExpression(node.initializer) ? node.initializer.expression : undefined);
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === "writes") handedOn(node, node.initializer);
    if (ts.isShorthandPropertyAssignment(node) && node.name.text === "writes") out.push(`${at(node)} hands on a writes by shorthand`);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** Every expression a file hands on as a `writes` (a prop or a property), whitespace folded. */
export function handedOnAsWrites(rel: string, text: string): string[] {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxAttribute(node) && node.name.getText(sf) === "writes" && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression) out.push(fold(node.initializer.expression.getText(sf)));
    if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === "writes") out.push(fold(node.initializer.getText(sf)));
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** Every variable a file declares by a plain name, with the shape of what builds it (`buildShape`). */
export function declaredShapes(rel: string, text: string): Map<string, string[]> {
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out = new Map<string, string[]>();
  const visit = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) out.set(node.name.text, [...(out.get(node.name.text) ?? []), buildShape(node.initializer.getText(sf))]);
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

const ROOT = process.cwd();
export const readSource = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

/** Every file under `dir` (repo-relative, forward slashes). */
export function filesUnder(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const rel = posix.join(dir, name);
    return statSync(join(ROOT, rel)).isDirectory() ? filesUnder(rel) : [rel];
  });
}

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? spec.slice(2) : spec.startsWith(".") ? posix.normalize(posix.join(posix.dirname(from), spec)) : null;
  if (base === null) return null;
  for (const c of [base, `${base}.tsx`, `${base}.ts`, `${base}/index.tsx`, `${base}/index.ts`]) {
    if (/\.tsx?$/.test(c) && existsSync(join(ROOT, c)) && statSync(join(ROOT, c)).isFile()) return c;
  }
  return null;
}
const SPEC = /(?:^|[\s;])(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

/** Every module `entry` reaches through its imports, re-exports and `import()`s (type-only imports
 *  are skipped). A module in `stopAt` is reached but neither read nor walked past: another screen's
 *  own editor the page opens, whose fields write elsewhere (each check says which and why). */
export function reachedFrom(entry: string, stopAt: ReadonlySet<string> = new Set()): Set<string> {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length) {
    const rel = queue.pop()!;
    if (seen.has(rel)) continue;
    seen.add(rel);
    if (stopAt.has(rel)) continue;
    for (const m of readSource(rel).matchAll(SPEC)) {
      const next = resolve(rel, m[1] ?? m[2]);
      if (next && !seen.has(next)) queue.push(next);
    }
  }
  return seen;
}
