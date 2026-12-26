// npm run check:check-files — self-checks stay out of the app's modules, and every check runs (EVE-54).
//
// A self-check lives in a sibling `*.check.ts(x)` that only its `check:*` script runs. ./check-files.ts
// says what is wrong; this runs it on fixtures (each rule must catch what it is written for) and then
// on the repo, which must have nothing to report.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { checkFiles } from "./check-files";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── fixtures ──
const dir = mkdtempSync(join(tmpdir(), "check-files-"));
const put = (path: string, text: string) => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};
try {
  put("lib/a.ts", `import { x } from "./b.check";\nexport const a = x;\n`);
  put("lib/c.ts", `import "./d.check";\n`);
  put("lib/e.ts", `export * from "./f.check.js";\n`);
  put("lib/g.ts", `const m = require("./h.check");\nexport default m;\n`);
  put("lib/i.ts", `export const load = () => import("./j.check.ts");\n`);
  put("lib/k.ts", `// import { x } from "./k.check";\n/* import "./k2.check"; */\nexport const k = "./k.check";\n`);
  put("components/row.tsx", `import { y } from "../lib/r.check";\nexport const Row = () => <i>{y}</i>;\n`);
  put("proxy.ts", `import { z } from "./lib/z.check";\nexport const p = z;\n`);
  put("lib/m.ts", `export const m = 1;\nif (isMain(import.meta.url)) {\n  console.log(m);\n}\n`);
  put("lib/n.check.ts", `console.log("nobody runs me");\n`);
  put("lib/o.check.ts", `console.log("o");\n`);
  put("lib/p.ts", `export const p = 1;\n`);
  // PR #3 review: Node 24's own spelling of the guard, a check at the repo root, a check:* running nothing.
  put("lib/mm.ts", `export const mm = 1;\nif (import.meta.main) {\n  console.log(mm);\n}\n`);
  put("lib/mn.ts", `/**\n * if (import.meta.main) { … } in a comment\n */\nexport const mn = 1;\n`);
  put("root.check.ts", `console.log("nobody runs me either");\n`);
  // A path with parentheses (a route group, app/(app)/…) is quoted so sh does not read it as a subshell.
  put("app/(app)/s.check.ts", `console.log("s");\n`);
  // EVE-189: a node-only module (it reads the source tree with node:fs) is for checks and scripts.
  put("lib/colour/control-wiring.ts", `import { readFileSync } from "node:fs";\nexport const scan = () => readFileSync;\n`);
  put("components/swatchy.tsx", `import { scan } from "@/lib/colour/control-wiring";\nexport const S = () => <i>{String(scan)}</i>;\n`);
  put("lib/colour/again.ts", `export { scan } from "./control-wiring.ts";\n`);
  put("lib/colour/uses.check.ts", `import { scan } from "./control-wiring";\nconsole.log(scan);\n`);
  // EVE-194: an `@/` path that walks up and back down names the same module.
  put("components/sneaky.tsx", `import { scan } from "@/lib/studio/../colour/control-wiring";\nexport const S = () => <i>{String(scan)}</i>;\n`);
  put("components/dotted.tsx", `import { scan } from "@/./lib/colour/control-wiring.ts";\nexport const D = () => <i>{String(scan)}</i>;\n`);
  const scripts = {
    "check:o": "tsx --tsconfig tsconfig.json lib/o.check.ts",
    "check:p": "tsx lib/p.ts",
    "check:q": "tsx lib/o.check.ts && tsx lib/missing.check.ts",
    "check:r": "echo all good",
    "check:s": 'tsx "app/(app)/s.check.ts"',
    "check:uses": "tsx lib/colour/uses.check.ts",
    build: "next build",
  };
  const problems = checkFiles(dir, scripts);
  const about = (file: string) => problems.filter((p) => p.startsWith(`${file}:`));

  assert(about("lib/a.ts").length === 1, "a named import of a *.check file is caught");
  assert(about("lib/c.ts").length === 1, "…a bare `import \"./x.check\"`");
  assert(about("lib/e.ts").length === 1, "…an `export * from \"./x.check.js\"`");
  assert(about("lib/g.ts").length === 1, "…a require()");
  assert(about("lib/i.ts").length === 1, "…a dynamic import()");
  assert(about("components/row.tsx").length === 1, "…in a .tsx component");
  assert(about("proxy.ts").length === 1, "…in a file at the root (proxy.ts)");
  assert(about("lib/k.ts").length === 0, "an import in a comment, or a string that merely looks like one, is not");
  assert(about("lib/m.ts").some((p) => p.includes("inline")), "an inline isMain block is caught");
  assert(about("lib/n.check.ts").some((p) => p.includes("no check:* script")), "a *.check file no script runs is caught");
  assert(about("lib/o.check.ts").length === 0, "…one a script runs (flags before the path) is not");
  assert(problems.some((p) => p.startsWith("package.json:") && p.includes("check:p") && p.includes("lib/p.ts")), "a check:* script running a file that is not a *.check is caught");
  assert(problems.some((p) => p.includes("check:q") && p.includes("lib/missing.check.ts")), "…and one running a file that does not exist");
  assert(!problems.some((p) => p.includes("build")), "scripts that are not check:* are not judged");
  assert(about("lib/mm.ts").some((p) => p.includes("inline")), "an inline `if (import.meta.main)` block is caught");
  assert(about("lib/mn.ts").length === 0, "…one quoted in a doc comment is not");
  assert(about("root.check.ts").some((p) => p.includes("no check:* script")), "a *.check file at the repo root that no script runs is caught");
  assert(problems.some((p) => p.startsWith("package.json:") && p.includes("check:r") && p.includes("runs no")), "a check:* script that runs no file is caught");
  assert(about("app/(app)/s.check.ts").length === 0 && !problems.some((p) => p.includes("check:s")), "a quoted path (a route group's parentheses) is read as the file it names");
  assert(about("components/swatchy.tsx").some((p) => p.includes("node-only")), "a component importing a node-only module (by @/) is caught");
  assert(about("lib/colour/again.ts").some((p) => p.includes("node-only")), "…and a module re-exporting it by a relative path");
  assert(about("components/sneaky.tsx").some((p) => p.includes("node-only")) && about("components/dotted.tsx").some((p) => p.includes("node-only")), "…and one named by an `@/` path that walks up and back down (`@/lib/studio/../colour/…`, `@/./lib/…`)");
  assert(about("lib/colour/uses.check.ts").length === 0 && about("lib/colour/control-wiring.ts").length === 0, "…but a check may import it, and it is no problem itself");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// ── the repo ──
const root = process.cwd();
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { scripts: Record<string, string> };
const found = checkFiles(root, pkg.scripts);
if (found.length) {
  for (const p of found) console.error(`FAIL: ${p}`);
  process.exit(1);
}
console.log("  ok   the repo: no inline self-check, no module imports a *.check file, every check runs and every check:* runs a check");
console.log("check:check-files passed");
