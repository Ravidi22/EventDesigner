// npm run check:parity-boundary — nothing the app builds from reaches lib/scene/parity.ts (EVE-171).
//
// parity.ts hashes a built scene with node:crypto; it is for its self-check and the scripts only.
// When lib/build-sheet/derive.ts imported NON_VISUAL_PART_KEYS from it, `next dev --webpack` could not
// bundle `node:crypto` for the browser: /catalog returned 500, and every route after it until the dev
// server was restarted (Turbopack's production build tolerated it, so CI stayed green). The list now
// lives in ./parity-keys.ts, which imports nothing, and parity.ts re-exports it.
//
// This walks the IMPORT GRAPH, not the text: from the root's own .ts(x) files (proxy.ts, and any
// instrumentation-client.ts, which Next bundles for the browser — counted as scripts/check-files.ts
// counts them) and every module under app/, components/ and lib/ (minus the *.check files), through
// every `import`, `export … from`, `import()` and `require()` read off its syntax tree — by the `@/`
// alias or relatively, into scripts/ too if the app ever reaches there — and fails on any module so
// reached that imports lib/scene/parity, printing the chain. A type-only import is erased before
// bundling and is not an edge. A JS module (tsconfig has allowJs) is not read, so the walk FAILS on one
// it reaches rather than passing over it; there are none today. It also holds the other half:
// parity-keys.ts imports nothing, and parity.ts hands out the very same array. A canary over an
// in-memory tree proves the walk finds exactly what it is written to find.
import ts from "typescript";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { NON_VISUAL_PART_KEYS as FROM_PARITY } from "./parity";
import { NON_VISUAL_PART_KEYS as FROM_KEYS } from "./parity-keys";

const TARGET = "lib/scene/parity.ts";
const KEYS = "lib/scene/parity-keys.ts";
const BUNDLED_DIRS = ["app", "components", "lib"];
const IS_CHECK = /\.check\.tsx?$/;
const PARSED = /\.tsx?$/;
/** A JS module: never read, so one the walk reaches is a finding of its own, not a silent pass. */
const JS = /\.[cm]?jsx?$/;

type Tree = { exists(rel: string): boolean; read(rel: string): string };

/** Every module `text` loads at run time: imports, re-exports, `import()`, `require()` — never a
 *  type-only import or re-export, which the compiler erases, unless `withTypes`. */
function specifiersOf(rel: string, text: string, withTypes = false): string[] {
  const kind = rel.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(rel, text, ts.ScriptTarget.Latest, true, kind);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.importClause;
      const typeOnly =
        !!c &&
        (c.isTypeOnly ||
          (!c.name && !!c.namedBindings && ts.isNamedImports(c.namedBindings) && c.namedBindings.elements.length > 0 && c.namedBindings.elements.every((e) => e.isTypeOnly)));
      if (withTypes || !typeOnly) out.push(n.moduleSpecifier.text);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) {
      const c = n.exportClause;
      const typeOnly = n.isTypeOnly || (!!c && ts.isNamedExports(c) && c.elements.length > 0 && c.elements.every((e) => e.isTypeOnly));
      if (withTypes || !typeOnly) out.push(n.moduleSpecifier.text);
    } else if (ts.isImportEqualsDeclaration(n) && (withTypes || !n.isTypeOnly) && ts.isExternalModuleReference(n.moduleReference) && ts.isStringLiteral(n.moduleReference.expression)) {
      out.push(n.moduleReference.expression.text);
    } else if (
      ts.isCallExpression(n) &&
      n.arguments.length > 0 &&
      ts.isStringLiteralLike(n.arguments[0]) &&
      (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require"))
    ) {
      out.push(n.arguments[0].text);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** The repo file (posix, from the root) a specifier names, or null for a package or `node:` module. */
function resolve(tree: Tree, from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = posix.normalize(spec.slice(2));
  else if (spec.startsWith("./") || spec.startsWith("../")) base = posix.normalize(posix.join(posix.dirname(from), spec));
  else return null;
  // As TypeScript resolves: a `.js` specifier names its .ts first; then the name as written; then the
  // extensions, TypeScript's before JS's (a JS module so found is reported, never read).
  const ts2 = base.replace(/\.[cm]?jsx?$/, "");
  const candidates = [`${ts2}.ts`, `${ts2}.tsx`, base, `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.jsx`, `${base}.mjs`, `${base}.cjs`, `${base}/index.ts`, `${base}/index.tsx`, `${base}/index.js`, `${base}/index.jsx`];
  for (const c of candidates) if (/\.[a-z]+$/.test(c) && tree.exists(c)) return c;
  return null;
}

type Finding = { kind: "parity" | "js"; chain: string[] };

/** Each module reached from the starts that imports TARGET, and each JS module reached, with the chain
 *  that reaches it. The starts come in phases, each walked out before the next is seeded, so a lib
 *  module the app pulls in is reported with the page that pulls it in (as webpack's import trace is),
 *  not as a start of its own. A stylesheet, JSON or image is a leaf. */
function reachTarget(tree: Tree, phases: string[][]): Finding[] {
  const parent = new Map<string, string | null>();
  const chainTo = (f: string) => {
    const chain: string[] = [];
    for (let at: string | null = f; at; at = parent.get(at) ?? null) chain.unshift(at);
    return chain;
  };
  const found: Finding[] = [];
  for (const starts of phases) {
    const queue: string[] = [];
    for (const s of starts) {
      if (!parent.has(s)) {
        parent.set(s, null);
        queue.push(s);
      }
    }
    while (queue.length) {
      const f = queue.shift()!;
      if (f === TARGET) continue;
      if (JS.test(f)) {
        found.push({ kind: "js", chain: chainTo(f) });
        continue;
      }
      if (!PARSED.test(f)) continue;
      for (const spec of specifiersOf(f, tree.read(f))) {
        const to = resolve(tree, f, spec);
        if (!to) continue;
        if (to === TARGET) {
          found.push({ kind: "parity", chain: [...chainTo(f), TARGET] });
          continue;
        }
        if (!parent.has(to)) {
          parent.set(to, f);
          queue.push(to);
        }
      }
    }
  }
  return found;
}

/** The walk's starts, from every file path in the tree (posix, from the root): first the root's own
 *  .ts(x) files, then each bundled folder's modules, JS ones included (each is reported). Never a
 *  *.check file, a .d.ts, scripts/, or the root's JS config files. */
function startPhases(paths: string[]): string[][] {
  const seeded = (p: string) => !p.endsWith(".d.ts") && !IS_CHECK.test(p);
  const rootPhase = paths.filter((p) => !p.includes("/") && PARSED.test(p) && seeded(p));
  const dirPhases = BUNDLED_DIRS.map((d) => paths.filter((p) => p.startsWith(`${d}/`) && (PARSED.test(p) || JS.test(p)) && seeded(p)));
  return [rootPhase, ...dirPhases].map((phase) => phase.sort());
}

function walk(root: string, dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const rel = posix.join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) walk(root, rel, out);
    else out.push(rel);
  }
  return out;
}

const problems: string[] = [];
const root = process.cwd();
const isFile = new Map<string, boolean>();
const disk: Tree = {
  exists(rel) {
    let v = isFile.get(rel);
    if (v === undefined) {
      const p = join(root, rel);
      v = existsSync(p) && statSync(p).isFile();
      isFile.set(rel, v);
    }
    return v;
  },
  read: (rel) => readFileSync(join(root, rel), "utf8"),
};

// 1. Nothing the app builds from reaches parity.ts, and the walk reads every module it reaches.
const rootFiles = readdirSync(root).filter((n) => statSync(join(root, n)).isFile());
const phases = startPhases([...rootFiles, ...BUNDLED_DIRS.filter((d) => existsSync(join(root, d))).flatMap((d) => walk(root, d))]);
const starts = phases.flat();
for (const { kind, chain } of reachTarget(disk, phases)) {
  if (kind === "parity") {
    problems.push(`${chain[chain.length - 2]}: imports lib/scene/parity, which uses node:crypto and must never reach the app or the browser bundle\n  via ${chain.join(" → ")}\n  take NON_VISUAL_PART_KEYS from @/lib/scene/parity-keys instead`);
  } else {
    problems.push(`${chain[chain.length - 1]}: a JS module, which this walk does not read, so it cannot say whether it reaches lib/scene/parity\n  via ${chain.join(" → ")}\n  make it .ts, or teach lib/scene/parity-boundary.check.ts to parse it`);
  }
}

// 2. parity-keys.ts stays node-free: it imports nothing at all, type imports included.
{
  const text = disk.exists(KEYS) ? disk.read(KEYS) : "";
  if (!text) problems.push(`${KEYS}: missing - the app reads NON_VISUAL_PART_KEYS from it`);
  else if (specifiersOf(KEYS, text, true).length > 0) problems.push(`${KEYS}: must import nothing - it is the app's half of the parity guard`);
}

// 3. parity.ts hands out the very same list, so the script and the checks ignore what the build sheet ignores.
if (FROM_PARITY !== FROM_KEYS) problems.push(`${TARGET}: NON_VISUAL_PART_KEYS must be re-exported from ./parity-keys, not a copy`);

// 4. A canary: over an in-memory tree seeded by the same rule, the walk finds EXACTLY these, each by
//    its own chain — every spelling of the import, a root file, a JS module seeded or reached — and
//    nothing for a type-only import, parity-keys, a bare package name, a stylesheet or JSON, scripts/,
//    a *.check file or the root's JS config. (A bare `lib/scene/parity` is a package because tsconfig
//    has no `baseUrl`; `@/*` is its only alias.)
const CANARY_WANT = [
  "parity: instrumentation-client.ts → lib/scene/parity.ts",
  "parity: app/a/page.tsx → lib/mid.ts → lib/scene/parity.ts",
  "js: app/b/page.tsx → lib/scene/hash-shim.js",
  "parity: components/lazy.tsx → lib/scene/parity.ts",
  "parity: components/via-index.tsx → lib/shim/index.ts → lib/scene/parity.ts",
  "parity: lib/build/rel.ts → lib/scene/parity.ts",
  "parity: lib/req.ts → lib/scene/parity.ts",
  "js: lib/uses-script.ts → scripts/shim.mjs",
  "js: lib/vendored.js",
];
{
  const files: Record<string, string> = {
    "instrumentation-client.ts": 'import { sceneHash } from "@/lib/scene/parity";',
    "next-env.d.ts": '/// <reference types="next" />',
    "eslint.config.mjs": 'export { sceneHash } from "./lib/scene/parity.ts";',
    "lib/scene/parity.ts": 'import { createHash } from "node:crypto";',
    "lib/scene/parity-keys.ts": "export const NON_VISUAL_PART_KEYS = [];",
    "lib/scene/types.ts": "export type Scene = {};",
    "lib/scene/parity.check.ts": 'import { sceneHash } from "./parity";',
    "scripts/scene-parity-core.ts": 'import { sceneHash } from "@/lib/scene/parity";',
    "app/a/page.tsx": 'import "./page.css";\nimport { x } from "@/lib/mid";',
    "app/a/page.css": "",
    "app/b/page.tsx": 'import { sceneHash } from "@/lib/scene/hash-shim";',
    "lib/scene/hash-shim.js": 'export { sceneHash } from "./parity";',
    "lib/mid.ts": 'export { NON_VISUAL_PART_KEYS as x } from "./scene/parity";',
    "lib/build/rel.ts": 'import { NON_VISUAL_PART_KEYS } from "../scene/parity";',
    "components/lazy.tsx": 'const m = () => import("@/lib/scene/parity.js");',
    "components/via-index.tsx": 'import "@/lib/shim";',
    "lib/shim/index.ts": 'import * as p from "@/lib/scene/parity";',
    "lib/req.ts": 'const p = require("@/lib/scene/parity");',
    "lib/uses-script.ts": 'import "@/scripts/shim.mjs";',
    "scripts/shim.mjs": 'export * from "../lib/scene/parity.ts";',
    "lib/vendored.js": "export const v = 1;",
    "lib/typed.ts": 'import type { Scene } from "@/lib/scene/parity";\nimport { type Scene as S2 } from "./scene/parity";\nexport type { Scene as S3 } from "@/lib/scene/parity";',
    "lib/keys.ts": 'import { NON_VISUAL_PART_KEYS } from "@/lib/scene/parity-keys";',
    "lib/pkg.ts": 'import { createHash } from "node:crypto";\nimport x from "lib/scene/parity";',
    "lib/leaf.ts": 'import "./styles.css";\nimport d from "./data.json";',
    "lib/styles.css": "",
    "lib/data.json": "{}",
  };
  const tree: Tree = { exists: (rel) => rel in files, read: (rel) => files[rel] };
  const got = reachTarget(tree, startPhases(Object.keys(files))).map(({ kind, chain }) => `${kind}: ${chain.join(" → ")}`);
  for (const w of CANARY_WANT) if (!got.includes(w)) problems.push(`canary: the walk no longer finds ${w}`);
  for (const g of got) if (!CANARY_WANT.includes(g)) problems.push(`canary: the walk wrongly finds ${g}`);
}

if (problems.length) {
  for (const p of problems) console.error(p);
  console.error(`\n${problems.length} parity-boundary problem(s)`);
  process.exit(1);
}
console.log(`parity boundary ok: ${starts.length} modules (${phases[0].length} at the root, the rest under ${BUNDLED_DIRS.join(", ")}) never reach ${TARGET} and none is JS; ${KEYS} imports nothing; the canary finds exactly its ${CANARY_WANT.length}`);
