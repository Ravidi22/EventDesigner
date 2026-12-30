// Where a guest's name may never go, asserted rather than remembered (EVE-213, spec §6): the static twin
// of lib/suppliers/cost-boundary.ts. Two lines, both walked by `npm run check:guest-boundary`:
//
//   1. the guest tables are read and written in lib/seating alone (the account's export and erase reach
//      them by name, through lib/account/tables.ts);
//   2. nothing that is shared, projected or handed to a crew may REACH the list, or a screen of it: not by
//      an import of its own, however it is written, nor through a module it imports. Types alone do not
//      count (they are gone when the code runs), and what is let through is let through BY NAME, with the
//      reason: a module that asks for counts (`COUNTS_ONLY`, held to it), and `LET_THROUGH`.
//
// A count of people at a table is not a name: `lib/seating/units.ts` and `types.ts` are pure and free.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

/** Surfaces with no use for a name: the 3D and its links, the client's screen in a meeting, the crew's
 *  sheets and runway, the plan the hall is shown, the quote and the books, the bell. */
export const NAMELESS = [
  "lib/scene",
  "components/scene",
  "app/(app)/scene",
  "app/v",
  "app/present",
  "app/meeting",
  "lib/meeting",
  "lib/outputs",
  "app/(app)/outputs/placement-map.tsx",
  "app/(app)/outputs/load-in-sheet.tsx",
  "app/(app)/outputs/packing-list.tsx",
  "app/(app)/outputs/crew-doc.tsx",
  "app/(app)/outputs/set-cover.tsx",
  "app/(app)/outputs/table-detail.tsx",
  "app/(app)/outputs/place-setting-card.tsx",
  "app/(app)/outputs/quote.tsx",
  "app/(app)/outputs/quote-document.tsx",
  "app/(app)/outputs/quote-extras.tsx",
  "app/(app)/outputs/quote-pdf.ts",
  "app/(app)/outputs/sheet-frame.tsx",
  "app/(app)/outputs/doc-kit.tsx",
  "app/(app)/bookings/[id]/sketch",
  "lib/production",
  "app/(app)/production",
  "lib/design-document",
  "lib/quotes",
  "lib/billing",
  "lib/notifications",
  "lib/email",
  "lib/event-links/hall-pass.ts",
];

/** Where names are: the list's readers and writers, and every screen and sheet of it. */
const NAMED = /^(?:lib\/seating\/(?:reads|actions|write|sheets|input|import-plan|parse)\.ts|components\/seating\/.+)$/;

/** Reached from a nameless surface on purpose, and asking the list for numbers alone. */
export const COUNTS_ONLY: Readonly<Record<string, string>> = {
  "components/seating/use-seated.ts": "how many sit at each table, for every plan that prints n/seats",
  "components/seating/listed-meals.tsx": "special meals by kind, beside the numbers the venue types",
  "app/(app)/dashboard/seating-row.tsx": "how many and how many seated, in the event's drawer",
};
/** The actions that answer numbers and no name. */
const COUNTING = new Set(["fetchSeatedCounts", "fetchHallMeals"]);

const SHEETS = "components/seating/sheets/seating-sheets.tsx";
/** Reached through a screen that shows names to some and not to others. */
export const LET_THROUGH: Readonly<Record<string, string>> = {
  "app/(app)/outputs/use-seating-doc.ts": "/outputs' own reader: the list for whoever may see it, counts for a crew, and nothing at all in a meeting or in תצוגת לקוח (the screen hands it no event there)",
  [SHEETS]: "draws the sheets it is handed; it reads nothing (held to it)",
};

/** Whether a module's calls to the list's actions are the counting ones only. */
export function onlyCounts(source: string): boolean {
  const code = source.replace(/^\s*\/\/.*$/gm, " ");
  // Lazily, or handed on to whoever imports this: which of them is used cannot be read here.
  if (/\b(?:import|require)\s*\(\s*["'`][^"'`]*seating\/(?:actions|reads|write)["'`]/.test(code)) return false;
  if (/\bexport\s+(?!type\b)[^"'`;]*?\sfrom\s*["'][^"']*seating\/(?:actions|reads|write)["']/.test(code)) return false;
  const taken = [...code.matchAll(/import\s*(\{[^}]*\}|[^"';]*?)\s*from\s*["'][^"']*seating\/(?:actions|reads|write)["']/g)].map((m) => m[1]);
  return taken.every((t) => t.startsWith("{") && t.slice(1, -1).split(",").map((n) => n.trim()).filter(Boolean).every((n) => COUNTING.has(n)));
}

/** What a file imports when it runs: static, re-exported, side-effect, lazy and `require`d. */
export function importsOf(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
  const out: string[] = [];
  for (const m of code.matchAll(/\b(?:import|export)\s+(?!type\b)([^"'`;]*?)\s*from\s*["']([^"']+)["']/g)) {
    // `import { type A, type B }` is types alone too.
    const names = /^\{([^}]*)\}$/.exec(m[1].trim())?.[1].split(",").map((n) => n.trim()).filter(Boolean);
    if (names?.length && names.every((n) => n.startsWith("type "))) continue;
    out.push(m[2]);
  }
  for (const m of code.matchAll(/\bimport\s*["']([^"']+)["']/g)) out.push(m[1]);
  for (const m of code.matchAll(/\b(?:import|require)\s*\(\s*["'`]([^"'`]+)["'`]/g)) out.push(m[1]);
  return out;
}

/** The guest tables, taken from the schema by name, or as a whole module and then by name. */
export function readsGuestTables(source: string): boolean {
  if (/import\s*\{[^}]*\b(?:guests|guestGroups|eventSeating)\b[^}]*\}\s*from\s*["'][^"']*db\/schema["']/.test(source)) return true;
  const whole = /import\s*\*\s*as\s+(\w+)\s+from\s*["'][^"']*db\/schema["']/.exec(source)?.[1];
  return !!whole && new RegExp(`\\b${whole}\\s*\\.\\s*(?:guests|guestGroups|eventSeating)\\b`).test(source);
}

function walk(path: string, out: string[] = []): string[] {
  const stat = statSync(path, { throwIfNoEntry: false });
  if (!stat) return out;
  if (stat.isFile()) {
    if (/\.tsx?$/.test(path)) out.push(path);
    return out;
  }
  for (const entry of readdirSync(path)) if (entry !== "node_modules") walk(join(path, entry), out);
  return out;
}

export interface Files {
  read: (path: string) => string;
  /** The file an import means, as a path from the root; null = not ours (a package). */
  find: (from: string, spec: string) => string | null;
}

/** The way from `start` to a name, as the files on it, or null when there is none. */
export function pathToNames(start: string, files: Files, known: Map<string, string[]> = new Map()): string[] | null {
  return pathTo(start, files, known, NAMED, (file) => Object.hasOwn(COUNTS_ONLY, file) || Object.hasOwn(LET_THROUGH, file));
}

/** The way from a module that is to read NOTHING to the list's readers, with nothing let through on it. */
export function pathToReaders(start: string, files: Files, known: Map<string, string[]> = new Map()): string[] | null {
  return pathTo(start, files, known, /^lib\/seating\/(?:reads|actions|write)\.ts$/, () => false);
}

function pathTo(start: string, files: Files, known: Map<string, string[]>, target: RegExp, pass: (file: string) => boolean): string[] | null {
  const from = new Map<string, string | null>([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const at = queue.shift()!;
    let next = known.get(at);
    if (!next) {
      next = [...new Set(importsOf(files.read(at)).flatMap((spec) => files.find(at, spec) ?? []))];
      known.set(at, next);
    }
    for (const to of next) {
      if (from.has(to) || pass(to)) continue;
      from.set(to, at);
      if (target.test(to)) {
        const way: string[] = [];
        for (let p: string | null = to; p; p = from.get(p) ?? null) way.unshift(p);
        return way;
      }
      queue.push(to);
    }
  }
  return null;
}

function filesUnder(root: string): Files {
  const isFile = (p: string) => !!statSync(p, { throwIfNoEntry: false })?.isFile();
  return {
    read: (path) => readFileSync(join(root, path), "utf8"),
    find: (from, spec) => {
      const base = spec.startsWith("@/") ? join(root, spec.slice(2)) : spec.startsWith(".") ? resolve(root, dirname(from), spec) : null;
      if (!base) return null;
      const hit = [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((p) => /\.tsx?$/.test(p) && isFile(p));
      return hit ? relative(root, hit).split(sep).join("/") : null;
    },
  };
}

export interface Leak {
  file: string;
  why: string;
}

export function scanGuestBoundary(root: string): { leaks: Leak[]; missing: string[]; scanned: number } {
  const leaks: Leak[] = [];
  const name = (file: string) => relative(root, file).split(sep).join("/");
  const files = filesUnder(root);
  const known = new Map<string, string[]>();
  let scanned = 0;
  for (const area of NAMELESS)
    for (const file of walk(join(root, area))) {
      if (/\.check\.tsx?$/.test(file)) continue;
      scanned += 1;
      const way = pathToNames(name(file), files, known);
      if (way) leaks.push({ file: name(file), why: `reaches the guest list: ${way.join(" > ")}` });
    }
  for (const area of ["lib", "app", "components"])
    for (const file of walk(join(root, area))) {
      const path = name(file);
      if (/^lib\/(seating|db)\//.test(path)) continue;
      if (readsGuestTables(readFileSync(file, "utf8"))) leaks.push({ file: path, why: "reads the guest tables outside lib/seating" });
    }
  const read = pathToReaders(SHEETS, files, known);
  if (read) leaks.push({ file: SHEETS, why: `is let through as drawing alone, and reads the list: ${read.join(" > ")}` });
  for (const file of Object.keys(COUNTS_ONLY)) if (!onlyCounts(files.read(file))) leaks.push({ file, why: "is let through as counts alone, and asks for more" });
  const gone = [...NAMELESS, ...Object.keys(COUNTS_ONLY), ...Object.keys(LET_THROUGH)].filter((a) => !statSync(join(root, a), { throwIfNoEntry: false }));
  return { leaks, missing: gone, scanned };
}
