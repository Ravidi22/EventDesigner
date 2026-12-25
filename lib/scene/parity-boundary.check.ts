// npm run check:parity-boundary — nothing the app builds from reaches lib/scene/parity.ts (EVE-171).
//
// parity.ts hashes a built scene with node:crypto; it is for its self-check and the scripts only.
// When lib/build-sheet/derive.ts imported NON_VISUAL_PART_KEYS from it, `next dev --webpack` could not
// bundle `node:crypto` for the browser: /catalog returned 500, and every route after it until the dev
// server was restarted (Turbopack's production build tolerated it, so CI stayed green). The list now
// lives in ./parity-keys.ts, which imports nothing, and parity.ts re-exports it.
//
// This walks the IMPORT GRAPH, not the text: from every module under app/, components/ and lib/ (minus
// the *.check files), through every `import`, `export … from`, `import()` and `require()` read off its
// syntax tree — by the `@/` alias or relatively, into scripts/ too if the app ever reaches there — and
// fails on any module so reached that imports lib/scene/parity, printing the chain. A type-only import
// is erased before bundling and is not an edge. It also holds the other half: parity-keys.ts imports
// nothing, and parity.ts hands out the very same array. A canary over an in-memory tree proves the walk
// catches each spelling of the import.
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
  const candidates = [base, base.replace(/\.(m?js|jsx)$/, ".ts"), base.replace(/\.(m?js|jsx)$/, ".tsx"), `${base}.ts`, `${base}.tsx`, `${base}.js`, `${base}.mjs`, `${base}/index.ts`, `${base}/index.tsx`];
  for (const c of candidates) if (/\.[a-z]+$/.test(c) && tree.exists(c)) return c;
  return null;
}

/** Each module reached from the starts that imports TARGET, with the chain that reaches it. The
 *  starts come in phases, each walked out before the next is seeded, so a lib module the app pulls in
 *  is reported with the page that pulls it in (as webpack's import trace is), not as a start of its own. */
function reachTarget(tree: Tree, phases: string[][]): { chain: string[] }[] {
  const parent = new Map<string, string | null>();
  const found: { chain: string[] }[] = [];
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
      if (f === TARGET || !PARSED.test(f)) continue;
      for (const spec of specifiersOf(f, tree.read(f))) {
        const to = resolve(tree, f, spec);
        if (!to) continue;
        if (to === TARGET) {
          const chain = [TARGET];
          for (let at: string | null = f; at; at = parent.get(at) ?? null) chain.unshift(at);
          found.push({ chain });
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

function walk(root: string, dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const rel = posix.join(dir, name);
    if (statSync(join(root, rel)).isDirectory()) walk(root, rel, out);
    else if (PARSED.test(name) && !name.endsWith(".d.ts")) out.push(rel);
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

// 1. Nothing the app builds from reaches parity.ts.
const phases = BUNDLED_DIRS.filter((d) => existsSync(join(root, d))).map((d) => walk(root, d).filter((f) => !IS_CHECK.test(f)));
const starts = phases.flat();
for (const { chain } of reachTarget(disk, phases)) {
  problems.push(`${chain[chain.length - 2]}: imports lib/scene/parity, which uses node:crypto and must never reach the app or the browser bundle\n  via ${chain.join(" → ")}\n  take NON_VISUAL_PART_KEYS from @/lib/scene/parity-keys instead`);
}

// 2. parity-keys.ts stays node-free: it imports nothing at all, type imports included.
{
  const text = disk.exists(KEYS) ? disk.read(KEYS) : "";
  if (!text) problems.push(`${KEYS}: missing - the app reads NON_VISUAL_PART_KEYS from it`);
  else if (specifiersOf(KEYS, text, true).length > 0) problems.push(`${KEYS}: must import nothing - it is the app's half of the parity guard`);
}

// 3. parity.ts hands out the very same list, so the script and the checks ignore what the build sheet ignores.
if (FROM_PARITY !== FROM_KEYS) problems.push(`${TARGET}: NON_VISUAL_PART_KEYS must be re-exported from ./parity-keys, not a copy`);

// 4. A canary: the walk must catch each spelling it is written for, and only those.
{
  const files: Record<string, string> = {
    "lib/scene/parity.ts": 'import { createHash } from "node:crypto";',
    "lib/scene/parity-keys.ts": "export const NON_VISUAL_PART_KEYS = [];",
    "lib/scene/types.ts": "export type Scene = {};",
    "app/a/page.tsx": 'import { x } from "@/lib/mid";',
    "lib/mid.ts": 'export { NON_VISUAL_PART_KEYS as x } from "./scene/parity";',
    "lib/build/rel.ts": 'import { NON_VISUAL_PART_KEYS } from "../scene/parity";',
    "components/lazy.tsx": 'const m = () => import("@/lib/scene/parity.js");',
    "lib/req.ts": 'const p = require("@/lib/scene/parity");',
    "lib/via-index.ts": 'import "./shim";',
    "lib/shim/index.ts": 'import * as p from "@/lib/scene/parity";',
    "lib/typed.ts": 'import type { Scene } from "@/lib/scene/parity";\nimport { type Scene as S2 } from "./scene/parity";\nexport type { Scene as S3 } from "@/lib/scene/parity";',
    "lib/keys.ts": 'import { NON_VISUAL_PART_KEYS } from "@/lib/scene/parity-keys";',
    "lib/pkg.ts": 'import { createHash } from "node:crypto";\nimport x from "lib/scene/parity";',
  };
  const tree: Tree = { exists: (rel) => rel in files, read: (rel) => files[rel] };
  const startsIn = Object.keys(files).filter((f) => f !== "lib/shim/index.ts");
  const caught = new Set(reachTarget(tree, [startsIn]).map(({ chain }) => chain[chain.length - 2]));
  const want = ["lib/mid.ts", "lib/build/rel.ts", "components/lazy.tsx", "lib/req.ts", "lib/shim/index.ts"];
  for (const w of want) if (!caught.has(w)) problems.push(`canary: the walk no longer catches ${w}'s import of lib/scene/parity`);
  for (const c of caught) if (!want.includes(c)) problems.push(`canary: the walk wrongly flags ${c} (a type-only import, parity-keys or a bare package name)`);
  const viaPage = reachTarget(tree, [["app/a/page.tsx"]]).map(({ chain }) => chain.join(" → "));
  if (viaPage.join() !== "app/a/page.tsx → lib/mid.ts → lib/scene/parity.ts") problems.push(`canary: the chain from a page reads ${JSON.stringify(viaPage)}`);
}

if (problems.length) {
  for (const p of problems) console.error(p);
  console.error(`\n${problems.length} parity-boundary problem(s)`);
  process.exit(1);
}
console.log(`parity boundary ok: ${starts.length} modules under ${BUNDLED_DIRS.join(", ")} never reach ${TARGET}; ${KEYS} imports nothing; the canary catches 5 of 5 spellings and ignores the type-only ones`);
