// The rules of `check:mcp-coverage` (EVE-211): what is wrong with a coverage list, and what lib/mcp
// really sends and calls, read off its source. Pure: sources come in as text. The lists are ./coverage.ts.
import ts from "typescript";
import { REASONS, type Coverage } from "./coverage";

export const NOTE_MIN = 15;
const JIRA_KEY = /^EVE-\d+$/;

/** Any row, its tools not yet known to be real: what the tests hand in. */
export type AnyCoverage = Coverage<string>;

/** What the tools' code does, read off lib/mcp. */
export interface Evidence {
  /** Drawing actions it builds: the `x` of every `{ type: "x" }`. */
  sent: ReadonlySet<string>;
  /** App functions it imports AND uses, keyed as the server list is: `lib/quotes/actions.ts#issueQuote`. */
  called: ReadonlySet<string>;
  /** Every name it uses, an import line alone aside. */
  names: ReadonlySet<string>;
}

const parse = (source: string, name: string) => ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

/** Reads the tools' sources. Comments and descriptions prove nothing: only code counts. */
export function evidenceOf(sources: readonly string[]): Evidence {
  const sent = new Set<string>();
  const called = new Set<string>();
  const names = new Set<string>();
  for (const [i, source] of sources.entries()) {
    const file = parse(source, `source-${i}.ts`);
    const imported = new Map<string, string>(); // local name → "<path>#<name>"
    const used = new Set<string>();
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node)) {
        const from = ts.isStringLiteral(node.moduleSpecifier) ? node.moduleSpecifier.text : "";
        const clause = node.importClause;
        const bindings = clause?.namedBindings;
        if (from.startsWith("@/") && !clause?.isTypeOnly && bindings && ts.isNamedImports(bindings)) {
          for (const e of bindings.elements) if (!e.isTypeOnly) imported.set(e.name.text, `${from.slice(2)}.ts#${(e.propertyName ?? e.name).text}`);
        }
        return;
      }
      if (ts.isPropertyAssignment(node) && ts.isIdentifier(node.name) && node.name.text === "type" && ts.isStringLiteral(node.initializer)) sent.add(node.initializer.text);
      if (ts.isIdentifier(node)) used.add(node.text);
      ts.forEachChild(node, visit);
    };
    visit(file);
    for (const name of used) {
      names.add(name);
      const key = imported.get(name);
      if (key) called.add(key);
    }
  }
  return { sent, called, names };
}

/** The `type` of every member of `export type Action = …`, as lib/design-document/actions.ts writes it. */
export function actionTypes(source: string): string[] {
  const file = parse(source, "actions.ts");
  const alias = file.statements.find((s): s is ts.TypeAliasDeclaration => ts.isTypeAliasDeclaration(s) && s.name.text === "Action");
  if (!alias) return [];
  const members = ts.isUnionTypeNode(alias.type) ? alias.type.types : [alias.type];
  return members.map((m) => {
    const type = ts.isTypeLiteralNode(m) ? m.members.find((p): p is ts.PropertySignature => ts.isPropertySignature(p) && p.name.getText(file) === "type")?.type : undefined;
    return type && ts.isLiteralTypeNode(type) && ts.isStringLiteral(type.literal) ? type.literal.text : `unreadable: ${m.getText(file).slice(0, 60)}`;
  });
}

const FIXES = 'give it a row in lib/mcp/coverage.ts: { tools: [...] } if a tool does it, { why, note } if it is not for an AI, or { gap: "EVE-…" } if a tool is still to come';

/** What is wrong with one list, a line each. `does` says whether the tools' code really does an action. */
export function coverageProblems(
  actions: readonly string[],
  rows: Readonly<Record<string, AnyCoverage>>,
  toolNames: ReadonlySet<string>,
  does: (action: string, via: string | undefined) => boolean,
): string[] {
  const problems: string[] = [];
  const known = new Set(actions);
  const short = (note: unknown) => typeof note !== "string" || note.trim().length < NOTE_MIN;
  for (const action of actions) if (!Object.hasOwn(rows, action)) problems.push(`${action} has no row: ${FIXES}`);
  for (const [action, row] of Object.entries(rows)) {
    if (!known.has(action)) {
      problems.push(`${action} is no action any more: take its row out of lib/mcp/coverage.ts`);
      continue;
    }
    if ("tools" in row) {
      if (!row.tools.length) problems.push(`${action} names no tool`);
      for (const tool of row.tools) if (!toolNames.has(tool)) problems.push(`${action} names ${tool}, which is not a tool (TOOL_SCOPES)`);
      if (!does(action, row.via)) problems.push(`${action} is said to have a tool, but lib/mcp uses neither it nor ${row.via ? `its via, ${row.via}` : "a via (none is named)"}`);
      if (row.missing && !JIRA_KEY.test(row.missing.gap)) problems.push(`${action} has a missing part with no Jira key`);
      if (row.missing && short(row.missing.note)) problems.push(`${action} does not say what is missing (${NOTE_MIN} characters at least)`);
    } else if ("why" in row) {
      if (!Object.hasOwn(REASONS, row.why)) problems.push(`${action} has a reason that is not on the list: ${row.why}`);
      if (short(row.note)) problems.push(`${action} has a note under ${NOTE_MIN} characters: say why it is not for an AI`);
    } else if (!JIRA_KEY.test(row.gap)) problems.push(`${action} is a gap with no Jira key`);
  }
  return problems;
}

export const doesAction = (e: Evidence) => (action: string, via?: string): boolean => e.sent.has(action) || (!!via && (e.sent.has(via) || e.names.has(via)));
export const doesServer = (e: Evidence) => (action: string, via?: string): boolean => e.called.has(action) || (!!via && e.names.has(via));

/** The actions still waiting for a tool, a missing part of one included. */
export function gapsOf(...lists: readonly Readonly<Record<string, AnyCoverage>>[]): string[] {
  return lists.flatMap((rows) => Object.entries(rows).filter(([, r]) => "gap" in r || ("tools" in r && !!r.missing)).map(([action]) => action));
}

export function gapProblem(count: number, max: number): string | null {
  return count > max ? `${count} gaps, and GAP_MAX is ${max}: build the tool, or raise GAP_MAX in lib/mcp/coverage.ts and say why in the PR` : null;
}
