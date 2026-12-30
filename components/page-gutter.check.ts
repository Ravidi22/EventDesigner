// npm run check:page-gutter — a page and its loading skeleton wear the SAME frame constant from
// ./page-gutter.ts, so neither can drift back to a literal of its own.
//
// The scan: every `*-pending.tsx` under app/(app) must import and USE PAGE_GUTTER or CANVAS_PAGE, and
// some sibling non-pending .tsx in its folder (the real screen) must import and use the SAME name.
// A pending whose frame comes from PendingSurface (the event surfaces) is exempt by what it imports;
// two routes whose skeleton is not a `*-pending.tsx` keep an explicit pair.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname, relative, sep } from "node:path";

type Constant = "PAGE_GUTTER" | "CANVAS_PAGE";
const CONSTANTS: readonly Constant[] = ["PAGE_GUTTER", "CANVAS_PAGE"];

// A skeleton that is not named `*-pending.tsx`: held to the screen it stands in for.
const PAIRS: readonly { files: readonly [string, string]; constant: Constant }[] = [
  { files: ["app/(app)/billing/[id]/document-view.tsx", "app/(app)/billing/[id]/document-pending.tsx"], constant: "PAGE_GUTTER" },
  { files: ["app/(app)/bookings/[id]/sketch/page.tsx", "app/(app)/bookings/[id]/sketch/loading.tsx"], constant: "CANVAS_PAGE" },
  { files: ["app/(app)/bookings/[id]/seating/page.tsx", "app/(app)/bookings/[id]/seating/loading.tsx"], constant: "CANVAS_PAGE" },
  { files: ["app/(app)/seating/page.tsx", "app/(app)/seating/loading.tsx"], constant: "CANVAS_PAGE" },
  // /billing since the Billing board (2026-12-03): the loading view is collect-screen.tsx's own
  // CollectPending, and the ledger tab is ONE tree in billing-screen.tsx for every state.
  { files: ["app/(app)/billing/collect-screen.tsx", "app/(app)/billing/billing-screen.tsx"], constant: "PAGE_GUTTER" },
];

// Pendings that are not page frames of their own (the event surfaces are exempt by importing
// PendingSurface). Format: path → reason.
const EXEMPT: Readonly<Record<string, string>> = {
  "app/(app)/billing/billing-pending.tsx": "the ledger's parts (bar, tiles, table, skeleton rows), drawn inside billing-screen.tsx's frame — both /billing screens are held as a pair",
};

// What the frames were written as before the constants existed.
const RETIRED = ["flex h-full flex-col p-4", "px-8 pb-10 pt-6", "gap-3 px-3 pb-3"];

const fail = (what: string): never => {
  console.error(`FAIL: ${what}`);
  process.exit(1);
};

const root = process.cwd();
const rel = (p: string) => relative(root, p).split(sep).join("/");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (name.endsWith(".tsx")) out.push(p);
  }
  return out;
}

const read = (file: string) => readFileSync(join(root, file), "utf8");

/** The names imported from the page-gutter module in this file's text. */
function importedFrom(text: string): string[] {
  const names: string[] = [];
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*"@\/components\/page-gutter"/g)) {
    names.push(...m[1].split(",").map((s) => s.trim()).filter(Boolean));
  }
  return names;
}

/** Imported AND used: `{NAME` or `${NAME` in a className expression (import lines stripped first). */
function wears(text: string, name: Constant): boolean {
  const body = text.replace(/import\s*\{[^}]*\}\s*from\s*"[^"]*";?/g, "");
  return importedFrom(text).includes(name) && new RegExp("\\{" + name + "\\b").test(body);
}

function checkFile(file: string, text: string, constant: Constant) {
  if (!importedFrom(text).includes(constant)) fail(`${file} does not import ${constant}`);
  if (!wears(text, constant)) fail(`${file} imports ${constant} but never uses it`);
  for (const literal of RETIRED) if (text.includes(literal)) fail(`${file} still has the literal "${literal}"`);
}

let scanned = 0;
for (const abs of walk(join(root, "app/(app)")).sort()) {
  const file = rel(abs);
  if (!file.endsWith("-pending.tsx")) continue;
  const text = readFileSync(abs, "utf8");
  if (EXEMPT[file]) {
    console.log(`  ok   ${file} exempt: ${EXEMPT[file]}`);
    continue;
  }
  if (/import\s*\{[^}]*\bPendingSurface\b[^}]*\}\s*from/.test(text)) {
    console.log(`  ok   ${file} exempt: framed by PendingSurface`);
    continue;
  }
  const own = CONSTANTS.find((c) => importedFrom(text).includes(c));
  if (!own) {
    fail(`${file} imports neither PAGE_GUTTER nor CANVAS_PAGE (and is not framed by PendingSurface)`);
    continue;
  }
  checkFile(file, text, own);
  const folder = dirname(abs);
  const screens = readdirSync(folder)
    .filter((n) => n.endsWith(".tsx") && !n.endsWith("-pending.tsx"))
    .map((n) => rel(join(folder, n)));
  const match = screens.find((s) => wears(read(s), own));
  if (!match) fail(`${file} wears ${own}, but no sibling screen in ${rel(folder)} does`);
  else for (const literal of RETIRED) if (read(match).includes(literal)) fail(`${match} still has the literal "${literal}"`);
  console.log(`  ok   ${file} and ${match} wear ${own}`);
  scanned++;
}
if (scanned === 0) fail("the scan found no *-pending.tsx to hold — the glob is broken");

for (const { files, constant } of PAIRS) {
  for (const file of files) {
    checkFile(file, read(file), constant);
    console.log(`  ok   ${file} wears ${constant}`);
  }
}
console.log("check:page-gutter passed");
