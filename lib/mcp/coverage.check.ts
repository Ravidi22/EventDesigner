// npm run check:mcp-coverage — every drawing action and every server action has an MCP tool, a written
// reason, or a gap with a Jira key (EVE-211, spec §9). The rules are run on fixtures first (each must
// catch what it is written for), then on the repo. No database.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { serverActions } from "@/lib/db/isolation/inventory";
import { GAP_MAX, REDUCER_COVERAGE, SERVER_COVERAGE } from "./coverage";
import { actionTypes, coverageProblems, doesAction, doesServer, evidenceOf, gapProblem, gapsOf, type AnyCoverage } from "./coverage-rules";
import { TOOL_SCOPES } from "./tools";

const assert = (ok: boolean, what: string) => {
  if (!ok) {
    console.error(`FAIL: ${what}`);
    process.exit(1);
  }
  console.log(`  ok   ${what}`);
};

// ── the rules, on fixtures ──
const code = evidenceOf([
  `import { writeEvent, readEvent } from "@/lib/events/event-write";
import { fetchEvent, fetchEvents as every } from "@/lib/events/actions";
import type { saveEvent } from "@/lib/events/actions";
// deleteEvent, and { type: "loadDocument" }
export const run = () => [{ type: "addTable" }, fetchEvent("x"), every(), writeEvent(), "setLocked"];`,
]);
assert(code.sent.has("addTable") && !code.sent.has("loadDocument") && !code.sent.has("setLocked"), "an action is sent where the code builds it, not where a comment or a word names it");
assert(code.called.has("lib/events/actions.ts#fetchEvent") && code.called.has("lib/events/actions.ts#fetchEvents"), "a server action is called where it is imported and used, renamed or not");
assert(!code.called.has("lib/billing/actions.ts#fetchEvent") && !code.called.has("lib/events/actions.ts#saveEvent"), "…from its own module, and never as a type");
assert(!code.names.has("readEvent") && !code.names.has("deleteEvent"), "an import nobody uses proves nothing");
assert(actionTypes(`export type Action =\n  // a note\n  | { type: "a"; id: string }\n  | { type: "b" };`).join() === "a,b", "the drawing's actions are read off their type");

const real = new Set(["place_items"]);
const good: Record<string, AnyCoverage> = {
  addTable: { tools: ["place_items"] },
  moveTable: { tools: ["place_items"], via: "writeEvent" },
  setLocked: { why: "person", note: "A person pins what stays." },
  group: { gap: "EVE-1" },
};
const list = Object.keys(good);
const judge = (rows: Record<string, AnyCoverage>, actions: readonly string[] = list) => coverageProblems(actions, rows, real, doesAction(code));
const catches = (what: string, problems: string[], words: RegExp) => assert(problems.length === 1 && words.test(problems[0]), `${what}: ${problems.join(" | ") || "NOT CAUGHT"}`);
assert(judge(good).length === 0, "a list with a true row for every action has nothing to report");
catches("a missing row", judge(good, [...list, "ungroup"]), /^ungroup has no row: .*tools.*why.*gap/);
catches("a row named like something every object has", judge(good, [...list, "toString"]), /^toString has no row/);
catches("a dead row", judge({ ...good, gone: { gap: "EVE-1" } }), /^gone is no action any more/);
catches("a tool that does not exist", judge({ ...good, addTable: { tools: ["paint_items"] } }), /paint_items, which is not a tool/);
catches("a row with no tool in it", judge({ ...good, addTable: { tools: [] } }), /names no tool/);
catches("a tools row that is not true", judge({ ...good, group: { tools: ["place_items"] } }), /^group is said to have a tool/);
catches("…nor through its via", judge({ ...good, group: { tools: ["place_items"], via: "readEvent" } }), /its via, readEvent/);
catches("an empty note", judge({ ...good, setLocked: { why: "person", note: "" } }), /note under 15/);
catches("a note of 14 characters", judge({ ...good, setLocked: { why: "person", note: "fourteen chars" } }), /note under 15/);
catches("a note padded with spaces", judge({ ...good, setLocked: { why: "person", note: "short              " } }), /note under 15/);
catches("a reason not on the list", judge({ ...good, setLocked: { why: "later" as "person", note: "We will do this one later." } }), /not on the list/);
catches("a gap with no Jira key", judge({ ...good, group: { gap: "soon" } }), /^group is a gap with no Jira key/);
catches("a missing part with no Jira key", judge({ ...good, addTable: { tools: ["place_items"], missing: { gap: "", note: "Its flowers are not reached." } } }), /missing part with no Jira key/);
catches("a missing part that says nothing", judge({ ...good, addTable: { tools: ["place_items"], missing: { gap: "EVE-1", note: "flowers" } } }), /does not say what is missing/);
const called = coverageProblems(["lib/billing/actions.ts#fetchEvent"], { "lib/billing/actions.ts#fetchEvent": { tools: ["place_items"] } }, real, doesServer(code));
catches("a server action named like the one a tool calls", called, /is said to have a tool/);
assert(gapsOf(good, { x: { tools: ["place_items"], missing: { gap: "EVE-1", note: "Its flowers are not reached." } } }).join() === "group,x", "a missing part counts as a gap");
assert(gapProblem(2, 2) === null && /3 gaps, and GAP_MAX is 2/.test(gapProblem(3, 2) ?? ""), "one gap too many is caught");

// ── the repo ──
const root = process.cwd();
const folder = join(root, "lib/mcp");
const sources = readdirSync(folder)
  .filter((f) => f.endsWith(".ts") && !f.endsWith(".check.ts") && !f.startsWith("coverage"))
  .map((f) => readFileSync(join(folder, f), "utf8"));
const evidence = evidenceOf(sources);
const drawing = actionTypes(readFileSync(join(root, "lib/design-document/actions.ts"), "utf8"));
const server = serverActions(root);
assert(drawing.length > 50 && server.length > 200 && sources.length > 10, "the actions and the tools' code were found");
const toolNames = new Set(Object.keys(TOOL_SCOPES));
const gaps = gapsOf(REDUCER_COVERAGE, SERVER_COVERAGE);
const tooMany = gapProblem(gaps.length, GAP_MAX);
const problems = [
  ...coverageProblems(drawing, REDUCER_COVERAGE, toolNames, doesAction(evidence)),
  ...coverageProblems(server, SERVER_COVERAGE, toolNames, doesServer(evidence)),
  ...(tooMany ? [tooMany] : []),
];
for (const p of problems) console.error(`  ✗ ${p}`);
assert(problems.length === 0, `every drawing action (${drawing.length}) and server action (${server.length}) has a true row, ${gaps.length} of them gaps (${problems.length} problems)`);
if (gaps.length < GAP_MAX) console.log(`  note GAP_MAX is ${GAP_MAX} and only ${gaps.length} are left: lower it in lib/mcp/coverage.ts`);

const count = (rows: Record<string, AnyCoverage>, kind: "tools" | "why" | "gap") => Object.values(rows).filter((r) => kind in r).length;
for (const [name, rows] of [["drawing", REDUCER_COVERAGE], ["server", SERVER_COVERAGE]] as const) {
  console.log(`  ${name}: ${count(rows, "tools")} with a tool, ${count(rows, "why")} with a reason, ${count(rows, "gap")} gaps`);
}
console.log("mcp coverage check passed");
