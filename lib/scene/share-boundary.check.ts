// npm run check:scene-share — the self-check of ./share-boundary.ts, kept beside it so it never ships in the browser bundle (EVE-54).
import { FORBIDDEN_IMPORTS, scanShare, TRUSTING_READS } from "./share-boundary";
import { forClient } from "./clean";
import { DEFAULT_EXPORT } from "./export-setup";
import { DEFAULT_SETTINGS } from "./types";

// What a client is handed never carries the designer's export setup (clientSceneFor → forClient).
{
  const handed = forClient({ ...DEFAULT_SETTINGS, tableware: false, exportSetup: DEFAULT_EXPORT });
  if ("exportSetup" in handed) {
    console.error("forClient let the export setup through to a client");
    process.exit(1);
  }
  if (handed.mood !== DEFAULT_SETTINGS.mood || handed.tableware !== false) {
    console.error("forClient dropped more than the export setup");
    process.exit(1);
  }
}

const problems = scanShare(process.cwd());
if (problems.length) {
  for (const p of problems) console.error(p);
  console.error(`\n${problems.length} scene-share problem(s)`);
  process.exit(1);
}
// A canary: the rules must actually catch what they are written for.
const sample = 'import { fetchQuote } from "@/lib/quotes/actions";';
if (!FORBIDDEN_IMPORTS.some((f) => f.pattern.test(sample))) {
  console.error("the forbidden-import rule no longer catches a quotes import");
  process.exit(1);
}
console.log(`scene share ok: ${TRUSTING_READS.length} trusting reads are plain modules, no client component imports them, the share surfaces stay off the business`);
