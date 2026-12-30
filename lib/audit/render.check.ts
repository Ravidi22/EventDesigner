// npm run check:audit — the self-check of ./render.ts and ./types.ts (EVE-52): people are tokens filled
// at read time, and every action the log knows is written somewhere.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { AUDIT_ACTIONS, AUDIT_GROUP, AUDIT_GROUP_LABEL, type AuditPeople } from "./types";
import { actorLabel, personToken, renderLine, auditText } from "./render";

const failures: string[] = [];
const assert = (c: boolean, m: string) => {
  if (!c) failures.push(m);
};

// ── Tokens ───────────────────────────────────────────────────────────────────────────────────────
const a = "11111111-1111-4111-8111-111111111111";
const b = "22222222-2222-4222-8222-222222222222";
const people: AuditPeople = { [a]: { name: "רונית", kind: "member" }, [b]: { name: null, kind: "client" } };
assert(personToken(a) === `{{p:${a}}}`, "a token names the id");
assert(renderLine(`דרך ${auditText(`{{p:${a}}}`)}: עריכה`, people) === `דרך { {p:${a}} }: עריכה`, "outside text (an app name, an AI-written product name) is never read as a person token");
assert(renderLine(`תפקיד: ${personToken(a)} · מעצב/ת ← צוות`, people) === "תפקיד: רונית · מעצב/ת ← צוות", "a person by name");
assert(renderLine(`ביטול שיתוף: ${personToken(b)}`, people) === "ביטול שיתוף: לקוח/ה לשעבר", "a forgotten client");
assert(
  renderLine(`הסרה מהצוות: ${personToken("33333333-3333-4333-8333-333333333333")}`, people) === "הסרה מהצוות: חבר/ת צוות לשעבר",
  "an unknown id reads as a former member",
);
assert(renderLine("שינוי סיסמה", people) === "שינוי סיסמה", "a line without people is unchanged");
assert(renderLine(`${personToken(a)} ו${personToken(a)}`, people) === "רונית ורונית", "every token is filled");
assert(actorLabel(a, people) === "רונית", "the actor by name");
assert(actorLabel(b, people) === "לקוח/ה לשעבר", "a forgotten actor");
assert(actorLabel(null, people) === "המערכת", "no actor = a script");
// Eve's own team acting on the business (EVE-41): actor null, and the line is the team's, never a person's.
assert(actorLabel(null, people, "admin.person_disabled") === "צוות Eve", "an admin.* row with no actor is צוות Eve");
assert(actorLabel(null, people, "member.invited") === "המערכת", "any other row with no actor is still the system");

// ── Vocabulary ───────────────────────────────────────────────────────────────────────────────────
for (const action of AUDIT_ACTIONS) {
  assert(action in AUDIT_GROUP, `${action} has a group`);
  assert(!!AUDIT_GROUP_LABEL[AUDIT_GROUP[action]], `${action}'s group has a label`);
}

// ── Coverage: every action the log knows has a writer. ──────────────────────────────────────────
// Each later task of the plan removes its own; PR A ends with none pending.
const PENDING: string[] = [];
// PR A writes every action it knows.
if (PENDING.length) failures.push(`still pending: ${PENDING.join(", ")}`);

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.check\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}
const text = [...sources("lib"), ...sources("app")].map((p) => readFileSync(p, "utf8")).join("\n");
const writes = (action: string) => {
  for (let i = text.indexOf(`"${action}"`); i >= 0; i = text.indexOf(`"${action}"`, i + 1)) {
    // auditAiWrite calls recordAudit when an AI connection is acting (lib/ai-connections/audit.ts).
    if (/(recordAudit|auditAiWrite)\(/.test(text.slice(Math.max(0, i - 400), i))) return true;
  }
  return false;
};
for (const action of AUDIT_ACTIONS) {
  if (PENDING.includes(action)) continue;
  assert(writes(action), `${action} is never written (no recordAudit( or auditAiWrite( … "${action}" in lib/ or app/)`);
}

if (failures.length) {
  for (const f of failures) console.error(`FAIL: ${f}`);
  process.exit(1);
}
console.log("check:audit — ok");
