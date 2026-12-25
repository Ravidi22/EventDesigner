// npm run check:settings-writers — who on the client saves the WHOLE settings row (EVE-173).
//
// saveSettings rewrites every field of studio_settings it owns from the copy it is handed, so each
// client copy of the row is a way to put stale fields back. /settings holds ONE (the screen's draft,
// useBusinessDraft) and the quote's "פרטי הסטודיו" panel a second; a section that keeps a copy of its
// own and saves it (as מיתוג מסמכים did with the logo, `saveSettings({ ...settings, logoUrl })`) wrote
// the business details typed a moment earlier back to their old values. And the pictures are not the
// row's at all: saveLetterheadImage writes them alone, and saveSettings ignores them, so a picture
// sent through the row's save (`patch({ logoUrl })`) would be silently dropped.
//
// The scan: under app/ and components/, and every "use client" file under lib/, only the files in
// HOLDERS may import saveSettings (statically, by a relative path, through a re-export, an `import()`
// or a `require()`), and no file sends a logo or a signature through a row save. Planted controls
// first, so a scanner that matches nothing cannot pass.
//
// What it still cannot see (a text scan, not a type checker; the SERVER ignoring the pictures in
// saveSettings is the real guard, lib/settings/verify.ts): a client hook under lib/ with no "use
// client" of its own; an import through a barrel file that re-exports it under another path; a patch
// whose object holds a nested `{}` before the picture; a picture sent by a computed key.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, posix, relative, sep } from "node:path";

/** The client copies of the row, each saved by its own debounced autosave. Path → why it may. */
const HOLDERS: Readonly<Record<string, string>> = {
  "app/(app)/settings/settings-screen.tsx": "the settings screen's draft: the one copy every /settings section reads and hands back to",
  "app/(app)/outputs/quote-studio-details.tsx": "the quote's own studio details, read when the quote opens (a second screen, not a section of /settings)",
};

const fail = (what: string): never => {
  console.error(`FAIL: ${what}`);
  process.exit(1);
};

/** The files whose `patch` is NOT the row's: a picture patched there is its own draft's. Path → why. */
const OWN_PATCH: Readonly<Record<string, string>> = {
  "app/(app)/settings/entities-panel.tsx": "a legal entity's dialog patches its own draft (LegalEntityInput), and an entity keeps its own logo (saveLegalEntity)",
};

/** Does a module specifier, written in `file`, name lib/settings/actions? The alias (`@/…`) or a
 *  relative path, with or without an extension. A package name never does. */
function namesActions(spec: string, file: string): boolean {
  let target: string;
  if (spec.startsWith("@/")) target = spec.slice(2);
  else if (spec.startsWith(".")) target = posix.normalize(posix.join(posix.dirname(file), spec));
  else return false;
  return target.replace(/\.(ts|tsx|js|mjs)$/, "").replace(/\/index$/, "") === "lib/settings/actions";
}

/** Imports the row's save from the settings actions: named or renamed, the whole module (a
 *  namespace or a default), a re-export of it (`export { saveSettings } from`, `export * from`), or
 *  the module loaded at run time (`import()`, `require()`), which can reach any of its exports. */
function importsRowSave(text: string, file = "app/x.tsx"): boolean {
  for (const m of text.matchAll(/\b(import|export)\s*(type\s+)?([^;'"()=]*?)\s*from\s*["']([^"']+)["']/g)) {
    if (m[2] || !namesActions(m[4], file)) continue;
    const clause = m[3].trim();
    if (!clause.startsWith("{")) return true; // `* as x`, `*`, a default, or a default with names
    const names = clause.replace(/^\{|\}$/g, "");
    if (names.split(",").some((n) => /^saveSettings\b/.test(n.trim().replace(/^type\s+/, "")) && !/^type\s/.test(n.trim()))) return true;
  }
  for (const m of text.matchAll(/\b(import|require)\s*\(\s*["']([^"']+)["']\s*\)/g)) if (namesActions(m[2], file)) return true;
  return false;
}

/** Sends a picture through a row save: `saveSettings({ …, logoUrl })`, or a patch of the ROW
 *  (`patch({ …, logoUrl })` anywhere but OWN_PATCH: the draft's patch, however its type is spelled). */
function picturesThroughRow(text: string, file = "app/x.tsx"): boolean {
  const rowPatch = !OWN_PATCH[file] && /\bpatch\(\s*\{[^}]*\b(logoUrl|signatureUrl)\b/.test(text);
  return rowPatch || /\bsaveSettings\(\s*\{[^)]*\b(logoUrl|signatureUrl)\b/.test(text);
}

/** A client module: its first statement is the "use client" directive. */
const isClient = (text: string) => /^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*\s*["']use client["']/.test(text);

/** The text without its comments: a comment may quote the old code it replaced (a `//` after a ":"
 *  is left alone, so a URL in a string survives). */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

// ── planted controls ─────────────────────────────────────────────────────────────────────────────
// What the branding section and the business section said before EVE-173.
const OLD_BRANDING = `import { saveDocStyle, saveSettings } from "@/lib/settings/actions";\nvoid saveSettings({ ...settings, logoUrl });`;
const OLD_BUSINESS = `patch: (p: Partial<BusinessSettings>) => void;\n<ImageField label="לוגו" value={s.logoUrl} onChange={(logoUrl) => patch({ logoUrl })} kind="logo" />`;
if (!importsRowSave(OLD_BRANDING)) fail("the scan misses a section importing saveSettings");
if (!importsRowSave(`import * as settings from "@/lib/settings/actions";`)) fail("the scan misses a namespace import");
if (!importsRowSave(`import {\n  saveDocStyle,\n  saveSettings as save,\n} from "@/lib/settings/actions";`)) fail("the scan misses a renamed, multi-line import");
if (importsRowSave(`import { saveDocStyle, saveSettingsLater } from "@/lib/settings/actions";`)) fail("the scan flags a name that only starts with saveSettings");
if (importsRowSave(`import { saveDocStyle } from "@/lib/settings/actions";`)) fail("the scan flags a section that saves only its own field");
if (!picturesThroughRow(OLD_BRANDING)) fail("the scan misses a logo sent with the row's save");
if (!picturesThroughRow(OLD_BUSINESS)) fail("the scan misses a logo sent through the draft's patch");
if (picturesThroughRow(`onChange={(url) => onImage("logo", url)}`)) fail("the scan flags the picture's own save");
if (picturesThroughRow(`onChange={(logoUrl) => patch({ logoUrl })}`, "app/(app)/settings/entities-panel.tsx")) fail("the scan flags an entity's own logo");
// The holes the PR #128 review found, each planted.
if (!importsRowSave(`import { saveSettings } from "../../../lib/settings/actions";`, "app/(app)/settings/x.tsx")) fail("the scan misses a relative import");
if (!importsRowSave(`import { saveSettings } from "./actions";`, "lib/settings/x.ts")) fail("the scan misses a relative import beside the module");
if (importsRowSave(`import { saveSettings } from "./actions";`, "lib/billing/x.ts")) fail("the scan flags another folder's ./actions");
if (!importsRowSave(`const { saveSettings } = await import("@/lib/settings/actions");`)) fail("the scan misses a dynamic import()");
if (!importsRowSave(`const m = require("../../lib/settings/actions.ts");`, "app/x/y.tsx")) fail("the scan misses a require()");
if (!importsRowSave(`export { saveSettings } from "@/lib/settings/actions";`)) fail("the scan misses a re-export");
if (!importsRowSave(`export * from "@/lib/settings/actions";`)) fail("the scan misses a re-export of the whole module");
if (importsRowSave(`export { saveDocStyle } from "@/lib/settings/actions";`)) fail("the scan flags a re-export of another action");
if (importsRowSave(`import type { StageRules } from "@/lib/settings/actions";`)) fail("the scan flags a type-only import");
if (importsRowSave(`export function f(a) { return a }\nimport { saveDocStyle } from "@/lib/settings/actions";`)) fail("the scan reads code before an import as its clause");
if (!picturesThroughRow(`patch({ phone, logoUrl })`)) fail("the scan misses a picture that is not the patch's first field");
if (!picturesThroughRow(`type Row = Partial<Settings>;\nconst patch = (p: Row) => {};\npatch({ signatureUrl: url })`)) fail("the scan misses a patch typed through an alias");
if (!isClient(`"use client";\nimport x from "y";`) || !isClient(`// a note\n'use client';`) || isClient(`import x from "y";\nconst s = "use client";`)) fail("the scan misreads a client module");
if (picturesThroughRow(code(`// it used to save as \`saveSettings({ ...settings, logoUrl })\`\n/* patch({ logoUrl }) */`))) fail("the scan reads comments");
if (!importsRowSave(code(`import { saveSettings } from "@/lib/settings/actions"; // the row`))) fail("stripping comments eats the code before them");

// ── the scan ─────────────────────────────────────────────────────────────────────────────────────
function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.check\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

/** One tree's client files (app/ and components/ whole, and what under lib/ says "use client"), as
 *  paths from `root`, and what is wrong with each. Run on the repo, and first on a planted tree. */
function scan(root: string): { files: string[]; holders: string[]; problems: string[] } {
  const rel = (p: string) => relative(root, p).split(sep).join("/");
  const files = [...walk(join(root, "app")), ...walk(join(root, "components")), ...walk(join(root, "lib")).filter((f) => isClient(readFileSync(f, "utf8")))];
  const holders: string[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const path = rel(file);
    const text = code(readFileSync(file, "utf8"));
    if (importsRowSave(text, path)) {
      if (!HOLDERS[path]) problems.push(`${path} saves the whole settings row from a copy of its own. Hand the change to the screen's draft (put/patch), or give the field its own action, as saveDocStyle and saveLetterheadImage are (EVE-173).`);
      holders.push(path);
    }
    if (picturesThroughRow(text, path)) problems.push(`${path} sends a logo or a signature through the row's save, which ignores them: save it with saveLetterheadImage (EVE-173). If this file's \`patch\` is its own draft's and not the row's, list the file in OWN_PATCH with why.`);
  }
  return { files: files.map(rel), holders, problems };
}

// The walk itself, planted: a tree with one file of each kind the scan must and must not flag. The
// lib/ walk especially, the one place the scan READS a file before deciding to look at it.
{
  const planted = mkdtempSync(join(tmpdir(), "row-writers-"));
  const put = (path: string, text: string) => {
    mkdirSync(join(planted, dirname(path)), { recursive: true });
    writeFileSync(join(planted, path), text);
  };
  put("lib/zz/use-row.ts", `"use client";\nimport { saveSettings } from "@/lib/settings/actions";\n`);
  put("lib/zz/server-only.ts", `import { saveSettings } from "@/lib/settings/actions";\n`);
  put("app/zz/page.tsx", `import { saveSettings } from "../../lib/settings/actions";\n`);
  put("components/zz/logo.tsx", `"use client";\nexport const f = (patch: (p: object) => void) => patch({ logoUrl: "" });\n`);
  put("app/zz/row.check.ts", `import { saveSettings } from "@/lib/settings/actions";\n`);
  const found = scan(planted);
  rmSync(planted, { recursive: true, force: true });
  const flagged = (path: string) => found.problems.some((p) => p.startsWith(`${path} `));
  if (!found.files.includes("lib/zz/use-row.ts") || !flagged("lib/zz/use-row.ts")) fail("the scan no longer walks lib/: a client hook there saving the row passed");
  if (found.files.includes("lib/zz/server-only.ts")) fail("the scan reads a lib/ module that is not a client one");
  if (!flagged("app/zz/page.tsx")) fail("the scan no longer walks app/");
  if (!flagged("components/zz/logo.tsx")) fail("the scan no longer walks components/");
  if (found.files.includes("app/zz/row.check.ts")) fail("the scan reads a self-check");
}

const found = scan(process.cwd());
if (found.problems.length) fail(found.problems.join("\n      "));
for (const [list, name] of [
  [HOLDERS, "HOLDERS"],
  [OWN_PATCH, "OWN_PATCH"],
] as const) {
  for (const path of Object.keys(list)) if (!found.files.includes(path)) fail(`${path} is listed in ${name} but does not exist: take it off`);
}
if (found.holders.length === 0) fail("no file imports saveSettings: the scan is reading the wrong place");
console.log(`settings row writers OK: ${found.files.length} files scanned, ${found.holders.length} hold the row (${Object.keys(HOLDERS).length} allowed)`);
