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
// The scan: under app/ and components/, only the files in HOLDERS may import saveSettings, and no
// file sends a logo or a signature through a row save. Planted controls first, so a scanner that
// matches nothing cannot pass.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** The client copies of the row, each saved by its own debounced autosave. Path → why it may. */
const HOLDERS: Readonly<Record<string, string>> = {
  "app/(app)/settings/settings-screen.tsx": "the settings screen's draft: the one copy every /settings section reads and hands back to",
  "app/(app)/outputs/quote-studio-details.tsx": "the quote's own studio details, read when the quote opens (a second screen, not a section of /settings)",
};

const fail = (what: string): never => {
  console.error(`FAIL: ${what}`);
  process.exit(1);
};

/** Imports the row's save from the settings actions (named, renamed, or the whole module). */
function importsRowSave(text: string): boolean {
  for (const m of text.matchAll(/import\s*(\{[^}]*\}|\*\s*as\s+\w+)\s*from\s*["']@\/lib\/settings\/actions["']/g)) {
    if (m[1].startsWith("*")) return true;
    if (/(^|[{,\s])saveSettings\b/.test(m[1])) return true;
  }
  return false;
}

/** Sends a picture through a row save: `saveSettings({ …, logoUrl })`, or a patch of the ROW
 *  (`patch({ logoUrl })` in a file whose patch takes `Partial<BusinessSettings>`; an entity's dialog
 *  patches its own draft, which keeps its own logo). */
function picturesThroughRow(text: string): boolean {
  const rowPatch = /Partial<BusinessSettings>/.test(text) && /\bpatch\(\s*\{\s*(logoUrl|signatureUrl)\b/.test(text);
  return rowPatch || /\bsaveSettings\(\s*\{[^)]*\b(logoUrl|signatureUrl)\b/.test(text);
}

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
if (picturesThroughRow(`const patch = (p: Partial<LegalEntityInput>) => {};\nonChange={(logoUrl) => patch({ logoUrl })}`)) fail("the scan flags an entity's own logo");
if (picturesThroughRow(code(`// it used to save as \`saveSettings({ ...settings, logoUrl })\`\n/* patch({ logoUrl }) */`))) fail("the scan reads comments");
if (!importsRowSave(code(`import { saveSettings } from "@/lib/settings/actions"; // the row`))) fail("stripping comments eats the code before them");

// ── the scan ─────────────────────────────────────────────────────────────────────────────────────
const root = process.cwd();
const rel = (p: string) => relative(root, p).split(sep).join("/");
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name) && !/\.check\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const files = [...walk(join(root, "app")), ...walk(join(root, "components"))];
let holders = 0;
for (const file of files) {
  const path = rel(file);
  const text = code(readFileSync(file, "utf8"));
  if (importsRowSave(text)) {
    if (!HOLDERS[path]) fail(`${path} saves the whole settings row from a copy of its own. Hand the change to the screen's draft (put/patch), or give the field its own action, as saveDocStyle and saveLetterheadImage are (EVE-173).`);
    holders++;
  }
  if (picturesThroughRow(text)) fail(`${path} sends a logo or a signature through the row's save, which ignores them: save it with saveLetterheadImage (EVE-173).`);
}
for (const path of Object.keys(HOLDERS)) {
  if (!files.some((f) => rel(f) === path)) fail(`${path} is listed as a holder of the row but does not exist: take it off HOLDERS`);
}
if (holders === 0) fail("no file imports saveSettings: the scan is reading the wrong place");
console.log(`settings row writers OK: ${files.length} files scanned, ${holders} hold the row (${Object.keys(HOLDERS).length} allowed)`);
