// npm run check:context-budget — what Claude loads on its own stays small.
//
// CLAUDE.md is read into every session, and a `.claude/rules/*.md` file into every session that opens a
// file its `paths:` header matches. By 2026-12-04 CLAUDE.md alone was 347 KB (~130k tokens) and a session
// was half full before its first answer; split into rule files it was the same 355 KB in eighteen pieces.
// So: the rule file is the SHORT form (what must not be got wrong, and where it lives), and the reasoning,
// history and "how it breaks" go to docs/decisions/<area>.md under the same bold title.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const CORE_MAX = 16_000; // bytes — .claude/CLAUDE.md
const RULE_MAX = 12_000; // bytes — one .claude/rules/*.md

const root = process.cwd();
const failures: string[] = [];
const bytes = (text: string) => Buffer.byteLength(text, "utf8");

// The agent docs live in .claude/ (2026-12-11): one CLAUDE.md, no AGENTS.md, and PRODUCT.md / DESIGN.md
// beside it. A copy back at the root would be a second, drifting authority — Claude Code would load both.
for (const stray of ["CLAUDE.md", "AGENTS.md", "PRODUCT.md", "DESIGN.md"]) {
  if (existsSync(join(root, stray))) {
    failures.push(`${stray} is at the repo root. The agent docs live in .claude/ — merge it into .claude/ and delete it.`);
  }
}

const core = readFileSync(join(root, ".claude", "CLAUDE.md"), "utf8");
if (bytes(core) > CORE_MAX) {
  failures.push(
    `.claude/CLAUDE.md is ${bytes(core)} bytes (limit ${CORE_MAX}). It holds only what applies to every change; ` +
      `move the rest to the area's rule file.`,
  );
}

const rulesDir = join(root, ".claude", "rules");
const rules = readdirSync(rulesDir).filter((name) => name.endsWith(".md"));
if (rules.length === 0) failures.push(".claude/rules holds no rule files — is this the repo root?");

for (const name of rules) {
  const text = readFileSync(join(rulesDir, name), "utf8");
  const size = bytes(text);
  if (size > RULE_MAX) {
    failures.push(
      `.claude/rules/${name} is ${size} bytes (limit ${RULE_MAX}). Keep the rule to a line or two and put ` +
        `the reasoning and history in docs/decisions/${name}.`,
    );
  }
  // Without a `paths:` header a rule file loads into EVERY session, like CLAUDE.md.
  if (!/^---\r?\npaths:\r?\n(\s+- .+\r?\n)+---\r?\n/.test(text)) {
    failures.push(`.claude/rules/${name} has no \`paths:\` header, so it would load into every session.`);
  }
  // The bold title of a rule is how its long form is found.
  const longPath = join(root, "docs", "decisions", name);
  if (!existsSync(longPath)) continue;
  const long = readFileSync(longPath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const title = /^- \*\*(.+?)\*\*/.exec(line)?.[1];
    if (title && !long.includes(`**${title}**`)) {
      failures.push(
        `.claude/rules/${name}: the rule "${title.slice(0, 70)}" has no entry under that title in ` +
          `docs/decisions/${name}.`,
      );
    }
  }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  process.exit(1);
}
console.log(`  ok   .claude/CLAUDE.md ${bytes(core)} bytes, ${rules.length} rule files each within ${RULE_MAX} bytes`);
